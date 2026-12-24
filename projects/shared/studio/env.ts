/** The dark studio that metal reflects. Narrow strip lights in a black room, so surfaces go from black to bright over a short distance. */
import * as T from 'three';
export interface Strip { w: number; h: number; at: [number, number, number]; i: number; c: [number, number, number] }
const COOL: Strip['c'] = [.70, .86, 1], WHITE: Strip['c'] = [.94, .97, 1];
export const STRIPS: Strip[] = [
  { w: 9, h: 1.1, at: [0, 9, -3.4], i: 30, c: WHITE }, { w: 5, h: .5, at: [1.5, 8.6, 3.2], i: 13, c: WHITE }, // overhead
  { w: .9, h: 11, at: [10, 3, -5.5], i: 26, c: COOL }, { w: .9, h: 11, at: [-10, 3, -5], i: 28, c: COOL }, // edges, from behind
  { w: .8, h: 7, at: [7.2, 4.5, 7.2], i: 11, c: WHITE }, { w: .5, h: 7, at: [-7, 3.5, 7.5], i: 5, c: COOL }, // front
];
export function studioEnv(r: T.WebGLRenderer, strips = STRIPS, size = 512) {
  const s = new T.Scene(), vs = 'varying vec3 d;varying vec2 u;void main(){d=position;u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  s.add(new T.Mesh(new T.SphereGeometry(20, 32, 24), new T.ShaderMaterial({ side: T.BackSide, vertexShader: vs, fragmentShader: 'varying vec3 d;void main(){vec3 n=normalize(d);float up=smoothstep(-.1,1.,n.y);vec3 c=mix(vec3(.0035,.0055,.0085),vec3(.030,.045,.065),up*up);c+=vec3(.05,.07,.10)*pow(max(0.,dot(n,normalize(vec3(.5,.45,.75)))),6.);gl_FragColor=vec4(c,1.);}' })));
  for (const l of strips) { const m = new T.Mesh(new T.PlaneGeometry(l.w, l.h), new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false, uniforms: { c: { value: new T.Vector3(...l.c).multiplyScalar(l.i) } }, vertexShader: vs, fragmentShader: 'varying vec2 u;uniform vec3 c;void main(){vec2 e=1.-smoothstep(vec2(.6),vec2(1.),abs(u));gl_FragColor=vec4(c*e.x*e.y,1.);}' })); m.position.set(...l.at); m.lookAt(0, 0, 0); s.add(m); }
  const p = new T.PMREMGenerator(r), t = p.fromScene(s, 0, .1, 100, { size }).texture; p.dispose(); s.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose(); } }); return t;
}
