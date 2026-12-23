import type { Info, Stage as StageT, View } from '../three/stage.ts'; import measured from '../../model/measured.json'; import recorded from './recorded.json'; import spec from '../../model/parts.json';
import { RIG } from '../sim/plant.ts'; import { Sim } from '../sim/sim.ts'; import { GAINS, type Estimator } from '../sim/firmware.ts'; import { estimatorFigure, Scope, torqueFigure } from './figures.ts';
const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!, $$ = <E extends HTMLElement = HTMLElement>(s: string) => [...document.querySelectorAll<E>(s)], body = document.body, deg = 180 / Math.PI, reduced = matchMedia('(prefers-reduced-motion:reduce)').matches, small = () => innerWidth <= 820;
let stage: StageT | undefined, sim = new Sim({ phase: 'off', pitch: 9 / deg }), zone = 'hero', awake = false; const scope = new Scope($<HTMLCanvasElement>('#scope'));

// ---- waking up ---------------------------------------------------------------------------------------------------
function wake() { if (awake) return; awake = true; body.classList.replace('asleep', 'awake'); if (stage) stage.powerTo = 1; setTimeout(() => { if (sim.phase === 'off') sim.phase = 'park'; }, reduced ? 0 : 650); }
$('#wake').onclick = wake;

// ---- picking up parts --------------------------------------------------------------------------------------------
const sizes = measured.parts as Record<string, { size: number[] }>, mv = (s: string) => s[0].toUpperCase() + s.slice(1);
function card(id: string | null) {
  const c = $('#card'); body.classList.toggle('picked', !!id); c.hidden = !id; layout(); if (!id) return; const p = spec.parts.find(p => p.id === id)!, [x, y, z] = sizes[id].size; $('#cN').textContent = p.name; $('#cW').textContent = p.what;
  const dl = $('#cS'); dl.replaceChildren(...[...p.specs, ['Material', p.mat], ['Model size', `${Math.round(y)} × ${Math.round(x)} × ${Math.round(z)} mm`], ['Fixed to', mv(p.attaches)], ['Moves', mv(p.moves)]].map(([a, b]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; d.append(t, v); return d; }));
}
$('#close').onclick = () => stage?.select(null); addEventListener('keydown', e => { if (e.key === 'Escape') stage?.select(null); });
const hop = (n: number) => { if (!stage?.selected) return; const l = spec.parts.map(p => p.id); stage.select(l[(l.indexOf(stage.selected) + n + l.length) % l.length]); }; $('#next').onclick = () => hop(1); $('#prev').onclick = () => hop(-1);
function cells() {
  if (!stage) return; const list: Info[] = stage.cells, box = $('#cells'); if (!box.childElementCount) box.append(...list.map(p => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name.replace(/, (left|right)$/, ''); b.onclick = () => stage!.select(p.id); return b; }));
  [...box.children].forEach((b, i) => { const r = stage!.cellRect(i); Object.assign((b as HTMLElement).style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); });
}

