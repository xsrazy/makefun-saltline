// Static world geometry, built once from the heightfield: terrain, sea,
// runway strips with markings and edge lights, pine forest, the village
// huts by each strip, the striped lighthouse and drifting cloud puffs.

import { WORLD, STRIPS, LIGHTHOUSE, COLORS } from './config.js';
import { heightAt, terrainColor, headingVec, stripFrame } from './terrain.js';
import { MeshBuilder } from './geo.js';
import { mulberry32, clamp } from './rng.js';

export function buildTerrain() {
  const seg = WORLD.terrainSeg, size = WORLD.terrainSize;
  const step = size / seg, half = size / 2;
  const heights = new Float32Array((seg + 1) * (seg + 1));
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      heights[j * (seg + 1) + i] = heightAt(-half + i * step, -half + j * step);
    }
  }
  const pos = [], nor = [], col = [];
  const H = (i, j) => heights[clamp(j, 0, seg) * (seg + 1) + clamp(i, 0, seg)];
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const x0 = -half + i * step, z0 = -half + j * step;
      const x1 = x0 + step, z1 = z0 + step;
      const corners = [
        [x0, H(i, j), z0], [x1, H(i + 1, j), z0],
        [x1, H(i + 1, j + 1), z1], [x0, H(i, j + 1), z1],
      ];
      // Two triangles; per-corner colour from altitude, normal from slope.
      for (const tri of [[0, 2, 1], [0, 3, 2]]) {
        const [a, b, c] = tri.map((k) => corners[k]);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        for (const p of [a, b, c]) {
          pos.push(p[0], p[1], p[2]);
          nor.push(nx, ny, nz);
          const slope = 1 - Math.abs(ny);
          const cc = terrainColor(p[0], p[2], p[1], slope * 2.2);
          col.push(cc[0], cc[1], cc[2], 0);
        }
      }
    }
  }
  return {
    pos: new Float32Array(pos), nor: new Float32Array(nor),
    col: new Float32Array(col), count: pos.length / 3,
  };
}

export function buildSea() {
  const b = new MeshBuilder();
  const s = 9000;
  // Two-tone checker of big quads gives the water some scale at altitude.
  const cell = 750;
  for (let x = -s; x < s; x += cell) {
    for (let z = -s; z < s; z += cell) {
      const even = ((x / cell + z / cell) % 2 + 2) % 2 === 0;
      const c = even ? [0.12, 0.42, 0.55] : [0.15, 0.47, 0.60];
      b.quad([x, 0, z], [x + cell, 0, z], [x + cell, 0, z + cell], [x, 0, z + cell], c);
    }
  }
  return b.arrays();
}

function buildStrip(b, strip) {
  const [dx, dz] = headingVec(strip.hdg);
  const rx = Math.cos(strip.hdg), rz = Math.sin(strip.hdg);
  const y = strip.h + 0.25;
  const P = (along, cross, lift = 0) => [
    strip.x + dx * along + rx * cross,
    y + lift,
    strip.z + dz * along + rz * cross,
  ];
  const hl = strip.len / 2, hw = strip.wid / 2;
  // Gravel apron, then the darker packed-earth runway on top.
  b.quad(P(-hl - 26, -hw - 16), P(hl + 26, -hw - 16), P(hl + 26, hw + 16), P(-hl - 26, hw + 16),
    [0.55, 0.50, 0.42]);
  b.quad(P(-hl, -hw, 0.12), P(hl, -hw, 0.12), P(hl, hw, 0.12), P(-hl, hw, 0.12),
    [0.23, 0.23, 0.25]);
  // Threshold bars and centreline dashes in ivory paint.
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const a0 = end * (hl - 26), a1 = end * (hl - 6);
      b.quad(P(a0, i * 5.4 - 1.6, 0.3), P(a1, i * 5.4 - 1.6, 0.3),
        P(a1, i * 5.4 + 1.6, 0.3), P(a0, i * 5.4 + 1.6, 0.3), COLORS.ivory);
    }
  }
  for (let a = -hl + 44; a < hl - 40; a += 36) {
    b.quad(P(a, -1.1, 0.3), P(a + 18, -1.1, 0.3), P(a + 18, 1.1, 0.3), P(a, 1.1, 0.3), COLORS.ivory);
  }
  // Edge lights: small emissive amber posts down both sides.
  for (let a = -hl; a <= hl; a += 46) {
    for (const side of [-1, 1]) {
      const p = P(a, side * (hw + 3));
      b.box(p[0], p[1] + 0.8, p[2], 0.45, 0.8, 0.45, [1.0, 0.72, 0.25], 0, 0.9);
    }
  }
  // Windsock pole near the threshold.
  const wp = P(-hl + 30, hw + 14);
  b.cylinder(wp[0], y, y + 9, wp[2], 0.18, 0.18, [0.85, 0.85, 0.85], 6);
  b.box(wp[0] + 2.2, y + 8.4, wp[2], 2.2, 0.55, 0.55, COLORS.rust);
}

