/**
 * The physics of MONO-01 with a rider: a wheel, a machine body and a rider, in the plane of travel.
 * Lagrangian mechanics, integrated with RK4. No browser code, so tests can run it alone.
 *
 * x      distance along the road (m)         v     its rate
 * th     machine pitch, nose down positive   thd   its rate
 * lam    rider lean relative to the machine  lamd  its rate (the rider's muscles set this)
 * zs/zu  body and wheel height changes from static sag (m, up positive)
 */
import parts from '../../model/parts.json' with { type: 'json' };
const D = parts.dimensions;
export const G = 9.81;
export const RIG = {
  R: D.tireOD / 2000, mWheel: 17, iWheel: .30, mBody: 26, lBody: .12, iBody: 1.2, mRider: 80, lRider: .93, iRider: 11.5, imuHeight: .34,
  ks: 2 * D.springRate * 1000, cs: 2 * D.damperPerSide, kt: 170e3, ct: 300, bump: D.bump / 1000, droop: D.sag / 1000, crr: .012, cdA: .55, rho: 1.2,
};
export interface State { x: number; v: number; th: number; thd: number; lam: number; lamd: number; zs: number; vs: number; zu: number; vu: number }
export interface Inputs { tau: number; lamCmd: number; push: number; slope: number; rider: boolean; road: (x: number) => number }
export const rest = (): State => ({ x: 0, v: 0, th: 0, thd: 0, lam: 0, lamd: 0, zs: 0, vs: 0, zu: 0, vu: 0 });
const PUSH_HEIGHT = 1.0, RIDER_W = 5.5;

export interface Deriv extends State { fz: number }
export function deriv(s: State, u: Inputs): Deriv {
  const p = RIG, mr = u.rider ? p.mRider : 0, ir = u.rider ? p.iRider : 0, al = s.th + s.lam, ald = s.thd + s.lamd, g = u.slope;
  // The rider moves their own body toward the lean they want, critically damped.
  const lamdd = RIDER_W * RIDER_W * (u.lamCmd - s.lam) - 2 * RIDER_W * s.lamd;
  const M = p.mWheel + p.mBody + mr + p.iWheel / (p.R * p.R), md = p.mBody * p.lBody, mq = mr * p.lRider, Jb = p.iBody + md * p.lBody, Jr = ir + mq * p.lRider;
  const cb = Math.cos(s.th + g), cr = Math.cos(al + g), C = md * cb + mq * cr, J = Jb + Jr;
  const drag = (Math.abs(s.v) > .02 ? Math.sign(s.v) : s.v / .02) * p.crr * (p.mWheel + p.mBody + mr) * G + .5 * p.rho * p.cdA * s.v * Math.abs(s.v);
  const f1 = u.tau / p.R - drag - (p.mWheel + p.mBody + mr) * G * Math.sin(g) + md * Math.sin(s.th + g) * s.thd ** 2 + mq * Math.sin(al + g) * ald ** 2 - mq * cr * lamdd + u.push;
  const f2 = -u.tau + md * G * Math.sin(s.th) + mq * G * Math.sin(al) - Jr * lamdd + u.push * PUSH_HEIGHT * Math.cos(al);
  const det = M * J - C * C, a = (J * f1 - C * f2) / det, thdd = (M * f2 - C * f1) / det;
  // Vertical: body on springs, wheel on the tire. Forces are changes from static sag.
  const ms = p.mBody + mr, dz = s.zu - s.zs, sagLoad = u.rider ? 0 : p.mRider * G; let fs = p.ks * dz + p.cs * (s.vu - s.vs);
  if (dz > p.bump) fs += 6e5 * (dz - p.bump); if (dz < -p.droop) fs += 6e5 * (dz + p.droop);
  const static_ = (p.mWheel + p.mBody + p.mRider) * G, fz = Math.max(0, static_ + p.kt * (u.road(s.x) - s.zu) - p.ct * s.vu);
  return { x: s.v, v: a, th: s.thd, thd: thdd, lam: s.lamd, lamd: lamdd, zs: s.vs, vs: (fs + sagLoad) / ms, zu: s.vu, vu: (fz - static_ - fs) / p.mWheel, fz };
}
const KEYS = ['x', 'v', 'th', 'thd', 'lam', 'lamd', 'zs', 'vs', 'zu', 'vu'] as const;
const add = (s: State, d: State, h: number): State => { const o = {} as State; for (const k of KEYS) o[k] = s[k] + d[k] * h; return o; };
export function step(s: State, u: Inputs, h: number): State {
  const a = deriv(s, u), b = deriv(add(s, a, h / 2), u), c = deriv(add(s, b, h / 2), u), d = deriv(add(s, c, h), u), o = {} as State;
  for (const k of KEYS) o[k] = s[k] + h / 6 * (a[k] + 2 * b[k] + 2 * c[k] + d[k]); return o;
}
/** Mechanical energy of the pitch and travel motion on flat ground. Used by a test of the integrator. */
export function energy(s: State, rider = true) {
  const p = RIG, mr = rider ? p.mRider : 0, ir = rider ? p.iRider : 0, al = s.th + s.lam, ald = s.thd + s.lamd, k = (m: number, l: number, i: number, a: number, w: number) => .5 * m * (s.v ** 2 + 2 * s.v * l * Math.cos(a) * w) + .5 * (i + m * l * l) * w * w + m * G * l * Math.cos(a);
  return .5 * (p.mWheel + p.iWheel / p.R ** 2) * s.v ** 2 + k(p.mBody, p.lBody, p.iBody, s.th, s.thd) + k(mr, p.lRider, ir, al, ald);
}
