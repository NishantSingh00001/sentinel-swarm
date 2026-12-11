# Corrective shape keys for the joints where linear skinning fails: elbow, knee and shoulder.
# Each key is a displacement along the vertex normal around the joint: sides keep their volume, the inside of the bend pinches, the outside rises.
# They are driven in game by the joint angle (src/avatar.ts: c_elbow_*, c_knee_*, c_shoulder_*), so they ride along in the glTF as morph targets.
import math
from mathutils import Vector as V
import muscles
KINDS = ('elbow', 'knee', 'shoulder')
def corr(p, n, kind, side):
    if p.x * side < -0.02: return 0.0
    L = muscles.LAND; c = muscles._m(L[{'elbow': 'el', 'knee': 'kn', 'shoulder': 'sh'}[kind]], side)
    if kind == 'shoulder': c = c + V((-0.03 * side, 0, -0.05))
    w = math.exp(-(((p - c).length) / (0.085 if kind != 'knee' else 0.09)) ** 2); ny, nz = n.y, n.z; side_f = 1 - abs(ny)
    if kind == 'elbow': return w * (0.014 * side_f - 0.008 * max(0, -ny) + 0.007 * max(0, ny))      # sides keep volume, crease pinches, olecranon points
    if kind == 'knee': return w * (0.012 * side_f - 0.010 * max(0, ny) + 0.008 * max(0, -ny))      # sides keep volume, back-of-knee pinches, kneecap rises
    return w * (0.012 * max(0, nz) - 0.012 * max(0, -nz) + 0.006 * side_f)                         # deltoid fills as the arm lifts, armpit pinches
def add_correctives(meshes, names=('skin', 'shirt', 'tank', 'pants')):
    """Adds c_<kind>_<L|R> shape keys to every listed mesh (each mesh must already have a Basis key)."""
    for o in meshes:
        if o.name not in names: continue
        k = 1.0 if o.name == 'skin' else 0.9
        for kind in KINDS:
            for sd, sn in ((1, 'L'), (-1, 'R')):
                sk_ = o.shape_key_add(name=f'c_{kind}_{sn}', from_mix=False)
                for i, v in enumerate(o.data.vertices):
                    if v.co.x * sd < -0.02: continue
                    sk_.data[i].co = v.co + v.normal * corr(v.co, v.normal, kind, sd) * k
