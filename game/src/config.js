// config.js — Emberwing Ridge Rescue: palette, aircraft limits, sortie cards.
export const PALETTE = {
  dawnTop: '#1d2f5e', dawnMid: '#7a4a7e', dawnLow: '#ff9a5c', sunCore: '#ffe9b8',
  haze: 'rgba(255,176,120,0.16)', ink: '#0d1626', panel: 'rgba(10,18,32,0.78)',
  panelEdge: 'rgba(255,190,120,0.45)', cream: '#fff3df', amber: '#ffb454',
  mint: '#7fe7c4', rose: '#ff6b81', sky: '#9fd8ff', brass: '#d9a441',
};

export const AIRCRAFT = {
  name: 'Emberwing K-7', stallKnots: 52, flapStallKnots: 44, maxKnots: 168,
  cruiseKnots: 112, climbRate: 9.5, fuelLitres: 92, hull: 100,
};

export const SORTIES = [
  {
    id: 'rings', key: '1', title: 'Ridge Ring Run', tag: 'THREAD THE DAWN',
    brief: 'Thread 8 ember rings strung along the ridge. Streaks pay double; then bring her home to runway 09.',
    goal: 'rings', target: 8, parSeconds: 210, wind: 0.35,
  },
  {
    id: 'rescue', key: '2', title: 'Beacon Rescue', tag: 'SUPPLIES FROM ABOVE',
    brief: 'Five survey crews lit smoke beacons in the valley. Drop a supply crate (B) inside each glowing circle.',
    goal: 'drops', target: 5, parSeconds: 300, wind: 0.55,
  },
  {
    id: 'landing', key: '3', title: 'Greased Landing', tag: 'RUNWAY 09 AT DAWN',
    brief: 'A short hop, one ring for luck, then the real test: a slow, flat, centred touchdown on runway 09.',
    goal: 'landing', target: 1, parSeconds: 180, wind: 0.8,
  },
];

export const CONTROLS = [
  ['W / S', 'throttle'], ['← → or drag', 'bank'], ['↑ ↓ or drag', 'pitch'],
  ['A / D', 'rudder'], ['F', 'flaps'], ['G', 'gear'], ['B', 'drop crate'],
  ['C', 'camera'], ['P', 'pause'], ['M', 'mute'], ['R', 'restart'],
];

export const gradeFor = (score) =>
  score >= 4200 ? 'S — Ridge Legend' : score >= 3200 ? 'A — Dawn Ace'
  : score >= 2300 ? 'B — Steady Wing' : score >= 1400 ? 'C — Valley Pilot'
  : score >= 700 ? 'D — Still Learning' : 'E — Walked Away';
