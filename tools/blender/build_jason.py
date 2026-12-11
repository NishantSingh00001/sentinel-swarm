# Jason: MakeHuman CC0 base + garments made by offsetting body faces, UV-projected fabric textures, accessories.
import sys, math, random, pickle, os; sys.path.insert(0, '/tmp/bl')
import bpy, bmesh
from mathutils import Vector as V, Matrix
random.seed(5)
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/jason_rig.blend')
body = bpy.data.objects['Body']; arm = bpy.data.objects['Armature']
LM = {k: V(v) for k, v in pickle.load(open('/tmp/bl/lm_j.pkl', 'rb')).items()}
PARTS = {}
def sm(x, a, b):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def seg_t(p, a, b):
    ab = b - a; return max(0, min(1, (p - a).dot(ab) / ab.dot(ab)))
def armt(c, sd):
    s, e, w = LM['sh' + sd], LM['el' + sd], LM['wr' + sd]
    return seg_t(c, s, e) if (c - e).dot(w - e) < 0 else 1 + seg_t(c, e, w)
def shell(keep, disp, grp, uv=True):
    o = body.copy(); o.data = body.data.copy(); bpy.context.scene.collection.objects.link(o)
    for m in list(o.modifiers): o.modifiers.remove(m)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    bm.verts.ensure_lookup_table()
    for v in bm.verts: v.co = v.co + disp(v.co.copy(), v.normal.copy())
    if uv: box_uv(bm)
    bm.to_mesh(o.data); bm.free(); o.parent = None
    o.name = grp + '_' + str(len(PARTS.get(grp, []))); PARTS.setdefault(grp, []).append(o); return o
def box_uv(bm):
    lay = bm.loops.layers.uv.verify(); S = 0.95
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            u, v = (c.y, c.z) if ax == 0 else ((c.x, c.z) if ax == 1 else (c.x, c.y))
            l[lay].uv = (u / S + 0.5, v / S - 0.3)
def prim(grp, bone, fn):
    me = bpy.data.meshes.new(grp); bm = bmesh.new(); fn(bm); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(grp + '_p', me); bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    PARTS.setdefault(grp, []).append(o); return o
FRONT = lambda c: c.y < 0
# --- open short sleeve shirt: torso with front opening, sleeves to mid upper arm
def shirt_keep(c):
    if c.z > 1.56 or c.z < 0.80: return False
    ax = abs(c.x)
    if ax < 0.20:
        return not (c.y < 0 and ax < 0.045 and c.z > 0.95 and c.z < 1.50)   # open front
    sd = 'L' if c.x > 0 else 'R'
    return ax < 0.58 and c.z > 1.0 and armt(c, sd) < 0.62
def shirt_disp(c, n):
    ax = abs(c.x)
    if ax < 0.2: return n * (0.030 + 0.020 * sm(1.25 - c.z, 0, 0.35))
    sd = 'L' if c.x > 0 else 'R'; t = armt(c, sd)
    return n * (0.030 + 0.020 * sm(t, 0.2, 0.6))
shell(shirt_keep, shirt_disp, 'shirt')
# collar: raised ring at the neckline
shell(lambda c: abs(c.x) < 0.13 and 1.50 < c.z < 1.58 and not (c.y < 0 and abs(c.x) < 0.04), lambda c, n: n * 0.034, 'shirt')
# --- tank top under the shirt
shell(lambda c: abs(c.x) < 0.17 and 0.88 < c.z < 1.50 and not (c.y < 0 and c.z > 1.40 and abs(c.x) < 0.075), lambda c, n: n * 0.013, 'tank')
# --- cargo pants: loose legs, belt, pockets
HEM = 0.10
def pa_disp(c, n):
    sd = 'L' if c.x >= 0 else 'R'; hp, an = LM['hip' + sd], LM['an' + sd]
    t = max(0, min(1, (hp.z - c.z) / (hp.z - an.z))); axx = hp.x + (an.x - hp.x) * t
    r = V((c.x - axx, c.y, 0)); L = r.length or 1; r /= L
    out = 0.026 + 0.022 * sm(t, 0.0, 0.5)
    return V((r.x * out, r.y * out, 0))
shell(lambda c: HEM < c.z < 1.0, pa_disp, 'pants')
def pocket(sd):
    s = 1 if sd == 'L' else -1
    shell(lambda c: (c.x * s) > 0.12 and 0.50 < c.z < 0.76 and abs(c.y) < 0.10 and abs(c.x) > 0.12, lambda c, n: n * 0.085 + V((s * 0.012, 0, 0)), 'pants')
# pockets are painted into the pants texture instead of floating shells
# --- sneakers: chunky shell + paler sole
shell(lambda c: c.z < 0.085, lambda c, n: n * 0.013, 'shoe')
shell(lambda c: c.z < 0.03, lambda c, n: n * 0.017 + V((0, 0, -0.004)), 'sole')
# --- hair + backwards cap
hz = LM['headh'].z
shell(lambda c: c.z > hz + 0.015 and (c.y > -0.035 or c.z > hz + 0.085), lambda c, n: n * (0.012 + 0.010 * sm(c.y, -0.02, 0.12)), 'hair')
shell(lambda c: c.z > hz + 0.075 or (c.z > hz + 0.045 and c.y > 0.0), lambda c, n: n * 0.030, 'cap')
hy = LM['headh'].y
def brim(bm):   # curved bill at the BACK of the head (cap is worn backwards)
    cen = V((0, hy + 0.04, hz + 0.075)); rows = []
    for r in (0.095, 0.13, 0.17):
        row = []
        for i in range(15):
            a = math.radians(-48 + 96 * i / 14)
            row.append(bm.verts.new((math.sin(a) * (r + 0.01), cen.y + math.cos(a) * r, cen.z - 0.020 - (r - 0.095) * 0.45 - math.cos(a) * 0.01)))
        rows.append(row)
    for k in range(2):
        for i in range(14):
            bm.faces.new((rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]))
    fs = list(bm.faces); dup = bmesh.ops.duplicate(bm, geom=fs)['geom']
    bmesh.ops.reverse_faces(bm, faces=[f for f in dup if isinstance(f, bmesh.types.BMFace)])
