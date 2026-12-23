/** The dark blue studio: what the metal reflects, how each surface behaves, and the light beams. */
import * as T from 'three';

/** Softboxes in a black room, rendered once into an environment map. Almost everything the metal shows comes from this. */
export function studio(r: T.WebGLRenderer) {
  const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y;gl_FragColor=vec4(mix(vec3(.006,.016,.032),vec3(.016,.042,.085),smoothstep(-.6,.9,y)),1.);}' })));
  const lamp = (w: number, h: number, x: number, y: number, z: number, i: number, c: [number, number, number]) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { c: { value: new T.Vector3(...c).multiplyScalar(i) } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 c;void main(){vec2 e=1.-smoothstep(vec2(.55),vec2(1.),abs(u));gl_FragColor=vec4(c*(e.x*e.y),1.);}', transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  lamp(9, 3.2, 0, 9, -2.5, 11, [.80, .91, 1]); lamp(2, 12, 10, 2.5, -6, 10, [.46, .72, 1]); lamp(2, 12, -10, 2.5, -5.5, 11, [.38, .66, 1]); lamp(3.0, 6, 5, 6, 9.5, 4.2, [.88, .95, 1]); lamp(1.3, 8, -8, 1, 9, 4, [.5, .74, 1]); lamp(14, 1, 0, -3.5, 11, .8, [.4, .6, 1]);
  const p = new T.PMREMGenerator(r), t = p.fromScene(s, .02).texture; p.dispose(); s.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose(); } }); return t;
}

/** Tiling cloud and grain, in two channels. */
function grain() {
  const N = 256, d = new Uint8Array(N * N * 4); let a = 7; const rnd = () => (a = a * 16807 % 2147483647) / 2147483647; const lat = (n: number) => { const g = Float32Array.from({ length: n * n }, rnd); return (x: number, y: number) => { const u = x * n / N, v = y * n / N, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, k = f * f * (3 - 2 * f), l = h * h * (3 - 2 * h), q = (p: number, r: number) => g[(p % n) + (r % n) * n]; return (q(i, j) * (1 - k) + q(i + 1, j) * k) * (1 - l) + (q(i, j + 1) * (1 - k) + q(i + 1, j + 1) * k) * l; }; };
  const o = [4, 8, 16, 32, 64].map(lat);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * o.reduce((s, f, k) => s + f(x, y) * .5 ** (k + 1), 0) / .97; d[i + 1] = 255 * rnd(); d[i + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
interface Def { c: number; m: number; r: number; wear?: number; grain?: number; coat?: number; env?: number }
const DEF: Record<string, Def> = {
  alu: { c: 0xc9d0d8, m: 1, r: .33, grain: .10 }, panel: { c: 0xbcc5d0, m: 1, r: .29, coat: .35, grain: .04 }, blue: { c: 0x143763, m: 1, r: .3, wear: .8, coat: .4 }, insert: { c: 0x113156, m: 1, r: .33, wear: .5, coat: .35, env: 1.15 },
  graphite: { c: 0x23272d, m: .9, r: .4, wear: .75, grain: .1 }, steel: { c: 0x9aa3ae, m: 1, r: .27, grain: .05 }, chrome: { c: 0xe6ebf0, m: 1, r: .08 }, rubber: { c: 0x101113, m: 0, r: .74, grain: .5, env: .6 }, grip: { c: 0x1a1b1e, m: 0, r: .88, grain: .9 },
  copper: { c: 0xe08a52, m: 1, r: .25 }, spring: { c: 0xdd7a35, m: .7, r: .3, wear: .25, coat: .5 }, lamination: { c: 0x8f98a3, m: 1, r: .42, grain: .2 }, magnet: { c: 0xcfd4da, m: 1, r: .16 }, pcb: { c: 0x0c3550, m: .1, r: .42 },
  ic: { c: 0x1b1c20, m: 0, r: .5 }, gold: { c: 0xf0c070, m: 1, r: .24 }, plastic: { c: 0x1d2024, m: 0, r: .5, grain: .2 }, lens: { c: 0xdcecff, m: 0, r: .04 }, lamp: { c: 0xffffff, m: 0, r: .4 }, tail: { c: 0x8c0c08, m: 0, r: .25 },
  cell: { c: 0x0c6f96, m: .35, r: .36, coat: .15 }, nickel: { c: 0xd8d2c8, m: 1, r: .28 }, cable: { c: 0x1c1d20, m: 0, r: .55, grain: .2 }, white: { c: 0xe6e8ea, m: 0, r: .5 },
};
export interface Shared { dim: { value: number }; blue: { value: number } }
/** Physical material with fine wear added in the shader: cloudy roughness, grain, and bare metal along sharp edges. */
export function makeMaterial(name: string, tex: T.Texture, posScale: T.Vector3 | null) {
  const d = DEF[name] ?? DEF.steel, m = new T.MeshPhysicalMaterial({ color: d.c, metalness: d.m, roughness: d.r, envMapIntensity: d.env ?? 1, clearcoat: d.coat ?? 0, clearcoatRoughness: .14 }); m.name = name;
  if (name === 'lens') { m.transparent = true; m.opacity = .16; m.depthWrite = false; } if (name === 'lamp') m.emissive.set(0xdcecff); if (name === 'tail') m.emissive.set(0xff1a0c); m.emissiveIntensity = 0;
  const sh: Shared = { dim: { value: 1 }, blue: { value: 0 } }; m.userData.sh = sh; const wear = d.wear ?? 0, gr = d.grain ?? .06, ps = posScale ?? new T.Vector3(1, 1, 1);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGrain: { value: tex }, uDim: sh.dim, uBlue: sh.blue, uPs: { value: ps } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;varying vec3 vOn;uniform vec3 uPs;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position*uPs;vOn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOp;varying vec3 vOn;uniform sampler2D uGrain;uniform float uDim;uniform float uBlue;
vec2 tri(float k){vec3 w=pow(abs(normalize(vOn)),vec3(4.));w/=w.x+w.y+w.z;return texture2D(uGrain,vOp.yz*k).rg*w.x+texture2D(uGrain,vOp.xz*k+.37).rg*w.y+texture2D(uGrain,vOp.xy*k+.71).rg*w.z;}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec2 g1=tri(5.),g2=tri(31.);float px=length(fwidth(vOp));
float curv=length(fwidth(normalize(vNormal)))/max(px,1e-6);float edge=smoothstep(180.,700.,curv)*smoothstep(.0016,.0002,px);
float rub=edge*smoothstep(.36,.62,g1.r*.6+g2.r*.4)*${wear.toFixed(2)};
roughnessFactor=clamp(roughnessFactor*(.86+.3*g1.r)+(g2.g-.5)*${gr.toFixed(2)}*.35*smoothstep(.0014,.0003,px),.04,1.);
diffuseColor.rgb=mix(diffuseColor.rgb*(.94+.12*g1.r),vec3(.56,.60,.66),rub);`)
      .replace('#include <opaque_fragment>', `outgoingLight*=uDim;
if(uBlue>0.){vec3 bn=normalize(vNormal);float f=1.-abs(dot(bn,normalize(vViewPosition)));float ln=smoothstep(.22,.75,length(fwidth(bn))*1.1);
vec3 bp=vec3(.42,.72,1.)*(pow(f,3.2)*.07+ln*.11+.001);outgoingLight=mix(outgoingLight,bp*uDim,uBlue);diffuseColor.a=mix(diffuseColor.a,1.,uBlue);}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `mono${wear}|${gr}`; return m;
}
export class Palette {
  private tex = grain(); private made = new Map<string, T.MeshPhysicalMaterial>(); all: T.MeshPhysicalMaterial[] = [];
  get(name: string, ps: T.Vector3 | null = null) { const k = name + (ps ? ps.toArray().join() : ''); let m = this.made.get(k); if (!m) { m = makeMaterial(name, this.tex, ps); this.made.set(k, m); this.all.push(m); } return m; }
  /** Blueprint look: every surface turns into light on dark, and the inside shows through. */
  blueprint(v: number) { for (const m of this.all) { m.userData.sh.blue.value = v; const on = v > .5; if (m.name !== 'lens' && m.transparent !== on) { m.transparent = on; m.depthWrite = !on; m.blending = on ? T.AdditiveBlending : T.NormalBlending; m.needsUpdate = true; } } }
  light(lamp: number, tail: number) { for (const m of this.all) { if (m.name === 'lamp') m.emissiveIntensity = lamp * 5; if (m.name === 'tail') m.emissiveIntensity = tail * 2.6; } }
}
/** A visible beam: brightest at the lamp, soft at its rim. */
export function beam(len: number, r0: number, r1: number, color: number) {
  const g = new T.CylinderGeometry(r1, r0, len, 128, 1, true); g.translate(0, len / 2, 0); g.rotateX(Math.PI / 2);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new T.Color(color) }, l: { value: len } },
    vertexShader: 'varying float z;varying vec3 n;varying vec3 v;void main(){z=position.z;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying float z;varying vec3 n;varying vec3 v;uniform float k;uniform float l;uniform vec3 c;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){float t=clamp(z/l,0.,1.);float e=pow(abs(dot(n,v)),2.4);float a=e*pow(1.-t,2.6)*k*smoothstep(0.,.04,t);gl_FragColor=vec4(max(vec3(0.),c*a+(h(gl_FragCoord.xy)-.5)/200.),1.);}' });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
