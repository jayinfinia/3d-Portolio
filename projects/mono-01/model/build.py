"""
MONO-01 geometry. Builds every part from model/parts.json and writes a GLB plus measured sizes.

    pip install bpy==5.3.1 shapely numpy
    python projects/mono-01/model/build.py

Axes (mm): X is the axle (rider's left positive), Y points backwards, Z is up. The origin is the axle centre
at static sag, so the ground is at Z = -232.4. glTF export turns this into X left, Y up, Z forwards.
"""
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from shapely.geometry import Polygon, Point, box, LineString
from shapely.affinity import rotate, translate, scale
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = json.load(open(os.path.join(HERE, 'parts.json')))
D = SPEC['dimensions']
pi, sin, cos = math.pi, math.sin, math.cos

# ---------------------------------------------------------------- materials (web page upgrades them by name)
MATS = {  # base colour (linear), metallic, roughness
    'alu': ((.72, .74, .77), 1, .34), 'panel': ((.60, .635, .69), 1, .30), 'blue': ((.022, .075, .21), 1, .30),
    'graphite': ((.075, .082, .095), .85, .42), 'insert': ((.02, .045, .10), .9, .34), 'steel': ((.42, .43, .45), 1, .30),
    'chrome': ((.86, .87, .89), 1, .09), 'rubber': ((.012, .012, .013), 0, .82), 'grip': ((.018, .018, .02), 0, .9),
    'copper': ((.86, .36, .17), 1, .27), 'spring': ((.80, .28, .10), .55, .33), 'lamination': ((.36, .37, .39), 1, .46),
    'magnet': ((.66, .66, .67), 1, .2), 'pcb': ((.008, .03, .055), .1, .42), 'ic': ((.012, .012, .014), 0, .5),
    'gold': ((.93, .65, .27), 1, .25), 'plastic': ((.02, .021, .025), 0, .52), 'lens': ((.85, .92, 1), 0, .05),
    'lamp': ((1, 1, 1), 0, .4), 'tail': ((.6, .012, .01), 0, .3), 'cell': ((.02, .16, .27), .15, .34),
    'nickel': ((.72, .69, .64), 1, .3), 'cable': ((.016, .016, .018), 0, .6), 'white': ((.8, .8, .8), 0, .5),
}
def material(n):
    m = bpy.data.materials.get(n)
    if m: return m
    c, metal, rough = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if n in ('lamp', 'tail'): b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = 1
    return m

# ---------------------------------------------------------------- solids. Each returns (verts, faces, material)
class Solid:
    def __init__(s, v, f, m): s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(x) for x in f]; s.m = m; s.key = None
    def move(s, x=0, y=0, z=0): s.v = s.v + (x, y, z); return s
    def rot(s, axis, deg, at=(0, 0, 0)):
        R = np.array(Matrix.Rotation(math.radians(deg), 3, axis)); s.v = (s.v - at) @ R.T + at; return s
    def copy(s): return Solid(s.v.copy(), list(s.f), s.m)
    def mirror(s):
        r = Solid(s.v * (-1, 1, 1), [f[::-1] for f in s.f], s.m); r.key = None if s.key is None else s.key * (-1, 1, 1); return r

def mirror(ss): return [s.mirror() for s in ss]
def rp(p, r, q=5):
    """Round every corner of a 2D outline, inside and outside."""
    return p.buffer(-r, quad_segs=q).buffer(2 * r, quad_segs=q).buffer(-r, quad_segs=q)
AX = {'x': lambda u, v, w: (w, u, v), 'y': lambda u, v, w: (u, w, v), 'z': lambda u, v, w: (u, v, w)}
FLIP = {'x': False, 'y': True, 'z': False}

def plate(poly, a, b, m, axis='x', bev=.8, res=2):
    """Extrude a 2D outline (with holes) from a to b along an axis, with rounded edges."""
    if poly.geom_type == 'MultiPolygon': return [s for g in poly.geoms for s in plate(g, a, b, m, axis, bev, res)]
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    bev = min(bev, (b - a) * .49); cu.extrude = (b - a) / 2 - bev; cu.bevel_depth = bev; cu.bevel_resolution = res; cu.offset = -bev
    for ring in [poly.exterior, *poly.interiors]:
        pts = list(ring.simplify(.02).coords)[:-1]; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for p, q in zip(sp.points, pts): p.co = (q[0], q[1], 0, 1)
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new('c', cu); me = ob.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.003); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    v = np.array([AX[axis](x.co.x, x.co.y, x.co.z + (a + b) / 2) for x in bm.verts]); bm.verts.index_update()
    f = [tuple(i.index for i in q.verts) for q in bm.faces]; f = [q[::-1] for q in f] if FLIP[axis] else f
    bm.free(); ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); return [Solid(v, f, m)]

