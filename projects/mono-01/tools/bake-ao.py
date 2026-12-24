"""
Bakes how much of the room each point around the assembled machine can see. The page uses it to darken gaps and
to stop hidden metal from reflecting lights it could not see.

    pip install trimesh embreex numpy
    python projects/mono-01/tools/bake-ao.py          # after model/build.py

Output: public/models/mono-01.ao (gzip), a grid of 4 bytes per cell: open direction (x, y, z) and open share.
"""
import gzip, json, os, struct
import numpy as np, trimesh
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../../..'); STEP, PAD, RAYS = .010, .02, 256
f = open(os.path.join(HERE, '../model/out/mono-01.raw.glb'), 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + n]); b = f[28 + n:]
T = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; V, F, off = [], [], 0
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3}[a['type']]
    return np.frombuffer(b, T[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
for nd in j['nodes']:
    if 'mesh' not in nd: continue
    for p in j['meshes'][nd['mesh']]['primitives']:
        if j['materials'][p['material']]['name'] == 'lens': continue
        v = acc(p['attributes']['POSITION']) + np.array(nd.get('translation', (0, 0, 0))); V.append(v); F.append(acc(p['indices']).reshape(-1, 3).astype(int) + off); off += len(v)
V, F = np.vstack(V), np.vstack(F); lo = V.min(0) - PAD; dim = np.ceil((V.max(0) + PAD - lo) / STEP).astype(int) + 1
from trimesh.ray.ray_pyembree import RayMeshIntersector
rt = RayMeshIntersector(trimesh.Trimesh(V, F, process=False)); N = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
g = np.stack(np.meshgrid(*[np.arange(d) for d in dim], indexing='ij'), -1).reshape(-1, 3) * STEP + lo
k = np.arange(RAYS) + .5; ph = np.pi * (1 + 5 ** .5) * k; y = 1 - 2 * k / RAYS; s = np.sqrt(1 - y * y); dirs = np.stack([s * np.cos(ph), y, s * np.sin(ph)], 1)
open_, back, bent = np.zeros(len(g)), np.zeros(len(g)), np.zeros((len(g), 3))
for d in dirs:
    h = rt.intersects_first(g, np.broadcast_to(d, g.shape)); m = h < 0; open_ += m; bent += m[:, None] * d; hit = ~m; back[hit] += N[h[hit]] @ d > 0
ao = (open_ / RAYS).reshape(dim); bent = (bent / RAYS).reshape(*dim, 3); solid = (back / RAYS > .5).reshape(dim)
# Points inside solid parts take the value of their nearest open neighbours, so surfaces do not pick up black from within.
for _ in range(4):
    w = (~solid).astype(float); aw, bw, c = np.zeros(dim), np.zeros((*dim, 3)), np.zeros(dim)
    for a in range(3):
        for sh in (-1, 1): r = np.roll(w, sh, a); c += r; aw += np.roll(ao * w, sh, a); bw += np.roll(bent * w[..., None], sh, a)
    m = solid & (c > 0); ao[m] = aw[m] / c[m]; bent[m] = bw[m] / c[m][:, None]; solid &= ~m
q = np.concatenate([np.clip(bent * 1.0 * 127.5 + 127.5, 0, 255), ao[..., None] * 255], -1); q = (q / 255 * 31).round() * 255 / 31; q = q.round().astype('u1').transpose(2, 1, 0, 3)
out = os.path.join(ROOT, 'public/models/mono-01.ao'); head = struct.pack('<3I4f', *map(int, dim), *lo, STEP); open(out, 'wb').write(gzip.compress(head + q.tobytes(), 9, mtime=0)); print(dim, len(g), os.path.getsize(out), 'mean', ao.mean())