export function glowSprite(color: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, 'rgba(255,255,255,.5)'); g.addColorStop(.4, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
}
/** The room behind the machine. Drawn in the same picture so light can add to it, and dithered so it does not band. */
export function backdrop() {
  const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: 1.6 }, o: { value: new T.Vector2(.5, .5) }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 u;uniform float a,k;uniform vec2 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){vec2 d=(u-o)*vec2(a,1.);float g=exp(-dot(d,d)*2.6);vec3 c=mix(vec3(.006,.020,.044),vec3(.022,.076,.142),g*k);gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.);}' });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = -10; return q;
}
/** Studio floor: a pool of light under it, and distance marks while riding. */
export function floorMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 }, glow: { value: 0 }, marks: { value: 0 }, travel: { value: 0 }, lift: { value: 0 }, bump: { value: new T.Vector3(0, 0, 0) } },
    vertexShader: 'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float k,glow,marks,travel,lift;uniform vec3 bump;varying vec2 p;
void main(){float d=length(p);float f=exp(-d*d*.55);vec3 c=vec3(.004,.012,.026)*f+vec3(.013,.032,.062)*glow*exp(-pow(length((p-vec2(0.,1.5))*vec2(1.5,.62)),2.)*1.0);
float sh=smoothstep(.42,.0,length(p*vec2(1.5,.9)))*.85*(1.-lift);c*=1.-sh;
if(marks>0.){float z=p.y+travel;float e=fwidth(z);float l=1.-smoothstep(0.,e*1.5+.004,abs(fract(z*2.+.5)-.5)*.5);float w=smoothstep(.62,.60,abs(p.x))*smoothstep(.36,.38,abs(p.x));c+=vec3(.10,.19,.30)*l*w*marks*exp(-d*.55)*.5;}
float a=k*max(sh*.9,clamp(max(c.r,max(c.g,c.b))*2.,0.,1.));gl_FragColor=vec4(c*k,sh*k*.9);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` , blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
}
