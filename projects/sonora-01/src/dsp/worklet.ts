import { Synth } from './core.ts';
declare const sampleRate: number; declare const currentTime: number;
declare class AudioWorkletProcessor { port: MessagePort }
declare function registerProcessor(name: string, c: unknown): void;

class SonoraProcessor extends AudioWorkletProcessor {
  synth = new Synth(sampleRate); n = 0; pings: number[] = [];
  constructor() { super(); this.port.onmessage = e => handle(this.synth, e.data, id => this.pings.push(id)); }
  process(_: Float32Array[][], out: Float32Array[][]) {
    const [L, R] = out[0];
    this.synth.render(L, R ?? new Float32Array(L.length));
    while (this.pings.length) this.port.postMessage({ t: 'pong', id: this.pings.pop() });
    if (++this.n % 8 === 0) { const s = this.synth; this.port.postMessage({ t: 'state', voices: s.active, step: s.playing ? s.stepIndex : -1, stolen: s.stolen, peak: s.peak }); }
    return true;
  }
}
export function handle(s: Synth, m: any, ping: (id: number) => void) {
  switch (m.t) {
    case 'on': s.noteOn(m.n, m.v); if (m.id) ping(m.id); break;
    case 'off': s.noteOff(m.n); break;
    case 'allOff': s.allOff(); break;
    case 'param': s.setParam(m.id, m.v); break;
    case 'patch': s.setPatch(m.p); break;
    case 'seq': s.seq = m.seq; break;
    case 'play': s.setPlaying(m.on); break;
  }
}
registerProcessor('sonora', SonoraProcessor);
