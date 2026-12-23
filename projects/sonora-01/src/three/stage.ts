import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Engine } from '../audio/engine.ts';
import { D, KEYS, KNOBS, PLAY_BUTTON, STEP_BUTTONS, WAVE_BUTTONS } from '../model/spec.ts';
import { fromNorm, toNorm, PARAMS, type ParamId } from '../params.ts';
import { Display } from './display.ts';
import * as X from './textures.ts';

const S = 10; // glTF is in metres; the scene uses decimetres
export interface View { az: number; el: number; hw: number; hh: number; t: [number, number, number] }
export const VIEWS = {
  hero: { az: -.46, el: .6, hw: 2.3, hh: 1.45, t: [0, .12, .05] }, play: { az: 0, el: .98, hw: 1.88, hh: 1.2, t: [0, .2, .04] },
  keys: { az: 0, el: .9, hw: .86, hh: 1, t: [0, .25, .42] }, panel: { az: 0, el: 1.05, hw: .98, hh: .9, t: [.74, .4, -.5] }, apart: { az: -.62, el: .42, hw: 2.7, hh: 2.35, t: [.1, 1.2, .1] },
} satisfies Record<string, View>;
interface Part { id: string; node: T.Object3D; home: T.Vector3; quat: T.Quaternion; explode: T.Vector3; stage: [number, number]; meshes: T.Mesh[]; press: number; pressTo: number }
const ease = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10);
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);

