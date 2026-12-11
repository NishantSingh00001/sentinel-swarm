# Workbench turnaround render: python3 preview.py <file.blend|file.glb> <out.png>
import bpy, sys, math
from mathutils import Vector as V
src, out = sys.argv[-2], sys.argv[-1]
if src.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_object_outline = False
sc.render.resolution_x = 500; sc.render.resolution_y = 800; sc.render.film_transparent = False
w = bpy.data.worlds.new('w'); w.color = (0.45, 0.36, 0.36); sc.world = w
views = [('f', (0, -4.6, 0.95), 0.95), ('q', (3.3, -3.3, 1.0), 0.95), ('s', (4.6, 0, 0.95), 0.95), ('b', (0, 4.6, 0.95), 0.95), ('h', (0.9, -1.1, 1.72), 1.72)]
import os; tmp = []
for n, loc, tz in views:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.location = loc
    cam.rotation_euler = (V((0, 0, tz)) - V(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam; cam.data.lens = 85 if n != 'h' else 120
    p = f'/tmp/pv_{n}.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); tmp.append(p)
from PIL import Image
ims = [Image.open(p) for p in tmp]; W = sum(i.width for i in ims); c = Image.new('RGB', (W, ims[0].height))
x = 0
for i in ims: c.paste(i, (x, 0)); x += i.width
c.resize((W * 2 // 3, ims[0].height * 2 // 3)).save(out)
