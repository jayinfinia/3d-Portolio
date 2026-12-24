/** Builds public/models/sonora-01.glb from the master dimensions. Run: npm run model */
import { writeFileSync, mkdirSync } from 'node:fs';
import * as T from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals as creased } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { D, DECK_SCREWS, KEYS, KNOBS, LAMPS, PLAY_BUTTON, SOCKETS, STEP_BUTTONS, USB_X, WAVE_BUTTONS, lampAngle, lampRadius } from '../src/model/spec.ts';
import { PARTS } from '../src/model/parts.ts';

(globalThis as any).FileReader ??= class { result: any; onloadend?: () => void; async readAsArrayBuffer(b: Blob) { this.result = await b.arrayBuffer(); this.onloadend?.(); } };

/** Only names travel in the file. The page gives each one its color and finish in src/three/look.ts. Roughness differs only so that identical materials are not merged. */
const names_ = ['frame', 'alu', 'cap', 'copperCap', 'deck', 'blue', 'graphite', 'knob', 'keyWhite', 'keyBlack', 'button', 'buttonAlt', 'steel', 'chrome', 'copper', 'gold', 'rubber', 'felt', 'pcb', 'boardTop', 'chip', 'silicone', 'white', 'cable', 'cone', 'film', 'glass', 'pipe', 'print', 'printRear', 'screen'] as const;
const M = Object.fromEntries(names_.map((n, i) => [n, Object.assign(new T.MeshStandardMaterial({ roughness: (i + 1) / 40 }), { name: n })])) as Record<(typeof names_)[number], T.MeshStandardMaterial>;
type Mat = keyof typeof M; type G = T.BufferGeometry; type Bit = [Mat, G];
/** Smooths bevels but keeps large flat faces perfectly flat, so thin triangles around holes do not shade as dents. */
function toCreasedNormals(geo: G, angle: number) {
  const g = creased(geo, angle), p = g.attributes.position, n = g.attributes.normal, [a, b, c, f] = [0, 1, 2, 3].map(() => new T.Vector3());
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); f.subVectors(b, a).cross(c.sub(a)).normalize(); if (Math.max(Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)) > .9995) for (let k = 0; k < 3; k++) n.setXYZ(i + k, f.x, f.y, f.z); }
  return g;
}
const KEEP_UV = new Set<Mat>(['screen', 'print', 'printRear', 'boardTop']);
const at = (g: G, x = 0, y = 0, z = 0) => g.translate(x, y, z);
const box = (w: number, h: number, d: number, r = .6, x = 0, y = 0, z = 0, seg = 2) => at(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), x, y, z);
const cyl = (r: number, h: number, x = 0, y = 0, z = 0, n = 24) => at(new T.CylinderGeometry(r, r, h, n), x, y, z);
/** Revolves a profile. Reversed profiles are flipped so faces always point outward. */
const lathe = (p: [number, number][], n = 40) => { const area = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0); if (area < 0) p = [...p].reverse(); return latheRaw(p, n); };
const latheRaw = (p: [number, number][], n: number) => toCreasedNormals(new T.LatheGeometry(p.map(q => new T.Vector2(...q)), n), .55);
/** A flat plate in the XZ plane with its top at y = 0. Outline points are [x, z]. */
function plate(shape: T.Shape, t: number, bevel: number, curve = 10) {
  const g = new T.ExtrudeGeometry(shape, { depth: t - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: curve });
  return toCreasedNormals(g.rotateX(-Math.PI / 2).translate(0, -(t - bevel), 0), .6);
}
const poly = (pts: [number, number][]) => new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z)));
function rrect(w: number, d: number, r: number, x = 0, z = 0, C: any = T.Shape) {
  const s = new C(), a = x - w / 2, b = -z - d / 2; r = Math.min(r, w / 2, d / 2);
  s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.absarc(a + w - r, b + r, r, -Math.PI / 2, 0); s.lineTo(a + w, b + d - r); s.absarc(a + w - r, b + d - r, r, 0, Math.PI / 2);
  s.lineTo(a + r, b + d); s.absarc(a + r, b + d - r, r, Math.PI / 2, Math.PI); s.lineTo(a, b + r); s.absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5); return s;
}
const hole = (r: number, x: number, z: number) => { const p = new T.Path(); p.absarc(x, -z, r, 0, Math.PI * 2, true); return p; };
function roundPoly(pts: [number, number][], r: number) {
  const s = new T.Shape(), n = pts.length, v = pts.map(p => new T.Vector2(...p));
  v.forEach((p, i) => { const a = v[(i + n - 1) % n], b = v[(i + 1) % n]; const q = Math.min(r, p.distanceTo(a) / 2.2, p.distanceTo(b) / 2.2);
    const s1 = p.clone().add(a.clone().sub(p).setLength(q)), s2 = p.clone().add(b.clone().sub(p).setLength(q)); i ? s.lineTo(s1.x, s1.y) : s.moveTo(s1.x, s1.y); s.quadraticCurveTo(p.x, p.y, s2.x, s2.y); });
  s.closePath(); return s;
}
/** A cap screw with a real hexagon socket. Its axis is Y, the head sits on y = 0. */
function screw(r: number, h = r * .62, hex = r * .52): G {
  const s = new T.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); const q = new T.Path(); for (let i = 0; i <= 6; i++) { const a = -i / 6 * Math.PI * 2; i ? q.lineTo(Math.cos(a) * hex, Math.sin(a) * hex) : q.moveTo(hex, 0); } s.holes.push(q);
  return mergeGeometries([plate(s, h, Math.min(.35, h * .3), 9).translate(0, h, 0), new T.CircleGeometry(hex * 1.05, 6).toNonIndexed().rotateX(-Math.PI / 2).translate(0, h * .22, 0)])!;
}
/** Mirroring reverses triangle order; this puts it back. */
function flip(g: G) { for (const t of Object.values(g.attributes) as T.BufferAttribute[]) for (let i = 0; i < t.count; i += 3) for (let k = 0; k < t.itemSize; k++) { const q = t.getComponent(i + 1, k); t.setComponent(i + 1, k, t.getComponent(i + 2, k)); t.setComponent(i + 2, k, q); } }
const root = new T.Group(); root.name = 'sonora_01'; const MM = .001; let tris = 0; const solid: Float32Array[] = [];
/** Adds a named part. Its origin is the animation pivot. Deck parts are tilted here, so every node stays unrotated. */
function part(id: string, pos: [number, number, number], rotX: number, bits: Bit[]) {
  const info = PARTS[id]; if (!info) throw new Error('No parts-list entry for ' + id);
  const g = new T.Group(); g.name = id; g.position.set(...pos).multiplyScalar(MM);
  g.userData = { id, name: info.name, group: info.group, explode: info.explode.map(v => v * MM), stage: info.stage };
  const by = new Map<Mat, G[]>();
  for (const [m, geo] of bits) { let q = geo.index ? geo.toNonIndexed() : geo; if (!KEEP_UV.has(m)) q.deleteAttribute('uv'); by.set(m, [...(by.get(m) ?? []), q]); }
  for (const [m, list] of by) { const geo = mergeGeometries(list)!; geo.rotateX(rotX).scale(MM, MM, MM); if (!/^(print|glass|screen)/.test(m)) { const w = geo.clone().translate(pos[0] * MM, pos[1] * MM, pos[2] * MM); solid.push(new Float32Array(w.attributes.position.array)); } tris += geo.attributes.position.count / 3; const mesh = new T.Mesh(geo, M[m]); mesh.name = `${id}__${m}`; g.add(mesh); }
  root.add(g);
}
const O: [number, number, number] = [0, 0, 0];

