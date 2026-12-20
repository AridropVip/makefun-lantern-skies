// Lantern Skies renderer: a hand-rolled perspective painter over a tiny
// immediate-mode interface (rect / poly / line / circle / ellipse / ring).
// The browser adapts it to Canvas2D; tools/make-shots.mjs adapts the very same
// code to a software rasterizer, so screenshots are real renders of the game.

import { RINGS, SCENERY, WORLD, biomeAt, compassPoint, headingDeg, noise2, objective, terrainHeight } from './world.js';
import { drawText, textWidth } from './font.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

const PAL = {
  ink: [16, 18, 38], cream: [255, 238, 205], gold: [255, 190, 84],
  amber: [255, 150, 60], teal: [72, 224, 200], coral: [255, 104, 92],
  skyTop: [24, 26, 72], skyMid: [92, 58, 122], skyLow: [232, 116, 86],
  horizon: [255, 178, 102], fog: [168, 104, 128],
  seaDeep: [26, 66, 104], seaLit: [58, 122, 158],
  sand: [226, 188, 128], grass: [74, 140, 84], pine: [38, 96, 70],
  rock: [118, 104, 112], snow: [240, 238, 248],
  panel: [22, 24, 44], brass: [198, 148, 78],
};

function makeCamera(s, W, H) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const rx = fz, rz = -fx;
  const chase = s.view !== 'cockpit';
  const back = chase ? 46 : -2;
  const up = chase ? 15 : 3.2;
  const cam = {
    x: s.x - fx * back, z: s.z - fz * back, alt: s.alt + up,
    fx, fz, rx, rz, focal: H * 1.28, W, H,
    horizon: H * 0.47 + s.pitch * H * 0.55,
    roll: s.roll * (chase ? 0.45 : 0.72),
    shake: s.shake || 0, t: s.t,
  };
  cam.project = (x, alt, z) => {
    const dx = x - cam.x, dz = z - cam.z;
    const cz = dx * fx + dz * fz;
    if (cz < 6) return null;
    const cx = dx * rx + dz * rz;
    let sx = W / 2 + (cx / cz) * cam.focal;
    let sy = cam.horizon - ((alt - cam.alt) / cz) * cam.focal;
    // Bank the whole world around the view centre.
    const ox = sx - W / 2, oy = sy - H / 2;
    const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
    sx = W / 2 + ox * cr - oy * sr;
    sy = H / 2 + ox * sr + oy * cr;
    if (cam.shake > 0) {
      sx += Math.sin(cam.t * 61) * cam.shake * 3;
      sy += Math.cos(cam.t * 53) * cam.shake * 2.4;
    }
    return { x: sx, y: sy, z: cz, scale: cam.focal / cz };
  };
  return cam;
}

function drawSky(g, s, cam) {
  const { W, H } = cam;
  const bands = 26;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const y = (cam.horizon + 30) * t - 30;
    const hgt = (cam.horizon + 30) / bands + 1;
    let c = t < 0.55 ? mix(PAL.skyTop, PAL.skyMid, t / 0.55) : mix(PAL.skyMid, PAL.skyLow, (t - 0.55) / 0.45);
    if (t > 0.88) c = mix(c, PAL.horizon, (t - 0.88) / 0.12);
    g.rect(0, y, W, hgt, c);
  }
  g.rect(0, cam.horizon, W, H - cam.horizon, PAL.seaDeep);
  // Stars fade in overhead; they slide with heading like a real sky.
  for (let i = 0; i < 130; i++) {
    const a = noise2(i * 17.3, 4.1, 1) * Math.PI * 2;
    let rel = a - s.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    const x = W / 2 + Math.tan(rel) * cam.focal;
    const y = noise2(i * 3.7, 9.2, 1) * cam.horizon * 0.62;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(s.t * 1.7 + i));
    g.rect(x, y, 2, 2, PAL.cream, tw * (1 - y / (cam.horizon + 1)) * 0.9);
  }
  // The setting sun, west-northwest, with a halo and a glitter path.
  const sunDir = Math.atan2(-0.82, 0.57);
  let rel = sunDir - s.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.3) {
    const x = W / 2 + Math.tan(rel) * cam.focal;
    const y = cam.horizon - H * 0.055;
    g.circle(x, y, H * 0.16, PAL.amber, 0.16);
    g.circle(x, y, H * 0.105, PAL.gold, 0.35);
    g.circle(x, y, H * 0.068, [255, 224, 160], 0.98);
    for (let i = 0; i < 26; i++) {
      const yy = cam.horizon + 8 + i * i * 0.55;
      if (yy > H) break;
      const wdt = 14 + i * 7 * (0.6 + noise2(i, 31, 1) * 0.8);
      g.rect(x - wdt / 2 + Math.sin(i * 7.3 + s.t * 0.8) * 9, yy, wdt, 2.4, PAL.gold, 0.30 - i * 0.009);
    }
  }
  // A thin crescent moon climbing in the east.
  const moonDir = Math.atan2(0.9, 0.44);
  rel = moonDir - s.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.3) {
    const x = W / 2 + Math.tan(rel) * cam.focal;
    const y = H * 0.13;
    g.circle(x, y, 17, [238, 240, 255], 0.95);
    g.circle(x + 8, y - 4, 15, PAL.skyTop, 0.92);
  }
  // Distant island silhouettes on the horizon.
  for (const isle of WORLD.islands) {
    const p = cam.project(isle.x, 0, isle.z);
    if (!p || p.z < 2600) continue;
    const w = isle.r * p.scale * 1.7;
    const hgt = isle.h * p.scale * 1.15;
    if (w < 8) continue;
    g.poly([[p.x - w, cam.horizon + 4], [p.x - w * 0.35, cam.horizon - hgt],
      [p.x + w * 0.1, cam.horizon - hgt * 0.72], [p.x + w * 0.55, cam.horizon - hgt * 0.9],
      [p.x + w, cam.horizon + 4]], mix(PAL.skyMid, PAL.ink, 0.35), 0.55);
  }
}

