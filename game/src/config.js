// SALTLINE — The Last Air Courier: shared tuning constants.
// One fictional mountain island, one mustard utility plane, three contracts.

export const WORLD = {
  seed: 20261219,
  islandRX: 1750,          // island ellipse radii, metres
  islandRZ: 1350,
  terrainSize: 4600,       // heightfield mesh extent
  terrainSeg: 150,
  seaLevel: 0,
};

export const PLANE = {
  stallClean: 25,          // m/s, wings level, no flaps
  stallFlaps: 21,          // m/s with flaps down
  rotateSpeed: 29,         // m/s liftoff rotation
  maxSpeed: 66,            // m/s structural / drag wall
  maxBank: 65 * Math.PI / 180,
  maxPitch: 32 * Math.PI / 180,
  minPitch: -28 * Math.PI / 180,
  thrustAccel: 7.2,        // m/s^2 at full throttle, sea level
  idleDrag: 0.0016,        // quadratic drag coefficient
  flapDrag: 0.0011,
  gravity: 9.81,
  fuelCapacity: 100,       // percent; burn tuned per mission length
  fuelBurn: 0.16,          // percent per second at full throttle
  passengerStallFactor: 1.08,  // rescue return leg: stall speed +8%
  passengerClimbFactor: 0.88,  // ... and climb performance -12%
};

// Landing strips. hdg is the runway direction in radians (0 = north, -Z).
// The terrain heightfield is flattened to `h` around each strip segment.
export const STRIPS = [
  { id: 'home',  name: 'Saltline Field',    x: -720, z: 460,  hdg: Math.PI / 2, len: 460, wid: 34, h: 16 },
  { id: 'beach', name: 'Kala Beach Strip',  x: 980,  z: 700,  hdg: Math.PI / 2, len: 380, wid: 30, h: 7 },
  { id: 'light', name: 'Cape Meridian',     x: 1180, z: -720, hdg: 0.35,        len: 360, wid: 30, h: 12 },
];

export const LIGHTHOUSE = { x: 1330, z: -880, baseH: 26, towerH: 46 };

// Medicine-run gates (mission 1): fly through both, then land at the beach.
export const GATES = [
  { x: -120, y: 150, z: 560, r: 42, hdg: Math.PI / 2 },
  { x: 480,  y: 120, z: 660, r: 42, hdg: Math.PI / 2 },
];

// Survey rings (mission 2): six rings threaded through the mountain valley.
export const SURVEY_RINGS = [
  { x: -420, y: 310, z: -60,  r: 34, hdg: 0.9 },
  { x: -140, y: 345, z: -330, r: 34, hdg: 0.7 },
  { x: 190,  y: 400, z: -470, r: 32, hdg: 1.15 },
  { x: 520,  y: 370, z: -380, r: 32, hdg: 1.9 },
  { x: 700,  y: 300, z: -80,  r: 34, hdg: 2.6 },
  { x: 430,  y: 270, z: 210,  r: 34, hdg: 3.6 },
];

export const SCORE = {
  total: 10000,
  objective: 4200,
  landing: 1800,
  precision: 1600,
  condition: 1200,
  fuel: 600,
  time: 600,
};

export function gradeFor(score) {
  if (score >= 8800) return 'S';
  if (score >= 7200) return 'A';
  if (score >= 5200) return 'B';
  return 'C';
}

export const COLORS = {
  mustard: [0.98, 0.72, 0.16],
  ivory: [0.96, 0.92, 0.82],
  ink: [0.13, 0.15, 0.18],
  teal: [0.10, 0.45, 0.50],
  rust: [0.78, 0.32, 0.18],
};
