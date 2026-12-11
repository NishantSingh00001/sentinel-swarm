# Hub props for Sentinel Swarm: dais, pillars, door frames (one per room), consoles. Static meshes, vertex colours.
import sys, math, bpy, bmesh
from mathutils import Vector as V, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
R = 14
def obj(name, bm_fn, color, loc=(0, 0, 0), rot=0.0, bevel=0.03):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bm_fn(bm); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.location = (loc[0], -loc[1], loc[2]); o.rotation_euler = (0, 0, rot)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='b')
    ca = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for pl in o.data.polygons:
        k = 0.85 + 0.15 * max(0, pl.normal.z)
        for li in pl.loop_indices: ca.data[li].color = (color[0] * k, color[1] * k, color[2] * k, 1)
    for p in o.data.polygons: p.use_smooth = False
    o.select_set(False); return o
def box(w, d, h, z0=0):
    def f(bm): bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, z0 + h / 2)) @ Matrix.Diagonal((w, d, h, 1)))
    return f
def cyl(r, h, z0=0, n=32):
    def f(bm): bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=h, matrix=Matrix.Translation((0, 0, z0 + h / 2)))
    return f
STEEL = (0.16, 0.19, 0.25); DARK = (0.07, 0.09, 0.12); GLOW = (1, 1, 1)
# central dais with rings
obj('dais', cyl(3.2, 0.25, 0, 48), STEEL, bevel=0.05)
obj('dais_ring', cyl(2.6, 0.30, 0, 48), DARK, bevel=0.03)
# pillars around the hall
for i in range(10):
    a = (i + 0.5) / 10 * math.tau; r = 10.5
    obj(f'pillar_{i}', box(0.7, 0.7, 5.0), STEEL, (math.cos(a) * r, -math.sin(a) * r * -1 if False else math.sin(a) * r, 0), a)
    obj(f'pillar_light_{i}', box(0.12, 0.74, 3.6, 0.7), GLOW, (math.cos(a) * r, math.sin(a) * r, 0), a, bevel=0.0)
# door frames (tinted per room by the client), same angles as the hub doors
for i in range(5):
    a = (i / 5) * math.tau - math.pi / 2; cx, cz = math.cos(a) * R * 0.955, math.sin(a) * R * 0.955
    def frame(bm):
        for (w, d, h, x, z) in [(0.22, 0.4, 3.4, -1.25, 0), (0.22, 0.4, 3.4, 1.25, 0), (2.7, 0.4, 0.22, 0, 3.2)]:
            bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x, 0, z + h / 2)) @ Matrix.Diagonal((w, d, h, 1)))
    obj(f'frame_{i}', frame, GLOW, (cx, cz, 0), -a + math.pi / 2, bevel=0.02)
    # console desk in front of each door
    r2 = R * 0.66; ca_, sa = math.cos(a) * r2, math.sin(a) * r2
    obj(f'console_{i}', box(1.5, 0.7, 0.95), STEEL, (ca_, sa, 0), -a + math.pi / 2, bevel=0.04)
    obj(f'screen_{i}', box(1.3, 0.05, 0.6, 0.95), GLOW, (ca_ + math.cos(a) * -0.18, sa + math.sin(a) * -0.18, 0.12), -a + math.pi / 2, bevel=0.0)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', use_selection=True, export_attributes=False, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE', export_materials='NONE', export_yup=True)
