// The three contracts. Same island, same plane, three different jobs:
// a fragile medicine run, a precision survey, and a two-landing rescue
// that ends at dusk with a heavier plane. A safe landing at the right
// strip is the win condition of every contract; running the tank dry
// turns the last leg into a glide, not an instant failure.

import { GATES, SURVEY_RINGS, STRIPS, SCORE, gradeFor } from './config.js';
import { clamp } from './rng.js';

export const MISSIONS = [
  {
    id: 1,
    title: 'CONTRACT 1 — MEDICINE RUN',
    brief: [
      'A fever is burning through Kala village. The medicine is in',
      'your cargo pod: fly east through both amber gates so the',
      'village watch can see you coming, then land at Kala Beach',
      'Strip. Rough banks and hard landings break the vials.',
    ],
    startStrip: 'home',
    endStrip: 'beach',
    timeOfDay: 0.42,           // late morning
    wind: [1.2, 0.6],
    fuel: 100,
    parTime: 300,
  },
  {
    id: 2,
    title: 'CONTRACT 2 — VALLEY SURVEY',
    brief: [
      'The cartographers want the mountain valley mapped. Thread',
      'all six survey rings in order — centred, aligned and at a',
      'steady survey speed — then come home to Saltline Field.',
      'A crosswind is blowing down the valley. Mind the ridges.',
    ],
    startStrip: 'home',
    endStrip: 'home',
    timeOfDay: 0.58,           // afternoon
    wind: [4.5, -2.0],
    fuel: 100,
    parTime: 420,
  },
  {
    id: 3,
    title: 'CONTRACT 3 — THE LAST LIGHT',
    brief: [
      'The Cape Meridian keeper has broken his leg and the light',
      'must not go dark. Land at the cape strip, stop in the',
      'marked zone to take him aboard, then fly him home into',
      'the dusk. With a passenger the plane stalls sooner and',
      'climbs slower. Land safely at Saltline Field.',
    ],
    startStrip: 'home',
    endStrip: 'home',
    timeOfDay: 0.86,           // dusk
    wind: [-2.0, 1.0],
    fuel: 100,
    parTime: 480,
  },
];

export function newMissionState(def) {
  return {
    def,
    phase: 'brief',            // brief | fly | done | failed
    time: 0,
    gateIndex: 0,
    ringIndex: 0,
    ringScores: [],
    pickedUp: false,
    landedAtCape: false,
    message: '',
    messageUntil: 0,
    objectiveScore: 0,
    landingQuality: null,
    result: null,
    failReason: '',
  };
}

export function objectiveText(m, s) {
  const d = m.def;
  if (d.id === 1) {
    if (m.gateIndex < GATES.length) return `Fly through gate ${m.gateIndex + 1} of ${GATES.length}`;
    return 'Land at Kala Beach Strip — gently, the vials are glass';
  }
  if (d.id === 2) {
    if (m.ringIndex < SURVEY_RINGS.length) return `Survey ring ${m.ringIndex + 1} of ${SURVEY_RINGS.length}`;
    return 'Return and land at Saltline Field';
  }
  if (!m.landedAtCape) return 'Land at Cape Meridian strip';
  if (!m.pickedUp) return 'Stop in the marked zone by the cottage';
  return 'Fly the keeper home — land at Saltline Field';
}

// Where the HUD marker points: next gate/ring, or the destination strip.
export function objectiveTarget(m) {
  const d = m.def;
  if (d.id === 1 && m.gateIndex < GATES.length) {
    const g = GATES[m.gateIndex];
    return { x: g.x, y: g.y, z: g.z, ring: g };
  }
  if (d.id === 2 && m.ringIndex < SURVEY_RINGS.length) {
    const r = SURVEY_RINGS[m.ringIndex];
    return { x: r.x, y: r.y, z: r.z, ring: r };
  }
  const stripId = d.id === 3 && !m.pickedUp ? 'light' : d.endStrip;
  const strip = STRIPS.find((st) => st.id === stripId);
  return { x: strip.x, y: strip.h + 6, z: strip.z, strip };
}

// Did the segment prev->pos cross the ring plane inside the ring?
// Returns null, or {offset} = distance from ring centre at crossing.
export function ringCrossing(ring, prev, pos) {
  const fx = Math.sin(ring.hdg), fz = -Math.cos(ring.hdg);
  const side = (p) => (p[0] - ring.x) * fx + (p[2] - ring.z) * fz;
  const s0 = side(prev), s1 = side(pos);
  if (s0 === 0 || (s0 < 0) === (s1 < 0)) return null;
  const t = s0 / (s0 - s1);
  const cx = prev[0] + (pos[0] - prev[0]) * t;
  const cy = prev[1] + (pos[1] - prev[1]) * t;
  const cz = prev[2] + (pos[2] - prev[2]) * t;
  const rx = Math.cos(ring.hdg), rz = Math.sin(ring.hdg);
  const dx = (cx - ring.x) * rx + (cz - ring.z) * rz;
  const dy = cy - ring.y;
  const offset = Math.hypot(dx, dy);
  return offset <= ring.r ? { offset } : null;
}

// Survey quality from centring, alignment with the ring heading, and
// holding a steady survey speed (ideal 34 m/s).
export function surveyQuality(ring, offset, s) {
  const centre = 1 - offset / ring.r;
  let dh = Math.abs(s.heading - ring.hdg) % (Math.PI * 2);
  if (dh > Math.PI) dh = Math.PI * 2 - dh;
  const align = clamp(1 - dh / 0.9, 0, 1);
  const speedQ = clamp(1 - Math.abs(s.speed - 34) / 22, 0, 1);
  return clamp(centre * 0.55 + align * 0.25 + speedQ * 0.20, 0, 1);
}

