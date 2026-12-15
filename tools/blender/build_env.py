# Sentinel Swarm hub environment: modelled hall (walls with window openings, ceiling ring light, workstations, racks, crates, holo table).
# Your concept art is used as real surfaces (window views, wall screens, monitors), not as a wrapped backdrop.
import os, math, bpy, bmesh, random
import mathutils
from mathutils import Matrix
def V(*a): return mathutils.Vector(a[0] if len(a) == 1 else a)
random.seed(3)
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '..', 'bg_src')
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(name, col=(0.1, 0.1, 0.12), met=0.0, rough=0.6, emit=None, estr=0.0, tex=None, unlit=False):
    k = (name,)
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rough
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(ART, tex))
        if unlit:
            b.inputs['Base Color'].default_value = (0, 0, 0, 1); nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.0
        else: nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*col, 1)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = estr
    MATS[name] = m; return m
def P(x, y, z): return V((x, -y, z))                         # Three (x,y,z) -> Blender: Three z is Blender -y
def link(me, name, m, loc=(0, 0, 0), rot=0.0):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (0, 0, rot)
    me.materials.append(m)
    for p in me.polygons: p.use_smooth = False
    return o
def box(name, size, m, loc, rot=0.0, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, calc_uvs=True)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts); 
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
    bm.to_mesh(me); bm.free(); return link(me, name, m, loc, rot)
def cyl(name, r, h, m, loc, n=32, r2=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h, calc_uvs=True); bm.to_mesh(me); bm.free(); return link(me, name, m, loc)
def torus(name, R, r, m, loc, nu=64, nv=10):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [[bm.verts.new(((R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v))) for v in [math.tau * j / nv for j in range(nv)]] for u in [math.tau * i / nu for i in range(nu)]]
    for i in range(nu):
        for j in range(nv): bm.faces.new((vs[i][j], vs[(i + 1) % nu][j], vs[(i + 1) % nu][(j + 1) % nv], vs[i][(j + 1) % nv]))
    bm.to_mesh(me); bm.free(); return link(me, name, m, loc)
def quad(name, w, h, m, loc, rot=0.0):                       # vertical quad facing local +Y, with UVs
    me = bpy.data.meshes.new(name); bm = bmesh.new(); vs = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs); lay = bm.loops.layers.uv.verify()
    for l, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[lay].uv = uv
    bm.to_mesh(me); bm.free(); return link(me, name, m, loc, rot)
def face_center(bx, by):                                      # rotation about Z so local +Y points at the origin
    d = V((-bx, -by)); return math.atan2(-d.x, d.y)
def ring(r, ang, f=P): return f(math.cos(ang) * r, 0, math.sin(ang) * r)
def lv(c, z): return V((c.x, c.y, z))
def at(r, ang, z=0): return V((math.cos(ang) * r, -math.sin(ang) * r, z))

STEEL = mat('steel', (0.07, 0.08, 0.1), 0.85, 0.38); DARK = mat('dark', (0.025, 0.03, 0.04), 0.5, 0.55); PLATE = mat('plate', (0.045, 0.055, 0.07), 0.7, 0.45)
CYAN = mat('cyan', (0, 0, 0), 0, 0.3, (0.2, 0.85, 1.0), 6.0); ORANGE = mat('orange', (0, 0, 0), 0, 0.3, (1.0, 0.45, 0.08), 6.0); WHITE = mat('white', (0, 0, 0), 0, 0.3, (0.8, 0.95, 1.0), 5.0)
CASE = mat('case', (0.05, 0.055, 0.06), 0.6, 0.5); LEATHER = mat('leather', (0.03, 0.03, 0.035), 0.1, 0.7); GREEN = mat('leaf', (0.05, 0.2, 0.06), 0, 0.7)
# ---- floor: tiled disc, glossy, with inlaid rings
cyl('floor', 26.2, 0.2, mat('floor', (0.03, 0.04, 0.055), 0.9, 0.22), P(0, 0, -0.1), 96)
for r, mm in ((4.6, ORANGE), (9.0, CYAN), (17.2, ORANGE), (20.5, CYAN)):
    torus(f'inlay_{r}', r, 0.045, mm, P(0, 0, 0.012), 128, 4)
