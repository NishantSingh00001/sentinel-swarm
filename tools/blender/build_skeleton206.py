# Anatomical 206-bone skeleton for Jason. Positions come from the MakeHuman joint set (hands, feet, spine, head) plus
# anatomical placement for the rest; skin weights are re-derived from the 17 region weights by proximity to each real bone.
import sys, math, pickle, bpy, bmesh
import mathutils
from mathutils import Vector as V, Matrix
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/jason_dressed.blend')
LM = {k: V(v) for k, v in pickle.load(open('/tmp/bl/lm_j.pkl', 'rb')).items()}
old = bpy.data.objects['Armature']; meshes = [o for o in bpy.data.objects if o.type == 'MESH']
SKH = lambda n, e: LM['sk:%s:%s' % (n, e)]
B = {}   # name -> (parent, head, tail, region)
def add(name, parent, head, tail, region):
    head, tail = V(head), V(tail)
    if (tail - head).length < 0.006: tail = head + V((0, 0, -0.006))
    assert name not in B, name; B[name] = (parent, head, tail, region)
SP = [(1.008, -0.007), (1.102, 0.027), (1.175, 0.019), (1.239, 0.038), (1.383, 0.058), (1.604, -0.013), (1.647, -0.009), (1.669, -0.025), (1.701, -0.045)]
def sy(z):
    for (z0, y0), (z1, y1) in zip(SP, SP[1:]):
        if z0 <= z <= z1: return y0 + (y1 - y0) * (z - z0) / (z1 - z0)
    return SP[0][1] if z < SP[0][0] else SP[-1][1]
# ---- axial skeleton
add('sacrum', None, (0, 0.040, 1.03), (0, 0.078, 0.90), 'hips'); add('coccyx', 'sacrum', (0, 0.078, 0.90), (0, 0.070, 0.845), 'hips')
chain = []
def vert(n, z0, z1, par, reg):
    add(n, par, (0, sy(z0), z0), (0, sy(z1), z1), reg); return n
p = 'sacrum'
for i, z in zip(range(5, 0, -1), [1.02 + 0.04 * k for k in range(5)]): p = vert(f'vert_L{i}', z, z + 0.04, p, 'spine')
tz = [1.22 + 0.0233 * k for k in range(12)]
for i, z in zip(range(12, 0, -1), tz): p = vert(f'vert_T{i}', z, z + 0.0233, p, 'chest')
cz = [1.50 + 0.0257 * k for k in range(7)]
for i, z in zip(range(7, 0, -1), cz): p = vert(f'vert_C{i}', z, z + 0.0257, p, 'neck')
zT = {i: tz[12 - i] + 0.012 for i in range(1, 13)}
# ---- skull (22 bones), ear ossicles (6), hyoid
cy, cz0 = -0.05, 1.79
def sk(name, par, a, b, reg='head'): add(name, par, (a[0], cy + a[1], cz0 + a[2]), (b[0], cy + b[1], cz0 + b[2]), reg)
sk('frontal', 'vert_C1', (0, -0.08, 0.02), (0, -0.075, 0.085)); sk('occipital', 'vert_C1', (0, 0.08, -0.03), (0, 0.075, 0.04)); sk('sphenoid', 'vert_C1', (0, -0.02, -0.05), (0, -0.06, -0.045)); sk('ethmoid', 'vert_C1', (0, -0.075, -0.045), (0, -0.085, -0.03))
for s, sg in (('L', 1), ('R', -1)):
    sk(f'parietal_{s}', 'vert_C1', (sg * 0.04, 0.0, 0.08), (sg * 0.07, 0.0, 0.03)); sk(f'temporal_{s}', 'vert_C1', (sg * 0.078, 0.01, -0.01), (sg * 0.08, 0.0, 0.025))
    sk(f'maxilla_{s}', 'vert_C1', (sg * 0.02, -0.09, -0.085), (sg * 0.03, -0.09, -0.12)); sk(f'zygomatic_{s}', 'vert_C1', (sg * 0.05, -0.075, -0.06), (sg * 0.075, -0.04, -0.065))
    sk(f'nasal_{s}', 'vert_C1', (sg * 0.01, -0.105, -0.04), (sg * 0.012, -0.112, -0.075)); sk(f'lacrimal_{s}', 'vert_C1', (sg * 0.03, -0.085, -0.045), (sg * 0.034, -0.08, -0.06))
    sk(f'palatine_{s}', 'vert_C1', (sg * 0.015, -0.07, -0.1), (sg * 0.015, -0.045, -0.1)); sk(f'inferior_concha_{s}', 'vert_C1', (sg * 0.015, -0.09, -0.07), (sg * 0.022, -0.08, -0.085))
    for n, off in (('malleus', 0.0), ('incus', 0.004), ('stapes', 0.008)): sk(f'{n}_{s}', 'vert_C1', (sg * (0.072 - off), 0.0, -0.045), (sg * (0.066 - off), 0.0, -0.05), 'head')
