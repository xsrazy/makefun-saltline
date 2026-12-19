// A tiny triangle-soup builder. Every mesh in the game — terrain, trees,
// runway, lighthouse, the plane itself — is pushed through MeshBuilder
// with per-vertex colour and an emissive channel, then uploaded once.

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
  }

  tri(a, b, c, color, emissive = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2], emissive);
    }
  }

  // Quad a-b-c-d (counter-clockwise seen from outside), flat colour.
  quad(a, b, c, d, color, emissive = 0) {
    this.tri(a, b, c, color, emissive);
    this.tri(a, c, d, color, emissive);
  }

  // Axis-aligned box centred at (x,y,z) with half extents, optionally
  // yaw-rotated around its centre. colors: single colour or {top, side}.
  box(x, y, z, hx, hy, hz, color, yaw = 0, emissive = 0) {
    const top = color.top || color, side = color.side || color;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const corner = (sx, sy, sz) => {
      const lx = sx * hx, lz = sz * hz;
      return [x + lx * cs + lz * sn, y + sy * hy, z - lx * sn + lz * cs];
    };
    const c000 = corner(-1, -1, -1), c100 = corner(1, -1, -1);
    const c110 = corner(1, -1, 1), c010 = corner(-1, -1, 1);
    const c001 = corner(-1, 1, -1), c101 = corner(1, 1, -1);
    const c111 = corner(1, 1, 1), c011 = corner(-1, 1, 1);
    this.quad(c001, c101, c111, c011, top, emissive);      // top
    this.quad(c100, c000, c010, c110, side, emissive);     // bottom
    this.quad(c000, c100, c101, c001, side, emissive);     // -z
    this.quad(c110, c010, c011, c111, side, emissive);     // +z
    this.quad(c100, c110, c111, c101, side, emissive);     // +x
    this.quad(c010, c000, c001, c011, side, emissive);     // -x
  }

  // Tapered prism along local -Z (nose direction): the rear (+Z) face is
  // scaled by `taper`, used for the fuselage tail cone.
  prism(x, y, z, hx, hy, len, taper, color, emissive = 0) {
    const zf = z - len / 2, zb = z + len / 2;
    const bx = hx * taper, by = hy * taper;
    const f = [[x - hx, y - hy, zf], [x + hx, y - hy, zf], [x + hx, y + hy, zf], [x - hx, y + hy, zf]];
    const b = [[x - bx, y - by, zb], [x + bx, y - by, zb], [x + bx, y + by, zb], [x - bx, y + by, zb]];
    this.quad(f[3], f[2], b[2], b[3], color, emissive);    // top
    this.quad(f[1], f[0], b[0], b[1], color, emissive);    // bottom
    this.quad(f[1], f[2], b[2], b[1], color, emissive);    // right
    this.quad(f[0], f[3], b[3], b[0], color, emissive);    // left
    this.quad(f[0], f[1], f[2], f[3], color, emissive);    // nose cap
    this.quad(b[1], b[0], b[3], b[2], color, emissive);    // tail cap
  }

  // Vertical cylinder (lighthouse, tree trunks, windsock pole).
  cylinder(x, y0, y1, z, r0, r1, color, seg = 10, emissive = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      this.quad(p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), color, emissive);
    }
    // top cap fan
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([x, y1, z],
        [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1],
        [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1], color, emissive);
    }
  }

  // Cone (pine trees, roofs).
  cone(x, y0, y1, z, r, color, seg = 8) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([x + Math.cos(a0) * r, y0, z + Math.sin(a0) * r],
        [x + Math.cos(a1) * r, y0, z + Math.sin(a1) * r],
        [x, y1, z], color);
    }
  }

  // Flat disc facing -Z/+Z (propeller blur, wheels seen side-on).
  disc(x, y, z, r, color, seg = 24, emissive = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([x, y, z],
        [x + Math.cos(a0) * r, y + Math.sin(a0) * r, z],
        [x + Math.cos(a1) * r, y + Math.sin(a1) * r, z], color, emissive);
    }
  }

  get vertexCount() { return this.pos.length / 3; }

  arrays() {
    return {
      pos: new Float32Array(this.pos),
      nor: new Float32Array(this.nor),
      col: new Float32Array(this.col),
      count: this.vertexCount,
    };
  }
}

// A ring/gate torus centred at (x,y,z), facing along heading `hdg`.
// Tube radius small; emissive so it reads from kilometres away.
export function ringMesh(x, y, z, r, hdg, color, emissive = 0.85) {
  const b = new MeshBuilder();
  const seg = 36, tube = 1.15, tubeSeg = 6;
  const fx = Math.sin(hdg), fz = -Math.cos(hdg);       // facing direction
  const rx = Math.cos(hdg), rz = Math.sin(hdg);        // ring-plane right
  const point = (a, t) => {
    const cx = x + rx * Math.cos(a) * r, cy = y + Math.sin(a) * r, cz = z + rz * Math.cos(a) * r;
    const ox = rx * Math.cos(a) * Math.cos(t) + fx * Math.sin(t);
    const oy = Math.sin(a) * Math.cos(t);
    const oz = rz * Math.cos(a) * Math.cos(t) + fz * Math.sin(t);
    return [cx + ox * tube, cy + oy * tube, cz + oz * tube];
  };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    for (let j = 0; j < tubeSeg; j++) {
      const t0 = (j / tubeSeg) * Math.PI * 2, t1 = ((j + 1) / tubeSeg) * Math.PI * 2;
      b.quad(point(a0, t0), point(a1, t0), point(a1, t1), point(a0, t1), color, emissive);
    }
  }
  return b.arrays();
}