for i in range(24):                                          # radial seams
    a = math.tau * i / 24; box(f'seam{i}', (0.05, 20.0, 0.012), DARK, lv(at(15.0, a), 0.006), face_center(at(15, a).x, -at(15, a).y) + math.pi / 2)
# ---- walls: octagon, window openings on the even panels
RW, WH = 27.0, 15.0; side = 2 * RW * math.tan(math.pi / 8)
view = {0: 'sr/cityops.jpg', 2: 'sr/alien.jpg', 4: 'sr/industrial.jpg', 6: 'sr/cityops.jpg'}
screens = {1: ('crops/worldmap.jpg', 11.0, 6.2), 3: ('crops/globe.jpg', 7.0, 7.0), 5: ('crops/worldmap.jpg', 11.0, 6.2), 7: ('crops/globe.jpg', 7.0, 7.0)}
for i in range(8):
    a = math.radians(22.5 + 45 * i); c = at(RW, a); rz = face_center(c.x, c.y) if False else math.atan2(c.x, -c.y) + 0  # outward normal
    rz = face_center(c.x, c.y)                                  # local +Y faces the hall centre
    def put(name, size, off, m, bev=0.0):                    # off = (along wall, inward, height)
        right = V((math.cos(rz), math.sin(rz), 0)); fwd = V((-math.sin(rz), math.cos(rz), 0)); l = c + right * off[0] + fwd * off[1]
        return box(name, size, m, V((l.x, l.y, off[2])), rz, bev)
    if i % 2 == 0:                                           # window wall: frame around a 13 x 8 opening, raised sill
        ow, oh, z0 = 14.0, 8.5, 2.6
        put(f'w{i}_sill', (side, 0.8, z0), (0, 0, z0 / 2), PLATE); put(f'w{i}_head', (side, 0.8, WH - z0 - oh), (0, 0, z0 + oh + (WH - z0 - oh) / 2), PLATE)
        sw = (side - ow) / 2; put(f'w{i}_L', (sw, 0.8, oh), (-(ow / 2 + sw / 2), 0, z0 + oh / 2), PLATE); put(f'w{i}_R', (sw, 0.8, oh), ((ow / 2 + sw / 2), 0, z0 + oh / 2), PLATE)
        for s in (-1, 1): put(f'w{i}_mullion{s}', (0.5, 1.0, oh), (s * ow / 2, 0.15, z0 + oh / 2), STEEL, 0.06)
        put(f'w{i}_trim_t', (ow, 0.12, 0.12), (0, 0.5, z0 + oh), CYAN); put(f'w{i}_trim_b', (ow, 0.12, 0.12), (0, 0.5, z0), ORANGE)
        put(f'w{i}_rail', (ow, 0.1, 0.1), (0, 0.55, z0 + 1.0), STEEL)
        vc = at(70, a); q = quad(f'view{i}', 124, 70, mat(f'view{i}', tex=view[i], unlit=True), V((vc.x, vc.y, 24)), face_center(vc.x, vc.y) if False else math.atan2(vc.x, -vc.y) * 0 + rz)
    else:
        put(f'w{i}_slab', (side, 0.8, WH), (0, 0, WH / 2), PLATE)
        t, w, h = screens[i]; sc = box(f'w{i}_screen', (w, 0.08, h), mat(f'scr{i}', tex=t, unlit=True), lv(c + V((-math.sin(rz), math.cos(rz), 0)) * 0.46, 6.0), rz)
        put(f'w{i}_bezel', (w + 0.5, 0.2, h + 0.5), (0, 0.4, 6.0), STEEL, 0.05)
        for k in range(6):                                   # vertical ribs
            put(f'w{i}_rib{k}', (0.35, 0.5, WH), (-side / 2 + 1.0 + k * (side - 2) / 5, 0.3, WH / 2), STEEL)
        put(f'w{i}_strip', (side * 0.8, 0.1, 0.14), (0, 0.5, 1.3), ORANGE if i % 4 == 1 else CYAN)
