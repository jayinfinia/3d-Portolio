/** What each MONO-01 material is made of. The shared studio (projects/shared/studio) turns these into surfaces. */
import * as T from 'three';
import { surface, surfaceUniforms, type Finish, type PerMaterial } from '../../../shared/studio/surface.ts';
const FINISH: Record<string, Finish> = {
  alu: { c: 0x9aa1a9, m: 1, r: .30, grain: .16, bump: .07, brush: .10, scratch: .8, wet: .2, dust: .8 }, panel: { c: 0x343a42, m: 1, r: .33, coat: .25, grain: .10, bump: .10, wear: 1, scratch: 1, wet: 1, dust: .9 },
  blue: { c: 0x061c40, m: 1, r: .34, coat: .9, wear: 1, flake: .10, scratch: .8, wet: 1, dust: .7 }, insert: { c: 0x051a3e, m: 1, r: .36, coat: 1, wear: .9, flake: .09, scratch: .28, wet: 1, dust: .8 },
  graphite: { c: 0x23272d, m: 1, r: .34, wear: .9, grain: .2, bump: .14, scratch: .9, wet: .8, dust: .8 }, steel: { c: 0x8d949c, m: 1, r: .28, grain: .1, brush: .05, scratch: .8, wet: .4, dust: .6 }, chrome: { c: 0xd3d8de, m: 1, r: .10, scratch: .5, wet: .3 },
  rubber: { c: 0x0c0d0e, m: 0, r: .70, grain: .5, bump: .30, wet: .8, dust: .6 }, grip: { c: 0x0e0f11, m: 0, r: .80, grain: .6, bump: .4, wet: .5, dust: .5 },
  copper: { c: 0xc8713a, m: 1, r: .27, grain: .1 }, spring: { c: 0xb8541c, m: .75, r: .34, coat: .8, wear: .7, bump: .05, scratch: .5, wet: .8, dust: .7 }, lamination: { c: 0x727981, m: 1, r: .42, grain: .2, brush: .16 }, magnet: { c: 0xb4bac1, m: 1, r: .18, scratch: .5 },
  pcb: { c: 0x062a40, m: .1, r: .38, coat: .5 }, ic: { c: 0x121316, m: 0, r: .5, bump: .1 }, gold: { c: 0xdcaa58, m: 1, r: .26 }, plastic: { c: 0x121417, m: 0, r: .48, grain: .25, bump: .14, dust: .5, wet: .5 }, lens: { c: 0xdcecff, m: 0, r: .04 }, lamp: { c: 0xffffff, m: 0, r: .4 }, tail: { c: 0x6c0806, m: 0, r: .2, coat: 1 },
  cell: { c: 0x0a4f70, m: .3, r: .36, coat: .4 }, nickel: { c: 0xb9b3a8, m: 1, r: .3, brush: .06, scratch: .5 }, cable: { c: 0x101113, m: 0, r: .5, grain: .2, bump: .15, dust: .5, wet: .5 }, white: { c: 0xb9bcc0, m: 0, r: .5 },
};
export class Palette {
  readonly u = surfaceUniforms(); private made = new Map<string, T.MeshPhysicalMaterial>(); all: T.MeshPhysicalMaterial[] = [];
  /** One material per part, because three.js does not re-send a shared material's own values between two meshes. They all use the same few shaders. */
  get(name: string, part: string, home: T.Vector3, ps: T.Vector3 | null = null) {
    const k = [name, part, ...home.toArray(), ...(ps?.toArray() ?? [])].join(); let m = this.made.get(k); if (m) return m; m = surface(name, FINISH[name] ?? FINISH.steel, this.u, ps ?? undefined); m.emissiveIntensity = 0; (m.userData.sh as PerMaterial).home.value.copy(home);
    if (name === 'lens') { m.transparent = true; m.opacity = .16; m.depthWrite = false; } if (name === 'lamp') m.emissive.set(0xe6f1ff); if (name === 'tail') m.emissive.set(0xff1a0c); this.made.set(k, m); this.all.push(m); return m;
  }
  /** Blueprint look: every surface turns into light on dark, and the inside shows through. */
  blueprint(v: number) { this.u.blue.value = v; const on = v > .5; for (const m of this.all) if (m.name !== 'lens' && m.transparent !== on) { m.transparent = on; m.depthWrite = !on; m.blending = on ? T.AdditiveBlending : T.NormalBlending; m.needsUpdate = true; } }
  light(lamp: number, tail: number) { for (const m of this.all) { if (m.name === 'lamp') m.emissiveIntensity = lamp * 22; if (m.name === 'tail') m.emissiveIntensity = tail * 5; } }
}