function terrainColor(biome, h, slope, dist, x, z, t) {
  let c;
  if (biome === 'sea') {
    const sparkle = noise2(x + t * 22, z, 300);
    c = mix(PAL.seaDeep, PAL.seaLit, clamp(sparkle * 1.15 - 0.12, 0, 1));
    if (sparkle > 0.86) c = mix(c, PAL.gold, 0.4);
  } else if (biome === 'sand') c = PAL.sand;
  else if (biome === 'grass') c = mix(PAL.grass, [128, 172, 86], noise2(x, z, 260));
  else if (biome === 'pine') c = mix(PAL.pine, PAL.grass, noise2(x, z, 300) * 0.6);
  else if (biome === 'rock') c = mix(PAL.rock, [84, 72, 92], noise2(x, z, 220));
  else c = PAL.snow;
  const shade = clamp(1 - slope * 0.012 + h * 0.0012, 0.62, 1.12);
  c = [c[0] * shade, c[1] * shade, c[2] * shade];
  const fogT = clamp((dist - 900) / 4600, 0, 0.78);
  return mix(c, PAL.fog, fogT);
}

function drawTerrain(g, s, cam) {
  const rows = [];
  let d = 55;
  while (d < 5600) { rows.push(d); d = d * 1.13 + 22; }
  const cols = 46;
  // Pre-project the lattice, then paint far rows first.
  const grid = rows.map((dist) => {
    const half = dist * 1.55 + 120;
    const row = [];
    for (let i = 0; i <= cols; i++) {
      const lat = -half + (2 * half * i) / cols;
      const x = cam.x + cam.fx * dist + cam.rx * lat;
      const z = cam.z + cam.fz * dist + cam.rz * lat;
      const h = Math.max(terrainHeight(x, z), 0);
      row.push({ x, z, h, p: cam.project(x, h, z), dist });
    }
    return row;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let i = 0; i < cols; i++) {
      const a = grid[r][i], b = grid[r][i + 1], c = grid[r + 1][i + 1], e = grid[r + 1][i];
      if (!a.p || !b.p || !c.p || !e.p) continue;
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
      const mh = (a.h + b.h + c.h + e.h) / 4;
      const rawH = terrainHeight(mx, mz);
      const slope = Math.abs(b.h - a.h) + Math.abs(e.h - a.h);
      const col = terrainColor(biomeAt(mx, mz, rawH), mh, slope, a.dist, mx, mz, s.t);
      g.poly([[a.p.x, a.p.y], [b.p.x, b.p.y], [c.p.x, c.p.y], [e.p.x, e.p.y]], col);
    }
  }
}

function drawStrip(g, s, cam, field, lit) {
  const fx = Math.sin(field.heading), fz = Math.cos(field.heading);
  const rx = fz, rz = -fx;
  const corner = (along, across) => cam.project(
    field.x + fx * along + rx * across, field.alt + 1.2, field.z + fz * along + rz * across);
  const L = field.length / 2, Wd = field.width / 2;
  const c1 = corner(-L, -Wd), c2 = corner(-L, Wd), c3 = corner(L, Wd), c4 = corner(L, -Wd);
  if (!c1 || !c2 || !c3 || !c4) return;
  g.poly([[c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y], [c4.x, c4.y]], [52, 54, 72]);
  const inner = [corner(-L, -Wd + 4), corner(-L, Wd - 4), corner(L, Wd - 4), corner(L, -Wd + 4)];
  if (inner.every(Boolean)) g.poly(inner.map((p) => [p.x, p.y]), [66, 68, 90]);
  // Threshold bars and centreline dashes.
  for (let i = -3; i <= 3; i++) {
    const a = corner(-L + 26, i * 7), b = corner(-L + 78, i * 7);
    if (a && b) g.line(a.x, a.y, b.x, b.y, Math.max(1.4, a.scale * 3.4), PAL.cream, 0.9);
  }
  for (let along = -L + 130; along < L - 60; along += 92) {
    const a = corner(along, 0), b = corner(along + 44, 0);
    if (a && b) g.line(a.x, a.y, b.x, b.y, Math.max(1.2, a.scale * 3), PAL.cream, 0.85);
  }
  // Edge lights: amber lanterns guiding the dusk arrival home.
  if (lit) {
    for (let along = -L; along <= L; along += 92) {
      for (const side of [-1, 1]) {
        const p = corner(along, side * (Wd + 7));
        if (!p) continue;
        const r = clamp(p.scale * 4.2, 1.3, 7);
        g.circle(p.x, p.y, r * 2.4, PAL.amber, 0.22);
        g.circle(p.x, p.y, r, PAL.gold, 0.98);
      }
    }
    // Approach light bar before the threshold.
    for (let i = -4; i <= 4; i++) {
      const p = corner(-L - 70, i * 13);
      if (p) g.circle(p.x, p.y, clamp(p.scale * 4, 1.2, 6), PAL.teal, 0.95);
    }
  }
}

function drawRing(g, s, cam, ring, index) {
  const done = index < s.ring;
  const next = index === s.ring;
  const centre = cam.project(ring.x, ring.alt, ring.z);
  if (!centre) return;
  const pulse = next ? 1 + Math.sin(s.t * 3.2) * 0.045 : 1;
  const r = ring.r * pulse;
  const pts = [];
  const segs = 40;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const p = cam.project(ring.x + Math.cos(a) * r, ring.alt + Math.sin(a) * r, ring.z);
    if (!p) return;
    pts.push(p);
  }
  const base = done ? [96, 210, 140] : next ? PAL.gold : PAL.teal;
  const alpha = done ? 0.34 : next ? 0.98 : 0.62;
  const width = clamp(centre.scale * (next ? 7 : 5), 1.6, 15);
  for (let i = 0; i < segs; i++) {
    g.line(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, width * 2.6, base, alpha * 0.20);
  }
  for (let i = 0; i < segs; i++) {
    g.line(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, width, base, alpha);
  }
  // Paper lanterns strung around the hoop, lit from inside.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + s.t * 0.12;
    const p = cam.project(ring.x + Math.cos(a) * r, ring.alt + Math.sin(a) * r, ring.z);
    if (!p) continue;
    const lr = clamp(p.scale * 8.5, 1.6, 13);
    g.circle(p.x, p.y, lr * 1.9, PAL.amber, alpha * 0.28);
    g.ellipse(p.x, p.y, lr, lr * 0.82, i % 2 ? [255, 214, 150] : [255, 166, 120], alpha);
    g.line(p.x - lr * 0.6, p.y, p.x + lr * 0.6, p.y, Math.max(1, lr * 0.18), PAL.coral, alpha * 0.8);
  }
  if (next) {
    // A soft light column so the next gate reads from far off.
    const foot = cam.project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
    if (foot) g.line(centre.x, centre.y, foot.x, foot.y, clamp(centre.scale * 9, 2, 16), PAL.gold, 0.13);
    const label = `${index + 1} ${ring.name.toUpperCase()}`;
    const size = clamp(centre.scale * 26, 1.7, 3.2);
    drawText(g, label, centre.x, centre.y - r * centre.scale - 30, size, PAL.cream, 'center', 0.96, true);
  }
}