// ---- where the page is decides what the machine does -------------------------------------------------------------
const steps = $$('.track article'), EXP: Record<string, number> = { shock: 0, body: .28, battery: .38, power: .54, motor: .74, all: 1 };
const FOCUS: Record<string, string[] | null> = { shock: null, body: null, battery: ['battery'], power: ['power'], motor: ['motor', 'wheel'], all: null };
let V: Record<string, View>;
function layout() {
  if (!stage) return; const w = innerWidth, h = innerHeight, s = small(), P = stage.pad, set = (l: number, r: number, t: number, b: number) => Object.assign(P, { l, r, t, b }), px = Math.max(20, Math.min(64, w * .04)), n = stage.slots;
  stage.cols = s ? 5 : w / h > 1.5 ? 9 : 8; stage.rows = Math.ceil(n / stage.cols);
  if (stage.selected && s) set(0, 0, 60, h * .5); else if (stage.selected) set(px + Math.min(360, w * .34), px, 60, 20);
  else if (zone === 'parts') set(s ? 6 : px, s ? 6 : px, s ? 150 : 140, 24); else if (zone === 'ride') s ? set(0, 0, 110, Math.min(h * .52, $('.panel').offsetHeight + 12)) : set(20, Math.min(400, w * .36) + px, 80, 30);
  else if (zone === 'hero') s ? set(0, 0, 60, 330) : set(w * .34, 0, 60, 40); else s ? set(0, 0, 60, h * .34) : set(px + 410, 10, 60, 20);
  stage.touch(); cells();
}
function scroll() {
  const h = innerHeight, y = scrollY + h * .5; let z = 'hero', cur: HTMLElement | null = null; for (const a of steps) { const r = a.getBoundingClientRect(); a.classList.toggle('on', r.top < h * .5 && r.bottom > h * .5); if (r.top < h * .62) { cur = a; z = a.dataset.step!; } }
  const pr = $('#parts').getBoundingClientRect(), rr = $('#ride').getBoundingClientRect(); if (pr.top < h * .35) z = 'parts'; if (rr.top < h * .25) z = 'ride'; $('#parts').classList.toggle('on', z === 'parts');
  if (scrollY > 40) wake(); void y; void cur; for (const a of $$<HTMLAnchorElement>('.bar nav a')) a.classList.toggle('on', a.hash === ({ hero: '#machine', ride: '#ride' } as any)[z] || a.hash === '#apart' && !['hero', 'ride'].includes(z));
  const paper = $('.paper').getBoundingClientRect().top; if (stage) paper < 0 ? stage.stop() : stage.start(); if (z !== zone) enter(z);
}
function enter(z: string) {
  const was = zone; zone = z; if (!stage) return; const s = stage; if (s.selected) s.select(null); if (z !== 'hero') mode('real'); const e = z === 'hero' || z === 'ride' ? 0 : z === 'parts' ? 1 : EXP[z]; s.explodeTo = e; s.gridTo = z === 'parts' ? 1 : 0; s.focus = FOCUS[z] ? new Set(FOCUS[z]) : null; s.gone = z === 'motor' ? new Set(['body', 'battery', 'controls', 'power', 'frame', 'suspension']) : z === 'power' ? new Set(['body', 'controls', 'battery', 'suspension', 'wheel', 'motor']) : z === 'battery' ? new Set(['body', 'controls']) : null; s.setView(z === 'parts' ? V.grid : V[z]); s.spinning = z === 'hero' && !reduced; s.marksTo = z === 'ride' ? 1 : 0; if (z !== 'hero') { s.foldTo = 0; $('#fold').setAttribute('aria-pressed', 'false'); }
  if (z === 'ride') { if (sim.phase !== 'ride') fresh(); } else if (was === 'ride') { sim = new Sim({ phase: 'park' }); s.bumps = []; } layout();
}
addEventListener('scroll', scroll, { passive: true }); addEventListener('resize', () => { layout(); figures(true); });