// --- Enclosure -------------------------------------------------------------------------------------------------
{ const s = rrect(D.width - .6, 211, 3); for (let i = -4; i <= 4; i++) s.holes.push(rrect(3, 40 - Math.abs(i) * 5, 1.5, -115 + i * 7, -58, T.Path));
  const st: Bit[] = [-60, 50, 160].flatMap(x => [-96, -20].map(z => ['gold', cyl(2.4, 8.7, x, 6.85, z, 6)] as Bit));
  part('base_plate', O, 0, [['graphite', plate(s, 2.5, .5).translate(0, 2.5, 0)], ['graphite', box(1.4, 18, 205, .5, -165.6, 11, 0)], ['graphite', box(1.4, 18, 205, .5, 165.6, 11, 0)], ...st]); }
part('feet', O, 0, [-140, 140].flatMap(x => [-88, 88].map(z => ['rubber', at(lathe([[0, -4], [6.2, -4], [7, -3.2], [7, 0], [0, 0]], 28), x, 0, z)] as Bit)));
// Side cheeks: a milled aluminium frame around an anodized blue inset, with a shadow gap between them.
const cheekPts: [number, number][] = [[-108.5, .4], [108.5, .4], [108.5, 24], [101, 31], [17, 34.5], [6, 38], [-105, 54], [-108.5, 52]];
const insetPts: [number, number][] = [[-101.5, 7], [101.5, 7], [101.5, 20.5], [98, 24.4], [15.4, 27.9], [3.6, 31.6], [-101.5, 46.6]];
const grow = (pts: [number, number][], d: number): [number, number][] => { const c = [-10, 22]; return pts.map(([x, y]) => [x + Math.sign(x - c[0]) * d, y + Math.sign(y - c[1]) * d]); };
const side = (sh: T.Shape, depth: number, b: number, seg = 3) => toCreasedNormals(new T.ExtrudeGeometry(sh, { depth: depth - 2 * b, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: seg, curveSegments: 9 }).translate(0, 0, b).rotateY(-Math.PI / 2), .5);
const CHEEK_BOLTS: [number, number][] = [[-105, 8], [-105, 45], [-50, 42.9], [60, 29.4], [105, 21], [105, 8], [20, 3.7], [-45, 3.7]];
for (const [name, dir] of [['left', -1], ['right', 1]] as const) {
  // Built with the outer face toward -X, then turned around for the right side.
  const ring = roundPoly(cheekPts, 6), h = roundPoly(grow(insetPts, .55), 5); ring.holes.push(new T.Path(h.getPoints(9).reverse()));
  const bits: Bit[] = [['frame', side(ring, 6.4, 1.5, 4).translate(6.4 - 10, 0, 0)], ['frame', side(roundPoly(cheekPts, 6), 4, .5, 1).translate(0, 0, 0)], ['blue', side(roundPoly(insetPts, 4.6), 5, .7).translate(5 - 9.1, 0, 0)]];
  for (let i = 0; i < 9; i++) bits.push(['graphite', box(.5, 15, 2.2, .24, -9.15, 24, -78 + i * 5.2)]);
  for (const [, g] of bits) if (dir > 0) { g.scale(-1, 1, 1); flip(g); }
  part(`cheek_${name}`, [dir * 167.4, 0, 0], 0, bits);
  part(`bolts_${name}`, O, 0, CHEEK_BOLTS.map(([z, y]) => ['steel', at(screw(2.15, 1.5).rotateZ(-dir * Math.PI / 2), dir * 177.3, y, z)] as Bit));
}
part('front_panel', [0, 0, 105.8], 0, [['blue', box(D.width - .6, 18, 2.4, .8, 0, 11.9, 0, 3)], ['frame', box(D.width - .6, 1.6, 2.9, .5, 0, 4.6, .1)], ['copper', box(30, 3, .9, .4, -146, 12.4, 1.2, 3)], ...[-161, -60, 60, 161].map(x => ['steel', at(screw(1.7, 1).rotateX(Math.PI / 2), x, 17.4, 1.1)] as Bit)]);
const JX = SOCKETS;
{ const s = rrect(D.width - .6, 46, 1.2, 0, -26); for (const j of JX) s.holes.push(hole(j.r, j.x, -19)); s.holes.push(rrect(10, 4.2, 2, -8, -17, T.Path));
  const g = plate(s, 2.4, .5).rotateX(Math.PI / 2).rotateZ(0); // stand it up: top face points forward
  g.rotateY(Math.PI).scale(-1, 1, 1); flip(g);
  const rings: Bit[] = JX.map(j => ['steel', at(lathe([[j.r - .4, 0], [j.r + 1.8, 0], [j.r + 2.2, .5], [j.r + 2.2, 1.6], [j.r - .4, 1.6], [j.r - .4, 0]], 6).rotateX(-Math.PI / 2), j.x, 19, -1.2)]);
  g.computeBoundingBox(); const b = g.boundingBox!; g.translate(0, 3 - b.min.y, -b.min.z - 1.2); part('rear_panel', [0, 0, -105.9], 0, [['graphite', g], ['printRear', new T.PlaneGeometry(320, 40).rotateY(Math.PI).translate(0, 26, -1.26)], ...rings]); }
