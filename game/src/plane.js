// The courier plane: a mustard-and-ivory high-wing utility taildragger
// built from boxes and prisms. Local axes: -Z nose, +X right wing, +Y up.
// The propeller is a separate mesh so it can spin; flaps are separate too.

import { MeshBuilder } from './geo.js';
import { COLORS } from './config.js';

const M = COLORS.mustard, I = COLORS.ivory, INK = COLORS.ink, TEAL = COLORS.teal;

export function buildPlane() {
  const b = new MeshBuilder();
  // Fuselage: cabin block tapering to the tail, engine cowling at the nose.
  b.prism(0, 0, 1.6, 0.78, 0.85, 5.6, 0.34, M);            // tail cone, tapering aft
  b.box(0, 0.08, -1.15, 0.82, 0.92, 1.55, M);              // cabin
  b.box(0, 0.02, -3.05, 0.72, 0.78, 0.85, I);              // cowling
  b.box(0, -0.62, -0.6, 0.70, 0.34, 2.4, I);               // belly fairing
  // Cheatline stripe down both sides.
  b.box(0.84, -0.12, -0.4, 0.03, 0.16, 2.5, TEAL);
  b.box(-0.84, -0.12, -0.4, 0.03, 0.16, 2.5, TEAL);
  // Windshield and side windows, dark glass with a hint of emissive sky.
  b.box(0, 0.78, -2.28, 0.66, 0.42, 0.10, [0.16, 0.30, 0.38], 0, 0.25);
  b.box(0.84, 0.62, -1.55, 0.03, 0.34, 0.85, [0.16, 0.30, 0.38], 0, 0.25);
  b.box(-0.84, 0.62, -1.55, 0.03, 0.34, 0.85, [0.16, 0.30, 0.38], 0, 0.25);
  b.box(0.84, 0.62, -0.35, 0.03, 0.32, 0.55, [0.16, 0.30, 0.38], 0, 0.25);
  b.box(-0.84, 0.62, -0.35, 0.03, 0.32, 0.55, [0.16, 0.30, 0.38], 0, 0.25);
  // High wing with ivory tips and teal leading-edge band; slight dihedral
  // is faked by raising the outer panels.
  b.box(0, 1.06, -1.35, 2.1, 0.11, 0.95, M);
  b.box(3.55, 1.22, -1.35, 1.55, 0.10, 0.92, M);
  b.box(-3.55, 1.22, -1.35, 1.55, 0.10, 0.92, M);
  b.box(5.35, 1.34, -1.35, 0.42, 0.10, 0.90, I);
  b.box(-5.35, 1.34, -1.35, 0.42, 0.10, 0.90, I);
  b.box(0, 1.06, -2.28, 5.75, 0.115, 0.10, TEAL);
  // Wing struts down to the fuselage.
  for (const s of [-1, 1]) {
    b.box(s * 1.55, 0.28, -1.95, 0.07, 0.85, 0.07, INK);
    b.box(s * 1.55, 0.28, -0.80, 0.07, 0.85, 0.07, INK);
  }
  // Tail: horizontal stabiliser, fin and rudder with ivory flash.
  b.box(0, 0.42, 4.15, 1.85, 0.09, 0.62, M);
  b.box(1.95, 0.42, 4.15, 0.30, 0.09, 0.60, I);
  b.box(-1.95, 0.42, 4.15, 0.30, 0.09, 0.60, I);
  b.box(0, 1.25, 4.05, 0.09, 0.95, 0.85, M);
  b.box(0, 1.95, 4.18, 0.10, 0.30, 0.72, I);
  b.box(0, 1.05, 4.72, 0.08, 0.80, 0.22, TEAL);
  // Fixed gear: legs, spats and wheels; small tail wheel.
  for (const s of [-1, 1]) {
    b.box(s * 0.95, -1.05, -1.75, 0.09, 0.75, 0.09, INK);
    b.box(s * 1.08, -1.62, -1.75, 0.30, 0.42, 0.78, M);    // wheel spat
    b.disc(s * 1.40, -1.78, -1.75, 0.40, INK, 14);
    b.disc(s * 1.41, -1.78, -1.75, 0.17, I, 10);
  }
  b.box(0, -0.55, 4.35, 0.07, 0.4, 0.07, INK);
  b.disc(0.10, -0.95, 4.35, 0.20, INK, 10);
  // Exhaust stub and pitot.
  b.box(0.55, -0.72, -3.3, 0.09, 0.09, 0.4, INK);
  b.box(2.6, 0.95, -2.5, 0.035, 0.035, 0.5, INK);
  // Nav lights: red left, green right, white tail — emissive.
  b.box(-5.78, 1.34, -1.35, 0.09, 0.09, 0.14, [1, 0.15, 0.1], 0, 1.2);
  b.box(5.78, 1.34, -1.35, 0.09, 0.09, 0.14, [0.15, 1, 0.35], 0, 1.2);
  b.box(0, 0.42, 4.82, 0.08, 0.08, 0.08, [1, 1, 1], 0, 1.0);
  return b.arrays();
}

// Two-blade propeller + spinner, origin at the hub, spins around Z.
export function buildProp() {
  const b = new MeshBuilder();
  b.box(0, 0.95, 0, 0.16, 0.95, 0.05, INK);
  b.box(0, -0.95, 0, 0.16, 0.95, 0.05, INK);
  b.box(0, 1.78, 0, 0.17, 0.14, 0.055, M);
  b.box(0, -1.78, 0, 0.17, 0.14, 0.055, M);
  b.cylinder(0, -0.16, 0.16, 0, 0.30, 0.30, I, 12);
  return b.arrays();
}

// Translucent blur disc shown when the prop is turning fast.
export function buildPropDisc() {
  const b = new MeshBuilder();
  b.disc(0, 0, 0, 1.95, [0.25, 0.25, 0.28], 28);
  return b.arrays();
}

// Flap panels, hinged at the wing trailing edge; drawn rotated when down.
export function buildFlaps() {
  const b = new MeshBuilder();
  b.box(1.55, 0, 0.34, 1.45, 0.07, 0.34, I);
  b.box(-1.55, 0, 0.34, 1.45, 0.07, 0.34, I);
  return b.arrays();
}