// ---- drawing modes -----------------------------------------------------------------------------------------------
function mode(m: string) { body.classList.toggle('blue', m === 'blue'); for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m)); if (stage) { stage.blueprintTo = m === 'blue' ? 1 : 0; if (m === 'blue') { stage.spinning = false; stage.setView(V.blue); } else if (zone === 'hero') { stage.setView(V.hero); stage.spinning = !reduced; } } }
for (const b of $$('[data-mode]')) b.onclick = () => mode(b.dataset.mode!); $('#fold').onclick = () => { if (stage) { stage.foldTo = stage.foldTo ? 0 : 1; $('#fold').setAttribute('aria-pressed', String(!!stage.foldTo)); stage.touch(); } };
function dims() {
  if (!stage || !body.classList.contains('blue')) return; const box = $('#view').getBoundingClientRect(), hr = $('.hero').getBoundingClientRect(), p = (x: number, y: number, z: number) => { const [a, b] = stage!.project(x, y, z); return [a + box.left - hr.left, b + box.top - hr.top] as const; };
  const L: [number[], number[], string][] = [[[-255, -235, -232], [-255, -235, 462], '694 mm'], [[-240, -290, -232], [240, -290, -232], '480 mm'], [[250, -232, -232], [250, 232, -232], '465 mm wheel']]; let o = ''; for (const [a, b, t] of L) { const [x1, y1] = p(a[0], a[1], a[2]), [x2, y2] = p(b[0], b[1], b[2]), n = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / n * 6, ny = (x2 - x1) / n * 6; o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x1 + nx}" y2="${y1 + ny}"/><line x1="${x2 - nx}" y1="${y2 - ny}" x2="${x2 + nx}" y2="${y2 + ny}"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + 5}">${t}</text>`; } $('#dims').innerHTML = o;
}

// ---- the ride ----------------------------------------------------------------------------------------------------
const say = (t: string, bad = false) => { const e = $('#say'); if (e.textContent !== t) e.textContent = t; e.classList.toggle('bad', bad); }, inp = (id: string) => $<HTMLInputElement>('#' + id); let fallenAt = 0, quiet = 0, note = '';
function fresh() { const est = (document.querySelector<HTMLInputElement>('[name=est]:checked')?.value ?? 'fused') as Estimator; sim = new Sim({ soc: .85, seed: Math.floor(Math.random() * 1e6) }); sim.run(1); sim.estimator = est; for (const i of ['speed', 'hill', 'lean']) inp(i).value = '0'; read(); scope.clear(); if (stage) stage.bumps = []; fallenAt = 0; note = ''; }
function read() { const s = +inp('speed').value, h = +inp('hill').value, l = +inp('lean').value; $('#speedO').textContent = `${s} km/h`; $('#hillO').textContent = h ? `${Math.abs(h)}° ${h > 0 ? 'up' : 'down'}` : 'flat'; $('#leanO').textContent = l ? `${Math.abs(l)}° ${l > 0 ? 'forward' : 'back'}` : 'off'; sim.speed = s / 3.6; sim.slope = h / deg; sim.lean = l / deg; sim.rider = l ? 'lean' : 'speed'; }
for (const i of ['speed', 'hill', 'lean']) inp(i).oninput = () => { read(); note = ''; }; const act = (f: () => void, t: string) => { if (sim.phase === 'fallen') fresh(); f(); note = t; quiet = sim.t + 2.5; };
$('#pushF').onclick = () => act(() => sim.shove(420), 'Shoved from behind. The wheel runs forward to get back under the rider.'); $('#pushB').onclick = () => act(() => sim.shove(-420), 'Shoved from the front. The wheel backs up to get under the rider.'); $('#bump').onclick = () => act(() => { sim.addBump(.045, .45, Math.max(.35, Math.abs(sim.s.v) * .25)); if (sim.s.v < 1 && sim.rider === 'speed') { inp('speed').value = '12'; read(); } if (stage) stage.bumps = sim.bumps; }, 'A 45 mm bump. Watch the spring take it.'); $('#reset').onclick = fresh;
for (const r of $$<HTMLInputElement>('[name=est]')) r.onchange = () => { sim.estimator = r.value as Estimator; note = r.value === 'gyro' ? 'The gyro drifts, so “level” slowly tips and the ride creeps away from the target.' : r.value === 'accel' ? 'Now every push of the motor looks like a change in tilt.' : ''; quiet = sim.t + 8; };
let hud = 0;
function ride(dt: number) {
  const s = sim, S = s.s; scope.push(s, dt); if (s.phase === 'fallen') { fallenAt ||= performance.now(); say(`It fell. ${s.why} Standing it back up.`, true); if (performance.now() - fallenAt > 3200) fresh(); } else if (note && s.t < quiet) say(note); else { note = ''; const kmh = S.v * 3.6; say(s.load > .8 ? 'Close to the most torque the motor can give at this speed.' : kmh > GAINS.tiltBackSpeed * 3.6 ? 'Too fast. The nose is lifting to push the rider back.' : s.rider === 'lean' ? 'Leaning. It speeds up for as long as the lean is held.' : Math.abs(kmh - s.speed * 3.6) > 3 ? (kmh < s.speed * 3.6 ? 'Leaning forward to speed up.' : 'Leaning back to slow down. The battery is charging.') : s.speed ? 'Cruising.' : 'The rider is standing still. Give them a speed, or a shove.'); }
  if ((hud += dt) < .08) return; hud = 0; const f = (v: number, d = 0) => { const t = v.toFixed(d); return +t === 0 ? (0).toFixed(d) : t.replace('-', '−'); }; $('#tV').textContent = `${f(S.v * 3.6)} km/h`; $('#tP').textContent = `${f(S.th * deg, 1)}°`; $('#tR').textContent = `${f(S.thd * deg)}°/s`; $('#tT').textContent = `${f(s.tau)} N·m`; $('#tW').textContent = `${f(S.v / RIG.R * 60 / (2 * Math.PI))} rpm`; $('#tB').textContent = `${f(s.drive.soc * 100, 2)}%`; scope.draw();
}
function frame(dt: number) {
  const s = stage!, p = s.pose, S = sim.s; if (!awake) { p.pitch = S.th; return false; } if (zone !== 'hero' && zone !== 'ride') { p.rider = 0; p.brake = 0; if (zone === 'shock') { const t = performance.now() / 1000; p.travel = reduced ? 0 : 18 + 34 * Math.sin(t * 2.1) * Math.sin(t * .7); p.pitch *= .9; p.heave = 0; return !reduced; } p.travel *= .9; p.pitch *= .9; p.heave *= .9; return Math.abs(p.travel) > .1; }
  sim.advance(dt); p.pitch = S.th; p.x = S.x; p.travel = Math.max(-spec.dimensions.sag, Math.min(spec.dimensions.bump, sim.travel)); p.heave = S.zs - (sim.phase === 'park' ? .0046 : 0); /* the unloaded tire is a little rounder, which the model does not show */ p.lean = S.lam; p.rider += ((zone === 'ride' ? 1 : 0) - p.rider) * Math.min(1, dt * 5); const br = sim.tau * S.v < -4 ? Math.min(1, -sim.tau * Math.sign(S.v) / 25) : 0; p.brake += (br - p.brake) * Math.min(1, dt * 12); if (zone === 'ride') ride(dt); return true;
}

// ---- figures and results -----------------------------------------------------------------------------------------
let drawn = false; function figures(again = false) { if (again && !drawn) return; drawn = true; const e = estimatorFigure($<HTMLCanvasElement>('#figEst')); $('#figEstN').textContent = `Typical error: ${e.fused.toFixed(1)}° blended, ${e.accel.toFixed(1)}° accelerometer. The gyro is off by ${e.gyro.toFixed(0)}° at the end.`; torqueFigure($<HTMLCanvasElement>('#figTq')); }
new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); document.fonts.ready.then(() => figures()); } }, { rootMargin: '400px' }).observe($('#how'));
const table = (id: string, rows: string[][]) => $(id).replaceChildren(...rows.map(r => { const t = document.createElement('tr'); t.append(...r.map(c => { const d = document.createElement('td'); d.textContent = c; return d; })); return t; })); table('#simT', recorded.sim); table('#pageT', recorded.page);
$('#bench').onclick = async () => { if (!stage) { $('#benchO').textContent = '3D is not available on this device.'; return; } const o = $('#benchO'); o.textContent = 'Testing. Keep this tab in front.'; const s = stage; s.start(); const t: number[] = []; let last = performance.now(), end = last + 6000; await new Promise<void>(ok => { const f = (n: number) => { t.push(n - last); last = n; s.touch(3); n < end ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); const v = t.slice(5).sort((a, b) => a - b), m = new Sim(); m.speed = 5; const t0 = performance.now(); m.run(10); const cpu = (performance.now() - t0) / 10; o.textContent = `${(1000 / v[v.length >> 1]).toFixed(0)} frames per second, slowest 5% at ${(1000 / v[Math.floor(v.length * .95)]).toFixed(0)}. Simulating one second takes ${cpu.toFixed(1)} ms. ${Math.round(s.renderer.domElement.width)} × ${Math.round(s.renderer.domElement.height)} pixels.`; scroll(); };

// ---- start -------------------------------------------------------------------------------------------------------
async function boot() {
  try {
    const { Stage, VIEWS } = await import('../three/stage.ts'); V = { ...VIEWS, blue: { ...VIEWS.hero, az: .62, el: .16, hw: .50, hh: .50 } }; const light = small() || (navigator as any).deviceMemory < 4;
    stage = await Stage.create({ host: $('#view'), model: new URL('../models/mono-01.glb', document.baseURI).href, reduced, light, onSelect: card }); stage.onTick = frame; stage.onFrame = dims; stage.spinning = !reduced; if (awake) stage.powerTo = 1; zone = ''; scroll(); if (!zone) enter('hero'); layout(); stage.jump(); stage.render(); body.classList.add('ready'); Object.assign(window, { mono: { stage, get sim() { return sim; }, wake, enter } });
  } catch (e) { console.warn('3D view unavailable, keeping the picture', e); body.classList.add('flat'); wake(); }
}
void boot(); if (reduced) wake();
