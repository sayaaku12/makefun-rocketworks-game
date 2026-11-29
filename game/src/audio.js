// Synthesised WebAudio sound: engine rumble, staging clunk, explosion,
// landing thud and UI blips. No audio files — everything is oscillators
// and filtered noise, created only after a user gesture.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.rumble = null;
    this.rumbleGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  // Looping engine rumble: two detuned saws through a low-pass + noise.
  setEngine(on, throttle) {
    if (!this.ctx || this.muted) { this.stopEngine(); return; }
    if (!on) { this.stopEngine(); return; }
    if (!this.rumble) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth'; osc1.frequency.value = 52;
      const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth'; osc2.frequency.value = 55.5;
      const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 320;
      this.rumbleGain = ctx.createGain(); this.rumbleGain.gain.value = 0;
      osc1.connect(filt); osc2.connect(filt); filt.connect(this.rumbleGain);
      this.rumbleGain.connect(this.master);
      osc1.start(); osc2.start();
      this.rumble = { osc1, osc2, filt };
    }
    const target = 0.10 + 0.16 * (throttle || 0.5);
    this.rumbleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.rumble.osc1.frequency.setTargetAtTime(48 + 40 * (throttle || 0.5), this.ctx.currentTime, 0.1);
  }

  stopEngine() {
    if (!this.rumble) return;
    try { this.rumble.osc1.stop(); this.rumble.osc2.stop(); } catch { /* already stopped */ }
    this.rumble = null;
    this.rumbleGain = null;
  }

  blip(freq, dur, vol) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq || 660;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (dur || 0.08));
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + (dur || 0.08));
  }

  clunk() { this.blip(140, 0.18, 0.3); this.blip(90, 0.22, 0.25); }

  explosion() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.7);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = 0.5;
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start();
    this.blip(60, 0.5, 0.35);
  }

  thud() { this.blip(75, 0.25, 0.3); }

  success() {
    if (!this.ctx || this.muted) return;
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.22, 0.2), i * 110);
    });
  }
}
