// Headless play-test: a simple autopilot flies the whole mail run through the
// real physics in world.js — take-off, all twelve rings, final approach and
// landing — and asserts the run finishes. Run: node tools/autopilot-test.mjs

import { createState, objective, stepFlight, terrainHeight, WORLD } from '../game/src/world.js';

const s = createState();
s.phase = 'flying';
const dt = 1 / 60;
let maxAlt = 0;

for (let tick = 0; tick < 60 * 900 && s.phase === 'flying'; tick++) {
  const obj = objective(s);
  const onFinal = s.ring >= 12;
  // Aim point: the ring centre, or a touchdown point down the runway.
  const aimAlt = onFinal
    ? Math.max(WORLD.runway.alt - 2, WORLD.runway.alt - 2 + (WORLD.runway.z - 180 - s.z) * 0.085)
    : obj.alt;
  const climbErr = aimAlt - s.alt;
  const groundClear = s.alt - terrainHeight(s.x, s.z);
  let pitch = Math.max(-1, Math.min(1, climbErr * (onFinal ? 0.03 : 0.012) + (s.vspeed < -6 ? 0.35 : 0)));
  if (groundClear < 55 && s.elapsed > 6 && !onFinal) pitch = Math.max(pitch, 0.55);
  if (onFinal && groundClear < 18 && s.vspeed < -3.5) pitch = Math.max(pitch, 0.1); // gentle flare
  if (s.elapsed < 5) pitch = s.speed > 30 ? 0.6 : 0; // rotate once rolling fast
  // On final, steer for the centreline and settle on a north heading instead
  // of chasing the objective point past the threshold.
  let rel = obj.relBearing;
  if (onFinal) {
    const desired = Math.atan2(WORLD.runway.x - s.x, 700);
    rel = desired - s.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
  }
  const roll = Math.max(-1, Math.min(1, rel * 1.7));
  const wantSpeed = onFinal && obj.dist < 1400 ? 37 : 62;
  const throttle = s.speed < wantSpeed ? 1 : s.speed > wantSpeed + 12 ? -1 : 0;
  stepFlight(s, { pitch, roll, throttle, brake: onFinal && s.speed > 42 }, dt);
  maxAlt = Math.max(maxAlt, s.alt);
  s.events.length = 0;
  if (process.env.DEBUG && onFinal && tick % 120 === 0) console.log(Math.round(s.elapsed), Math.round(s.x), Math.round(s.z), Math.round(s.alt), 'gnd', Math.round(terrainHeight(s.x, s.z)), 'spd', Math.round(s.speed), 'vs', s.vspeed.toFixed(1), 'roll', s.roll.toFixed(2), 'hdg', s.heading.toFixed(2), 'pitch', s.pitch.toFixed(2));
}

console.log(JSON.stringify({
  phase: s.phase, rings: `${s.ringsHit}/12`, score: s.score,
  seconds: Math.round(s.elapsed), fuelLeft: Math.round(s.fuel),
  maxAltM: Math.round(maxAlt), grade: s.landedGrade,
}, null, 2));
if (s.phase !== 'finished' || s.ringsHit !== 12) {
  console.error('AUTOPILOT TEST FAILED');
  process.exit(1);
}
console.log('AUTOPILOT TEST PASSED');
