# Builds the Sentinel operator character: MakeHuman CC0 base, modern tactical clothing, 17-bone game rig.
# Needs /tmp/bl/mh_rig.blend + lm.pkl (made by mh2.py from the MakeHuman CC0 assets).
import sys, math, random, pickle; sys.path.insert(0, '/tmp/bl')
import bpy, bmesh
from mathutils import Vector as V, Matrix
random.seed(7)
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/mh_rig.blend')
body = bpy.data.objects['Body']; arm = bpy.data.objects['Armature']
LM = {k: V(v) for k, v in pickle.load(open('/tmp/bl/lm.pkl', 'rb')).items()}
PARTS = {}
def sm(x, a, b):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def shell(keep, disp, grp):
    o = body.copy(); o.data = body.data.copy(); bpy.context.scene.collection.objects.link(o)
    for m in list(o.modifiers): o.modifiers.remove(m)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    bm.verts.ensure_lookup_table()
    for v in bm.verts: v.co = v.co + disp(v.co.copy(), v.normal.copy())
    bm.to_mesh(o.data); bm.free(); o.parent = None
    o.name = grp + '_' + str(len(PARTS.get(grp, []))); PARTS.setdefault(grp, []).append(o); return o
def prim(grp, bone, fn):
    me = bpy.data.meshes.new(grp); bm = bmesh.new(); fn(bm); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(grp + '_p', me); bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    PARTS.setdefault(grp, []).append(o); return o
# jacket: torso + sleeves to the wrists, hem at the hips, slightly boxy
def j_keep(c):
    if c.z > 1.50 or c.z < 0.86: return False
    if abs(c.x) < 0.19: return True
    return abs(c.x) <= 0.55 and c.z > 0.98
shell(j_keep, lambda c, n: n * (0.016 + 0.01 * sm(1.1 - c.z, 0, 0.25)), 'jacket')
# trousers: slim, hip to ankle
shell(lambda c: 0.13 < c.z < 0.97, lambda c, n: n * 0.012, 'pants')
# boots: chunky
shell(lambda c: c.z < 0.15, lambda c, n: n * 0.022 + V((0, 0, -0.006 if c.z < 0.03 else 0)), 'boots')
# gloves
shell(lambda c: abs(c.x) > 0.62 and 0.90 < c.z < 1.12 and False or (abs(c.x) > 0.60 and 0.88 < c.z < 1.14), lambda c, n: n * 0.012, 'dark')
# hair: short cap
shell(lambda c: c.z > 1.655 and (c.y > -0.03 or c.z > 1.70), lambda c, n: n * (0.010 + 0.010 * sm(c.y, -0.02, 0.12)), 'hair')
# collar and jacket stripe accents (shells slightly proud of the jacket)
shell(lambda c: abs(c.x) < 0.19 and 1.40 < c.z < 1.50, lambda c, n: n * 0.026, 'accent')
shell(lambda c: abs(abs(c.x) - 0.04) < 0.012 and 0.9 < c.z < 1.40 and c.y < 0, lambda c, n: n * 0.024, 'accent')
# headset: band over the head + mic boom, on the Head bone
hy = LM['headh'].y
def headset(bm):
    n = 24
    for k in range(n):
        a0 = math.pi * (k / n); a1 = math.pi * ((k + 1) / n)
        p = [(math.cos(a) * 0.098, hy - 0.005, 1.66 + math.sin(a) * 0.10 * 0.0 + 0.0) for a in (a0, a1)]
    # band as thin tube segments across the top of the head
    pts = [V((math.cos(a) * 0.1, hy, 1.655 + math.sin(a) * 0.115)) for a in [math.pi * i / 16 for i in range(17)]]
    for i in range(16):
        a, b = pts[i], pts[i + 1]; d = (b - a); m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.006, radius2=0.006, depth=d.length * 1.02, matrix=m)
    for s in (-1, 1):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.032, radius2=0.032, depth=0.026, matrix=Matrix.Translation((s * 0.105, hy, 1.62)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    a = V((0.1, hy, 1.60)); b = V((0.04, hy - 0.115, 1.56)); d = b - a
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.004, radius2=0.004, depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
prim('dark', 'Head', headset)
# visor strip (emissive-tinted accent)
def visor(bm):
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0.0, hy - 0.092, 1.64)) @ Matrix.Diagonal((0.2, 0.012, 0.028, 1)))
prim('accent', 'Head', visor)
# backpack / comms unit on the back, with a status bar
def pack(bm):
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0.0, 0.13, 1.23)) @ Matrix.Diagonal((0.26, 0.09, 0.34, 1)))
prim('dark', 'Chest', pack)
def bar(bm):
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0.0, 0.178, 1.28)) @ Matrix.Diagonal((0.16, 0.008, 0.02, 1)))
prim('accent', 'Chest', bar)
# eyes
for s in (1, -1):
    prim('inner', 'Head', lambda bm, s=s: bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.012, matrix=Matrix.Translation((0.032 * s, -0.09, 1.64))))
bpy.context.view_layer.update()
body.name = 'skin_0'; PARTS['skin'] = [body]
BASE = {'skin': (0.78, 0.58, 0.44), 'inner': (0.9, 0.9, 0.88), 'hair': (0.05, 0.045, 0.05), 'jacket': (0.07, 0.10, 0.16), 'pants': (0.05, 0.06, 0.08), 'boots': (0.03, 0.03, 0.035), 'dark': (0.08, 0.09, 0.11), 'accent': (0.10, 0.80, 0.95)}
TINT = ('skin', 'hair', 'jacket', 'accent')   # white vertex colour so the game can tint per player
def paint(o, g):
    me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    col = (1, 1, 1) if g in TINT else BASE[g]
    for pl in me.polygons:
        k = 1.0 if g == 'skin' else 0.9 + 0.1 * max(0, pl.normal.z) + random.uniform(-0.02, 0.02)
        for li in pl.loop_indices:
            cc = col
            if g == 'skin':
                v = me.vertices[me.loops[li].vertex_index].co
                if 1.50 < v.z < 1.75 and v.y < -0.04 and abs(v.x) < 0.022 and 1.560 < v.z < 1.592: cc = (1.0, 0.85, 0.82)
            ca.data[li].color = (cc[0] * k, cc[1] * k, cc[2] * k, 1)
        pl.use_smooth = g in ('skin', 'jacket', 'pants', 'boots')
out = []
for g, objs in PARTS.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = g; o.data.name = g
    for m in list(o.modifiers): o.modifiers.remove(m)
    paint(o, g); o.parent = arm; md = o.modifiers.new('Arm', 'ARMATURE'); md.object = arm; out.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in out + [arm]: o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', use_selection=True, export_attributes=False, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE', export_materials='NONE', export_skins=True, export_animations=False, export_apply=False)
print('faces', {o.name: len(o.data.polygons) for o in out})
