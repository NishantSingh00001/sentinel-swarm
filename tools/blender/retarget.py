# Retarget CMU motion-capture (BVH, free for any use) onto the 17-bone Jason rig, bake clips, export GLB.
# usage: python3 retarget.py <out.glb> <clips.json>   (needs /tmp/mocap/*.bvh and /tmp/bl/jason_dressed.blend)
import sys, json, math, bpy
from mathutils import Vector as V, Quaternion as Q, Matrix
OUT, META = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath='/tmp/bl/jason_dressed.blend')
sc = bpy.context.scene; sc.render.fps = 30
arm = bpy.data.objects['Armature']
MAP = {'Hips': 'Hips', 'Spine': 'LowerBack', 'Chest': 'Spine1', 'Neck': 'Neck1', 'Head': 'Head', 'ArmL': 'LeftArm', 'ForeL': 'LeftForeArm', 'HandL': 'LeftHand', 'ArmR': 'RightArm', 'ForeR': 'RightForeArm', 'HandR': 'RightHand',
       'ThighL': 'LeftUpLeg', 'ShinL': 'LeftLeg', 'FootL': 'LeftFoot', 'ThighR': 'RightUpLeg', 'ShinR': 'RightLeg', 'FootR': 'RightFoot'}
ORDER = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'ArmL', 'ForeL', 'HandL', 'ArmR', 'ForeR', 'HandR', 'ThighL', 'ShinL', 'FootL', 'ThighR', 'ShinR', 'FootR']
Rr = {n: (arm.matrix_world @ arm.data.bones[n].matrix_local).to_quaternion() for n in ORDER}
PAR = {n: (arm.data.bones[n].parent.name if arm.data.bones[n].parent else None) for n in ORDER}
OURS_HIPS_Z = arm.data.bones['Hips'].head_local.z
CLIPS = {}
MEAN = []
# our rig rests in an A-pose, the CMU capture in a T-pose: lift each arm chain to horizontal before applying the capture delta
CORR = {}
for sd in 'LR':
    b = arm.data.bones['Arm' + sd]; v = (arm.matrix_world.to_3x3() @ (b.tail_local - b.head_local)).normalized()
    hor = V((1 if v.x > 0 else -1, 0, 0)); c = v.rotation_difference(hor)
    for n in ('Arm', 'Fore', 'Hand'): CORR[n + sd] = c