function drawScenery(g, s, cam) {
  const items = [];
  const push = (x, z, kind, obj) => {
    const dx = x - cam.x, dz = z - cam.z;
    const cz = dx * cam.fx + dz * cam.fz;
    if (cz > 30 && cz < 5200) items.push({ cz, kind, obj });
  };
  for (const h of SCENERY.houses) push(h.x, h.z, 'house', h);
  for (const t of SCENERY.trees) push(t.x, t.z, 'tree', t);
  for (const b of SCENERY.boats) push(b.x, b.z, 'boat', b);
  for (const b of SCENERY.buoys) push(b.x, b.z, 'buoy', b);
  items.sort((a, b) => b.cz - a.cz);
  for (const { kind, obj } of items) {
    if (kind === 'tree') {
      const base = cam.project(obj.x, obj.h, obj.z);
      const top = cam.project(obj.x, obj.h + obj.s, obj.z);
      if (!base || !top) continue;
      const w = clamp(base.scale * obj.s * 0.42, 0.8, 26);
      g.poly([[base.x - w, base.y], [top.x, top.y], [base.x + w, base.y]], mix(PAL.pine, PAL.ink, 0.25), 0.96);
      g.poly([[base.x - w * 0.62, base.y - (base.y - top.y) * 0.42], [top.x, top.y - 2],
        [base.x + w * 0.62, base.y - (base.y - top.y) * 0.42]], PAL.pine, 0.96);
    } else if (kind === 'house') {
      const base = cam.project(obj.x, obj.h, obj.z);
      if (!base) continue;
      const w = clamp(base.scale * obj.s, 1.4, 42);
      const hgt = w * 0.72;
      const wall = mix([238, 222, 196], [196, 140, 110], obj.tone);
      g.rect(base.x - w / 2, base.y - hgt, w, hgt, wall, 0.98);
      g.poly([[base.x - w * 0.62, base.y - hgt], [base.x, base.y - hgt * 1.55], [base.x + w * 0.62, base.y - hgt]],
        mix([150, 62, 58], [96, 48, 70], obj.tone), 0.98);
      if (w > 7) {
        g.rect(base.x - w * 0.3, base.y - hgt * 0.68, w * 0.18, hgt * 0.3, PAL.gold, 0.95);
        g.rect(base.x + w * 0.12, base.y - hgt * 0.68, w * 0.18, hgt * 0.3, [255, 214, 140], 0.95);
      }
    } else if (kind === 'boat') {
      const bob = Math.sin(s.t * 0.9 + obj.x * 0.01) * 1.4;
      const base = cam.project(obj.x, bob, obj.z);
      if (!base) continue;
      const w = clamp(base.scale * obj.s, 1.6, 64);
      g.poly([[base.x - w, base.y], [base.x + w, base.y], [base.x + w * 0.66, base.y + w * 0.2],
        [base.x - w * 0.66, base.y + w * 0.2]], mix([120, 70, 60], [60, 80, 110], obj.tone), 0.98);
      g.line(base.x, base.y, base.x, base.y - w * 1.15, Math.max(1, w * 0.05), PAL.cream, 0.9);
      g.poly([[base.x, base.y - w * 1.12], [base.x, base.y - w * 0.1], [base.x + w * 0.72, base.y - w * 0.1]],
        [246, 238, 220], 0.92);
      g.circle(base.x, base.y - w * 1.18, clamp(w * 0.09, 1, 4), PAL.gold, 0.95);
    } else if (kind === 'buoy') {
      const p = cam.project(obj.x, 2 + Math.sin(s.t * 1.3 + obj.z * 0.01) * 1.2, obj.z);
      if (!p) continue;
      const r = clamp(p.scale * 5, 1.1, 8);
      g.circle(p.x, p.y, r * 2.6, PAL.amber, 0.20);
      g.circle(p.x, p.y, r, [255, 196, 110], 0.98);
      g.rect(p.x - r * 1.6, p.y + r * 1.7, r * 3.2, 1.6, PAL.gold, 0.4);
    }
  }
  // Lighthouse on Tern Island's west point, beam sweeping the dusk.
  const lh = SCENERY.lighthouse;
  const base = cam.project(lh.x, lh.h, lh.z);
  const top = cam.project(lh.x, lh.h + 92, lh.z);
  if (base && top) {
    const w = clamp(base.scale * 17, 2, 34);
    for (let i = 0; i < 5; i++) {
      const y0 = lerp(base.y, top.y, i / 5), y1 = lerp(base.y, top.y, (i + 1) / 5);
      const w0 = w * (1 - i * 0.09);
      g.poly([[base.x - w0, y0], [base.x + w0, y0], [base.x + w0 * 0.91, y1], [base.x - w0 * 0.91, y1]],
        i % 2 ? PAL.coral : PAL.cream, 0.98);
    }
    g.rect(top.x - w * 0.62, top.y - w * 0.5, w * 1.24, w * 0.52, PAL.ink, 0.98);
    g.circle(top.x, top.y - w * 0.24, clamp(w * 0.34, 1.6, 9), [255, 232, 170], 1);
    const sweep = Math.sin(s.t * 0.45) * 0.9;
    const beamLen = cam.W * 0.34;
    g.poly([[top.x, top.y - w * 0.24],
      [top.x + Math.cos(sweep) * beamLen, top.y - w * 0.24 + Math.sin(sweep) * beamLen * 0.32 - 16],
      [top.x + Math.cos(sweep) * beamLen, top.y - w * 0.24 + Math.sin(sweep) * beamLen * 0.32 + 16]],
      [255, 232, 170], 0.13);
  }
  // Clouds: flat-bottomed dusk puffs drifting over the route.
  const clouds = SCENERY.clouds
    .map((c) => ({ c, p: cam.project(c.x + Math.sin(s.t * 0.02 + c.z) * 40, c.alt, c.z) }))
    .filter((e) => e.p && e.p.z > 240)
    .sort((a, b) => b.p.z - a.p.z);
  for (const { c, p } of clouds) {
    const w = clamp(p.scale * c.s, 8, 300);
    const hgt = w * 0.20;
    const body = mix([252, 196, 170], [150, 116, 168], c.tone);
    g.ellipse(p.x, p.y, w * 0.5, hgt, body, 0.40);
    g.ellipse(p.x - w * 0.26, p.y + hgt * 0.3, w * 0.3, hgt * 0.72, body, 0.36);
    g.ellipse(p.x + w * 0.27, p.y + hgt * 0.26, w * 0.32, hgt * 0.78, mix(body, PAL.cream, 0.25), 0.38);
    g.ellipse(p.x, p.y + hgt * 0.62, w * 0.46, hgt * 0.42, mix(body, PAL.skyMid, 0.4), 0.42);
  }
  // A skein of evening birds crossing ahead, wings beating.
  for (let i = 0; i < 7; i++) {
    const bx = s.x + Math.sin(s.heading) * 620 + Math.cos(s.heading) * (i - 3) * 46 + Math.sin(s.t * 0.4 + i) * 22;
    const bz = s.z + Math.cos(s.heading) * 620 - Math.sin(s.heading) * (i - 3) * 46;
    const p = cam.project(bx, s.alt + 66 + Math.abs(i - 3) * 9, bz);
    if (!p) continue;
    const flap = Math.sin(s.t * 7 + i * 1.3) * 6;
    const w = clamp(p.scale * 15, 3, 20);
    g.line(p.x - w, p.y + flap, p.x, p.y, 2.2, PAL.ink, 0.85);
    g.line(p.x, p.y, p.x + w, p.y + flap, 2.2, PAL.ink, 0.85);
  }
}