def fillet(pts, r=1., n=3):
    """Round the corners of an open or closed (r, a) profile."""
    out = []; N = len(pts)
    for i, p in enumerate(pts):
        rr = p[2] if len(p) > 2 else r; p = np.array(p[:2], float)
        if i in (0, N - 1) or rr == 0: out.append(p); continue
        a, b = np.array(pts[i - 1][:2], float) - p, np.array(pts[i + 1][:2], float) - p; la, lb = np.linalg.norm(a), np.linalg.norm(b); d = min(rr, la * .48, lb * .48)
        s, e = p + a / la * d, p + b / lb * d
        for k in range(n + 1): t = k / n; out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    return out

def lathe(pts, m, axis='x', seg=96, r=1., n=3, c=(0, 0, 0)):
    """Revolve an (radius, along) profile. Points run so that the outside is on the left walking +along."""
    P = fillet(pts, r, n); v = []; f = []; K = len(P)
    for i in range(seg):
        t = 2 * pi * i / seg
        for q in P: v.append(AX[axis](q[0] * cos(t), q[0] * sin(t), q[1]))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(K - 1):
            if P[k][0] < 1e-6 and P[k + 1][0] < 1e-6: continue
            f.append((i * K + k, j * K + k, j * K + k + 1, i * K + k + 1))
    f = [q[::-1] for q in f] if FLIP[axis] else f
    return [clean(Solid(np.array(v) + c, f, m))]

def clean(s):
    bm = bmesh.new(); vs = [bm.verts.new(x) for x in s.v]
    for q in s.f:
        try: bm.faces.new([vs[i] for i in q])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.0005); bm.verts.index_update()
    r = Solid([x.co[:] for x in bm.verts], [tuple(i.index for i in q.verts) for q in bm.faces], s.m); bm.free(); return r

def rod(r, a, b, m, axis='x', at=(0, 0), seg=24, bev=.6, bore=0):
    c = AX[axis](at[0], at[1], 0)
    if bore: return lathe([(bore, a, 0), (r, a, bev), (r, b, bev), (bore, b, 0), (bore, a, 0)], m, axis, seg, bev, 2, c)
    return lathe([(0, a), (r, a), (r, b), (0, b)], m, axis, seg, bev, 2, c)

def rbox(x0, x1, y0, y1, z0, z1, m, r=2., bev=.8, axis='z'):
    if axis == 'z': return plate(rp(box(x0, y0, x1, y1), r) if r else box(x0, y0, x1, y1), z0, z1, m, 'z', bev)
    if axis == 'x': return plate(rp(box(y0, z0, y1, z1), r) if r else box(y0, z0, y1, z1), x0, x1, m, 'x', bev)
    return plate(rp(box(x0, z0, x1, z1), r) if r else box(x0, z0, x1, z1), y0, y1, m, 'y', bev)
def chip(x0, x1, y0, y1, z0, z1, m):
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    return [Solid(v, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0)], m)]

def sweep(path, r, m, seg=10, close=False, up=None, sect=None):
    """Sweep a round (or given) section along a path."""
    P = np.array(path, float); n = len(P); T = np.gradient(P, axis=0)
    if close: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]; u = np.array(up if up is not None else ((0, 0, 1) if abs(T[0][2]) < .9 else (0, 1, 0)), float); v = []; f = []
    S = sect if sect is not None else [(r * cos(2 * pi * k / seg), r * sin(2 * pi * k / seg)) for k in range(seg)]; K = len(S)
    for i in range(n):
        a = u - T[i] * (u @ T[i]); a /= np.linalg.norm(a); b = np.cross(T[i], a)
        if up is None: u = a
        for s in S: v.append(P[i] + a * s[0] + b * s[1])
    for i in range(n if close else n - 1):
        j = (i + 1) % n
        for k in range(K): l = (k + 1) % K; f.append((i * K + k, i * K + l, j * K + l, j * K + k))
    if not close: f += [tuple(range(K))[::-1], tuple((n - 1) * K + k for k in range(K))]
    return [Solid(v, f, m)]
