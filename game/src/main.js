// SALTLINE — The Last Air Courier.
// Entry point: builds the island, wires input/physics/missions/audio,
// and runs the frame loop. States: title -> brief -> fly -> done/failed,
// with pause. A ?shot=cover|cockpit|survey|rescue URL freezes a
// deterministic scene for screenshots instead.

import { STRIPS, GATES, SURVEY_RINGS } from './config.js';
import { buildTerrain, buildSea, buildWorld, buildClouds } from './world.js';
import { buildPlane, buildProp, buildPropDisc, buildFlaps } from './plane.js';
import { ringMesh } from './geo.js';
import { Renderer } from './render.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { newFlightState, stepFlight } from './physics.js';
import { MISSIONS, newMissionState, stepMission } from './missions.js';
import {
  drawFlightHud, drawTitle, drawBrief, drawResult, drawPause,
} from './hud.js';
import { shotName, buildShot } from './shots.js';
import * as M from './mat.js';
import { clamp } from './rng.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hud = hudCanvas.getContext('2d');

let renderer;
try {
  renderer = new Renderer(glCanvas);
} catch (err) {
  document.getElementById('fallback').style.display = 'grid';
  throw err;
}

const meshes = {
  terrain: renderer.upload(buildTerrain()),
  sea: renderer.upload(buildSea()),
  world: renderer.upload(buildWorld()),
  plane: renderer.upload(buildPlane()),
  prop: renderer.upload(buildProp()),
  propDisc: renderer.upload(buildPropDisc()),
  flaps: renderer.upload(buildFlaps()),
  gates: GATES.map((g) => renderer.upload(ringMesh(g.x, g.y, g.z, g.r, g.hdg, [1.0, 0.70, 0.20]))),
  rings: SURVEY_RINGS.map((r) => renderer.upload(ringMesh(r.x, r.y, r.z, r.r, r.hdg, [0.20, 0.95, 0.90]))),
  clouds: buildClouds().map((c) => ({ ...c, mesh: renderer.upload(c.mesh) })),
};

const input = new Input(glCanvas);
const audio = new GameAudio();
const camera = new Camera();

let screen = 'title';            // title | brief | fly | result
let paused = false;
let selected = 0;
let mission = newMissionState(MISSIONS[0]);
let flight = newFlightState(STRIPS[0]);
let frozen = false;
let prevGateCount = 0, prevRingCount = 0, prevPickup = false;

const shot = buildShot(shotName() || '');
if (shot) {
  mission = shot.mission;
  flight = shot.flight;
  camera.mode = shot.cameraMode;
  screen = 'fly';
  frozen = true;
  camera.snapBehind(flight);
  // Settle the chase camera onto its mark before the first frame.
  for (let i = 0; i < 90; i++) camera.update(flight, 1.6, 1 / 30);
}

function startMission(idx) {
  selected = idx;
  mission = newMissionState(MISSIONS[idx]);
  const strip = STRIPS.find((s) => s.id === MISSIONS[idx].startStrip);
  flight = newFlightState(strip);
  flight.fuel = MISSIONS[idx].fuel;
  flight.wind = [...MISSIONS[idx].wind];
  camera.mode = 'chase';
  camera.snapBehind(flight);
  prevGateCount = 0; prevRingCount = 0; prevPickup = false;
  screen = 'brief';
  paused = false;
}

function handleKeys() {
  for (const key of input.takePressed()) {
    audio.ensure();
    if (frozen) return;
    if (screen === 'title') {
      if (key === '1' || key === '2' || key === '3') selected = Number(key) - 1;
      if (key === 'enter') startMission(selected);
    } else if (screen === 'brief') {
      if (key === 'enter') { screen = 'fly'; mission.phase = 'fly'; }
      if (key === 'escape') screen = 'title';
    } else if (screen === 'fly') {
      if (key === 'p') paused = !paused;
      if (key === 'c') camera.toggle();
      if (key === 'f') flight.flaps = !flight.flaps;
      if (key === 'b') flight.brake = !flight.brake;
      if (key === 'r') startMission(selected);
      if (key === 'escape') { screen = 'title'; paused = false; }
      if (key === 'm') audio.muted = !audio.muted;
    } else if (screen === 'result') {
      if (key === 'enter') startMission(selected);
      if (key === '1' || key === '2' || key === '3') startMission(Number(key) - 1);
      if (key === 'escape') screen = 'title';
    }
  }
}

