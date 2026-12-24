/**
 * Homepage version of SONORA-01. Costs one image until the visitor gets near it.
 * Then the 3D code loads, the model turns, and scrolling past it opens the case.
 */
import { Engine } from '../projects/sonora-01/src/audio/engine.ts';
import type { Stage } from '../projects/sonora-01/src/three/stage.ts';
const box = document.getElementById('synth')!, host = document.getElementById('synthHost')!, sec = document.getElementById('sonora')!; const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
let stage: Stage | undefined, idle = 0, loading = false, facing = false;
async function load() {
  if (loading) return; loading = true;
  try {
    const { Stage: S, VIEWS } = await import('../projects/sonora-01/src/three/stage.ts'); const engine = new Engine();
    const home = { ...VIEWS.hero, soft: 0, az: 0, el: .56, hw: innerWidth < 900 ? 2.35 : 3, hh: 1.9 }, play = { ...VIEWS.play, hw: 1.95 }, apart = { ...VIEWS.apart, hh: 2.5 };
    /** Face the visitor while they play, then go back to turning. */
    const face = () => { facing = true; stage!.spinning = false; if (stage!.view !== play) stage!.setView(play); clearTimeout(idle); idle = window.setTimeout(() => { if (engine.state.voices) return face(); facing = false; stage!.setView(home); stage!.spinning = !reduced; }, 5000); };
    stage = await S.create({ engine, model: new URL('models/sonora-01.glb', document.baseURI).href, host, view: home, spin: true, reduced, onTouch: face });
    engine.on('note', face);
    /** Slides the picture away from the words. */
    const fit = () => { const small = innerWidth < 900, open = sec.classList.contains('open'); stage!.pxRight = small || open ? 0 : innerWidth * .15; stage!.pxShift = small ? 0 : open ? 0 : -innerHeight * .08; stage!.touch(); }; addEventListener('resize', fit); fit(); stage.jump(); stage.render(); box.classList.add('ready');
    const scroll = () => { const r = sec.getBoundingClientRect(), t = Math.min(1, Math.max(0, (-r.top - innerHeight * .12) / (r.height - innerHeight * 1.25))), open = t > .03; stage!.setExplode(t * .999); if (open) { engine.panic(); clearTimeout(idle); facing = false; stage!.spinning = false; stage!.view = apart; } else if (!facing) { stage!.view = home; stage!.spinning = !reduced; } sec.classList.toggle('open', open); fit(); };
    addEventListener('scroll', scroll, { passive: true }); scroll(); new IntersectionObserver(es => es[0].isIntersecting ? stage!.start() : stage!.stop()).observe(box);
    addEventListener('blur', () => engine.panic()); document.addEventListener('visibilitychange', () => document.hidden && engine.panic()); Object.assign(window, { sonora: { engine, stage } });
  } catch (e) { console.warn('3D view unavailable, keeping the picture', e); }
}
const near = new IntersectionObserver(es => { if (es[0].isIntersecting) { near.disconnect(); 'requestIdleCallback' in window ? requestIdleCallback(() => void load(), { timeout: 800 }) : setTimeout(() => void load(), 200); } }, { rootMargin: '300px' }); near.observe(box);
