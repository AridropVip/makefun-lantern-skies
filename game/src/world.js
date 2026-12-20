// Lantern Skies: The Dusk Mail Run - world model, flight physics and mission rules.
// A twin-float mail plane threads glowing lantern rings between dusk islands,
// then lands on the lit harbour runway before the fuel and the light run out.
// Everything here is deterministic: terrain, rings, weather and traffic come from
// fixed seeds, so the screenshot poses and the autopilot test replay exactly.

export const WORLD = {
  // The archipelago is a chain of islands running north (+z). The mail route
  // weaves east and west of the chain so the pilot must actually steer.
  islands: [
    { x: 0, z: 0, r: 620, h: 46, name: 'Port Ember' },
    { x: -900, z: 1500, r: 520, h: 88, name: 'Gull Rock' },
    { x: 950, z: 2900, r: 640, h: 120, name: 'Tern Island' },
    { x: -650, z: 4500, r: 560, h: 150, name: 'Sable Peak' },
    { x: 800, z: 6100, r: 700, h: 96, name: 'Lantern Cay' },
    { x: -1100, z: 7700, r: 600, h: 170, name: 'Widow Shoal' },
    { x: 500, z: 9300, r: 760, h: 130, name: 'Cinder Isle' },
    { x: -500, z: 11000, r: 680, h: 105, name: 'Moth Harbour' },
    { x: 0, z: 12800, r: 900, h: 60, name: 'Aurora Field' },
  ],
  // Runway on the last island, heading north, lit for the dusk arrival.
  runway: { x: 0, z: 12800, heading: 0, length: 900, width: 64, alt: 62 },
  // The home harbour strip you take off from.
  home: { x: 0, z: -420, heading: 0, length: 700, width: 56, alt: 48 },
};

// Twelve lantern rings: position, altitude, radius and the heading you should
// cross them on. Early rings are wide and low; later ones shrink and climb.
export const RINGS = [
  { x: 0, z: 700, alt: 150, r: 95, name: 'Harbour Gate' },
  { x: -620, z: 1700, alt: 210, r: 88, name: 'Gull Rock' },
  { x: 420, z: 2600, alt: 260, r: 84, name: 'Tern Approach' },
  { x: 980, z: 3500, alt: 300, r: 80, name: 'Tern Crown' },
  { x: -80, z: 4400, alt: 330, r: 78, name: 'Sable Shoulder' },
  { x: -760, z: 5300, alt: 290, r: 74, name: 'Sable Lee' },
  { x: 260, z: 6200, alt: 270, r: 72, name: 'Lantern Cay' },
  { x: 920, z: 7100, alt: 340, r: 70, name: 'Cay Lanterns' },
  { x: -240, z: 8000, alt: 390, r: 66, name: 'Widow Climb' },
  { x: -980, z: 8900, alt: 360, r: 64, name: 'Widow Gate' },
  { x: 180, z: 9900, alt: 310, r: 62, name: 'Cinder Drift' },
  { x: 0, z: 11300, alt: 240, r: 70, name: 'Aurora Final' },
];

// Deterministic value noise: a hashed lattice, smoothed. Same seed, same sea.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
export function noise2(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = smooth(gx - ix), fz = smooth(gz - iz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// Terrain height in metres. Sea level is 0; island cones rise with a noisy
// shoulder, flattened near the two airfields so the strips sit on level ground.
export function terrainHeight(x, z) {
  let h = -14 + noise2(x, z, 900) * 10; // seabed shelf
  for (const isle of WORLD.islands) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.hypot(dx, dz) / isle.r;
    if (d < 1.6) {
      const cone = Math.max(0, 1 - d * d);
      const ridge = 0.72 + noise2(x + isle.x, z - isle.z, 340) * 0.55;
      h = Math.max(h, cone * cone * isle.h * ridge + (d < 1 ? 6 : -4));
    }
  }
  // Flatten the airfields and their approach fans.
  for (const field of [WORLD.home, WORLD.runway]) {
    const dx = Math.abs(x - field.x), dz = z - field.z;
    const along = Math.abs(dz) / (field.length * 0.72);
    const across = dx / (field.width * 3.4);
    const t = Math.max(along, across);
    if (t < 1) {
      const k = smooth(Math.min(1, t));
      h = field.alt * (1 - k) + h * k;
    }
  }
  return h;
}

export function biomeAt(x, z, h) {
  if (h < 1.5) return 'sea';
  if (h < 7) return 'sand';
  if (h < 55) return 'grass';
  if (h < 105) return 'pine';
  if (h < 150) return 'rock';
  return 'snow';
}

// Fixed scenery: villages, pines, lighthouse, boats. Generated once from the
// seed so every frame (and every screenshot) shows the same harbour lights.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function buildScenery() {
  const rnd = seeded(20261220);
  const houses = [], trees = [], boats = [], buoys = [];
  for (const isle of WORLD.islands) {
    const village = 10 + Math.floor(rnd() * 14);
    for (let i = 0; i < village; i++) {
      const a = rnd() * Math.PI * 2, rr = isle.r * (0.42 + rnd() * 0.4);
      const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
      const h = terrainHeight(x, z);
      if (h > 4 && h < 70) houses.push({ x, z, h, s: 9 + rnd() * 10, tone: rnd() });
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2, rr = isle.r * Math.sqrt(rnd()) * 0.92;
      const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
      const h = terrainHeight(x, z);
      if (h > 8 && h < 130) trees.push({ x, z, h, s: 10 + rnd() * 16 });
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = (rnd() - 0.5) * 3600, z = rnd() * 13500 - 600;
    if (terrainHeight(x, z) < 0) boats.push({ x, z, heading: rnd() * Math.PI * 2, s: 16 + rnd() * 22, tone: rnd() });
  }
  // A lantern buoy lane marking the mail route over the water.
  for (let z = 200; z < 12400; z += 620) {
    buoys.push({ x: Math.sin(z * 0.00042) * 520 - 240, z });
    buoys.push({ x: Math.sin(z * 0.00042) * 520 + 240, z: z + 310 });
  }
  const clouds = [];
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 7000, z: rnd() * 15000 - 1200,
      alt: 520 + rnd() * 420, s: 260 + rnd() * 520, tone: rnd(),
    });
  }
  return {
    houses, trees, boats, buoys, clouds,
    lighthouse: { x: -1180, z: 2380, h: terrainHeight(-1180, 2380) },
  };
}
export const SCENERY = buildScenery();