def spline(pts, n=40):
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []; S = len(P) - 3
    for i in range(n): t = i / (n - 1) * S; k = min(int(t), S - 1); t -= k; a, b, c, d = P[k:k + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out

_bolt = {}
def bolt(d, at, axis='x', sgn=1, m='steel'):
    """Socket head cap screw with a real hex recess. `d` is the thread size; the head sits on `at`."""
    if d not in _bolt:
        R, H = d * .83, d * .62; hx = [(d * .47 * cos(k * pi / 3), d * .47 * sin(k * pi / 3)) for k in range(6)]; v = []; f = []; N = 18; rings = [(R, 0), (R, H * .8), (R * .9, H)]
        for r, z in rings: v += [(r * cos(2 * pi * k / N), r * sin(2 * pi * k / N), z) for k in range(N)]
        for q in range(2): f += [(q * N + k, q * N + (k + 1) % N, (q + 1) * N + (k + 1) % N, (q + 1) * N + k) for k in range(N)]
        b = len(v); v += [(x, y, H) for x, y in hx] + [(x, y, H * .4) for x, y in hx]
        for k in range(6):
            o = 2 * N; f.append((b + k, o + 3 * k, o + 3 * k + 1, o + (3 * k + 2))); f.append((b + k, o + 3 * k + 2, o + (3 * k + 3) % N, b + (k + 1) % 6)); f.append((b + k, b + (k + 1) % 6, b + 6 + (k + 1) % 6, b + 6 + k))
        f.append(tuple(b + 6 + k for k in range(6))); _bolt[d] = (np.array(v), f)
    v, f = _bolt[d]; w = np.array([AX[axis](p[0], p[1], p[2] * sgn) for p in v]) + at; flip = FLIP[axis] ^ (sgn < 0)
    return [Solid(w, [q[::-1] for q in f] if flip else f, m)]

def resample(poly, n, start):
    """n points around an outline, starting at the point nearest `start`, so two outlines can be lofted."""
    r = Polygon(poly).exterior if not hasattr(poly, 'exterior') else poly.exterior
    if not r.is_ccw: r = r.reverse()
    s0 = r.project(Point(start)); return np.array([r.interpolate((s0 + r.length * i / n) % r.length).coords[0] for i in range(n)])

def solidify(s, t):
    """Turn an open skin into a shell of thickness t, growing inwards."""
    me = bpy.data.meshes.new('t'); me.from_pydata(s.v.tolist(), [], s.f); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    md = ob.modifiers.new('s', 'SOLIDIFY'); md.thickness = t; md.offset = -1; md.use_even_offset = True; md.use_quality_normals = True
    r = evaluated(ob, s.m); bpy.data.objects.remove(ob); return r
def evaluated(ob, m):
    dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg); me = e.to_mesh(); r = Solid([v.co[:] for v in me.vertices], [tuple(p.vertices) for p in me.polygons], m); e.to_mesh_clear(); return r
def cut(ss, tools):
    """Boolean difference, used only where a hole crosses a curved skin."""
    out = []
    for s in ss:
        me = bpy.data.meshes.new('a'); me.from_pydata(s.v.tolist(), [], s.f); ob = bpy.data.objects.new('a', me); bpy.context.collection.objects.link(ob); kill = [ob]
        for t in tools:
            mt = bpy.data.meshes.new('b'); mt.from_pydata(t.v.tolist(), [], t.f); o2 = bpy.data.objects.new('b', mt); bpy.context.collection.objects.link(o2); o2.hide_render = True; kill.append(o2)
            md = ob.modifiers.new('b', 'BOOLEAN'); md.object = o2; md.operation = 'DIFFERENCE'; md.solver = 'EXACT'
        out.append(evaluated(ob, s.m)); [bpy.data.objects.remove(o) for o in kill]
    return out
def ring_of(n, r, phase=0): return [(r * cos(2 * pi * (k + phase) / n), r * sin(2 * pi * (k + phase) / n)) for k in range(n)]
def holes(poly, pts, r): return poly.difference(unary_union([Point(p).buffer(r, quad_segs=4) for p in pts]))
exec(open(os.path.join(HERE, 'machine.py')).read())
