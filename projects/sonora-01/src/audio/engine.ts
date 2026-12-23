import workletUrl from '../dsp/worklet.ts?worker&url';
import { Synth } from '../dsp/core.ts';
import { PRESETS, defaultPatch, clampParam, type ParamId, type Patch, type Step } from '../params.ts';

type Ev = 'param' | 'note' | 'seq' | 'state' | 'started' | 'preset';
export interface EngineState { voices: number; step: number; stolen: number; peak: number }

/** The page's one source of truth for the sound. The 3D knobs, HTML controls, MIDI and keyboard all go through here. */
export class Engine {
  patch: Patch = defaultPatch(); seq: Step[] = PRESETS[0].seq.map(s => ({ ...s })); preset = 0;
  playing = false; lastNote = 60; state: EngineState = { voices: 0, step: -1, stolen: 0, peak: 0 };
  ctx?: AudioContext; analyser?: AnalyserNode; mode: 'off' | 'worklet' | 'fallback' = 'off'; roundTrip: number[] = [];
  private node?: AudioNode; private send: (m: any) => void = () => {}; private starting?: Promise<void>;
  private holds = new Map<number, Set<string>>(); private subs = new Map<Ev, Set<(d?: any) => void>>(); private pingAt = new Map<number, number>(); private pingId = 1;

  on(e: Ev, f: (d?: any) => void) { if (!this.subs.has(e)) this.subs.set(e, new Set()); this.subs.get(e)!.add(f); return () => { this.subs.get(e)!.delete(f); }; }
  private emit(e: Ev, d?: any) { this.subs.get(e)?.forEach(f => f(d)); }

  /** Must be called from a user gesture. Nothing audio related exists before this. */
  start(): Promise<void> {
    if (this.starting) { if (this.ctx?.state === 'suspended') void this.ctx.resume(); return this.starting; }
    return this.starting = (async () => {
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' }); const resumed = ctx.resume();
      const an = this.analyser = ctx.createAnalyser(); an.fftSize = 4096; an.connect(ctx.destination);
      const onMsg = (m: any) => {
        if (m.t === 'pong') { const t = this.pingAt.get(m.id); if (t) { this.roundTrip.push(performance.now() - t); if (this.roundTrip.length > 50) this.roundTrip.shift(); this.pingAt.delete(m.id); } }
        else { this.state = m; this.emit('state', m); }
      };
      try {
        await ctx.audioWorklet.addModule(workletUrl);
        const n = new AudioWorkletNode(ctx, 'sonora', { numberOfInputs: 0, outputChannelCount: [2] });
        n.port.onmessage = e => onMsg(e.data); this.send = m => n.port.postMessage(m); this.node = n; this.mode = 'worklet';
      } catch (err) { // Older or locked-down browsers: same algorithm on the page thread, with a bigger buffer.
        console.warn('AudioWorklet unavailable, using fallback', err);
        const s = new Synth(ctx.sampleRate), n = ctx.createScriptProcessor(1024, 0, 2); let k = 0;
        n.onaudioprocess = e => { s.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)); if (++k % 2 === 0) onMsg({ t: 'state', voices: s.active, step: s.playing ? s.stepIndex : -1, stolen: s.stolen, peak: s.peak }); };
        this.send = m => { switch (m.t) { case 'on': s.noteOn(m.n, m.v); break; case 'off': s.noteOff(m.n); break; case 'allOff': s.allOff(); break; case 'param': s.setParam(m.id, m.v); break; case 'patch': s.setPatch(m.p); break; case 'seq': s.seq = m.seq; break; case 'play': s.setPlaying(m.on); } };
        this.node = n; this.mode = 'fallback';
      }
      this.send({ t: 'patch', p: this.patch }); this.send({ t: 'seq', seq: this.seq }); if (this.playing) this.send({ t: 'play', on: true });
      this.node.connect(an); await resumed;
      for (const n of this.holds.keys()) this.send({ t: 'on', n, v: .75 }); // keys pressed while starting up
      this.emit('started');
    })();
  }
  /** `src` names who holds the key (a pointer, a keyboard key, a MIDI port) so two sources cannot cut each other off. */
  noteOn(n: number, v = .75, src = 'ui') {
    if (n < 0 || n > 127) return; let h = this.holds.get(n); const fresh = !h; if (!h) this.holds.set(n, h = new Set()); h.add(src); this.lastNote = n;
    if (fresh) { void this.start(); if (this.mode !== 'off') { const id = this.pingId++; this.pingAt.set(id, performance.now()); this.send({ t: 'on', n, v, id }); } this.emit('note', { n, on: true }); }
  }
  noteOff(n: number, src = 'ui') { const h = this.holds.get(n); if (!h?.delete(src) || h.size) return; this.holds.delete(n); this.send({ t: 'off', n }); this.emit('note', { n, on: false }); }
  /** Safety net for lost focus, hidden tabs and disconnected MIDI. */
  panic() { const ns = [...this.holds.keys()]; this.holds.clear(); this.send({ t: 'allOff' }); ns.forEach(n => this.emit('note', { n, on: false })); }
  set(id: ParamId, v: number) { v = clampParam(id, v); if (this.patch[id] === v) return; this.patch[id] = v; this.send({ t: 'param', id, v }); this.emit('param', id); }
  load(patch: Partial<Patch>, seq?: Step[], preset = -1) { // volume belongs to the listener, not the preset
    this.patch = { ...defaultPatch(), ...patch, volume: this.patch.volume }; if (seq) this.seq = seq.map(s => ({ ...s })); this.preset = preset;
    this.send({ t: 'patch', p: this.patch }); this.send({ t: 'seq', seq: this.seq }); this.emit('param'); this.emit('seq'); this.emit('preset');
  }
  loadPreset(i: number) { const p = PRESETS[i]; this.load(p.patch, p.seq, i); }
  toggleStep(i: number) { const s = this.seq[i]; s.on = !s.on; if (s.on) s.note = this.lastNote; this.send({ t: 'seq', seq: this.seq }); this.emit('seq'); }
  setPlaying(on: boolean) { this.playing = on; if (on) void this.start(); this.send({ t: 'play', on }); this.emit('seq'); }
  latency() { const c = this.ctx; if (!c) return null; const s = [...this.roundTrip].sort((a, b) => a - b); return { sampleRate: c.sampleRate, block: 128 / c.sampleRate * 1000, base: c.baseLatency * 1000, output: (c.outputLatency || 0) * 1000, message: s.length ? s[s.length >> 1] : null, notes: s.length }; }
}

