// Staged screenshot poses. Each pose is a real flight state fed through the
// same drawFrame the player sees - no mock art, no compositing. The poses are
// chosen to show what the bounty asks for: chase and cockpit views over
// recognisable terrain, the aircraft in frame with instruments lit, a target
// ring (or the runway) ahead, and altitude / speed / heading on the HUD.

import { createState } from './world.js';

function pose(patch) {
  const s = createState();
  Object.assign(s, {
    phase: 'flying', t: 42.5, elapsed: 96, throttle: 0.82, fuel: 78,
    score: 1450, ringsHit: 4, ring: 4, combo: 3, bestCombo: 4,
    message: '', messageT: 0,
  }, patch);
  return s;
}

export const SHOTS = [
  {
    name: '1-chase-ring.png',
    // Chase view banking toward the Sable Shoulder ring, islands and the
    // lantern buoy lane below, sun setting off the port wing.
    state: () => pose({
      x: 160, z: 3850, alt: 318, heading: -0.24, pitch: 0.05, roll: -0.38,
      speed: 63, vspeed: 3.2, view: 'chase',
      message: 'TERN CROWN - PERFECT +300', messageT: 2.2,
    }),
  },
  {
    name: '2-cockpit.png',
    // Cockpit view: brass gauges lit, horizon banked, Lantern Cay ring framed
    // in the windshield over the harbour village.
    state: () => pose({
      x: 60, z: 5620, alt: 282, heading: 0.16, pitch: 0.02, roll: 0.30,
      speed: 58, vspeed: 1.4, view: 'cockpit', ring: 6, ringsHit: 6,
      score: 2380, elapsed: 158, fuel: 64,
    }),
  },
  {
    name: '3-harbour-bank.png',
    // A steep bank over Lantern Cay: village lights, sailboats, buoy lane and
    // the next ring glowing ahead of the wingtip lanterns.
    state: () => pose({
      x: 430, z: 6480, alt: 296, heading: 0.52, pitch: -0.03, roll: 0.52,
      speed: 69, vspeed: -2.1, view: 'chase', ring: 7, ringsHit: 7,
      score: 3120, elapsed: 214, fuel: 55, combo: 5, bestCombo: 5,
      message: 'LANTERN CAY - CLEAN +200', messageT: 2.0,
    }),
  },
  {
    name: '4-final-approach.png',
    // Final approach to Aurora Field after the last ring: lit runway, edge
    // lanterns and approach bar straight ahead over the water.
    state: () => pose({
      x: -235, z: 11560, alt: 228, heading: 0.03, pitch: -0.055, roll: -0.10,
      speed: 44, vspeed: -3.4, view: 'chase', ring: 12, ringsHit: 12,
      score: 5240, elapsed: 342, fuel: 38, throttle: 0.42, combo: 0,
      message: 'ALL MAIL DELIVERED - LAND AT AURORA FIELD', messageT: 3.2,
    }),
  },
];
