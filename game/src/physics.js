// physics.js — arcade flight model with real consequences: throttle/speed
// energy trade, banked turns, stall, flaps, gear drag, fuel, hull, thermals.
import { clamp, wrapAngle } from './random.js';
import { terrainHeight, thermalAt, RUNWAY } from './terrain.js';
import { AIRCRAFT } from './config.js';

export const KNOT = 0.514444; // m/s per knot

export function newFlight(airborne = false) {
  return airborne
    ? { x: -1500, y: 330, z: -350, heading: 1.15, pitch: 0.02, roll: 0,
        speed: 58, throttle: 0.72, vy: 0, fuel: AIRCRAFT.fuelLitres, hull: 100,
        flaps: false, gear: false, onGround: false, stalled: false, gLoad: 1 }
    : { x: RUNWAY.x0 + 130, y: RUNWAY.y + 2.2, z: RUNWAY.z, heading: Math.PI / 2,
        pitch: 0, roll: 0, speed: 0, throttle: 0, vy: 0,
        fuel: AIRCRAFT.fuelLitres, hull: 100, flaps: false, gear: true,
        onGround: true, stalled: false, gLoad: 1 };
}

export function stepFlight(f, input, dt, windStrength = 0.4, time = 0) {
  const knots = f.speed / KNOT;
  const stallKnots = f.flaps ? AIRCRAFT.flapStallKnots : AIRCRAFT.stallKnots;
  f.stalled = !f.onGround && knots < stallKnots;

  // Throttle spools; an empty tank means a glider.
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);
  const power = f.fuel > 0 ? f.throttle : 0;
  f.fuel = Math.max(0, f.fuel - dt * (0.12 + power * 1.05));

  // Controls answer with airspeed: sluggish slow, crisp fast.
  const authority = clamp(knots / 95, 0.25, 1.25);
  const targetRoll = input.bank * 1.05;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.2 * authority);
  if (!f.onGround) {
    f.pitch = clamp(f.pitch + input.pitch * dt * 0.85 * authority, -0.62, 0.55);
    if (input.pitch === 0) f.pitch += (0.015 - f.pitch) * dt * 0.35; // gentle stability
    if (f.stalled) f.pitch = Math.max(-0.5, f.pitch - dt * 0.55); // nose drops
  } else {
    f.pitch = knots > stallKnots + 6 && input.pitch > 0.25 ? Math.min(0.24, f.pitch + dt * 0.5) : 0;
    f.roll *= Math.max(0, 1 - dt * 6);
  }

  // Bank turns the nose; rudder yaws and can skid you around on the ground.
  const turnRate = f.onGround
    ? input.rudder * clamp(knots / 40, 0, 1) * 0.5
    : (Math.tan(clamp(f.roll, -1.15, 1.15)) * 9.81) / Math.max(28, f.speed)
      + input.rudder * 0.16 * authority;
  f.heading = wrapAngle(f.heading + turnRate * dt);
  f.gLoad = f.onGround ? 1 : 1 / Math.max(0.42, Math.cos(f.roll));

  // Energy: engine vs drag vs gravity along the flight path.
  const drag = 0.00042 * f.speed * f.speed * (f.flaps ? 1.55 : 1) * (f.gear ? 1.28 : 1)
    + (f.stalled ? 2.4 : 0);
  const thrust = power * 7.6 * clamp(1 - f.speed / 105, 0.12, 1);
  const gravityAlong = -Math.sin(f.pitch) * 9.81;
  f.speed = clamp(f.speed + (thrust - drag + gravityAlong) * dt, 0, AIRCRAFT.maxKnots * KNOT + 18);

  // Vertical: flight-path climb, sink when slow, thermals, gusty ridge wind.
  const liftFactor = f.stalled ? 0.25 : clamp((knots - stallKnots * 0.72) / 55, 0, 1);
  const gust = Math.sin(time * 0.9 + f.x / 420) * Math.cos(time * 0.63 + f.z / 510) * windStrength * 1.7;
  const targetVy = f.onGround ? 0
    : Math.sin(f.pitch) * f.speed * liftFactor
      - (f.stalled ? 7.5 : 1.15 * (f.flaps ? 0.7 : 1))
      + thermalAt(f.x, f.z) + gust;
  f.vy += (targetVy - f.vy) * Math.min(1, dt * 2.4);

  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  const windX = windStrength * 4.5, windZ = windStrength * -1.6; // dawn easterly
  f.x += (fx * f.speed * Math.cos(f.pitch) + windX) * dt;
  f.z += (fz * f.speed * Math.cos(f.pitch) + windZ) * dt;
  f.y += f.vy * dt;

  // Ground contact: landing, rolling, or arriving all at once.
  const groundY = terrainHeight(f.x, f.z) + 2.2;
  let event = null;
  if (f.y <= groundY) {
    const sink = -f.vy;
    const onRunway = Math.abs(f.z - RUNWAY.z) < RUNWAY.halfWidth && f.x > RUNWAY.x0 && f.x < RUNWAY.x1;
    if (!f.onGround) {
      event = { type: 'touchdown', sink, knots, onRunway, roll: Math.abs(f.roll), gear: f.gear };
      if (!f.gear) { f.hull -= 26; event.type = 'belly'; }
      else if (sink > 5.2 || Math.abs(f.roll) > 0.42) { f.hull -= (sink - 4) * 9 + 12; event.type = 'hard'; }
      else if (!onRunway && sink > 3.4) { f.hull -= 10; event.type = 'rough'; }
    }
    f.y = groundY; f.vy = 0; f.onGround = true;
    const rollingDrag = onRunway ? 0.55 : 2.6;
    f.speed = Math.max(0, f.speed - (rollingDrag + (input.brake ? 6.5 : 0)) * dt * (f.speed > 1 ? 1 : 0));
    if (f.pitch > 0.1 && knots > stallKnots + 8) { f.onGround = false; f.y += 1.5; event = { type: 'liftoff' }; }
  } else if (f.y > groundY + 3) {
    if (f.onGround) event = { type: 'liftoff' };
    f.onGround = false;
  }
  f.altitudeFt = Math.max(0, (f.y - RUNWAY.y) * 3.28084);
  f.aglFt = Math.max(0, (f.y - groundY + 2.2) * 3.28084);
  f.knots = f.speed / KNOT;
  return event;
}

export function landingScore(touch) {
  // 0..1000: sink rate is king, then centreline, speed and wings level.
  if (!touch || !touch.onRunway) return 0;
  let score = 1000;
  score -= Math.max(0, touch.sink - 0.7) * 190;
  score -= Math.max(0, touch.knots - 68) * 7;
  score -= touch.roll * 620;
  if (!touch.gear) score -= 420;
  return Math.max(60, Math.round(score));
}
