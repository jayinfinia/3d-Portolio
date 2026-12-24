/** Damp asphalt. It takes shadows and headlight, and its wet patches show a broken-up reflection of the machine. */
import * as T from 'three';
import type { SurfaceUniforms } from './surface.ts';
export interface FloorOpts { /** Radius in metres where the floor has faded to black. */ fade?: number; color?: number }
export class Floor {
  readonly mesh: T.Mesh; readonly u = { mir: { value: null as T.Texture | null }, mat: { value: new T.Matrix4() }, mirror: { value: 0 }, k: { value: 1 }, marks: { value: 0 }, travel: { value: 0 }, touch: { value: 1 }, fade: { value: 2.6 }, foot: { value: new T.Vector2(1.5, .9) } };
  private rt: T.WebGLRenderTarget | null = null; private cam = new T.PerspectiveCamera();
  constructor(s: SurfaceUniforms, o: FloorOpts = {}) {
    this.u.fade.value = o.fade ?? 2.6; const m = new T.MeshPhysicalMaterial({ color: o.color ?? 0x08090b, roughness: .8, metalness: 0, envMapIntensity: .35, transparent: true, depthWrite: false });
    m.onBeforeCompile = h => {
      Object.assign(h.uniforms, this.u, { tA: s.tA, tB: s.tB });
      h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mat;varying vec4 vM;varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 fw=modelMatrix*vec4(position,1.);vP=fw.xz;vM=mat*fw;');
      h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tA,tB,mir;uniform float mirror,k,marks,travel,touch,fade;uniform vec2 foot;varying vec4 vM;varying vec2 vP;float puddle,stone,gL;vec3 fN;`)
        .replace('#include <map_fragment>', `vec2 q=vP+vec2(0.,travel);gL=length(vP);vec4 g1=texture2D(tA,q*3.7),g2=texture2D(tA,q*11.3+.3),g3=texture2D(tA,q*.31+.11);
stone=g1.r*.5+g2.r*.5;puddle=smoothstep(.57,.70,g3.r+.10*(1.-stone));
fN=normalize(vec3((g1.ba*2.-1.)*.8+(g2.ba*2.-1.)*1.1,1.));fN=normalize(mix(fN,vec3(fN.xy*.035,1.),puddle));
diffuseColor.rgb*=(.25+1.2*smoothstep(.25,.75,stone))*mix(1.,.45,puddle);diffuseColor.rgb+=vec3(.03)*step(.965,texture2D(tA,q*9.).g)*(1.-puddle);
if(marks>0.){float z=q.y;float l=smoothstep(.30,.305,abs(vP.x))*smoothstep(.355,.35,abs(vP.x))*step(.5,fract(z*.5))*smoothstep(.32,.5,stone);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.32,.34),l*marks*.8*(1.-puddle*.6));}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62+.3*(1.-stone),.07,puddle);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(fN.x,fN.z,fN.y,0.)).xyz);')
        .replace('#include <opaque_fragment>', `float con=smoothstep(1.,.0,length(vP*foot)*2.2);float rim=1.-3.2*puddle*(1.-puddle);outgoingLight=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)+reflectedLight.directSpecular*mix(.20,.10,puddle)*rim+reflectedLight.indirectSpecular*mix(.12,.003,puddle)*rim;outgoingLight*=1.-con*.92*touch;
if(mirror>0.&&vM.w>0.){vec2 m=vM.xy/vM.w+fN.xy*mix(.020,.012,puddle);vec3 r=vec3(0.);float b=mix(.010,.0012,puddle);for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)r+=min(texture2D(mir,m+vec2(float(i),float(j)*2.2)*b,mix(3.,.5,puddle)).rgb,vec3(4.));
float fr=.04+.96*pow(1.-clamp(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)),0.,1.),4.);outgoingLight+=r/25.*mix(fr*.35,fr*.9+.05,puddle)*mirror;}
float edge=smoothstep(fade,fade*.18,gL);diffuseColor.a=k*edge;
#include <opaque_fragment>`);
    };
    this.mesh = new T.Mesh(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), m); this.mesh.receiveShadow = true; this.mesh.renderOrder = -1;
  }
  enableMirror(on: boolean, size = 768) { if (on && !this.rt) this.rt = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); if (!on) { this.rt?.dispose(); this.rt = null; } this.u.mir.value = this.rt?.texture ?? null; this.u.mirror.value = on ? 1 : 0; }
  /** Draws the machine upside down for the wet patches. `hide` lists what a floor should not show. */
  reflect(r: T.WebGLRenderer, scene: T.Scene, c: T.PerspectiveCamera, hide: T.Object3D[]) {
    if (!this.rt || !this.mesh.visible) return; const m = this.cam, F = new T.Matrix4().makeScale(1, -1, 1); m.copy(c, false); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld.copy(F).multiply(c.matrixWorld).multiply(F); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrix.elements[9] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    this.u.mat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); const off = [this.mesh as T.Object3D, ...hide].filter(o => o.visible), old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; off.forEach(o => { o.visible = false; }); r.setRenderTarget(this.rt); r.clear(); r.render(scene, m); r.setRenderTarget(old); r.shadowMap.autoUpdate = false; off.forEach(o => { o.visible = true; }); this.after = () => { r.shadowMap.autoUpdate = sh; };
  }
  after: () => void = () => {};
}
