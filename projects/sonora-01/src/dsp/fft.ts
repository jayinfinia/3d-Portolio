/** In-place radix-2 FFT with a Hann window. Used for the instrument's spectrum display and the tests. */
export class Fft {
  readonly n: number; private rev: Uint32Array; private cos: Float64Array; private sin: Float64Array;
  private win: Float64Array; private re: Float64Array; private im: Float64Array; readonly mag: Float32Array;
  constructor(n: number) {
    this.n = n; const bits = Math.log2(n);
    this.rev = Uint32Array.from({ length: n }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); return r; });
    this.cos = Float64Array.from({ length: n / 2 }, (_, i) => Math.cos(2 * Math.PI * i / n));
    this.sin = Float64Array.from({ length: n / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / n));
    this.win = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
    this.re = new Float64Array(n); this.im = new Float64Array(n); this.mag = new Float32Array(n / 2);
  }
  /** Returns magnitudes scaled so a full-scale sine reads 1. */
  run(x: ArrayLike<number>) {
    const { n, re, im, rev, cos, sin, win, mag } = this;
    for (let i = 0; i < n; i++) { re[rev[i]] = x[i] * win[i]; }
    im.fill(0);
    for (let size = 2; size <= n; size <<= 1) {
      const h = size >> 1, st = n / size;
      for (let i = 0; i < n; i += size) for (let j = 0; j < h; j++) {
        const c = cos[j * st], s = sin[j * st], a = i + j, b = a + h;
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]) * 4 / n;
    return mag;
  }
}
