// audio.js — every sound is synthesised with WebAudio: the engine's growl,
// the wind, the ring chime, the touchdown thud and the homecoming jingle.
// No audio files, nothing to load, all original.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: a sawtooth through a low-pass, pitch follows the tachometer.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 42;
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 21;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();

    // Wind: looped noise through a band-pass, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = buffer;
    this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSrc.start();
    this.started = true;
  }

  update(rpm01, speed01) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const freq = 40 + rpm01 * 68;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(freq / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(240 + rpm01 * 700, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + rpm01 * 0.16, t, 0.1);
    this.windGain.gain.setTargetAtTime(speed01 * speed01 * 0.22, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(500 + speed01 * 900, t, 0.2);
  }

  blip(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!this.started) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  chime() { // a ring threaded clean
    this.blip(880, 0.16, 'sine', 0.22);
    this.blip(1318, 0.24, 'sine', 0.18, 0.07);
  }

  thud() { // rubber meets runway
    this.blip(68, 0.18, 'sine', 0.5);
    this.blip(49, 0.26, 'triangle', 0.4, 0.02);
  }

  scrape() { // a hard arrival
    this.blip(140, 0.3, 'sawtooth', 0.3);
    this.blip(90, 0.4, 'sawtooth', 0.28, 0.05);
  }

  jingle() { // home again
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.blip(n, 0.3, 'triangle', 0.2, i * 0.11));
  }

  stallWarn(on) {
    if (!this.started) return;
    if (on && !this.stallTimer) {
      this.stallTimer = setInterval(() => this.blip(1175, 0.07, 'square', 0.06), 240);
    } else if (!on && this.stallTimer) {
      clearInterval(this.stallTimer);
      this.stallTimer = null;
    }
  }
}