sk('vomer', 'vert_C1', (0, -0.075, -0.07), (0, -0.09, -0.095))
jh, jt = SKH('jaw', 'head'), SKH('jaw', 'tail'); add('mandible', 'vert_C1', jh, jt, 'head')
add('hyoid', 'vert_C3' if False else 'vert_C4', (-0.0, -0.07, 1.625), (0, -0.075, 1.615), 'neck')
# skull needs a parent for the 'head' region: frontal is the base-of-skull driver, others follow it
for n in list(B):
    if n not in ('frontal',) and B[n][3] == 'head' and B[n][0] == 'vert_C1' and n != 'mandible': B[n] = ('frontal',) + B[n][1:]
B['mandible'] = ('frontal',) + B['mandible'][1:]
# ---- thorax
for i in range(1, 13):
    t = math.sin(math.pi * (i - 0.5) / 12); w = 0.095 + 0.06 * t; d = 0.075 + 0.045 * t; zi = zT[i]; ys = sy(zi)
    if i >= 11: w *= 0.7; d *= 0.6
    for s, sg in (('L', 1), ('R', -1)): add(f'rib_{i}_{s}', f'vert_T{i}', (sg * 0.02, ys, zi), (sg * w, ys - d, zi - 0.045), 'chest')
add('sternum', 'vert_T4', (0, -0.095, zT[2]), (0, -0.105, zT[7] - 0.02), 'chest')
# ---- shoulder girdle and arms
for s, sg in (('L', 1), ('R', -1)):
    sh, el, wr, cl = LM['sh' + s], LM['el' + s], LM['wr' + s], LM['cl' + s]
    add(f'clavicle_{s}', 'vert_T2', cl, sh, 'chest'); add(f'scapula_{s}', f'clavicle_{s}', (sg * 0.15, 0.035, 1.505), (sg * 0.105, 0.07, 1.40), 'chest')
    add(f'humerus_{s}', f'scapula_{s}', sh, el, 'arm'); add(f'radius_{s}', f'humerus_{s}', el, wr, 'fore')
    off = V((0, 0.02, 0)); add(f'ulna_{s}', f'humerus_{s}', el + V((0, 0.012, 0.0)), wr + off, 'fore')
    # hand: carpals (8), metacarpals (5), phalanges (14)
    hd = LM['hd' + s]; u = (hd - wr).normalized(); idx = SKH(f'metacarpal1.{s}', 'head'); pky = SKH(f'metacarpal4.{s}', 'head'); lat = (pky - idx).normalized()
    names = ['scaphoid', 'lunate', 'triquetrum', 'pisiform', 'trapezium', 'trapezoid', 'capitate', 'hamate']
    pos = {'scaphoid': (-0.02, 0.0), 'lunate': (0.0, 0.0), 'triquetrum': (0.018, 0.0), 'pisiform': (0.03, -0.004), 'trapezium': (-0.028, 0.026), 'trapezoid': (-0.008, 0.028), 'capitate': (0.01, 0.028), 'hamate': (0.03, 0.026)}
    for n in names:
        a, b = pos[n]; h = wr + lat * a + u * (0.006 + b); add(f'{n}_{s}', f'radius_{s}' if n == 'capitate' else f'capitate_{s}', h, h + u * 0.016, 'hand')
    B[f'capitate_{s}'] = (f'radius_{s}',) + B[f'capitate_{s}'][1:]
    mc = {1: (f'finger1-1.{s}', None)}
    add(f'metacarpal_1_{s}', f'capitate_{s}', SKH(f'finger1-1.{s}', 'head'), SKH(f'finger1-1.{s}', 'tail'), 'hand')
    add(f'phalanx_1_p_{s}', f'metacarpal_1_{s}', SKH(f'finger1-2.{s}', 'head'), SKH(f'finger1-2.{s}', 'tail'), 'hand'); add(f'phalanx_1_d_{s}', f'phalanx_1_p_{s}', SKH(f'finger1-3.{s}', 'head'), SKH(f'finger1-3.{s}', 'tail'), 'hand')
    for n in range(2, 6):
        add(f'metacarpal_{n}_{s}', f'capitate_{s}', SKH(f'metacarpal{n - 1}.{s}', 'head'), SKH(f'metacarpal{n - 1}.{s}', 'tail'), 'hand'); par = f'metacarpal_{n}_{s}'
        for k, ph in enumerate(('p', 'm', 'd'), 1): add(f'phalanx_{n}_{ph}_{s}', par, SKH(f'finger{n}-{k}.{s}', 'head'), SKH(f'finger{n}-{k}.{s}', 'tail'), 'hand'); par = f'phalanx_{n}_{ph}_{s}'
    # ---- pelvis and legs
    hp, kn, an = LM['hip' + s], LM['kn' + s], LM['an' + s]
    add(f'hip_bone_{s}', 'sacrum', SKH(f'pelvis.{s}', 'head'), hp, 'hips'); add(f'femur_{s}', f'hip_bone_{s}', hp, kn, 'thigh'); add(f'tibia_{s}', f'femur_{s}', kn, an, 'shin')
    add(f'patella_{s}', f'tibia_{s}', kn + V((0, -0.055, 0.025)), kn + V((0, -0.058, -0.02)), 'shin'); add(f'fibula_{s}', f'tibia_{s}', kn + V((sg * 0.035, 0.005, -0.03)), an + V((sg * 0.035, 0.0, 0.02)), 'shin')
    ax, ay = an.x, an.y
    tar = {'talus': ((ax, ay - 0.01, 0.075), (ax, ay - 0.045, 0.05)), 'calcaneus': ((ax, ay + 0.055, 0.04), (ax, ay - 0.02, 0.03)), 'navicular': ((ax - sg * 0.012, ay - 0.065, 0.05), (ax - sg * 0.012, ay - 0.085, 0.045)),
           'cuboid': ((ax + sg * 0.03, ay - 0.055, 0.035), (ax + sg * 0.03, ay - 0.085, 0.03)), 'cuneiform_1': ((ax - sg * 0.025, ay - 0.09, 0.045), (ax - sg * 0.025, ay - 0.11, 0.04)),
           'cuneiform_2': ((ax - sg * 0.005, ay - 0.09, 0.045), (ax - sg * 0.005, ay - 0.11, 0.04)), 'cuneiform_3': ((ax + sg * 0.012, ay - 0.09, 0.045), (ax + sg * 0.012, ay - 0.11, 0.04))}
    for n, (h, t) in tar.items(): add(f'{n}_{s}', f'tibia_{s}' if n == 'talus' else f'talus_{s}', h, t, 'foot')
    for n in range(1, 6):
        th = SKH(f'toe{n}-1.{s}', 'head'); add(f'metatarsal_{n}_{s}', f'talus_{s}', (th.x, ay - 0.115, 0.04), th, 'foot'); par = f'metatarsal_{n}_{s}'
        for k, ph in enumerate(('p', 'm', 'd') if n > 1 else ('p', 'd'), 1): add(f'toe_{n}_{ph}_{s}', par, SKH(f'toe{n}-{k}.{s}', 'head'), SKH(f'toe{n}-{k}.{s}', 'tail'), 'foot'); par = f'toe_{n}_{ph}_{s}'
