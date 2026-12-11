# Upscale backdrop art 2x in Blender (bpy image scale, bilinear). It adds pixels, not detail.
import bpy, glob, os
src = os.path.join(os.path.dirname(__file__), '..', 'bg_src'); out = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'bg')
bpy.context.scene.render.image_settings.file_format = 'JPEG'; bpy.context.scene.render.image_settings.quality = 88
for f in sorted(glob.glob(src + '/*.png')):
    im = bpy.data.images.load(f); w, h = im.size; im.scale(w * 2, h * 2)
    im.file_format = 'JPEG'; p = os.path.join(out, os.path.basename(f)[:-4] + '.jpg'); im.save_render(p, scene=bpy.context.scene); print(p, im.size[:])