# ---- ceiling: disc, radial beams, big ring lights
cyl('ceiling', 29, 0.4, DARK, P(0, 0, WH), 64)
torus('ring_big', 7.0, 0.22, WHITE, P(0, 0, WH - 0.4), 96, 8); torus('ring_mid', 11.5, 0.12, CYAN, P(0, 0, WH - 0.35), 96, 6); torus('ring_out', 18.0, 0.12, ORANGE, P(0, 0, WH - 0.35), 96, 6)
for i in range(12):
    a = math.tau * i / 12; c = at(14, a); box(f'beam{i}', (0.5, 28, 0.7), STEEL, V((c.x, c.y, WH - 0.55)), face_center(c.x, c.y) + math.pi / 2 * 0 + (math.atan2(c.y, c.x) - math.atan2(c.y, c.x)) + 0, 0.05)
# ---- volumetric light shafts: additive translucent cones/prisms (the cheap stand-in for volumetric fog)
def shaft_mat(name, col, a):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = 1.0; b.inputs['Alpha'].default_value = a; m.blend_method = 'BLEND'; return m
SH_W, SH_C, SH_O = shaft_mat('shaft_white', (0.75, 0.9, 1.0), 0.035), shaft_mat('shaft_cyan', (0.2, 0.8, 1.0), 0.03), shaft_mat('shaft_orange', (1.0, 0.5, 0.15), 0.03)
for i in range(16):                                           # ceiling ring: cones falling to the floor
    a = math.tau * i / 16; c = at(7.0, a); cyl(f'shaft_r{i}', 1.3, WH - 0.5, SH_W, V((c.x, c.y, (WH - 0.5) / 2)), 10, 0.15).rotation_euler = (0, 0, 0)
for i in range(0, 8, 2):                                      # window shafts: slanted prisms from each opening to the floor
    a = math.radians(22.5 + 45 * i); c = at(RW - 1.0, a); d = at(RW - 11.0, a)
    for k in (-4, 0, 4):
        t = V((-math.sin(a) * -1, 0, 0)) if False else V((math.sin(a) * k * 0.9, math.cos(a) * k * 0.9, 0))
        mid = V(((c.x + d.x) / 2 + t.x, (c.y + d.y) / 2 + t.y, 5.0)); o = box(f'shaft_w{i}_{k}', (1.6, 13.0, 0.2), SH_C if i % 4 == 0 else SH_O, mid, face_center(c.x, c.y)); o.rotation_euler[0] = -0.6
