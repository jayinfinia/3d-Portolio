/**
 * Optional study, separate from the browser build: how many bits does one voice need on an FPGA?
 * Every stored value and multiplier result is rounded to a fixed number of fractional bits,
 * then compared with the 64-bit floating point version of the same algorithm.
 */
import { polyBlep, resoToQ } from '../src/dsp/core.ts';
const SR = 48000, N = SR * 2;
function voice(stateBits: number, coefBits: number, f0: number, fc: number, reso: number) {
  const r = (x: number, b: number) => (b > 50 ? x : Math.round(x * 2 ** b) / 2 ** b), q = (x: number) => r(x, stateBits), c = (x: number) => r(x, coefBits);
  const inc = Math.round(f0 / SR * 2 ** 32); let ph = 0; const g = Math.tan(Math.PI * fc / SR), out = new Float64Array(N);
  const st = [.5412, resoToQ(reso)].map(Q => { const a1 = 1 / (1 + g * (g + 1 / Q)), a2 = g * a1; return { a1: c(a1), a2: c(a2), a3: c(g * a2), s1: 0, s2: 0 }; });
  for (let i = 0; i < N; i++) { const t = ph / 2 ** 32, dt = inc / 2 ** 32; ph = (ph + inc) % 2 ** 32; let x = q((2 * t - 1 - polyBlep(t, dt)) * .25); // 32-bit phase accumulator, 12 dB headroom
    for (const f of st) { const v3 = x - f.s2, v1 = q(f.a1 * f.s1) + q(f.a2 * v3), v2 = f.s2 + q(f.a2 * f.s1) + q(f.a3 * v3); f.s1 = 2 * v1 - f.s1; f.s2 = 2 * v2 - f.s2; x = v2; } out[i] = x; }
  return out;
}
const snr = (a: Float64Array, b: Float64Array) => { let s = 0, e = 0; for (let i = SR / 2; i < N; i++) { s += a[i] ** 2; e += (a[i] - b[i]) ** 2; } return 10 * Math.log10(s / e); };
const cases = [[110, 300, .2], [440, 2200, .18], [440, 2200, .9], [55, 80, .6], [1760, 12000, .3]];
console.log('state bits | coefficient bits | worst case signal to error ratio over', cases.length, 'patches');
for (const [s, c] of [[15, 15], [17, 17], [23, 17], [23, 24], [26, 17], [26, 24]]) { const v = cases.map(k => snr(voice(60, 60, k[0], k[1], k[2]), voice(s, c, k[0], k[1], k[2]))); console.log(`${s} | ${c} | ${Math.min(...v).toFixed(1)} dB | all: ${v.map(x => x.toFixed(0)).join(', ')}`); }
