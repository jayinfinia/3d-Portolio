"""
Studio renders of MONO-01 in Cycles, from the same .blend the web model is exported from.

    python projects/mono-01/model/render.py hero --size 1920x1200 --samples 192 --out hero.png
Views: hero, front, side, top, exploded, motor, deck, side_detail. --white gives a plain light background.
"""
import bpy, json, math, os, sys, argparse
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); a = argparse.ArgumentParser(); a.add_argument('view'); a.add_argument('--size', default='960x640'); a.add_argument('--samples', type=int, default=24); a.add_argument('--out', default='/tmp/r.png'); a.add_argument('--white', action='store_true'); a.add_argument('--hide', default=''); a.add_argument('--asleep', action='store_true'); o = a.parse_args(); 
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'out', 'mono-01.blend')); S = bpy.context.scene; SPEC = json.load(open(os.path.join(HERE, 'parts.json')))['parts']; W, H = map(int, o.size.split('x'))
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = o.samples; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 7; S.cycles.adaptive_threshold = .02
S.render.resolution_x, S.render.resolution_y = W, H; S.render.filepath = o.out; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.render.image_settings.file_format = 'PNG'; S.view_settings.exposure = .25

# ---- materials: fine surface grain, worn edges
def upgrade(m):
    t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; n = m.name
    def node(k, **kw):
        q = N.new(k)
        for x, y in kw.items(): setattr(q, x, y)
        return q
    tc = node('ShaderNodeTexCoord'); rough = b.inputs['Roughness'].default_value
    if n in ('alu', 'panel', 'blue', 'graphite', 'insert', 'steel', 'spring', 'plastic', 'lamination', 'rubber', 'grip'):
        big = node('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 14; big.inputs['Detail'].default_value = 8; L.new(tc.outputs['Object'], big.inputs['Vector'])
        r = node('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = rough * .93; r.inputs['To Max'].default_value = min(1, rough * 1.1); L.new(big.outputs['Fac'], r.inputs['Value']); L.new(r.outputs['Result'], b.inputs['Roughness'])
        fine = node('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = {'rubber': 900, 'grip': 700}.get(n, 2600); bp = node('ShaderNodeBump'); bp.inputs['Strength'].default_value = {'rubber': .5, 'grip': 1, 'alu': .10, 'panel': .05}.get(n, .12); bp.inputs['Distance'].default_value = .0002; L.new(tc.outputs['Object'], fine.inputs['Vector']); L.new(fine.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
        if n in ('blue', 'graphite', 'insert', 'spring', 'plastic'): # bare metal shows where paint has rubbed off
            g = node('ShaderNodeNewGeometry'); mr = node('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .56; mr.inputs['From Max'].default_value = .66; mul = node('ShaderNodeMath', operation='MULTIPLY'); mx = node('ShaderNodeMix', data_type='RGBA'); L.new(g.outputs['Pointiness'], mr.inputs['Value']); L.new(mr.outputs['Result'], mul.inputs[0]); L.new(big.outputs['Fac'], mul.inputs[1]); L.new(mul.outputs['Value'], mx.inputs['Factor']); mx.inputs[6].default_value = b.inputs['Base Color'].default_value; mx.inputs[7].default_value = (.5, .53, .58, 1); L.new(mx.outputs[2], b.inputs['Base Color'])
    if n in ('panel', 'blue', 'spring'): b.inputs['Coat Weight'].default_value = .35; b.inputs['Coat Roughness'].default_value = .12
    if n == 'lens': b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.5
    if n in ('lamp', 'tail'): b.inputs['Emission Color'].default_value = (.82, .92, 1, 1) if n == 'lamp' else (1, .03, .015, 1); b.inputs['Emission Strength'].default_value = 0 if o.asleep else (60 if n == 'lamp' else 9)
for m in bpy.data.materials: upgrade(m)

# ---- pose
OB = {p['id']: bpy.data.objects[p['id']] for p in SPEC}; ease = lambda x: 0 if x < 0 else 1 if x > 1 else x * x * x * (x * (6 * x - 15) + 10)
def explode(t, sx=1, sy=1, sz=1):
    for p in SPEC:
        for dx, dy, dz, a0, a1 in p['out']: OB[p['id']].location += Vector((dx * sx, dy * sy, dz * sz)) / 1000 * ease((t - a0) / (a1 - a0))
for h in filter(None, o.hide.split(',')): [setattr(q, 'hide_render', True) for i, q in OB.items() if i.startswith(h)]
GND = -.2324
# ---- light
w = S.world or bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1) if o.white else (.004, .011, .022, 1); bg.inputs[1].default_value = .55 if o.white else .7
def area(loc, at, sx, sy, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col; q = bpy.data.objects.new('a', l); q.location = loc; q.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(q); return q
C = (0, 0, .08)
if o.white: area((1.6, -1.8, 2.2), C, 1.6, 1.6, 60); area((-2, -.6, 1.4), C, 1, 2, 25); area((0, 2, 1.6), C, 2, 1, 30)
else:
    area((.3, .5, 2.0), C, 1.5, .5, 34, (.80, .90, 1)); area((2.1, .9, .7), C, .35, 1.8, 34, (.52, .74, 1)); area((-2.0, .6, .9), C, .35, 1.9, 40, (.42, .67, 1)); area((1.5, -2.2, 1.1), C, .7, 1.2, 15, (.86, .93, 1)); area((-1.2, -2.4, .3), C, .25, 1.4, 6, (.55, .75, 1))
if o.view != 'exploded' or o.white:
    bpy.ops.mesh.primitive_plane_add(size=200 if o.white else 30, location=(0, 0, GND)); fl = bpy.context.object; m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.8, .8, .8, 1) if o.white else (.006, .012, .02, 1); b.inputs['Roughness'].default_value = .6 if o.white else .28; fl.data.materials.append(m)
    if o.view in ('top', 'motor', 'exploded', 'deck'): fl.location.z = -1.2
# ---- camera
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
def look(az, el, dist, at, lens=70, ortho=None, fstop=None):
    az, el = math.radians(az), math.radians(el); at = Vector(at); co.location = at + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist; co.rotation_euler = (at - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; cam.clip_end = 100
    if ortho: cam.type = 'ORTHO'; cam.ortho_scale = ortho
    if fstop: cam.dof.use_dof = True; cam.dof.focus_distance = dist; cam.dof.aperture_fstop = fstop
A = W / H; v = o.view
if v == 'hero': look(38, 12, 2.9, (0, 0, .105), 85)
elif v == 'rear': look(152, 16, 2.6, (0, 0, .105), 85)
elif v == 'front': look(0, 0, 5, (0, 0, .12), ortho=.82 * A if A > 1 else .82)
elif v == 'side': look(90, 0, 5, (0, .01, .12), ortho=.82 * A)
elif v == 'top': look(0, 90, 5, (0, .01, 0), ortho=.62 * A)
elif v == 'exploded': explode(1); look(34, 22, 4.7, (0.02, 0, .27), 60)
elif v == 'motor': 
    for i, q in OB.items(): q.hide_render = q.hide_render or next(p for p in SPEC if p['id'] == i)['group'] not in ('motor', 'wheel')
    explode(1); look(52, 18, 2.6, (.06, 0, 0), 70)
elif v == 'deck': look(28, 42, 1.3, (0, 0, .33), 70, fstop=8)
elif v == 'detail': look(78, 6, 1.5, (.08, 0, .12), 85, fstop=5.6)
bpy.ops.render.render(write_still=True)
