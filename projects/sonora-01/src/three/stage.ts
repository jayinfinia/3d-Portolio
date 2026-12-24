import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Engine } from '../audio/engine.ts';
import { D, KEYS, KNOBS, LAMPS, PLAY_BUTTON, STEP_BUTTONS, WAVE_BUTTONS, lampAngle, lampRadius } from '../model/spec.ts';
import { fromNorm, toNorm, PARAMS, type ParamId } from '../params.ts';
import { Display } from './display.ts';
import * as X from './textures.ts'; import { DETAIL, glows, LIGHTS, mirrorFloor, Palette } from './look.ts';
import { studioEnv } from '../../../shared/studio/env.ts'; import { backdrop, Beam, Dust } from '../../../shared/studio/air.ts'; import { Post } from '../../../shared/studio/post.ts'; import { loadOpenness } from '../../../shared/studio/surface.ts';

const U = .1; // the scene is in metres; views are written in decimetres
export interface View { /** Lens blur away from the middle of the picture. */ soft?: number; az: number; el: number; hw: number; hh: number; t: [number, number, number] }
export const VIEWS = {
  hero: { soft: .012, az: -.5, el: .5, hw: 2.5, hh: 1.55, t: [0, .12, .05] }, play: { az: 0, el: .98, hw: 1.88, hh: 1.2, t: [0, .2, .04] },
  keys: { az: 0, el: .9, hw: .86, hh: 1, t: [0, .25, .42] }, panel: { az: 0, el: 1.05, hw: .98, hh: .9, t: [.74, .4, -.5] }, apart: { az: -.62, el: .42, hw: 2.7, hh: 2.35, t: [.1, 1.2, .1] },
} satisfies Record<string, View>;
interface Part { id: string; node: T.Object3D; home: T.Vector3; quat: T.Quaternion; explode: T.Vector3; stage: [number, number]; meshes: T.Mesh[]; press: number; pressTo: number }
/** The control deck leans toward the player. */
const LEAN = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), D.deckTilt), TILT = new T.Vector3(0, 1, 0).applyQuaternion(LEAN);
/** Parts nobody can see while the case is closed. */
const INSIDE = ['control_board', 'pots', 'switches', 'ribbon', 'display_module', 'key_contacts', 'contact_domes', 'main_board', 'soc', 'memory', 'crystal', 'codec', 'opamps', 'power', 'capacitors', 'passives', 'speaker'];
const ease = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10);
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);

