import * as T from 'three';
import { D, KNOBS, PLAY_BUTTON, SOCKETS, STEP_BUTTONS, USB_X, WAVE_BUTTONS } from '../model/spec.ts';
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
function rng(seed: number) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
const tex = (c: HTMLCanvasElement, srgb = true, repeat = false) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };

const spaced = (g: CanvasRenderingContext2D, s: string, x: number, y: number, sp: number) => { g.letterSpacing = `${sp}px`; g.fillText(s, x + sp / 2, y); };
export function deckPrint() {
  const S = 6, w = D.width - 6, h = D.deckDepth - 4, [c, g] = canvas(w * S, h * S); g.scale(S, S); g.translate(w / 2, h / 2); g.textAlign = 'center'; g.fillStyle = g.strokeStyle = '#dfe8f2';
  g.font = '600 3.1px "Hanken Grotesk", Helvetica, Arial, sans-serif';
  for (const k of KNOBS) { spaced(g, k.label, k.u, k.v + k.r + 6.2, .35); }
  g.lineWidth = .5; g.lineJoin = 'round';
  for (const b of WAVE_BUTTONS) { const x = b.u - 13.2, y = b.v, a = 2; g.beginPath(); // waveform icon beside each button
    if (b.wave === 0) for (let i = 0; i <= 20; i++) g.lineTo(x - 3.5 + i * .35, y - Math.sin(i / 20 * Math.PI * 2) * a);
    g.lineJoin = 'miter'; if (b.wave === 1) [[-3.6, a], [-1.8, -a - .3], [0, a], [1.8, -a - .3], [3.6, a]].forEach(p => g.lineTo(x + p[0], y + p[1]));
    if (b.wave === 2) [[-3.5, a], [0, -a], [0, a], [3.5, -a], [3.5, a]].forEach(p => g.lineTo(x + p[0], y + p[1]));
    if (b.wave === 3) [[-3.5, a], [-3.5, -a], [0, -a], [0, a], [3.5, a], [3.5, -a]].forEach(p => g.lineTo(x + p[0], y + p[1])); g.stroke(); }
  g.font = '600 2.5px "Hanken Grotesk", Helvetica, Arial, sans-serif'; for (const s of STEP_BUTTONS) if (s.i % 4 === 0) spaced(g, String(s.i + 1), s.u, s.v - 6.6, .1); spaced(g, 'RUN', PLAY_BUTTON.u, PLAY_BUTTON.v - 6.6, .3);
  g.textAlign = 'left'; g.font = '800 5.4px "Hanken Grotesk", Helvetica, Arial, sans-serif'; spaced(g, 'SONORA', -154, -45.6, .5); g.font = '500 5.4px "Hanken Grotesk", Helvetica, Arial, sans-serif'; g.fillStyle = '#ffa25e'; spaced(g, '01', -121.5, -45.6, .3);
  return tex(c);
}
/** Copper traces and pads for the top of a circuit board. */
export function board(seed: number, w: number, h: number) {
  const S = 5, [c, g] = canvas(w * S, h * S), r = rng(seed); g.scale(S, S); g.fillStyle = '#0b2a47'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 190; i++) { let x = Math.round(r() * w), y = Math.round(r() * h), d = Math.floor(r() * 4) * 2; g.strokeStyle = r() < .8 ? '#113a5c' : '#17486f'; g.lineWidth = r() < .15 ? 1.1 : .42; const n = r() < .5 ? 3 : 1, L = [0, 1, 2].map(() => 4 + r() * 26), t = r() < .5 ? 1 : 7;
    for (let k = 0; k < n; k++) { let px = x + (d % 4 === 0 ? 0 : k * 1.1), py = y + (d % 4 === 0 ? k * 1.1 : 0), q = d; g.beginPath(); g.moveTo(px, py); for (const l of L) { px += Math.cos(q * Math.PI / 4) * l; py += Math.sin(q * Math.PI / 4) * l; g.lineTo(px, py); q += t; } g.stroke(); dot(px, py); } }
  function dot(x: number, y: number) { g.fillStyle = '#d9a65c'; g.beginPath(); g.arc(x, y, .75, 0, 7); g.fill(); g.fillStyle = '#071522'; g.beginPath(); g.arc(x, y, .35, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) dot(r() * w, r() * h); g.strokeStyle = '#d5e0ea'; g.lineWidth = .3; g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = '#d5e0ea'; g.font = '600 3px "Hanken Grotesk", Arial, sans-serif'; g.fillText('SONORA-01', 6, h - 5); return tex(c);
}
/** Soft dark shape under the case, where it blocks light from the floor. Only the alpha is used. */
export function contactShadow() {
  const [c, g] = canvas(512, 384); g.filter = 'blur(24px)'; g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(68, 70, 376, 244); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(74, 78, 364, 228); return tex(c);
}
export function rearPrint() {
  const S = 5, [c, g] = canvas(320 * S, 40 * S); g.scale(S, S); g.translate(160, 20); g.textAlign = 'center'; g.fillStyle = '#dfe8f2'; g.font = '600 3px "Hanken Grotesk", Arial, sans-serif';
  // The plate faces backward, so the picture runs from right to left.
  for (const j of SOCKETS) spaced(g, j.label, -j.x, -5, .3); spaced(g, 'USB-C 5 V', -USB_X, -5, .3); g.textAlign = 'left'; g.font = '600 5px "Hanken Grotesk", Arial, sans-serif'; spaced(g, 'SONORA-01', 92, 3, .5); g.font = '400 2.6px "Hanken Grotesk", Arial, sans-serif'; g.fillText('Concept model', 92, 8); return tex(c);
}
