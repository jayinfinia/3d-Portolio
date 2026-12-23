/** Ties the plant, the drive and the firmware together at a fixed 1 kHz. */
import { Drive, KT } from './drive.ts';
import { Balancer, PitchEstimator, readImu, rng, type Estimator } from './firmware.ts';
import { deriv, RIG, rest, step, type Inputs, type State } from './plant.ts';
export const DT = .001;
export interface Bump { x: number; h: number; len: number }
export type Phase = 'off' | 'park' | 'ride' | 'fallen';
export class Sim {
  s: State = rest(); drive: Drive; est = new PitchEstimator(); bal = new Balancer(); t = 0; tau = 0; acc = 0; fz = 0; phase: Phase; bumps: Bump[] = []; slope = 0; private slopeNow = 0; private push = 0; private pushLeft = 0; private rand: () => number; private left = 0;
  /** 'lean': lamCmd is set directly. 'speed': the rider leans as needed to reach `speed`. */
  rider: 'lean' | 'speed' = 'speed'; lean = 0; speed = 0; why = '';
  constructor(o: { phase?: Phase; soc?: number; seed?: number; pitch?: number; v?: number } = {}) { this.phase = o.phase ?? 'ride'; this.drive = new Drive(o.soc); this.rand = rng(o.seed ?? 1); this.s.th = o.pitch ?? 0; this.s.v = o.v ?? 0; if (this.phase !== 'ride') { this.s.zs = RIG.droop; } this.est.reset(this.s.th); }
  set estimator(m: Estimator) { this.est.mode = m; } get estimator() { return this.est.mode; }
  road = (x: number) => { let h = 0; for (const b of this.bumps) { const u = (x - b.x) / b.len; if (u > 0 && u < 1) h += b.h * .5 * (1 - Math.cos(2 * Math.PI * u)); } return h; };
  addBump(h = .03, len = .5, ahead = .4) { this.bumps = this.bumps.filter(b => b.x + b.len > this.s.x - 2); this.bumps.push({ x: this.s.x + ahead, h, len }); }
  /** A shove at chest height: newtons for a time. */
  shove(n: number, sec = .12) { this.push = n; this.pushLeft = sec; }
  private lamCmd() { if (this.rider === 'lean') return this.lean; const L = 9 * Math.PI / 180; return Math.max(-L, Math.min(L, .075 * (this.speed - this.s.v) - .02 * this.acc)); }
  tick() {
    const s = this.s, h = DT; if (this.phase === 'off' || this.phase === 'fallen') { this.tau = 0; return; }
    const ride = this.phase === 'ride'; this.slopeNow += (this.slope - this.slopeNow) * h / .5; if (this.pushLeft > 0) this.pushLeft -= h; else this.push = 0;
    const u: Inputs = { tau: this.tau, lamCmd: ride ? this.lamCmd() : 0, push: this.push, slope: this.slopeNow, rider: ride, road: this.road }, d = deriv(s, u); this.acc = d.v; this.fz = d.fz;
    const m = readImu(s, d, this.slopeNow, this.rand), pitch = this.est.update(m, s.v, h), want = this.bal.update(pitch, this.est.rate, s.v, s.x, ride, h);
    this.tau = this.drive.step(want, s.v / RIG.R, h); this.s = step(s, { ...u, tau: this.tau }, h); this.t += h;
    if (Math.abs(this.s.th) > .5 || Math.abs(this.s.th + this.s.lam) > .75) { this.phase = 'fallen'; this.why = this.est.mode === 'accel' ? 'The accelerometer alone misread the tilt.' : this.drive.limited ? 'The motor ran out of torque.' : 'The lean went past what the motor could catch.'; }
  }
  /** Advance by real time, in whole 1 ms steps. */
  advance(sec: number) { this.left += Math.min(.1, sec); let n = 0; while (this.left >= DT) { this.tick(); this.left -= DT; n++; } return n; }
  run(sec: number, each?: (s: Sim) => void) { for (let i = Math.round(sec / DT); i--;) { this.tick(); each?.(this); } return this; }
  /** Wheel position in the body, mm above static sag. Drives the 3D suspension. */
  get travel() { return (this.s.zu - this.s.zs) * 1000; }
  /** Share of the torque available at this speed that is in use. */
  get load() { return Math.abs(this.tau) / Math.max(1, KT * this.drive.iLimit); }
}
