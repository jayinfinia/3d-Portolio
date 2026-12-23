/**
 * SONORA-01 DSP core. Plain arithmetic with no browser APIs, so the same code runs in the
 * AudioWorklet, in the page (offline benchmark, plots) and in Node (tests).
 */
import type { Patch, ParamId, Step } from '../params.ts';
import { defaultPatch, clampParam } from '../params.ts';

export const MAX_VOICES = 12;
const TAU = Math.PI * 2;
const CTRL = 16; // samples between filter coefficient updates

/** 2-sample polynomial residual that removes most aliasing from a unit step. t is phase, dt is phase per sample. */
export function polyBlep(t: number, dt: number) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
/** The integral of polyBlep: smooths a corner (a jump in slope) instead of a jump in value. */
export function polyBlamp(t: number, dt: number) {
  if (t < dt) { t = t / dt - 1; return -(t * t * t) / 3; }
  if (t > 1 - dt) { t = (t - 1) / dt + 1; return (t * t * t) / 3; }
  return 0;
}
/** One oscillator sample in -1..1 at phase t in 0..1. */
export function oscSample(wave: number, t: number, dt: number) {
  switch (wave) {
    case 0: return Math.sin(TAU * t);
    case 1: { // triangle, starts at 0 going up
      let u = t + 0.25; if (u >= 1) u -= 1;
      let h = u + 0.5; if (h >= 1) h -= 1;
      const naive = u < 0.5 ? 4 * u - 1 : 3 - 4 * u;
      return naive + 4 * dt * (polyBlamp(u, dt) - polyBlamp(h, dt));
    }
    case 2: return 2 * t - 1 - polyBlep(t, dt);
    default: {
      let h = t + 0.5; if (h >= 1) h -= 1;
      return (t < 0.5 ? 1 : -1) + polyBlep(t, dt) - polyBlep(h, dt);
    }
  }
}

export const midiHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
export const resoToQ = (r: number) => 0.7 + 11 * r * r;

/** Trapezoidal state-variable low-pass (Simper form). Stays stable while cutoff moves. */
export class Svf {
  a1 = 0; a2 = 0; a3 = 0; s1 = 0; s2 = 0;
  set(g: number, q: number) {
    const k = 1 / q;
    this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
  }
  tick(x: number) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
    return v2;
  }
}

const enum_ = { IDLE: 0, ATTACK: 1, DECAY: 2, RELEASE: 3 } as const;

/** Exponential ADSR, the curve a capacitor charging through a resistor makes. */
export class Adsr {
  stage: number = enum_.IDLE; level = 0;
  private ka = 0; private kd = 0; private kr = 0; private sus = 0;
  set(a: number, d: number, s: number, r: number, sr: number) {
    // Attack aims at 1.3 and stops at 1; -ln(0.3/1.3) = 1.466 time constants.
    this.ka = 1 - Math.exp(-1.466 / (a * sr));
    // Decay and release settle to within 1% in the stated time (4.6 time constants).
    this.kd = 1 - Math.exp(-4.6 / (d * sr));
    this.kr = 1 - Math.exp(-4.6 / (r * sr));
    this.sus = s;
  }
  on() { this.stage = enum_.ATTACK; } // continues from the current level, so a retrigger cannot click
  off() { if (this.stage !== enum_.IDLE) this.stage = enum_.RELEASE; }
  tick() {
    switch (this.stage) {
      case enum_.ATTACK:
        this.level += this.ka * (1.3 - this.level);
        if (this.level >= 1) { this.level = 1; this.stage = enum_.DECAY; }
        break;
      case enum_.DECAY: this.level += this.kd * (this.sus - this.level); break;
      case enum_.RELEASE:
        this.level += this.kr * (0 - this.level);
        if (this.level < 1e-4) { this.level = 0; this.stage = enum_.IDLE; }
        break;
    }
    return this.level;
  }
}

class Voice {
  note = -1; held = false; age = 0; vel = 0; velNow = 0;
  p1 = 0; p2 = 0; env = new Adsr(); f1 = new Svf(); f2 = new Svf();
}

