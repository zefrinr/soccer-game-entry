// Pocket Cup Soccer — audio.js
// One job: every sound, synthesised with WebAudio, no audio files. The context is
// created lazily on the first user gesture (browsers block audio before that).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._cheerNodes = null;
  }

  /** Call from any user gesture; safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null; // audio unavailable: the game plays silent, never crashes
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  _tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol, filterFreq, when = 0, sweepTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.15, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  /** Short UI tick. */
  click() {
    this._tone(740, 0.07, 'square', 0.12);
  }

  /** Ball struck: a low thump, harder with power 0..1. */
  kick(power = 0.5) {
    this._tone(150 - power * 60, 0.12, 'sine', 0.35 + power * 0.35, 0, 55);
    this._noise(0.06, 0.12 + power * 0.15, 900);
  }

  /** Pass: a soft tap. */
  pass() {
    this._tone(320, 0.06, 'triangle', 0.16, 0, 210);
  }

  /** Ball off the woodwork. */
  post() {
    this._tone(1180, 0.16, 'square', 0.1, 0, 900);
    this._tone(1560, 0.1, 'square', 0.06, 0.02);
  }

  /** Referee's whistle: one blast, or three short blasts for full time. */
  whistle(blasts = 1) {
    for (let i = 0; i < blasts; i++) {
      this._tone(2350, 0.22, 'square', 0.14, i * 0.3);
      this._tone(2470, 0.22, 'square', 0.1, i * 0.3);
    }
  }

  /** Crowd roar that swells and fades over ~2.5 s. */
  cheer() {
    this._noise(2.6, 0.5, 700, 0, 1400);
    this._noise(2.2, 0.25, 1800, 0.1);
  }

  /** Disappointed murmur when the away side scores. */
  groan() {
    this._noise(1.4, 0.22, 420, 0, 260);
  }
}
