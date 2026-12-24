/**
 * Surfaces that look used. Everything is made in code, so there are no image files to load:
 * scratches, brushed and cast metal, chipped edges, dust in the corners and water beads, plus darkening from a baked grid.
 */
import * as T from 'three';
export interface Finish {
  /** Color, metalness, roughness, clearcoat, reflection strength. */ c: number; m: number; r: number; coat?: number; env?: number;
  /** Bare metal showing on sharp edges. */ wear?: number; /** Fine roughness noise. */ grain?: number; /** Small bumps: cast metal, rubber, powder coat. */ bump?: number;
  /** Fine parallel lines from machining. */ brush?: number; /** Hairline scratches. */ scratch?: number; /** Metallic flake in paint. */ flake?: number; /** Water beads. */ wet?: number; /** Dust and road dirt. */ dust?: number;
}
const SIZE = 512;
function random(seed: number) { let a = seed; return () => (a = a * 16807 % 2147483647) / 2147483647; }
/** Normal map from a height field that wraps around. */
function normals(h: Float32Array, k: number, i: number) { const N = SIZE, x = i % N, y = i / N | 0, at = (a: number, b: number) => h[((b + N) % N) * N + (a + N) % N]; const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1); return [-dx / l, -dy / l]; }
function upload(d: Uint8Array) { const t = new T.DataTexture(d, SIZE, SIZE); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
/** Two textures. `a`: cloud, grain, scratches, fine bumps. `b`: bead normal x and y, bead mask, bump normal packed as height slope. */
export function detailTextures() {
  const N = SIZE, r = random(7), cloud = new Float32Array(N * N), grain = new Float32Array(N * N), scr = new Float32Array(N * N), bead = new Float32Array(N * N), mask = new Float32Array(N * N), bump = new Float32Array(N * N);
  const lattice = (n: number, out: Float32Array, amp: number) => { const g = Float32Array.from({ length: n * n }, r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * n / N, v = y * n / N, i = u | 0, j = v | 0, f = u - i, h = v - j, k = f * f * (3 - 2 * f), l = h * h * (3 - 2 * h), q = (p: number, s: number) => g[(p % n) + (s % n) * n]; out[y * N + x] += amp * ((q(i, j) * (1 - k) + q(i + 1, j) * k) * (1 - l) + (q(i, j + 1) * (1 - k) + q(i + 1, j + 1) * k) * l); } };
  [4, 8, 16, 32, 64].forEach((n, k) => lattice(n, cloud, .5 ** (k + 1))); [64, 128, 256].forEach((n, k) => lattice(n, bump, .5 ** (k + 1))); for (let i = 0; i < N * N; i++) grain[i] = r();
  for (let k = 0; k < 190; k++) { let x = r() * N, y = r() * N, a = r() * 6.283; const n = 14 + r() ** 3 * 260, s = .25 + r() * .75, w = (r() - .5) * .006; for (let i = 0; i < n; i++) { const e = s * Math.min(1, i / 8, (n - i) / 8), u = x | 0, v = y | 0; for (const [p, q, f] of [[u, v, (1 - x + u) * (1 - y + v)], [u + 1, v, (x - u) * (1 - y + v)], [u, v + 1, (1 - x + u) * (y - v)], [u + 1, v + 1, (x - u) * (y - v)]]) { const o = ((q % N + N) % N) * N + (p % N + N) % N; scr[o] = Math.max(scr[o], e * f); } a += w; x += Math.cos(a); y += Math.sin(a); } }
  // Water beads: many small ones, a few large, never overlapping.
  const placed: [number, number, number][] = []; for (let k = 0; k < 2200; k++) { const R = 2.2 + 13 * r() ** 5.5, x = r() * N, y = r() * N; if (placed.some(([a, b, s]) => { const dx = Math.abs(a - x), dy = Math.abs(b - y); return Math.hypot(Math.min(dx, N - dx), Math.min(dy, N - dy)) < R + s + 1.5; })) continue; if (cloud[(y | 0) * N + (x | 0)] < .40 && R < 7) continue; placed.push([x, y, R]);
    const sx = 1 + (r() - .5) * .3, sy = 1 + (r() - .5) * .3, ph = r() * 6.28; for (let j = -Math.ceil(R * 1.3); j <= R * 1.3; j++) for (let i = -Math.ceil(R * 1.3); i <= R * 1.3; i++) { const X = Math.floor(x) + i, Y = Math.floor(y) + j, dx = (X - x) * sx, dy = (Y - y) * sy, d = Math.hypot(dx, dy) / R * (1 + .07 * Math.sin(3 * Math.atan2(dy, dx) + ph)); if (d >= 1) continue; const o = ((Y + N) % N) * N + (X + N) % N; bead[o] = Math.sqrt(1 - d * d) * R * .55; mask[o] = Math.min(1, (1 - d) * R * .7); } }
  const a = new Uint8Array(N * N * 4), b = new Uint8Array(N * N * 4), q = (v: number) => Math.max(0, Math.min(255, Math.round(v * 127.5 + 127.5)));
  for (let i = 0; i < N * N; i++) { const o = i * 4, [bx, by] = normals(bump, 2.2, i), [wx, wy] = normals(bead, .5, i); a[o] = 255 * cloud[i] / .97; a[o + 1] = 255 * grain[i]; a[o + 2] = q(bx * 1.6); a[o + 3] = q(by * 1.6); b[o] = q(wx); b[o + 1] = q(wy); b[o + 2] = 255 * mask[i]; b[o + 3] = 255 * scr[i]; }
  return { a: upload(a), b: upload(b) };
}
/** Grid from bake-ao.py: which way is open, and how much. */
export interface Openness { tex: T.Data3DTexture; min: T.Vector3; size: T.Vector3 }
export async function loadOpenness(data: ArrayBuffer): Promise<Openness> {
  const raw = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(raw), [x, y, z] = [0, 4, 8].map(o => v.getUint32(o, true)), [a, b, c, s] = [12, 16, 20, 24].map(o => v.getFloat32(o, true));
  const t = new T.Data3DTexture(new Uint8Array(raw, 28), x, y, z); t.format = T.RGBAFormat; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { tex: t, min: new T.Vector3(a, b, c).addScalar(-s / 2), size: new T.Vector3(x, y, z).multiplyScalar(s) };
}
/** Values shared by every surface of one machine. */
export function surfaceUniforms(d = detailTextures()) { const e = new T.Data3DTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); e.format = T.RGBAFormat; e.needsUpdate = true; return { tA: { value: d.a }, tB: { value: d.b }, tO: { value: e as T.Data3DTexture }, oMin: { value: new T.Vector3() }, oSize: { value: new T.Vector3(1, 1, 1) }, /** How much of the baked darkening applies: 1 assembled, 0 taken apart. */ occ: { value: 0 }, wet: { value: 1 }, dustTop: { value: .05 }, blue: { value: 0 } }; }
export type SurfaceUniforms = ReturnType<typeof surfaceUniforms>;
export interface PerMaterial { dim: { value: number }; home: { value: T.Vector3 }; scale: { value: T.Vector3 } }
/** Positions are read in metres in each part's own space, plus `home`, so detail stays fixed to the part when it moves. */
export function surface(name: string, d: Finish, u: SurfaceUniforms, scale = new T.Vector3(1, 1, 1)) {
  const m = new T.MeshPhysicalMaterial({ color: d.c, metalness: d.m, roughness: d.r, envMapIntensity: d.env ?? 1, clearcoat: d.coat ?? 0, clearcoatRoughness: .07 }), own: PerMaterial = { dim: { value: 1 }, home: { value: new T.Vector3() }, scale: { value: scale } }, f = (v = 0) => v.toFixed(3); m.name = name; m.userData.sh = own;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uDim: own.dim, uHome: own.home, uPs: own.scale });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp,vOn,vRx,vRy,vRz;uniform vec3 uPs;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position*uPs;vOn=normal;vRx=normalMatrix*vec3(1.,0.,0.);vRy=normalMatrix*vec3(0.,1.,0.);vRz=normalMatrix*vec3(0.,0.,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler3D;varying vec3 vOp,vOn,vRx,vRy,vRz;uniform sampler2D tA,tB;uniform sampler3D tO;uniform vec3 oMin,oSize,uHome;uniform float uDim,occ,wet,dustTop,blue;
vec3 gW;float gPx,gEdge,gRub,gBead,gOpen,gDust;vec3 gBent;
vec4 tri(sampler2D t,float k){return texture2D(t,vOp.zy*k)*gW.x+texture2D(t,vOp.xz*k+.37)*gW.y+texture2D(t,vOp.xy*k+.71)*gW.z;}
vec3 toView(vec3 v){return normalize(vRx)*v.x+normalize(vRy)*v.y+normalize(vRz)*v.z;}
/* A normal-map value from the plane that faces the surface best, as an offset in the part's own axes. */
vec3 side(vec2 n){vec3 a=abs(vOn);return a.x>a.y&&a.x>a.z?vec3(0.,n.y,n.x):a.y>a.z?vec3(n.x,0.,n.y):vec3(n,0.);}
vec2 plane(){vec3 a=abs(vOn);return a.x>a.y&&a.x>a.z?vOp.zy:a.y>a.z?vOp.xz+.37:vOp.xy+.71;}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec3 on=normalize(vOn);gW=pow(abs(on),vec3(6.));gW/=gW.x+gW.y+gW.z;gPx=max(length(dFdx(vOp)),length(dFdy(vOp)));
vec3 rp=vOp+uHome;vec4 op=texture(tO,(rp+on*.013-oMin)/oSize);float inside=step(0.,min(min(rp.x-oMin.x,rp.y-oMin.y),rp.z-oMin.z));op=mix(vec4(.5,.5,.5,1.),op,occ*inside);
gBent=op.xyz*2.-1.;gOpen=min(1.,op.a*2.);
vec4 a1=tri(tA,4.),a2=tri(tA,23.);vec2 pl=plane();vec4 b1=texture2D(tB,pl*13.),b2=texture2D(tB,pl*6.);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
float curv=length(fwidth(normalize(vNormal)))/max(gPx,1e-6);gEdge=smoothstep(150.,650.,curv)*smoothstep(.0020,.0003,gPx);
gRub=gEdge*smoothstep(.40,.60,a1.r*.55+a2.r*.45)*${f(d.wear)};float sc=b2.a*smoothstep(.0016,.0004,gPx)*${f(d.scratch)};
float up=clamp(dot(on,vec3(0.,1.,0.))*.5+.5,0.,1.);float low=smoothstep(dustTop,dustTop-.36,rp.y);
gDust=clamp((smoothstep(.55,.15,gOpen)*.55*occ+low*.50+up*up*.08)*smoothstep(.30,.72,a1.r*.6+a2.r*.4)*1.5,0.,1.)*${f(d.dust)};
gBead=b1.b*wet*smoothstep(.46,.62,a1.r+.10*up)*smoothstep(-.25,.35,on.y)*smoothstep(.12,.4,gOpen)*${f(d.wet)};
roughnessFactor=roughnessFactor*(.72+.62*a1.r)+(a2.g-.5)*${f(d.grain)}*.4;roughnessFactor=mix(roughnessFactor,.36,gRub);roughnessFactor+=sc*.18;
roughnessFactor=clamp(mix(roughnessFactor,.88,gDust),.045,1.);
diffuseColor.rgb*=.90+.2*a1.r;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.49,.53),gRub);diffuseColor.rgb+=vec3(.10,.11,.12)*sc;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.060,.056,.050)*(.7+.6*a2.g),gDust);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(max(metalnessFactor,gRub),0.,gDust);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec3 nBase=normal;float fine=smoothstep(.0022,.0005,gPx);
{vec4 c1=texture2D(tA,pl*16.);vec3 o=side(c1.ba*2.-1.)*${f(d.bump)}*fine;
${d.brush ? `vec4 l=texture2D(tA,vec2(dot(vOp,vec3(9.,1.5,1.5)),dot(vOp,vec3(0.,61.,67.))));o+=side(vec2(0.,l.g-.5))*${f(d.brush)}*fine;roughnessFactor+=(l.g-.5)*${f(d.brush)}*.5;` : ''}
${d.flake ? `vec4 k=texture2D(tA,pl*37.);o+=side(vec2(k.g,texture2D(tA,pl*37.+.5).g)-.5)*${f(d.flake)};` : ''}
normal=normalize(normal+toView(o));}
{vec3 w=toView(side(b1.rg*2.-1.))*gBead*1.15;normal=normalize(mix(normal,nBase,gBead)+w);nBase=normalize(nBase+w);roughnessFactor=mix(roughnessFactor,.06,gBead);diffuseColor.rgb*=1.-.25*gBead;}`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=nBase;\n#endif')
      .replace('#include <aomap_fragment>', `{vec3 V=normalize(vViewPosition);vec3 bent=toView(gBent);float bl=length(gBent);
/* How much of the reflected cone lies in the open part of the room. */
vec3 rv=reflect(-V,normal);float vis=occ>0.?smoothstep(-.55,.55,(bl>1e-3?dot(rv,bent)/bl:0.)+(gOpen-.5)*1.7):1.;vis=mix(1.,mix(vis,vis*gOpen,.5),occ);float amb=mix(1.,gOpen*gOpen*.35+gOpen*.65,occ);
reflectedLight.indirectDiffuse*=amb;reflectedLight.indirectSpecular*=vis;float dl=mix(1.,smoothstep(.02,.6,gOpen),occ);reflectedLight.directDiffuse*=dl;reflectedLight.directSpecular*=dl*mix(1.,vis,.6);
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect*=vis*(1.-gDust)*(1.-gRub);clearcoatSpecularDirect*=dl*(1.-gDust);
#endif
}`)
      .replace('#include <opaque_fragment>', `outgoingLight*=uDim;
if(blue>0.){vec3 bn=normalize(vNormal);float f=1.-abs(dot(bn,normalize(vViewPosition)));float ln=smoothstep(.22,.75,length(fwidth(bn))*1.1);
vec3 bp=vec3(.42,.72,1.)*(pow(f,3.2)*.07+ln*.11+.001);outgoingLight=mix(outgoingLight,bp*uDim,blue);diffuseColor.a=mix(diffuseColor.a,1.,blue);}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'surface' + JSON.stringify([d.wear, d.scratch, d.dust, d.wet, d.grain, d.bump, d.brush, d.flake]); return m;
}
