// missions.js — sortie objectives, crates, scoring and the debrief ledger.
import { RINGS, BEACONS, resetObjectives, terrainHeight } from './terrain.js';
import { landingScore } from './physics.js';

export function newSortie(sortie) {
  resetObjectives();
  return {
    sortie, phase: 'brief', // brief -> fly -> return -> debrief | crashed
    score: 0, streak: 0, bestStreak: 0, done: 0, time: 0,
    crates: [], crateCooldown: 0, messages: [], landing: null,
    ringIndex: 0, finishedAt: null,
  };
}

export function activeRing(state) {
  if (state.sortie.goal === 'rings') return RINGS.find((r) => !r.taken) || null;
  if (state.sortie.goal === 'landing' && state.done === 0) return RINGS[0];
  return null;
}

export function activeBeacon(state) {
  if (state.sortie.goal !== 'drops') return null;
  return BEACONS.find((b) => !b.done) || null;
}

export function objectiveText(state) {
  const s = state.sortie;
  if (state.phase === 'return') return 'Objectives complete — land on runway 09 (gear down!)';
  if (s.goal === 'rings') return `Thread the ember rings  ${state.done} / ${s.target}`;
  if (s.goal === 'drops') {
    const b = activeBeacon(state);
    return b ? `Drop a crate at ${b.name}  ${state.done} / ${s.target}` : 'All crews supplied';
  }
  return state.done === 0 ? 'Thread the dawn ring, then land on runway 09' : 'Land on runway 09 — slow, flat, centred';
}

function say(state, text, tone = 'good') {
  state.messages.push({ text, tone, at: state.time });
  if (state.messages.length > 4) state.messages.shift();
}

// Returns event names for audio: 'ring' | 'delivered' | 'missed'
export function updateObjectives(state, f, dt) {
  const events = [];
  state.time += dt;
  state.crateCooldown = Math.max(0, state.crateCooldown - dt);

  const ring = activeRing(state);
  if (ring && !f.onGround) {
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < ring.r) {
      ring.taken = true; state.done++; state.streak++;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      const pts = 300 + (state.streak - 1) * 150;
      state.score += pts;
      say(state, `Ring ${state.done} threaded  +${pts}${state.streak > 1 ? `  (streak ×${state.streak})` : ''}`);
      events.push('ring');
      if (state.sortie.goal === 'rings' && state.done >= state.sortie.target) state.phase = 'return';
      if (state.sortie.goal === 'landing') state.phase = 'return';
    }
  }

  // Falling crates drift with the dawn easterly, chute opens below 120 m.
  for (const crate of state.crates) {
    if (crate.landed) continue;
    crate.vy = Math.max(crate.vy - 9.81 * dt, crate.y - terrainHeight(crate.x, crate.z) < 90 ? -9 : -30);
    crate.x += (crate.vx + 3.2) * dt; crate.z += crate.vz * dt; crate.y += crate.vy * dt;
    crate.vx *= 1 - dt * 0.55; crate.vz *= 1 - dt * 0.55;
    const ground = terrainHeight(crate.x, crate.z);
    if (crate.y <= ground + 1) {
      crate.y = ground + 1; crate.landed = true;
      const beacon = BEACONS.find((b) => !b.done && Math.hypot(crate.x - b.x, crate.z - b.z) < b.r);
      if (beacon) {
        beacon.done = true; state.done++;
        const dist = Math.hypot(crate.x - beacon.x, crate.z - beacon.z);
        const pts = Math.round(520 - dist * 2.2);
        state.score += pts;
        say(state, `${beacon.name} supplied  +${pts}`);
        events.push('delivered');
        if (state.done >= state.sortie.target) state.phase = 'return';
      } else {
        state.streak = 0;
        say(state, 'Crate missed the circle — lead the drop, fly lower', 'warn');
        events.push('missed');
      }
    }
  }
  return events;
}

export function dropCrate(state, f) {
  if (state.crateCooldown > 0 || f.onGround) return false;
  state.crateCooldown = 2.2;
  state.crates.push({
    x: f.x, y: f.y - 3, z: f.z,
    vx: Math.sin(f.heading) * f.speed * 0.92,
    vz: Math.cos(f.heading) * f.speed * 0.92,
    vy: f.vy - 1, landed: false,
  });
  return true;
}

export function finishSortie(state, f, touch) {
  state.landing = touch;
  const landPts = landingScore(touch);
  const timeBonus = Math.max(0, Math.round((state.sortie.parSeconds - state.time) * 2.2));
  const fuelBonus = Math.round(f.fuel * 2);
  const hullBonus = Math.round(Math.max(0, f.hull) * 2.4);
  state.ledger = [
    ['Objectives', state.score],
    ['Landing', landPts],
    ['Time bonus', timeBonus],
    ['Fuel remaining', fuelBonus],
    ['Hull intact', hullBonus],
  ];
  state.score += landPts + timeBonus + fuelBonus + hullBonus;
  state.phase = 'debrief';
  state.finishedAt = state.time;
  return state.score;
}
