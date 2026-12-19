// Minimal column-major mat4 helpers — just what the renderer needs.

export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f;
  o[10] = (far + near) / (near - far); o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}

export function translate(x, y, z) {
  const o = identity(); o[12] = x; o[13] = y; o[14] = z; return o;
}

export function rotateX(a) {
  const c = Math.cos(a), s = Math.sin(a), o = identity();
  o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o;
}

export function rotateY(a) {
  const c = Math.cos(a), s = Math.sin(a), o = identity();
  o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o;
}

export function rotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a), o = identity();
  o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o;
}

export function scale(x, y, z) {
  const o = identity(); o[0] = x; o[5] = y; o[10] = z; return o;
}

// View matrix from eye, target and world up (right-handed, -Z forward).
export function lookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const o = identity();
  o[0] = xx; o[1] = yx; o[2] = zx;
  o[4] = xy; o[5] = yy; o[6] = zy;
  o[8] = xz; o[9] = yz; o[10] = zz;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  return o;
}

// Compose T * Ry * Rx * Rz * S — the plane and prop use this every frame.
export function compose(pos, yaw, pitch, roll, s = 1) {
  let m = translate(pos[0], pos[1], pos[2]);
  m = multiply(m, rotateY(yaw));
  m = multiply(m, rotateX(pitch));
  m = multiply(m, rotateZ(roll));
  if (s !== 1) m = multiply(m, scale(s, s, s));
  return m;
}
