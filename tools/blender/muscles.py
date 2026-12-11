# Procedural muscle model. Each muscle is a spindle between an origin and an insertion with a belly profile, acting on the skin
# on the side it lies on. Static relief gives resting definition; per-muscle activation (driven by joint mechanics in game) gives bulge.
import math
from mathutils import Vector as V
def _m(p, sg):  return V((p[0] * sg, p[1], p[2]))
# name: (origin, insertion, sigma, static amp (m), dynamic amp (m), facing (x,y,z) or None, belly power, bands)
LAND = {'sh': (0.197, -0.016, 1.492), 'el': (0.374, -0.022, 1.296), 'wr': (0.507, -0.211, 1.169), 'hip': (0.122, 0.004, 0.989), 'kn': (0.164, -0.031, 0.555), 'an': (0.2, -0.01, 0.075)}
def lerp(a, b, t): return a + (b - a) * t
def defs(sg):
    L = {k: _m(v, sg) for k, v in LAND.items()}; sh, el, wr, hp, kn, an = L['sh'], L['el'], L['wr'], L['hip'], L['kn'], L['an']
    F = lambda x, y, z: V((x * sg, y, z))
    return {
        'deltoid': (sh + V((0, 0, 0.035)), lerp(sh, el, 0.5), 0.055, 0.012, 0.006, None, 0.8, 0),
        'biceps': (lerp(sh, el, 0.15), lerp(sh, el, 0.9), 0.040, 0.011, 0.014, F(0, -1, 0), 1.0, 0),
        'triceps': (lerp(sh, el, 0.1), lerp(sh, el, 0.85), 0.042, 0.011, 0.009, F(0, 1, 0), 1.0, 0),
        'forearm': (lerp(el, wr, 0.08), lerp(el, wr, 0.6), 0.036, 0.008, 0.006, None, 0.9, 0),
        'pec': (F(0.03, -0.10, 1.36), F(0.17, -0.06, 1.44), 0.075, 0.020, 0.008, F(0, -1, 0), 0.7, 0),
        'abs': (F(0.03, -0.095, 1.20), F(0.03, -0.09, 1.00), 0.032, 0.008, 0.006, F(0, -1, 0), 0.5, 3),
        'oblique': (F(0.12, -0.04, 1.22), F(0.135, -0.02, 1.02), 0.05, 0.008, 0.004, F(1, 0, 0), 0.7, 0),
        'lat': (F(0.04, 0.06, 1.00), F(0.17, 0.03, 1.38), 0.07, 0.014, 0.008, F(0, 1, 0), 0.8, 0),
        'trap': (F(0.02, 0.045, 1.62), F(0.14, 0.05, 1.50), 0.05, 0.012, 0.005, F(0, 1, 0), 0.6, 0),
        'glute': (F(0.03, 0.08, 1.00), F(0.13, 0.08, 0.83), 0.075, 0.016, 0.010, F(0, 1, 0), 0.8, 0),
        'quad': (hp + V((0, -0.03, -0.05)), kn + V((0, -0.03, 0.08)), 0.072, 0.015, 0.012, F(0, -1, 0), 0.9, 0),
        'hamstring': (hp + V((0, 0.03, -0.06)), kn + V((0, 0.02, 0.10)), 0.062, 0.010, 0.010, F(0, 1, 0), 0.9, 0),
        'adductor': (hp + V((0, 0.0, -0.08)), kn + V((0, 0.0, 0.14)), 0.05, 0.008, 0.003, F(-1, 0, 0), 0.7, 0),
        'calf': (kn + V((0, 0.03, -0.04)), lerp(kn, an, 0.55) + V((0, 0.02, 0)), 0.046, 0.018, 0.012, F(0, 1, 0), 0.6, 0),
        'tibialis': (lerp(kn, an, 0.12) + V((0, -0.025, 0)), lerp(kn, an, 0.72) + V((0, -0.02, 0)), 0.028, 0.006, 0.004, F(0, -1, 0), 0.9, 0)}
DEFS = {1: defs(1), -1: defs(-1)}
def disp(p, n, name, side, dynamic):
    """Displacement (metres) along the vertex normal for one muscle on one side. side: +1 left (x>0), -1 right."""
    a, b, sig, st, dy, face, pw, bands = DEFS[side][name]
    if p.x * side < -0.02 and name not in ('abs', 'pec', 'trap', 'lat', 'glute'): return 0.0
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.dot(ab), 1e-9))); d = (p - (a + ab * t)).length
    w = math.exp(-(d / sig) ** 2) * math.sin(math.pi * t) ** pw
    if bands: w *= 0.55 + 0.45 * (0.5 + 0.5 * math.cos(2 * math.pi * bands * t + math.pi))
    if face is not None:
        f = n.dot(face.normalized()); w *= max(0.0, min(1.0, (f - 0.1) / 0.5))
    return w * (dy if dynamic else st)