function drawPlane(g, s, cam) {
  const { W, H } = cam;
  const cx = W / 2 + Math.sin(s.t * 1.9) * 2;
  const cy = H * 0.615 - s.pitch * H * 0.16;
  const u = H / 480; // unit scale: the plane is drawn in a 480-tall frame
  const bank = s.roll * 0.85;
  const rot = (x, y) => {
    const dx = x * u, dy = y * u;
    return [cx + dx * Math.cos(bank) - dy * Math.sin(bank), cy + dx * Math.sin(bank) + dy * Math.cos(bank)];
  };
  const P = (pts, color, alpha = 1) => g.poly(pts.map(([x, y]) => rot(x, y)), color, alpha);
  const L = (x1, y1, x2, y2, w, color, alpha = 1) => {
    const a = rot(x1, y1), b = rot(x2, y2);
    g.line(a[0], a[1], b[0], b[1], w * u, color, alpha);
  };
  const E = (x, y, rx, ry, color, alpha = 1) => {
    const c = rot(x, y);
    g.ellipse(c[0], c[1], rx * u, ry * u, color, alpha);
  };
  const cream = [250, 232, 196], red = [196, 58, 52], darkRed = [140, 38, 44];
  const tealBody = [30, 110, 118], darkTeal = [20, 76, 88];
  // Soft shadow blob is skipped in the air; instead, prop wash streaks.
  for (let i = 0; i < 5; i++) {
    const yy = 26 + i * 13 + Math.sin(s.t * 9 + i * 2.1) * 3;
    L(-150 + i * 8, yy, -60, yy - 6, 2.4, PAL.cream, 0.16);
    L(150 - i * 8, yy, 60, yy - 6, 2.4, PAL.cream, 0.16);
  }
  // Twin floats with struts — she lands on harbour water or the strip alike.
  for (const side of [-1, 1]) {
    P([[side * 44, 62], [side * 118, 58], [side * 132, 68], [side * 118, 80], [side * 48, 82], [side * 36, 72]],
      side < 0 ? darkTeal : tealBody);
    P([[side * 44, 62], [side * 118, 58], [side * 126, 64], [side * 50, 70]], cream);
    L(side * 58, 60, side * 30, 18, 5, PAL.ink, 0.85);
    L(side * 104, 58, side * 34, 22, 5, PAL.ink, 0.85);
    L(side * 80, 60, side * 82, 6, 4, PAL.ink, 0.7);
  }
  // Main wing, slightly swept, with cream tips and mail-roundel stripes.
  P([[-196, -6], [-52, -26], [52, -26], [196, -6], [188, 8], [50, -8], [-50, -8], [-188, 8]], red);
  P([[-196, -6], [-150, -13], [-148, 3], [-188, 8]], cream);
  P([[196, -6], [150, -13], [148, 3], [188, 8]], cream);
  P([[-52, -26], [52, -26], [50, -8], [-50, -8]], darkRed);
  for (const side of [-1, 1]) {
    E(side * 118, -6, 17, 6.5, cream, 0.95);
    E(side * 118, -6, 10, 4, tealBody, 0.95);
    // Wingtip lanterns: port red, starboard green, both glowing.
    const c = rot(side * 198, 0);
    g.circle(c[0], c[1], 13 * u, side < 0 ? [255, 80, 80] : [90, 255, 160], 0.28);
    g.circle(c[0], c[1], 5 * u, side < 0 ? [255, 110, 100] : [140, 255, 190], 1);
  }
  // Tailplane and fin with the lantern emblem.
  P([[-78, 34], [-16, 26], [16, 26], [78, 34], [72, 44], [-72, 44]], red);
  P([[-7, 38], [-5, -2], [10, -14], [16, 38]], darkRed);
  E(4, 14, 6, 9, PAL.gold, 0.98);
  E(4, 14, 3, 5.4, [255, 226, 160], 0.98);
  // Fuselage from behind: tapered body, cream spine, mail sacks either side.
  P([[-34, 44], [-30, -6], [-16, -30], [16, -30], [30, -6], [34, 44], [16, 56], [-16, 56]], tealBody);
  P([[-16, -30], [16, -30], [22, 10], [10, 52], [-10, 52], [-22, 10]], mix(tealBody, cream, 0.22));
  for (const side of [-1, 1]) {
    E(side * 38, 30, 15, 19, [176, 132, 84]);
    E(side * 38, 24, 12, 12, [202, 158, 104]);
    L(side * 28, 18, side * 48, 40, 3.4, [120, 86, 52], 0.9);
    drawText(g, 'M', rot(side * 38, 24)[0], rot(side * 38, 24)[1] - 7 * u, 2.1 * u, [90, 58, 34], 'center', 0.95);
  }
  // Canopy glass with dusk reflections and the pilot's silhouette.
  E(0, -26, 21, 17, [38, 52, 92]);
  E(-6, -31, 11, 8, [150, 196, 232], 0.75);
  E(0, -22, 8.5, 9.5, [24, 22, 40], 0.95);
  E(0, -31, 8, 5, [232, 196, 160], 0.95); // leather helmet
  L(-8, -33, 8, -33, 3, [120, 84, 52]);
  // Engine cowling and the blurred propeller disc ahead of the nose.
  E(0, -44, 17, 12, darkRed);
  const prop = rot(0, -52);
  g.ellipse(prop[0], prop[1], 66 * u, 15 * u, PAL.cream, 0.20);
  g.ellipse(prop[0], prop[1], 58 * u, 11 * u, PAL.ink, 0.16);
  const bladeA = s.t * 42;
  L(Math.cos(bladeA) * 60, -52 + Math.sin(bladeA) * 13, -Math.cos(bladeA) * 60, -52 - Math.sin(bladeA) * 13, 5, [40, 34, 44], 0.75);
  E(0, -52, 7, 6, PAL.brass);
  // Exhaust puffs curling back in the slipstream.
  for (let i = 0; i < 4; i++) {
    const k = ((s.t * 1.6 + i * 0.25) % 1);
    E(24 + k * 26, -34 + k * 58, 4 + k * 9, 3 + k * 6, PAL.cream, 0.20 * (1 - k));
  }
  // Belly lantern swinging under the fuselage.
  const swing = Math.sin(s.t * 2.3) * 7 - s.roll * 22;
  L(0, 52, swing, 72, 2.6, PAL.ink, 0.8);
  const lamp = rot(swing, 80);
  g.circle(lamp[0], lamp[1], 17 * u, PAL.amber, 0.30);
  E(swing, 80, 8, 10, [255, 206, 130]);
  L(swing - 8, 80, swing + 8, 80, 2.4, PAL.coral, 0.9);
}