part('rear_screws', O, 0, [-158, -52, 146].flatMap(x => [8, 44].map(y => ['steel', at(screw(2.4, 1.4).rotateX(-Math.PI / 2), x, y, -107.1)] as Bit)));
part('trim_bar', O, 0, [['frame', box(D.width - .6, 6.6, 4.4, 1.1, 0, 32.2, 10.4, 4)], ['felt', box(D.width - 2, 1.6, 2, .5, 0, 28.9, 12)]]);

// --- Control deck, all authored flat then tilted by the part's own rotation -------------------------------------
const tilt = D.deckTilt, C = D.deckCenter;
const onDeck = (u: number, v: number, h = 0): [number, number, number] => [C[0] + u, C[1] - v * Math.sin(tilt) + h * Math.cos(tilt), C[2] + v * Math.cos(tilt) + h * Math.sin(tilt)];
{ const s = rrect(D.width - .8, D.deckDepth, 1.2);
  s.holes.push(rrect(D.screenW + 6, D.screenH + 6, 3, D.screenU, D.screenV, T.Path));
  for (const k of KNOBS) s.holes.push(hole(3.8, k.u, k.v));
  for (const b of [...STEP_BUTTONS, PLAY_BUTTON]) s.holes.push(rrect(15.2, 9.2, 2, b.u, b.v, T.Path));
  for (const b of WAVE_BUTTONS) s.holes.push(rrect(15.2, 9.2, 2, b.u, b.v, T.Path));
  for (const [u, v] of DECK_SCREWS) s.holes.push(hole(2.9, u, v));
  const lamp = lathe([[0, .28], [.45, .22], [.66, 0], [.66, -.5], [0, -.5]], 10);
  part('deck_panel', onDeck(0, 0), tilt, [['deck', plate(s, D.deckT, .55)], ...DECK_SCREWS.flatMap(([u, v]) => [['chip', at(new T.CylinderGeometry(3, 3, .3, 20), u, -1.7, v)], ['steel', at(screw(2.45, 1.4), u, -1.5, v)]] as Bit[]), ['pipe', mergeGeometries(KNOBS.flatMap(k => Array.from({ length: LAMPS }, (_, i) => at(lamp.clone(), k.u + Math.cos(lampAngle(i)) * lampRadius(k.r), 0, k.v + Math.sin(lampAngle(i)) * lampRadius(k.r)))))!]]);
  part('deck_print', onDeck(0, 0, .06), tilt, [['print', new T.PlaneGeometry(D.width - 6, D.deckDepth - 4).rotateX(-Math.PI / 2)]]); }
{ const fr = rrect(D.screenW + 12, D.screenH + 5.6, 3); fr.holes.push(rrect(D.screenW + .4, D.screenH + .4, 1.6, 0, 0, T.Path)); const tabs = [-1, 1].flatMap(a => [-1, 1].map(b => [a * 51.3, b * 22.4])); for (const [x, z] of tabs) fr.holes.push(hole(1.6, x, z));
  part('display_glass', onDeck(D.screenU, D.screenV, 1.1), tilt, [['frame', plate(fr, 2, .35)], ...tabs.map(([x, z]) => ['steel', at(screw(1.5, .9), x, -1.2, z)] as Bit), ['glass', box(D.screenW + 2, .8, D.screenH + 2, .2, 0, -1, 0, 1)]]);
  part('screen', onDeck(D.screenU, D.screenV, -1.9), tilt, [['screen', new T.PlaneGeometry(D.screenW, D.screenH).rotateX(-Math.PI / 2)]]);
  part('display_module', onDeck(D.screenU, D.screenV, -2.2), tilt, [['chip', box(D.screenW + 3, 1.6, D.screenH + 3, .4, 0, -1, 0)], ['pcb', box(D.screenW + 5, 1.4, D.screenH + 5, .3, 0, -2.6, 0)], ['chip', box(14, 1.2, 5, .2, 12, -3.9, 4)], ['white', box(24, 1.6, 4, .3, -18, -4, 20)]]); }
