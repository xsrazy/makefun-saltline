// Canvas HUD over the WebGL view: ALT / SPD / HDG readouts that never
// leave the screen, a compass strip, objective marker, fuel / damage /
// cargo bars, and — in cockpit view — a panel of six analog instruments.
// Title, briefing, pause and grade screens are drawn here too.

import { objectiveText, objectiveTarget, MISSIONS } from './missions.js';
import { stallSpeed } from './physics.js';
import { clamp } from './rng.js';

const INK = 'rgba(16,22,28,0.82)';
const PAPER = '#f4ecd8';
const AMBER = '#f2b33d';
const TEAL = '#35b6b0';
const RED = '#e4572e';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,236,216,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = PAPER, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function drawTopBar(ctx, w, s, m) {
  const bw = Math.min(560, w - 32), x = (w - bw) / 2, y = 14;
  panel(ctx, x, y, bw, 64);
  const alt = Math.max(0, Math.round(s.pos[1] * 3.281));        // feet
  const spd = Math.round(s.speed * 1.944);                       // knots
  const hdg = Math.round(headingDeg(s));
  const cols = [
    ['ALT', `${alt} ft`],
    ['SPD', `${spd} kt`],
    ['HDG', `${String(hdg).padStart(3, '0')}°`],
    ['V/S', `${s.vspeed >= 0 ? '+' : ''}${Math.round(s.vspeed * 196.85)}`],
  ];
  cols.forEach(([label, value], i) => {
    const cx = x + bw * (i + 0.5) / cols.length;
    text(ctx, label, cx, y + 17, 13, AMBER, 'center');
    text(ctx, value, cx, y + 42, 25, PAPER, 'center');
  });
  // Compass strip under the readouts.
  const cw = Math.min(460, w - 60), cx0 = (w - cw) / 2, cy = y + 78;
  panel(ctx, cx0, cy, cw, 26, 8);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx0, cy, cw, 26, 8); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg(s) / 5) * 5 + d) % 360 + 360) % 360;
    const px = cx0 + cw / 2 + (deg - headingDeg(s) + (deg - headingDeg(s) > 180 ? -360 : deg - headingDeg(s) < -180 ? 360 : 0)) * 3.4;
    if (px < cx0 + 4 || px > cx0 + cw - 4) continue;
    if (names[deg]) text(ctx, names[deg], px, cy + 13, 14, deg === 0 ? RED : PAPER, 'center');
    else if (deg % 15 === 0) {
      ctx.fillStyle = 'rgba(244,236,216,0.6)';
      ctx.fillRect(px - 1, cy + 8, 2, 10);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx0 + cw / 2 - 6, cy - 1); ctx.lineTo(cx0 + cw / 2 + 6, cy - 1);
  ctx.lineTo(cx0 + cw / 2, cy + 7); ctx.closePath(); ctx.fill();
}

function bar(ctx, x, y, w, label, frac, color) {
  text(ctx, label, x, y + 8, 12, PAPER, 'left', 600);
  ctx.fillStyle = 'rgba(244,236,216,0.22)';
  ctx.beginPath(); ctx.roundRect(x + 62, y, w - 62, 14, 4); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + 62, y, Math.max(0, (w - 62) * clamp(frac, 0, 1)), 14, 4);
  ctx.fill();
}

function drawStatus(ctx, w, h, s, m) {
  const bw = 248, x = 16, y = h - 128;
  panel(ctx, x, y, bw, 112);
  text(ctx, m.def.title.split('—')[1]?.trim() || '', x + 14, y + 18, 13, AMBER);
  bar(ctx, x + 14, y + 32, bw - 28, 'FUEL', s.fuel / 100, s.fuel < 18 ? RED : TEAL);
  bar(ctx, x + 14, y + 54, bw - 28, 'HULL', 1 - s.damage / 100, s.damage > 55 ? RED : AMBER);
  if (m.def.id === 1) {
    bar(ctx, x + 14, y + 76, bw - 28, 'CARGO', s.cargo / 100, s.cargo < 45 ? RED : '#9bc53d');
  } else if (m.def.id === 3 && s.passenger) {
    text(ctx, 'PASSENGER ABOARD — STALL +8%', x + 14, y + 84, 12, AMBER);
  } else {
    const mm = Math.floor(m.time / 60), ss = Math.floor(m.time % 60);
    text(ctx, `TIME ${mm}:${String(ss).padStart(2, '0')}`, x + 14, y + 84, 13, PAPER);
  }
  // Throttle + flaps + brake, bottom right.
  const tx = w - 196, ty = h - 128;
  panel(ctx, tx, ty, 180, 112);
  text(ctx, 'THROTTLE', tx + 14, ty + 18, 12, AMBER);
  ctx.fillStyle = 'rgba(244,236,216,0.22)';
  ctx.beginPath(); ctx.roundRect(tx + 14, ty + 28, 152, 14, 4); ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.roundRect(tx + 14, ty + 28, 152 * s.throttle, 14, 4); ctx.fill();
  text(ctx, `FLAPS ${s.flaps ? 'DOWN' : 'UP'}`, tx + 14, ty + 58, 13, s.flaps ? TEAL : PAPER);
  text(ctx, `BRAKE ${s.brake ? 'ON' : 'OFF'}`, tx + 14, ty + 78, 13, s.brake ? RED : PAPER);
  text(ctx, s.onGround ? 'ON GROUND' : s.stalled ? 'STALL!' : 'AIRBORNE',
    tx + 14, ty + 98, 13, s.stalled && !s.onGround ? RED : PAPER);
}

