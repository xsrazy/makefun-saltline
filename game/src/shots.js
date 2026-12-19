// Deterministic ?shot= scenes for the entry screenshots. Each one
// freezes the plane mid-moment with the HUD lit: the cover approach to
// the beach strip, the cockpit six-pack, banking through a survey ring,
// and the dusk rescue return with the keeper aboard.

import { STRIPS, SURVEY_RINGS } from './config.js';
import { MISSIONS, newMissionState } from './missions.js';
import { newFlightState } from './physics.js';

export function shotName() {
  const q = new URLSearchParams(window.location.search);
  return q.get('shot');
}

// Returns {mission, flight, cameraMode, freeze:true} or null.
export function buildShot(name) {
  const strip = (id) => STRIPS.find((s) => s.id === id);
  const base = (missionIdx) => {
    const m = newMissionState(MISSIONS[missionIdx]);
    m.phase = 'fly';
    m.messageUntil = Number.POSITIVE_INFINITY;
    return m;
  };

  if (name === 'cover') {
    // Final approach to Kala Beach, gates cleared, medicine aboard.
    const m = base(0);
    m.gateIndex = 2;
    m.time = 212;
    m.message = 'Both gates clear. Kala Beach Strip ahead — bring her in soft.';
    const s = newFlightState(strip('beach'));
    s.pos = [470, 104, 700];
    s.heading = Math.PI / 2; s.pitch = -0.03; s.gamma = -0.055;
    s.bank = 0.10; s.speed = 36; s.throttle = 0.42; s.flaps = true;
    s.fuel = 71; s.cargo = 96; s.onGround = false; s.rpm = 0.62;
    s.vspeed = -2.0; s.propAngle = 0.7;
    return { mission: m, flight: s, cameraMode: 'chase' };
  }

  if (name === 'cockpit') {
    // Short final from the pilot seat, six-pack lit, runway ahead.
    const m = base(0);
    m.gateIndex = 2;
    m.time = 238;
    m.message = 'Kala Beach Strip ahead — bring her in soft.';
    const s = newFlightState(strip('beach'));
    s.pos = [600, 54, 700];
    s.heading = Math.PI / 2; s.pitch = -0.02; s.gamma = -0.05;
    s.bank = 0.03; s.speed = 33; s.throttle = 0.38; s.flaps = true;
    s.fuel = 68; s.cargo = 96; s.onGround = false; s.rpm = 0.58;
    s.vspeed = -1.7; s.propAngle = 1.9;
    return { mission: m, flight: s, cameraMode: 'cockpit' };
  }

  if (name === 'survey') {
    // Banked hard toward the third valley ring, crosswind pushing.
    const m = base(1);
    m.ringIndex = 2;
    m.ringScores = [0.92, 0.87];
    m.time = 176;
    m.message = 'Ring 2 surveyed — quality 87%.';
    const ring = SURVEY_RINGS[2];
    const s = newFlightState(strip('home'));
    s.pos = [ring.x - 190, ring.y + 14, ring.z + 150];
    s.heading = 1.02; s.pitch = 0.02; s.gamma = 0.0;
    s.bank = 0.62; s.speed = 35; s.throttle = 0.66;
    s.fuel = 74; s.onGround = false; s.rpm = 0.78;
    s.vspeed = 0.4; s.propAngle = 2.6; s.wind = [4.5, -2.0];
    return { mission: m, flight: s, cameraMode: 'chase' };
  }

  if (name === 'rescue') {
    // Dusk departure from the cape, keeper aboard, lighthouse astern.
    const m = base(2);
    m.landedAtCape = true;
    m.pickedUp = true;
    m.time = 331;
    m.message = 'Keeper aboard. Heavier now — home before dark.';
    const s = newFlightState(strip('light'));
    s.pos = [1570, 205, -1090];
    s.heading = -2.13; s.pitch = 0.10; s.gamma = 0.07;
    s.bank = -0.34; s.speed = 40; s.throttle = 0.88;
    s.fuel = 57; s.passenger = true; s.onGround = false; s.rpm = 0.92;
    s.vspeed = 2.8; s.propAngle = 4.1;
    return { mission: m, flight: s, cameraMode: 'chase' };
  }

  return null;
}
