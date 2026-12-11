import bpy, sys, math
from mathutils import Vector as V
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[-2])
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'FLAT'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x = 960; sc.render.resolution_y = 540; sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); w.color = (0.02, 0.025, 0.04); sc.world = w
shots = []
for n, loc, tgt in (('a', (0, 11, 1.7), (0, -20, 5)), ('b', (-6, -2, 1.7), (20, 14, 4)), ('c', (10, -5, 1.7), (-14, 16, 3))):
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.data.lens = 20; cam.location = loc
    cam.rotation_euler = (V(tgt) - V(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam
    p = f'/tmp/env_{n}.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); shots.append(p)
from PIL import Image
ims = [Image.open(p) for p in shots]; c = Image.new('RGB', (960, 540 * 3))
for i, im in enumerate(ims): c.paste(im, (0, 540 * i))
c.resize((720, 1215)).save(sys.argv[-1])
