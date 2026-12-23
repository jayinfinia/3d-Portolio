import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Synth, oscSample, Svf, resoToQ, MAX_VOICES, Adsr } from '../src/dsp/core.ts';
import { Fft } from '../src/dsp/fft.ts'; import { PRESETS, defaultPatch } from '../src/params.ts';
const SR = 48000;
const run = (s: Synth, sec: number) => { const n = Math.ceil(sec * SR / 128) * 128, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i += 128) s.render(L.subarray(i, i + 128), R.subarray(i, i + 128)); return L; };
const dB = (x: number) => 20 * Math.log10(x + 1e-12);
/** Energy that is not at a harmonic of f, relative to the total. Hann main lobe is 4 bins wide. */
function alias(wave: number, f: number, naive = false) {
  const N = 32768, k = Math.round(f * N / SR) | 1, dt = k / N, x = new Float64Array(N); let p = 0;
  for (let i = 0; i < N; i++) { x[i] = oscSample(wave, p, naive ? 1e-9 : dt); p += dt; if (p >= 1) p -= 1; }
  const m = new Fft(N).run(x); let good = 0, bad = 0;
  for (let i = 3; i < N / 2; i++) { const d = i % k, h = Math.min(d, k - d) <= 2; if (h) good += m[i] ** 2; else bad += m[i] ** 2; }
  return 10 * Math.log10(bad / (good + bad));
}
test('fft reads a full-scale sine as 1', () => { const N = 1024, x = Float64Array.from({ length: N }, (_, i) => Math.sin(2 * Math.PI * 32 * i / N)); const m = new Fft(N).run(x); assert.ok(Math.abs(m[32] - 1) < 1e-3); });
test('band-limited saw and square alias far less than naive ones', () => {
  for (const w of [2, 3]) { const a = alias(w, 1661), b = alias(w, 1661, true); console.log(`wave ${w}: alias ${a.toFixed(1)} dB, naive ${b.toFixed(1)} dB`); assert.ok(a < b - 12); }
  const a = alias(1, 1661), b = alias(1, 1661, true); console.log(`triangle: ${a.toFixed(1)} vs ${b.toFixed(1)}`); assert.ok(a < b - 6);
});
test('filter: -3 dB at cutoff, near -24 dB one octave up', () => {
  const at = (f: number) => { const a = new Svf(), b = new Svf(), g = Math.tan(Math.PI * 1000 / SR); a.set(g, .5412); b.set(g, 1.3066); let pk = 0; for (let i = 0; i < SR; i++) { const y = b.tick(a.tick(Math.sin(2 * Math.PI * f * i / SR))); if (i > SR / 2) pk = Math.max(pk, Math.abs(y)); } return dB(pk); };
  console.log('1k', at(1000).toFixed(2), '2k', at(2000).toFixed(2), '4k', at(4000).toFixed(2));
  assert.ok(Math.abs(at(1000) + 3) < .2); assert.ok(at(2000) < -23.5 && at(4000) < -47); });
test('filter stays bounded at full resonance while cutoff jumps', () => { const f = new Svf(); let m = 0; for (let i = 0; i < SR * 4; i++) { if (i % 16 === 0) f.set(Math.tan(Math.PI * (60 + 15000 * Math.random()) / SR), resoToQ(1)); m = Math.max(m, Math.abs(f.tick(Math.random() * 2 - 1))); } assert.ok(m < 60 && Number.isFinite(m)); });
test('attack time matches its setting', () => { const e = new Adsr(); e.set(.1, .1, .5, .1, SR); e.on(); let n = 0; while (e.level < 1) { e.tick(); n++; } assert.ok(Math.abs(n / SR - .1) < .002); });
test('note pitch is correct', () => { const s = new Synth(SR); s.setPatch({ wave: 0, mix: 0, space: 0, delayMix: 0, cutoff: 16000, sustain: 1, attack: .002, lfoDepth: 0 }); s.noteOn(69); const x = run(s, 1.5).subarray(SR * .5, SR * .5 + 32768), m = new Fft(32768).run(x); const k = m.indexOf(Math.max(...m)); assert.ok(Math.abs(k * SR / 32768 - 440) < 1.5); });
test('never clips, for every preset with every voice held at full volume', () => { for (const pr of PRESETS) { const s = new Synth(SR); s.setPatch({ ...defaultPatch(), ...pr.patch, volume: 1, reso: 1 }); for (let i = 0; i < MAX_VOICES; i++) s.noteOn(48 + i * 2, 1); const x = run(s, 2); for (const v of x) assert.ok(Math.abs(v) <= 1 && Number.isFinite(v)); } });
test('default level is moderate', () => { const s = new Synth(SR); for (const n of [48, 55, 60, 63]) s.noteOn(n); let pk = 0; for (const v of run(s, 1)) pk = Math.max(pk, Math.abs(v)); console.log('4-note chord peak', dB(pk).toFixed(1), 'dBFS'); assert.ok(pk < .7 && pk > .1); });
test('all notes stop: no stuck voices, tail falls to silence', () => { const s = new Synth(SR); for (let i = 0; i < 40; i++) { s.noteOn(48 + i % 25); run(s, .01); } for (let i = 0; i < 40; i++) s.noteOff(48 + i % 25); run(s, 8); assert.equal(s.active, 0); const t = run(s, .1); assert.ok(Math.max(...t.map(Math.abs)) < 1e-3); });
test('voice stealing makes no click', () => { // largest sample step while stealing vs. steady playing, sine source
  const mk = () => { const s = new Synth(SR); s.setPatch({ wave: 0, mix: 0, space: 0, delayMix: 0, cutoff: 16000, sustain: 1, attack: .005, lfoDepth: 0 }); for (let i = 0; i < 12; i++) s.noteOn(60 + i); run(s, .5); return s; };
  const jump = (x: Float32Array) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
  const a = jump(run(mk(), .2)), s = mk(); s.noteOn(80); assert.equal(s.stolen, 1); const b = jump(run(s, .2)); console.log('step', a.toFixed(4), b.toFixed(4)); assert.ok(b < a * 1.6); });
test('sequencer timing is sample accurate', () => { const s = new Synth(SR); s.seq = PRESETS[7].seq; s.setParam('tempo', 120); s.setPlaying(true); const at: number[] = []; let last = -1; const L = new Float32Array(1), R = new Float32Array(1); for (let i = 0; i < SR; i++) { s.render(L, R); if (s.stepIndex !== last) { at.push(i); last = s.stepIndex; } } for (let i = 1; i < at.length; i++) assert.equal(at[i] - at[i - 1], 6000); });
