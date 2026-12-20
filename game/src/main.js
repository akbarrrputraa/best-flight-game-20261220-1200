// main.js — Emberwing Ridge Rescue game loop and screen flow.
// Menu (sortie board) -> takeoff roll -> objectives -> return & land -> debrief.
import { SORTIES } from './config.js';
import { newFlight, stepFlight } from './physics.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { drawFlightHud, drawMenu, drawDebrief, drawPause } from './hud.js';
import { newSortie, updateObjectives, dropCrate, finishSortie } from './missions.js';
import { shotPose } from './shots.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let selected = shotName === 'rescue' ? 1 : 0;
let screen = 'menu'; // menu | fly | paused | debrief | crashed
let cameraMode = 'chase';
let f = newFlight(true);
let state = newSortie(SORTIES[selected]);
let time = 6;
let particles = [];
let warnCooldown = 0;
let best = Number(localStorage.getItem('emberwing-best') || 0);

function announce(msg) { status.textContent = msg; }

function startSortie(index, airborne = false) {
  selected = index;
  f = newFlight(airborne);
  state = newSortie(SORTIES[index]);
  state.phase = 'fly';
  particles = [];
  screen = 'fly';
  cameraMode = 'chase';
  announce(`${SORTIES[index].title}. ${SORTIES[index].brief}`);
}

function toMenu() {
  screen = 'menu';
  f = newFlight(true);
  state = newSortie(SORTIES[selected]);
  state.phase = 'fly'; state.done = 0;
  cameraMode = 'chase';
}

const input = createInput(canvas, (action) => {
  audio.unlock();
  if (action.startsWith('sortie')) {
    const idx = Number(action.slice(6)) - 1;
    if (screen === 'menu') { selected = idx; audio.click(); }
    return;
  }
  switch (action) {
    case 'confirm':
      if (screen === 'menu') { startSortie(selected); audio.click(); }
      break;
    case 'flaps':
      if (screen === 'fly') { f.flaps = !f.flaps; announce(f.flaps ? 'Flaps down' : 'Flaps up'); }
      break;
    case 'gear':
      if (screen === 'fly') { f.gear = !f.gear; announce(f.gear ? 'Gear down' : 'Gear up'); }
      break;
    case 'drop':
      if (screen === 'fly' && dropCrate(state, f)) { audio.drop(); announce('Crate away'); }
      break;
    case 'camera':
      cameraMode = cameraMode === 'chase' ? 'cockpit' : cameraMode === 'cockpit' ? 'wing' : 'chase';
      announce(`Camera: ${cameraMode}`);
      break;
    case 'pause':
      if (screen === 'fly') screen = 'paused';
      else if (screen === 'paused') screen = 'fly';
      break;
    case 'mute': announce(audio.toggleMute() ? 'Muted' : 'Sound on'); break;
    case 'restart':
      if (screen !== 'menu') startSortie(selected);
      break;
    case 'menu': toMenu(); break;
  }
});

// Deterministic screenshot poses render one frozen, fully-instrumented frame.
if (shotName) {
  startSortie(selected, true);
  const pose = shotPose(shotName, f, state);
  if (pose) {
    cameraMode = pose.cameraMode;
    time = pose.time;
    f.knots = f.speed / 0.514444;
    f.altitudeFt = Math.max(0, (f.y - 42) * 3.28084);
    f.aglFt = f.altitudeFt;
    screen = shotName === 'results' ? 'debrief' : 'fly';
    draw();
    window.__emberwingReady = true;
  }
}

function spawnContrail(dt) {
  if (f.onGround || f.knots < 78) return;
  const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
  for (const side of [-1, 1]) {
    if (Math.random() < dt * 22) {
      particles.push({
        x: f.x + rx * side * 13 - Math.sin(f.heading) * 6,
        y: f.y - 0.5, z: f.z + rz * side * 13 - Math.cos(f.heading) * 6,
        r: 1.1, life: 0.85, color: 'rgba(255,240,225,A)',
      });
    }
  }
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}

