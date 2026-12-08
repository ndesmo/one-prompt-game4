// All sound is synthesised with WebAudio. Nothing here affects the simulation.
import { clamp } from './util.js';

export const CALL = [392.0, 587.33, 493.88, 659.25];     // the four notes sent
export const REPLY = [739.99, 880.0, 587.33, 783.99];    // the four nobody sent

export class Sound {
  constructor() { this.ctx = null; this.ok = false; this.loops = {}; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    // noise buffer
    const len = c.sampleRate * 3;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let s = 22222;
    for (let i = 0; i < len; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
    // reverb impulse
    const rl = c.sampleRate * 2.6;
    const ir = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const r = ir.getChannelData(ch); for (let i = 0; i < rl; i++) { s = (s * 1664525 + 1013904223) >>> 0; r[i] = (s / 2147483648 - 1) * Math.pow(1 - i / rl, 2.6); } }
    this.reverb = c.createConvolver(); this.reverb.buffer = ir;
    this.revGain = c.createGain(); this.revGain.gain.value = 0.5;
    this.reverb.connect(this.revGain); this.revGain.connect(this.master);
    this.ok = true;
    this._wind();
    this._makeLoops();
  }

  _noise(loop = true) { const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = loop; return n; }

  _wind() {
    const c = this.ctx;
    const mk = (f, q, g) => {
      const n = this._noise(); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gn = c.createGain(); gn.gain.value = g;
      n.connect(bp); bp.connect(gn); gn.connect(this.master); n.start(0, Math.random() * 2);
      const lfo = c.createOscillator(); lfo.frequency.value = 0.05 + f / 20000; const lg = c.createGain(); lg.gain.value = f * 0.35;
      lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
      const l2 = c.createOscillator(); l2.frequency.value = 0.083; const l2g = c.createGain(); l2g.gain.value = g * 0.5;
      l2.connect(l2g); l2g.connect(gn.gain); l2.start();
      return gn;
    };
    this.windLo = mk(260, 0.6, 0.05);
    this.windHi = mk(900, 1.2, 0.016);
  }

  _makeLoops() {
    const c = this.ctx;
    // generator: two detuned saws through a lowpass, plus rattle
    const gG = c.createGain(); gG.gain.value = 0; gG.connect(this.master);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(gG);
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 47;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 23.5;
    const og = c.createGain(); og.gain.value = 0.5; o1.connect(og); o2.connect(og); og.connect(lp);
    const trem = c.createOscillator(); trem.frequency.value = 11.7; const tg = c.createGain(); tg.gain.value = 0.18; trem.connect(tg); tg.connect(og.gain);
    const rn = this._noise(); const rbp = c.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 1400; rbp.Q.value = 0.8;
    const rg = c.createGain(); rg.gain.value = 0.05; rn.connect(rbp); rbp.connect(rg); rg.connect(gG);
    o1.start(); o2.start(); trem.start(); rn.start();
    this.loops.gen = { gain: gG, o1, o2, lp };
    // dish drive motors
    const mG = c.createGain(); mG.gain.value = 0; mG.connect(this.master); mG.connect(this.reverb);
    const mlp = c.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 700; mlp.connect(mG);
    const m1 = c.createOscillator(); m1.type = 'sawtooth'; m1.frequency.value = 98;
    const m2 = c.createOscillator(); m2.type = 'sawtooth'; m2.frequency.value = 147.6;
    const m3 = c.createOscillator(); m3.type = 'triangle'; m3.frequency.value = 392;
    const mg = c.createGain(); mg.gain.value = 0.22; m1.connect(mg); m2.connect(mg); const m3g = c.createGain(); m3g.gain.value = 0.05; m3.connect(m3g); m3g.connect(mlp); mg.connect(mlp);
    m1.start(); m2.start(); m3.start();
    this.loops.motor = { gain: mG, m1, m2, m3 };
    // receiver: static and the signal's carrier whine
    const sG = c.createGain(); sG.gain.value = 0; sG.connect(this.master);
    const sn = this._noise(); const sbp = c.createBiquadFilter(); sbp.type = 'bandpass'; sbp.frequency.value = 2400; sbp.Q.value = 0.4;
    const snG = c.createGain(); snG.gain.value = 0.12; sn.connect(sbp); sbp.connect(snG); snG.connect(sG); sn.start();
    const car = c.createOscillator(); car.type = 'sine'; car.frequency.value = 600; const carG = c.createGain(); carG.gain.value = 0;
    car.connect(carG); carG.connect(sG); car.start();
    this.loops.rx = { gain: sG, noise: snG, car, carG };
    // station hum when powered (lamps, racks)
    const hG = c.createGain(); hG.gain.value = 0; hG.connect(this.master);
    const h1 = c.createOscillator(); h1.type = 'triangle'; h1.frequency.value = 100; const h2 = c.createOscillator(); h2.type = 'sine'; h2.frequency.value = 200.4;
    const hg2 = c.createGain(); hg2.gain.value = 0.3; h1.connect(hG); h2.connect(hg2); hg2.connect(hG); h1.start(); h2.start();
    this.loops.hum = { gain: hG };
  }

