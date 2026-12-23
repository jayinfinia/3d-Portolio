import { Synth, MAX_VOICES } from '../dsp/core.ts';
/** Share of real time needed to render `voices` held notes. Median of several runs; first runs warm the compiler up. */
export function dspLoad(voices: number, sr = 48000, seconds = .5, runs = 7) {
  const s = new Synth(sr, Math.max(voices, 1)); s.setPatch({ sustain: 1, attack: .002 }); for (let i = 0; i < voices; i++) s.noteOn(36 + i % 72 , .7);
  const L = new Float32Array(128), R = new Float32Array(128), blocks = Math.round(seconds * sr / 128), t: number[] = []; let worst = 0;
  for (let r = 0; r < runs; r++) { const a = performance.now(); for (let i = 0; i < blocks; i++) s.render(L, R); const d = performance.now() - a; if (r >= 2) t.push(d); worst = Math.max(worst, r >= 2 ? d : 0); }
  t.sort((a, b) => a - b); return { load: t[t.length >> 1] / (seconds * 1000), worst: worst / (seconds * 1000), active: s.active };
}
/** Fits load = fixed + perVoice * n, then finds n at half of real time, which leaves room for everything else. */
export function voiceLimit() { const a = dspLoad(1), b = dspLoad(MAX_VOICES), c = dspLoad(48); const per = (c.load - a.load) / 47, fixed = a.load - per; return { twelve: b.load, per, fixed, limit: Math.floor((.5 - fixed) / per) }; }