function say(m, text, now) {
  m.message = text;
  m.messageUntil = now + 4.5;
}

// Advance mission logic. `event` comes from stepFlight. Returns nothing;
// read m.phase / m.result for completion.
export function stepMission(m, s, prevPos, event, now) {
  if (m.phase !== 'fly') return;
  m.time += 1 / 60;
  const d = m.def;

  if (event === 'crash') {
    m.phase = 'failed';
    m.failReason = 'The plane is wrecked. The contract is void.';
    return;
  }

  // Gates and rings.
  if (d.id === 1 && m.gateIndex < GATES.length && !s.onGround) {
    const hit = ringCrossing(GATES[m.gateIndex], prevPos, s.pos);
    if (hit) {
      m.gateIndex++;
      m.objectiveScore += 0.30;
      say(m, m.gateIndex < GATES.length
        ? 'Gate clear — the village watch has you in sight.'
        : 'Both gates clear. Kala Beach Strip ahead — bring her in soft.', now);
    }
  }
  if (d.id === 2 && m.ringIndex < SURVEY_RINGS.length && !s.onGround) {
    const ring = SURVEY_RINGS[m.ringIndex];
    const hit = ringCrossing(ring, prevPos, s.pos);
    if (hit) {
      const q = surveyQuality(ring, hit.offset, s);
      m.ringScores.push(q);
      m.ringIndex++;
      m.objectiveScore += q / SURVEY_RINGS.length;
      say(m, `Ring ${m.ringIndex} surveyed — quality ${Math.round(q * 100)}%.`, now);
    }
  }

  // Cargo integrity bleeds under rough handling in mission 1.
  if (d.id === 1 && !s.onGround && Math.abs(s.bank) > 0.85) {
    s.cargo = clamp(s.cargo - 1.6 / 60, 0, 100);
  }

  // Touchdowns.
  if (event === 'touchdown' && s.lastTouchdown) {
    const td = s.lastTouchdown;
    say(m, `Touchdown: ${td.label.toLowerCase()} (sink ${td.sink.toFixed(1)} m/s).`, now);
    if (d.id === 3 && !m.landedAtCape && td.stripId === 'light' && td.onRunway) {
      m.landedAtCape = true;
      m.landingQuality = td.quality;
      say(m, 'Down at the cape. Roll to the marked zone and stop.', now);
    }
  }

  // Rescue pickup: stopped on the cape strip near its centre.
  if (d.id === 3 && m.landedAtCape && !m.pickedUp && s.onGround && s.speed < 0.6
      && s.groundStrip === 'light') {
    const strip = STRIPS.find((st) => st.id === 'light');
    if (Math.hypot(s.pos[0] - strip.x, s.pos[2] - strip.z) < 90) {
      m.pickedUp = true;
      s.passenger = true;
      m.objectiveScore += 0.45;
      say(m, 'Keeper aboard. Heavier now — stall speed up, climb down. Home before dark.', now);
    }
  }

  // Completion: stopped on the destination strip with objectives done.
  const objectivesDone =
    (d.id === 1 && m.gateIndex >= GATES.length) ||
    (d.id === 2 && m.ringIndex >= SURVEY_RINGS.length) ||
    (d.id === 3 && m.pickedUp);
  if (objectivesDone && s.onGround && s.speed < 0.6 && s.groundStrip === d.endStrip
      && s.lastTouchdown && s.lastTouchdown.onRunway) {
    if (d.id === 1) m.objectiveScore += 0.40 * (s.cargo / 100);
    if (d.id === 3) m.objectiveScore += 0.55;
    m.landingQuality = s.lastTouchdown.quality;
    m.result = scoreMission(m, s);
    m.phase = 'done';
  }

  // Stranded: stopped off-strip with no fuel to try again.
  if (s.onGround && s.speed < 0.6 && s.fuel <= 0 && !objectivesDone) {
    m.phase = 'failed';
    m.failReason = 'Out of fuel and down in the rough. The contract is void.';
  }
}

export function scoreMission(m, s) {
  const objective = Math.round(SCORE.objective * clamp(m.objectiveScore, 0, 1));
  const landing = Math.round(SCORE.landing * ((m.landingQuality ?? 50) / 100));
  // Precision: survey quality, cargo integrity, or cape stop, per contract.
  let precision01 = 0.6;
  if (m.def.id === 1) precision01 = s.cargo / 100;
  if (m.def.id === 2 && m.ringScores.length) {
    precision01 = m.ringScores.reduce((a, b) => a + b, 0) / m.ringScores.length;
  }
  if (m.def.id === 3) precision01 = (m.landingQuality ?? 50) / 100;
  const precision = Math.round(SCORE.precision * precision01);
  const condition = Math.round(SCORE.condition * clamp(1 - s.damage / 100, 0, 1));
  const fuel = Math.round(SCORE.fuel * clamp(s.fuel / 100, 0, 1));
  const time = Math.round(SCORE.time * clamp(1 - m.time / (m.def.parTime * 1.8), 0, 1));
  const total = objective + landing + precision + condition + fuel + time;
  return {
    rows: [
      ['Objective', objective, SCORE.objective],
      ['Landing', landing, SCORE.landing],
      ['Precision', precision, SCORE.precision],
      ['Aircraft condition', condition, SCORE.condition],
      ['Fuel remaining', fuel, SCORE.fuel],
      ['Time', time, SCORE.time],
    ],
    total,
    grade: gradeFor(total),
  };
}
