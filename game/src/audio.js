// Synthesised sound for Lantern Skies: a puttering radial engine, slipstream
// wind, lantern chimes for rings and a soft harbour bell at the finish.
// No audio files — everything is WebAudio oscillators and filtered noise,
// started on the first user gesture as browsers require.

export class MailAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    const ctx = new window.AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Wind: looping noise through a bandpass whose gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    this.wind = ctx.createBufferSource();
    this.wind.buffer = buffer;
    this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.wind.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  update(state) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const flying = state.phase === 'flying';
    const rpm = 46 + state.throttle * 88 + state.speed * 0.22;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + state.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + state.throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.11, state.speed * 0.0015) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(480 + state.speed * 9, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env).connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  event(name, combo = 0) {
    if (!this.ctx) return;
    if (name === 'ring') {
      // A lantern chime that climbs with the combo.
      const base = 659 * Math.pow(2, Math.min(combo, 8) / 12);
      this.tone(base, 0.5, 'sine', 0.18);
      this.tone(base * 1.5, 0.65, 'sine', 0.12, 0.07);
      this.tone(base * 2, 0.8, 'triangle', 0.08, 0.14);
    } else if (name === 'final') {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.14, i * 0.13));
    } else if (name === 'win') {
      [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 1.1, 'sine', 0.15, i * 0.16));
      this.tone(196, 1.8, 'sine', 0.12, 0.1); // harbour bell
    } else if (name === 'land') {
      this.tone(330, 0.5, 'triangle', 0.12);
      this.tone(440, 0.7, 'triangle', 0.1, 0.12);
    } else if (name === 'crash') {
      this.tone(140, 0.9, 'sawtooth', 0.2, 0, 42);
      this.tone(88, 1.2, 'square', 0.14, 0.05, 36);
    } else if (name === 'click') {
      this.tone(880, 0.12, 'triangle', 0.08);
    }
  }
}
