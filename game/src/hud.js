// hud.js — lit instruments and screens: compass tape, speed/altitude tapes,
// attitude ball, engine gauges, minimap, sortie cards and the debrief ledger.
import { clamp, deg } from './random.js';
import { PALETTE, SORTIES, CONTROLS, gradeFor } from './config.js';
import { objectiveText, activeRing, activeBeacon } from './missions.js';
import { RINGS, BEACONS, RUNWAY } from './terrain.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PALETTE.panel; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size, color = PALETTE.cream, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align;
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
const cardinal = (d) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];

function compassTape(ctx, W, headingDeg) {
  const w = Math.min(460, W * 0.42), x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 44, 12);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, 38, 10); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const hd = Math.round(((headingDeg + d) % 360 + 360) % 360 / 5) * 5 % 360;
    const sx = W / 2 + d * (w / 130);
    const major = hd % 30 === 0;
    ctx.strokeStyle = major ? PALETTE.cream : 'rgba(255,243,223,0.45)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath(); ctx.moveTo(sx, y + 30); ctx.lineTo(sx, y + (major ? 16 : 23)); ctx.stroke();
    if (major) text(ctx, hd % 90 === 0 ? cardinal(hd) : String(hd / 10).padStart(2, '0'),
      sx, y + 14, 12.5, hd % 90 === 0 ? PALETTE.amber : PALETTE.cream, 800, 'center');
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, y + 44); ctx.lineTo(W / 2 + 7, y + 44); ctx.lineTo(W / 2, y + 54);
  ctx.closePath(); ctx.fillStyle = PALETTE.amber; ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}° ${cardinal(headingDeg)}`,
    W / 2, y + 72, 14, PALETTE.cream, 800, 'center');
}

function tape(ctx, x, y, h, value, step, label, unit, dangerBelow = null) {
  panel(ctx, x, y, 86, h, 12);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, y + 3, 80, h - 6, 10); ctx.clip();
  const pxPer = h / (step * 6);
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v < value + step * 3.6; v += step) {
    if (v < 0) continue;
    const sy = y + h / 2 - (v - value) * pxPer;
    ctx.strokeStyle = 'rgba(255,243,223,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 58, sy); ctx.lineTo(x + 76, sy); ctx.stroke();
    text(ctx, String(Math.round(v)), x + 52, sy + 4.5, 13, PALETTE.cream, 700, 'right');
  }
  ctx.restore();
  const danger = dangerBelow !== null && value < dangerBelow;
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 17, 74, 34, 8);
  ctx.fillStyle = danger ? 'rgba(190,40,55,0.92)' : 'rgba(255,180,84,0.94)'; ctx.fill();
  text(ctx, String(Math.round(value)), x + 43, y + h / 2 + 7, 21, '#1c1408', 900, 'center');
  text(ctx, label, x + 43, y - 8, 11.5, PALETTE.cream, 800, 'center');
  text(ctx, unit, x + 43, y + h + 17, 11, 'rgba(255,243,223,0.75)', 700, 'center');
}

function attitudeBall(ctx, cx, cy, r, f) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-f.roll);
  const pitchPx = clamp(f.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#3d7ab8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3df'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,223,0.75)'; ctx.lineWidth = 1.4;
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * r * 0.026, wdt = d % 20 === 0 ? r * 0.42 : r * 0.26;
    ctx.beginPath(); ctx.moveTo(-wdt, yy); ctx.lineTo(-wdt * 0.35, yy);
    ctx.moveTo(wdt * 0.35, yy); ctx.lineTo(wdt, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2.4; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, 7); ctx.fillStyle = PALETTE.amber; ctx.fill();
}

function gauge(ctx, cx, cy, r, frac, label, value, color) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(8,14,26,0.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, a0, a1);
  ctx.strokeStyle = 'rgba(255,243,223,0.22)'; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, a0, a0 + (a1 - a0) * clamp(frac, 0, 1));
  ctx.strokeStyle = color; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.stroke();
  const na = a0 + (a1 - a0) * clamp(frac, 0, 1);
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 11), cy + Math.sin(na) * (r - 11));
  ctx.strokeStyle = PALETTE.cream; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, value, cx, cy + r * 0.52, 13.5, PALETTE.cream, 900, 'center');
  text(ctx, label, cx, cy + r + 15, 10.5, 'rgba(255,243,223,0.8)', 800, 'center');
}

function minimap(ctx, x, y, size, f, state) {
  panel(ctx, x, y, size, size, 14);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 12); ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + size);
  grad.addColorStop(0, '#274a5e'); grad.addColorStop(1, '#3c6b52');
  ctx.fillStyle = grad; ctx.fillRect(x, y, size, size);
  const scale = size / 7600, cx = x + size / 2, cy = y + size / 2;
  const px = (wx) => cx + (wx - f.x) * scale, py = (wz) => cy - (wz - f.z) * scale;
  // Lake + runway.
  ctx.beginPath(); ctx.ellipse(px(1750), py(-2350), 950 * scale, 620 * scale, 0, 0, 7);
  ctx.fillStyle = 'rgba(90,180,220,0.75)'; ctx.fill();
  ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px(RUNWAY.x0), py(0)); ctx.lineTo(px(RUNWAY.x1), py(0)); ctx.stroke();
  text(ctx, '09', px(RUNWAY.x0) - 4, py(0) - 6, 10, PALETTE.cream, 800, 'right');
  for (const r of RINGS) {
    ctx.beginPath(); ctx.arc(px(r.x), py(r.z), r.taken ? 3 : 5.5, 0, 7);
    ctx.fillStyle = r.taken ? 'rgba(255,180,84,0.4)' : PALETTE.amber; ctx.fill();
  }
  for (const b of BEACONS) {
    ctx.beginPath(); ctx.arc(px(b.x), py(b.z), 5, 0, 7);
    ctx.fillStyle = b.done ? PALETTE.mint : '#ff8a5c'; ctx.fill();
  }
  // Objective arrow on the rim when the target is off-map.
  const target = activeRing(state) || activeBeacon(state)
    || (state.phase === 'return' ? { x: 0, z: 0 } : null);
  if (target) {
    const tx = px(target.x), ty = py(target.z);
    if (tx < x + 8 || tx > x + size - 8 || ty < y + 8 || ty > y + size - 8) {
      const ang = Math.atan2(ty - cy, tx - cx);
      const ex = cx + Math.cos(ang) * (size / 2 - 15), ey = cy + Math.sin(ang) * (size / 2 - 15);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath();
      ctx.fillStyle = PALETTE.amber; ctx.fill(); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(tx, ty, 10 + Math.sin(performance.now() / 220) * 2.4, 0, 7);
      ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  // Own ship.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.heading);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4.5); ctx.lineTo(-6.5, 8);
  ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#d94f30'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  ctx.restore();
  text(ctx, 'N ↑', x + size - 24, y + 19, 11, PALETTE.cream, 800, 'center');
}

function objectiveBanner(ctx, W, state, f) {
  const label = objectiveText(state);
  ctx.font = `800 16.5px ${FONT}`;
  const w = ctx.measureText(label).width + 118;
  const x = W / 2 - w / 2, y = 104;
  panel(ctx, x, y, w, 40, 20);
  ctx.beginPath(); ctx.arc(x + 26, y + 20, 8, 0, 7);
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3.4; ctx.stroke();
  text(ctx, label, x + 44, y + 26, 16.5, PALETTE.cream, 800);
  const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, y + 26, 15, PALETTE.amber, 800, 'right');
  void f;
}

function messages(ctx, W, H, state) {
  const recent = state.messages.filter((m) => state.time - m.at < 4.2);
  recent.forEach((m, i) => {
    const alpha = clamp(1 - (state.time - m.at - 3.2), 0, 1);
    ctx.globalAlpha = alpha;
    ctx.font = `800 17px ${FONT}`;
    const w = ctx.measureText(m.text).width + 42;
    const x = W / 2 - w / 2, y = H * 0.24 + i * 44;
    panel(ctx, x, y, w, 36, 18);
    text(ctx, m.text, W / 2, y + 24, 17, m.tone === 'warn' ? '#ffb3ab' : PALETTE.mint, 800, 'center');
    ctx.globalAlpha = 1;
  });
}

function warnings(ctx, W, H, f, state, time) {
  const list = [];
  if (f.stalled) list.push(['STALL — nose down, add power', '#ff5566']);
  if (f.aglFt < 260 && !f.onGround && f.vy < -4.5) list.push(['TERRAIN — pull up', '#ff5566']);
  if (state.phase === 'return' && !f.gear && f.aglFt < 900) list.push(['GEAR — press G before landing', PALETTE.amber]);
  if (f.fuel < 14 && f.fuel > 0) list.push(['FUEL LOW', PALETTE.amber]);
  if (f.fuel <= 0) list.push(['ENGINE OUT — glide to runway 09', '#ff5566']);
  if (f.hull < 45) list.push([`HULL ${Math.max(0, Math.round(f.hull))}%`, '#ff5566']);
  list.forEach(([msg, color], i) => {
    if (Math.sin(time * 6) < -0.55 && color === '#ff5566') return; // flash
    ctx.font = `900 16px ${FONT}`;
    const w = ctx.measureText(msg).width + 40;
    const x = W / 2 - w / 2, y = H * 0.34 + i * 42;
    ctx.beginPath(); ctx.roundRect(x, y, w, 34, 9);
    ctx.fillStyle = 'rgba(60,8,16,0.82)'; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, msg, W / 2, y + 23, 16, color, 900, 'center');
  });
}

export function drawFlightHud(ctx, W, H, scene) {
  const { f, state, cameraMode, time } = scene;
  compassTape(ctx, W, deg(f.heading));
  objectiveBanner(ctx, W, state, f);
  const tapeY = H * 0.3, tapeH = Math.min(300, H * 0.42);
  tape(ctx, 22, tapeY, tapeH, f.knots, 10, 'AIRSPEED', 'knots', f.flaps ? 44 : 52);
  tape(ctx, W - 108, tapeY, tapeH, f.altitudeFt, 200, 'ALTITUDE', 'feet');
  text(ctx, `AGL ${Math.round(f.aglFt)} ft`, W - 65, tapeY + tapeH + 36, 12, PALETTE.amber, 800, 'center');
  text(ctx, `VS ${f.vy >= 0 ? '+' : ''}${Math.round(f.vy * 197)} fpm`, W - 65, tapeY + tapeH + 54, 12, PALETTE.cream, 700, 'center');
  // Score chip.
  panel(ctx, 22, 16, 168, 58, 12);
  text(ctx, 'SCORE', 38, 38, 11, 'rgba(255,243,223,0.75)', 800);
  text(ctx, state.score.toLocaleString('en-US'), 38, 64, 25, PALETTE.amber, 900);
  if (state.streak > 1) text(ctx, `streak ×${state.streak}`, 176, 62, 13, PALETTE.mint, 800, 'right');
  minimap(ctx, W - 196, 16, 174, f, state);
  // Bottom instrument cluster (the lit panel).
  const pw = Math.min(660, W * 0.72), px = W / 2 - pw / 2, py = H - 118;
  panel(ctx, px, py, pw, 104, 18);
  attitudeBall(ctx, px + 76, py + 52, 42, f);
  gauge(ctx, px + 176, py + 46, 33, f.throttle, 'THROTTLE', `${Math.round(f.throttle * 100)}%`, PALETTE.amber);
  gauge(ctx, px + 262, py + 46, 33, f.fuel / 92, 'FUEL', `${Math.round(f.fuel)}L`, f.fuel < 14 ? '#ff5566' : PALETTE.mint);
  gauge(ctx, px + 348, py + 46, 33, Math.max(0, f.hull) / 100, 'HULL', `${Math.max(0, Math.round(f.hull))}%`, f.hull < 45 ? '#ff5566' : PALETTE.sky);
  gauge(ctx, px + 434, py + 46, 33, clamp(f.gLoad / 3, 0, 1), 'G LOAD', `${f.gLoad.toFixed(1)}g`, '#c9a7ff');
  // Gear / flap lamps.
  const lamp = (x, label, on, color) => {
    ctx.beginPath(); ctx.roundRect(x, py + 24, 62, 26, 7);
    ctx.fillStyle = on ? color : 'rgba(255,243,223,0.12)'; ctx.fill();
    text(ctx, label, x + 31, py + 42, 12.5, on ? '#1c1408' : 'rgba(255,243,223,0.55)', 900, 'center');
  };
  lamp(px + 492, 'GEAR', f.gear, PALETTE.mint);
  ctx.save(); ctx.translate(0, 34); lamp(px + 492, 'FLAP', f.flaps, PALETTE.amber); ctx.restore();
  text(ctx, cameraMode.toUpperCase(), px + pw - 16, py + 24, 11, 'rgba(255,243,223,0.7)', 800, 'right');
  messages(ctx, W, H, state);
  warnings(ctx, W, H, f, state, time);
}

// ---- screens ---------------------------------------------------------------
export function drawMenu(ctx, W, H, selected, time) {
  ctx.fillStyle = 'rgba(10,14,34,0.34)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'EMBERWING', W / 2, H * 0.145, Math.min(76, W * 0.062), PALETTE.cream, 900, 'center');
  text(ctx, 'R I D G E   R E S C U E', W / 2, H * 0.145 + 42, 21, PALETTE.amber, 800, 'center');
  text(ctx, 'Dawn patrol over a mountain valley — rings, rescue drops and one greased landing.',
    W / 2, H * 0.145 + 74, 16.5, 'rgba(255,243,223,0.92)', 600, 'center');
  const cardW = Math.min(330, W * 0.29), cardH = 196, gap = 20;
  const totalW = cardW * 3 + gap * 2, x0 = W / 2 - totalW / 2, y = H * 0.36;
  SORTIES.forEach((s, i) => {
    const x = x0 + i * (cardW + gap), sel = i === selected;
    ctx.save();
    if (sel) { ctx.shadowColor = 'rgba(255,150,70,0.65)'; ctx.shadowBlur = 26; }
    panel(ctx, x, y, cardW, cardH, 18);
    ctx.restore();
    if (sel) {
      ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 18);
      ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 2.6; ctx.stroke();
    }
    text(ctx, s.tag, x + 22, y + 36, 12, PALETTE.amber, 900);
    text(ctx, s.title, x + 22, y + 68, 25, PALETTE.cream, 900);
    // Wrapped brief.
    ctx.font = `600 14.5px ${FONT}`; ctx.fillStyle = 'rgba(255,243,223,0.88)';
    const words = s.brief.split(' '); let line = '', ly = y + 96;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > cardW - 44) {
        ctx.fillText(line, x + 22, ly); ly += 21; line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) ctx.fillText(line, x + 22, ly);
    ctx.beginPath(); ctx.roundRect(x + 22, y + cardH - 46, 74, 30, 9);
    ctx.fillStyle = sel ? PALETTE.amber : 'rgba(255,243,223,0.16)'; ctx.fill();
    text(ctx, `PRESS ${s.key}`, x + 59, y + cardH - 26, 13, sel ? '#1c1408' : PALETTE.cream, 900, 'center');
    text(ctx, `par ${Math.floor(s.parSeconds / 60)}:${String(s.parSeconds % 60).padStart(2, '0')}`,
      x + cardW - 22, y + cardH - 26, 13, 'rgba(255,243,223,0.75)', 700, 'right');
  });
  const pulse = 0.72 + Math.sin(time * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER — take off from runway 09', W / 2, y + cardH + 52, 20, PALETTE.cream, 900, 'center');
  ctx.globalAlpha = 1;
  const controls = CONTROLS.map(([k, v]) => `${k} ${v}`).join('   ·   ');
  text(ctx, controls, W / 2, H - 30, 13.5, 'rgba(255,243,223,0.85)', 600, 'center');
}

export function drawDebrief(ctx, W, H, state, f, crashed) {
  ctx.fillStyle = 'rgba(10,14,34,0.42)'; ctx.fillRect(0, 0, W, H);
  const w = Math.min(520, W * 0.86), h = crashed ? 330 : 496;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  text(ctx, crashed ? 'SORTIE LOST' : 'SORTIE COMPLETE', W / 2, y + 54, 15, PALETTE.amber, 900, 'center');
  text(ctx, state.sortie.title, W / 2, y + 94, 34, PALETTE.cream, 900, 'center');
  if (crashed) {
    text(ctx, 'The Emberwing is down in the valley. The crews will light another flare tomorrow.',
      W / 2, y + 136, 15.5, 'rgba(255,243,223,0.9)', 600, 'center');
    text(ctx, `Objectives ${state.done} / ${state.sortie.target}   ·   Score ${state.score.toLocaleString('en-US')}`,
      W / 2, y + 182, 18, PALETTE.cream, 800, 'center');
  } else {
    let ly = y + 140;
    for (const [label, pts] of state.ledger || []) {
      text(ctx, label, x + 52, ly, 16.5, 'rgba(255,243,223,0.9)', 600);
      text(ctx, `+${pts.toLocaleString('en-US')}`, x + w - 52, ly, 16.5, PALETTE.cream, 800, 'right');
      ly += 34;
    }
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 52, ly - 12); ctx.lineTo(x + w - 52, ly - 12); ctx.stroke();
    text(ctx, 'TOTAL', x + 52, ly + 26, 19, PALETTE.amber, 900);
    text(ctx, state.score.toLocaleString('en-US'), x + w - 52, ly + 26, 27, PALETTE.amber, 900, 'right');
    text(ctx, gradeFor(state.score), W / 2, ly + 66, 19, PALETTE.mint, 900, 'center');
    const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
    text(ctx, `Time ${mins}:${String(secs).padStart(2, '0')} · best streak ×${Math.max(1, state.bestStreak)} · fuel ${Math.round(f.fuel)}L · hull ${Math.max(0, Math.round(f.hull))}%`,
      W / 2, ly + 96, 14, 'rgba(255,243,223,0.8)', 600, 'center');
  }
  text(ctx, 'R — fly it again      ESC — sortie board', W / 2, y + h - 34, 16, PALETTE.cream, 800, 'center');
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,14,34,0.45)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H / 2 - 12, 44, PALETTE.cream, 900, 'center');
  text(ctx, 'P — resume   ·   R — restart   ·   ESC — sortie board', W / 2, H / 2 + 34, 16, PALETTE.amber, 700, 'center');
}