let last = performance.now();
let accumulator = 0;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = clamp((nowMs - last) / 1000, 0, 0.1);
  last = nowMs;
  handleKeys();

  // Mouse-drag look: offsets ease back to centre when released.
  if (input.dragging) {
    camera.lookYaw = clamp(camera.lookYaw + input.dragDX * 0.004, -1.4, 1.4);
    camera.lookPitch = clamp(camera.lookPitch + input.dragDY * 0.003, -0.7, 0.7);
  } else {
    camera.lookYaw *= Math.max(0, 1 - 2.4 * dt);
    camera.lookPitch *= Math.max(0, 1 - 2.4 * dt);
  }
  input.dragDX = 0; input.dragDY = 0;

  if (screen === 'fly' && !paused && !frozen) {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      accumulator -= step;
      const prevPos = [...flight.pos];
      const event = stepFlight(flight, input.axes(), step);
      stepMission(mission, flight, prevPos, event, nowMs / 1000);
      if (event === 'touchdown') {
        audio.thud(flight.lastTouchdown.sink);
        camera.shake = clamp(flight.lastTouchdown.sink / 6, 0.1, 1);
      }
      if (event === 'crash') { audio.thud(7); camera.shake = 1.4; }
      if (mission.gateIndex > prevGateCount) { prevGateCount = mission.gateIndex; audio.gate(); }
      if (mission.ringIndex > prevRingCount) { prevRingCount = mission.ringIndex; audio.ring(); }
      if (mission.pickedUp && !prevPickup) { prevPickup = true; audio.pickup(); }
      if (mission.phase === 'done' || mission.phase === 'failed') {
        screen = 'result';
        if (mission.phase === 'done') audio.fanfare();
        break;
      }
    }
    audio.update(flight, dt);
  }

  // --- render ---------------------------------------------------------
  const aspect = renderer.resize();
  const cam = camera.update(flight, aspect, frozen ? 1 / 60 : Math.max(dt, 1 / 240));
  renderer.begin(cam.pos, cam.view, cam.proj, mission.def.timeOfDay);
  renderer.draw(meshes.sea);
  renderer.draw(meshes.terrain);
  renderer.draw(meshes.world);
  // Objective rings: the next one burns bright, the rest wait dimmer.
  if (mission.def.id === 1) {
    meshes.gates.forEach((g, i) => {
      if (i >= mission.gateIndex) renderer.draw(g, M.identity(), i === mission.gateIndex ? 1 : 0.45);
    });
  }
  if (mission.def.id === 2) {
    meshes.rings.forEach((r, i) => {
      if (i >= mission.ringIndex) renderer.draw(r, M.identity(), i === mission.ringIndex ? 1 : 0.4);
    });
  }
  // Clouds drift slowly east; frozen in shot mode.
  const drift = frozen ? 0 : nowMs / 1000;
  for (const c of meshes.clouds) {
    const x = ((c.x + drift * c.drift + 3200) % 6400) - 3200;
    renderer.draw(c.mesh, M.translate(x, c.y, c.z), 0.60);
  }
  // The plane (hidden from its own cockpit), prop and flaps.
  if (camera.mode !== 'cockpit') {
    const model = M.compose(flight.pos, -flight.heading, flight.pitch, -flight.bank);
    renderer.draw(meshes.plane, model);
    const flapModel = M.multiply(model,
      M.multiply(M.translate(0, 1.04, -0.42), M.rotateX(flight.flaps ? 0.55 : 0)));
    renderer.draw(meshes.flaps, flapModel);
    const propModel = M.multiply(model,
      M.multiply(M.translate(0, 0.02, -3.95), M.rotateZ(flight.propAngle)));
    if (flight.rpm > 0.35) {
      renderer.draw(meshes.propDisc,
        M.multiply(model, M.translate(0, 0.02, -3.97)), 0.20);
    }
    renderer.draw(meshes.prop, propModel);
  }

  // --- HUD -------------------------------------------------------------
  const w = glCanvas.clientWidth, h = glCanvas.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (hudCanvas.width !== Math.floor(w * dpr) || hudCanvas.height !== Math.floor(h * dpr)) {
    hudCanvas.width = Math.floor(w * dpr);
    hudCanvas.height = Math.floor(h * dpr);
  }
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
  hud.clearRect(0, 0, w, h);

  const vp = M.multiply(cam.proj, cam.view);
  const project = (p) => {
    const v = [p[0], p[1], p[2], 1];
    const clip = [0, 1, 2, 3].map((r) =>
      vp[r] * v[0] + vp[4 + r] * v[1] + vp[8 + r] * v[2] + vp[12 + r] * v[3]);
    if (clip[3] <= 0) return null;
    return {
      x: (clip[0] / clip[3] * 0.5 + 0.5) * w,
      y: (0.5 - clip[1] / clip[3] * 0.5) * h,
    };
  };

  if (screen === 'title') {
    drawFlightHud(hud, w, h, flight, mission, 'chase', null);
    drawTitle(hud, w, h, selected);
  } else if (screen === 'brief') {
    drawFlightHud(hud, w, h, flight, mission, 'chase', null);
    drawBrief(hud, w, h, mission);
  } else if (screen === 'result') {
    drawFlightHud(hud, w, h, flight, mission, camera.mode, null);
    drawResult(hud, w, h, mission, flight);
  } else {
    drawFlightHud(hud, w, h, flight, mission, camera.mode, project);
    if (paused) drawPause(hud, w, h);
  }
}

requestAnimationFrame(frame);