function drawObjective(ctx, w, s, m, project) {
  const target = objectiveTarget(m);
  const dist = Math.round(Math.hypot(target.x - s.pos[0], target.z - s.pos[2]));
  const label = objectiveText(m, s);
  const bw = Math.min(620, w - 32), x = (w - bw) / 2, y = 118;
  panel(ctx, x, y, bw, 40);
  text(ctx, `▸ ${label}   ·   ${dist} m`, w / 2, y + 20, 17, PAPER, 'center');
  // World-space marker projected to screen, clamped to the edges.
  if (project) {
    const p = project([target.x, target.y, target.z]);
    if (p) {
      const mx = clamp(p.x, 46, w - 46);
      const my = clamp(p.y, 176, ctx.canvas.clientHeight - 170);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = AMBER;
      ctx.strokeStyle = 'rgba(16,22,28,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(-10, -10, 20, 20); ctx.fill(); ctx.stroke();
      ctx.restore();
      text(ctx, `${dist} m`, mx, my + 26, 13, AMBER, 'center');
    }
  }
  if (m.message && performance.now() / 1000 < m.messageUntil) {
    const mw = Math.min(680, w - 40);
    panel(ctx, (w - mw) / 2, 166, mw, 38);
    text(ctx, m.message, w / 2, 185, 15.5, TEAL, 'center', 600);
  }
}

function gauge(ctx, cx, cy, r, label, frac, fmt, redFrom = null) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141a20'; ctx.fill();
  ctx.strokeStyle = 'rgba(244,236,216,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  if (redFrom !== null) {
    ctx.beginPath(); ctx.arc(cx, cy, r - 5, a0 + (a1 - a0) * redFrom, a1);
    ctx.strokeStyle = RED; ctx.lineWidth = 4; ctx.stroke();
  }
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * i / 10;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.strokeStyle = PAPER; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2; ctx.stroke();
  }
  const a = a0 + (a1 - a0) * clamp(frac, 0, 1);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = PAPER; ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 11.5, PAPER, 'center', 600);
  text(ctx, fmt, cx, cy - r * 0.42, 13, AMBER, 'center');
}

