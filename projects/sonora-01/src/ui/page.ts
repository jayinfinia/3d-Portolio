import { Engine, bindKeyboard, connectMidi } from '../audio/engine.ts';
import { GROUPS, PARTS } from '../model/parts.ts';
import { PARAMS, PRESETS, WAVES, fromNorm, toNorm, clampParam, PARAM_IDS, type ParamId, type Patch, type Step } from '../params.ts';
import type { Stage } from '../three/stage.ts';
import { voiceLimit } from './bench.ts'; import { Figures } from './figures.ts'; import recorded from './recorded.json';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const engine = new Engine(), fig = new Figures(engine), pin = $('pin'), reduced = matchMedia('(prefers-reduced-motion:reduce)').matches; let stage: Stage | undefined, progress = 0;

// --- Teardown captions, tied to scroll -------------------------------------------------------------------------
const CAPS: [number, number, string, string][] = [
  [.03, .22, 'The case opens from the sides', 'The aluminium cheeks unbolt, then the front and rear panels slide off. Nothing is glued.'],
  [.22, .43, 'Controls lift off their shafts', 'Knobs and button caps are only covers. The moving parts sit on the board below.'],
  [.43, .62, 'The deck and display come up', 'The blue deck has an opening for each control, so no wires run to it.'],
  [.62, .82, 'Every key is a lever', 'Under the 25 keys, a rubber strip closes two contacts per key to sense how fast you play.'],
  [.82, 1.01, 'The electronics', 'The processor, clock and audio converter share the main board. Click any part to see what it does.'],
];
$('caps').innerHTML = CAPS.map(c => `<p><b>${c[2]}</b>${c[3]}</p>`).join('');
const show = pin.parentElement!;
function onScroll() {
  const vh = pin.clientHeight, y = scrollY - show.offsetTop; progress = Math.min(1, Math.max(0, (y - vh * .15) / (vh * 3.6))); const open = progress > .02;
  stage?.setExplode(progress); if (stage) { const m = Math.min(1, progress * 1.6), a = V(view), b = V('apart'), l = (p: number, q: number) => p + (q - p) * m; stage.view = { az: l(a.az, b.az), el: l(a.el, b.el), hw: l(a.hw, b.hw), hh: l(a.hh, b.hh), t: [0, 1, 2].map(i => l(a.t[i], b.t[i])) as [number, number, number] }; place(m); stage.touch(); if (open) engine.panic(); if (progress < .5) stage.select(null); }
  [...$('caps').children].forEach((c, i) => c.classList.toggle('on', progress >= CAPS[i][0] && progress < CAPS[i][1]));
  for (const id of ['intro', 'bar', 'hint']) $(id).classList.toggle('gone', open); if (open) closePanel(); $('back').hidden = progress < .6;
}
let view: 'hero' | 'play' | 'keys' | 'panel' = 'hero', VIEWS: typeof import('../three/stage.ts').VIEWS; const V = (k: keyof typeof VIEWS) => VIEWS[k];
function place(m: number) { if (!stage) return; const small = innerWidth < 900, h = innerHeight; stage.pxShift = small ? (pin.classList.contains('carded') ? h * .2 : (view === 'hero' ? -h * .02 : h * .05) * (1 - m) + h * .06 * m) : h * .045 * (1 - m); stage.pxRight = small ? 0 : innerWidth * ((!$('panel').hidden ? -.13 : view === 'hero' ? .07 : 0) * (1 - m) + (pin.classList.contains('carded') ? -.09 : .09) * m); stage.touch(); }
function setView(v: typeof view) { view = v; pin.classList.toggle('close', v !== 'hero'); document.querySelectorAll<HTMLElement>('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); stage?.setView(V(v)); onScroll(); }
document.querySelectorAll<HTMLElement>('.blueprint').forEach((b, _, all) => b.onclick = () => { if (!stage) return; const on = stage.blueprintTo < .5; stage.blueprintTo = on ? 1 : 0; all.forEach(q => q.setAttribute('aria-pressed', String(on))); stage.touch(); });
document.querySelectorAll<HTMLElement>('[data-v]').forEach(b => b.onclick = () => setView(b.dataset.v as typeof view));

// --- Part inspection -------------------------------------------------------------------------------------------
const major = Object.keys(PARTS).filter(id => PARTS[id].what && !/^(key_\d|step_|wave_[1-3]|knob_(?!cutoff))/.test(id)).concat('key_12');
function card(id: string | null) { const p = id ? PARTS[id] : null; $('card').hidden = !p?.what; pin.classList.toggle('carded', !!p?.what); place(Math.min(1, progress * 1.6)); if (!p) return; $('cGroup').textContent = GROUPS[p.group]; $('cName').textContent = p.name; $('cWhat').textContent = p.what ?? ''; $('cSpec').textContent = p.spec ?? ''; }
const move = (d: number) => { const i = major.indexOf(stage?.selected ?? ''); stage?.select(major[(i + d + major.length) % major.length]); };
$('cPrev').onclick = () => move(-1); $('cNext').onclick = () => move(1); $('inspect').onclick = () => { move(1); $('cNext').focus(); }; $('cardX').onclick = () => stage?.select(null);
$('assemble').onclick = () => { stage?.select(null); scrollTo({ top: show.offsetTop, behavior: reduced ? 'auto' : 'smooth' }); };
addEventListener('keydown', e => { if (e.key === 'Escape') { stage?.select(null); closePanel(); } });

// --- Controls --------------------------------------------------------------------------------------------------
const sel = $<HTMLSelectElement>('preset'); interface Saved { name: string; patch: Partial<Patch>; seq: Step[] } const KEY = 'sonora01.sounds.v1';
const readSaved = (): Saved[] => { try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a.filter(s => typeof s?.name === 'string' && s.patch && s.seq?.length === 16) : []; } catch { return []; } };
let saved = readSaved();
const writeSaved = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode: keep for this visit */ } listSaved(); };
function listSaved() { sel.replaceChildren(...PRESETS.map((p, i) => new Option(p.name, String(i))), new Option('Custom sound', '-1')); sel.value = String(engine.preset); $('saved').replaceChildren(...saved.map((s, i) => { const li = document.createElement('li'), a = document.createElement('button'), d = document.createElement('button'); a.textContent = s.name; a.onclick = () => engine.load(Object.fromEntries(PARAM_IDS.filter(k => k in s.patch).map(k => [k, clampParam(k, Number(s.patch[k]))])), s.seq.map(q => ({ on: !!q.on, note: Math.min(127, Math.max(0, q.note | 0)) }))); d.textContent = 'Delete'; d.setAttribute('aria-label', `Delete ${s.name}`); d.onclick = () => { saved.splice(i, 1); writeSaved(); }; li.append(a, d); return li; })); }
sel.onchange = () => { if (+sel.value >= 0) engine.loadPreset(+sel.value); };
$('saveForm').onsubmit = ev => { ev.preventDefault(); const n = $<HTMLInputElement>('saveName'); const name = n.value.trim(); if (!name) return; saved = saved.filter(s => s.name !== name).concat({ name, patch: { ...engine.patch }, seq: engine.seq }); n.value = ''; writeSaved(); };
const SETS: [string, ParamId[]][] = [['Oscillators', ['wave', 'wave2', 'mix', 'detune']], ['Filter', ['cutoff', 'reso', 'envAmt', 'lfoRate', 'lfoDepth']], ['Envelope', ['attack', 'decay', 'sustain', 'release']], ['Effects', ['delayMix', 'delayTime', 'delayFb', 'space']], ['Output', ['tempo', 'volume']]];
$('sliders').innerHTML = SETS.map(([h, ids]) => `<h4>${h}</h4>` + ids.map(id => id.startsWith('wave') ? `<div class="ctl"><label for="s-${id}">${PARAMS[id].label}</label><select id="s-${id}">${WAVES.map((w, i) => `<option value="${i}">${w}</option>`).join('')}</select></div>` : `<div class="ctl"><label for="s-${id}">${PARAMS[id].label}</label><output id="o-${id}"></output><input type="range" id="s-${id}" min="0" max="1" step="0.005"></div>`).join('')).join('');
const syncCtl = (id: ParamId) => { const s = $<HTMLInputElement>('s-' + id), v = engine.patch[id]; if (id.startsWith('wave')) { s.value = String(Math.round(v)); return; } s.value = String(toNorm(id, v)); s.setAttribute('aria-valuetext', PARAMS[id].fmt(v)); $('o-' + id).textContent = PARAMS[id].fmt(v); };
for (const id of PARAM_IDS) { $<HTMLInputElement>('s-' + id).oninput = ev => { const x = +(ev.target as HTMLInputElement).value; engine.set(id, id.startsWith('wave') ? x : fromNorm(id, x)); }; syncCtl(id); }
let figDirty = true; engine.on('param', (id?: ParamId) => { id ? syncCtl(id) : PARAM_IDS.forEach(syncCtl); figDirty = true; }); engine.on('preset', () => sel.value = String(engine.preset));
engine.on('seq', () => { $('run').textContent = engine.playing ? 'Stop pattern' : 'Play pattern'; $('run').setAttribute('aria-pressed', String(engine.playing)); });
$('run').onclick = () => engine.setPlaying(!engine.playing); $('midi').onclick = () => { void engine.start(); void connectMidi(engine, s => $('midiS').textContent = s); };
const closePanel = () => { $('panel').hidden = true; $('more').setAttribute('aria-expanded', 'false'); if (stage) place(Math.min(1, progress * 1.6)); }; $('more').onclick = () => { const h = $('panel').hidden; $('panel').hidden = !h; $('more').setAttribute('aria-expanded', String(h)); place(Math.min(1, progress * 1.6)); if (h) $('panelX').focus(); }; $('panelX').onclick = () => { closePanel(); $('more').focus(); };
listSaved(); bindKeyboard(engine, () => true);
let lat = 0; engine.on('started', () => fig.latency()); engine.on('note', ({ on }) => { if (!on) { clearTimeout(lat); lat = window.setTimeout(() => fig.latency(), 120); } });

