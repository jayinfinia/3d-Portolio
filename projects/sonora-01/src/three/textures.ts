import * as T from 'three';
import { D, KNOBS, PLAY_BUTTON, STEP_BUTTONS, WAVE_BUTTONS } from '../model/spec.ts';
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
function rng(seed: number) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
const tex = (c: HTMLCanvasElement, srgb = true, repeat = false) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };

/** Straight walnut grain. Drawn, not photographed, so it costs nothing to download. */
export function walnut() {
  const W = 1024, H = 512, [c, g] = canvas(W, H), r = rng(11); g.fillStyle = '#7d4c30'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) { const y = r() * H, a = 2 + r() * 7, p = r() * 6, k = r(); g.strokeStyle = k < .6 ? `rgba(48,24,12,${.05 + r() * .16})` : `rgba(196,136,92,${.04 + r() * .1})`; g.lineWidth = .6 + r() * 3.2;
    g.beginPath(); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x / W * Math.PI * 2 + p) * a + Math.sin(x / W * Math.PI * 6 + p * 2) * a * .3); g.stroke(); }
  g.fillStyle = 'rgba(36,16,8,.3)'; for (let i = 0; i < 1500; i++) g.fillRect(r() * W, r() * H, 5 + r() * 20, .8); // pores
  return tex(c, true, true);
}
export function brushed() {
  const [c, g] = canvas(512, 512), r = rng(5); g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) { const v = 95 + r() * 125 | 0; g.fillStyle = `rgba(${v},${v},${v},.22)`; g.fillRect(r() * 512 - 200, r() * 512, 120 + r() * 480, .5 + r()); } return tex(c, false, true);
}
const spaced = (g: CanvasRenderingContext2D, s: string, x: number, y: number, sp: number) => { g.letterSpacing = `${sp}px`; g.fillText(s, x + sp / 2, y); };
export function deckPrint() {
  const S = 6, w = D.width - 6, h = D.deckDepth - 4, [c, g] = canvas(w * S, h * S); g.scale(S, S); g.translate(w / 2, h / 2); g.textAlign = 'center'; g.fillStyle = g.strokeStyle = '#3b3330';
  g.font = '600 3.1px Inter, Helvetica, Arial, sans-serif';
  for (const k of KNOBS) { spaced(g, k.label, k.u, k.v + k.r + 6.2, .35); g.lineWidth = .32;
    for (let i = 0; i <= 10; i++) { const a = (-135 + i * 27 - 90) * Math.PI / 180, r0 = k.r + 2.6, r1 = r0 + (i % 5 ? 1.1 : 2); g.beginPath(); g.moveTo(k.u + Math.cos(a) * r0, k.v + Math.sin(a) * r0); g.lineTo(k.u + Math.cos(a) * r1, k.v + Math.sin(a) * r1); g.stroke(); } }
  g.lineWidth = .5; g.lineJoin = 'round';
  for (const b of WAVE_BUTTONS) { const x = b.u - 14.5, y = b.v, a = 2; g.beginPath(); // waveform icon beside each button
    if (b.wave === 0) for (let i = 0; i <= 20; i++) g.lineTo(x - 3.5 + i * .35, y - Math.sin(i / 20 * Math.PI * 2) * a);
    g.lineJoin = 'miter'; if (b.wave === 1) [[-3.6, a], [-1.8, -a - .3], [0, a], [1.8, -a - .3], [3.6, a]].forEach(p => g.lineTo(x + p[0], y + p[1]));
    if (b.wave === 2) [[-3.5, a], [0, -a], [0, a], [3.5, -a], [3.5, a]].forEach(p => g.lineTo(x + p[0], y + p[1]));
    if (b.wave === 3) [[-3.5, a], [-3.5, -a], [0, -a], [0, a], [3.5, a], [3.5, -a]].forEach(p => g.lineTo(x + p[0], y + p[1])); g.stroke(); }
  g.font = '600 2.5px Inter, Helvetica, Arial, sans-serif'; for (const s of STEP_BUTTONS) if (s.i % 4 === 0) spaced(g, String(s.i + 1), s.u, s.v - 6.6, .1); spaced(g, 'RUN', PLAY_BUTTON.u, PLAY_BUTTON.v - 6.6, .3);
  g.textAlign = 'left'; g.font = '800 5.4px Inter, Helvetica, Arial, sans-serif'; spaced(g, 'SONORA', -154, -45.6, .5); g.font = '500 5.4px Inter, Helvetica, Arial, sans-serif'; g.fillStyle = '#a8605a'; spaced(g, '01', -121.5, -45.6, .3);
  return tex(c);
}
/** Copper traces and pads for the top of a circuit board. */
export function board(seed: number, w: number, h: number) {
  const S = 5, [c, g] = canvas(w * S, h * S), r = rng(seed); g.scale(S, S); g.fillStyle = '#1d4032'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 190; i++) { let x = Math.round(r() * w), y = Math.round(r() * h), d = Math.floor(r() * 4) * 2; g.strokeStyle = r() < .8 ? '#2c5b46' : '#356a50'; g.lineWidth = r() < .15 ? 1.1 : .42; const n = r() < .5 ? 3 : 1, L = [0, 1, 2].map(() => 4 + r() * 26), t = r() < .5 ? 1 : 7;
    for (let k = 0; k < n; k++) { let px = x + (d % 4 === 0 ? 0 : k * 1.1), py = y + (d % 4 === 0 ? k * 1.1 : 0), q = d; g.beginPath(); g.moveTo(px, py); for (const l of L) { px += Math.cos(q * Math.PI / 4) * l; py += Math.sin(q * Math.PI / 4) * l; g.lineTo(px, py); q += t; } g.stroke(); dot(px, py); } }
  function dot(x: number, y: number) { g.fillStyle = '#c99b5c'; g.beginPath(); g.arc(x, y, .75, 0, 7); g.fill(); g.fillStyle = '#16241c'; g.beginPath(); g.arc(x, y, .35, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) dot(r() * w, r() * h); g.strokeStyle = '#d9d6c4'; g.lineWidth = .3; g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = '#d9d6c4'; g.font = '600 3px Inter, Arial, sans-serif'; g.fillText('SONORA-01', 6, h - 5); return tex(c);
}
export function contactShadow() {
  const [c, g] = canvas(512, 384); g.filter = 'blur(22px)'; g.fillStyle = 'rgba(70,28,16,.62)'; g.fillRect(74, 74, 364, 236); g.filter = 'blur(7px)'; g.fillStyle = 'rgba(50,20,12,.5)'; g.fillRect(84, 88, 344, 208); return tex(c);
}
