/** Small canvas plots. Everything drawn here is computed on the page by the same simulation code. */
import { currentLimit, KT, ocv, PACK, MOTOR } from '../sim/drive.ts'; import { IMU } from '../sim/firmware.ts'; import { RIG } from '../sim/plant.ts'; import { Sim } from '../sim/sim.ts';
const INK = '#e4edf7', SOFT = '#93a5ba', LINE = 'rgba(160,195,235,.16)', BLUE = '#7db8ff', AMBER = '#ffa25e', FONT = '500 13px "Hanken Grotesk",sans-serif', deg = 180 / Math.PI;
export function fit(c: HTMLCanvasElement) { const d = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const x = c.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return { x, w, h }; }
interface Series { name: string; color: string; pts: [number, number][]; dash?: number[]; at?: number; dy?: number }
function plot(c: HTMLCanvasElement, o: { x: [number, number]; y: [number, number]; xt: number[]; yt: number[]; xu: string; yu: string; s: Series[] }) {
  const { x, w, h } = fit(c), L = 46, B = 30, T = 14, Rr = 10, X = (v: number) => L + (v - o.x[0]) / (o.x[1] - o.x[0]) * (w - L - Rr), Y = (v: number) => h - B - (v - o.y[0]) / (o.y[1] - o.y[0]) * (h - B - T); x.font = FONT; x.lineWidth = 1; x.textBaseline = 'middle';
  for (const v of o.yt) { x.strokeStyle = LINE; x.beginPath(); x.moveTo(L, Y(v)); x.lineTo(w - Rr, Y(v)); x.stroke(); x.fillStyle = SOFT; x.textAlign = 'right'; x.fillText(`${v}${v === o.yt.at(-1) ? o.yu : ''}`, L - 8, Y(v)); } x.textBaseline = 'alphabetic'; for (const v of o.xt) { x.fillStyle = SOFT; x.textAlign = v === o.xt.at(-1) ? 'right' : v === o.xt[0] ? 'left' : 'center'; x.fillText(`${v}${v === o.xt.at(-1) ? o.xu : ''}`, X(v), h - 8); }
  x.save(); x.beginPath(); x.rect(L, T - 6, w - L, h - B - T + 8); x.clip(); for (const s of o.s) { x.strokeStyle = s.color; x.lineWidth = 2; x.lineJoin = 'round'; x.setLineDash(s.dash ?? []); x.beginPath(); s.pts.forEach(([a, b], i) => i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b))); x.stroke(); } x.restore(); x.setLineDash([]);
  for (const s of o.s) { const p = s.pts[Math.floor((s.at ?? .8) * (s.pts.length - 1))]; x.fillStyle = s.color; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#050d18'; const y = Y(Math.min(o.y[1], Math.max(o.y[0], p[1]))) + (s.dy ?? -9); x.strokeText(s.name, X(p[0]), y); x.fillText(s.name, X(p[0]), y); }
}
/** Same ride, three ways of reading the tilt. */
export function estimatorFigure(c: HTMLCanvasElement) {
  const m = new Sim({ seed: 4 }); let g = 0, n = 0; const F: [number, number][] = [], A: [number, number][] = [], Gy: [number, number][] = [], e = { f: 0, a: 0, k: 0 };
  m.run(20, q => { q.speed = q.t < 2 ? 0 : q.t < 9 ? 8 : 2; g += (q.s.thd + IMU.gyroBias) * .001; const f = (q.est.pitch - q.s.th) * deg, a = (q.est.accelPitch0 - q.s.th) * deg; if (q.t > 1) { e.f += f * f; e.a += a * a; e.k++; } if (n++ % 40 === 0) { F.push([q.t, f]); A.push([q.t, a]); Gy.push([q.t, (g - q.s.th) * deg]); } });
  plot(c, { x: [0, 20], y: [-14, 14], xt: [0, 5, 10, 15, 20], yt: [-10, 0, 10], xu: ' s', yu: '°', s: [{ name: 'Accelerometer', color: SOFT, pts: A, at: .2, dy: 26 }, { name: 'Gyro', color: AMBER, pts: Gy, at: .86 }, { name: 'Blended', color: INK, pts: F, at: .7, dy: 20 }] }); return { fused: Math.sqrt(e.f / e.k), accel: Math.sqrt(e.a / e.k), gyro: Math.abs(Gy.at(-1)![1]) };
}
export function torqueFigure(c: HTMLCanvasElement) {
  const line = (soc: number) => { const p: [number, number][] = []; for (let v = 0; v <= 100; v += 1) { const w = v / 3.6 / RIG.R; let V = ocv(soc), i = 0; for (let k = 0; k < 40; k++) { i = Math.min(currentLimit(w, V), PACK.iMax * V / Math.max(1e-6, 1.5 * w * MOTOR.pp * MOTOR.flux)); V += (ocv(soc) - PACK.r * Math.min(PACK.iMax, 1.5 * i * (i * MOTOR.R + w * MOTOR.pp * MOTOR.flux) / V) - V) * .5; } p.push([v, i * KT]); } return p; };
  plot(c, { x: [0, 100], y: [0, 200], xt: [0, 25, 50, 75, 100], yt: [0, 50, 100, 150, 200], xu: ' km/h', yu: '', s: [{ name: '90% charge', color: INK, pts: line(.9), at: .80, dy: -14 }, { name: '50%', color: BLUE, pts: line(.5), at: .64, dy: 2 }, { name: '10%', color: AMBER, pts: line(.1), at: .52, dy: 24 }] });
}
/** Scrolling traces for the live ride. */
export class Scope {
  private d: { p: number; e: number; s: number; t: number }[] = []; private acc = 0; private c: HTMLCanvasElement; constructor(c: HTMLCanvasElement) { this.c = c; }
  push(m: Sim, dt: number) { this.acc += dt; if (this.acc < 1 / 50) return; this.acc = 0; this.d.push({ p: m.s.th * deg, e: m.est.pitch * deg, s: m.bal.setpoint * deg, t: m.tau }); if (this.d.length > 300) this.d.shift(); }
  clear() { this.d = []; }
  draw() {
    if (!this.c.clientWidth) return; const { x, w, h } = fit(this.c), half = h * .58, mx = Math.max(4, ...this.d.map(q => Math.max(Math.abs(q.p), Math.abs(q.e)))) * 1.15, X = (i: number) => w - (this.d.length - 1 - i) / 299 * w, Y = (v: number) => half / 2 - v / mx * half / 2, tq = h - half - 10, Yt = (v: number) => half + 10 + tq / 2 - v / 185 * tq / 2; x.strokeStyle = LINE; x.lineWidth = 1; for (const y of [Y(0), Yt(0)]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    const tr = (c: string, f: (q: (typeof this.d)[0]) => number, lw = 1.6) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); this.d.forEach((q, i) => i ? x.lineTo(X(i), f(q)) : x.moveTo(X(i), f(q))); x.stroke(); };
    tr(AMBER, q => Y(q.s)); tr(BLUE, q => Y(q.e)); tr(INK, q => Y(q.p)); tr(SOFT, q => Yt(q.t)); x.font = '500 12px "Hanken Grotesk",sans-serif'; x.fillStyle = SOFT; x.textAlign = 'left'; x.fillText(`Tilt, ±${mx.toFixed(0)}°`, 0, 11); x.fillText('Torque, ±185 N·m', 0, half + 20);
  }
}