const flute = (r: number, n: number, d: number) => { const s = new T.Shape(); for (let i = 0; i < n * 8; i++) { const a = i / (n * 8) * Math.PI * 2, q = r - d * Math.pow(.5 + .5 * Math.cos(a * n), 3); i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); } s.closePath(); return s; };
const knurl = (r: number, n: number, d: number) => { const s = new T.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, q = r - d * [1, .35, 0, .35][i % 4]; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); } s.closePath(); return s; };
for (const k of KNOBS) { const r = k.r, big = r > 10, h = 13.4, c = r - 1.9;
  part(k.id, onDeck(k.u, k.v, .4), tilt, [
    ['alu', lathe([[0, 0], [r + .9, 0], [r + 1.2, .3], [r + 1.2, 1.3], [r + .7, 1.8], [0, 1.8]], 56)],
    ['knob', lathe([[0, 1.6], [r - .8, 1.6], [r - .8, 3.2], [0, 3.2]], 48)],
    ['knob', plate(knurl(r, big ? 60 : 48, .5), 8, .5, 1).translate(0, 10.6, 0)],
    ['knob', lathe([[0, 10], [r - .55, 10], [r - .3, 10.9], [r - .5, 12.2], [r - 1.3, h - .35], [c + .15, h - .2], [c + .05, h - .8], [0, h - .8]], 56)],
    [big ? 'copperCap' : 'cap', lathe([[0, h - .9], [c - .15, h - .9], [c - .15, h - .1], [c - .45, h + .2], [c - 1.1, h + .12], [c * .5, h - .12], [0, h - .2]], 56)],
    [big ? 'cap' : 'copperCap', box(1, .5, r * .5, .22, 0, h + .12, -r * .52)], ['white', box(.9, 8.2, .7, .3, 0, 6.6, -r + .12)]]); }