// --- Figures, drawn only while visible --------------------------------------------------------------------------
$('naive').onclick = () => { fig.naive = !fig.naive; $('naive').setAttribute('aria-pressed', String(fig.naive)); fig.settings(); };
let seen = false; new IntersectionObserver(es => { const was = seen; seen = es[0].isIntersecting; if (seen && !was) { figDirty = true; loop(); } }, { rootMargin: '100px' }).observe($('how')); addEventListener('resize', () => { figDirty = true; onScroll(); });
function loop() { if (!seen) return; requestAnimationFrame(loop); if (figDirty) { figDirty = false; fig.settings(); } fig.frame(); }

// --- Results ---------------------------------------------------------------------------------------------------
$('recorded').innerHTML = recorded.rows.map((r: string[]) => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join(''); $('recNote').textContent = recorded.note; $('fixed').textContent = recorded.fixed;
export async function measure() {
  $('benchS').textContent = 'Measuring. Keep this tab open.'; $<HTMLButtonElement>('bench').disabled = true; engine.panic(); if (engine.playing) engine.setPlaying(false); await new Promise(r => setTimeout(r, 60)); const v = voiceLimit(); let fps = 0, draw = 0;
  if (stage) { const s = stage, run = running; s.stop(); s.spinning = true; const t: number[] = []; await new Promise<void>(ok => { const t0 = performance.now(); let last = t0; const f = (now: number) => { if (now > last) t.push(now - last); last = now; const a = performance.now(); s.step(.016); s.render(); draw += performance.now() - a; now - t0 < 2500 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); s.spinning = false; s.spin = 0; draw /= t.length; t.sort((a, b) => a - b); fps = 1000 / t[t.length >> 1]; if (run) s.start(); s.touch(4); }
  const mem = (performance as any).memory?.usedJSHeapSize; const r = { twelve: v.twelve * 100, limit: v.limit, fps, draw, mem: mem ? mem / 1048576 : null };
  const rows: [string, string][] = [['of real time to play 12 voices', `${r.twelve.toFixed(1)}%`], ['voices before using half of one core (estimate)', String(r.limit)]]; if (fps) rows.push(['frames per second with the model turning', fps.toFixed(0)]); if (r.mem) rows.push(['script memory in use', `${r.mem.toFixed(0)} MB`]);
  $('benchR').innerHTML = rows.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join(''); $('benchS').textContent = 'Done. Frame rate cannot go above your screen’s refresh rate.'; $<HTMLButtonElement>('bench').disabled = false; return r;
}
$('bench').onclick = () => void measure();

// --- Load the 3D view -------------------------------------------------------------------------------------------
let running = false;
void (async () => { try { const m = await import('../three/stage.ts'); VIEWS = m.VIEWS; stage = await m.Stage.create({ engine, model: new URL('../models/sonora-01.glb', document.baseURI).href, host: $('host'), reduced, onSelect: card }); onScroll(); stage.jump(); stage.render(); pin.classList.add('ready'); new IntersectionObserver(es => { running = es[0].isIntersecting; running ? stage!.start() : stage!.stop(); }).observe(pin); addEventListener('scroll', onScroll, { passive: true }); }
  catch (err) { console.warn('3D view unavailable', err); const p = document.createElement('p'); p.className = 'fail'; p.textContent = 'This browser cannot show the 3D model. The instrument still works: use your keyboard and “All controls”.'; pin.append(p); show.style.height = 'auto'; }
  Object.assign(window, { sonora: { engine, stage, measure } }); })();