const ROWS = 'awsedftgyhujkolp;\''; // piano layout across the home row
export function bindKeyboard(e: Engine, enabled: () => boolean) {
  let oct = 0; const down = new Map<string, number>();
  addEventListener('keydown', ev => {
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || !enabled()) return; const t = ev.target as HTMLElement;
    if (t.closest?.('input:not([type=range]),textarea,select,[contenteditable]')) return;
    const k = ev.key.toLowerCase(); if (k === 'z') oct = Math.max(-2, oct - 1); if (k === 'x') oct = Math.min(2, oct + 1);
    const i = ROWS.indexOf(k); if (i < 0 || k.length > 1) return; if (k === "'") ev.preventDefault();
    const n = 60 + oct * 12 + i; down.set(ev.code, n); e.noteOn(n, .75, 'kb' + ev.code);
  });
  addEventListener('keyup', ev => { const n = down.get(ev.code); if (n !== undefined) { down.delete(ev.code); e.noteOff(n, 'kb' + ev.code); } });
  addEventListener('blur', () => { down.clear(); e.panic(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { down.clear(); e.panic(); if (e.playing) e.setPlaying(false); } });
}
/** Returns a short status for the page. */
export async function connectMidi(e: Engine, status: (s: string) => void) {
  if (!navigator.requestMIDIAccess) return status('This browser has no MIDI support. Chrome, Edge and Firefox do.');
  try {
    const m = await navigator.requestMIDIAccess();
    const bind = () => { const ins = [...m.inputs.values()]; status(ins.length ? `Connected: ${ins.map(i => i.name).join(', ')}` : 'No MIDI keyboard found. Plug one in and it will connect.');
      for (const i of ins) i.onmidimessage = ev => { const [s, n, v] = ev.data!; const c = s & 0xf0; if (c === 0x90 && v) e.noteOn(n, .3 + .7 * v / 127, 'midi' + i.id); else if (c === 0x80 || c === 0x90) e.noteOff(n, 'midi' + i.id); else if (c === 0xb0 && n === 1) e.set('lfoDepth', v / 127); else if (c === 0xb0 && n === 74) e.set('cutoff', 60 * Math.pow(16000 / 60, v / 127)); else if (c === 0xb0 && n === 123) e.panic(); }; };
    m.onstatechange = () => { e.panic(); bind(); }; bind();
  } catch { status('MIDI access was not allowed.'); }
}
