// Chase and cockpit cameras. The chase camera trails behind and above
// the plane with lag, leaning into the bank; the cockpit camera sits at
// the pilot's eyes and rolls with the airframe.

import * as M from './mat.js';
import { clamp, lerp, lerpAngle } from './rng.js';

export class Camera {
  constructor() {
    this.mode = 'chase';       // 'chase' | 'cockpit'
    this.pos = [0, 60, 0];
    this.heading = 0;
    this.lookYaw = 0;          // mouse-drag look offset
    this.lookPitch = 0;
    this.shake = 0;
  }

  toggle() {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    return this.mode;
  }

  // Returns {pos, view, proj} for the renderer.
  update(s, aspect, dt) {
    const fov = this.mode === 'cockpit' ? 1.18 : 1.05;
    const proj = M.perspective(fov, aspect, 0.4, 12000);
    if (this.mode === 'cockpit') {
      const fwd = [
        Math.sin(s.heading) * Math.cos(s.pitch),
        Math.sin(s.pitch),
        -Math.cos(s.heading) * Math.cos(s.pitch),
      ];
      const eye = [s.pos[0] + fwd[0] * 0.4, s.pos[1] + 1.05, s.pos[2] + fwd[2] * 0.4];
      const target = [eye[0] + fwd[0] * 100, eye[1] + fwd[1] * 100, eye[2] + fwd[2] * 100];
      // Up vector rolled by the bank so the horizon tilts in the cockpit.
      const right = [Math.cos(s.heading), 0, Math.sin(s.heading)];
      const up = [
        right[0] * Math.sin(s.bank),
        Math.cos(s.bank),
        right[2] * Math.sin(s.bank),
      ];
      return { pos: eye, view: M.lookAt(eye, target, up), proj };
    }

    // Chase: desired spot behind the plane, eased toward each frame.
    this.heading = lerpAngle(this.heading, s.heading + this.lookYaw, Math.min(1, 3.2 * dt));
    const dist = 20 + s.speed * 0.11;
    const height = 6.2 + clamp(-s.gamma, -0.2, 0.4) * 14 + this.lookPitch * 10;
    const desired = [
      s.pos[0] - Math.sin(this.heading) * dist,
      s.pos[1] + height,
      s.pos[2] + Math.cos(this.heading) * dist,
    ];
    const k = Math.min(1, 4.5 * dt);
    this.pos = [
      lerp(this.pos[0], desired[0], k),
      lerp(this.pos[1], desired[1], k),
      lerp(this.pos[2], desired[2], k),
    ];
    const shakeAmp = this.shake * 0.35;
    const eye = [
      this.pos[0] + (Math.random() - 0.5) * shakeAmp,
      this.pos[1] + (Math.random() - 0.5) * shakeAmp,
      this.pos[2] + (Math.random() - 0.5) * shakeAmp,
    ];
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const look = [
      s.pos[0] + Math.sin(s.heading) * 16,
      s.pos[1] + 1.6 + Math.sin(s.gamma) * 18,
      s.pos[2] - Math.cos(s.heading) * 16,
    ];
    const up = [0, 1, 0];
    // Lean the horizon a little into the bank, in world space.
    const right = [Math.cos(this.heading), 0, Math.sin(this.heading)];
    up[0] = right[0] * Math.sin(s.bank) * 0.28;
    up[2] = right[2] * Math.sin(s.bank) * 0.28;
    return { pos: eye, view: M.lookAt(eye, look, up), proj };
  }

  snapBehind(s) {
    this.heading = s.heading;
    this.pos = [
      s.pos[0] - Math.sin(s.heading) * 30,
      s.pos[1] + 9,
      s.pos[2] + Math.cos(s.heading) * 30,
    ];
  }
}