const button = (body: Mat): Bit[] => [[body, box(14.2, 4.8, 8.2, 1.2, 0, -.1, 0, 4)], ['pipe', box(7.6, .7, 1.25, .3, 0, 2.2, -1.9, 2)]];
for (const b of [...STEP_BUTTONS, PLAY_BUTTON]) part(b.id, onDeck(b.u, b.v, 0), tilt, button(b.id === 'play' || (b as any).i % 4 === 0 ? 'buttonAlt' : 'button'));
for (const b of WAVE_BUTTONS) part(b.id, onDeck(b.u, b.v, 0), tilt, button('button'));

// --- Control board ----------------------------------------------------------------------------------------------
const H = -13.5;
part('control_board', onDeck(0, -4, H), tilt, [['pcb', plate(rrect(318, 96, 3), 1.6, .2)], ['boardTop', new T.PlaneGeometry(316, 94).rotateX(-Math.PI / 2).translate(0, .05, 0)], ['chip', box(10, 1.4, 6, .2, -60, .7, 26)], ['chip', box(10, 1.4, 6, .2, 92, .7, 24)], ['white', box(26, 2.6, 5, .4, 60, -2.9, 38)], ...[-152, 0, 152].flatMap(x => [-44, 44].map(z => ['steel', at(screw(2.2, 1.3), x, .05, z)] as Bit)), ...KNOBS.flatMap(k => [-1, 1].map(q => ['chip', new T.BoxGeometry(1.6, .8, .9).translate(k.u + q * 10, .5, k.v + 6)] as Bit)), ...Array.from({ length: 24 }, (_, i) => ['steel', new T.BoxGeometry(.5, .5, 1.2).translate(48.5 + i, -1.5, 40.8)] as Bit)]);
part('pots', onDeck(0, 0, H), tilt, KNOBS.flatMap(k => [['steel', box(13, 6.4, 13, .7, k.u, 3.3, k.v)], ['pcb', box(13.6, 1, 15.5, .2, k.u, .6, k.v)], ['alu', cyl(3, 17, k.u, 12, k.v, 28)], ['chrome', cyl(5.4, 1.9, k.u, 9.6, k.v, 6)], ['steel', cyl(6.2, .5, k.u, 8.5, k.v, 28)], ...[-4, 0, 4].map(x => ['steel', box(1.1, 3.4, .5, .1, k.u + x, .6, k.v + 8.2, 1)] as Bit)] as Bit[]));
part('switches', onDeck(0, 0, H), tilt, [...STEP_BUTTONS, PLAY_BUTTON, ...WAVE_BUTTONS].flatMap(b => [['chip', box(7, 3.6, 7, .3, b.u, 1.9, b.v)], ['chrome', box(6.8, .3, 6.8, .1, b.u, 3.85, b.v, 1)], ['silicone', cyl(1.9, 7, b.u, 7, b.v, 18)], ...[-1, 1].flatMap(x => [-1, 1].map(z => ['steel', new T.BoxGeometry(1.4, .3, .8).translate(b.u + x * 4.1, .3, b.v + z * 2.4)] as Bit))] as Bit[]));
{ const pts = [[-20, 14.4], [-17.4, 15.4], [-16.6, 17.4], [-18, 19.4], [-20.4, 20.8], [-20.6, 22.4], [-19, 23.6]].map(([z, y]) => new T.Vector3(0, y, z)); const wires: Bit[] = [];
  for (let i = 0; i < 24; i++) wires.push([i ? 'cable' : 'copper', new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(48.5 + i, p.y, p.z))), 22, .52, 6).toNonIndexed()]);
  part('ribbon', O, 0, [...wires, ['chip', box(28, 3, 4.6, .4, 60, 23.4, -19)]]); }