# ---- props between r=21..25 on the solid walls and window sills
def desk(a, r=23.0):
    c = at(r, a); rz = face_center(c.x, c.y); R_ = V((math.cos(rz), math.sin(rz), 0)); F = V((-math.sin(rz), math.cos(rz), 0))
    base = V(c.x, c.y, 0)
    box('desk_top', (4.2, 1.5, 0.12), STEEL, base + V(0, 0, 0.92), rz, 0.02)
    for s in (-1, 1): box('desk_leg', (0.12, 1.4, 0.9), DARK, base + R_ * (s * 1.95) + V(0, 0, 0.45), rz)
    box('desk_drawer', (0.9, 1.3, 0.8), PLATE, base + R_ * 1.5 + V(0, 0, 0.45), rz, 0.02)
    for k, t in enumerate(('crops/monitor_a.jpg', 'crops/monitor_b.jpg', 'crops/monitor_c.jpg')):
        p = base + R_ * ((k - 1) * 1.15) - F * -0.15; s_ = box('mon_screen', (1.05, 0.03, 0.62), mat('mon' + str(k), tex=t, unlit=True), V((p.x, p.y, 1.55)) + F * 0.0, rz)
        box('mon_frame', (1.12, 0.06, 0.69), DARK, V((p.x, p.y, 1.55)) - F * 0.045, rz, 0.01); box('mon_stand', (0.08, 0.08, 0.34), STEEL, V((p.x, p.y, 1.13)) - F * 0.05, rz)
    box('keyboard', (0.9, 0.3, 0.03), DARK, base + F * 0.55 + V(0, 0, 1.0), rz)
    ch = base + F * 1.9
    cyl('chair_seat', 0.32, 0.1, LEATHER, V((ch.x, ch.y, 0.55)), 20); cyl('chair_col', 0.04, 0.5, STEEL, V((ch.x, ch.y, 0.3)), 8); cyl('chair_base', 0.3, 0.05, STEEL, V((ch.x, ch.y, 0.04)), 5)
    box('chair_back', (0.6, 0.1, 0.8), LEATHER, ch + F * 0.28 + V(0, 0, 1.0), rz, 0.03)
    lamp = base - R_ * 1.9 + V(0, 0, 1.0); cyl('lamp_stem', 0.02, 0.5, STEEL, lamp + V(0, 0, 0.2), 6); box('lamp_head', (0.3, 0.12, 0.06), ORANGE, lamp + V(0, 0, 0.5), rz)
for a in (math.radians(22.5 + 45 * 1), math.radians(22.5 + 45 * 5)):
    for s in (-0.12, 0.0, 0.12): desk(a + s)
def rack(a, r=24.6):
    c = at(r, a); rz = face_center(c.x, c.y); F = V((-math.sin(rz), math.cos(rz), 0))
    box('rack', (1.1, 0.9, 3.4), DARK, V((c.x, c.y, 1.7)), rz, 0.02)
    for k in range(14):
        led = ORANGE if random.random() < 0.7 else CYAN; box('rack_led', (0.86, 0.02, 0.07), led, V((c.x, c.y, 0.3 + k * 0.22)) + F * 0.46, rz)
for a in (math.radians(22.5 + 45 * 3) + d for d in (-0.1, -0.05, 0.05, 0.1)): rack(a)
for a in (math.radians(22.5 + 45 * 7) + d for d in (-0.07, 0.07)): rack(a)
for a, r in ((math.radians(22.5 + 45 * 1) - 0.2, 22.5), (math.radians(22.5 + 45 * 5) + 0.22, 22.5), (math.radians(22.5 + 45 * 3) + 0.25, 21.5), (math.radians(22.5 + 45 * 7) - 0.2, 22.0), (math.radians(45), 24), (math.radians(135), 24), (math.radians(225), 24), (math.radians(315), 24)):
    c = at(r, a); rz = face_center(c.x, c.y)
    for k, (dx, dz) in enumerate(((0, 0), (1.3, 0), (0.6, 0.0))):
        R_ = V((math.cos(rz), math.sin(rz), 0)); p = c + R_ * dx
        box('case', (1.2, 0.7, 0.6 + 0.2 * k), CASE, V((p.x, p.y, 0.3 + 0.1 * k + (0.6 if k == 2 else 0))), rz + random.uniform(-0.08, 0.08), 0.03)
        box('case_latch', (0.1, 0.04, 0.12), STEEL, V((p.x, p.y, 0.45 + (0.6 if k == 2 else 0))) + V(-math.sin(rz), math.cos(rz), 0) * 0.36, rz)
