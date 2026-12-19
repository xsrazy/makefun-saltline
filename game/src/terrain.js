// The island heightfield: an elliptical mountain island with flattened
// runway pads. heightAt() is the single source of truth — the mesh, the
// collision test and the landing classifier all read the same function.

import { WORLD, STRIPS, LIGHTHOUSE } from './config.js';
import { fbm, clamp, lerp } from './rng.js';

// Direction a heading points, in world space. Heading 0 = north (-Z).
export function headingVec(hdg) {
  return [Math.sin(hdg), -Math.cos(hdg)];
}

// Distance from point (x,z) to a strip's centre segment, plus the
// along-track / cross-track coordinates used by landing checks.
export function stripFrame(strip, x, z) {
  const [dx, dz] = headingVec(strip.hdg);
  const px = x - strip.x, pz = z - strip.z;
  const along = px * dx + pz * dz;
  const cross = -px * dz + pz * dx;
  const clampedAlong = clamp(along, -strip.len / 2, strip.len / 2);
  const ex = px - dx * clampedAlong, ez = pz - dz * clampedAlong;
  return { along, cross, dist: Math.hypot(ex, ez) };
}

function rawHeight(x, z) {
  const nx = x / WORLD.islandRX, nz = z / WORLD.islandRZ;
  const r = Math.sqrt(nx * nx + nz * nz);
  if (r > 1.35) return -14;
  // Island dome: high spine through the middle, falling to the coast.
  const dome = Math.pow(clamp(1 - r * r, 0, 1), 1.8);
  const ridge = fbm(x * 0.0011 + 7.3, z * 0.0011 - 2.1, WORLD.seed, 5);
  const detail = fbm(x * 0.006, z * 0.006, WORLD.seed + 55, 3);
  let h = dome * (90 + ridge * 660) + detail * 22 * dome;
  // A valley carved along the survey route keeps the rings flyable.
  const valley = Math.exp(-Math.pow((z + 260 - x * 0.18) / 360, 2));
  h *= 1 - valley * 0.55 * dome;
  // Gentle shelves along every strip's approach corridor (the centreline
  // extended past both thresholds) so finals are not cliff walls, while
  // the mountain spine between strips stays tall. Plus a cape headland.
  for (const strip of STRIPS) {
    const [dx, dz] = headingVec(strip.hdg);
    const px = x - strip.x, pz = z - strip.z;
    const along = clamp(px * dx + pz * dz, -(strip.len / 2 + 520), strip.len / 2 + 520);
    const ex = px - dx * along, ez = pz - dz * along;
    const d2 = ex * ex + ez * ez;
    h = lerp(h, strip.h + 3, Math.exp(-d2 / (2 * 300 ** 2)) * 0.92);
  }
  h = lerp(h, 30, Math.exp(-((x - 1250) ** 2 + (z + 800) ** 2) / (2 * 380 ** 2)) * 0.55);
  // Underwater falloff past the shoreline.
  if (r > 0.98) h = lerp(h, -16, clamp((r - 0.98) / 0.3, 0, 1));
  return h;
}

export function heightAt(x, z) {
  let h = rawHeight(x, z);
  // Flatten a pad around every runway so strips sit level in the terrain.
  for (const strip of STRIPS) {
    const f = stripFrame(strip, x, z);
    const blendR = strip.wid * 2.6;
    if (f.dist < blendR + 90) {
      const t = clamp(1 - Math.max(0, f.dist - blendR) / 90, 0, 1);
      h = lerp(h, strip.h, t * t * (3 - 2 * t));
    }
  }
  // Lighthouse rock.
  const dl = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (dl < 130) h = lerp(h, LIGHTHOUSE.baseH, clamp(1 - dl / 130, 0, 1) ** 2 * 0.9);
  return h;
}

// Vertex colour by altitude and slope: sand, grass, scrub, rock, snowcap.
export function terrainColor(x, z, h, slope) {
  const n = fbm(x * 0.01, z * 0.01, WORLD.seed + 9, 2);
  let c;
  if (h < 2.5) c = [0.78, 0.71, 0.52];                    // wet sand
  else if (h < 60) c = [0.30, 0.55, 0.27];                // coastal grass
  else if (h < 95) c = [0.24, 0.48, 0.24];               // green slopes
  else if (h < 140) c = [0.36, 0.46, 0.28];               // scrub / scree
  else if (h < 245) c = [0.52, 0.49, 0.45];               // bare rock
  else c = [0.92, 0.93, 0.95];                            // snowcap
  if (slope > 0.85 && h > 40) c = [0.50, 0.46, 0.42];     // cliffs read as rock
  const v = 0.92 + n * 0.16;
  return [c[0] * v, c[1] * v, c[2] * v];
}
