// GLSL for the one WebGL2 program the whole game renders with:
// vertex colours, one directional sun, distance fog, optional emissive
// (rings, lighthouse lamp, runway edge lights) and a soft alpha for the
// propeller disc and clouds.

export const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;   // rgb + emissive strength in a
uniform mat4 uMVP;
uniform mat4 uModel;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vColor;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec4 vColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec2 uFogRange;   // near, far
uniform float uAlpha;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vNormal);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 lit = vColor.rgb * (uAmbient + uSunColor * diff);
  lit += vColor.rgb * vColor.a * 1.6;              // emissive lift
  float dist = length(vWorld - uCamPos);
  float fog = smoothstep(uFogRange.x, uFogRange.y, dist);
  vec3 col = mix(lit, uFogColor, fog);
  fragColor = vec4(col, uAlpha);
}`;

// Full-screen sky: gradient dome with a sun disc and warm horizon band.
// Rendered as a camera-centred box with depth writes off.
export const SKY_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uMVP;
out vec3 vDir;
void main() {
  vDir = aPos;
  vec4 p = uMVP * vec4(aPos, 1.0);
  gl_Position = p.xyww;   // pin to the far plane
}`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunTint;
out vec4 fragColor;
void main() {
  vec3 d = normalize(vDir);
  float t = clamp(d.y * 1.6 + 0.12, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(t, 0.75));
  float sunAmount = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunTint * pow(sunAmount, 220.0) * 1.4;    // disc
  col += uSunTint * pow(sunAmount, 6.0) * 0.32;     // warm glow
  col = mix(col, uHorizon * 0.92, smoothstep(0.02, -0.25, d.y));
  fragColor = vec4(col, 1.0);
}`;