function gauge(g, x, y, r, label, value01, text, needleColor = PAL.gold) {
  g.circle(x, y, r + 4, PAL.brass, 0.95);
  g.circle(x, y, r, [18, 20, 38], 0.98);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.74 : r * 0.84;
    g.line(x + Math.cos(a) * inner, y + Math.sin(a) * inner,
      x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94, i % 5 === 0 ? 2.6 : 1.4, PAL.cream, 0.9);
  }
  const a = Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5;
  g.line(x, y, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, 3.4, needleColor, 1);
  g.circle(x, y, 4.4, PAL.brass, 1);
  drawText(g, label, x, y + r * 0.42, Math.max(1.5, r / 21), PAL.cream, 'center', 0.92);
  drawText(g, text, x, y - r * 0.66, Math.max(1.7, r / 17), [255, 226, 170], 'center', 0.98);
}

function drawCockpit(g, s, cam) {
  const { W, H } = cam;
  const u = H / 480;
  // Windshield pillars and top coaming.
  g.poly([[0, 0], [W * 0.105, 0], [W * 0.255, H * 0.66], [0, H]], [26, 24, 44], 0.96);
  g.poly([[W, 0], [W * 0.895, 0], [W * 0.745, H * 0.66], [W, H]], [26, 24, 44], 0.96);
  g.poly([[0, 0], [W, 0], [W, H * 0.055], [W * 0.72, H * 0.10], [W * 0.28, H * 0.10], [0, H * 0.055]], [26, 24, 44], 0.96);
  g.line(W * 0.105, 0, W * 0.255, H * 0.66, 5 * u, PAL.brass, 0.8);
  g.line(W * 0.895, 0, W * 0.745, H * 0.66, 5 * u, PAL.brass, 0.8);
  // Instrument panel: a broad brass-rimmed board across the bottom.
  const panelY = H * 0.665;
  g.poly([[W * 0.06, H], [W * 0.13, panelY], [W * 0.87, panelY], [W * 0.94, H]], PAL.panel, 0.985);
  g.poly([[W * 0.13, panelY], [W * 0.87, panelY], [W * 0.885, panelY + 13 * u], [W * 0.115, panelY + 13 * u]], [38, 36, 62], 0.98);
  g.line(W * 0.13, panelY, W * 0.87, panelY, 3.4 * u, PAL.brass, 0.95);
  for (let i = 0; i < 22; i++) {
    const x = W * 0.15 + (W * 0.70 * i) / 21;
    g.circle(x, panelY + 7 * u, 2.1 * u, PAL.brass, 0.85);
  }
  const gy = panelY + H * 0.155;
  const gr = H * 0.105;
  const knots = Math.round(s.speed * 1.944);
  const feet = Math.round(s.alt * 3.281);
  gauge(g, W * 0.225, gy, gr, 'KNOTS', s.speed / 92, String(knots));
  // Artificial horizon in the centre.
  const hx = W * 0.375, hy = gy;
  g.circle(hx, hy, gr + 4, PAL.brass, 0.95);
  g.circle(hx, hy, gr, [70, 130, 190], 0.98);
  const horizonShift = s.pitch * gr * 1.5;
  const rollA = -s.roll;
  const dx = Math.cos(rollA), dy = Math.sin(rollA);
  const nx = -dy, ny = dx;
  const cxp = hx + nx * horizonShift, cyp = hy + ny * horizonShift;
  // Ground half of the ball, clipped to the dial by sampling its rim arc.
  const groundPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI; // lower semicircle in dial-local axes
    const lx = Math.cos(a) * gr, ly = Math.sin(a) * gr + horizonShift;
    if (ly > gr) continue;
    groundPts.push([hx + dx * lx + nx * Math.min(ly, gr), hy + dy * lx + ny * Math.min(ly, gr)]);
  }
  if (groundPts.length > 2) g.poly(groundPts, [122, 88, 62], 0.98);
  g.ring(hx, hy, gr, 3, PAL.brass, 0.95);
  g.line(cxp - dx * gr * 0.92, cyp - dy * gr * 0.92, cxp + dx * gr * 0.92, cyp + dy * gr * 0.92, 2.6, PAL.cream, 0.95);
  g.line(hx - gr * 0.55, hy, hx - gr * 0.16, hy, 4, PAL.gold, 1);
  g.line(hx + gr * 0.16, hy, hx + gr * 0.55, hy, 4, PAL.gold, 1);
  g.circle(hx, hy, 4, PAL.gold, 1);
  drawText(g, 'HORIZON', hx, hy + gr * 0.52, Math.max(1.5, gr / 21), PAL.cream, 'center', 0.92);
  gauge(g, W * 0.525, gy, gr, 'ALT FT', (feet % 10000) / 10000, String(feet));
  gauge(g, W * 0.665, gy, gr * 0.88, 'CLIMB', clamp(0.5 + s.vspeed / 36, 0, 1),
    `${s.vspeed >= 0 ? '+' : ''}${Math.round(s.vspeed * 197)}`);
  gauge(g, W * 0.785, gy, gr * 0.88, 'FUEL', s.fuel / 100, `${Math.round(s.fuel)}%`,
    s.fuel < 22 ? PAL.coral : PAL.gold);
  // Compass card above the panel centre.
  const deg = headingDeg(s);
  g.rect(W / 2 - 118 * u, panelY - 34 * u, 236 * u, 30 * u, [16, 18, 38], 0.88);
  g.line(W / 2 - 118 * u, panelY - 34 * u, W / 2 + 118 * u, panelY - 34 * u, 2, PAL.brass, 0.9);
  for (let d = -75; d <= 75; d += 15) {
    const shown = ((Math.floor(deg / 15) * 15 + d) % 360 + 360) % 360;
    let diff = shown - deg;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (Math.abs(diff) > 62) continue;
    const x = W / 2 + diff * 1.75 * u;
    if (shown % 30 !== 0) { g.line(x, panelY - 12 * u, x, panelY - 6 * u, 1.6, PAL.cream, 0.7); continue; }
    const label = shown % 90 === 0 ? compassPoint(shown) : String(shown / 10).padStart(2, '0');
    drawText(g, label, x, panelY - 27 * u, 2 * u, shown % 90 === 0 ? PAL.gold : PAL.cream, 'center', 0.95);
  }
  g.poly([[W / 2 - 6 * u, panelY - 36 * u], [W / 2 + 6 * u, panelY - 36 * u], [W / 2, panelY - 27 * u]], PAL.coral, 1);
  // Yoke, throttle quadrant and a swinging cabin lantern.
  const yokeX = W * 0.295, yokeY = H * 0.985;
  g.line(yokeX, H, yokeX - s.roll * 26 * u, yokeY - 34 * u, 9 * u, [52, 40, 34], 1);
  const ya = -s.roll * 0.8;
  g.line(yokeX - Math.cos(ya) * 62 * u, yokeY - 38 * u - Math.sin(ya) * 62 * u,
    yokeX + Math.cos(ya) * 62 * u, yokeY - 38 * u + Math.sin(ya) * 62 * u, 10 * u, [74, 52, 40], 1);
  g.circle(yokeX, yokeY - 38 * u, 11 * u, PAL.brass, 1);
  const tx = W * 0.60;
  g.rect(tx, H * 0.885, 74 * u, 12 * u, [38, 36, 62], 1);
  g.line(tx + 8 * u, H * 0.965, tx + (10 + s.throttle * 54) * u, H * 0.905, 6 * u, PAL.ink, 1);
  g.circle(tx + (10 + s.throttle * 54) * u, H * 0.905, 9 * u, PAL.coral, 1);
  drawText(g, 'THROTTLE', tx + 37 * u, H * 0.938, 1.7 * u, PAL.cream, 'center', 0.9);
  const swing = Math.sin(s.t * 2.1) * 12 * u - s.roll * 30 * u;
  g.line(W * 0.70, H * 0.09, W * 0.70 + swing, H * 0.20, 2.4, PAL.ink, 0.85);
  g.circle(W * 0.70 + swing, H * 0.225, 20 * u, PAL.amber, 0.30);
  g.ellipse(W * 0.70 + swing, H * 0.225, 11 * u, 14 * u, [255, 206, 130], 0.98);
  g.line(W * 0.70 + swing - 11 * u, H * 0.225, W * 0.70 + swing + 11 * u, H * 0.225, 2.6, PAL.coral, 0.9);
  // Gunsight-style objective marker floating on the glass.
  drawObjectiveMarker(g, s, cam);
}

