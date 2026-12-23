# Turns the solids into Blender objects, checks them, and writes the GLB. Executed by machine.py.
from mathutils.bvhtree import BVHTree
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True); INFO = {p['id']: p for p in SPEC['parts']}
assert set(P) == set(INFO), (set(P) ^ set(INFO))
bpy.ops.wm.read_factory_settings(use_empty=True)
root = bpy.data.objects.new('mono_01', None); bpy.context.scene.collection.objects.link(root); OBJ = {}

def join(solids):
    mats = []; V, F, M = [], [], []
    for s in solids:
        if s.m not in mats: mats.append(s.m)
        b = len(V); V += s.v.tolist(); F += [tuple(i + b for i in f) for f in s.f]; M += [mats.index(s.m)] * len(s.f)
    return V, F, M, mats
def fix_normals(s):
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in s.v]
    for f in s.f:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bm.verts.index_update(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); s.f = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return s
for id, p in P.items():
    for s in p['s']: fix_normals(s)
    V, F, M, mats = join(p['s']); piv = np.array(p['pivot'], float); me = bpy.data.meshes.new(id); me.from_pydata(((np.array(V) - piv) / 1000).tolist(), [], F)
    for m in mats: me.materials.append(material(m))
    me.polygons.foreach_set('material_index', M); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.update(); me.set_sharp_from_angle(angle=math.radians(32))
    ob = bpy.data.objects.new(id, me); bpy.context.scene.collection.objects.link(ob); ob.parent = root; ob.location = piv / 1000; OBJ[id] = ob
    if p['morph']:
        ob.shape_key_add(name='Basis'); k = ob.shape_key_add(name='bump'); mv = np.concatenate([s.v for s in p['morph']]); assert len(mv) == len(V), id
        for a, b in zip(k.data, (mv - piv) / 1000): a.co = b
    else:
        w = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 80

# ---- sizes, triangle counts and clash check -------------------------------------------------------------------
sizes = {}; tris = 0; dg = bpy.context.evaluated_depsgraph_get()
for id, ob in OBJ.items():
    v = np.concatenate([s.v for s in P[id]['s']]); n = sum(len(f) - 2 for s in P[id]['s'] for f in s.f); tris += n; sizes[id] = {'size': [round(float(x), 1) for x in v.max(0) - v.min(0)], 'tris': n}
FIXED_TO_WHEEL = {p['id'] for p in SPEC['parts'] if p['group'] in ('wheel', 'motor')} | {'carriage_l', 'carriage_r', 'shaft_l', 'shaft_r'}
FLEX = {'spring_l', 'spring_r', 'harness'}
OK = [tuple(x) for x in SPEC.get('contacts', [])]
def tree(id, dz=0, fold=0):
    V, F, _, _ = join(P[id]['s']); V = np.array(V)
    if id in FLEX and dz: V = V + (np.concatenate([s.v for s in P[id]['morph']]) - V) * dz / 60
    elif id in FIXED_TO_WHEEL: V = V + (0, 0, dz)
    if fold: sg = 1 if id.endswith('_l') else -1; a = -math.radians(fold) * sg; c = np.array((HX * sg, 0, HZ)); V = (V - c) @ np.array(Matrix.Rotation(a, 3, 'Y')).T + c
    return BVHTree.FromPolygons(V.tolist(), F), V.min(0), V.max(0), V, F
def clashes(dz=0, fold=0, only=None):
    T = {i: tree(i, dz, fold if i.startswith('pedal') else 0) for i in P}; out = {}; ids = sorted(P)
    for a in range(len(ids)):
        for b in range(a + 1, len(ids)):
            A, B = ids[a], ids[b]
            if only and A not in only and B not in only: continue
            if (T[A][1] > T[B][2]).any() or (T[B][1] > T[A][2]).any(): continue
            hit = T[A][0].overlap(T[B][0])
            if hit:
                # depth: how far the touching faces reach into each other, by bounding box
                fa = [i for i, _ in hit]; q = np.concatenate([T[A][3][list(T[A][4][i])] for i in set(fa)]); out[(A, B)] = (len(hit), q.min(0).round(0).tolist(), q.max(0).round(0).tolist())
    return out
if '--check' in sys.argv:
    for nm, a in (('at rest', {}), ('full bump +63', dict(dz=63)), ('full droop -27', dict(dz=-27)), ('pedals half folded', dict(fold=44)), ('pedals folded', dict(fold=88))):
        c = clashes(**a, only=None if nm == 'at rest' else ({'pedal_l', 'pedal_r'} if 'pedal' in nm else FIXED_TO_WHEEL | FLEX)); c = {k: v for k, v in c.items() if k not in OK and k[::-1] not in OK}; print(f'{nm}: {len(c)} clashes'); [print('   ', *k, v) for k, v in c.items() if not (k[0].endswith('_r') and k[1].endswith('_r'))]
json.dump({'triangles': tris, 'parts': sizes}, open(os.path.join(HERE, 'measured.json'), 'w'), indent=0)
print('parts', len(P), 'triangles', tris); print(sorted(((v['tris'], k) for k, v in sizes.items()), reverse=True)[:14])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'mono-01.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'mono-01.raw.glb'), export_format='GLB', export_apply=False, export_yup=True, export_texcoords=False, export_normals=True, export_morph=True, export_morph_normal=True, export_animations=False, export_materials='EXPORT')
