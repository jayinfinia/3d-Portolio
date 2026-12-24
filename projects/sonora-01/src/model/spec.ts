/** Master dimensions in millimetres. X right, Y up, Z toward the player. Everything else derives from these. */
export const D = {
  width: 334, frontZ: 107, backZ: -107, cheek: 10,
  whites: 15, whitePitch: 22, whiteGap: 0.9, keyTop: 28, keyBody: 10.5, keyFrontZ: 103.6, keyPivotZ: 2, keyPivotY: 22, keyTravelDeg: 2.7,
  blackW: 11.6, blackTop: 36, blackFrontZ: 66,
  deckDepth: 113, deckCenter: [0, 42, -48] as [number, number, number], deckTilt: Math.atan(16 / 112), deckT: 2.5,
  screenW: 96, screenH: 50, screenU: -103, screenV: -15,
};
export const FIRST_NOTE = 48; // C3
export const KEY_COUNT = 25;
const BLACK_SHIFT: Record<number, number> = { 1: -1.6, 3: 1.6, 6: -2.2, 8: 0, 10: 2.2 };
export interface KeySpec { id: string; note: number; black: boolean; x: number }
export const KEYS: KeySpec[] = (() => {
  const out: KeySpec[] = []; let w = 0;
  const left = -(D.whites * D.whitePitch) / 2;
  for (let i = 0; i < KEY_COUNT; i++) {
    const pc = i % 12, black = pc in BLACK_SHIFT, id = `key_${String(i).padStart(2, '0')}`;
    if (black) out.push({ id, note: FIRST_NOTE + i, black, x: left + w * D.whitePitch + BLACK_SHIFT[pc] });
    else { out.push({ id, note: FIRST_NOTE + i, black, x: left + (w + 0.5) * D.whitePitch }); w++; }
  }
  return out;
})();
/** Physical knobs. u and v are positions on the sloped control deck: right and toward the player. */
export const KNOBS = [
  { id: 'knob_cutoff', param: 'cutoff', label: 'CUTOFF', u: 4, v: -30, r: 12 },
  { id: 'knob_reso', param: 'reso', label: 'RESONANCE', u: 40, v: -30, r: 9.5 },
  { id: 'knob_lfo', param: 'lfoDepth', label: 'LFO', u: 75, v: -30, r: 9.5 },
  { id: 'knob_detune', param: 'detune', label: 'DETUNE', u: 110, v: -30, r: 9.5 },
  { id: 'knob_volume', param: 'volume', label: 'VOLUME', u: 145, v: -30, r: 9.5 },
  { id: 'knob_attack', param: 'attack', label: 'ATTACK', u: 4, v: 9, r: 9.5 },
  { id: 'knob_decay', param: 'decay', label: 'DECAY', u: 40, v: 9, r: 9.5 },
  { id: 'knob_sustain', param: 'sustain', label: 'SUSTAIN', u: 75, v: 9, r: 9.5 },
  { id: 'knob_release', param: 'release', label: 'RELEASE', u: 110, v: 9, r: 9.5 },
  { id: 'knob_space', param: 'space', label: 'REVERB', u: 145, v: 9, r: 9.5 },
] as const;
export const WAVE_BUTTONS = [0, 1, 2, 3].map(i => ({ id: `wave_${i}`, wave: i, u: -30, v: -34.5 + i * 14 }));
export const PLAY_BUTTON = { id: 'play', u: -152, v: 40 };
export const STEP_BUTTONS = Array.from({ length: 16 }, (_, i) => ({ id: `step_${String(i).padStart(2, '0')}`, i, u: -132 + i * 18.9, v: 40 }));
/** Lamps around each knob: eleven light pipes over the 270 degree travel. */
export const LAMPS = 11; export const lampAngle = (i: number) => (-135 + i * 27 - 90) * Math.PI / 180; export const lampRadius = (r: number) => r + 3.1;
/** Panel screws on the control deck, clear of every control. */
export const DECK_SCREWS: [number, number][] = [[-162, -51.5], [-49.5, -51.8], [22, -51.8], [92, -51.8], [162, -51.5], [-162, 51.5], [-36, 51.8], [92, 51.8], [162, 51.5]];
/** Rear sockets: position, hole radius and printed label. */
export const SOCKETS = [{ x: 62, r: 5.4, label: 'PHONES' }, { x: 88, r: 5.4, label: 'RIGHT' }, { x: 114, r: 5.4, label: 'LEFT' }, { x: 24, r: 3.6, label: 'MIDI' }]; export const USB_X = -8;
