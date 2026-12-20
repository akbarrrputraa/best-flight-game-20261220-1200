// terrain.js — the Emberwing valley: analytic heightfield, river, lake, runway,
// ring course, rescue beacons, village and scatter. One seeded world, no assets.
import { fbm, hash2, clamp, mulberry32 } from './random.js';

export const RUNWAY = { x0: -620, x1: 620, z: 0, halfWidth: 26, y: 42, headingDeg: 90 };
export const LAKE = { x: 1750, z: -2350, rx: 950, rz: 620, y: 30 };
export const valleyCentreX = (z) => 850 * Math.sin(z / 2100) + 320 * Math.sin(z / 760 + 1.7);
export const riverX = (z) => valleyCentreX(z) + 260 * Math.sin(z / 540 + 0.6);

function rawHeight(x, z) {
  const dValley = Math.abs(x - valleyCentreX(z));
  const wall = Math.pow(clamp((dValley - 620) / 1900, 0, 1), 1.65) * 980;
  const north = clamp((z - 2600) / 2600, 0, 1) ** 2 * 620;
  const south = clamp((-z - 3400) / 2600, 0, 1) ** 2 * 480;
  const ridge = fbm(x / 1500 + 9, z / 1500 - 4, 11, 4);
  const detail = fbm(x / 340, z / 340, 23, 3);
  let h = 34 + wall * (0.55 + ridge * 0.95) + north * (0.5 + ridge) + south * ridge
    + detail * 46 * clamp(dValley / 900, 0.12, 1) + fbm(x / 2600, z / 2600, 5, 2) * 60;
  // Carve the river channel.
  const dRiver = Math.abs(x - riverX(z));
  if (dRiver < 150) h = Math.min(h, 30 + (dRiver / 150) ** 2 * 26);
  // Flatten the lake basin.
  const dl = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2;
  if (dl < 1.35) h = Math.min(h, 26 + Math.max(0, dl - 0.72) * 90);
  return h;
}

export function terrainHeight(x, z) {
  let h = rawHeight(x, z);
  // Airfield plateau blends into the valley floor.
  const dx = Math.max(Math.abs(x) - 760, 0), dz = Math.max(Math.abs(z) - 240, 0);
  const dField = Math.hypot(dx, dz);
  if (dField < 520) {
    const t = clamp(dField / 520, 0, 1);
    h = RUNWAY.y + (h - RUNWAY.y) * (t * t * (3 - 2 * t));
  }
  return h;
}

export const isWater = (x, z) =>
  ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 0.78
  || Math.abs(x - riverX(z)) < 52;

export function surfaceKind(x, z, h) {
  if (isWater(x, z) && h < 46) return 'water';
  if (Math.abs(z - RUNWAY.z) < RUNWAY.halfWidth + 6 && x > RUNWAY.x0 - 8 && x < RUNWAY.x1 + 8) return 'runway';
  if (h > 780) return 'snow';
  if (h > 560) return 'rock';
  if (h > 300) return 'pine';
  if (h > 120) return 'meadow';
  return 'field';
}

// The ring course: a flowing loop east up the valley, over the north saddle,
// and home down the west wall. Headings face the next ring.
const RING_POINTS = [
  [1050, 260, 350], [1500, 380, 1250], [900, 520, 2150], [150, 640, 2900],
  [-750, 700, 2650], [-1350, 560, 1650], [-1250, 420, 650], [-450, 300, -150],
];
export const RINGS = RING_POINTS.map(([x, y, z], i) => {
  // Ring faces the incoming course leg, so it reads as a circle on approach.
  const [px, , pz] = RING_POINTS[(i + RING_POINTS.length - 1) % RING_POINTS.length];
  return { id: i, x, y, z, r: 62, heading: Math.atan2(x - px, z - pz), taken: false };
});

export const BEACONS = [
  { id: 0, name: 'Miller Ford', x: 620, z: 980 },
  { id: 1, name: 'Pine Hollow', x: -980, z: 1420 },
  { id: 2, name: 'Lakewatch', x: 1180, z: -1680 },
  { id: 3, name: 'Saddle Camp', x: -420, z: 2680 },
  { id: 4, name: 'Ember Falls', x: 1420, z: 2380 },
].map((b) => ({ ...b, y: terrainHeight(b.x, b.z), r: 130, done: false }));

export function resetObjectives() {
  for (const r of RINGS) r.taken = false;
  for (const b of BEACONS) b.done = false;
}

// Deterministic scatter: pines on slopes, houses in the village, turbines on
// the west ridge, clouds drifting over the valley.
function scatter() {
  const rnd = mulberry32(20261220);
  const trees = [], houses = [], turbines = [], clouds = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const x = (rnd() - 0.5) * 9000, z = (rnd() - 0.5) * 9000;
    const h = terrainHeight(x, z);
    if (h > 90 && h < 620 && !isWater(x, z) && Math.abs(z) > 180) {
      trees.push({ x, z, y: h, s: 0.7 + rnd() * 0.9, tone: rnd() });
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = -520 + rnd() * 1180, z = -560 + rnd() * 300;
    houses.push({ x, z, y: terrainHeight(x, z), rot: (rnd() - 0.5) * 0.7, tone: rnd(), lit: rnd() > 0.35 });
  }
  for (let i = 0; i < 7; i++) {
    const z = 500 + i * 430, x = valleyCentreX(z) - 1750 - hash2(i, 3) * 260;
    turbines.push({ x, z, y: terrainHeight(x, z), phase: rnd() * 6.28 });
  }
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 11000, z: (rnd() - 0.5) * 11000,
      y: 950 + rnd() * 650, s: 260 + rnd() * 520, tone: rnd(),
    });
  }
  return { trees, houses, turbines, clouds };
}
export const SCATTER = scatter();

export const thermalAt = (x, z) => {
  // Sun-warmed west wall lifts; the lake sinks. Read by physics each tick.
  const west = clamp((-x - 700) / 1400, 0, 1) * 2.6;
  const lake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 1 ? -1.4 : 0;
  return west + lake;
};
