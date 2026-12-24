import * as T from 'three';
import type { Engine } from '../audio/engine.ts';
import { Fft } from '../dsp/fft.ts';
import { PARAMS, PRESETS, WAVES, toNorm, type ParamId } from '../params.ts';

export const DISPLAY_MODES = ['wave', 'spectrum'] as const;
const FG = '#d6eaff', DIM = '#6f9cc8', BG = '#020810', HOT = '#ffa25e';
/** The instrument's screen. Everything on it comes from the audio output or the current settings. */
export class Display {
  readonly canvas = document.createElement('canvas'); readonly texture: T.CanvasTexture; mode: 'wave' | 'spectrum' = 'wave';
  private g: CanvasRenderingContext2D; private e: Engine; private buf = new Float32Array(4096); private fft = new Fft(2048); private shown?: ParamId; private until = 0; private hold = new Float32Array(96);
  constructor(e: Engine) {
    this.e = e; this.canvas.width = 576; this.canvas.height = 300; this.g = this.canvas.getContext('2d')!; this.texture = new T.CanvasTexture(this.canvas); this.texture.colorSpace = T.SRGBColorSpace; this.texture.anisotropy = 8;
    e.on('param', (id?: ParamId) => { if (id) { this.shown = id; this.until = performance.now() + 1400; } }); this.draw();
  }
  toggle() { this.mode = this.mode === 'wave' ? 'spectrum' : 'wave'; }
  draw() {
    const { g, e } = this, W = 576, H = 300; g.fillStyle = BG; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    const font = (s: number, w = 600) => { g.font = `${w} ${s}px "Hanken Grotesk", Helvetica, Arial, sans-serif`; }; g.fillStyle = FG; g.textAlign = 'left'; font(25); g.fillText(e.preset >= 0 ? PRESETS[e.preset].name : 'Custom sound', 24, 42);
    g.textAlign = 'right'; g.fillStyle = DIM; font(22, 500); g.fillText(e.mode === 'off' ? 'Press a key' : this.mode === 'wave' ? 'Waveform' : 'Spectrum', W - 24, 42);
    const top = 62, bot = 232; g.strokeStyle = '#10263d'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= 8; i++) { const x = 24 + i * 66; g.moveTo(x, top); g.lineTo(x, bot); } g.moveTo(24, (top + bot) / 2); g.lineTo(W - 24, (top + bot) / 2); g.stroke();
    const an = e.analyser; if (an) an.getFloatTimeDomainData(this.buf); const b = this.buf;
    if (this.mode === 'wave') {
      let s = 0; for (let i = 1; i < 2400; i++) if (b[i - 1] < 0 && b[i] >= 0 && b[i + 8] > b[i]) { s = i; break; } // rising-edge trigger holds the picture still
      const n = 1100; g.strokeStyle = FG; g.lineWidth = 3.2; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < n; i += 2) g.lineTo(24 + i / n * (W - 48), (top + bot) / 2 - Math.max(-1, Math.min(1, b[s + i] * 1.5)) * 80); g.stroke();
    } else { const m = an ? this.fft.run(b.subarray(0, 2048)) : this.fft.mag, sr = e.ctx?.sampleRate ?? 48000, N = 66;
      for (let i = 0; i < N; i++) { const f0 = 40 * Math.pow(400, i / N), f1 = 40 * Math.pow(400, (i + 1) / N), a = Math.max(1, Math.floor(f0 / sr * 2048)), z = Math.max(a + 1, Math.ceil(f1 / sr * 2048)); let v = 0; for (let k = a; k < z; k++) v = Math.max(v, m[k]); const y = Math.max(0, Math.min(1, (20 * Math.log10(v + 1e-9) + 78) / 72)); this.hold[i] = Math.max(y, this.hold[i] * .9); const h = this.hold[i] * (bot - top); g.fillStyle = FG; g.fillRect(24 + i * 8, bot - h, 5.5, h); } }
    if (this.shown && performance.now() < this.until) { const p = PARAMS[this.shown], v = e.patch[this.shown]; g.fillStyle = HOT; g.textAlign = 'left'; font(25); g.fillText(p.label, 24, 270); g.textAlign = 'right'; g.fillText(p.fmt(v), W - 24, 270); g.fillStyle = '#3a2a1c'; g.fillRect(24, 281, W - 48, 5); g.fillStyle = HOT; g.fillRect(24, 281, (W - 48) * toNorm(this.shown, v), 5); }
    else { g.fillStyle = DIM; font(22, 500); g.textAlign = 'left'; g.fillText(`${WAVES[Math.round(e.patch.wave)]} + ${WAVES[Math.round(e.patch.wave2)]}`, 24, 272); g.textAlign = 'right'; g.fillText(e.mode === 'off' ? 'Sound is off' : `${e.state.voices} ${e.state.voices === 1 ? 'voice' : 'voices'}`, W - 24, 272); }
    this.texture.needsUpdate = true;
  }
}
