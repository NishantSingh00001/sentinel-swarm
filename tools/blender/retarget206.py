# Retarget CMU mocap (BVH) onto the 206-bone anatomical skeleton, bake clips, export GLB.
# Drivers take the captured rotation, vertebral chains share it equally, fingers get a relaxed anatomical curl.
import sys, json, math, pickle, bpy
from mathutils import Vector as V, Quaternion as Q, Matrix
OUT, META = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/jason_206.blend')
sc = bpy.context.scene; sc.render.fps = 30
arm = bpy.data.objects['Armature206']; BN = arm.data.bones
ORDER = [b.name for b in BN]                                   # parents precede children in creation order
Rr = {n: (arm.matrix_world @ BN[n].matrix_local).to_quaternion() for n in ORDER}
PAR = {n: (BN[n].parent.name if BN[n].parent else None) for n in ORDER}
DRV = {'sacrum': 'Hips', 'frontal': 'Head'}; CHAINS = {'lumb': ([f'vert_L{i}' for i in range(5, 0, -1)], 'LowerBack'), 'tlow': ([f'vert_T{i}' for i in range(12, 5, -1)], 'Spine'),
       'tup': ([f'vert_T{i}' for i in range(5, 0, -1)], 'Spine1'), 'cerv': ([f'vert_C{i}' for i in range(7, 0, -1)], 'Neck1')}
for s, ms in (('L', 'Left'), ('R', 'Right')):
    for b, m in ((f'humerus_{s}', 'Arm'), (f'radius_{s}', 'ForeArm'), (f'capitate_{s}', 'Hand'), (f'femur_{s}', 'UpLeg'), (f'tibia_{s}', 'Leg'), (f'talus_{s}', 'Foot'), (f'clavicle_{s}', 'Shoulder')): DRV[b] = ms + m
    DRV[f'ulna_{s}'] = DRV[f'radius_{s}']                       # ulna turns with the radius
SAME = {f'ulna_{s}': f'radius_{s}' for s in 'LR'}
# A-pose vs T-pose correction for the arm chain
CORR = {}
for s in 'LR':
    b = BN[f'humerus_{s}']; v = (b.tail_local - b.head_local).normalized(); hor = V((1 if v.x > 0 else -1, 0, 0)); c = v.rotation_difference(hor)
    for n in (f'humerus_{s}', f'radius_{s}', f'ulna_{s}', f'capitate_{s}'): CORR[n] = c
    for n in ORDER:
        if n.endswith('_' + s) and (n.startswith(('metacarpal', 'phalanx', 'scaphoid', 'lunate', 'triquetrum', 'pisiform', 'trapezium', 'trapezoid', 'hamate'))): CORR[n] = c
# relaxed finger curl: world flexion axis = knuckle line, sign chosen so fingertips move toward the palm side (inward)
CURL = {}
for s, sg in (('L', 1), ('R', -1)):
    idx, pky = BN[f'metacarpal_2_{s}'].head_local, BN[f'metacarpal_5_{s}'].head_local; lat = (pky - idx).normalized()
    for fn in range(1, 6):
        G = {2: (22, 32, 20), 3: (30, 42, 26), 4: (38, 50, 32), 5: (44, 56, 36)}  # relaxed hand: curl grows index to little finger
        for ph, ang in zip(('p', 'm', 'd'), G[fn]) if fn > 1 else (("p", 12), ("d", 14)):
            n = f'phalanx_{fn}_{ph}_{s}'
            if n not in BN: continue
            d = (BN[n].tail_local - BN[n].head_local).normalized(); th = math.radians(ang)
            for sign in (1, -1):
                r = Q(lat * sign, th); dv = r @ d - d
                if dv.x * sg < 0: CURL[n] = Q((Rr[n].inverted() @ (lat * sign)), th); break

import math as _m
def _rotY(phi): return Q((0, 1, 0), phi)
def keep_apart(Wt, n, sg):
    """No adduction past the rest stance (+2 cm): the captured subject has a much narrower pelvis, so his legs would cross Jason's."""
    rd = Rr[n] @ V((0, 1, 0)); xt = max(sg * (Wt @ V((0, 1, 0))).x, sg * rd.x + 0.02)
    lo, hi = -0.6, 0.6
    f = lambda ph: sg * ((_rotY(ph) @ Wt) @ V((0, 1, 0))).x - xt
    if f(0.0) >= -1e-4: return Wt
    for _ in range(30):
        mid = (lo + hi) / 2
        if f(mid) < 0: hi = mid
        else: lo = mid
    return _rotY((lo + hi) / 2) @ Wt
ARM_ABD = 0.24
def fk_solve(fr):
    """fr: mocap world deltas per mocap bone. Returns local basis quaternions for every bone."""
    q = {n: Q() for n in ORDER}; W = {}
    for n in ORDER: q[n] = CURL.get(n, Q())
    def world(n):
        if n in W: return W[n]
        p = PAR[n]; rel = (Rr[p].inverted() @ Rr[n]) if p else Q()
        W[n] = ((world(p) @ rel) if p else Rr[n]) @ q[n]; return W[n]
    for n in ORDER:
        p = PAR[n]; rel = (Rr[p].inverted() @ Rr[n]) if p else Q()
        for key, (chain, m) in CHAINS.items():
            if n == chain[0]:
                Wt = fr[m] @ (CORR.get(n, Q()) @ Rr[n]); Wp = world(p) if p else Q()
                qt = rel.inverted() @ Wp.inverted() @ Wt; k = len(chain)
                for c in chain: q[c] = Q().slerp(qt, 1.0 / k)
                for c in chain: W.pop(c, None)
        if n in DRV and n not in SAME:
            Wt = fr[DRV[n]] @ (CORR.get(n, Q()) @ Rr[n]); Wp = world(p) if p else Q()
            sgn = 1 if n.endswith('_L') else -1
            if n.startswith(('femur', 'tibia')): Wt = keep_apart(Wt, n, sgn)
            if n.startswith(('humerus', 'radius', 'capitate')): Wt = _rotY(-ARM_ABD * sgn) @ Wt
            q[n] = rel.inverted() @ Wp.inverted() @ Wt if p else Rr[n].inverted() @ Wt
        elif n in SAME: q[n] = q[SAME[n]].copy()
        W.pop(n, None)
        # invalidate descendants' cached worlds
        for k2 in list(W):
            if k2 != n: W.pop(k2, None)
    return q