  set(name, v, t = 0.15) { if (!this.ok) return; const l = this.loops[name]; if (l) l.gain.gain.setTargetAtTime(v, this.ctx.currentTime, t); }

  // Per-frame mix update from game state.
  update(m) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.set('gen', m.gen, 0.2);
    this.loops.gen.o1.frequency.setTargetAtTime(47 * m.genPitch, t, 0.1);
    this.loops.gen.o2.frequency.setTargetAtTime(23.5 * m.genPitch, t, 0.1);
    this.loops.gen.lp.frequency.setTargetAtTime(m.genInside ? 420 : 200, t, 0.3);
    this.set('motor', m.motor, 0.25);
    this.set('rx', m.rx, 0.2);
    this.loops.rx.noise.gain.setTargetAtTime(0.13 * (1 - m.sig * 0.8), t, 0.1);
    this.loops.rx.carG.gain.setTargetAtTime(0.09 * m.sig, t, 0.08);
    this.loops.rx.car.frequency.setTargetAtTime(600 + m.detune * 60, t, 0.05);
    this.set('hum', m.hum, 0.3);
    const w = m.indoors ? 0.35 : 1;
    this.windLo.gain.setTargetAtTime(0.05 * w, t, 0.4);
    this.windHi.gain.setTargetAtTime(0.016 * w, t, 0.4);
  }

  _burst({ f = 800, q = 1, type = 'bandpass', dur = 0.12, gain = 0.2, attack = 0.004, when = 0, rev = 0 }) {
    const c = this.ctx, t = c.currentTime + when;
    const n = this._noise(false); const bf = c.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(bf); bf.connect(g); g.connect(this.master);
    if (rev) { const rg = c.createGain(); rg.gain.value = rev; g.connect(rg); rg.connect(this.reverb); }
    n.start(t, Math.random() * 2, dur + 0.05);
  }

  _tone({ f = 440, type = 'sine', dur = 0.2, gain = 0.2, attack = 0.005, when = 0, rev = 0, slide = 0 }) {
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(this.master);
    if (rev) { const rg = c.createGain(); rg.gain.value = rev; g.connect(rg); rg.connect(this.reverb); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  step(surface, speed, rnd) {
    if (!this.ok) return;
    const v = clamp(speed / 3.1, 0.5, 1.6), r = rnd();
    if (surface === 'water') {
      this._burst({ f: 500 + r * 300, q: 0.7, type: 'lowpass', dur: 0.26, gain: 0.16 * v, attack: 0.012 });
      this._burst({ f: 2600 + r * 1500, q: 1.2, dur: 0.16, gain: 0.05 * v, attack: 0.02, when: 0.03 });
      this._burst({ f: 1400 + r * 600, q: 3, dur: 0.1, gain: 0.03 * v, when: 0.12 + r * 0.05 });
    } else if (surface === 'salt') {
      this._burst({ f: 3200 + r * 1800, q: 1.4, dur: 0.07, gain: 0.09 * v });
      this._burst({ f: 1800 + r * 900, q: 2, dur: 0.05, gain: 0.06 * v, when: 0.035 });
      this._tone({ f: 70, dur: 0.08, gain: 0.05 * v });
    } else if (surface === 'wood') {
      this._tone({ f: 82 + r * 30, dur: 0.16, gain: 0.2 * v, slide: -30 });
      this._burst({ f: 500 + r * 200, q: 1, type: 'lowpass', dur: 0.07, gain: 0.1 * v });
      this._burst({ f: 2300, q: 4, dur: 0.03, gain: 0.02 * v, when: 0.01 });
    } else {
      this._tone({ f: 110 + r * 20, dur: 0.09, gain: 0.1 * v, slide: -40 });
      this._burst({ f: 900 + r * 300, q: 1, type: 'lowpass', dur: 0.06, gain: 0.07 * v });
    }
  }

  click() { if (!this.ok) return; this._burst({ f: 3200, q: 3, dur: 0.03, gain: 0.16 }); this._tone({ f: 190, dur: 0.05, gain: 0.1 }); }
  tick() { if (!this.ok) return; this._burst({ f: 4200, q: 6, dur: 0.018, gain: 0.07 }); }
  clunk() { if (!this.ok) return; this._tone({ f: 95, dur: 0.22, gain: 0.32, slide: -45, rev: 0.2 }); this._burst({ f: 1300, q: 1.5, dur: 0.07, gain: 0.16 }); this._burst({ f: 380, q: 1, type: 'lowpass', dur: 0.14, gain: 0.2 }); }
  paper() { if (!this.ok) return; this._burst({ f: 3800, q: 0.6, dur: 0.16, gain: 0.05, attack: 0.04 }); this._burst({ f: 5200, q: 0.8, dur: 0.1, gain: 0.03, when: 0.09, attack: 0.03 }); }
  beep(f = 880, dur = 0.09) { if (!this.ok) return; this._tone({ f, type: 'square', dur, gain: 0.05 }); }
  deny() { if (!this.ok) return; this._tone({ f: 160, type: 'square', dur: 0.28, gain: 0.07 }); }
  accept() { if (!this.ok) return; this._tone({ f: 660, type: 'square', dur: 0.1, gain: 0.05 }); this._tone({ f: 990, type: 'square', dur: 0.18, gain: 0.05, when: 0.11 }); }
  door() { if (!this.ok) return; this._burst({ f: 240, q: 1, type: 'lowpass', dur: 0.4, gain: 0.2, attack: 0.05 }); this._tone({ f: 320, type: 'sawtooth', dur: 0.5, gain: 0.012, slide: 180, attack: 0.1 }); this._tone({ f: 70, dur: 0.2, gain: 0.2, when: 0.42 }); }
  relayIn() { if (!this.ok) return; this._burst({ f: 2200, q: 2, dur: 0.05, gain: 0.14 }); this._tone({ f: 140, dur: 0.1, gain: 0.2, when: 0.05 }); this._burst({ f: 3000, q: 4, dur: 0.03, gain: 0.12, when: 0.16 }); }
  crank(dur, catches) {
    if (!this.ok) return;
    const n = Math.floor(dur / 0.13);
    for (let i = 0; i < n; i++) {
      this._tone({ f: 58 + (i % 2) * 9, type: 'sawtooth', dur: 0.12, gain: 0.16, when: i * 0.13 });
      this._burst({ f: 700, q: 1, type: 'lowpass', dur: 0.09, gain: 0.1, when: i * 0.13 });
    }
    if (!catches) { this._burst({ f: 300, q: 1, type: 'lowpass', dur: 0.5, gain: 0.16, when: dur, attack: 0.02 }); this._tone({ f: 50, type: 'sawtooth', dur: 0.5, gain: 0.12, when: dur, slide: -25 }); }
  }
  lightsOn() { if (!this.ok) return; this._tone({ f: 55, dur: 0.6, gain: 0.3, rev: 0.4 }); this._burst({ f: 2400, q: 2, dur: 0.05, gain: 0.14 }); for (let i = 0; i < 5; i++) this._burst({ f: 3600, q: 5, dur: 0.03, gain: 0.07, when: 0.15 + i * 0.11 }); }
  lock() { if (!this.ok) return; for (let i = 0; i < 3; i++) this._tone({ f: [523, 659, 784][i], type: 'sine', dur: 0.5, gain: 0.07, when: i * 0.09, rev: 0.6 }); }

  note(f, when, dur, voice) {
    if (!this.ok) return;
    if (voice === 0) {
      // the call sign: plain keyed tone, as sent
      this._tone({ f, type: 'sine', dur, gain: 0.2, attack: 0.02, when, rev: 0.7 });
      this._tone({ f: f * 2, type: 'sine', dur: dur * 0.7, gain: 0.03, attack: 0.02, when, rev: 0.5 });
    } else {
      // the reply: the same pitch family, but wider, with a breath of something else in it
      this._tone({ f, type: 'triangle', dur: dur * 1.5, gain: 0.17, attack: 0.12, when, rev: 1.0 });
      this._tone({ f: f * 1.004, type: 'sine', dur: dur * 1.7, gain: 0.12, attack: 0.2, when, rev: 1.0 });
      this._tone({ f: f * 0.5, type: 'sine', dur: dur * 1.9, gain: 0.1, attack: 0.25, when, rev: 0.8 });
      this._tone({ f: f * 1.5, type: 'sine', dur: dur * 1.3, gain: 0.03, attack: 0.3, when, rev: 1.0 });
    }
  }
  pad(when, dur) {
    if (!this.ok) return;
    for (const f of [98, 146.83, 196, 293.66, 392, 493.88]) {
      const c = this.ctx, t = c.currentTime + when;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (f % 7) * 0.0004);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(this.master); g.connect(this.reverb); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  radio() { if (!this.ok) return; this._burst({ f: 1900, q: 0.8, dur: 0.5, gain: 0.1, attack: 0.01 }); this._burst({ f: 2600, q: 2, dur: 0.12, gain: 0.1, when: 0.5 }); }
}