/** Eight-line feedback delay network reverb with a Hadamard mixing matrix. */
class Fdn {
  lines: Float32Array[]; pos = new Int32Array(8); lp = new Float32Array(8); gain = new Float32Array(8);
  private t = new Float32Array(8);
  outL = 0; outR = 0;
  constructor(sr: number, seconds = 2.6) {
    const base = [1327, 1559, 1801, 2039, 2297, 2539, 2801, 3061]; // mutually prime at 48 kHz
    this.lines = base.map((n, i) => {
      const len = Math.round(n * sr / 48000);
      this.gain[i] = Math.pow(10, -3 * len / (sr * seconds)); // -60 dB after `seconds`
      return new Float32Array(len);
    });
  }
  tick(inL: number, inR: number) {
    const t = this.t;
    for (let i = 0; i < 8; i++) {
      const v = this.lines[i][this.pos[i]];
      this.lp[i] += 0.55 * (v - this.lp[i]); // air absorption: highs die first
      t[i] = this.lp[i] * this.gain[i];
    }
    this.outL = (t[0] - t[2] + t[4] - t[6]) * 0.5; this.outR = (t[1] - t[3] + t[5] - t[7]) * 0.5;
    for (let s = 1; s < 8; s <<= 1)
      for (let i = 0; i < 8; i++) if (!(i & s)) { const a = t[i], b = t[i | s]; t[i] = a + b; t[i | s] = a - b; }
    for (let i = 0; i < 8; i++) {
      const L = this.lines[i];
      L[this.pos[i]] = t[i] * 0.35355339 + (i & 1 ? inR : inL) * 0.5 + 1e-18; // offset keeps denormals away
      if (++this.pos[i] >= L.length) this.pos[i] = 0;
    }
  }
}

/** Transparent below 0.7, then bends smoothly toward 1. Output can never exceed 1. */
export const softClip = (x: number) => {
  const a = Math.abs(x);
  return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3));
};

export class Synth {
  readonly sr: number;
  readonly voices: Voice[];
  p: Patch = defaultPatch();
  private s: Patch = defaultPatch(); // smoothed copy
  private kSmooth: number; private kTime: number; private kVel: number;
  private clock = 0; private lfo = 0; private ctrl = 0;
  private dL: Float32Array; private dR: Float32Array; private dPos = 0; private dLpL = 0; private dLpR = 0;
  private fdn: Fdn; private dcX = [0, 0]; private dcY = [0, 0];
  seq: Step[] = []; playing = false; stepIndex = -1; private stepLeft = 0; private gateLeft = 0; private seqNote = -1;
  peak = 0; stolen = 0;

  constructor(sampleRate: number, voiceCount = MAX_VOICES) {
    this.sr = sampleRate;
    this.voices = Array.from({ length: voiceCount }, () => new Voice());
    this.kSmooth = 1 - Math.exp(-CTRL / (0.012 * sampleRate));
    this.kTime = 1 - Math.exp(-CTRL / (0.12 * sampleRate));
    this.kVel = 1 - Math.exp(-1 / (0.003 * sampleRate));
    this.dL = new Float32Array(Math.ceil(sampleRate * 1.1)); this.dR = new Float32Array(this.dL.length);
    this.fdn = new Fdn(sampleRate);
    this.applyEnv();
  }
  setParam(id: ParamId, v: number) { this.p[id] = clampParam(id, v); this.applyEnv(); }
  setPatch(p: Partial<Patch>) { for (const k in p) this.p[k as ParamId] = clampParam(k as ParamId, p[k as ParamId]!); this.applyEnv(); }
  private applyEnv() { const { attack: a, decay: d, sustain: s, release: r } = this.p; for (const v of this.voices) v.env.set(a, d, s, r, this.sr); }

  /** Same note first, then a free voice, then the oldest released one, then the oldest held one. */
  noteOn(note: number, vel = 0.8) {
    let v = this.voices.find(x => x.note === note && x.env.stage !== enum_.IDLE);
    if (!v) v = this.voices.find(x => x.env.stage === enum_.IDLE);
    if (!v) {
      const old = (l: Voice[]) => l.reduce<Voice | undefined>((b, x) => (!b || x.age < b.age ? x : b), undefined);
      v = old(this.voices.filter(x => !x.held)) ?? old(this.voices)!;
      this.stolen++;
    }
    if (v.env.stage === enum_.IDLE) { v.p1 = 0; v.p2 = 0.25; v.f1.s1 = v.f1.s2 = v.f2.s1 = v.f2.s2 = 0; v.velNow = vel; }
    v.note = note; v.held = true; v.vel = vel; v.age = ++this.clock; v.env.on();
  }
  noteOff(note: number) { for (const v of this.voices) if (v.note === note && v.held) { v.held = false; v.env.off(); } }
  allOff() { for (const v of this.voices) { v.held = false; v.env.off(); } this.seqNote = -1; }
  get active() { let n = 0; for (const v of this.voices) if (v.env.stage !== enum_.IDLE) n++; return n; }

  setPlaying(on: boolean) {
    this.playing = on; this.stepIndex = -1; this.stepLeft = 0; this.gateLeft = 0;
    if (!on && this.seqNote >= 0) { this.noteOff(this.seqNote); this.seqNote = -1; }
  }
  private tickSeq() { // sample-accurate: runs inside the audio loop, not on a page timer
    if (this.gateLeft > 0 && --this.gateLeft === 0 && this.seqNote >= 0) { this.noteOff(this.seqNote); this.seqNote = -1; }
    if (this.stepLeft-- > 0) return;
    const len = Math.round(this.sr * 60 / this.p.tempo / 4);
    this.stepLeft = len - 1; this.stepIndex = (this.stepIndex + 1) % Math.max(1, this.seq.length);
    const st = this.seq[this.stepIndex];
    if (st?.on) {
      if (this.seqNote >= 0) this.noteOff(this.seqNote);
      this.noteOn(st.note, this.stepIndex % 4 === 0 ? 0.85 : 0.68);
      this.seqNote = st.note; this.gateLeft = Math.max(1, Math.round(len * 0.72));
    }
  }