print('bones', len(B)); assert len(B) == 206, len(B)
# ---- build armature
arm_d = bpy.data.armatures.new('Skeleton206'); arm = bpy.data.objects.new('Armature206', arm_d); bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for n, (par, h, t, reg) in B.items(): e = arm_d.edit_bones.new(n); e.head, e.tail = h, t
for n, (par, h, t, reg) in B.items():
    e = arm_d.edit_bones[n]
    if par: e.parent = arm_d.edit_bones[par]
    if reg in ('spine', 'chest', 'neck', 'hips', 'head'): e.align_roll(V((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')
# ---- skin weights: 17 region weights -> nearest real bones
CAND = {'Hips': ['sacrum', 'coccyx', 'hip_bone_L', 'hip_bone_R', 'vert_L5', 'vert_L4'], 'Spine': [f'vert_L{i}' for i in range(1, 6)] + ['vert_T12', 'vert_T11', 'rib_12_L', 'rib_12_R', 'rib_11_L', 'rib_11_R'],
        'Chest': [n for n in B if B[n][3] == 'chest'], 'Neck': [n for n in B if B[n][3] == 'neck'], 'Head': [n for n in B if B[n][3] == 'head']}
for s in 'LR':
    CAND['Arm' + s] = [f'humerus_{s}']; CAND['Fore' + s] = [f'radius_{s}', f'ulna_{s}']; CAND['Hand' + s] = [n for n in B if B[n][3] == 'hand' and n.endswith('_' + s)]
    CAND['Thigh' + s] = [f'femur_{s}']; CAND['Shin' + s] = [f'tibia_{s}', f'fibula_{s}', f'patella_{s}']; CAND['Foot' + s] = [n for n in B if B[n][3] == 'foot' and n.endswith('_' + s)]
def segd(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.dot(ab), 1e-9))); return (p - (a + ab * t)).length
SIG = {'hand': 0.012, 'foot': 0.012, 'head': 0.03}
for o in meshes:
    names = {g.index: g.name for g in o.vertex_groups}; mw = o.matrix_world
    for m in list(o.modifiers): o.modifiers.remove(m)
    verts = []
    for v in o.data.vertices:
        acc = {}; p = mw @ v.co
        for g in v.groups:
            gn = names[g.group]
            if gn not in CAND: continue
            cs = CAND[gn]; ws = [math.exp(-(segd(p, B[c][1], B[c][2]) / SIG.get(B[c][3], 0.045)) ** 2) + 1e-5 for c in cs]; tot = sum(ws)
            for c, w in zip(cs, ws): acc[c] = acc.get(c, 0.0) + g.weight * w / tot
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]; s_ = sum(w for _, w in top) or 1.0
        verts.append([(c, w / s_) for c, w in top])
    for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    used = {c for vs in verts for c, _ in vs}; grp = {c: o.vertex_groups.new(name=c) for c in sorted(used)}
    for i, vs in enumerate(verts):
        for c, w in vs:
            if w > 1e-4: grp[c].add([i], w, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('Arm', 'ARMATURE'); md.object = arm
bpy.data.objects.remove(old)
# ---- muscle activation morph targets (driven in game by joint mechanics)
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import muscles
KEYS = {}
for sd, sn in ((1, 'L'), (-1, 'R')):
    for nm in ('biceps', 'triceps', 'quad', 'hamstring', 'calf', 'deltoid'): KEYS[f'm_{nm}_{sn}'] = [(nm, sd)]
KEYS['m_glute'] = [('glute', 1), ('glute', -1)]; KEYS['m_core'] = [('abs', 1), ('abs', -1), ('oblique', 1), ('oblique', -1)]
KEYS['m_chest'] = [('pec', 1), ('pec', -1)]; KEYS['m_back'] = [('lat', 1), ('lat', -1), ('trap', 1), ('trap', -1)]
for o in meshes:
    if o.name not in ('skin', 'shirt', 'tank', 'pants'): continue
    k = 1.0 if o.name == 'skin' else 0.9; o.data.calc_loop_triangles(); o.shape_key_add(name='Basis', from_mix=False)
    for kn_, parts in KEYS.items():
        sk_ = o.shape_key_add(name=kn_, from_mix=False)
        for i, v in enumerate(o.data.vertices):
            side = 1 if v.co.x >= 0 else -1; d = 0.0
            for nm, sd in parts:
                if nm in ('abs', 'pec', 'lat', 'trap', 'glute') or sd == side: d += muscles.disp(v.co, v.normal, nm, sd, True)
            sk_.data[i].co = v.co + v.normal * d * k

import correctives; correctives.add_correctives(meshes)
# ---- human joint limits as Limit Rotation constraints (kept in the .blend; glTF does not carry constraints)
LIM = {'tibia': (0, 150, -5, 5, -5, 5), 'radius': (0, 150, -10, 10, -80, 80), 'femur': (-120, 20, -45, 45, -40, 40), 'humerus': (-60, 180, -60, 100, -90, 90)}
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
for pb in arm.pose.bones:
    key = pb.name.rsplit('_', 1)[0]
    if key in LIM:
        a = LIM[key]; c = pb.constraints.new('LIMIT_ROTATION'); c.owner_space = 'LOCAL'; c.use_limit_x = c.use_limit_y = c.use_limit_z = True
        c.min_x, c.max_x, c.min_y, c.max_y, c.min_z, c.max_z = [math.radians(x) for x in a]
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath='/tmp/bl/jason_206.blend'); pickle.dump({n: (p, tuple(h), tuple(t), r) for n, (p, h, t, r) in B.items()}, open('/tmp/bl/bones206.pkl', 'wb'))
print('saved; meshes', [(o.name, len(o.vertex_groups)) for o in meshes])
