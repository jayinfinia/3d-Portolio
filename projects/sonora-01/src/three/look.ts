/** What each SONORA-01 material is made of. The shared studio (projects/shared/studio) turns these into surfaces; the parts only this instrument needs are added here. */
import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { STRIPS, type Strip } from '../../../shared/studio/env.ts';
import { surface, surfaceUniforms, type Finish } from '../../../shared/studio/surface.ts';

/** The synth is a flat object seen from above, so its deck needs a wide light behind it, and its sides need some light from below. */
export const LIGHTS: Strip[] = [...STRIPS.slice(1), { w: 8, h: 1.1, at: [0, 9, -3.4], i: 11, c: [.90, .96, 1] }, { w: 6, h: 1.2, at: [5.5, 7.4, -6], i: 6, c: [.80, .91, 1] }, { w: 26, h: 10, at: [0, 7, -9], i: .3, c: [.55, .78, 1] }, { w: 26, h: 7, at: [0, -5, 9], i: .3, c: [.5, .75, 1] }, { w: 7, h: 26, at: [-9, -5, 0], i: .3, c: [.5, .75, 1] }, { w: 16, h: 2, at: [-9.5, -4.2, -6.5], i: 2.2, c: [.55, .78, 1] }, { w: 16, h: 2, at: [9.5, -4.2, -6.5], i: 1.6, c: [.55, .78, 1] }, { w: 15, h: 1.4, at: [0, -5, 9.5], i: 2, c: [.6, .8, 1] }];
/** `turn` adds lathe rings and the fan-shaped highlight they cause. `key` darkens the gaps between keys. */
interface Made extends Finish { turn?: boolean; key?: boolean }
const FINISH: Record<string, Made> = {
  frame: { c: 0x9ba3ac, m: 1, r: .30, grain: .14, bump: .04, brush: .16, scratch: .7, dust: .35 }, alu: { c: 0xa2a9b1, m: 1, r: .30, grain: .12, bump: .05, scratch: .5, dust: .3 }, cap: { c: 0xaab1b9, m: 1, r: .26, scratch: .4, turn: true }, copperCap: { c: 0xc8713a, m: 1, r: .26, scratch: .4, turn: true },
  deck: { c: 0x04204c, m: 1, r: .36, coat: .35, wear: .9, brush: .16, scratch: .16, dust: .5 }, blue: { c: 0x052450, m: 1, r: .34, coat: .8, wear: 1, flake: .08, scratch: .5, dust: .4 }, graphite: { c: 0x23272d, m: 1, r: .38, wear: .9, grain: .2, bump: .14, scratch: .7, dust: .5 }, knob: { c: 0x0d0e11, m: .6, r: .40, wear: .5, grain: .2, bump: .06, scratch: .3, dust: .3 },
  keyWhite: { c: 0xaeaba3, m: 0, r: .24, coat: .3, grain: .06, scratch: .25, dust: .12, key: true }, keyBlack: { c: 0x030304, m: 0, r: .27, coat: .12, grain: .12, bump: .03, scratch: .35, dust: .2, key: true }, button: { c: 0x121518, m: 0, r: .46, grain: .2, bump: .08, scratch: .3, dust: .3 }, buttonAlt: { c: 0x767e87, m: 1, r: .36, grain: .15, bump: .06, scratch: .4 },
  steel: { c: 0x8d949c, m: 1, r: .28, grain: .1, brush: .05, scratch: .6, dust: .3 }, chrome: { c: 0xd3d8de, m: 1, r: .12, scratch: .4 }, copper: { c: 0xc8713a, m: 1, r: .28, grain: .1, scratch: .4 }, gold: { c: 0xdcaa58, m: 1, r: .26 }, rubber: { c: 0x0c0d0e, m: 0, r: .75, grain: .5, bump: .3, dust: .5 }, felt: { c: 0x48140c, m: 0, r: .95, bump: .5 },
  pcb: { c: 0x062a40, m: .1, r: .42, coat: .12 }, boardTop: { c: 0xffffff, m: .1, r: .42, coat: .1 }, chip: { c: 0x121316, m: 0, r: .5, bump: .1 }, silicone: { c: 0x27303b, m: 0, r: .6, bump: .06 }, white: { c: 0xa9adb2, m: 0, r: .5 }, cable: { c: 0x3a424c, m: 0, r: .5, grain: .2 }, cone: { c: 0x101215, m: 0, r: .8, bump: .4 }, film: { c: 0x7a4716, m: .1, r: .35, coat: .5 }, pipe: { c: 0x20272f, m: 0, r: .35 },
};
/** Surface detail is sized for a vehicle. An instrument is handled up close, so its scratches and edges are this much finer. */
export const DETAIL = 2.4;
/** Direction of the knob shafts. */
const axis = new T.Vector3(0, 1, 0);
export class Palette {
  readonly u = surfaceUniforms(); all: T.MeshPhysicalMaterial[] = []; private made = new Map<string, T.MeshPhysicalMaterial>();
  constructor() { this.u.wet.value = 0; this.u.dustTop.value = -1; }
  get(name: string) { let m = this.made.get(name); if (!m) { m = this.fresh(name); this.made.set(name, m); } return m; }
  /** A copy with its own settings, for example a button that lights up by itself. */
  fresh(name: string) {
    if (name === 'print') return new T.MeshPhysicalMaterial({ name, transparent: true, roughness: .55, color: 0xb8c2cd, polygonOffset: true, polygonOffsetFactor: -2 }); if (name === 'screen') return new T.MeshPhysicalMaterial({ name, color: 0, roughness: 1, envMapIntensity: 0 });
    if (name === 'glass') return new T.MeshPhysicalMaterial({ name, color: 0x020406, roughness: .05, specularIntensity: .3, transparent: true, opacity: .14, depthWrite: false });
    const d = FINISH[name] ?? FINISH.steel, m = surface(name, d, this.u, new T.Vector3().setScalar(DETAIL));
    if (d.turn || d.key) { const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + (d.turn ? 'turn' : 'key');
      m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.uniforms.uAxis = { value: axis }; s.uniforms.uMid = { value: m.userData.mid ?? new T.Vector3() }; s.fragmentShader = s.fragmentShader.replace('uniform float uDim', 'uniform vec3 uAxis,uMid;uniform float uDim').replace('outgoingLight*=uDim;', d.key
        ? 'outgoingLight*=uDim*mix(1.,mix(smoothstep(.0538,.0676,vOp.y)*.94+.05,1.,max(smoothstep(.6,.95,on.y),smoothstep(.6,.95,on.z)))*mix(.15,1.,smoothstep(.0248,.0508,vOp.z))*mix(.74,1.,smoothstep(.0338,.135,vOp.z)),occ);'
        : `{vec3 rd=vOp-uMid;rd-=uAxis*dot(rd,uAxis);float rr=max(length(rd),1e-5);vec3 tg=toView(cross(uAxis,rd/rr)),vv=normalize(vViewPosition);float top=smoothstep(.8,.97,dot(on,uAxis)),rg=texture2D(tA,vec2(rr*46.,.31)).g;float h1=dot(tg,normalize(vv+normalize((viewMatrix*vec4(-.4,.8,-.4,0.)).xyz))),h2=dot(tg,normalize(vv+normalize((viewMatrix*vec4(.8,.5,-.2,0.)).xyz)));float fan=exp(-h1*h1*46.)+.6*exp(-h2*h2*70.);outgoingLight=mix(outgoingLight,outgoingLight*(.6+.2*fan)+diffuseColor.rgb*vec3(.8,.92,1.)*fan*(.16+.16*rg),top);}outgoingLight*=uDim;`); }; }
    this.all.push(m); return m;
  }
  /** Tells turned parts which way their axis points. */ axis(v: T.Vector3) { axis.copy(v); }
  drop(m: T.MeshPhysicalMaterial) { this.all = this.all.filter(x => x !== m); m.dispose(); }
  /** Blueprint look: every surface turns into light on dark, and the inside shows through. */
  blueprint(v: number) { this.u.blue.value = v; const on = v > .5; for (const m of this.all) if (m.transparent !== on) { m.transparent = on; m.depthWrite = !on; m.blending = on ? T.AdditiveBlending : T.NormalBlending; m.needsUpdate = true; } }
  dispose() { for (const m of this.all) m.dispose(); this.u.tA.value.dispose(); this.u.tB.value.dispose(); this.u.tO.value.dispose(); }
}
/** Polished dark floor. It mirrors the instrument, softer the further the reflected part is from the floor. */
export function mirrorFloor(y: number, size: number, hide: T.Object3D[]) {
  const f = new Reflector(new T.PlaneGeometry(2.4, 2.4), { textureWidth: size, textureHeight: size, clipBias: .0001, multisample: 0,  shader: { name: 'floor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, k: { value: 1 }, sh: { value: null }, blob: { value: 1 }, rot: { value: 0 } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 v;varying vec2 p;void main(){v=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);p=w.xz*10.;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D tDiffuse,sh;uniform float k,blob,rot;varying vec4 v;varying vec2 p;float h(vec2 q){return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);}
void main(){vec2 u=v.xy/v.w;float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;vec3 c=vec3(0.);float n=0.;for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),t=float(i)*2.4+a;vec2 o=vec2(cos(t),sin(t))*r*.006;c+=min(texture2D(tDiffuse,u+o).rgb,vec3(1.1));n+=1.;}c/=n;
float d=length(p*vec2(.8,1.));float pool=exp(-d*d*.16);float cs=cos(rot),sn=sin(rot);vec2 q=mat2(cs,sn,-sn,cs)*p;float s=texture2D(sh,q/vec2(4.75,3.5)*vec2(1.,-1.)+.5).a*blob*step(abs(q.x),2.37)*step(abs(q.y),1.75);
vec3 base=vec3(.0007,.0022,.0042)*pool;vec3 o=(base+c*.17*exp(-d*d*.05))*k*(1.-s*.8);gl_FragColor=vec4(o,clamp((s*.7+.0)*k,0.,1.));
}` } });
  const over = f.onBeforeRender; f.onBeforeRender = function (...a) { const h = hide.filter(o => o.visible); h.forEach(o => { o.visible = false; }); over.apply(this, a); h.forEach(o => { o.visible = true; }); };
  const m = f.material as T.ShaderMaterial; m.transparent = true; m.depthWrite = false; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor; f.rotateX(-Math.PI / 2); f.position.y = y; f.renderOrder = -1; return f;
}
/** Soft light around small lamps. Each spot lies flat on the control deck. */
export function glows(n: number) {
  const g = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 u;varying vec3 c;void main(){u=uv*2.-1.;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying vec3 c;void main(){float d=length(u);float a=exp(-d*d*6.)*smoothstep(1.,.6,d)*.4+3.2*exp(-d*d*80.);if(max(c.r,max(c.g,c.b))<.002)discard;gl_FragColor=vec4(c*a,1.);}' });
  const o = new T.InstancedMesh(g, m, n); o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); o.frustumCulled = false; o.renderOrder = 4; o.castShadow = false; return o;
}