function drawObjectiveMarker(g, s, cam) {
  const obj = objective(s);
  if (Math.abs(obj.relBearing) > 1.15) return;
  const x = cam.W / 2 + Math.tan(obj.relBearing) * cam.focal;
  const y = cam.horizon - clamp(obj.climb, -320, 320) * 0.34;
  const pulse = 1 + Math.sin(s.t * 4) * 0.12;
  g.ring(x, y, 17 * pulse, 3, PAL.gold, 0.95);
  g.ring(x, y, 9 * pulse, 2, PAL.cream, 0.9);
  g.circle(x, y, 2.6, PAL.gold, 1);
}

function panel(g, x, y, w, h, alpha = 0.78) {
  g.rect(x, y, w, h, [14, 16, 36], alpha);
  g.line(x, y, x + w, y, 2, PAL.brass, 0.75);
  g.line(x, y + h, x + w, y + h, 1.4, PAL.brass, 0.45);
}

function drawMinimap(g, s, W, H) {
  const mw = 92, mh = Math.min(238, H * 0.52);
  const x = W - mw - 16, y = 64;
  panel(g, x, y, mw, mh, 0.72);
  drawText(g, 'MAIL ROUTE', x + mw / 2, y + 7, 1.65, PAL.gold, 'center', 0.95);
  const mapX = (wx) => x + mw / 2 + (wx / 3600) * mw;
  const mapY = (wz) => y + mh - 14 - ((wz + 900) / 14600) * (mh - 42);
  for (const isle of WORLD.islands) {
    g.ellipse(mapX(isle.x), mapY(isle.z), (isle.r / 3600) * mw, (isle.r / 14600) * (mh - 42),
      mix(PAL.grass, PAL.sand, 0.35), 0.85);
  }
  // Route line through the rings to Aurora Field.
  let prev = { x: WORLD.home.x, z: WORLD.home.z };
  for (const ring of RINGS) {
    g.line(mapX(prev.x), mapY(prev.z), mapX(ring.x), mapY(ring.z), 1.6, PAL.teal, 0.55);
    prev = ring;
  }
  g.line(mapX(prev.x), mapY(prev.z), mapX(WORLD.runway.x), mapY(WORLD.runway.z), 1.6, PAL.teal, 0.55);
  RINGS.forEach((ring, i) => {
    const done = i < s.ring, next = i === s.ring;
    g.circle(mapX(ring.x), mapY(ring.z), next ? 4.6 : 3, done ? [96, 210, 140] : next ? PAL.gold : PAL.teal, 0.98);
    if (next) g.ring(mapX(ring.x), mapY(ring.z), 7 + Math.sin(s.t * 4) * 1.6, 1.8, PAL.gold, 0.9);
  });
  g.rect(mapX(WORLD.runway.x) - 3, mapY(WORLD.runway.z) - 7, 6, 14, PAL.cream, 0.95);
  // The mail plane as a heading arrow.
  const px = mapX(s.x), py = mapY(s.z);
  const a = s.heading;
  g.poly([[px + Math.sin(a) * 8, py - Math.cos(a) * 8],
    [px + Math.sin(a + 2.5) * 6, py - Math.cos(a + 2.5) * 6],
    [px + Math.sin(a - 2.5) * 6, py - Math.cos(a - 2.5) * 6]], PAL.coral, 1);
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60), ss = Math.floor(sec % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}

