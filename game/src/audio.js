// Procedural WebAudio: a puttering prop engine that follows RPM, wind
// that rises with airspeed, a stall warner, ring chimes and landing
// thuds. Everything is synthesised; no audio files. Starts on the first
// user gesture, as browsers require.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch from RPM.
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620;
    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator(); this.osc2.type = 'square';
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    this.osc1.connect(lp); this.osc2.connect(g2); g2.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.osc1.start(); this.osc2.start();
    // Prop chop: amplitude LFO at blade-pass rate, depth from RPM.
    this.chop = ctx.createOscillator(); this.chop.type = 'sine';
    this.chopGain = ctx.createGain(); this.chopGain.gain.value = 0;
    this.chop.connect(this.chopGain);
    this.chopGain.connect(this.engineGain.gain);
    this.chop.start();

    // Wind: filtered noise, gain from airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf; windSrc.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 480; bp.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    windSrc.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
    windSrc.start();

    // Stall warner: a soft reed tone gated in update().
    this.stallOsc = ctx.createOscillator(); this.stallOsc.type = 'triangle';
    this.stallOsc.frequency.value = 740;
    this.stallGain = ctx.createGain(); this.stallGain.gain.value = 0;
    this.stallOsc.connect(this.stallGain); this.stallGain.connect(this.master);
    this.stallOsc.start();
  }

  update(s, dt) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = s.rpm;
    const base = 42 + rpm * 96;
    this.osc1.frequency.setTargetAtTime(base, t, 0.05);
    this.osc2.frequency.setTargetAtTime(base * 1.5 + 2, t, 0.05);
    this.chop.frequency.setTargetAtTime(9 + rpm * 26, t, 0.05);
    const eng = rpm > 0.02 ? 0.05 + rpm * 0.13 : 0;
    this.engineGain.gain.setTargetAtTime(eng, t, 0.08);
    this.chopGain.gain.setTargetAtTime(eng * 0.55, t, 0.08);
    const wind = Math.min(0.16, Math.max(0, (s.speed - 18) / 260));
    this.windGain.gain.setTargetAtTime(s.onGround ? wind * 0.3 : wind, t, 0.15);
    const stall = s.stalled && !s.onGround ? 0.045 : 0;
    this.stallGain.gain.setTargetAtTime(stall, t, 0.04);
  }

  blip(freq, dur = 0.16, type = 'sine', gain = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  ring() { this.blip(880, 0.22); this.blip(1318, 0.3, 'sine', 0.10, 0.09); }
  gate() { this.blip(659, 0.2); this.blip(988, 0.28, 'sine', 0.10, 0.09); }
  pickup() { this.blip(523, 0.18); this.blip(784, 0.24, 'sine', 0.11, 0.11); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.34, 'triangle', 0.12, i * 0.13)); }

  thud(strength) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.07), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + 0.36);
  }
}