  private control() {
    const { s, p } = this;
    s.cutoff *= Math.pow(p.cutoff / s.cutoff, this.kSmooth);
    for (const k of ['mix', 'detune', 'reso', 'envAmt', 'lfoDepth', 'delayMix', 'delayFb', 'space', 'volume'] as const) s[k] += this.kSmooth * (p[k] - s[k]);
    s.delayTime += this.kTime * (p.delayTime - s.delayTime);
    this.lfo += p.lfoRate * CTRL / this.sr; if (this.lfo >= 1) this.lfo -= 1;
    const mod = Math.sin(TAU * this.lfo) * s.lfoDepth * 2.5;
    const q = resoToQ(s.reso), nyq = this.sr * 0.45;
    for (const v of this.voices) {
      if (v.env.stage === enum_.IDLE) continue;
      const oct = mod + s.envAmt * 5 * v.env.level + (v.note - 60) / 12 * 0.35;
      const fc = Math.min(nyq, Math.max(20, s.cutoff * Math.pow(2, oct)));
      const g = Math.tan(Math.PI * fc / this.sr);
      v.f1.set(g, 0.5412); v.f2.set(g, q); // two 12 dB stages make 24 dB/octave
    }
  }

  render(L: Float32Array, R: Float32Array) {
    const { sr, s, voices } = this, dn = this.dL.length;
    let peak = 0;
    for (let i = 0; i < L.length; i++) {
      if (this.playing) this.tickSeq();
      if (this.ctrl-- <= 0) { this.control(); this.ctrl = CTRL - 1; }
      const w1 = Math.round(this.p.wave), w2 = Math.round(this.p.wave2);
      const ratio = 1 + s.detune * 0.000578; // cents to ratio, accurate to 0.02% over 0-50
      let l = 0, r = 0;
      for (let n = 0; n < voices.length; n++) {
        const v = voices[n];
        if (v.env.stage === enum_.IDLE) continue;
        const e = v.env.tick();
        v.velNow += this.kVel * (v.vel - v.velNow);
        const d1 = noteInc(v.note, sr), d2 = d1 * ratio;
        const o1 = oscSample(w1, v.p1, d1), o2 = oscSample(w2, v.p2, d2) * s.mix;
        v.p1 += d1; if (v.p1 >= 1) v.p1 -= 1;
        v.p2 += d2; if (v.p2 >= 1) v.p2 -= 1;
        const y = v.f2.tick(v.f1.tick((o1 + o2) / (1 + 0.6 * s.mix))) * e * v.velNow * 0.3;
        const pan = ((n & 1) ? 0.12 : -0.12) * (n / voices.length + 0.3);
        l += y * (1 - pan); r += y * (1 + pan);
      }
      // Ping-pong delay with a darkening repeat
      let rp = this.dPos - s.delayTime * sr; if (rp < 0) rp += dn;
      const i0 = rp | 0, f = rp - i0, i1 = i0 + 1 === dn ? 0 : i0 + 1;
      const eL = this.dL[i0] + f * (this.dL[i1] - this.dL[i0]), eR = this.dR[i0] + f * (this.dR[i1] - this.dR[i0]);
      this.dLpL += 0.35 * (eL - this.dLpL); this.dLpR += 0.35 * (eR - this.dLpR);
      this.dL[this.dPos] = (l + r) * 0.5 + this.dLpR * s.delayFb + 1e-18; this.dR[this.dPos] = this.dLpL * s.delayFb;
      if (this.dPos + 1 === dn) this.dPos = 0; else this.dPos++;
      l += eL * s.delayMix; r += eR * s.delayMix;
      this.fdn.tick(l, r);
      l += this.fdn.outL * s.space * 0.9; r += this.fdn.outR * s.space * 0.9;
      const g = s.volume * s.volume * 2.4;
      const yL = l * g - this.dcX[0] + 0.9995 * this.dcY[0]; this.dcX[0] = l * g; this.dcY[0] = yL;
      const yR = r * g - this.dcX[1] + 0.9995 * this.dcY[1]; this.dcX[1] = r * g; this.dcY[1] = yR;
      L[i] = softClip(yL); R[i] = softClip(yR);
      const a = Math.abs(L[i]); if (a > peak) peak = a;
    }
    this.peak = Math.max(peak, this.peak * 0.9);
  }
}
const INC = new Float64Array(128); let incSr = 0;
function noteInc(n: number, sr: number) {
  if (incSr !== sr) { incSr = sr; for (let i = 0; i < 128; i++) INC[i] = midiHz(i) / sr; }
  return INC[n];
}