function drawHud(g, s, cam) {
  const { W, H } = cam;
  const u = H / 480;
  const obj = objective(s);
  // Top-left: mission card.
  panel(g, 16, 14, 292 * u, 74 * u, 0.76);
  drawText(g, 'LANTERN SKIES', 30, 24 * u, 3.1 * u, PAL.cream, 'left', 1, true);
  drawText(g, 'THE DUSK MAIL RUN', 30, 47 * u, 2 * u, PAL.gold, 'left', 0.95);
  const mission = s.ring < RINGS.length
    ? `RING ${s.ring + 1}/${RINGS.length} ${obj.label}`
    : 'LAND AT AURORA FIELD';
  drawText(g, mission, 30, 66 * u, 1.9 * u, PAL.teal, 'left', 0.98);
  // Top-centre: objective arrow, distance and climb cue.
  panel(g, W / 2 - 150 * u, 14, 300 * u, 58 * u, 0.72);
  const ax = W / 2 - 104 * u, ay = 43 * u;
  const aa = obj.relBearing;
  g.poly([[ax + Math.sin(aa) * 17 * u, ay - Math.cos(aa) * 17 * u],
    [ax + Math.sin(aa + 2.55) * 12 * u, ay - Math.cos(aa + 2.55) * 12 * u],
    [ax + Math.sin(aa - 2.55) * 12 * u, ay - Math.cos(aa - 2.55) * 12 * u]], PAL.gold, 1);
  drawText(g, obj.label, W / 2 - 66 * u, 24 * u, 2.2 * u, PAL.cream, 'left', 1);
  const distTxt = obj.dist > 1000 ? `${(obj.dist / 1000).toFixed(1)} KM` : `${Math.round(obj.dist)} M`;
  const climbTxt = obj.climb > 18 ? `CLIMB ${Math.round(obj.climb)}M` : obj.climb < -18 ? `SINK ${Math.round(-obj.climb)}M` : 'LEVEL';
  drawText(g, `${distTxt}  ${climbTxt}`, W / 2 - 66 * u, 46 * u, 2 * u, PAL.teal, 'left', 0.98);
  // Top-right: score card (minimap sits below it).
  panel(g, W - 236 * u, 14, 220 * u, 42 * u, 0.76);
  drawText(g, `SCORE ${s.score}`, W - 222 * u, 23 * u, 2.5 * u, PAL.cream, 'left', 1);
  drawText(g, `${fmtTime(s.elapsed)}`, W - 30 * u, 23 * u, 2.5 * u, PAL.gold, 'right', 1);
  drawMinimap(g, s, W, H);
  // Bottom-left: airspeed + throttle. Bottom-right: altitude + heading.
  if (s.view !== 'cockpit') {
    panel(g, 16, H - 96 * u, 218 * u, 82 * u, 0.76);
    drawText(g, 'AIRSPEED', 30, H - 86 * u, 1.8 * u, PAL.teal, 'left', 0.95);
    drawText(g, `${Math.round(s.speed * 1.944)} KT`, 30, H - 66 * u, 3.6 * u, PAL.cream, 'left', 1, true);
    g.rect(30, H - 30 * u, 180 * u, 9 * u, [40, 42, 70], 0.95);
    g.rect(30, H - 30 * u, 180 * u * s.throttle, 9 * u, PAL.amber, 0.98);
    drawText(g, 'THR', 30, H - 19 * u, 1.6 * u, PAL.gold, 'left', 0.9);
    panel(g, W - 250 * u, H - 96 * u, 234 * u, 82 * u, 0.76);
    const deg = Math.round(headingDeg(s));
    drawText(g, 'ALTITUDE', W - 236 * u, H - 86 * u, 1.8 * u, PAL.teal, 'left', 0.95);
    drawText(g, `${Math.round(s.alt * 3.281)} FT`, W - 236 * u, H - 66 * u, 3.6 * u, PAL.cream, 'left', 1, true);
    drawText(g, `HDG ${String(deg).padStart(3, '0')} ${compassPoint(deg)}  VS ${s.vspeed >= 0 ? '+' : ''}${Math.round(s.vspeed * 197)}`,
      W - 236 * u, H - 34 * u, 2 * u, PAL.gold, 'left', 0.98);
    // Fuel strip under the score card's minimap column.
    panel(g, 16, 100 * u, 150 * u, 40 * u, 0.7);
    drawText(g, `FUEL ${Math.round(s.fuel)}%`, 28, 108 * u, 1.9 * u, s.fuel < 22 ? PAL.coral : PAL.cream, 'left', 0.98);
    g.rect(28, 128 * u, 124 * u, 7 * u, [40, 42, 70], 0.95);
    g.rect(28, 128 * u, 124 * u * (s.fuel / 100), 7 * u, s.fuel < 22 ? PAL.coral : PAL.teal, 0.98);
  }
  // Centre message + combo.
  if (s.messageT > 0 && s.message) {
    const size = 3.4 * u;
    const w = textWidth(s.message, size) + 44 * u;
    panel(g, W / 2 - w / 2, H * 0.185, w, 44 * u, 0.8);
    drawText(g, s.message, W / 2, H * 0.185 + 11 * u, size, PAL.gold, 'center', 1, true);
  }
  if (s.combo >= 2) {
    drawText(g, `COMBO X${s.combo}`, W / 2, 84 * u, 2.4 * u, PAL.teal, 'center', 0.95, true);
  }
  if (s.speed < 24 && s.phase === 'flying' && s.alt > terrainHeight(s.x, s.z) + 14) {
    if (Math.sin(s.t * 7) > -0.2) {
      drawText(g, 'STALL - NOSE DOWN, ADD POWER', W / 2, H * 0.32, 2.8 * u, PAL.coral, 'center', 1, true);
    }
  }
  if (s.paused) {
    drawText(g, 'PAUSED', W / 2, H * 0.42, 5 * u, PAL.cream, 'center', 1, true);
  }
}

