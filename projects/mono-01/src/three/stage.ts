/** Loads MONO-01 and poses every part: assembled, driven by the simulation, taken apart, laid out, or picked up. */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import spec from '../../model/parts.json';
import { Palette } from './look.ts';
import { decals } from './decals.ts';
import { studioEnv } from '../../../shared/studio/env.ts';
import { backdrop, Beam, Dust, glow } from '../../../shared/studio/air.ts';
import { Floor } from '../../../shared/studio/floor.ts';
import { Post } from '../../../shared/studio/post.ts';
import { loadOpenness, type PerMaterial } from '../../../shared/studio/surface.ts';

const D = spec.dimensions, R = D.tireOD / 2000; export type Info = (typeof spec.parts)[number]; export const PARTS = spec.parts;
export interface View { az: number; el: number; hw: number; hh: number; t: [number, number, number]; /** Blur away from the target, as a close-up lens gives. */ blur?: number }
/** Framing: `hw` and `hh` are the half width and height, in metres, that must stay in view. */
export const VIEWS: Record<string, View> = {
  hero: { az: .70, el: .13, hw: .44, hh: .47, t: [0, .34, 0] }, front: { az: 0, el: .05, hw: .44, hh: .45, t: [0, .34, 0] }, side: { az: 1.571, el: .03, hw: .42, hh: .46, t: [0, .34, 0] },
  shock: { az: 1.12, el: .10, hw: .17, hh: .215, t: [.09, .37, 0], blur: .05 }, body: { az: .80, el: .20, hw: 1.06, hh: .76, t: [.05, .66, 0] }, battery: { az: 1.08, el: .14, hw: .62, hh: .46, t: [.60, .52, 0] },
  power: { az: .58, el: .50, hw: .30, hh: .27, t: [0, 1.0, .02] }, motor: { az: .92, el: .16, hw: .46, hh: .38, t: [.08, .46, 0] }, all: { az: .62, el: .30, hw: 1.22, hh: .92, t: [.03, .62, 0] },
  grid: { az: 0, el: .06, hw: 1, hh: .62, t: [0, .6, 0] }, ride: { az: 1.18, el: .10, hw: .66, hh: .72, t: [0, .60, .06] },
};
interface Part { info: Info; g: T.Group; home: T.Vector3; out: { v: T.Vector3; a: number; b: number }[]; meshes: T.Mesh[]; c: T.Vector3; r: number; spin: boolean; wheel: boolean; morph: T.Mesh[]; dim: number; pick: number; slot: number; twin: boolean; face: T.Quaternion }
const ease = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10), damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt), mm = (x: number, y: number, z: number) => new T.Vector3(x / 1000, z / 1000, -y / 1000);
const FLAT = /^(tray|controller|heatsink|deck|imu|pedal|mount)/, HEAD = /^(headlight|taillight|handle)/;
/** Parts with so many edges that a line drawing of them turns solid white. */
const DENSE = /^(windings|stator|magnets|cells|cover|bearing|shaft|rim)/;
/** Turns the studio so a soft light sits behind the camera when parts are laid out. */
const TRAY_TURN = Math.PI;
export interface Pose { pitch: number; x: number; travel: number; heave: number; lean: number; rider: number; brake: number }
export interface Opts { host: HTMLElement; model: string; reduced?: boolean; light?: boolean; onSelect?: (id: string | null) => void }
export class Stage {
  readonly renderer: T.WebGLRenderer; readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(24, 1, .05, 40); readonly parts = new Map<string, Part>(); readonly pal = new Palette();
  explode = 0; explodeTo = 0; grid = 0; gridTo = 0; power = 0; powerTo = 0; blueprint = 0; blueprintTo = 0; fold = 0; foldTo = 0; selected: string | null = null; view: View = VIEWS.hero; pose: Pose = { pitch: 0, x: 0, travel: 0, heave: 0, lean: 0, rider: 0, brake: 0 }; focus: Set<string> | null = null; /** Groups taken out of the picture so they do not block what matters. */ gone: Set<string> | null = null; marks = 0; marksTo = 0; bumps: { x: number; h: number; len: number }[] = [];
  /** Pixels that text covers on each side, so the machine is centred in what is left. */ pad = { l: 0, r: 0, t: 0, b: 0 }; cols = 8; rows = 4; spin = 0; spinning = false; draws = 0; tris = 0; frames = 0; onFrame?: () => void;
  private o: Opts; private cur = { az: .7, el: .13, d: 4, x: 0, y: .34, z: 0, l: 0, r: 0, t: 0, b: 0 }; user = { az: 0, el: 0 }; private userTo = { az: 0, el: 0 }; private turn = { x: 0, y: 0 }; private turnTo = { x: 0, y: 0 }; private pickNow = 0; private key: T.DirectionalLight; private rims: T.DirectionalLight[] = []; private spot: T.SpotLight; private beam: Beam; private dust = new Dust(); private post: Post; private flare: T.Sprite; private tailGlow: T.Sprite; private lamp = new T.Group(); private floor: Floor; private aperture = 0;  private front = new T.DirectionalLight(0xe6f0ff, 0); private chassis = new T.Object3D(); private rider = new T.Group(); private bumpMesh: T.Mesh; private back = backdrop(); private running = false; private last = 0; private dirty = 4; private slow = 0; private dpr: number; private snap = true; private ro: ResizeObserver; private ray = new T.Raycaster();
  constructor(o: Opts) {
    this.o = o; const r = this.renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); this.dpr = Math.min(devicePixelRatio, 1.6); r.setPixelRatio(this.dpr); r.toneMapping = T.AgXToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false; r.domElement.className = 'mono-canvas'; o.host.append(r.domElement);
    this.post = new Post(r, { ao: !o.light }); this.focusBlur = !o.light; this.post.exposure = 1.7; this.scene.environment = studioEnv(r, undefined, o.light ? 256 : 512); this.scene.environmentIntensity = 0; this.scene.add(this.back);
    const k = this.key = new T.DirectionalLight(0xdcebff, 0); k.position.set(1.9, 3.0, .9); k.castShadow = true; k.shadow.mapSize.setScalar(o.light ? 1024 : 2048); k.shadow.radius = 4; k.shadow.bias = -.0003; k.shadow.normalBias = .004; Object.assign(k.shadow.camera, { left: -.75, right: .75, top: .75, bottom: -.75, near: .5, far: 7 }); k.target.position.set(0, .35, 0); this.scene.add(k, k.target, this.front, this.front.target);
    for (const [x, y, z, c, i] of [[-2.4, 1.3, -1.9, 0x86bcff, 2.2], [2.6, 1.5, -2.2, 0xa8d0ff, 1.7]] as const) { const l = new T.DirectionalLight(c, i); l.userData.i = i; l.position.set(x, y, z); this.scene.add(l); this.rims.push(l); }
    this.spot = new T.SpotLight(0xdcecff, 0, 7, .42, .8, 1.4); this.spot.target.position.set(0, -.55, 3); this.beam = new Beam(3.2, .05, .82, 0xc4defa, this.pal.u.tA.value); this.beam.mesh.rotation.x = .15; this.flare = glow(0xd8e9ff); this.flare.scale.setScalar(.5); this.flare.position.z = .03; this.tailGlow = glow(0xff2a14); this.tailGlow.scale.setScalar(.30); this.tailGlow.position.z = -.37; this.lamp.add(this.spot, this.spot.target, this.beam.mesh, this.flare, this.tailGlow); this.lamp.position.copy(mm(0, -172, 350)); this.chassis.add(this.lamp); this.scene.add(this.chassis, this.dust.points);
    this.floor = new Floor(this.pal.u); this.floor.enableMirror(!o.light); this.scene.add(this.floor.mesh);
    // The rider is a stand-in: a rod from the pedals to their centre of mass.
    const rm = new T.MeshBasicMaterial({ color: 0xffa25e, transparent: true, opacity: 0, depthWrite: false }), rod = new T.Mesh(new T.CylinderGeometry(.0035, .0035, .93, 8).translate(0, .465, 0), rm), ball = new T.Mesh(new T.SphereGeometry(.030, 24, 16).translate(0, .93, 0), rm), ring = new T.Mesh(new T.TorusGeometry(.052, .0028, 8, 48).rotateY(Math.PI / 2).translate(0, .93, 0), rm); this.rider.add(rod, ball, ring); this.scene.add(this.rider);
    const bg = new T.CylinderGeometry(1, 1, 1.2, 40, 1, false, 0, Math.PI).rotateZ(Math.PI / 2); this.bumpMesh = new T.Mesh(bg, new T.MeshStandardMaterial({ color: 0x2c4a6b, metalness: .6, roughness: .5 })); this.bumpMesh.visible = false; this.scene.add(this.bumpMesh);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(o.host);
  }
  static async create(o: Opts) { const s = new Stage(o); try { await s.load(); } catch (e) { s.dispose(); throw e; } s.bind(); s.resize(); return s; }
  private async load() {
    const w = globalThis as any, l = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), gltf = w.MONO_GLB ? await l.parseAsync(await w.MONO_GLB(), '') : await l.loadAsync(this.o.model); const src = gltf.scene.getObjectByName('mono_01')!; let slot = 0; const slots = new Map<string, number>();
    for (const info of PARTS) {
      const n = src.getObjectByName(info.id)!, g = new T.Group(); g.name = info.id; const sg = info.id.endsWith('_l') ? 1 : -1, pivot = info.id.startsWith('pedal') ? mm(124 * sg, 0, -70) : new T.Vector3(); n.updateMatrix(); const meshes: T.Mesh[] = [], morph: T.Mesh[] = [], box = new T.Box3();
      const list: T.Mesh[] = []; n.traverse(c => { if (c instanceof T.Mesh) list.push(c); });
      for (const m of list) {
        const name = (m.material as T.Material).name; m.position.copy(n.position); m.scale.copy(n.scale); m.quaternion.copy(n.quaternion); const mo = !!m.geometry.morphAttributes.position;
        if (!mo) { const ng = new T.BufferGeometry(), p = m.geometry.attributes.position, q = m.geometry.attributes.normal, a = new Float32Array(p.count * 3), b = new Int8Array(q.count * 4), v = new T.Vector3(); m.updateMatrix(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).sub(pivot).toArray(a, i * 3); v.fromBufferAttribute(q, i).normalize().multiplyScalar(127).toArray(b, i * 4); } ng.setAttribute('position', new T.BufferAttribute(a, 3)); ng.setAttribute('normal', new T.BufferAttribute(b, 4, true)); ng.setIndex(m.geometry.index); m.geometry = ng; m.position.set(0, 0, 0); m.scale.set(1, 1, 1); } else morph.push(m);
        m.material = this.pal.get(name, info.id, pivot.clone().add(m.position), mo ? m.scale.clone() : null); m.castShadow = name !== 'lens' && name !== 'lamp'; m.receiveShadow = true; m.userData.id = info.id; g.add(m); meshes.push(m); m.updateMatrix(); m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrix)); if (name === 'lens') m.renderOrder = 3;
      }
      const base = info.id.replace(/_(l|r|f[lr]|r[lr])$/, (_, s) => s.length === 2 ? '_' + s[0] : ''), twin = slots.has(base); if (!twin) slots.set(base, slot++); const c = box.getCenter(new T.Vector3());
      const e = FLAT.test(info.id) ? new T.Euler(.95, -.5, 0) : HEAD.test(info.id) ? new T.Euler(.22, info.id === 'taillight' ? Math.PI - .5 : -.55, 0) : info.id.startsWith('fender') ? new T.Euler(.3, -.8, 0) : new T.Euler(.12, -1.02, 0);
      this.parts.set(info.id, { info, g, home: pivot, out: info.out.map(([x, y, z, a, b]) => ({ v: mm(x, y, z), a, b })), meshes, c, r: box.getSize(new T.Vector3()).length() / 2, spin: /^(tire|rim|magnets|cover)/.test(info.id), wheel: info.group === 'motor' || info.group === 'wheel' || /^(carriage|shaft)/.test(info.id), morph, dim: 1, pick: 0, slot: slots.get(base)!, twin, face: new T.Quaternion().setFromEuler(e) }); this.scene.add(g);
    }
    for (const { id, mesh } of decals(this.pal.u, i => this.parts.get(i)?.meshes, i => this.parts.get(i)!.home)) { const p = this.parts.get(id)!; mesh.userData.id = id; p.meshes.push(mesh); p.g.add(mesh); ((mesh.material as T.Material).userData.sh as PerMaterial).home.value.copy(p.home); }
    this.slots = slot; try { const b = w.MONO_AO ? await w.MONO_AO() : await (await fetch(this.o.model.replace(/\.glb$/, '.ao'))).arrayBuffer(), op = await loadOpenness(b), u = this.pal.u; u.tO.value = op.tex; u.oMin.value = op.min; u.oSize.value = op.size; this.baked = 1; } catch { /* the machine still draws, just with less shading in its gaps */ }
  }
  slots = 0; private baked = 0;
  /** One part per grid cell. Left and right twins share a cell. */
  get cells() { return [...this.parts.values()].filter(p => !p.twin).map(p => p.info); }
  touch(n = 3) { this.dirty = Math.max(this.dirty, n); }
  setView(v: View) { if (this.view !== v) { this.view = v; this.userTo.az = this.userTo.el = 0; this.touch(); } }
  select(id: string | null) { if (id === this.selected) return; this.selected = id; this.turnTo.x = this.turnTo.y = 0; this.turn.x = this.turn.y = 0; this.o.onSelect?.(id); this.touch(); }
  resize() { const { clientWidth: w, clientHeight: h } = this.o.host; if (!w || !h) return; this.renderer.setSize(w, h, false); this.post.resize(w * this.dpr, h * this.dpr); this.camera.aspect = w / h; this.touch(4); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.touch(4); const loop = (t: number) => { if (!this.running) return; requestAnimationFrame(loop); const raw = t - this.last; this.last = t; this.tick(Math.min(.05, raw / 1000), raw); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  onTick?: (dt: number) => boolean | void;
  tick(dt: number, raw = 16) {
    const live = this.onTick?.(dt); if (this.step(dt) || live || this.spinning || this.grid > .5 && !this.o.reduced) this.touch(2); if (this.dirty <= 0) return; this.dirty--; this.render(); this.onFrame?.();
    // A device that cannot keep up gets a smaller picture first, then loses corner shading and focus blur, reflections and shadows in turn. One very long gap is only a paused tab; two in a row are a device far too slow for this.
    const far = raw >= 250; this.slow = raw <= 26 ? Math.max(0, this.slow - 2) : this.slow + (!far ? 1 : this.stalled ? 21 : 0); this.stalled = far; if (this.slow > 40) { this.slow = 0; this.lighten(); }
  }
  private stalled = false; private focusBlur = true;
  private lighten() {
    if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .5); this.renderer.setPixelRatio(this.dpr); this.resize(); }
    else if (this.post.ao) { this.post.ao = false; this.focusBlur = false; } else if (this.floor.u.mirror.value) this.floor.enableMirror(false); else if (this.key.castShadow) this.key.castShadow = false;
    else if (this.dpr > .6) { this.dpr = .6; this.renderer.setPixelRatio(this.dpr); this.resize(); }
  }
  private time = 0;
  step(dt: number) {
    let mv = false; const inst = this.snap || !!this.o.reduced, go = (a: number, b: number, k: number, e = .0004) => { if (a === b) return b; const v = inst ? b : damp(a, b, k, dt); mv = true; return Math.abs(v - b) < e ? b : v; }; if (!this.o.reduced) this.time += dt;
    this.explode = go(this.explode, this.explodeTo, 6, .0002); this.grid = go(this.grid, this.gridTo, 5); this.power = go(this.power, this.powerTo, 3.2, .002); this.blueprint = go(this.blueprint, this.blueprintTo, 7, .004); this.fold = go(this.fold, this.foldTo, 5); this.marks = go(this.marks, this.marksTo, 4); this.pickNow = go(this.pickNow, this.selected ? 1 : 0, 6);
    for (const p of this.parts.values()) { const sel = this.selected === p.info.id; p.pick = go(p.pick, sel ? 1 : 0, 6); p.dim = go(p.dim, this.selected ? (sel ? 1 : .10) : this.gone?.has(p.info.group) ? 0 : this.focus && !this.focus.has(p.info.group) ? .16 : this.blueprintTo && DENSE.test(p.info.id) ? .22 : 1, 6, .004); for (const m of p.meshes) ((m.material as T.Material).userData.sh as PerMaterial).dim.value = p.dim; }
    const v = this.view, c = this.cur; this.aperture = go(this.aperture, (v.blur ?? 0) * (this.selected ? 0 : 1), 3); const u = this.user, k = 3.6; u.az = go(u.az, this.userTo.az, 9); u.el = go(u.el, this.userTo.el, 9); this.turn.x = go(this.turn.x, this.turnTo.x, 10); this.turn.y = go(this.turn.y, this.turnTo.y, 10); c.az = go(c.az, v.az, k); c.el = go(c.el, v.el, k); c.x = go(c.x, v.t[0], k); c.y = go(c.y, v.t[1], k); c.z = go(c.z, v.t[2], k); for (const q of ['l', 'r', 't', 'b'] as const) c[q] = go(c[q], this.pad[q], 5, .3);
    const { clientWidth: w, clientHeight: h } = this.o.host, f = Math.tan(this.camera.fov * Math.PI / 360), fw = Math.max(.25, 1 - (this.pad.l + this.pad.r) / w), fh = Math.max(.25, 1 - (this.pad.t + this.pad.b) / h); c.d = go(c.d, Math.max(v.hh / f / fh, v.hw / (f * this.camera.aspect * fw)), k, .0008);
    if (this.spinning && !inst) this.spin = (this.spin + dt * .22) % (Math.PI * 2); else this.spin = go(this.spin > Math.PI ? this.spin - Math.PI * 2 : this.spin, 0, 3); this.snap = false; return mv;
  }
  jump() { this.snap = true; this.step(0); this.touch(4); }
  private place() {
    const e = this.explode, gr = this.grid, P = this.pose, k = 1 - ease(e * 6), ch = this.chassis; ch.rotation.set(P.pitch * k, this.spin * (1 - gr), 0, 'YXZ'); ch.position.set(0, R + P.heave * k + ease(e / .5) * .28, 0); ch.updateMatrixWorld();
    const cam = this.camera, f = Math.tan(cam.fov * Math.PI / 360), { clientWidth: w, clientHeight: h } = this.o.host, gd = 2.6, H = 2 * f * gd, W = H * cam.aspect, x0 = -W / 2 + this.cur.l / w * W, x1 = W / 2 - this.cur.r / w * W, y1 = H / 2 - this.cur.t / h * H, y0 = -H / 2 + this.cur.b / h * H, cw = (x1 - x0) / this.cols, chh = (y1 - y0) / this.rows, cell = Math.min(cw, chh);
    const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), t = P.travel / 1000 * k;
    for (const p of this.parts.values()) {
      a.copy(p.home); if (p.wheel) a.y += t; for (const o of p.out) a.addScaledVector(o.v, ease((e - o.a) / (o.b - o.a))); q.identity(); if (p.spin) q.setFromAxisAngle(X, P.x / R * k - P.pitch * k); if (p.info.id.startsWith('pedal')) q.setFromAxisAngle(Z, this.fold * D.pedalFoldDeg * Math.PI / 180 * (p.info.id.endsWith('_l') ? 1 : -1)); for (const m of p.morph) m.morphTargetInfluences![0] = t * 1000 / 60;
      a.applyMatrix4(ch.matrixWorld); qa.copy(ch.quaternion).multiply(q); let s = 1;
      if (gr > 0) { // to its own cell, facing the camera, scaled so small parts can be seen
        const col = p.slot % this.cols, row = Math.floor(p.slot / this.cols), gs = cell * .40 / p.r ** .72 * .34 ** -.28 , late = ease(gr * 1.5 - .5 * (p.slot / this.slots)); qb.copy(cam.quaternion).multiply(q.setFromAxisAngle(b.set(0, 1, 0), Math.sin(this.time * .5 + p.slot * .7) * .16)).multiply(p.face); const sc = Math.min(gs, cell * .46 / p.r); b.copy(p.c).multiplyScalar(-sc).applyQuaternion(qb); b.add(new T.Vector3(x0 + (col + .5) * cw + (p.twin ? cell * .09 : 0), y1 - (row + .46) * chh + (p.twin ? cell * .05 : 0), -gd - (p.twin ? .18 : 0)).applyMatrix4(cam.matrixWorld)); a.lerp(b, late); qa.slerp(qb, late); s = T.MathUtils.lerp(1, sc, late);
      }
      if (p.pick > 0) { // picked up: brought to the front, and dragging turns it
        const pk = ease(p.pick), d = 1.5, HH = 2 * f * d, WW = HH * cam.aspect, fx = (this.cur.l - this.cur.r) / 2 / w * WW, fy = (this.cur.b - this.cur.t) / 2 / h * HH, room = Math.min(WW * (1 - (this.cur.l + this.cur.r) / w), HH * (1 - (this.cur.t + this.cur.b) / h)), sc = room * .44 / p.r; qb.copy(cam.quaternion).multiply(q.setFromEuler(new T.Euler(this.turn.y, this.turn.x + this.time * .12, 0))).multiply(p.face); b.copy(p.c).multiplyScalar(-sc).applyQuaternion(qb).add(new T.Vector3(fx, fy, -d).applyMatrix4(cam.matrixWorld)); a.lerp(b, pk); qa.slerp(qb, pk); s = T.MathUtils.lerp(s, sc, pk);
      }
      p.g.position.copy(a); p.g.quaternion.copy(qa); p.g.scale.setScalar(s); p.g.visible = p.dim > .015; for (const m of p.meshes) if (/^(lens|decal)$/.test((m.material as T.Material).name)) m.visible = this.blueprint < .3;
    }
  }
  render() {
    if (!this.parts.size) return; const c = this.cur, r = this.renderer, cam = this.camera, az = c.az + this.user.az * (1 - this.grid), el = Math.min(1.45, Math.max(-.02, c.el + this.user.el * (1 - this.grid))), { clientWidth: w, clientHeight: h } = this.o.host;
    cam.position.set(c.x + Math.sin(az) * Math.cos(el) * c.d, Math.max(.03, c.y + Math.sin(el) * c.d), c.z + Math.cos(az) * Math.cos(el) * c.d); cam.lookAt(c.x, c.y, c.z); cam.updateMatrixWorld(); const g = this.grid; cam.setViewOffset(w, h, -(c.l - c.r) / 2 * (1 - g) * (1 - this.pickNow), (c.b - c.t) / 2 * (1 - g) * (1 - this.pickNow), w, h); cam.updateProjectionMatrix(); this.place();
    const pw = this.power, e = this.explode, bp = this.blueprint, near = Math.max(g, ease(this.pickNow)); this.front.intensity = .8 * near; this.front.position.set(-.5, .7, 1).applyQuaternion(cam.quaternion); this.scene.environmentRotation.y = near * TRAY_TURN; this.scene.environmentIntensity = (.16 + .84 * pw) * (.95 - .15 * near); this.pal.u.occ.value = this.baked * (1 - ease(e * 5)) * (1 - g) * (1 - bp) * (1 - ease(this.pickNow)); this.key.intensity = .5 * pw; for (const l of this.rims) l.intensity = l.userData.i * (.42 + .58 * pw); this.pal.blueprint(bp < .02 ? 0 : bp); const lit = pw * pw * (1 - ease(e * 4)); this.pal.light(pw, (.3 + .7 * this.pose.brake) * pw); this.spot.intensity = 2.2 * lit * (1 - bp); this.beam.u.k.value = .8 * lit * (1 - bp); this.beam.u.t.value = this.time; this.beam.mesh.visible = lit > .01; this.flare.material.color.setRGB(5, 5.8, 6.6); this.flare.material.opacity = lit * (.10 + .9 * Math.max(0, Math.cos(az - this.spin) * Math.cos(el)) ** 3) * (1 - bp); this.tailGlow.material.opacity = (.10 + .75 * this.pose.brake) * lit; this.lamp.visible = lit > .005;
    const bk = (this.back.material as T.ShaderMaterial).uniforms; bk.a.value = w / h; bk.o.value.set(.5 + (c.l - c.r) / 2 / w * (1 - g), .53); bk.k.value = .35 + .65 * pw; const f = this.floor.u, fk = (1 - ease(e * 4)) * (1 - g) * (1 - bp * .7); f.k.value = fk; f.marks.value = this.marks * pw; f.travel.value = this.pose.x % 1000; f.touch.value = 1 - ease(e * 3); this.floor.mesh.visible = fk > .01; this.rider.visible = this.pose.rider > .01; if (this.rider.visible) { this.rider.position.set(0, R + this.pose.heave, 0); this.rider.rotation.x = this.pose.pitch + this.pose.lean; for (const m of this.rider.children) ((m as T.Mesh).material as T.Material).opacity = .9 * this.pose.rider; }
    const bm = this.bumps.at(-1), dz = bm ? bm.x + bm.len / 2 - this.pose.x : 99; this.bumpMesh.visible = !!bm && Math.abs(dz) < 3 && this.marks > .1; if (bm && this.bumpMesh.visible) { this.bumpMesh.position.set(0, 0, dz); this.bumpMesh.scale.set(1, bm.h, bm.len / 2); }
    const du = this.dust.u; du.t.value = this.time * 8; du.k.value = pw * (1 - bp) * .5; du.px.value = this.post.target.height / (2 * Math.tan(cam.fov * Math.PI / 360)); this.lamp.getWorldPosition(du.from.value); du.dir.value.set(0, -.149, .989).transformDirection(this.chassis.matrixWorld); du.c.value.setRGB(.75, .87, 1).multiplyScalar(.25 + .75 * lit);
    const p = this.post; p.time = this.time; p.aoPower = 1 - bp; p.aoRadius = .02 + .035 * Math.min(1, c.d / 2); p.aperture = !this.focusBlur ? 0 : this.aperture * (1 - bp) * (1 - g); p.depth = .13; p.focus = c.d - (this.view === VIEWS.shock ? .02 : .1);
    r.shadowMap.enabled = true; r.info.reset(); this.floor.reflect(r, this.scene, cam, [this.lamp, this.rider, this.back, this.dust.points]); r.setRenderTarget(p.target); r.render(this.scene, cam); this.floor.after(); this.draws = r.info.render.calls; this.tris = r.info.render.triangles; p.finish(cam); this.frames++;
  }
  hit(x: number, y: number) { const b = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1), this.camera); const h = this.ray.intersectObjects([...this.parts.values()].map(p => p.g), true)[0]; return h ? h.object.userData.id as string : null; }
  private bind() {
    const el = this.renderer.domElement; let d: { x: number; y: number; m: number; touch: boolean } | null = null; const pickable = () => this.explode > .35 || this.grid > .3;
    el.addEventListener('pointerdown', e => { if (!e.button) d = { x: e.clientX, y: e.clientY, m: 0, touch: e.pointerType !== 'mouse' }; });
    addEventListener('pointermove', e => { if (!d) { if (e.target === el && e.pointerType === 'mouse') el.style.cursor = pickable() && this.hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m += Math.hypot(dx, dy); d.x = e.clientX; d.y = e.clientY; if (this.selected) { this.turnTo.x += dx * .009; if (!d.touch) this.turnTo.y = Math.max(-1.2, Math.min(1.2, this.turnTo.y + dy * .007)); } else { this.userTo.az -= dx * .006; if (!d.touch) this.userTo.el = Math.max(-.6, Math.min(1.1, this.userTo.el + dy * .005)); } this.touch(); });
    addEventListener('pointerup', e => { if (d && d.m < 7 && e.target === el && pickable()) { const id = this.hit(e.clientX, e.clientY); this.select(id && id !== this.selected ? id : null); } d = null; }); addEventListener('pointercancel', () => { d = null; });
  }
  /** Page position of a point on the machine (mm, model axes), for labels. */
  project(x: number, y: number, z: number) { const v = mm(x, y, z).applyMatrix4(this.chassis.matrixWorld).project(this.camera), b = this.o.host; return [(v.x + 1) / 2 * b.clientWidth, (1 - v.y) / 2 * b.clientHeight] as const; }
  /** Page position and size of a grid cell. */
  cellRect(i: number) { const { clientWidth: w, clientHeight: h } = this.o.host, W = (w - this.pad.l - this.pad.r) / this.cols, H = (h - this.pad.t - this.pad.b) / this.rows; return { x: this.pad.l + (i % this.cols) * W, y: this.pad.t + Math.floor(i / this.cols) * H, w: W, h: H }; }
  dispose() { this.stop(); this.post.dispose(); this.ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