prim('cap', 'Head', brim)
# --- watch (left wrist) + strap, necklace
wl, el = LM['wrL'], LM['elL']; wd = (wl - el).normalized()
shell(lambda c: c.x > 0 and 0.15 < armt(c, 'L') - 1 < 0.20 and c.z < LM['elL'].z + 0.05, lambda c, n: n * 0.012, 'strap')
def watch(bm):
    p = wl - wd * 0.045 + V((0, 0, 0.026)); bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.027, radius2=0.027, depth=0.012, matrix=Matrix.Translation(p))
prim('strap', 'HandL', watch)
def chain(bm):
    cz = LM['neck01h'].z; pts = [V((math.sin(a) * 0.075, -math.cos(a) * 0.085 + 0.0, cz - 0.01 - 0.07 * math.sin(a / 2) ** 2 * (1 if abs(math.sin(a)) < 0.7 else 0.3))) for a in [math.tau * i / 28 for i in range(29)]]
    for i in range(28):
        a, b = pts[i], pts[i + 1]; d = b - a
        bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=0.0025, radius2=0.0025, depth=d.length * 1.05, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
prim('chain', 'Chest', chain)
for s in (1, -1):
    prim('eye', 'Head', lambda bm, s=s: bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.0125, matrix=Matrix.Translation((0.034 * s, LM['headh'].y - 0.045, hz - 0.03))))
bpy.context.view_layer.update()
body.name = 'skin_0'; PARTS['skin'] = [body]
# ---- materials
def mat(name, tex=None, color=(1, 1, 1), rough=0.7, vcol=False, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HERE, 'tex', tex)); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif vcol:
        c = nt.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Col'; nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*color, 1)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.0
    return m
MATS = {'skin': mat('skin', vcol=True, rough=0.55), 'shirt': mat('shirt', 'shirt_palm.png', rough=0.85), 'tank': mat('tank', 'tank.png', rough=0.9), 'pants': mat('pants', 'pants.png', rough=0.9),
        'shoe': mat('shoe', vcol=True, rough=0.6), 'sole': mat('sole', color=(0.75, 0.72, 0.66), rough=0.8), 'hair': mat('hair', color=(0.035, 0.03, 0.03), rough=0.5),
        'cap': mat('cap', color=(0.20, 0.17, 0.14), rough=0.9), 'strap': mat('strap', color=(0.03, 0.03, 0.035), rough=0.5), 'chain': mat('chain', color=(0.75, 0.75, 0.78), rough=0.25), 'eye': mat('eye', color=(0.9, 0.9, 0.88), rough=0.3)}
def paint(o, g):
    me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for pl in me.polygons:
        for li in pl.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; c = (1, 1, 1)
            if g == 'skin':
                c = (0.80, 0.56, 0.42); n = random.uniform(-0.02, 0.02); c = (c[0] + n, c[1] + n, c[2] + n)
                if v.z > hz - 0.12 and v.y < -0.03 and v.z < hz + 0.02 and abs(v.x) < 0.1 and v.z < LM['headh'].z - 0.02 + 0.0 and v.z > hz - 0.17: c = tuple(x * 0.82 for x in c)   # stubble shadow on jaw
                if v.x < -0.2 and 0.96 < v.z < 1.50 and (v.z > 1.0): c = (c[0] * 0.55, c[1] * 0.58, c[2] * 0.66) if random.random() < 0.55 else c   # forearm/arm tattoo speckle on right arm
                if 1.50 < v.z < 1.70 and v.y < -0.04 and abs(v.x) < 0.024 and 1.64 < v.z < 1.665: c = (0.85, 0.5, 0.46)
            elif g == 'shoe':
                c = (0.80, 0.78, 0.74); 
                if abs(v.x) > 0.0 and v.y < 0.02 and 0.03 < v.z < 0.08 and (v.y > -0.15): c = (0.72, 0.15, 0.12)   # red accent
            ca.data[li].color = (*c, 1)
        pl.use_smooth = g in ('skin', 'shirt', 'tank', 'pants', 'shoe', 'sole', 'hair')
out = []
for g, objs in PARTS.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = g; o.data.name = g
    for m in list(o.modifiers): o.modifiers.remove(m)
    paint(o, g); o.data.materials.clear(); o.data.materials.append(MATS[g])
    if g in ('cap', 'strap', 'chain', 'eye') and not o.data.uv_layers: o.data.uv_layers.new(name='UV')
    o.parent = arm; md = o.modifiers.new('Arm', 'ARMATURE'); md.object = arm; out.append(o)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/bl/jason_dressed.blend')
print('faces', {o.name: len(o.data.polygons) for o in out})
