/** Single source of truth for every sound parameter: range, taper, default, display format. */
export type ParamId =
  | 'wave' | 'wave2' | 'mix' | 'detune' | 'cutoff' | 'reso' | 'envAmt'
  | 'attack' | 'decay' | 'sustain' | 'release' | 'lfoRate' | 'lfoDepth'
  | 'delayMix' | 'delayTime' | 'delayFb' | 'space' | 'volume' | 'tempo';

export interface ParamDef {
  label: string; min: number; max: number; def: number;
  /** 'log' tapers feel even to the ear for frequency and time. */
  taper: 'lin' | 'log'; steps?: number; fmt: (v: number) => string;
}
const pct = (v: number) => `${Math.round(v * 100)}%`;
const time = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const hz = (v: number) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`);
export const WAVES = ['Sine', 'Triangle', 'Saw', 'Square'] as const;
const wave = (v: number) => WAVES[Math.round(v)];

export const PARAMS: Record<ParamId, ParamDef> = {
  wave: { label: 'Oscillator 1', min: 0, max: 3, def: 2, taper: 'lin', steps: 3, fmt: wave },
  wave2: { label: 'Oscillator 2', min: 0, max: 3, def: 2, taper: 'lin', steps: 3, fmt: wave },
  mix: { label: 'Osc 2 level', min: 0, max: 1, def: 0.4, taper: 'lin', fmt: pct },
  detune: { label: 'Detune', min: 0, max: 50, def: 7, taper: 'lin', fmt: v => `${v.toFixed(1)} cents` },
  cutoff: { label: 'Cutoff', min: 60, max: 16000, def: 2200, taper: 'log', fmt: hz },
  reso: { label: 'Resonance', min: 0, max: 1, def: 0.18, taper: 'lin', fmt: pct },
  envAmt: { label: 'Envelope to filter', min: 0, max: 1, def: 0.25, taper: 'lin', fmt: pct },
  attack: { label: 'Attack', min: 0.002, max: 4, def: 0.006, taper: 'log', fmt: time },
  decay: { label: 'Decay', min: 0.01, max: 5, def: 0.45, taper: 'log', fmt: time },
  sustain: { label: 'Sustain', min: 0, max: 1, def: 0.55, taper: 'lin', fmt: pct },
  release: { label: 'Release', min: 0.01, max: 6, def: 0.35, taper: 'log', fmt: time },
  lfoRate: { label: 'LFO rate', min: 0.05, max: 12, def: 0.6, taper: 'log', fmt: v => `${v.toFixed(2)} Hz` },
  lfoDepth: { label: 'LFO to filter', min: 0, max: 1, def: 0.08, taper: 'lin', fmt: pct },
  delayMix: { label: 'Delay level', min: 0, max: 0.8, def: 0.12, taper: 'lin', fmt: pct },
  delayTime: { label: 'Delay time', min: 0.04, max: 1, def: 0.32, taper: 'log', fmt: time },
  delayFb: { label: 'Delay feedback', min: 0, max: 0.85, def: 0.35, taper: 'lin', fmt: pct },
  space: { label: 'Reverb', min: 0, max: 1, def: 0.22, taper: 'lin', fmt: pct },
  volume: { label: 'Volume', min: 0, max: 1, def: 0.5, taper: 'lin', fmt: pct },
  tempo: { label: 'Tempo', min: 50, max: 180, def: 96, taper: 'lin', steps: 130, fmt: v => `${Math.round(v)} BPM` },
};
export const PARAM_IDS = Object.keys(PARAMS) as ParamId[];
export type Patch = Record<ParamId, number>;

export const toNorm = (id: ParamId, v: number) => {
  const p = PARAMS[id];
  return p.taper === 'log' ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min);
};
export const fromNorm = (id: ParamId, n: number) => {
  const p = PARAMS[id];
  n = Math.min(1, Math.max(0, n));
  if (p.steps) n = Math.round(n * p.steps) / p.steps;
  return p.taper === 'log' ? p.min * Math.pow(p.max / p.min, n) : p.min + n * (p.max - p.min);
};
export const clampParam = (id: ParamId, v: number) =>
  Number.isFinite(v) ? Math.min(PARAMS[id].max, Math.max(PARAMS[id].min, v)) : PARAMS[id].def;
export const defaultPatch = () => Object.fromEntries(PARAM_IDS.map(id => [id, PARAMS[id].def])) as Patch;

/** One sequencer step. note is a MIDI number; it is kept when the step is off. */
export interface Step { on: boolean; note: number }
const steps = (s: string): Step[] => s.trim().split(/\s+/).map(t => ({ on: !t.startsWith('.'), note: +t.replace('.', '') }));

export interface Preset { name: string; patch: Partial<Patch>; seq: Step[] }
export const PRESETS: Preset[] = [
  { name: 'Slate Keys', patch: {}, seq: steps('48 .48 55 .55 60 .60 63 .63 62 .62 58 .58 55 .55 58 .58') },
  { name: 'Slow Bloom', patch: { wave: 2, wave2: 1, mix: .55, detune: 12, cutoff: 900, reso: .12, envAmt: .3, attack: .9, decay: 2, sustain: .8, release: 2.4, lfoRate: .18, lfoDepth: .22, space: .55, delayMix: .15 }, seq: steps('48 .48 .48 .48 55 .55 .55 .55 60 .60 .60 .60 58 .58 .58 .58') },
  { name: 'Glass Pluck', patch: { wave: 1, wave2: 0, mix: .5, detune: 3, cutoff: 1400, reso: .3, envAmt: .55, attack: .002, decay: .32, sustain: 0, release: .5, lfoDepth: 0, delayMix: .32, delayTime: .31, delayFb: .45, space: .35 }, seq: steps('60 63 67 .67 70 67 63 .63 58 62 65 .65 70 65 62 .62') },
  { name: 'Rubber Bass', patch: { wave: 3, wave2: 2, mix: .45, detune: 5, cutoff: 260, reso: .42, envAmt: .5, attack: .003, decay: .24, sustain: .25, release: .12, lfoDepth: 0, delayMix: 0, space: .05, tempo: 112 }, seq: steps('48 .48 48 60 .48 48 .48 51 53 .53 53 .53 55 .55 58 .58') },
  { name: 'Dust Lead', patch: { wave: 2, wave2: 3, mix: .5, detune: 14, cutoff: 3600, reso: .25, envAmt: .2, attack: .015, decay: .6, sustain: .7, release: .28, lfoRate: 5.2, lfoDepth: .06, delayMix: .25, space: .25 }, seq: steps('60 .60 62 63 .63 67 .67 65 .65 63 62 .62 58 .58 .58 .58') },
  { name: 'Chapel Organ', patch: { wave: 0, wave2: 1, mix: .6, detune: 4, cutoff: 5200, reso: .05, envAmt: 0, attack: .02, decay: .2, sustain: 1, release: .18, lfoRate: 6, lfoDepth: .03, delayMix: 0, space: .5 }, seq: steps('48 .48 52 .52 55 .55 60 .60 57 .57 53 .53 55 .55 50 .50') },
  { name: 'Tape Echo', patch: { wave: 3, wave2: 0, mix: .35, detune: 9, cutoff: 1100, reso: .2, envAmt: .35, attack: .004, decay: .2, sustain: .1, release: .2, lfoRate: .3, lfoDepth: .15, delayMix: .55, delayTime: .42, delayFb: .62, space: .2, tempo: 84 }, seq: steps('55 .55 .55 58 .58 .58 62 .62 .62 60 .60 .60 55 .55 .55 .55') },
  { name: 'Arcade Steps', patch: { wave: 3, wave2: 3, mix: .3, detune: 0, cutoff: 9000, reso: .05, envAmt: 0, attack: .002, decay: .12, sustain: .35, release: .06, lfoDepth: 0, delayMix: .1, delayTime: .18, space: .06, tempo: 132 }, seq: steps('60 64 67 72 67 64 60 64 57 60 64 69 64 60 57 60') },
];