// --- Keybed -----------------------------------------------------------------------------------------------------
part('key_frame', O, 0, [['steel', plate((() => { const s = rrect(326, 92, 3, 0, 54); for (let i = 0; i < 9; i++) s.holes.push(rrect(26, 26, 4, -140 + i * 35, 36, T.Path)); return s; })(), 1.5, .3).translate(0, 7.5, 0)], ['steel', cyl(1.6, 328, 0, 0, 0, 16).rotateZ(Math.PI / 2).translate(0, 15, 4)], ['steel', box(328, 8, 1.6, .4, 0, 10.6, 8)]]);
part('key_contacts', O, 0, [['pcb', plate(rrect(322, 34, 2, 0, 78), 1.6, .2).translate(0, 9.6, 0)], ['gold', mergeGeometries(KEYS.flatMap(k => [70, 76].map(z => cyl(1.6, .2, k.x, 9.65, k.black ? z - 5 : z, 12))))!], ['white', box(20, 2.4, 4.4, .3, 130, 10.7, 91)]]);
part('contact_domes', O, 0, [['silicone', plate(rrect(320, 24, 2, 0, 71), 1, .2).translate(0, 10.8, 0)], ...KEYS.map(k => ['silicone', at(lathe([[3.6, 0], [3, 1.6], [2.4, 2.4], [2.2, 4], [0, 4]], 16), k.x, 10.7, k.black ? 68 : 73)] as Bit)]);
const blacks = KEYS.filter(k => k.black);
for (const k of KEYS) { const p: [number, number, number] = [k.x, D.keyPivotY, D.keyPivotZ];
  if (k.black) { const z0 = 13.6, z1 = D.blackFrontZ; const prof = roundPoly([[z0, 20.5], [z1, 20.5], [z1, 29], [z1 - 5, D.blackTop - .4], [z0, D.blackTop]], 2.2);
    const g = new T.ExtrudeGeometry(prof, { depth: D.blackW - 2.6, bevelEnabled: true, bevelSize: 1.3, bevelOffset: -1.3, bevelThickness: 1.3, bevelSegments: 5, curveSegments: 7 }).translate(0, 0, 1.3).rotateY(-Math.PI / 2).translate(D.blackW / 2, 0, 0);
    part(k.id, p, 0, [['keyBlack', toCreasedNormals(g, .6).translate(0, -p[1], -p[2])], ['keyBlack', box(7, 5, 16, .5, 0, 23.4 - p[1], 7 - p[2])]]);
  } else { const w = (D.whitePitch - D.whiteGap) / 2; let l = -w, r = w; const cut = D.blackW / 2 + .9, zc = D.blackFrontZ + 1.3;
    for (const b of blacks) { const d = b.x - k.x; if (d < 0 && d > -20) l = Math.max(l, d + cut); if (d > 0 && d < 20) r = Math.min(r, d - cut); }
    const pts: [number, number][] = [[-w, D.keyFrontZ], [w, D.keyFrontZ]]; r < w ? pts.push([w, zc], [r, zc], [r, 0]) : pts.push([w, 0]); l > -w ? pts.push([l, 0], [l, zc], [-w, zc]) : pts.push([-w, 0]);
    part(k.id, p, 0, [['keyWhite', plate(poly(pts), D.keyBody, .8).translate(0, D.keyTop - p[1], -p[2])]]); } }