// Six-pack analog panel across the bottom in cockpit view.
export function drawCockpitPanel(ctx, w, h, s) {
  const pw = Math.min(860, w - 24), ph = 168;
  const x = (w - pw) / 2, y = h - ph - 10;
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 18);
  ctx.fillStyle = 'rgba(24,28,32,0.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'SALTLINE', x + pw / 2, y + 20, 14, AMBER, 'center');
  const r = 56, cy = y + ph / 2 + 16;
  const xs = Array.from({ length: 6 }, (_, i) => x + pw * (i + 0.5) / 6);
  gauge(ctx, xs[0], cy, r, 'AIRSPEED kt', s.speed * 1.944 / 140,
    `${Math.round(s.speed * 1.944)}`, 0.86);
  // Attitude: horizon ball instead of a needle.
  ctx.save();
  ctx.beginPath(); ctx.arc(xs[1], cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(xs[1], cy); ctx.rotate(-s.bank);
  const pitchPx = clamp(s.pitch * 90, -40, 40);
  ctx.fillStyle = '#3d7ab8'; ctx.fillRect(-r - 8, -r - 8 + pitchPx, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
  ctx.fillStyle = PAPER; ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(xs[1], cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(244,236,216,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(xs[1] - 30, cy); ctx.lineTo(xs[1] - 9, cy);
  ctx.moveTo(xs[1] + 9, cy); ctx.lineTo(xs[1] + 30, cy);
  ctx.stroke();
  text(ctx, 'ATTITUDE', xs[1], cy + r * 0.52, 11.5, PAPER, 'center', 600);
  gauge(ctx, xs[2], cy, r, 'ALTITUDE ft', (s.pos[1] * 3.281 % 1000) / 1000,
    `${Math.round(s.pos[1] * 3.281)}`);
  gauge(ctx, xs[3], cy, r, 'HEADING', headingDeg(s) / 360,
    `${String(Math.round(headingDeg(s))).padStart(3, '0')}°`);
  gauge(ctx, xs[4], cy, r, 'VARIOMETER', 0.5 + clamp(s.vspeed / 12, -0.5, 0.5),
    `${s.vspeed >= 0 ? '+' : ''}${Math.round(s.vspeed * 196.85)}`);
  gauge(ctx, xs[5], cy, r, 'FUEL %', s.fuel / 100, `${Math.round(s.fuel)}`);
}

export function drawFlightHud(ctx, w, h, s, m, mode, project) {
  drawTopBar(ctx, w, s, m);
  drawObjective(ctx, w, s, m, project);
  if (mode === 'cockpit') drawCockpitPanel(ctx, w, h, s);
  else drawStatus(ctx, w, h, s, m);
  if (s.stalled && !s.onGround && Math.floor(performance.now() / 280) % 2 === 0) {
    text(ctx, '⚠ STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.34, 30, RED, 'center');
  }
  if (s.fuel <= 0 && !s.onGround) {
    text(ctx, 'ENGINE OUT — GLIDE TO A STRIP', w / 2, h * 0.40, 24, AMBER, 'center');
  }
}

function dim(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,16,24,0.55)';
  ctx.fillRect(0, 0, w, h);
}

export function drawTitle(ctx, w, h, selected) {
  dim(ctx, w, h);
  text(ctx, 'SALTLINE', w / 2, h * 0.20, 84, AMBER, 'center');
  text(ctx, 'T H E   L A S T   A I R   C O U R I E R', w / 2, h * 0.20 + 58, 21, PAPER, 'center', 600);
  text(ctx, 'One mustard plane. One mountain island. Three contracts before dark.',
    w / 2, h * 0.20 + 96, 17, PAPER, 'center', 500);
  MISSIONS.forEach((def, i) => {
    const bw = Math.min(640, w - 60), x = (w - bw) / 2, y = h * 0.40 + i * 76;
    panel(ctx, x, y, bw, 62);
    if (i === selected) {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x, y, bw, 62, 10); ctx.stroke();
    }
    text(ctx, `${i + 1}`, x + 34, y + 31, 30, AMBER, 'center');
    text(ctx, def.title, x + 72, y + 31, 21, PAPER, 'left');
  });
  text(ctx, 'Press 1 / 2 / 3 to choose a contract, Enter to fly',
    w / 2, h * 0.40 + 3 * 76 + 26, 17, TEAL, 'center', 600);
  text(ctx, 'W/S pitch · A/D bank · Q/E rudder · Shift/Ctrl throttle · F flaps · B brake · C camera · P pause · R reset',
    w / 2, h - 34, 14.5, PAPER, 'center', 500);
}

export function drawBrief(ctx, w, h, m) {
  dim(ctx, w, h);
  const bw = Math.min(720, w - 60), x = (w - bw) / 2, y = h * 0.24;
  panel(ctx, x, y, bw, 330);
  text(ctx, m.def.title, w / 2, y + 44, 27, AMBER, 'center');
  m.def.brief.forEach((line, i) => {
    text(ctx, line, w / 2, y + 96 + i * 27, 17.5, PAPER, 'center', 500);
  });
  text(ctx, 'Shift throttle up · S to rotate at 56 kt · land slow, flat and aligned',
    w / 2, y + 96 + m.def.brief.length * 27 + 22, 15, TEAL, 'center', 600);
  text(ctx, 'ENTER — START ENGINE', w / 2, y + 292, 20, AMBER, 'center');
}

export function drawResult(ctx, w, h, m, s) {
  dim(ctx, w, h);
  const bw = Math.min(620, w - 60), x = (w - bw) / 2, y = h * 0.16;
  panel(ctx, x, y, bw, 470);
  if (m.phase === 'failed') {
    text(ctx, 'CONTRACT FAILED', w / 2, y + 56, 36, RED, 'center');
    text(ctx, m.failReason, w / 2, y + 108, 17.5, PAPER, 'center', 500);
  } else {
    text(ctx, 'CONTRACT COMPLETE', w / 2, y + 50, 34, AMBER, 'center');
    text(ctx, m.result.grade, w / 2, y + 138, 96, m.result.grade === 'S' ? AMBER : TEAL, 'center');
    text(ctx, `${m.result.total.toLocaleString('en-US')} / 10,000`, w / 2, y + 196, 24, PAPER, 'center');
    m.result.rows.forEach(([label, value, max], i) => {
      const ry = y + 238 + i * 30;
      text(ctx, label, x + 70, ry, 16, PAPER, 'left', 500);
      text(ctx, `${value.toLocaleString('en-US')} / ${max.toLocaleString('en-US')}`,
        x + bw - 70, ry, 16, PAPER, 'right', 600);
    });
  }
  text(ctx, 'Enter — fly again · 1/2/3 — another contract · Esc — title',
    w / 2, y + 438, 16, TEAL, 'center', 600);
}

export function drawPause(ctx, w, h) {
  dim(ctx, w, h);
  text(ctx, 'PAUSED', w / 2, h * 0.42, 44, AMBER, 'center');
  text(ctx, 'P to resume · R to restart the contract · Esc for title',
    w / 2, h * 0.42 + 48, 17, PAPER, 'center', 500);
}
