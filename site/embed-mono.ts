/**
 * Homepage version of MONO-01. Costs one image until the visitor gets near it.
 * Then the 3D code loads, the machine turns, and scrolling past it takes it apart. The simulation stays on its own page.
 */
import type { Stage } from '../projects/mono-01/src/three/stage.ts';
const box = document.getElementById('unicycle')!, host = document.getElementById('unicycleHost')!, sec = document.getElementById('mono')!, reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
let stage: Stage | undefined;
async function load() {
  try {
    const { Stage: S, VIEWS } = await import('../projects/mono-01/src/three/stage.ts'); const s = stage = await S.create({ host, model: new URL('models/mono-01.glb', document.baseURI).href, light: true, reduced }); s.powerTo = 1;
    const fit = () => { Object.assign(s.pad, innerWidth <= 900 ? { l: 0, r: 0, t: 20, b: innerHeight * .36 } : { l: innerWidth * .36, r: 0, t: 30, b: 30 }); s.touch(4); };
    const scroll = () => { const r = sec.getBoundingClientRect(), t = Math.min(1, Math.max(0, (-r.top - innerHeight * .15) / (r.height - innerHeight * 1.3))), open = t > .02; s.explodeTo = t; s.spinning = !open && !reduced; s.setView(open ? VIEWS.all : VIEWS.hero); };
    addEventListener('resize', fit); addEventListener('scroll', scroll, { passive: true }); fit(); scroll(); s.jump(); s.render(); box.classList.add('ready'); new IntersectionObserver(es => es[0].isIntersecting ? s.start() : s.stop()).observe(box); Object.assign(window, { monoHome: s });
  } catch (e) { console.warn('3D view unavailable, keeping the picture', e); }
}
const near = new IntersectionObserver(es => { if (es[0].isIntersecting) { near.disconnect(); void load(); } }, { rootMargin: '400px' }); near.observe(box);