// --- Main board -------------------------------------------------------------------------------------------------
const Y = 12.8, ic = (w: number, d: number, h: number, x: number, z: number, pins = 0): Bit[] => { const b: Bit[] = [['chip', box(w, h, d, .3, x, Y + h / 2 + .3, z, 1)]];
  for (let i = 0; i < pins; i++) for (const s of [-1, 1]) { const o = (i - (pins - 1) / 2) * (w - 1.2) / pins; b.push(['steel', new T.BoxGeometry(.45, .3, 1.6).translate(x + o, Y + .25, z + s * (d / 2 + .6))]); if (w === d) b.push(['steel', new T.BoxGeometry(1.6, .3, .45).translate(x + s * (w / 2 + .6), Y + .25, z + o)]); } b.push(['white', cyl(.5, .1, x - w / 2 + 1.6, Y + h + .32, z + d / 2 - 1.6, 10)]); return b; };
{ const s = rrect(230, 84, 3, 50, -58); for (const x of [-60, 50, 160]) for (const z of [-96, -20]) s.holes.push(hole(1.6, x, z));
  part('main_board', O, 0, [...[-60, 50, 160].flatMap(x => [-96, -20].map(z => ['steel', at(screw(2.3, 1.4), x, Y + .05, z)] as Bit)), ['pcb', plate(s, 1.6, .2).translate(0, Y, 0)], ['boardTop', new T.PlaneGeometry(228, 82).rotateX(-Math.PI / 2).translate(50, Y + .05, -58)], ['white', box(26, 2.4, 5, .4, 60, Y + 1.2, -21)]]); }
part('soc', O, 0, [...ic(18, 18, 1.5, 34, -52, 16)]);
part('memory', O, 0, [...ic(11, 8, 1.2, 62, -46, 9), ...ic(8, 6, 1.4, 62, -60, 4)]);
part('crystal', O, 0, [['steel', box(10, 3.4, 4.4, 1.6, 12, Y + 1.9, -40, 3)]]);
part('codec', O, 0, ic(9, 9, 1.2, 96, -66, 8));
part('opamps', O, 0, [...ic(8, 5, 1.6, 124, -72, 4), ...ic(8, 5, 1.6, 124, -58, 4)]);
{ const bits: Bit[] = [['chip', at(new T.TorusGeometry(5.6, 2.7, 12, 32).rotateX(Math.PI / 2), -36, Y + 3, -76)]];
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; bits.push(['copper', new T.TorusGeometry(3.05, .58, 8, 16).translate(5.6, 0, 0).rotateY(a).translate(-36, Y + 3.2, -76)]); }
  bits.push(...ic(6, 6, 1.1, -16, -78, 5), ...ic(5, 4, 1.1, -16, -66, 3)); part('power', O, 0, bits); }
part('capacitors', O, 0, [...([[-54, -62], [-42, -58], [-30, -58]] as const).flatMap(([x, z]) => [['blue', at(lathe([[3.4, 8.7], [3.6, 8.6], [4.2, 8.1], [4.2, 1.4], [3.9, 1.1], [4.2, .8], [4.2, 0], [3.4, 0]], 28), x, Y, z)], ['alu', at(lathe([[0, 8.45], [3.5, 8.45], [3.5, 7], [0, 7]], 28), x, Y, z)], ...[0, 1, 2].map(i => ['chip', new T.BoxGeometry(6, .08, .35).rotateY(i * Math.PI / 3 + .3).translate(x, Y + 8.47, z)] as Bit), ['chip', box(9, 1, 9, .3, x, Y + .5, z)]] as Bit[]), ...[140, 146.5, 153].map(x => ['film', box(4.6, 7, 11, .8, x, Y + 3.6, -62, 3)] as Bit)]);
{ let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; const a: G[] = [], b: G[] = [];
  for (const [cx, cz, n, rw, rd] of [[34, -52, 26, 17, 15], [62, -53, 10, 12, 13], [96, -66, 16, 11, 11], [124, -65, 14, 11, 13], [-16, -72, 12, 11, 12], [140, -36, 14, 14, 9], [-30, -34, 16, 22, 8]]) for (let i = 0; i < n; i++) { const side = i % 4, t = Math.floor(i / 4) / (n / 4) * 2 - .8; const x = cx + (side < 2 ? t * rw : (side === 2 ? -rw : rw)), z = cz + (side < 2 ? (side ? -rd : rd) : t * rd); const r = side < 2 || rnd() < .2; a.push(new T.BoxGeometry(r ? 1 : 1.2, .9, r ? 1.2 : 1).translate(x, Y + .5, z)); for (const s of [-1, 1]) b.push(new T.BoxGeometry(r ? 1 : .4, .92, r ? .4 : 1).translate(x + (r ? 0 : s * .75), Y + .5, z + (r ? s * .75 : 0))); }
  part('passives', O, 0, [['chip', mergeGeometries(a)!], ['steel', mergeGeometries(b)!]]); }