# holo table + hologram
c = at(21.0, math.radians(-67.5)); cyl('holo_pedestal', 0.55, 0.9, STEEL, V((c.x, c.y, 0.45)), 16); cyl('holo_top', 1.7, 0.22, DARK, V((c.x, c.y, 1.0)), 32); torus('holo_rim', 1.7, 0.04, CYAN, V((c.x, c.y, 1.12)), 48, 4)
box('holo_city', (2.6, 0.03, 1.5), mat('holo', tex='crops/holo_city.jpg', unlit=True), V((c.x, c.y, 1.9)), face_center(c.x, c.y))
# plant
c = at(21.5, math.radians(22.5 + 45 * 1) + 0.33); cyl('pot', 0.4, 0.6, mat('pot', (0.8, 0.45, 0.1), 0, 0.5, (1.0, 0.5, 0.1), 1.2), V((c.x, c.y, 0.3)), 12, 0.32)
for k in range(9):
    a = math.tau * k / 9; box('leaf', (0.12, 0.5, 1.1), GREEN, V(c.x + math.cos(a) * 0.35, c.y + math.sin(a) * 0.35, 1.2), a + math.pi / 2, 0.02)
# structural columns between walls
for i in range(8):
    a = math.radians(45 * i); c = at(RW - 0.3, a); box(f'col{i}', (1.6, 1.6, WH), STEEL, V((c.x, c.y, WH / 2)), face_center(c.x, c.y), 0.12)
    box(f'col_led{i}', (0.12, 0.05, WH - 2), CYAN, V((c.x - math.cos(a) * 0.85, c.y + math.sin(a) * 0.85, WH / 2)), face_center(c.x, c.y))
# ---- baked lighting: Cycles renders the real light (ceiling rings, inlays, window views, LED strips) onto the floor and ceiling; the game shows it as emissive light on top of the glossy PBR
def bake_light(obj_name, size, samples, strength):
    ob = bpy.data.objects[obj_name]; m = ob.data.materials[0]; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    me = ob.data; [me.uv_layers.remove(me.uv_layers[0]) for _ in range(len(me.uv_layers))]; ul = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co; ul.data[li].uv = (v.x / (2 * 26.2) + 0.5, v.y / (2 * 26.2) + 0.5) if p.normal.z > 0.5 else (0.0005, 0.0005)   # only the top face gets the map; the underside would overwrite it   # planar top-down, floor material has no tiling texture
    img = bpy.data.images.new(obj_name + '_light', size, size); tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; nt.nodes.active = tn
    met = b.inputs['Metallic'].default_value; b.inputs['Metallic'].default_value = 0.0; b.inputs['Base Color'].default_value = (1, 1, 1, 1)   # diffuse bake of a metal is black; bake pure irradiance
    for o in bpy.data.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, use_clear=True)
    img.filepath_raw = os.path.join(HERE, '..', 'bg_src', obj_name + '_light.png'); img.file_format = 'PNG'; img.save()
    b.inputs['Metallic'].default_value = met; b.inputs['Base Color'].default_value = (0.03, 0.04, 0.055, 1)
    nt.links.new(tn.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(os.environ.get('BAKE_SAMPLES', '48')); sc.cycles.use_denoising = True
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.03, 0.05, 0.09, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = float(os.environ.get('WORLD', '0.08'))
for ang in range(0, 360, 90):                                 # soft ceiling panel lights
    c = at(9.0, math.radians(ang + 45)); bpy.ops.object.light_add(type='AREA', location=(c.x, c.y, WH - 1.0)); L = bpy.context.object; L.data.energy = float(os.environ.get('LIGHT', '2500')); L.data.size = 4; L.data.color = (0.8, 0.9, 1.0)
if os.environ.get('SKIP_BAKE') != '1':
    for m_ in bpy.data.materials:                             # the 124 m wide view planes would flood the floor with flat light; dim them while baking, restore after
        if m_.name.startswith(('view', 'scr')): m_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.08
    bake_light('floor', int(os.environ.get('BAKE_SIZE', '1024')), sc.cycles.samples, float(os.environ.get('EMIT', '0.5')))
for m_ in bpy.data.materials:
    if m_.name.startswith(('view', 'scr')): m_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.0
for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='SELECT')
out = os.path.join(HERE, '..', '..', 'public', 'models', 'env.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85, export_materials='EXPORT', export_yup=True, export_apply=True)
print('objects', len(bpy.data.objects), os.path.getsize(out) // 1024, 'KB')