function update(dt) {
  time += dt;
  if (screen === 'menu') {
    // Attract mode: the Emberwing cruises the valley behind the sortie board.
    const demo = { bank: Math.sin(time * 0.16) * 0.42, pitch: Math.sin(time * 0.23) * 0.16,
      rudder: 0, throttleUp: f.throttle < 0.74, throttleDown: false, brake: false };
    f.y += (430 - f.y) * dt * 0.12;
    stepFlight(f, demo, dt, 0.3, time);
    if (Math.hypot(f.x, f.z) > 3400) f.heading += dt * 0.35;
    spawnContrail(dt);
    return;
  }
  if (screen !== 'fly') return;

  const controls = input.poll();
  const event = stepFlight(f, controls, dt, state.sortie.wind, time);
  const events = updateObjectives(state, f, dt);
  for (const e of events) {
    if (e === 'ring') audio.ring(state.streak);
    if (e === 'delivered') audio.delivered();
    if (e === 'missed') audio.warning();
  }
  spawnContrail(dt);
  for (const p of particles) { p.life -= dt * 0.5; p.r += dt * 1.6; p.y += dt * 0.7; }
  particles = particles.filter((p) => p.life > 0);

  warnCooldown -= dt;
  if ((f.stalled || (f.aglFt < 240 && !f.onGround && f.vy < -4.5)) && warnCooldown <= 0) {
    audio.warning(); warnCooldown = 1.1;
  }
  audio.update(f.throttle, f.knots, true);

  if (event?.type === 'liftoff') announce('Airborne');
  if (event && ['touchdown', 'hard', 'belly', 'rough'].includes(event.type)) {
    audio.thump(event.type !== 'touchdown');
    const landedHome = state.phase === 'return' && event.onRunway && f.speed < 34;
    if (f.hull <= 0) {
      screen = 'crashed'; state.phase = 'crashed';
      announce('The Emberwing is down.');
    } else if (landedHome && state.time > 12) {
      // Roll out, then debrief once slow enough to call it parked.
      state.pendingLanding = event;
    } else if (event.type === 'belly') {
      state.messages.push({ text: 'Belly landing! Gear is G', tone: 'warn', at: state.time });
    } else if (event.type === 'hard') {
      state.messages.push({ text: 'Hard arrival — hull damaged', tone: 'warn', at: state.time });
      state.streak = 0;
    }
  }
  if (state.pendingLanding && f.onGround && f.knots < 16) {
    finishSortie(state, f, state.pendingLanding);
    screen = 'debrief';
    audio.fanfare();
    if (state.score > best) {
      best = state.score;
      try { localStorage.setItem('emberwing-best', String(best)); } catch { /* private mode */ }
    }
    announce(`Sortie complete. Score ${state.score}.`);
  }
  if (f.hull <= 0 && screen === 'fly') { screen = 'crashed'; state.phase = 'crashed'; }
  // Soft world edge: nudge the nose home instead of an invisible wall.
  if (Math.hypot(f.x, f.z) > 5600 && !f.onGround) {
    state.messages.push({ text: 'Edge of the valley — turn back', tone: 'warn', at: state.time });
    f.heading += dt * 0.5;
  }
}

function draw() {
  const { W, H } = renderer.size;
  renderer.draw({ f, state, cameraMode, time, particles });
  if (screen === 'menu') drawMenu(renderer.ctx, W, H, selected, time);
  else {
    drawFlightHud(renderer.ctx, W, H, { f, state, cameraMode, time });
    if (screen === 'paused') drawPause(renderer.ctx, W, H);
    if (screen === 'debrief') drawDebrief(renderer.ctx, W, H, state, f, false);
    if (screen === 'crashed') drawDebrief(renderer.ctx, W, H, state, f, true);
  }
}

if (!shotName) {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__emberwingReady = true;
}
