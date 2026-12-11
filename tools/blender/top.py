import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[-2])
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.render.resolution_x = sc.render.resolution_y = 900
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 62; cam.location = (0, 0, 80); sc.camera = cam
for o in bpy.data.objects:
    if o.name.startswith(('ceiling', 'view', 'beam', 'ring')): o.hide_render = True
sc.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