// Wind: a steady dusk breeze from the west plus slow deterministic gusts that
// strengthen near the high islands, where the mail run gets interesting.
export function windAt(x, z, t) {
  const gust = Math.sin(t * 0.35 + z * 0.0006) * 2.4 + Math.sin(t * 0.9 + x * 0.001) * 1.1;
  return { x: 5.5 + gust, z: 1.6 + Math.cos(t * 0.22) * 1.2, gust };
}

export function createState() {
  return {
    phase: 'title', // title | flying | landed | crashed | finished
    t: 0,
    // Aircraft state: position (m), heading/pitch/roll (rad), speed (m/s).
    x: WORLD.home.x, z: WORLD.home.z - 240, alt: WORLD.home.alt + 3,
    heading: 0, pitch: 0, roll: 0, speed: 0, vspeed: 0,
    throttle: 0, fuel: 100, hull: 100,
    ring: 0, ringsHit: 0, score: 0, bestCombo: 0, combo: 0,
    message: '', messageT: 0, lastRingQuality: '',
    view: 'chase', // chase | cockpit
    paused: false, muted: false, help: false,
    landedGrade: '', elapsed: 0, shake: 0,
    events: [],
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// One physics step. input: {pitch, roll, throttle, brake} each -1..1 / 0..1.
// Returns nothing; pushes human-readable events onto state.events for audio/UI.
export function stepFlight(s, input, dt) {
  if (s.phase !== 'flying' || s.paused) return;
  s.t += dt;
  s.elapsed += dt;
  const wind = windAt(s.x, s.z, s.t);

  // Throttle spools slowly; the prop bites harder as speed builds.
  s.throttle = clamp(s.throttle + input.throttle * dt * 0.55, 0, 1);
  const targetSpeed = 16 + s.throttle * 62;
  s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 0.45);
  if (input.brake) s.speed = Math.max(0, s.speed - dt * 22);
  s.fuel = Math.max(0, s.fuel - dt * (0.07 + s.throttle * 0.27));
  if (s.fuel <= 0) s.throttle = Math.max(0, s.throttle - dt * 0.4);

  // Controls: roll banks into a turn, pitch trades speed for climb. Below
  // stall speed the nose drops on its own and the controls go mushy.
  const authority = clamp(s.speed / 34, 0.25, 1);
  const stalled = s.speed < 24 && s.alt > terrainHeight(s.x, s.z) + 12;
  s.roll += (input.roll * 0.95 * authority - s.roll) * Math.min(1, dt * 3.2);
  const pitchTarget = input.pitch * 0.42 * authority - (stalled ? 0.3 : 0);
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 2.6);
  s.heading += Math.sin(s.roll) * dt * 0.62 * authority;
  s.shake = stalled ? Math.min(1, s.shake + dt * 2) : Math.max(0, s.shake - dt * 2);

  // Energy: climbing bleeds speed, diving gains it.
  s.speed = clamp(s.speed - Math.sin(s.pitch) * dt * 17, 0, 96);
  const lift = clamp((s.speed - 20) / 26, 0, 1);
  s.vspeed = Math.sin(s.pitch) * s.speed * lift - (1 - lift) * 7.5;
  s.alt += s.vspeed * dt;
  s.x += (Math.sin(s.heading) * s.speed + wind.x * 0.35) * dt;
  s.z += (Math.cos(s.heading) * s.speed + wind.z * 0.35) * dt;

  // Ring capture: crossing the ring plane within its radius scores, graded by
  // how close to dead centre the mail plane threads it.
  const ring = RINGS[s.ring];
  if (ring) {
    const dz = s.z - ring.z;
    const prevDz = dz - Math.cos(s.heading) * s.speed * dt;
    if ((prevDz < 0 && dz >= 0) || Math.hypot(s.x - ring.x, s.z - ring.z) < 26) {
      const off = Math.hypot(s.x - ring.x, s.alt - ring.alt);
      if (off <= ring.r) {
        const quality = off < ring.r * 0.32 ? 'PERFECT' : off < ring.r * 0.65 ? 'CLEAN' : 'GRAZED';
        const points = quality === 'PERFECT' ? 300 : quality === 'CLEAN' ? 200 : 120;
        s.combo += 1;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        s.score += points + (s.combo - 1) * 25;
        s.ringsHit += 1;
        s.lastRingQuality = quality;
        s.message = `${ring.name} - ${quality} +${points}`;
        s.messageT = 2.6;
        s.events.push('ring');
        s.ring += 1;
        if (s.ring >= RINGS.length) {
          s.message = 'ALL MAIL DELIVERED - LAND AT AURORA FIELD';
          s.messageT = 4;
          s.events.push('final');
        }
      } else if (dz > 60 && prevDz <= 60 && s.z > ring.z) {
        // Flew past it wide: the ring stays lit, turn back for it.
        if (s.messageT <= 0) { s.message = `${ring.name} MISSED - TURN BACK`; s.messageT = 2.2; }
        s.combo = 0;
      }
    }
  }
  if (s.messageT > 0) s.messageT -= dt;

  // Ground contact: a gentle touchdown on a strip (or flat water, floats down)
  // ends the run; anything steep, fast or sideways is a crash.
  const ground = terrainHeight(s.x, s.z);
  if (s.alt <= ground + 3) {
    const onRunway = Math.abs(s.x - WORLD.runway.x) < WORLD.runway.width
      && Math.abs(s.z - WORLD.runway.z) < WORLD.runway.length / 2;
    const onHome = Math.abs(s.x - WORLD.home.x) < WORLD.home.width
      && Math.abs(s.z - WORLD.home.z) < WORLD.home.length / 2;
    const gentle = s.vspeed > -6.5 && Math.abs(s.roll) < 0.35 && s.speed < 58;
    s.alt = ground + 3;
    if ((onRunway || onHome || ground < 1.5) && gentle && s.elapsed > 4) {
      if (onRunway && s.ring >= RINGS.length) {
        s.phase = 'finished';
        const fuelBonus = Math.round(s.fuel * 4);
        const timeBonus = Math.max(0, Math.round(900 - s.elapsed * 1.6));
        s.score += fuelBonus + timeBonus;
        s.landedGrade = s.vspeed > -2.5 ? 'SILK LANDING' : s.vspeed > -4.5 ? 'FIRM LANDING' : 'HEAVY LANDING';
        s.events.push('win');
      } else if (onRunway || onHome) {
        s.phase = 'landed';
        s.landedGrade = onRunway ? 'LANDED EARLY - MAIL STILL ABOARD' : 'BACK AT PORT EMBER';
        s.events.push('land');
      } else {
        s.phase = 'landed';
        s.landedGrade = 'FLOATS DOWN ON THE HARBOUR';
        s.events.push('land');
      }
    } else if (s.elapsed > 2 || s.speed > 30) {
      s.phase = 'crashed';
      s.hull = 0;
      s.landedGrade = ground < 1.5 ? 'DITCHED TOO HARD' : 'STRUCK THE ISLAND';
      s.events.push('crash');
    } else {
      // Still rolling on the home strip at take-off.
      s.vspeed = Math.max(0, s.vspeed);
      if (s.speed > 30) s.alt = ground + 3 + (s.speed - 30) * 0.02;
    }
  }
  // Keep the mail plane inside the chart.
  s.x = clamp(s.x, -3400, 3400);
  s.z = clamp(s.z, -1600, 15200);
  s.alt = Math.min(s.alt, 1150);
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function compassPoint(deg) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
}
// Bearing and distance to the current objective, for the HUD arrow.
export function objective(s) {
  const ring = RINGS[s.ring];
  const target = ring
    ? { x: ring.x, z: ring.z, alt: ring.alt, label: ring.name.toUpperCase() }
    : { x: WORLD.runway.x, z: WORLD.runway.z - 200, alt: WORLD.runway.alt + 60, label: 'AURORA FIELD' };
  const dx = target.x - s.x, dz = target.z - s.z;
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - s.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { ...target, dist: Math.hypot(dx, dz), relBearing: rel, climb: target.alt - s.alt };
}