def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=path, axis_forward='-Z', axis_up='Y', global_scale=0.0564, rotate_mode='NATIVE', update_scene_fps=False, update_scene_duration=False)
    return [o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE'][0]
MOC = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
def sample(bvh, step=4):
    act = bvh.animation_data.action; f0, f1 = int(act.frame_range[0]), int(act.frame_range[1]); frames = []
    rest = {m: (bvh.matrix_world @ bvh.data.bones[m].matrix_local).to_quaternion() for m in MOC}
    for f in range(f0, f1 + 1, step):
        sc.frame_set(f); fr = {'t': (f - f0) / 120.0}
        for m in MOC: fr[m] = (bvh.matrix_world @ bvh.pose.bones[m].matrix).to_quaternion() @ rest[m].inverted()
        fr['p'] = (bvh.matrix_world @ bvh.pose.bones['Hips'].matrix.translation).copy(); frames.append(fr)
    return frames
KEYED = [n for n in ORDER if n in DRV or n in CURL or any(n in c for c, _ in CHAINS.values())]
HIPS_Z = BN['sacrum'].head_local.z; CLIPS = {}; MEAN = []
def bake(name, frames, ratio, ref):
    act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act
    for n in ORDER: arm.pose.bones[n].rotation_mode = 'QUATERNION'
    for i, fr in enumerate(frames):
        q = fk_solve(fr)
        for n in KEYED: pb = arm.pose.bones[n]; pb.rotation_quaternion = q[n]; pb.keyframe_insert('rotation_quaternion', frame=i + 1)
        hb = arm.pose.bones['sacrum']; hb.location = Rr['sacrum'].inverted().to_matrix() @ V((0, 0, (fr['p'].z - ref) * ratio)); hb.keyframe_insert('location', frame=i + 1)
    act.use_fake_user = True
def dist(a, b): return sum(2 * math.acos(min(1, abs(a[n].dot(b[n])))) for n in DRV if n not in SAME)
def loop_clip(name, path, lo, hi):
    bvh = load(path); fr = sample(bvh); poses = [fk_solve(f) for f in fr]; best = None
    for s in range(0, len(fr) // 2):
        for L in range(int(lo * 30), int(hi * 30)):
            if s + L >= len(fr): break
            d = dist(poses[s], poses[s + L])
            if best is None or d < best[0]: best = (d, s, L)
    _, s, L = best; w = fr[s:s + L + 1]; dd = w[-1]['p'] - w[0]['p']; dd.z = 0; T = w[-1]['t'] - w[0]['t']
    ref = sum(f['p'].z for f in w) / len(w); ratio = HIPS_Z / ref; w[-1] = dict(w[0], t=w[-1]['t'])
    bake(name, w, ratio, ref); CLIPS[name] = {'duration': T, 'speed': dd.length / T * ratio, 'frames': len(w), 'closure_error_rad': best[0]}
    if name == 'Walk': MEAN.append((w, ref, ratio))
    bpy.data.objects.remove(bvh)
loop_clip('Walk', '/tmp/mocap/16_15.bvh', 0.85, 1.35); loop_clip('Run', '/tmp/mocap/16_35.bvh', 0.50, 0.85)
bvh = load('/tmp/mocap/02_04.bvh'); fr = sample(bvh); y0 = fr[0]['p'].z; air = [i for i, f in enumerate(fr) if f['p'].z > y0 + 0.05]; a, b = air[0], air[-1]
s0, e0 = max(0, a - 22), min(len(fr) - 1, b + 18); w = fr[s0:e0 + 1]; bake('Jump', w, HIPS_Z / y0, y0)
CLIPS['Jump'] = {'duration': w[-1]['t'] - w[0]['t'], 'takeoff': fr[a]['t'] - w[0]['t'], 'land': fr[b]['t'] - w[0]['t'], 'frames': len(w)}; bpy.data.objects.remove(bvh)
w, ref, rt = MEAN[0]
def meanq(m):
    q0 = w[0][m]; acc = Q((0, 0, 0, 0))
    for f in w:
        q = f[m].copy()
        if q.dot(q0) < 0: q.negate()
        acc = Q((acc.w + q.w, acc.x + q.x, acc.y + q.y, acc.z + q.z))
    acc.normalize(); return acc
mf = {m: meanq(m) for m in MOC}; mf['p'] = V((0, 0, ref)); mf['t'] = 0.0
bake('Idle', [mf, dict(mf, t=1.0)], rt, ref); CLIPS['Idle'] = {'duration': 1.0}
json.dump(CLIPS, open(META, 'w'), indent=1)
arm.animation_data.action = None
for name in CLIPS: tr = arm.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, bpy.data.actions[name])
for o in list(bpy.data.objects):
    if o.type == 'ARMATURE' and o is not arm: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_skins=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='JPEG', export_jpeg_quality=80, export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=False, export_yup=True)
print(json.dumps(CLIPS))
