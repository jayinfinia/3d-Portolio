import { voiceLimit } from '../src/ui/bench.ts'; import os from 'node:os';
const r = [1, 2, 3].map(() => voiceLimit()).sort((a, b) => a.twelve - b.twelve)[1];
console.log(`${os.cpus()[0].model}, Node ${process.version}\n12 voices: ${(r.twelve * 100).toFixed(2)}% of real time\nper voice: ${(r.per * 100).toFixed(3)}%\nfixed (effects): ${(r.fixed * 100).toFixed(2)}%\nvoices at 50% of one core: ${r.limit}`);