function buildHuts(b, strip, rng) {
  const [dx, dz] = headingVec(strip.hdg);
  const rx = Math.cos(strip.hdg), rz = Math.sin(strip.hdg);
  const n = strip.id === 'home' ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const along = -strip.len / 3 + i * 52 + rng() * 18;
    const cross = strip.wid / 2 + 44 + rng() * 30;
    const x = strip.x + dx * along + rx * cross;
    const z = strip.z + dz * along + rz * cross;
    const ground = heightAt(x, z);
    const w = 6 + rng() * 4, d = 5 + rng() * 3, hgt = 3.6 + rng() * 1.6;
    const wall = rng() < 0.5 ? [0.88, 0.82, 0.70] : [0.80, 0.72, 0.58];
    b.box(x, ground + hgt / 2, z, w / 2, hgt / 2, d / 2, wall, strip.hdg);
    // Pitched roof: two slabs meeting at a ridge.
    const roofC = rng() < 0.6 ? COLORS.rust : COLORS.teal;
    const yaw = strip.hdg;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const local = (lx, ly, lz) => [x + lx * cs + lz * sn, ground + ly, z - lx * sn + lz * cs];
    const eave = d / 2 + 0.8, ridgeY = hgt + 2.0;
    b.quad(local(-w / 2 - 0.6, hgt, -eave), local(w / 2 + 0.6, hgt, -eave),
      local(w / 2 + 0.6, ridgeY, 0), local(-w / 2 - 0.6, ridgeY, 0), roofC);
    b.quad(local(w / 2 + 0.6, hgt, eave), local(-w / 2 - 0.6, hgt, eave),
      local(-w / 2 - 0.6, ridgeY, 0), local(w / 2 + 0.6, ridgeY, 0), roofC);
  }
  // Fuel drums and crates by the apron.
  for (let i = 0; i < 5; i++) {
    const along = -40 + i * 9, cross = -(strip.wid / 2 + 12);
    const x = strip.x + dx * along + rx * cross;
    const z = strip.z + dz * along + rz * cross;
    b.cylinder(x, strip.h, strip.h + 1.6, z, 0.8, 0.8, i % 2 ? COLORS.mustard : COLORS.teal, 8);
  }
}

function buildLighthouse(b) {
  const { x, z, baseH, towerH } = LIGHTHOUSE;
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y0 = baseH + (towerH * i) / bands;
    const y1 = baseH + (towerH * (i + 1)) / bands;
    const r0 = 5.2 - i * 0.42, r1 = 5.2 - (i + 1) * 0.42;
    b.cylinder(x, y0, y1, z, r0, r1, i % 2 ? COLORS.ivory : COLORS.rust, 14);
  }
  const topY = baseH + towerH;
  b.cylinder(x, topY, topY + 1.2, z, 3.6, 3.6, COLORS.ink, 14);          // gallery
  b.cylinder(x, topY + 1.2, topY + 5.4, z, 2.2, 2.2, [1.0, 0.85, 0.45], 10, 1.0); // lamp room
  b.cone(x, topY + 5.4, topY + 9.5, z, 3.0, COLORS.ink, 12);             // cap
  // Keeper's cottage at the foot of the tower.
  const cx = x - 22, cz = z + 14, g = heightAt(cx, cz);
  b.box(cx, g + 2.4, cz, 6, 2.4, 4.5, COLORS.ivory, 0.4);
  b.cone(cx, g + 4.8, g + 8.2, cz, 7.2, COLORS.rust, 4);
}

function buildForest(b, rng) {
  let placed = 0, guard = 0;
  while (placed < 900 && guard++ < 9000) {
    const x = (rng() * 2 - 1) * WORLD.islandRX * 1.02;
    const z = (rng() * 2 - 1) * WORLD.islandRZ * 1.02;
    const h = heightAt(x, z);
    if (h < 6 || h > 300) continue;
    // Keep clearings around the strips and the lighthouse.
    let clear = true;
    for (const strip of STRIPS) {
      if (stripFrame(strip, x, z).dist < strip.wid * 2.4 + 26) { clear = false; break; }
    }
    if (!clear || Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 60) continue;
    const s = 0.75 + rng() * 0.9;
    const green = [0.16 + rng() * 0.10, 0.34 + rng() * 0.14, 0.18 + rng() * 0.06];
    b.cylinder(x, h - 0.5, h + 2.6 * s, z, 0.35 * s, 0.28 * s, [0.36, 0.26, 0.18], 5);
    b.cone(x, h + 2.0 * s, h + 8.5 * s, z, 2.6 * s, green, 7);
    b.cone(x, h + 5.2 * s, h + 11.5 * s, z, 1.8 * s, green, 7);
    placed++;
  }
}

// Cloud puffs: flattened white boxes clustered, drawn with alpha.
export function buildClouds() {
  const rng = mulberry32(WORLD.seed + 777);
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const cx = (rng() * 2 - 1) * 2600, cz = (rng() * 2 - 1) * 2200;
    const cy = 520 + rng() * 260;
    const b = new MeshBuilder();
    const puffs = 7 + Math.floor(rng() * 5);
    for (let p = 0; p < puffs; p++) {
      const px = (rng() * 2 - 1) * 80, pz = (rng() * 2 - 1) * 40;
      const w = 26 + rng() * 44;
      b.box(px, (rng() * 2 - 1) * 10, pz, w, 10 + rng() * 9, w * 0.62,
        [0.98, 0.96, 0.94], 0, 0.45);
    }
    clouds.push({ mesh: b.arrays(), x: cx, y: cy, z: cz, drift: 1.5 + rng() * 2.5 });
  }
  return clouds;
}

export function buildWorld() {
  const rng = mulberry32(WORLD.seed + 31);
  const b = new MeshBuilder();
  for (const strip of STRIPS) { buildStrip(b, strip); buildHuts(b, strip, rng); }
  buildLighthouse(b);
  buildForest(b, rng);
  return b.arrays();
}
