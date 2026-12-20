// shots.js — deterministic screenshot poses (?shot=cover|cockpit|rescue|results).
// Each pose is a real moment of the game: same physics state, objectives and
// HUD a player would see, frozen at a fixed time so renders are reproducible.
import { RINGS, BEACONS } from './terrain.js';

export function shotPose(name, f, state) {
  if (name === 'cover') {
    // Chase view banking toward ring 2, ridge and lake beyond, sun to the east.
    Object.assign(f, {
      x: 1295, y: 342, z: 845, heading: 0.46, pitch: 0.06, roll: -0.3,
      speed: 61, throttle: 0.78, vy: 3.2, fuel: 74, hull: 100,
      flaps: false, gear: false, onGround: false, stalled: false, gLoad: 1.18,
    });
    state.phase = 'fly'; state.done = 1; state.score = 300; state.streak = 1;
    state.time = 74; RINGS[0].taken = true;
    state.messages = [{ text: 'Ring 1 threaded  +300', tone: 'good', at: 73.4 }];
    return { cameraMode: 'chase', time: 12.4 };
  }
  if (name === 'cockpit') {
    // On final for runway 09: cockpit, gear and flaps down, threshold ahead.
    Object.assign(f, {
      x: -985, y: 152, z: 14, heading: Math.PI / 2, pitch: -0.05, roll: 0.04,
      speed: 36, throttle: 0.34, vy: -2.1, fuel: 41, hull: 96,
      flaps: true, gear: true, onGround: false, stalled: false, gLoad: 1,
    });
    state.phase = 'return'; state.done = 8; state.score = 3450; state.streak = 4;
    state.time = 196; RINGS.forEach((r) => { r.taken = true; });
    return { cameraMode: 'cockpit', time: 21.7 };
  }
  if (name === 'rescue') {
    // Low over Pine Hollow, crate away under its chute, smoke column ahead.
    Object.assign(f, {
      x: -705, y: 438, z: 945, heading: -0.5, pitch: 0.03, roll: 0.28,
      speed: 47, throttle: 0.58, vy: 0.8, fuel: 58, hull: 100,
      flaps: true, gear: false, onGround: false, stalled: false, gLoad: 1.1,
    });
    state.phase = 'fly'; state.done = 1; state.score = 486; state.time = 132;
    BEACONS[0].done = true;
    state.crates = [{
      x: -812, y: 386, z: 1108, vx: -18, vz: 30, vy: -6.5, landed: false,
    }, {
      x: 640, y: BEACONS[0].y + 1, z: 1004, vx: 0, vz: 0, vy: 0, landed: true,
    }];
    state.messages = [{ text: 'Crate away — watch the drift', tone: 'good', at: 131.5 }];
    return { cameraMode: 'chase', time: 8.9 };
  }
  if (name === 'results') {
    Object.assign(f, {
      x: 240, y: 44.2, z: 2, heading: Math.PI / 2, pitch: 0, roll: 0,
      speed: 4, throttle: 0.06, vy: 0, fuel: 38, hull: 97,
      flaps: true, gear: true, onGround: true, stalled: false, gLoad: 1,
    });
    state.phase = 'debrief'; state.done = 8; state.bestStreak = 5; state.time = 188;
    state.ledger = [['Objectives', 3450], ['Landing', 872], ['Time bonus', 48],
      ['Fuel remaining', 76], ['Hull intact', 233]];
    state.score = 4679;
    RINGS.forEach((r) => { r.taken = true; });
    return { cameraMode: 'chase', time: 30.2 };
  }
  return null;
}