part('jacks', O, 0, [...JX.flatMap(j => { const big = j.r > 5; return [['chip', box(big ? 17 : 11, big ? 13 : 9, big ? 24 : 15, .8, j.x, 19.4, big ? -91 : -95.5)], ['steel', at(lathe([[j.r - 1.4, 0], [j.r - .3, 0], [j.r - .3, 4.6], [j.r - 1.4, 4.6], [j.r - 1.4, 0]], 24).rotateX(-Math.PI / 2), j.x, 19, -103)]] as Bit[]; }), ['steel', box(9, 3.4, 9, 1.4, USB_X, 17, -102.6, 3)], ['chip', box(9, 3, 7, .4, USB_X, 14.2, -98)]]);
part('speaker', [-115, 3.2, -58], 0, [['steel', lathe([[33, 0], [33.5, .4], [33.5, 2], [31, 2.6], [22, 11], [22, 12], [0, 12]], 48)], ['cone', lathe([[31.4, 1.6], [30.6, .5], [29, .1], [27.4, .6], [26.6, 1.6], [22, 3], [16, 4.8], [9, 7], [8.8, 6.6], [6, 5.3], [0, 4.6]], 56)], ...[0, 1, 2, 3].map(i => ['steel', at(screw(1.9, 1.2).rotateX(Math.PI), Math.cos(i * Math.PI / 2 + .785) * 32.3, -.02, Math.sin(i * Math.PI / 2 + .785) * 32.3)] as Bit), ...Array.from({ length: 6 }, (_, i) => ['steel', box(2.4, 1, 13, .3, 0, 0, 0, 1).rotateX(.7).translate(0, 7.2, 27).rotateY(i * Math.PI / 3)] as Bit), ['chip', lathe([[0, 19], [19, 19], [20, 18.2], [20, 12], [0, 12]], 40)], ['copper', lathe([[14.4, 12.2], [21.3, 12.2], [21.3, 14.6], [14.4, 14.6]], 40)]]);

for (const id in PARTS) if (!root.getObjectByName(id)) throw new Error('Part never built: ' + id);
const raw = await new Promise<ArrayBuffer>((ok, no) => new GLTFExporter().parse(root, r => ok(r as ArrayBuffer), no, { binary: true, onlyVisible: false }));
await MeshoptEncoder.ready;
const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(raw));
await doc.transform(weld(), dedup(), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14 }));
const out = await io.writeBinary(doc); mkdirSync('public/models', { recursive: true }); writeFileSync('public/models/sonora-01.glb', out);
console.log(`${Object.keys(PARTS).length} parts, ${root.children.reduce((n, c) => n + c.children.length, 0)} meshes, ${Math.round(tris)} triangles, ${(out.length / 1024).toFixed(0)} KB (raw ${(raw.byteLength / 1048576).toFixed(1)} MB)`);
const names = doc.getRoot().listNodes().map(n => n.getName()); for (const id in PARTS) if (!names.includes(id)) throw new Error('Lost in export: ' + id);
// Triangles of the assembled instrument, for tools/bake-ao.py.
mkdirSync('projects/sonora-01/tools/out', { recursive: true }); writeFileSync('projects/sonora-01/tools/out/solid.f32', Buffer.concat(solid.map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
