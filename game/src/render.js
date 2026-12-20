// render.js — dawn valley renderer: software 3D projection on a 2D canvas.
// Terrain heightfield, river and lake, runway 09, ember rings, smoke beacons,
// village, turbines, clouds, and the Emberwing K-7 in chase / cockpit / wing view.
import { clamp, lerp, hash2 } from './random.js';
import { terrainHeight, surfaceKind, SCATTER, RINGS, BEACONS, RUNWAY, LAKE } from './terrain.js';
import { PALETTE } from './config.js';

const KIND_COLORS = {
  field: [140, 170, 92], meadow: [104, 152, 84], pine: [56, 116, 76],
  rock: [138, 122, 112], snow: [248, 242, 234], water: [52, 134, 172], runway: [58, 63, 71],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 800, focal = 900;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    focal = H * 1.12;
  }
  addEventListener('resize', resize); resize();

  // ---- camera basis + projection -------------------------------------------
  function makeCamera(f, mode, time) {
    const shake = f.stalled ? Math.sin(time * 47) * 0.006 : 0;
    let heading = f.heading, pitch = f.pitch, roll = f.roll + shake;
    let pos;
    const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
    if (mode === 'cockpit') {
      pos = { x: f.x + fx * 2, y: f.y + 1.6, z: f.z + fz * 2 };
    } else if (mode === 'wing') {
      const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
      pos = { x: f.x - fx * 16 + rx * 30, y: f.y + 7, z: f.z - fz * 16 + rz * 30 };
      heading = f.heading - 0.42; pitch = f.pitch * 0.7 - 0.04; roll = f.roll * 0.5;
    } else { // chase
      pos = { x: f.x - fx * 42, y: f.y + 12.5, z: f.z - fz * 42 };
      pitch = f.pitch * 0.72 - 0.055; roll = f.roll * 0.58;
    }
    const cp = Math.cos(pitch);
    const F = { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: Math.cos(heading) * cp };
    const R0 = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
    const U0 = { x: F.y * R0.z - F.z * R0.y, y: F.z * R0.x - F.x * R0.z, z: F.x * R0.y - F.y * R0.x };
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const R = { x: R0.x * cr - U0.x * sr, y: R0.y * cr - U0.y * sr, z: R0.z * cr - U0.z * sr };
    const U = { x: R0.x * sr + U0.x * cr, y: R0.y * sr + U0.y * cr, z: R0.z * sr + U0.z * cr };
    return { pos, F, R, U, heading, pitch, roll, mode };
  }

  function toCam(cam, x, y, z) {
    const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
    return {
      x: dx * cam.R.x + dy * cam.R.y + dz * cam.R.z,
      y: dx * cam.U.x + dy * cam.U.y + dz * cam.U.z,
      z: dx * cam.F.x + dy * cam.F.y + dz * cam.F.z,
    };
  }
  function project(c) {
    if (c.z < 2) return null;
    return { x: W / 2 + (c.x / c.z) * focal, y: H / 2 - (c.y / c.z) * focal, s: focal / c.z, z: c.z };
  }
  const projectWorld = (cam, x, y, z) => project(toCam(cam, x, y, z));

  function clipNear(poly, near = 6) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a.z >= near) out.push(a);
      if ((a.z >= near) !== (b.z >= near)) {
        const t = (near - a.z) / (b.z - a.z);
        out.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: near });
      }
    }
    return out;
  }
  function fillPoly(cam, points, fill) {
    const clipped = clipNear(points.map((p) => toCam(cam, p[0], p[1], p[2])));
    if (clipped.length < 3) return false;
    ctx.beginPath();
    clipped.forEach((c, i) => {
      const s = project(c);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    return true;
  }
  function line3d(cam, a, b, stroke, width = 2) {
    const pa = projectWorld(cam, a[0], a[1], a[2]), pb = projectWorld(cam, b[0], b[1], b[2]);
    if (!pa || !pb) return;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.stroke();
  }

  // ---- sky ------------------------------------------------------------------
  function drawSky(cam, time) {
    const horizonY = H / 2 + Math.tan(cam.pitch) * focal * 0.92;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(H, horizonY + H * 0.3));
    grad.addColorStop(0, '#2c4478'); grad.addColorStop(0.38, '#6a5a9e');
    grad.addColorStop(0.64, '#c96f7e'); grad.addColorStop(0.84, PALETTE.dawnLow);
    grad.addColorStop(1, '#ffd9a0');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // Fading stars up top.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 41) * W, sy = hash2(i, 42) * H * 0.34;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i));
      ctx.globalAlpha = tw * (1 - sy / (H * 0.4));
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // Sun low in the east (heading 90°), glow + disc.
    let rel = ((Math.PI / 2 - cam.heading) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    const sunX = W / 2 + Math.tan(clamp(rel, -1.4, 1.4)) * focal;
    const sunY = horizonY - H * 0.055;
    if (Math.abs(rel) < 1.45) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.55);
      glow.addColorStop(0, 'rgba(255,233,184,0.95)'); glow.addColorStop(0.18, 'rgba(255,170,90,0.5)');
      glow.addColorStop(1, 'rgba(255,140,80,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.035, 0, 7); ctx.fillStyle = PALETTE.sunCore; ctx.fill();
    }
    // Parallax ridge silhouettes.
    for (const [layer, color, amp, base] of [
      [0, 'rgba(74,58,110,0.55)', 0.16, 0.015], [1, 'rgba(52,52,96,0.7)', 0.11, 0.045],
    ]) {
      ctx.beginPath(); ctx.moveTo(-4, H + 4);
      for (let sx = -4; sx <= W + 8; sx += 26) {
        const ang = cam.heading + Math.atan2(sx - W / 2, focal);
        const n = hash2(Math.floor(ang * 9) + layer * 77, layer * 13)
          + 0.6 * hash2(Math.floor(ang * 23) + layer * 31, layer * 7);
        ctx.lineTo(sx, horizonY - (base + n * amp) * H);
      }
      ctx.lineTo(W + 4, H + 4); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    }
    return horizonY;
  }

  // ---- terrain ---------------------------------------------------------------
  function shadeColor(kind, x, z, h, slope, dist) {
    const base = KIND_COLORS[kind] || KIND_COLORS.meadow;
    const patch = 0.88 + hash2(Math.floor(x / 160), Math.floor(z / 160), 9) * 0.26;
    let light = clamp(0.78 + slope * 0.9, 0.45, 1.28) * patch;
    let [r, g, b] = base;
    if (kind === 'water') { // dawn reflection streaks
      const sparkle = hash2(Math.floor(x / 90), Math.floor(z / 90), 17);
      r = lerp(r, 255, sparkle * 0.34); g = lerp(g, 160, sparkle * 0.3); b = lerp(b, 96, sparkle * 0.2);
      light = 1;
    }
    const hazeT = clamp((dist - 1400) / 5200, 0, 0.78);
    r = lerp(r * light, 238, hazeT); g = lerp(g * light, 168, hazeT); b = lerp(b * light, 138, hazeT);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function drawTerrain(cam, f) {
    const step = 165, half = 23;
    const cx = Math.round(f.x / step) * step, cz = Math.round(f.z / step) * step;
    const heights = [];
    for (let j = -half; j <= half + 1; j++) {
      heights.push([]);
      for (let i = -half; i <= half + 1; i++) {
        heights[j + half].push(terrainHeight(cx + i * step, cz + j * step));
      }
    }
    const quads = [];
    for (let j = 0; j < half * 2 + 1; j++) {
      for (let i = 0; i < half * 2 + 1; i++) {
        const x = cx + (i - half) * step, z = cz + (j - half) * step;
        const h00 = heights[j][i], h10 = heights[j][i + 1], h01 = heights[j + 1][i], h11 = heights[j + 1][i + 1];
        const mx = x + step / 2, mz = z + step / 2, mh = (h00 + h10 + h01 + h11) / 4;
        const c = toCam(cam, mx, mh, mz);
        if (c.z < -1100) continue; // keep near quads: clipNear trims them, no hole below
        if (c.z > 0 && Math.abs(c.x) > c.z * 1.6 + 1100) continue;
        quads.push({ x, z, h00, h10, h01, h11, mx, mz, mh, depth: c.z });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const kind = surfaceKind(q.mx, q.mz, q.mh);
      const slope = ((q.h10 + q.h11) - (q.h00 + q.h01)) / (2 * step); // east-facing catches dawn
      const dist = Math.hypot(q.mx - cam.pos.x, q.mz - cam.pos.z);
      fillPoly(cam, [
        [q.x, q.h00, q.z], [q.x + step, q.h10, q.z],
        [q.x + step, q.h11, q.z + step], [q.x, q.h01, q.z + step],
      ], shadeColor(kind, q.mx, q.mz, q.mh, slope, dist));
    }
  }

  // ---- runway ----------------------------------------------------------------
  function drawRunway(cam, time) {
    const y = RUNWAY.y + 0.35, hw = RUNWAY.halfWidth;
    fillPoly(cam, [[RUNWAY.x0, y, -hw], [RUNWAY.x1, y, -hw], [RUNWAY.x1, y, hw], [RUNWAY.x0, y, hw]], '#333842');
    fillPoly(cam, [[RUNWAY.x0, y + 0.1, -hw], [RUNWAY.x1, y + 0.1, -hw], [RUNWAY.x1, y + 0.1, -hw + 1.6], [RUNWAY.x0, y + 0.1, -hw + 1.6]], '#e8e4da');
    fillPoly(cam, [[RUNWAY.x0, y + 0.1, hw - 1.6], [RUNWAY.x1, y + 0.1, hw - 1.6], [RUNWAY.x1, y + 0.1, hw], [RUNWAY.x0, y + 0.1, hw]], '#e8e4da');
    for (let x = RUNWAY.x0 + 90; x < RUNWAY.x1 - 60; x += 92) { // centreline dashes
      fillPoly(cam, [[x, y + 0.12, -1.1], [x + 44, y + 0.12, -1.1], [x + 44, y + 0.12, 1.1], [x, y + 0.12, 1.1]], '#f5f1e6');
    }
    for (let i = -3; i <= 3; i++) { // threshold piano keys, runway 09 end
      if (i === 0) continue;
      fillPoly(cam, [[RUNWAY.x0 + 16, y + 0.12, i * 6 - 1.8], [RUNWAY.x0 + 62, y + 0.12, i * 6 - 1.8],
        [RUNWAY.x0 + 62, y + 0.12, i * 6 + 1.8], [RUNWAY.x0 + 16, y + 0.12, i * 6 + 1.8]], '#f5f1e6');
    }
    // Edge lights + PAPI, glowing in the dawn.
    for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 103) {
      for (const side of [-hw - 4, hw + 4]) {
        const p = projectWorld(cam, x, y + 1.2, side);
        if (!p || p.z > 4200) continue;
        const r = clamp(p.s * 1.5, 1.2, 5);
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 7);
        ctx.fillStyle = 'rgba(255,214,140,0.28)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fillStyle = '#ffe2a8'; ctx.fill();
      }
    }
    const num = projectWorld(cam, RUNWAY.x0 + 130, y + 0.4, 0);
    if (num && num.z < 2600) {
      ctx.save(); ctx.translate(num.x, num.y); ctx.rotate(-cam.roll * 0.6);
      ctx.font = `900 ${clamp(num.s * 17, 8, 54)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(245,241,230,0.92)';
      ctx.fillText('09', 0, 0); ctx.restore();
    }
    void time;
  }

  // ---- world objects ----------------------------------------------------------
  function drawObjects(cam, f, state, time) {
    const items = [];
    const near = (x, z, range) => Math.hypot(x - f.x, z - f.z) < range;
    for (const t of SCATTER.trees) if (near(t.x, t.z, 3400)) items.push({ z: toCam(cam, t.x, t.y, t.z).z, kind: 'tree', o: t });
    for (const h of SCATTER.houses) if (near(h.x, h.z, 4200)) items.push({ z: toCam(cam, h.x, h.y, h.z).z, kind: 'house', o: h });
    for (const t of SCATTER.turbines) items.push({ z: toCam(cam, t.x, t.y, t.z).z, kind: 'turbine', o: t });
    for (const b of BEACONS) items.push({ z: toCam(cam, b.x, b.y, b.z).z, kind: 'beacon', o: b });
    if (state.sortie.goal !== 'drops') {
      for (const r of RINGS) if (!r.taken) items.push({ z: toCam(cam, r.x, r.y, r.z).z, kind: 'ring', o: r });
    }
    for (const c of state.crates) items.push({ z: toCam(cam, c.x, c.y, c.z).z, kind: 'crate', o: c });
    items.sort((a, b) => b.z - a.z);

    for (const item of items) {
      if (item.z < 4) continue;
      const o = item.o;
      if (item.kind === 'tree') {
        const base = projectWorld(cam, o.x, o.y, o.z);
        const top = projectWorld(cam, o.x, o.y + 17 * o.s, o.z);
        if (!base || !top) continue;
        const wdt = clamp(base.s * 6.5 * o.s, 1, 26);
        const tone = 34 + o.tone * 30;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - wdt, base.y); ctx.lineTo(base.x + wdt, base.y);
        ctx.closePath(); ctx.fillStyle = `rgb(${tone * 0.55 | 0},${tone + 52 | 0},${tone * 0.9 | 0})`; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(top.x, top.y + (base.y - top.y) * 0.34);
        ctx.lineTo(base.x - wdt * 0.72, base.y - (base.y - top.y) * 0.18);
        ctx.lineTo(base.x + wdt * 0.72, base.y - (base.y - top.y) * 0.18);
        ctx.closePath(); ctx.fillStyle = `rgba(24,74,48,0.85)`; ctx.fill();
      } else if (item.kind === 'house') {
        const p = projectWorld(cam, o.x, o.y, o.z);
        if (!p) continue;
        const wdt = clamp(p.s * 15, 2, 60), hgt = clamp(p.s * 9, 1.5, 36);
        ctx.fillStyle = o.tone > 0.5 ? '#e8dcc8' : '#d9c6ae';
        ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
        ctx.beginPath();
        ctx.moveTo(p.x - wdt * 0.62, p.y - hgt); ctx.lineTo(p.x, p.y - hgt * 1.75);
        ctx.lineTo(p.x + wdt * 0.62, p.y - hgt); ctx.closePath();
        ctx.fillStyle = o.tone > 0.5 ? '#9c4a3c' : '#6e4a52'; ctx.fill();
        if (o.lit && wdt > 7) {
          ctx.fillStyle = '#ffd98a';
          ctx.fillRect(p.x - wdt * 0.28, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.3);
          ctx.fillRect(p.x + wdt * 0.14, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.3);
        }
      } else if (item.kind === 'turbine') {
        const base = projectWorld(cam, o.x, o.y, o.z);
        const hub = projectWorld(cam, o.x, o.y + 74, o.z);
        if (!base || !hub) continue;
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y);
        ctx.strokeStyle = 'rgba(240,238,232,0.9)'; ctx.lineWidth = clamp(base.s * 1.6, 1, 5); ctx.stroke();
        const blade = clamp(hub.s * 34, 3, 90);
        for (let i = 0; i < 3; i++) {
          const a = time * 1.5 + o.phase + (i * Math.PI * 2) / 3;
          ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
          ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
          ctx.strokeStyle = 'rgba(245,244,238,0.92)'; ctx.lineWidth = clamp(hub.s * 1.3, 1, 4); ctx.stroke();
        }
      } else if (item.kind === 'beacon') {
        drawBeacon(cam, o, state, time);
      } else if (item.kind === 'ring') {
        drawRing(cam, o, state, time);
      } else if (item.kind === 'crate') {
        const p = projectWorld(cam, o.x, o.y, o.z);
        if (!p) continue;
        const s = clamp(p.s * 3.4, 2, 26);
        if (!o.landed) { // parachute canopy
          ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.7, s * 1.5, Math.PI, 0);
          ctx.fillStyle = '#ff8a5c'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,243,223,0.8)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p.x - s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
          ctx.moveTo(p.x + s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
        ctx.fillStyle = '#b07a3f'; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        ctx.strokeStyle = '#7c5226'; ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
  }

  function drawRing(cam, ring, state, time) {
    const active = state.sortie.goal !== 'drops'
      && RINGS.find((r) => !r.taken) === ring;
    const pulse = 1 + Math.sin(time * 3.2) * 0.035;
    const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push([ring.x + rx * Math.cos(a) * ring.r * pulse,
        ring.y + Math.sin(a) * ring.r * pulse,
        ring.z + rz * Math.cos(a) * ring.r * pulse]);
    }
    const draw = (width, style) => {
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        const s = projectWorld(cam, p[0], p[1], p[2]);
        if (!s) { started = false; continue; }
        if (!started) { ctx.moveTo(s.x, s.y); started = true; } else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke();
    };
    const centre = projectWorld(cam, ring.x, ring.y, ring.z);
    const wdt = centre ? clamp(centre.s * 5.5, 2, 15) : 4;
    draw(wdt * 2.5, active ? 'rgba(255,140,60,0.30)' : 'rgba(255,180,84,0.16)');
    draw(wdt, active ? '#ffb454' : 'rgba(255,196,110,0.75)');
    draw(Math.max(1.4, wdt * 0.38), active ? '#fff3df' : 'rgba(255,243,223,0.7)');
    if (active && centre && centre.z < 5200) {
      ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3df';
      ctx.fillText(`▼ ${Math.round(centre.z)} m`, centre.x, centre.y - ring.r * centre.s - 12);
    }
  }

  function drawBeacon(cam, beacon, state, time) {
    const active = state.sortie.goal === 'drops' && BEACONS.find((b) => !b.done) === beacon;
    // Target circle on the ground.
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const x = beacon.x + Math.cos(a) * beacon.r, z = beacon.z + Math.sin(a) * beacon.r;
      pts.push([x, terrainHeight(x, z) + 2.5, z]);
    }
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      const s = projectWorld(cam, p[0], p[1], p[2]);
      if (!s) { started = false; continue; }
      if (!started) { ctx.moveTo(s.x, s.y); started = true; } else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = beacon.done ? 'rgba(127,231,196,0.85)'
      : active ? `rgba(127,231,196,${0.65 + Math.sin(time * 4) * 0.3})` : 'rgba(255,180,84,0.55)';
    ctx.lineWidth = active ? 4 : 2.5; ctx.stroke();
    // Smoke column: stacked drifting puffs, orange flare at the base.
    for (let i = 0; i < 9; i++) {
      const t = (time * 0.14 + i / 9) % 1;
      const p = projectWorld(cam, beacon.x + t * 90, beacon.y + 8 + t * 190, beacon.z - t * 26);
      if (!p) continue;
      const r = clamp(p.s * (6 + t * 17), 2, 44);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7);
      ctx.fillStyle = beacon.done ? `rgba(190,230,210,${0.3 * (1 - t)})` : `rgba(255,160,90,${0.34 * (1 - t)})`;
      ctx.fill();
    }
    const base = projectWorld(cam, beacon.x, beacon.y + 4, beacon.z);
    if (base && base.z < 6000 && (active || beacon.done || state.sortie.goal === 'drops')) {
      ctx.beginPath(); ctx.arc(base.x, base.y, clamp(base.s * 4, 2, 9), 0, 7);
      ctx.fillStyle = beacon.done ? '#7fe7c4' : '#ffcf7a'; ctx.fill();
      ctx.font = '800 12.5px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,243,223,0.95)';
      ctx.fillText(beacon.done ? `✓ ${beacon.name}` : `${beacon.name} · ${Math.round(base.z)} m`, base.x, base.y - 16);
    }
  }

  function drawClouds(cam, time) {
    const sorted = SCATTER.clouds
      .map((c) => ({ c, z: toCam(cam, c.x, c.y, c.z).z }))
      .filter((e) => e.z > 60).sort((a, b) => b.z - a.z);
    for (const { c } of sorted) {
      const drift = ((time * 7) % 400);
      const p = projectWorld(cam, c.x + drift, c.y, c.z);
      if (!p) continue;
      const wdt = clamp(p.s * c.s, 20, W * 0.9), hgt = wdt * 0.24;
      for (const [ox, oy, s] of [[0, 0, 1], [-0.34, 0.14, 0.66], [0.36, 0.1, 0.72], [0.05, -0.24, 0.6]]) {
        const grad = ctx.createRadialGradient(p.x + ox * wdt, p.y + oy * hgt, 2, p.x + ox * wdt, p.y + oy * hgt, wdt * s * 0.55);
        grad.addColorStop(0, `rgba(255,214,190,${0.5 - c.tone * 0.16})`);
        grad.addColorStop(0.65, `rgba(244,180,170,${0.28 - c.tone * 0.08})`);
        grad.addColorStop(1, 'rgba(240,170,170,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.ellipse(p.x + ox * wdt, p.y + oy * hgt, wdt * s * 0.55, hgt * s, 0, 0, 7); ctx.fill();
      }
    }
  }

  // ---- the aircraft ------------------------------------------------------------
  function drawPlaneChase(f, time, scale = 1, cx = W / 2, cy = H * 0.63) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-f.roll * 0.82);
    ctx.scale(scale * 1.04, scale * 0.8); // foreshortened chase view, not top-down
    const bob = Math.sin(time * 2.1) * 2.2;
    ctx.translate(0, bob);
    // Wing (behind fuselage), ember-orange tips.
    const wingGrad = ctx.createLinearGradient(-215, 0, 215, 0);
    wingGrad.addColorStop(0, '#e85d3d'); wingGrad.addColorStop(0.16, '#f4ead8');
    wingGrad.addColorStop(0.5, '#fff8ec'); wingGrad.addColorStop(0.84, '#f4ead8');
    wingGrad.addColorStop(1, '#e85d3d');
    ctx.beginPath();
    ctx.moveTo(-218, 16); ctx.quadraticCurveTo(-120, -6, -34, 2);
    ctx.lineTo(34, 2); ctx.quadraticCurveTo(120, -6, 218, 16);
    ctx.quadraticCurveTo(120, 26, 30, 20); ctx.lineTo(-30, 20);
    ctx.quadraticCurveTo(-120, 26, -218, 16); ctx.closePath();
    ctx.fillStyle = wingGrad; ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,40,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    // Aileron hinge lines + flap hint.
    ctx.strokeStyle = 'rgba(120,80,60,0.4)'; ctx.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 78, 17); ctx.quadraticCurveTo(s * 150, 12, s * 206, 17); ctx.stroke();
    }
    // Tailplane + fin.
    ctx.beginPath();
    ctx.moveTo(-74, 66); ctx.quadraticCurveTo(0, 52, 74, 66);
    ctx.quadraticCurveTo(0, 78, -74, 66); ctx.closePath();
    ctx.fillStyle = '#f0e2cc'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, 70); ctx.quadraticCurveTo(-4, 6, 3, -16);
    ctx.quadraticCurveTo(16, 18, 12, 70); ctx.closePath();
    const finGrad = ctx.createLinearGradient(0, -16, 0, 70);
    finGrad.addColorStop(0, '#ff8a5c'); finGrad.addColorStop(1, '#d94f30');
    ctx.fillStyle = finGrad; ctx.fill();
    ctx.fillStyle = '#fff3df'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('K7', 3, 34);
    // Fuselage.
    const bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
    bodyGrad.addColorStop(0, '#cbb99e'); bodyGrad.addColorStop(0.32, '#fff8ec');
    bodyGrad.addColorStop(0.55, '#ffffff'); bodyGrad.addColorStop(1, '#b7a284');
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.quadraticCurveTo(27, -104, 29, -38);
    ctx.quadraticCurveTo(30, 28, 15, 74);
    ctx.quadraticCurveTo(6, 88, 0, 88);
    ctx.quadraticCurveTo(-6, 88, -15, 74);
    ctx.quadraticCurveTo(-30, 28, -29, -38);
    ctx.quadraticCurveTo(-27, -104, 0, -118);
    ctx.closePath(); ctx.fillStyle = bodyGrad; ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,40,0.3)'; ctx.stroke();
    // Ember cheatline.
    ctx.beginPath(); ctx.moveTo(-28, -6); ctx.quadraticCurveTo(0, 4, 28, -6);
    ctx.lineTo(26, 6); ctx.quadraticCurveTo(0, 16, -26, 6); ctx.closePath();
    ctx.fillStyle = '#e85d3d'; ctx.fill();
    // Canopy glass with dawn reflection.
    const glass = ctx.createLinearGradient(-18, -92, 18, -30);
    glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(0.45, '#3d6f9e'); glass.addColorStop(1, '#173a5e');
    ctx.beginPath(); ctx.ellipse(0, -58, 17.5, 36, 0, 0, 7); ctx.fillStyle = glass; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-6, -74, 6, 17, -0.35, 0, 7);
    ctx.fillStyle = 'rgba(255,220,180,0.75)'; ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,70,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -58, 17.5, 36, 0, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-17, -52); ctx.lineTo(17, -52); ctx.stroke();
    // Prop disc + spinner at the nose.
    const propR = 56;
    ctx.beginPath(); ctx.ellipse(0, -116, propR, propR * 0.24, 0, 0, 7);
    ctx.fillStyle = `rgba(40,36,44,${0.1 + f.throttle * 0.16})`; ctx.fill();
    ctx.strokeStyle = `rgba(40,36,44,${0.25 + f.throttle * 0.3})`; ctx.lineWidth = 2.4; ctx.stroke();
    for (let i = 0; i < 2; i++) {
      const a = time * (14 + f.throttle * 46) + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * propR * 0.92, -116 + Math.sin(a) * propR * 0.22);
      ctx.lineTo(-Math.cos(a) * propR * 0.92, -116 - Math.sin(a) * propR * 0.22);
      ctx.strokeStyle = 'rgba(52,44,40,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.beginPath(); ctx.ellipse(0, -116, 8, 6, 0, 0, 7); ctx.fillStyle = '#d94f30'; ctx.fill();
    // Gear legs + wheels when down.
    if (f.gear) {
      ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 18, 22); ctx.lineTo(s * 34, 52); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(s * 36, 58, 8, 11, 0, 0, 7); ctx.fillStyle = '#26242a'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 36, 58, 3.4, 4.6, 0, 0, 7); ctx.fillStyle = '#cfc8ba'; ctx.fill();
      }
    }
    // Nav lights: red left, green right, white strobe.
    const blink = (time % 1.4) < 0.09;
    for (const [x, color] of [[-216, '#ff4455'], [216, '#38e08a']]) {
      ctx.beginPath(); ctx.arc(x, 15, 5, 0, 7); ctx.fillStyle = color; ctx.fill();
      ctx.beginPath(); ctx.arc(x, 15, 12, 0, 7); ctx.fillStyle = color + '44'; ctx.fill();
    }
    if (blink) { ctx.beginPath(); ctx.arc(0, 86, 6, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); }
    ctx.restore();
  }

  function drawCockpitNose(f, time) {
    // Engine cowling + prop arc low in frame; the panel itself is HUD work.
    ctx.save();
    ctx.translate(W / 2, H * 0.86);
    ctx.rotate(-f.roll * 0.24);
    const cowl = ctx.createLinearGradient(-W * 0.16, 0, W * 0.16, 0);
    cowl.addColorStop(0, '#a98f6e'); cowl.addColorStop(0.5, '#fff3df'); cowl.addColorStop(1, '#8f775c');
    ctx.beginPath();
    ctx.moveTo(-W * 0.17, H * 0.16);
    ctx.quadraticCurveTo(-W * 0.1, -H * 0.055, 0, -H * 0.07);
    ctx.quadraticCurveTo(W * 0.1, -H * 0.055, W * 0.17, H * 0.16);
    ctx.closePath(); ctx.fillStyle = cowl; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-W * 0.13, H * 0.02); ctx.quadraticCurveTo(0, -H * 0.028, W * 0.13, H * 0.02);
    ctx.lineTo(W * 0.14, H * 0.055); ctx.quadraticCurveTo(0, H * 0.005, -W * 0.14, H * 0.055);
    ctx.closePath(); ctx.fillStyle = '#e85d3d'; ctx.fill();
    const propR = W * 0.21;
    ctx.beginPath(); ctx.ellipse(0, -H * 0.068, propR, propR * 0.16, 0, 0, 7);
    ctx.fillStyle = `rgba(40,36,44,${0.07 + f.throttle * 0.12})`; ctx.fill();
    ctx.strokeStyle = `rgba(40,36,44,${0.2 + f.throttle * 0.26})`; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -H * 0.068, 15, 10, 0, 0, 7); ctx.fillStyle = '#d94f30'; ctx.fill();
    void time;
    ctx.restore();
  }

  function drawParticles(cam, particles) {
    for (const p of particles) {
      const s = projectWorld(cam, p.x, p.y, p.z);
      if (!s) continue;
      ctx.beginPath(); ctx.arc(s.x, s.y, clamp(s.s * p.r, 0.8, 9), 0, 7);
      ctx.fillStyle = p.color.replace('A', String(clamp(p.life, 0, 1) * 0.55));
      ctx.fill();
    }
  }

  function draw(scene) {
    const { f, state, cameraMode, time, particles } = scene;
    const cam = makeCamera(f, cameraMode, time);
    drawSky(cam, time);
    drawTerrain(cam, f);
    drawRunway(cam, time);
    drawObjects(cam, f, state, time);
    drawClouds(cam, time);
    drawParticles(cam, particles || []);
    if (cameraMode === 'cockpit') drawCockpitNose(f, time);
    else if (cameraMode === 'wing') drawPlaneChase(f, time, Math.min(W, 1280) / 1650, W * 0.56, H * 0.6);
    else drawPlaneChase(f, time, Math.min(W, 1280) / 1280);
    // Vignette to seat the scene.
    const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.98);
    vig.addColorStop(0, 'rgba(8,10,24,0)'); vig.addColorStop(1, 'rgba(8,10,24,0.34)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    return cam;
  }

  return { draw, resize, get size() { return { W, H }; }, ctx };
}
