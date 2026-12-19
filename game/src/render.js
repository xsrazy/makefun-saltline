// Raw WebGL2 renderer: one lit vertex-colour program for the world and
// plane, one gradient sky program. Time of day drives sun angle, sky
// colours, fog and light so the rescue contract can end at dusk.

import { VERT, FRAG, SKY_VERT, SKY_FRAG } from './shaders.js';
import * as M from './mat.js';
import { clamp, lerp } from './rng.js';

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh));
  }
  return sh;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p));
  }
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, uniforms };
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.canvas = canvas;
    this.lit = program(gl, VERT, FRAG);
    this.sky = program(gl, SKY_VERT, SKY_FRAG);
    // Sky box geometry (positions only).
    const s = 1;
    const corners = [
      -s, -s, -s, s, -s, -s, s, s, -s, -s, s, -s,
      -s, -s, s, s, -s, s, s, s, s, -s, s, s,
    ];
    const idx = [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7,
      1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0];
    const verts = [];
    for (const i of idx) verts.push(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]);
    this.skyMesh = this.upload({ pos: new Float32Array(verts), count: verts.length / 3 }, true);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  upload(mesh, posOnly = false) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bind = (loc, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bind(0, mesh.pos, 3);
    if (!posOnly) {
      bind(1, mesh.nor, 3);
      bind(2, mesh.col, 4);
    }
    gl.bindVertexArray(null);
    return { vao, count: mesh.count };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return w / Math.max(1, h);
  }

  // Sun and palette for a time of day t in 0..1 (0.42 morning, 0.86 dusk).
  palette(t) {
    const ang = lerp(0.15, 3.0, t);                     // sun arc east->west
    const elev = t < 0.5 ? lerp(0.45, 0.9, t * 2) : lerp(0.9, 0.04, (t - 0.5) * 2);
    const sunDir = [Math.cos(ang), Math.max(elev, 0.045), -0.42];
    const l = Math.hypot(...sunDir);
    const dusk = clamp((t - 0.68) / 0.2, 0, 1);
    const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    return {
      sunDir: sunDir.map((v) => v / l),
      sunColor: mix3([0.92, 0.88, 0.80], [1.20, 0.62, 0.34], dusk),
      ambient: mix3([0.40, 0.44, 0.50], [0.38, 0.34, 0.44], dusk),
      zenith: mix3([0.22, 0.45, 0.72], [0.16, 0.22, 0.45], dusk),
      horizon: mix3([0.78, 0.86, 0.92], [0.98, 0.55, 0.32], dusk),
      fog: mix3([0.72, 0.82, 0.90], [0.85, 0.52, 0.38], dusk),
      sunTint: mix3([1.0, 0.95, 0.82], [1.0, 0.55, 0.28], dusk),
    };
  }

  begin(camPos, view, proj, timeOfDay) {
    const gl = this.gl;
    const pal = this.palette(timeOfDay);
    this.pal = pal;
    this.view = view;
    this.proj = proj;
    this.camPos = camPos;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(pal.fog[0], pal.fog[1], pal.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky first, pinned to the far plane.
    gl.useProgram(this.sky.p);
    gl.depthMask(false);
    const rotOnly = new Float32Array(view);
    rotOnly[12] = rotOnly[13] = rotOnly[14] = 0;
    gl.uniformMatrix4fv(this.sky.uniforms.uMVP, false, M.multiply(proj, rotOnly));
    gl.uniform3fv(this.sky.uniforms.uSunDir, pal.sunDir);
    gl.uniform3fv(this.sky.uniforms.uZenith, pal.zenith);
    gl.uniform3fv(this.sky.uniforms.uHorizon, pal.horizon);
    gl.uniform3fv(this.sky.uniforms.uSunTint, pal.sunTint);
    gl.bindVertexArray(this.skyMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.skyMesh.count);
    gl.depthMask(true);

    gl.useProgram(this.lit.p);
    const u = this.lit.uniforms;
    gl.uniform3fv(u.uSunDir, pal.sunDir);
    gl.uniform3fv(u.uSunColor, pal.sunColor);
    gl.uniform3fv(u.uAmbient, pal.ambient);
    gl.uniform3fv(u.uCamPos, camPos);
    gl.uniform3fv(u.uFogColor, pal.fog);
    gl.uniform2f(u.uFogRange, 900, 5200);
    this.vp = M.multiply(proj, view);
  }

  draw(mesh, model = M.identity(), alpha = 1) {
    const gl = this.gl;
    const u = this.lit.uniforms;
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.uniformMatrix4fv(u.uMVP, false, M.multiply(this.vp, model));
    gl.uniform1f(u.uAlpha, alpha);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
}