function drawTitle(g, s, cam) {
  const { W, H } = cam;
  const u = H / 480;
  const x = W * 0.055, y = H * 0.16, w = W * 0.44, h = H * 0.68;
  panel(g, x, y, w, h, 0.86);
  g.line(x, y, x + w, y, 4, PAL.gold, 0.95);
  drawText(g, 'LANTERN SKIES', x + 30 * u, y + 26 * u, 5.6 * u, PAL.cream, 'left', 1, true);
  drawText(g, 'THE DUSK MAIL RUN', x + 30 * u, y + 74 * u, 3 * u, PAL.gold, 'left', 1);
  const lines = [
    'THREAD 12 LANTERN RINGS OVER',
    'THE DUSK ARCHIPELAGO, THEN LAND',
    'ON THE LIT STRIP AT AURORA FIELD.',
    '',
    'W/S OR MOUSE   PITCH',
    'A/D OR ARROWS  BANK AND TURN',
    'SHIFT / CTRL   THROTTLE UP/DOWN',
    'SPACE          BRAKE',
    'C              COCKPIT / CHASE VIEW',
    'P PAUSE   M SOUND   H HELP   R RESTART',
    '',
    'CENTRE EACH RING FOR A PERFECT.',
    'MIND THE STALL, THE WIND AND FUEL.',
  ];
  lines.forEach((line, i) => {
    drawText(g, line, x + 30 * u, y + (118 + i * 24) * u, 2.15 * u,
      i < 3 ? PAL.teal : PAL.cream, 'left', 0.96);
  });
  if (Math.sin(s.t * 3.4) > -0.35) {
    drawText(g, 'PRESS ENTER OR CLICK TO FLY', x + 30 * u, y + h - 42 * u, 2.9 * u, PAL.gold, 'left', 1, true);
  }
}

function drawEnd(g, s, cam) {
  const { W, H } = cam;
  const u = H / 480;
  const w = 560 * u, h = 300 * u, x = W / 2 - w / 2, y = H * 0.20;
  panel(g, x, y, w, h, 0.88);
  const won = s.phase === 'finished';
  drawText(g, won ? 'MAIL DELIVERED' : s.phase === 'crashed' ? 'THE RUN ENDS' : 'TOUCHDOWN',
    W / 2, y + 30 * u, 5 * u, won ? PAL.gold : PAL.cream, 'center', 1, true);
  drawText(g, s.landedGrade || '', W / 2, y + 84 * u, 2.7 * u, PAL.teal, 'center', 1);
  const rows = [
    ['RINGS', `${s.ringsHit} / ${RINGS.length}`],
    ['BEST COMBO', `X${s.bestCombo}`],
    ['TIME', fmtTime(s.elapsed)],
    ['FUEL LEFT', `${Math.round(s.fuel)}%`],
    ['FINAL SCORE', `${s.score}`],
  ];
  rows.forEach(([k, v], i) => {
    drawText(g, k, x + 90 * u, y + (132 + i * 34) * u, 2.5 * u, PAL.cream, 'left', 0.95);
    drawText(g, v, x + w - 90 * u, y + (132 + i * 34) * u, 2.5 * u, PAL.gold, 'right', 1);
  });
  if (Math.sin(s.t * 3.4) > -0.35) {
    drawText(g, 'PRESS R OR ENTER TO FLY AGAIN', W / 2, y + h - 40 * u, 2.6 * u, PAL.cream, 'center', 1, true);
  }
}

function drawHelp(g, s, cam) {
  const { W, H } = cam;
  const u = H / 480;
  const w = 620 * u, h = 330 * u, x = W / 2 - w / 2, y = H * 0.16;
  panel(g, x, y, w, h, 0.92);
  drawText(g, 'HOW TO FLY THE MAIL RUN', W / 2, y + 24 * u, 3.4 * u, PAL.gold, 'center', 1, true);
  const lines = [
    'TAKE OFF FROM PORT EMBER: SHIFT FOR FULL',
    'THROTTLE, EASE BACK WITH S AT 55 KNOTS.',
    'FOLLOW THE GOLD ARROW AND THE MINIMAP.',
    'CROSS EACH LANTERN RING NEAR ITS CENTRE.',
    'BANK WITH A/D, PITCH WITH W/S OR THE MOUSE.',
    'SLOW FLIGHT STALLS: NOSE DOWN, ADD POWER.',
    'AFTER RING 12, LINE UP ON AURORA FIELD,',
    'SINK GENTLY, FLARE, AND ROLL TO A STOP.',
    'WATER LANDINGS ON THE FLOATS ALSO COUNT,',
    'BUT ONLY THE RUNWAY FINISHES THE RUN.',
  ];
  lines.forEach((line, i) => drawText(g, line, x + 44 * u, y + (78 + i * 25) * u, 2.2 * u, PAL.cream, 'left', 0.96));
  drawText(g, 'H TO CLOSE', W / 2, y + h - 36 * u, 2.4 * u, PAL.teal, 'center', 1);
}

export function drawFrame(g, s, W, H) {
  const cam = makeCamera(s, W, H);
  drawSky(g, s, cam);
  drawTerrain(g, s, cam);
  drawStrip(g, s, cam, WORLD.home, true);
  drawStrip(g, s, cam, WORLD.runway, true);
  drawScenery(g, s, cam);
  // Rings far to near so the next gate paints over the scenery behind it.
  const ringOrder = RINGS.map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.x, ring.z - cam.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of ringOrder) drawRing(g, s, cam, ring, i);
  if (s.view === 'cockpit') drawCockpit(g, s, cam);
  else drawPlane(g, s, cam);
  drawHud(g, s, cam);
  if (s.phase === 'title') drawTitle(g, s, cam);
  if (s.phase === 'finished' || s.phase === 'crashed' || s.phase === 'landed') drawEnd(g, s, cam);
  if (s.help) drawHelp(g, s, cam);
}
