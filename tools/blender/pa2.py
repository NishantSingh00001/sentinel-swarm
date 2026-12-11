# Render mid-clip poses from a GLB: python3 preview_anim.py <glb> <out.png>
import bpy, sys
from mathutils import Vector as V
src, out = sys.argv[-3], sys.argv[-1]; import math as _m; ang=float(sys.argv[-2]); CAMLOC=(4.2*_m.sin(ang),-4.2*_m.cos(ang),1.1)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x = 420; sc.render.resolution_y = 560
w = bpy.data.worlds.new('w'); w.color = (0.45, 0.36, 0.36); sc.world = w
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
acts = {a.name: a for a in bpy.data.actions}; print(list(acts))
shots = []
for name, fracs in [('Walk', (0.0, 0.25, 0.5, 0.75)), ('Run', (0.0, 0.25, 0.5, 0.75))]:
    a = next((acts[k] for k in acts if k.startswith(name)), None)
    if not a: continue
    arm.animation_data_create(); arm.animation_data.action = a
    for tr in arm.animation_data.nla_tracks: tr.mute = True
    f0, f1 = a.frame_range
    for fr in fracs:
        sc.frame_set(int(f0 + (f1 - f0) * fr)); 
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam)
        cam.location = CAMLOC; cam.rotation_euler = (V((0, 0, 0.9)) - V(cam.location)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 70; sc.camera = cam
        p = f'/tmp/an_{name}_{fr}.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); shots.append(p)
from PIL import Image
ims = [Image.open(p) for p in shots]; cols = 4; rows = (len(ims) + 3) // 4
c = Image.new('RGB', (cols * ims[0].width, rows * ims[0].height))
for i, im in enumerate(ims): c.paste(im, ((i % cols) * im.width, (i // cols) * im.height))
c.resize((c.width * 2 // 3, c.height * 2 // 3)).save(out)
