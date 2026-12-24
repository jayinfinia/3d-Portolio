/** The air in the room: a nearly black backdrop, light beams with drifting haze, and dust that lights up inside them. */
import * as T from 'three';
const HASH = 'float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}';
export function backdrop() {
  const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: 1.6 }, o: { value: new T.Vector2(.5, .5) }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 u;uniform float a,k;uniform vec2 o;void main(){vec2 d=(u-o)*vec2(a,1.);float g=exp(-dot(d,d)*3.2);gl_FragColor=vec4(mix(vec3(.0007,.0016,.0030),vec3(.0032,.0085,.0145),g*k),1.);}' });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = -10; return q;
}
/** A cone of lit haze along +Z. Thicker near the lamp, soft at the rim, and slowly moving. */
export class Beam {
  readonly mesh: T.Mesh; readonly u = { k: { value: 0 }, t: { value: 0 }, c: { value: new T.Color() }, l: { value: 1 }, r0: { value: 0 }, r1: { value: 1 }, grain: { value: null as T.Texture | null }, cam: { value: new T.Vector3() } };
  constructor(len: number, r0: number, r1: number, color: number, grain: T.Texture) {
    Object.assign(this.u.l, { value: len }); this.u.r0.value = r0; this.u.r1.value = r1; this.u.c.value.set(color); this.u.grain.value = grain; const g = new T.CylinderGeometry(r1 * 1.02, r0 * 1.02, len, 48, 1, false).translate(0, len / 2, 0).rotateX(Math.PI / 2);
    // Marches the view ray through the cone, so the beam looks right from every side, also from inside it.
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, side: T.BackSide, blending: T.AdditiveBlending, uniforms: this.u, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 cam,c;uniform float k,t,l,r0,r1;uniform sampler2D grain;${HASH}
void main(){vec3 d=normalize(p-cam);float far=length(p-cam);float s=(r1-r0)/l;
/* cone radius r0+s*z: entry and exit of the ray */
float a=dot(d.xy,d.xy)-s*s*d.z*d.z,rz=r0+s*cam.z,b=dot(cam.xy,d.xy)-rz*s*d.z,cc=dot(cam.xy,cam.xy)-rz*rz,q=b*b-a*cc;float t0=0.;if(q>0.){float w=sqrt(q);float e0=(-b-w)/a,e1=(-b+w)/a;t0=max(0.,min(e0,e1));if(t0>=far)t0=0.;}
float sum=0.;float n=14.;float st=(far-t0)/n;float j=h(gl_FragCoord.xy+t);for(float i=0.;i<14.;i++){vec3 x=cam+d*(t0+(i+j)*st);float z=x.z;if(z<0.||z>l)continue;float R=r0+s*z;float e=length(x.xy)/R;float body=exp(-e*e*3.2)*smoothstep(1.,.6,e);float fall=r0*r0*6./(R*R+r0*r0*1.2)*pow(1.-z/l,1.4);float hz=.45+1.1*texture2D(grain,vec2(z*.55-t*.012,x.y*.8+x.x*.35+t*.006)).r;sum+=body*fall*hz*st;}
gl_FragColor=vec4(c*sum*k,1.);}` });
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    const inv = new T.Matrix4(); this.mesh.onBeforeRender = (_r, _s, camera) => { this.u.cam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(this.mesh.matrixWorld).invert()); (m as T.ShaderMaterial).uniformsNeedUpdate = true; };
  }
}
export function glow(color: number) {
  const N = 128, d = new Float32Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 63.5, y - 63.5) / 64, e = Math.max(0, 1 - r), v = (Math.exp(-r * r * 160) + .16 * Math.exp(-r * r * 26) + .03 * Math.exp(-r * r * 6)) * e * e; d.fill(v, (y * N + x) * 4, (y * N + x) * 4 + 4); } const t = new T.DataTexture(d, N, N, T.RGBAFormat, T.HalfFloatType); t.image.data = Uint16Array.from(d, T.DataUtils.toHalfFloat) as never; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
  return new T.Sprite(new T.SpriteMaterial({ map: t, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
}
/** Dust in the air. It is almost invisible until it drifts through the beam. */
export class Dust {
  readonly points: T.Points; readonly u = { t: { value: 0 }, k: { value: 0 }, px: { value: 800 }, from: { value: new T.Vector3() }, dir: { value: new T.Vector3(0, 0, 1) }, tan: { value: .27 }, c: { value: new T.Color(0xcfe4ff) } };
  constructor(n = 420, box = new T.Vector3(3.2, 1.5, 4.2)) {
    const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1));
    this.points = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...this.u, box: { value: box } }, vertexShader: `attribute float s;uniform vec3 box,from,dir;uniform float t,px,tan;varying float a;void main(){vec3 q=fract(position+vec3(sin(t*.05+s*40.)*.02,t*.0035*(.4+s),t*.004*(s-.5)));vec3 w=(q-vec3(.5,0.,.35))*box;vec3 d=w-from;float z=dot(d,dir);float e=length(d-dir*z)/max(.02,.04+z*tan);a=(.035+2.4*step(0.,z)*exp(-e*e*2.5)/(1.+z*z*2.))*(.3+.7*s)*smoothstep(0.,.1,q.y)*smoothstep(1.,.85,q.y);vec4 v=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*v;float r=px*(.0012+.0022*s*s)/-v.z;a*=min(1.,r*r*.6);gl_PointSize=max(1.4,r);}`, fragmentShader: 'uniform vec3 c;uniform float k;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*a*k*smoothstep(1.,.1,d),1.);}' })); this.points.frustumCulled = false; this.points.renderOrder = 6;
  }
}