def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=path, axis_forward='-Z', axis_up='Y', global_scale=0.0564, rotate_mode='NATIVE', update_scene_fps=False, update_scene_duration=False)
    return [o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE'][0]

def sample(bvh, step=4):
    act = bvh.animation_data.action; f0, f1 = int(act.frame_range[0]), int(act.frame_range[1]); frames = []
    rest = {k: (bvh.matrix_world @ bvh.data.bones[v].matrix_local).to_quaternion() for k, v in MAP.items()}
    for f in range(f0, f1 + 1, step):
        sc.frame_set(f); fr = {'t': (f - f0) / 120.0}
        for k, v in MAP.items():
            pb = bvh.pose.bones[v]; W = (bvh.matrix_world @ pb.matrix).to_quaternion(); fr[k] = W @ rest[k].inverted()   # world-space delta from rest
        hp = bvh.matrix_world @ bvh.pose.bones['Hips'].matrix.translation; fr['p'] = hp.copy(); frames.append(fr)
    return frames

def pose_q(fr):
    W, q = {}, {}
    for n in ORDER:
        W[n] = fr[n] @ (CORR.get(n, Q()) @ Rr[n])
        if PAR[n] is None: q[n] = Rr[n].inverted() @ W[n]
        else:
            rel = Rr[PAR[n]].inverted() @ Rr[n]; q[n] = rel.inverted() @ W[PAR[n]].inverted() @ W[n]
    return q

def diff(a, b):
    return sum(2 * math.acos(min(1, abs(a[n].dot(b[n])))) for n in ORDER)

def bake(name, frames, loop, ratio, ground_ref):
    act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act
    for n in ORDER: arm.pose.bones[n].rotation_mode = 'QUATERNION'
    p0 = frames[0]['p']
    for i, fr in enumerate(frames):
        q = pose_q(fr)
        for n in ORDER:
            pb = arm.pose.bones[n]; pb.rotation_quaternion = q[n]; pb.keyframe_insert('rotation_quaternion', frame=i + 1)
        dz = (fr['p'].z - ground_ref) * ratio; loc = Rr['Hips'].inverted().to_matrix() @ V((0, 0, dz))   # vertical bob only, no horizontal root motion
        hb = arm.pose.bones['Hips']; hb.location = loc; hb.keyframe_insert('location', frame=i + 1)
    act.use_fake_user = True; return act

def finish(name, frames, tdur, extra):
    CLIPS[name] = {'duration': tdur, **extra}

# ---- walk and run: find a loop-closed window
def loop_clip(name, path, lo, hi, root_speed_from=None):
    bvh = load(path); fr = sample(bvh); poses = [pose_q(f) for f in fr]; best = None
    for s in range(0, len(fr) // 2):
        for L in range(int(lo * 30), int(hi * 30)):
            if s + L >= len(fr): break
            d = diff(poses[s], poses[s + L])
            if best is None or d < best[0]: best = (d, s, L)
    _, s, L = best; w = fr[s:s + L + 1]
    dist = (w[-1]['p'] - w[0]['p']); dist.z = 0; T = (w[-1]['t'] - w[0]['t'])
    ratio = OURS_HIPS_Z / (sum(f['p'].z for f in w) / len(w))
    spd = dist.length / T * 1.0   # metres per second as captured (already metre-scaled by the BVH import)
    ref = sum(f['p'].z for f in w) / len(w)
    w[-1] = dict(w[0], t=w[-1]['t'])   # exact loop closure
    bake(name, w, True, ratio, ref)
    if name == 'Walk': MEAN.append((w, ref, ratio))
    CLIPS[name] = {'duration': T, 'speed': spd * ratio, 'frames': len(w), 'closure_error_rad': best[0]}
    bpy.data.objects.remove(bvh)
loop_clip('Walk', '/tmp/mocap/16_15.bvh', 0.85, 1.35)
loop_clip('Run', '/tmp/mocap/16_35.bvh', 0.50, 0.85)

# ---- jump: one clip from crouch to landing recovery
bvh = load('/tmp/mocap/02_04.bvh'); fr = sample(bvh); y0 = fr[0]['p'].z
air = [i for i, f in enumerate(fr) if f['p'].z > y0 + 0.05]
a, b = air[0], air[-1]; s, e = max(0, a - 22), min(len(fr) - 1, b + 18); w = fr[s:e + 1]
ratio = OURS_HIPS_Z / y0
bake('Jump', w, False, ratio, y0)
CLIPS['Jump'] = {'duration': w[-1]['t'] - w[0]['t'], 'takeoff': fr[a]['t'] - w[0]['t'], 'land': fr[b]['t'] - w[0]['t'], 'peak_m': (max(f['p'].z for f in w) - y0) * ratio, 'frames': len(w)}
bpy.data.objects.remove(bvh)
# ---- idle: neutral standing pose = mean of the walk cycle (legs together, arms relaxed), baked as a 1 s hold with a tiny breathing sway
w, ref, rt = MEAN[0]
def meanq(n):
    q0 = w[0][n]; acc = Q((0, 0, 0, 0))
    for f in w:
        q = f[n].copy()
        if q.dot(q0) < 0: q.negate()
        acc = Q((acc.w + q.w, acc.x + q.x, acc.y + q.y, acc.z + q.z))
    acc.normalize(); return acc
mf = {n: meanq(n) for n in ORDER}; mf['p'] = V((0, 0, ref)); mf['t'] = 0.0
bake('Idle', [mf, dict(mf, t=1.0)], True, rt, ref); CLIPS['Idle'] = {'duration': 1.0}
json.dump(CLIPS, open(META, 'w'), indent=1)
for n, act in [(a.name, a) for a in bpy.data.actions if a.name in CLIPS]:
    pass
# NLA tracks so the glTF exporter writes every clip
arm.animation_data.action = None
for name in CLIPS:
    tr = arm.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, bpy.data.actions[name])
for o in list(bpy.data.objects):
    if o.type == 'ARMATURE' and o is not arm: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='JPEG', export_jpeg_quality=80, export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=False, export_yup=True)
print(json.dumps(CLIPS))
