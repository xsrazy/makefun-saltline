// Energy flight model. Speed is traded against height: thrust adds
// energy, drag and climbing spend it, diving buys it back. Stall speed
// rises with bank (load factor) and with the rescue passenger aboard;
// below it the nose drops and the wing stops holding the plane up.

import { PLANE, STRIPS } from './config.js';
import { heightAt, stripFrame } from './terrain.js';
import { clamp, wrapAngle } from './rng.js';

export function newFlightState(strip) {
  const back = strip.len / 2 - 60;
  return {
    pos: [
      strip.x - Math.sin(strip.hdg) * back,
      strip.h + 2.1,
      strip.z + Math.cos(strip.hdg) * back,
    ],
    heading: strip.hdg,
    pitch: 0,          // nose attitude, radians
    gamma: 0,          // flight-path angle
    bank: 0,
    speed: 0,          // m/s along the flight path
    throttle: 0,       // 0..1
    flaps: false,
    brake: false,
    fuel: PLANE.fuelCapacity,
    damage: 0,         // 0..100, 100 = wrecked
    cargo: 100,        // medicine integrity, mission 1
    passenger: false,  // rescue keeper aboard: heavier plane
    onGround: true,
    stalled: false,
    propAngle: 0,
    rpm: 0,
    vspeed: 0,
    wind: [0, 0],      // crosswind vector m/s, set per mission
    groundStrip: strip.id,
    lastTouchdown: null,
  };
}

export function stallSpeed(s) {
  let v = s.flaps ? PLANE.stallFlaps : PLANE.stallClean;
  v *= Math.sqrt(1 / Math.max(0.35, Math.cos(s.bank)));   // load factor
  if (s.passenger) v *= PLANE.passengerStallFactor;
  return v;
}

// One physics step. `ctl` = {pitch, roll, yaw, throttleDelta} in -1..1.
// Returns events: 'takeoff' | 'touchdown' | 'crash' | null, with detail
// on s.lastTouchdown for the mission logic to grade.
export function stepFlight(s, ctl, dt) {
  const P = PLANE;
  const groundH = heightAt(s.pos[0], s.pos[2]);
  const agl = s.pos[1] - groundH;

  // --- controls -------------------------------------------------------
  const authority = clamp(s.speed / 30, 0.25, 1);
  if (!s.onGround || s.speed > P.rotateSpeed - 4) {
    s.pitch += ctl.pitch * 0.55 * authority * dt;
  }
  s.pitch = clamp(s.pitch, P.minPitch, P.maxPitch);
  const bankTarget = ctl.roll * P.maxBank;
  const bankRate = s.onGround ? 0.4 : 1.5;
  s.bank += clamp(bankTarget - s.bank, -bankRate * dt, bankRate * dt);
  if (s.onGround) s.bank *= Math.max(0, 1 - 3 * dt);
  s.heading = wrapAngle(s.heading + ctl.yaw * (s.onGround ? 0.35 : 0.12) * dt
    * clamp(s.speed / 18, 0, 1));

  // --- throttle, fuel, engine ----------------------------------------
  s.throttle = clamp(s.throttle + ctl.throttleDelta * dt, 0, 1);
  if (s.fuel <= 0) s.throttle = 0;
  else s.fuel = Math.max(0, s.fuel - P.fuelBurn * (0.25 + s.throttle) * dt);
  s.rpm += ((s.fuel > 0 ? 0.18 + s.throttle * 0.82 : 0) - s.rpm) * Math.min(1, 2.2 * dt);
  s.propAngle += s.rpm * 55 * dt;

  // --- energy: thrust - drag - gravity along the flight path ---------
  const climbFactor = s.passenger ? P.passengerClimbFactor : 1;
  const thrust = s.throttle * P.thrustAccel * climbFactor
    * clamp(1.15 - s.speed / (P.maxSpeed * 1.6), 0.25, 1);
  let drag = (P.idleDrag + (s.flaps ? P.flapDrag : 0)) * s.speed * s.speed;
  if (s.onGround) drag += 0.55 + (s.brake ? 3.4 : 0);
  const stall = stallSpeed(s);
  s.stalled = !s.onGround && s.speed < stall;
  if (s.stalled) drag += 1.6;                    // separated airflow
  s.speed += (thrust - drag - P.gravity * Math.sin(s.gamma)) * dt;
  s.speed = clamp(s.speed, 0, P.maxSpeed + 14);

  // --- flight path -----------------------------------------------------
  if (s.onGround) {
    s.gamma = 0;
    if (s.speed >= P.rotateSpeed && s.pitch > 0.06) {
      s.onGround = false;
      s.gamma = 0.10;
      return finish(s, dt, 'takeoff');
    }
    if (s.pitch < 0) s.pitch = Math.max(s.pitch, -0.04);
  } else {
    // The flight path chases the nose, but lift limits how fast, and a
    // stalled wing lets the path sag below the nose.
    const lift = clamp((s.speed - stall * 0.82) / 14, -0.5, 1);
    const target = s.pitch * clamp(lift, 0, 1) - (s.stalled ? 0.30 : 0);
    s.gamma += clamp(target - s.gamma, -0.45 * dt, 0.45 * dt);
    if (s.stalled) s.pitch -= 0.35 * dt;         // nose drops in the stall
    // Coordinated turn: heading rate from bank, g*tan(bank)/V.
    if (s.speed > 8) {
      s.heading = wrapAngle(s.heading
        + (P.gravity * Math.tan(s.bank) / Math.max(s.speed, 12)) * dt);
    }
  }

  return finish(s, dt, null);
}

