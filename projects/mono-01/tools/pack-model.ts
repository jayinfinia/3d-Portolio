/** Compresses the Blender export into public/models/mono-01.glb. Run after model/build.py: npm run model:mono */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready; const src = new URL('../model/out/mono-01.raw.glb', import.meta.url).pathname, out = 'public/models/mono-01.glb';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(src);
await doc.transform(dedup(), weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8 }));
mkdirSync('public/models', { recursive: true }); writeFileSync(out, await io.writeBinary(doc)); let tris = 0, prims = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { prims++; tris += p.getIndices()!.getCount() / 3; }
console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(2)} MB, ${tris} triangles, ${prims} draw calls`);