export interface StageOpts { engine: Engine; model: string; host: HTMLElement; view?: View; spin?: boolean; onSelect?: (id: string | null) => void; onTouch?: () => void; reduced?: boolean }
export class Stage {
  readonly renderer: T.WebGLRenderer; readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(26, 1, .05, 6); readonly display: Display; readonly parts = new Map<string, Part>();
  explode = 0; explodeTo = 0; selected: string | null = null; view: View; spin = 0; spinning: boolean; frames = 0; onFrame?: () => void; /** Moves the picture up and right by this many pixels, to make room for text. */ pxShift = 0; pxRight = 0; private sx = 0; private sy = 0;
  private o: StageOpts; private e: Engine; private root = new T.Group(); private sun: T.SpotLight; private cur = { az: 0, el: 0, d: 14, x: 0, y: 0, z: 0 }; private user = { az: 0, el: 0 }; private userTo = { az: 0, el: 0 };
  private ray = new T.Raycaster(); private ptr = new Map<number, { kind: string; id?: string; note?: number; x: number; y: number; n: number; moved: number }>(); private dirty = 3; private last = 0; private running = false; private hot: string | null = null; private lit = new Map<string, { m: T.MeshPhysicalMaterial; i: number }>(); private pal = new Palette(); private glow = glows(21 + KNOBS.length * LAMPS + 1); private floor!: ReturnType<typeof mirrorFloor>; private back = backdrop(); private post: Post; private beam!: Beam; private dust = new Dust(260, new T.Vector3(1.1, .6, 1.1)); private time = 0; private lens = true; private light = innerWidth < 900; blueprint = 0; blueprintTo = 0; private slow = 0; private dpr: number; private snap = true; private shadowDirty = true; private ro: ResizeObserver;
  private constructor(o: StageOpts) {
    this.o = o; this.e = o.engine; this.view = o.view ?? VIEWS.hero; this.spinning = !!o.spin && !o.reduced; this.display = new Display(o.engine);
    const r = this.renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); this.dpr = Math.min(devicePixelRatio, 2); r.setPixelRatio(this.dpr); r.toneMapping = T.AgXToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.setOpaqueSort((a: any, b: any) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z); // nearest first, so covered surfaces cost nothing
    r.domElement.className = 'stage-canvas'; o.host.append(r.domElement);
    this.post = new Post(r, { ao: !this.light }); this.post.exposure = 1.2; this.post.contrast = .6; this.post.aoRadius = .016; this.scene.environment = studioEnv(r, LIGHTS, this.light ? 256 : 512); this.scene.add(this.back, this.root);
    const s = this.sun = new T.SpotLight(0xe4efff, 1.3, 0, .46, 1, 2); s.position.set(-.29, .66, -.24); s.target.position.set(-.01, 0, .015); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 4; s.shadow.bias = -.0004; s.shadow.normalBias = .0012; Object.assign(s.shadow.camera, { near: .25, far: 1.3 }); this.scene.add(s, s.target);
    for (const [x, y, z, c, i] of [[-6, 2.6, -4.5, 0x5fa8ff, 1.5], [6.5, 3, -4, 0x8cc4ff, 1.1]] as const) { const l = new T.DirectionalLight(c, i); l.position.set(x, y, z); this.scene.add(l); }
    this.beam = new Beam(1.25, .04, .34, 0x8fbdf0, this.pal.u.tA.value); this.beam.mesh.position.set(-.42, .95, -.42); this.beam.mesh.lookAt(-.02, 0, -.02); this.beam.u.k.value = 1; this.beam.mesh.visible = !this.light; this.dust.u.k.value = .35; this.dust.u.from.value.copy(this.beam.mesh.position); this.dust.u.dir.value.set(.40, -.95, .40).normalize(); this.dust.u.tan.value = .3; this.scene.add(this.beam.mesh, this.dust.points);
    this.floor = mirrorFloor(-.0041, this.light ? 512 : 768, [this.back, this.beam.mesh, this.dust.points]); (this.floor.material as T.ShaderMaterial).uniforms.sh.value = X.contactShadow(); this.scene.add(this.floor); this.pal.axis(TILT);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(o.host);
  }
  static async create(o: StageOpts) { const s = new Stage(o); try { await s.load(); } catch (e) { s.dispose(); throw e; } s.bind(); s.resize(); return s; }
  private async load() {
    await document.fonts?.load('600 20px "Hanken Grotesk"').catch(() => {});
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(this.o.model); const src = gltf.scene.getObjectByName('sonora_01')!; this.root.add(src); try { const a = await fetch(this.o.model.replace('.glb', '.ao')); if (!a.ok) throw 0; const o = await loadOpenness(await a.arrayBuffer()), q = this.pal.u; q.tO.value = o.tex; q.oMin.value.copy(o.min).multiplyScalar(DETAIL); q.oSize.value.copy(o.size).multiplyScalar(DETAIL); this.baked = 1; } catch { /* the instrument still draws, only without baked shading */ }
    // Geometry is moved into the instrument's own space, so surface detail and baked shading know where each part sits. The node still turns around its pivot.
    const bake = (m: T.Mesh) => { const at = m.parent!.position; m.updateMatrix(); const g = new T.BufferGeometry(), p = m.geometry.attributes.position, q = m.geometry.attributes.normal, a = new Float32Array(p.count * 3), b = new Int8Array(p.count * 4), v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).add(at).toArray(a, i * 3); v.fromBufferAttribute(q, i).normalize().multiplyScalar(127).toArray(b, i * 4); } g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('normal', new T.BufferAttribute(b, 4, true)); if (m.geometry.attributes.uv) g.setAttribute('uv', m.geometry.attributes.uv); g.setIndex(m.geometry.index); m.geometry = g; m.position.copy(at).negate(); m.quaternion.identity(); m.scale.set(1, 1, 1); };
    src.traverse(m => { if (!(m instanceof T.Mesh)) return; const k = (m.material as T.Material).name; bake(m); m.castShadow = m.receiveShadow = true; if (/^(print|glass|screen|pipe)/.test(k)) m.castShadow = false; if (k === 'glass') m.renderOrder = 3; const main = m.name.startsWith('main');
      if (k === 'boardTop') { const c = this.pal.fresh(k); c.map = X.board(main ? 3 : 8, main ? 228 : 316, main ? 82 : 94); m.material = c; return; }
      if (k === 'printRear') { const c = this.pal.fresh('print'); c.map = X.rearPrint(); m.material = c; return; }
      if (k === 'cap' || k === 'copperCap') { const c = this.pal.fresh(k); c.userData.mid = m.parent!.position.clone().multiplyScalar(DETAIL); m.material = c; return; }
      const c = this.pal.get(k); m.material = c; if (k === 'print') c.map ??= X.deckPrint(); if (k === 'screen') { c.emissive.set(0xffffff); c.emissiveMap = this.display.texture; c.emissiveIntensity = 1.9; } });
    for (const n of src.children) { const u = n.userData as any; if (!u.id) continue; const meshes: T.Mesh[] = []; n.traverse(c => { if (c instanceof T.Mesh) meshes.push(c); });
      this.parts.set(u.id, { id: u.id, node: n, home: n.position.clone(), quat: n.quaternion.clone(), explode: new T.Vector3(...u.explode), stage: u.stage, meshes, press: 0, pressTo: 0 }); }
    const o = new T.Object3D(), put = (i: number, u: number, v: number, h: number, w: number, d = w) => { o.position.set(u, h, v).multiplyScalar(.001); o.scale.set(w / 1000, 1, d / 1000); o.updateMatrix(); this.glow.setMatrixAt(i, o.matrix); };
    [...STEP_BUTTONS, ...WAVE_BUTTONS, PLAY_BUTTON].forEach((b, i) => { const m = this.parts.get(b.id)!.meshes.find(m => (m.material as T.Material).name === 'pipe')!, c = this.pal.fresh('pipe'); m.material = c; this.lit.set(b.id, { m: c, i }); put(i, b.u, b.v - 1.9, 2.75, 26, 15); });
    KNOBS.forEach((k, n) => { for (let i = 0; i < LAMPS; i++) put(21 + n * LAMPS + i, k.u + Math.cos(lampAngle(i)) * lampRadius(k.r), k.v + Math.sin(lampAngle(i)) * lampRadius(k.r), .45, 5.4); }); put(21 + KNOBS.length * LAMPS, D.screenU, D.screenV, .3, 190, 130); this.glow.setColorAt(21 + KNOBS.length * LAMPS, new T.Color(.012, .034, .07));
    this.glow.quaternion.copy(LEAN); this.parts.get('deck_panel')!.node.add(this.glow); this.ready = true;
    const e = this.e; e.on('param', id => { this.syncKnobs(id); this.syncLights(); }); e.on('seq', () => this.syncLights()); e.on('preset', () => this.touch());
    let step = -2; e.on('state', s => { if (s.step !== step) { step = s.step; this.syncLights(); const st = e.seq[step]; for (const k of KEYS) this.seqKeys.delete(k.id); if (st?.on) { const k = KEYS.find(k => k.note === st.note); if (k) this.seqKeys.add(k.id); } this.keyTargets(); } });
    e.on('note', ({ n, on }) => { const k = KEYS.find(k => k.note === n); if (k) { on ? this.held.add(k.id) : this.held.delete(k.id); this.keyTargets(); } }); this.syncKnobs(); this.syncLights();
  }
  private baked = 0; private ready = false; private held = new Set<string>(); private seqKeys = new Set<string>();
  private keyTargets() { for (const k of KEYS) { const p = this.parts.get(k.id)!; p.pressTo = this.held.has(k.id) || this.seqKeys.has(k.id) ? 1 : 0; } this.touch(); }
  private syncKnobs(id?: ParamId) { for (const k of KNOBS) if (!id || id === k.param) { const p = this.parts.get(k.id)!; const a = (toNorm(k.param, this.e.patch[k.param]) - .5) * Math.PI * 1.5; p.node.quaternion.copy(p.quat).multiply(new T.Quaternion().setFromAxisAngle(TILT, -a)); const n = KNOBS.indexOf(k), at = toNorm(k.param, this.e.patch[k.param]) * (LAMPS - 1), hot = k.param === 'cutoff'; for (let i = 0; i < LAMPS; i++) { const v = Math.max(0, Math.min(1, at - i + 1)) * (i > at ? .8 : 1); this.glow.setColorAt(21 + n * LAMPS + i, hot ? this.tint.setRGB(1.5 * v, .56 * v, .17 * v) : this.tint.setRGB(.36 * v, .84 * v, 1.55 * v)); } this.glow.instanceColor!.needsUpdate = true; } this.shadowDirty = true; this.touch(); }
  private syncLights() { const e = this.e, set = (id: string, v: number, c: [number, number, number]) => { const { m, i } = this.lit.get(id)!; m.emissive.setRGB(...c); m.emissiveIntensity = v * 7; this.glow.setColorAt(i, this.tint.setRGB(...c).multiplyScalar(v * .5)); }, blue: [number, number, number] = [.32, .72, 1.3], amber: [number, number, number] = [1.5, .52, .14];
    for (const s of STEP_BUTTONS) { const now = e.playing && e.state.step === s.i; set(s.id, now ? 1.3 : e.seq[s.i]?.on ? .8 : 0, now ? amber : blue); } for (const w of WAVE_BUTTONS) set(w.id, Math.round(e.patch.wave) === w.wave ? .9 : 0, blue); set('play', e.playing ? 1.2 : .25, amber); this.glow.instanceColor!.needsUpdate = true; this.touch(); }
  private tint = new T.Color();
  touch(n = 2) { this.dirty = Math.max(this.dirty, n); }
  setView(v: View) { this.view = v; this.userTo.az = this.userTo.el = 0; this.touch(); }
  setExplode(t: number) { if (t !== this.explodeTo) { this.explodeTo = t; this.touch(); } }
  select(id: string | null) { if (this.selected === id) return; this.selected = id; this.paint(); this.o.onSelect?.(id); this.touch(); }
  private painted: { m: T.Mesh; mat: T.Material | T.Material[] }[] = [];
  private paint() { for (const p of this.painted) { const m = p.m.material as T.MeshPhysicalMaterial; this.pal.drop(m); p.m.material = p.mat; } this.painted = []; const p = this.selected && this.parts.get(this.selected); if (p) for (const m of p.meshes) { const old = m.material as T.MeshStandardMaterial; if (/^(screen|print|glass|pipe)/.test(old.name)) continue; this.painted.push({ m, mat: old }); const c = this.pal.fresh(old.name); c.userData.mid = old.userData.mid; c.map = (old as T.MeshPhysicalMaterial).map; c.emissive.set(0x3d8fe0); c.emissiveIntensity = .32; m.material = c; } }

  resize() { const { clientWidth: w, clientHeight: h } = this.o.host; if (!w || !h) return; this.renderer.setSize(w, h, false); this.post.resize(w * this.dpr, h * this.dpr); this.camera.aspect = w / h; this.touch(3); if (!this.running) this.render(); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.touch(3); const loop = (t: number) => { if (!this.running) return; requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  private tick(now: number) {
    const raw = now - this.last; this.last = now; const dt = Math.min(.25, raw / 1000); const sounding = this.e.mode !== 'off' && (this.e.state.voices > 0 || this.e.state.peak > .0005 || this.e.playing);
    if (this.step(dt) || sounding || this.spinning) this.touch(2); if (this.dirty <= 0) return; this.dirty--; this.render(); this.onFrame?.();
    // If a device cannot keep up, lower the resolution first, then drop the costly extras one at a time. Very slow frames count for more.
    if (raw > 30 && raw < 3000) { this.slow += raw > 120 ? 12 : raw > 60 ? 3 : 1; if (this.slow > 45) { this.slow = 0; this.lighten(); } } else this.slow = Math.max(0, this.slow - 2);
  }
  /** Gives up one costly thing: resolution first, then corner shading and lens blur, the light beam, and the floor. Returns false when nothing is left. */
  lighten() { if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .5); this.renderer.setPixelRatio(this.dpr); this.resize(); } else if (this.post.ao || this.lens) this.post.ao = this.lens = false; else if (this.beam.mesh.visible) this.beam.mesh.visible = false; else if (this.floor.visible) this.floor.visible = false; else return false; this.touch(); return true; }
  /** Moves everything toward its target. Returns true while something is still moving. */
  step(dt: number) {
    this.time += dt;
    let mv = false; const go = (a: number, b: number, k: number, eps = .0004) => { const v = this.snap || this.o.reduced ? b : damp(a, b, k, dt); if (Math.abs(v - b) < eps) return b; mv = true; return v; };
    const t0 = this.explode; this.explode = go(t0, this.explodeTo, 7, .0002); if (this.explode !== t0) this.shadowDirty = true;
    for (const p of this.parts.values()) { const q = p.press; p.press = go(q, p.pressTo, p.pressTo ? 48 : 26, .002); if (q !== p.press) this.shadowDirty = true; }
    this.blueprint = go(this.blueprint, this.blueprintTo, 7, .004);
    const v = this.view, u = this.user, c = this.cur, k = 4.2; u.az = go(u.az, this.userTo.az, 9); u.el = go(u.el, this.userTo.el, 9); c.az = go(c.az, v.az, k); c.el = go(c.el, v.el, k); c.x = go(c.x, v.t[0], k); c.y = go(c.y, v.t[1], k); c.z = go(c.z, v.t[2], k);
    this.sx = go(this.sx, this.pxRight, k, .2); this.sy = go(this.sy, this.pxShift, k, .2);
    const f = Math.tan(this.camera.fov * Math.PI / 360); c.d = go(c.d, Math.max(v.hh / f, v.hw / (f * this.camera.aspect)) + .5, k, .001); if (this.spinning && !this.snap) this.spin = (this.spin + dt * .32) % (Math.PI * 2); else this.spin = go(this.spin > Math.PI ? this.spin - Math.PI * 2 : this.spin, 0, 4); this.snap = false; return mv;
  }
  jump() { this.snap = true; this.explode = this.explodeTo; this.step(0); this.shadowDirty = true; }
  render() {
    if (!this.ready) return; // model still loading
    const t = this.explode, n = new T.Vector3(); for (const p of this.parts.values()) { const a = ease((t - p.stage[0]) / (p.stage[1] - p.stage[0])); p.node.position.copy(p.home).addScaledVector(p.explode, a);
      if (p.id.startsWith('key_') && p.id.length === 6) p.node.rotation.x = p.press * D.keyTravelDeg * Math.PI / 180; else if (p.press) p.node.position.addScaledVector(/^(step|wave|play)/.test(p.id) ? TILT : n.set(0, 1, 0), -p.press * .0013); }
    const shut = t < .002 && this.blueprint < .002; for (const id of INSIDE) this.parts.get(id)!.node.visible = !shut;
    this.root.position.y = ease((t - .64) / .28) * .084; this.root.rotation.y = this.spin;
    const fu = (this.floor.material as T.ShaderMaterial).uniforms; fu.blob.value = 1 - ease((t - .3) / .5); fu.rot.value = this.spin; fu.k.value = 1 - this.blueprint * .85; this.pal.u.occ.value = this.baked * (1 - ease(t / .22)); this.pal.blueprint(this.blueprint); this.glow.visible = this.blueprint < .5 && t < .17; this.scene.environmentIntensity = 1 + .2 * ease(t * 1.4);
    const c = this.cur, az = c.az + this.user.az, el = Math.min(1.5, Math.max(.06, c.el + this.user.el)); this.camera.position.set(c.x + Math.sin(az) * Math.cos(el) * c.d, c.y + Math.sin(el) * c.d, c.z + Math.cos(az) * Math.cos(el) * c.d).multiplyScalar(U); this.camera.lookAt(c.x * U, c.y * U, c.z * U); this.camera.near = Math.max(.02, (c.d - 6) * U); this.camera.far = (c.d + 14) * U; this.post.focus = c.d * U; this.post.aperture = !this.lens || this.blueprint > .02 || this.o.reduced || this.light ? 0 : this.view.soft ?? 0;
    const { clientWidth: w, clientHeight: h } = this.o.host; const bu = (this.back.material as T.ShaderMaterial).uniforms; bu.a.value = w / h; bu.o.value.set(.5 + this.sx / w, .54 + this.sy / h); if (Math.abs(this.sx) + Math.abs(this.sy) > .1) this.camera.setViewOffset(w, h, -this.sx, this.sy, w, h); else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    if (this.shadowDirty || this.spinning || this.spin) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; } this.display.draw(); const du = this.dust.u; du.t.value = this.beam.u.t.value = this.post.time = this.time; this.post.aoPower = this.blueprint > .02 ? 0 : 1; du.px.value = .4 * this.post.target.height / (2 * Math.tan(this.camera.fov * Math.PI / 360)); this.beam.u.k.value = 9 * (1 - this.blueprint); this.renderer.setRenderTarget(this.post.target); this.renderer.clear(); this.renderer.render(this.scene, this.camera); this.post.finish(this.camera); this.frames++;
  }

  // --- Input ---------------------------------------------------------------------------------------------------
  private hit(x: number, y: number, touch = false): string | null {
    const b = this.renderer.domElement.getBoundingClientRect(), p = new T.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1); this.ray.setFromCamera(p, this.camera);
    const h = this.ray.intersectObject(this.root.children[0], true).find(h => h.object.name && !h.object.name.startsWith('deck_print') && h.object !== this.glow); const id = h ? (h.object.parent!.userData.id as string) : null; if (id === 'display_glass' && this.explode < .1) return 'screen';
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
  locate(id: string, dy = 0): [number, number] { const p = this.parts.get(id)!, b = new T.Box3().setFromObject(p.node), v = b.getCenter(new T.Vector3()); if (id.startsWith('key_')) { v.y = b.max.y; v.z = b.max.z - .014; } else v.y = b.max.y; v.y += dy; v.project(this.camera); const r = this.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }
  dispose() { this.stop(); this.pal.dispose(); this.post.dispose(); this.floor.dispose(); this.ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