function finish(s, dt, event) {
  // Integrate position along heading + flight-path angle, plus wind.
  const cg = Math.cos(s.gamma);
  const vx = Math.sin(s.heading) * cg * s.speed + (s.onGround ? 0 : s.wind[0]);
  const vz = -Math.cos(s.heading) * cg * s.speed + (s.onGround ? 0 : s.wind[1]);
  s.vspeed = Math.sin(s.gamma) * s.speed;
  const prevY = s.pos[1];
  s.pos[0] += vx * dt;
  s.pos[2] += vz * dt;
  s.pos[1] += s.vspeed * dt;

  const groundH = heightAt(s.pos[0], s.pos[2]);
  const floor = groundH + 2.1;
  if (s.pos[1] <= floor) {
    s.pos[1] = floor;
    if (!s.onGround) {
      const td = classifyTouchdown(s, prevY, dt);
      s.lastTouchdown = td;
      s.onGround = true;
      s.gamma = 0;
      s.pitch = Math.min(s.pitch, 0.05);
      s.damage = clamp(s.damage + td.damage, 0, 100);
      if (s.cargo !== undefined) s.cargo = clamp(s.cargo - td.cargoLoss, 0, 100);
      event = td.crashed ? 'crash' : 'touchdown';
    }
    // Rolling on a slope the heightfield lifts us; keep contact.
    s.groundStrip = nearestStrip(s.pos[0], s.pos[2]);
  } else if (s.onGround && s.pos[1] > floor + 0.6) {
    s.onGround = false;                          // rolled off a ledge
  }
  return event;
}

export function nearestStrip(x, z) {
  for (const strip of STRIPS) {
    const f = stripFrame(strip, x, z);
    if (Math.abs(f.along) <= strip.len / 2 + 10 && Math.abs(f.cross) <= strip.wid / 2 + 8) {
      return strip.id;
    }
  }
  return null;
}

// Grade a touchdown from sink rate, bank, speed and pitch, and whether
// it happened on a runway, aligned with it. A safe landing is the win
// condition of every contract; a crash ends the mission.
export function classifyTouchdown(s, prevY, dt) {
  const sink = Math.max(0, -s.vspeed);                       // m/s down
  const bankDeg = Math.abs(s.bank) * 180 / Math.PI;
  const stripId = nearestStrip(s.pos[0], s.pos[2]);
  const strip = STRIPS.find((st) => st.id === stripId);
  let align = 0;
  if (strip) {
    const d = Math.abs(wrapAngle(s.heading - strip.hdg));
    align = Math.min(d, Math.abs(Math.PI - d));              // either direction counts
  }
  const onRunway = !!strip && align < 0.45;
  let quality = 100;
  quality -= Math.max(0, sink - 1.2) * 16;
  quality -= Math.max(0, bankDeg - 6) * 2.4;
  quality -= Math.max(0, s.speed - 38) * 1.6;
  quality -= Math.max(0, Math.abs(s.pitch) - 0.22) * 120;
  if (!onRunway) quality -= 45;
  quality = clamp(quality, 0, 100);
  const crashed = sink > 7.5 || bankDeg > 42 || s.speed > 58
    || (!onRunway && sink > 4.2) || s.damage >= 100;
  const damage = crashed ? 100
    : clamp(Math.max(0, sink - 2.2) * 7 + Math.max(0, bankDeg - 14) * 0.8
      + (onRunway ? 0 : 9), 0, 60);
  const cargoLoss = clamp(Math.max(0, sink - 1.6) * 9 + Math.max(0, bankDeg - 18) * 0.7, 0, 70);
  const label = crashed ? 'CRASH'
    : quality >= 88 ? 'GREASED IT'
    : quality >= 70 ? 'SMOOTH'
    : quality >= 48 ? 'FIRM'
    : quality >= 26 ? 'ROUGH' : 'HARD ARRIVAL';
  return { sink, bankDeg, speed: s.speed, stripId, onRunway, align, quality, damage, cargoLoss, crashed, label };
}
