// Lantern Skies browser shell: Canvas2D adapter for the shared renderer,
// keyboard + mouse flight controls, and the fixed-step game loop.
// Open game/index.html in desktop Chrome — no network, no libraries.

import { createState, stepFlight } from './world.js';
import { drawFrame } from './render.js';
import { MailAudio } from './audio.js';
import { SHOTS } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const audio = new MailAudio();
let state = createState();
const keys = new Set();
let mouse = null; // {x, y} in -1..1 while the pointer steers
let last = performance.now();
let accumulator = 0;

// Screenshot mode (?shot=0..3) freezes a staged pose for play-testing tools.
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam !== null && SHOTS[Number(shotParam)]) {
  state = SHOTS[Number(shotParam)].state();
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

// The renderer's immediate-mode interface, adapted to Canvas2D. Colours arrive
// as [r, g, b] triples so the screenshot rasterizer can share the same code.
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const gfx = {
  rect(x, y, w, h, color, alpha = 1) {
    ctx.fillStyle = css(color, alpha);
    ctx.fillRect(x, y, w, h);
  },
  poly(points, color, alpha = 1) {
    if (points.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = css(color, alpha);
    ctx.fill();
  },
  line(x1, y1, x2, y2, width, color, alpha = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = Math.max(0.6, width);
    ctx.lineCap = 'round';
    ctx.strokeStyle = css(color, alpha);
    ctx.stroke();
  },
  circle(x, y, r, color, alpha = 1) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2);
    ctx.fillStyle = css(color, alpha);
    ctx.fill();
  },
  ellipse(x, y, rx, ry, color, alpha = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.4, rx), Math.max(0.4, ry), 0, 0, Math.PI * 2);
    ctx.fillStyle = css(color, alpha);
    ctx.fill();
  },
  ring(x, y, r, width, color, alpha = 1) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2);
    ctx.lineWidth = Math.max(0.6, width);
    ctx.strokeStyle = css(color, alpha);
    ctx.stroke();
  },
};

function startRun() {
  const view = state.view;
  const muted = state.muted;
  state = createState();
  state.view = view;
  state.muted = muted;
  state.phase = 'flying';
  state.message = 'SHIFT FOR THROTTLE - ROTATE AT 55 KT';
  state.messageT = 3.4;
  audio.ensure();
  audio.event('click');
  status.textContent = 'Lantern Skies: take off from Port Ember and thread the lantern rings.';
}

function readInput() {
  let pitch = 0, roll = 0, throttle = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) pitch -= 1; // push: nose down
  if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1; // pull: climb
  if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE')) throttle += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyQ')) throttle -= 1;
  if (mouse && pitch === 0 && roll === 0) {
    roll = Math.max(-1, Math.min(1, mouse.x * 1.5));
    pitch = Math.max(-1, Math.min(1, -mouse.y * 1.4));
  }
  return { pitch, roll, throttle, brake: keys.has('Space') };
}

window.addEventListener('keydown', (ev) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault();
  keys.add(ev.code);
  if (ev.repeat) return;
  audio.ensure();
  if (ev.code === 'Enter') {
    if (state.phase !== 'flying') startRun();
  } else if (ev.code === 'KeyR') {
    startRun();
  } else if (ev.code === 'KeyC') {
    state.view = state.view === 'chase' ? 'cockpit' : 'chase';
  } else if (ev.code === 'KeyP' || ev.code === 'Escape') {
    if (state.phase === 'flying') state.paused = !state.paused;
  } else if (ev.code === 'KeyM') {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  } else if (ev.code === 'KeyH') {
    state.help = !state.help;
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('blur', () => { keys.clear(); mouse = null; });

canvas.addEventListener('pointermove', (ev) => {
  mouse = {
    x: (ev.clientX / window.innerWidth) * 2 - 1,
    y: (ev.clientY / window.innerHeight) * 2 - 1,
  };
});
canvas.addEventListener('pointerdown', () => {
  audio.ensure();
  if (state.phase !== 'flying') startRun();
});
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  state.throttle = Math.max(0, Math.min(1, state.throttle - Math.sign(ev.deltaY) * 0.07));
}, { passive: false });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shotParam === null) {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      if (state.phase === 'title') state.t += step; // keep the dusk alive behind the title
      stepFlight(state, readInput(), step);
      accumulator -= step;
    }
    for (const event of state.events.splice(0)) {
      audio.event(event, state.combo);
      if (event === 'ring') status.textContent = state.message;
      if (event === 'win') status.textContent = `Mail delivered. Final score ${state.score}.`;
      if (event === 'crash') status.textContent = 'The mail run ended in a crash. Press R to fly again.';
    }
    audio.update(state);
  }
  drawFrame(gfx, state, canvas.width, canvas.height);
}
requestAnimationFrame(frame);