export interface StageOpts { engine: Engine; model: string; host: HTMLElement; view?: View; spin?: boolean; onSelect?: (id: string | null) => void; onTouch?: () => void; reduced?: boolean }
export class Stage {
  readonly renderer: T.WebGLRenderer; readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(26, 1, .5, 60); readonly display: Display; readonly parts = new Map<string, Part>();
  explode = 0; explodeTo = 0; selected: string | null = null; view: View; spin = 0; spinning: boolean; frames = 0; onFrame?: () => void; /** Moves the picture up and right by this many pixels, to make room for text. */ pxShift = 0; pxRight = 0; private sx = 0; private sy = 0;
  private o: StageOpts; private e: Engine; private root = new T.Group(); private sun: T.DirectionalLight; private blob!: T.Mesh; private cur = { az: 0, el: 0, d: 14, x: 0, y: 0, z: 0 }; private user = { az: 0, el: 0 }; private userTo = { az: 0, el: 0 };
  private ray = new T.Raycaster(); private ptr = new Map<number, { kind: string; id?: string; note?: number; x: number; y: number; n: number; moved: number }>(); private dirty = 3; private last = 0; private running = false; private hot: string | null = null; private lit = new Map<string, T.MeshStandardMaterial>(); private slow = 0; private dpr: number; private snap = true; private shadowDirty = true; private ro: ResizeObserver;
  private constructor(o: StageOpts) {
    this.o = o; this.e = o.engine; this.view = o.view ?? VIEWS.hero; this.spinning = !!o.spin && !o.reduced; this.display = new Display(o.engine);
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); this.dpr = Math.min(devicePixelRatio, 2); r.setPixelRatio(this.dpr); r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.domElement.className = 'stage-canvas'; o.host.append(r.domElement);
    this.scene.environment = studio(r); this.scene.environmentIntensity = .82; this.scene.add(this.root);
    const s = this.sun = new T.DirectionalLight(0xfff3e8, 2.0); s.position.set(-3.6, 6.4, 2.6); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 5; s.shadow.bias = -.0004; s.shadow.normalBias = .012; Object.assign(s.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 }); this.scene.add(s, s.target);
    const fl = new T.Mesh(new T.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: 0x5a2414, opacity: .2 })); fl.position.y = -.041; fl.receiveShadow = true; this.scene.add(fl);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(o.host);
  }
  static async create(o: StageOpts) { const s = new Stage(o); try { await s.load(); } catch (e) { s.dispose(); throw e; } s.bind(); s.resize(); return s; }
  private async load() {
    await document.fonts?.load('600 20px Inter').catch(() => {});
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(this.o.model); const src = gltf.scene.getObjectByName('sonora_01')!; src.scale.setScalar(S); this.root.add(src);
    const wood = X.walnut(), br = X.brushed(), print = X.deckPrint(), seen = new Set<T.Material>();
    src.traverse(m => { if (!(m instanceof T.Mesh)) return; const k = m.material as T.MeshStandardMaterial; m.castShadow = m.receiveShadow = true; if (k.name === 'print' || k.name === 'glass' || k.name === 'screen') m.castShadow = false;
      if (k.name === 'boardTop') { const main = m.name.startsWith('main'); m.material = Object.assign(k.clone(), { map: X.board(main ? 3 : 8, main ? 228 : 316, main ? 82 : 94) }); (m.material as T.MeshStandardMaterial).color.set(0xffffff); return; }
      if (seen.has(k)) return; seen.add(k);
      if (k.name === 'walnut') { k.map = wood; k.color.set(0xffffff); } if (k.name === 'alu') { k.roughnessMap = br; k.roughness = .62; } if (k.name === 'print') { k.map = print; k.polygonOffset = true; k.polygonOffsetFactor = -2; }
      if (k.name === 'screen') { k.map = null; k.color.set(0x000000); k.emissive.set(0xffffff); k.emissiveMap = this.display.texture; k.emissiveIntensity = 1.15; k.envMapIntensity = 0; k.roughness = 1; } });
    for (const n of src.children) { const u = n.userData as any; if (!u.id) continue; const meshes: T.Mesh[] = []; n.traverse(c => { if (c instanceof T.Mesh) meshes.push(c); });
      this.parts.set(u.id, { id: u.id, node: n, home: n.position.clone(), quat: n.quaternion.clone(), explode: new T.Vector3(...u.explode), stage: u.stage, meshes, press: 0, pressTo: 0 }); }
    for (const b of [...STEP_BUTTONS, ...WAVE_BUTTONS, PLAY_BUTTON]) { const m = this.parts.get(b.id)!.meshes[0], c = (m.material as T.MeshStandardMaterial).clone(); m.material = c; this.lit.set(b.id, c); }
    this.blob = new T.Mesh(new T.PlaneGeometry(4.75, 3.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: X.contactShadow(), transparent: true, depthWrite: false, toneMapped: false })); this.blob.position.y = -.0405; this.root.add(this.blob);
    const e = this.e; e.on('param', id => { this.syncKnobs(id); this.syncLights(); }); e.on('seq', () => this.syncLights()); e.on('preset', () => this.touch());
    let step = -2; e.on('state', s => { if (s.step !== step) { step = s.step; this.syncLights(); const st = e.seq[step]; for (const k of KEYS) this.seqKeys.delete(k.id); if (st?.on) { const k = KEYS.find(k => k.note === st.note); if (k) this.seqKeys.add(k.id); } this.keyTargets(); } });
    e.on('note', ({ n, on }) => { const k = KEYS.find(k => k.note === n); if (k) { on ? this.held.add(k.id) : this.held.delete(k.id); this.keyTargets(); } }); this.syncKnobs(); this.syncLights();
  }
  private held = new Set<string>(); private seqKeys = new Set<string>();
  private keyTargets() { for (const k of KEYS) { const p = this.parts.get(k.id)!; p.pressTo = this.held.has(k.id) || this.seqKeys.has(k.id) ? 1 : 0; } this.touch(); }
  private syncKnobs(id?: ParamId) { for (const k of KNOBS) if (!id || id === k.param) { const p = this.parts.get(k.id)!; const a = (toNorm(k.param, this.e.patch[k.param]) - .5) * Math.PI * 1.5; p.node.quaternion.copy(p.quat).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -a)); } this.shadowDirty = true; this.touch(); }
  private syncLights() { const e = this.e, set = (id: string, v: number, c = 0xff9a7a) => { const m = this.lit.get(id)!; m.emissive.set(c); m.emissiveIntensity = v; }; for (const s of STEP_BUTTONS) { const now = e.playing && e.state.step === s.i; set(s.id, now ? .95 : e.seq[s.i]?.on ? .42 : 0, now ? 0xffb08a : 0xe0705c); } for (const w of WAVE_BUTTONS) set(w.id, Math.round(e.patch.wave) === w.wave ? .5 : 0, 0xe0705c); set('play', e.playing ? .6 : 0); this.touch(); }
  touch(n = 2) { this.dirty = Math.max(this.dirty, n); }
  setView(v: View) { this.view = v; this.userTo.az = this.userTo.el = 0; this.touch(); }
  setExplode(t: number) { if (t !== this.explodeTo) { this.explodeTo = t; this.touch(); } }
  select(id: string | null) { if (this.selected === id) return; this.selected = id; this.paint(); this.o.onSelect?.(id); this.touch(); }
  private painted: { m: T.Mesh; mat: T.Material | T.Material[] }[] = [];
  private paint() { for (const p of this.painted) p.m.material = p.mat; this.painted = []; const p = this.selected && this.parts.get(this.selected); if (p) for (const m of p.meshes) { const old = m.material as T.MeshStandardMaterial; if (old.name === 'screen' || old.name === 'print') continue; this.painted.push({ m, mat: old }); const c = old.clone(); c.emissive.set(0xd9583f); c.emissiveIntensity = .38; m.material = c; } }

  resize() { const { clientWidth: w, clientHeight: h } = this.o.host; if (!w || !h) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.touch(3); if (!this.running) this.render(); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.touch(3); const loop = (t: number) => { if (!this.running) return; requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  private tick(now: number) {
    const raw = now - this.last; this.last = now; const dt = Math.min(.05, raw / 1000); const sounding = this.e.mode !== 'off' && (this.e.state.voices > 0 || this.e.state.peak > .0005 || this.e.playing);
    if (this.step(dt) || sounding || this.spinning) this.touch(2); if (this.dirty <= 0) return; this.dirty--; this.render(); this.onFrame?.();
    // If a device cannot keep up, lower the resolution once or twice instead of dropping frames.
    if (raw > 30 && raw < 200) { if (++this.slow > 45 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .5); this.slow = 0; this.renderer.setPixelRatio(this.dpr); this.resize(); } } else this.slow = Math.max(0, this.slow - 2);
  }
  /** Moves everything toward its target. Returns true while something is still moving. */
  step(dt: number) {
    let mv = false; const go = (a: number, b: number, k: number, eps = .0004) => { const v = this.snap || this.o.reduced ? b : damp(a, b, k, dt); if (Math.abs(v - b) < eps) return b; mv = true; return v; };
    const t0 = this.explode; this.explode = go(t0, this.explodeTo, 7, .0002); if (this.explode !== t0) this.shadowDirty = true;
    for (const p of this.parts.values()) { const q = p.press; p.press = go(q, p.pressTo, p.pressTo ? 48 : 26, .002); if (q !== p.press) this.shadowDirty = true; }
    const v = this.view, u = this.user, c = this.cur, k = 4.2; u.az = go(u.az, this.userTo.az, 9); u.el = go(u.el, this.userTo.el, 9); c.az = go(c.az, v.az, k); c.el = go(c.el, v.el, k); c.x = go(c.x, v.t[0], k); c.y = go(c.y, v.t[1], k); c.z = go(c.z, v.t[2], k);
    this.sx = go(this.sx, this.pxRight, k, .2); this.sy = go(this.sy, this.pxShift, k, .2);
    const f = Math.tan(this.camera.fov * Math.PI / 360); c.d = go(c.d, Math.max(v.hh / f, v.hw / (f * this.camera.aspect)) + .5, k, .001); if (this.spinning && !this.snap) this.spin = (this.spin + dt * .32) % (Math.PI * 2); else this.spin = go(this.spin > Math.PI ? this.spin - Math.PI * 2 : this.spin, 0, 4); this.snap = false; return mv;
  }
  jump() { this.snap = true; this.explode = this.explodeTo; this.step(0); this.shadowDirty = true; }
  render() {
    if (!this.blob) return; // model still loading
    const t = this.explode, n = new T.Vector3(); for (const p of this.parts.values()) { const a = ease((t - p.stage[0]) / (p.stage[1] - p.stage[0])); p.node.position.copy(p.home).addScaledVector(p.explode, a);
      if (p.id.startsWith('key_') && p.id.length === 6) p.node.rotation.x = p.press * D.keyTravelDeg * Math.PI / 180; else if (p.press) p.node.position.addScaledVector(n.set(0, 1, 0).applyQuaternion(p.quat), -p.press * .0013); }
    this.root.position.y = ease((t - .64) / .28) * .84; this.root.rotation.y = this.spin; (this.blob.material as T.MeshBasicMaterial).opacity = 1 - ease((t - .3) / .5); this.blob.visible = t < .8;
    const c = this.cur, az = c.az + this.user.az, el = Math.min(1.5, Math.max(.06, c.el + this.user.el)); this.camera.position.set(c.x + Math.sin(az) * Math.cos(el) * c.d, c.y + Math.sin(el) * c.d, c.z + Math.cos(az) * Math.cos(el) * c.d); this.camera.lookAt(c.x, c.y, c.z); this.camera.near = Math.max(.1, c.d - 6); this.camera.far = c.d + 12;
    const { clientWidth: w, clientHeight: h } = this.o.host; if (Math.abs(this.sx) + Math.abs(this.sy) > .1) this.camera.setViewOffset(w, h, -this.sx, this.sy, w, h); else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    if (this.shadowDirty || this.spinning || this.spin) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; } this.display.draw(); this.renderer.render(this.scene, this.camera); this.frames++;
  }

  // --- Input ---------------------------------------------------------------------------------------------------
  private hit(x: number, y: number, touch = false): string | null {
    const b = this.renderer.domElement.getBoundingClientRect(), p = new T.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1); this.ray.setFromCamera(p, this.camera);
    const h = this.ray.intersectObject(this.root.children[0], true).find(h => h.object.name && !h.object.name.startsWith('deck_print')); const id = h ? (h.object.parent!.userData.id as string) : null; if (id === 'display_glass' && this.explode < .1) return 'screen';
    if (touch && this.explode < .1 && (!id || id.startsWith('deck'))) { let best = 30, got: string | null = null; const v = new T.Vector3(); for (const k of [...KNOBS, ...STEP_BUTTONS, ...WAVE_BUTTONS, PLAY_BUTTON]) { this.parts.get(k.id)!.node.getWorldPosition(v).project(this.camera); const d = Math.hypot((v.x + 1) / 2 * b.width + b.left - x, (1 - v.y) / 2 * b.height + b.top - y); if (d < best) { best = d; got = k.id; } } if (got) return got; } return id;
  }
  private bind() {
    const el = this.renderer.domElement, e = this.e, up = (ev: PointerEvent) => { const s = this.ptr.get(ev.pointerId); if (!s) return; this.ptr.delete(ev.pointerId); if (s.kind === 'key' && s.note !== undefined) e.noteOff(s.note, 'p' + ev.pointerId); if (s.kind === 'button') { this.parts.get(s.id!)!.pressTo = 0; this.touch(); } if ((s.kind === 'orbit' || s.kind === 'part') && s.moved < 6 && this.explode > .3) this.select(s.kind === 'part' ? s.id! : null); el.style.cursor = ''; };
    el.addEventListener('pointerdown', ev => {
      if (ev.button) return; const touch = ev.pointerType !== 'mouse', id = this.hit(ev.clientX, ev.clientY, touch), base = { x: ev.clientX, y: ev.clientY, n: 0, moved: 0 }; let s: any = { kind: 'orbit', ...base };
      if (id && this.explode < .1) { const key = KEYS.find(k => k.id === id), kn = KNOBS.find(k => k.id === id), st = STEP_BUTTONS.find(k => k.id === id), w = WAVE_BUTTONS.find(k => k.id === id);
        if (key) { s = { kind: 'key', id, note: key.note, ...base }; e.noteOn(key.note, .75, 'p' + ev.pointerId); } else if (kn) { s = { kind: 'knob', id: kn.param, ...base, n: toNorm(kn.param, e.patch[kn.param]) }; el.style.cursor = 'ns-resize'; }
        else if (st || w || id === 'play') { s = { kind: 'button', id, ...base }; this.parts.get(id)!.pressTo = 1; if (st) e.toggleStep(st.i); else if (w) e.set('wave', w.wave); else e.setPlaying(!e.playing); } else if (id === 'screen') { s = { kind: 'button', id, ...base }; this.display.toggle(); }
      } else if (id) s = { kind: 'part', id, ...base };
      if (s.kind !== 'orbit' && s.kind !== 'part') { this.o.onTouch?.(); el.setPointerCapture(ev.pointerId); } this.ptr.set(ev.pointerId, s); this.touch();
    });
    // A finger on a control must not scroll the page; a finger anywhere else must.
    el.addEventListener('touchstart', ev => { if ([...this.ptr.values()].some(s => ['key', 'knob', 'button'].includes(s.kind)) && ev.cancelable) ev.preventDefault(); }, { passive: false });
    el.addEventListener('pointermove', ev => { const s = this.ptr.get(ev.pointerId); if (!s) { if (ev.pointerType === 'mouse') { const id = this.hit(ev.clientX, ev.clientY); if (id !== this.hot) { this.hot = id; const can = this.explode > .3 ? !!id : !!id && /^(key_\d|knob|wave|step|play|screen)/.test(id); el.style.cursor = can ? 'pointer' : 'grab'; } } return; }
      const dx = ev.clientX - s.x, dy = ev.clientY - s.y; s.moved = Math.max(s.moved, Math.hypot(dx, dy));
      if (s.kind === 'key') { const id = this.hit(ev.clientX, ev.clientY), k = KEYS.find(k => k.id === id); if (k?.note !== s.note) { if (s.note !== undefined) e.noteOff(s.note, 'p' + ev.pointerId); s.note = k?.note; if (k) e.noteOn(k.note, .75, 'p' + ev.pointerId); } } // slide along the keys
      else if (s.kind === 'knob') { const fine = ev.shiftKey ? .2 : 1; s.n = Math.min(1, Math.max(0, s.n + (dx - dy) / 190 * fine)); s.x = ev.clientX; s.y = ev.clientY; e.set(s.id as ParamId, fromNorm(s.id as ParamId, s.n)); }
      else if ((s.kind === 'orbit' || s.kind === 'part') && ev.pointerType === 'mouse' || s.kind === 'orbit' && Math.abs(dx) > Math.abs(dy)) { this.userTo.az = Math.max(-1.6, Math.min(1.6, this.userTo.az - dx * .006)); if (ev.pointerType === 'mouse') this.userTo.el = Math.max(-.7, Math.min(.8, this.userTo.el + dy * .005)); s.x = ev.clientX; s.y = ev.clientY; this.touch(); } });
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    el.addEventListener('dblclick', ev => { const k = KNOBS.find(k => k.id === this.hit(ev.clientX, ev.clientY)); if (k && this.explode < .1) e.set(k.param, PARAMS[k.param].def); });
  }
  /** Screen position of a part, for tests and labels. */
  locate(id: string, dy = 0): [number, number] { const p = this.parts.get(id)!, b = new T.Box3().setFromObject(p.node), v = b.getCenter(new T.Vector3()); if (id.startsWith('key_')) { v.y = b.max.y; v.z = b.max.z - .14; } else v.y = b.max.y; v.y += dy; v.project(this.camera); const r = this.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }
  dispose() { this.stop(); this.ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
/** Softboxes in a warm room, rendered once into an environment map. This is what the metal reflects. */
function studio(r: T.WebGLRenderer) {
  const s = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: new T.Color(.46, .41, .385), side: T.BackSide })); s.add(room);
  const lamp = (w: number, h: number, x: number, y: number, z: number, i: number, c = 0xfff4e8) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  lamp(9, 5, 0, 5.8, -2, 5.2); lamp(3, 7, -8.5, 2.5, 1, 4); lamp(2, 7, 8.5, 2, -3, 2.6, 0xffe2d0); lamp(10, 2.6, 0, 2.6, -9, 4.4); lamp(11, 2.4, 0, 2.2, 9.5, 2.6); lamp(12, 6, 0, -5.8, 0, .45, 0xf0c4b0);
  const p = new T.PMREMGenerator(r), t = p.fromScene(s, .035).texture; p.dispose(); return t;
}
