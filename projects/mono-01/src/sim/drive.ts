/** Motor, inverter and battery: what torque is available, and what it costs. Amplitude-invariant dq model, d current held at zero. */
import parts from '../../model/parts.json' with { type: 'json' };
const D = parts.dimensions;
export const MOTOR = { pp: D.poles / 2, flux: .031, R: .055, L: .25e-3, iMax: 190, tauI: .0015 };
export const KT = 1.5 * MOTOR.pp * MOTOR.flux; // N·m per peak phase amp
export const PACK = { s: D.seriesCells, ah: D.packs * D.parallelPerPack * D.cellAh, r: .032 * D.seriesCells / (D.packs * D.parallelPerPack), iMax: 130, wh: D.packs * D.parallelPerPack * D.seriesCells * D.cellAh * D.cellV };
const OCV: [number, number][] = [[0, 2.9], [.05, 3.25], [.1, 3.38], [.2, 3.5], [.4, 3.63], [.6, 3.79], [.8, 3.98], [.95, 4.12], [1, 4.18]];
export function ocv(soc: number) { const x = Math.min(1, Math.max(0, soc)); for (let i = 1; i < OCV.length; i++) if (x <= OCV[i][0]) { const [a, u] = OCV[i - 1], [b, w] = OCV[i]; return PACK.s * (u + (w - u) * (x - a) / (b - a)); } return PACK.s * 4.18; }
/** Highest torque-producing current the bus voltage can push against the motor's own voltage at wheel speed w (rad/s). */
export function currentLimit(w: number, vbus: number) {
  const { R, L, pp, flux, iMax } = MOTOR, we = Math.abs(w) * pp, E = we * flux, V = .95 * vbus / Math.sqrt(3), a = R * R + (we * L) ** 2, b = 2 * R * E, c = E * E - V * V; if (c >= 0) return 0;
  return Math.min(iMax, (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a));
}
export class Drive {
  iq = 0; soc: number; vbus: number; iBat = 0; limited = false; iLimit = MOTOR.iMax;
  constructor(soc = .85) { this.soc = soc; this.vbus = ocv(soc); }
  /** One step of h seconds. Returns shaft torque. */
  step(tauCmd: number, w: number, h: number) {
    const m = MOTOR; let lim = m.iMax; const want = tauCmd / KT, motoring = want * w > 0;
    if (motoring) { lim = currentLimit(w, this.vbus); const e = Math.abs(w) * m.pp * m.flux; lim = Math.min(lim, PACK.iMax * this.vbus / Math.max(1e-6, 1.5 * e)); }
    this.iLimit = lim; this.limited = Math.abs(want) > lim + 1e-9; const cmd = Math.max(-lim, Math.min(lim, want)); this.iq += (cmd - this.iq) * (1 - Math.exp(-h / m.tauI));
    const vq = m.R * this.iq + w * m.pp * m.flux, p = 1.5 * vq * this.iq + 12; /* 12 W for the electronics */ const i = p / this.vbus; this.iBat += (i - this.iBat) * Math.min(1, h / .01);
    this.soc = Math.min(1, Math.max(0, this.soc - this.iBat * h / 3600 / PACK.ah)); this.vbus = ocv(this.soc) - this.iBat * PACK.r; return KT * this.iq;
  }
}
