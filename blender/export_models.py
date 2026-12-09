# Every fitting as a real 3D model for the phone catalogue's 3D view (tablet/assets/model3d.js, three.js):
#   blender -b room/room_shell.blend --python export_models.py  ->  ../tablet/assets/model-<item>-<model>.glb
# The finish surface (material slot 0, the one Unreal swaps) is exported as a material named "Finish": the
# viewer gives it the chosen finish. Modifiers applied, smooth normals kept. The .blend is not saved.
import os

import bpy

OUT = os.path.abspath(os.path.join(os.path.dirname(bpy.data.filepath), "..", "..", "tablet", "assets"))
ITEMS = {"tap": "ABCD", "washbasin": "ABC", "commode": "ABC", "showerhead": "ABC"}
O = bpy.data.objects
finish = bpy.data.materials.new("Finish")
finish.use_nodes = True

done = 0
for item, models in ITEMS.items():
    for v in models:
        names = [f"SM_{item.capitalize()}_{v}"] + ([f"SM_ShowerArm_{v}"] if item == "showerhead" else [])
        objs = [O[n] for n in names]
        keep = [(o, o.hide_viewport, o.hide_render, o.hide_get(), o.material_slots[0].material) for o in objs]
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.hide_viewport = o.hide_render = False
            o.hide_set(False)
            o.material_slots[0].material = finish
            o.select_set(True)
        path = os.path.join(OUT, f"model-{item}-{v}.glb")
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_yup=True,
            export_texcoords=False,
            export_materials="EXPORT",
            export_cameras=False,
            export_lights=False,
            export_animations=False,
        )
        for o, hv, hr, hs, m in keep:
            o.material_slots[0].material = m
            o.hide_viewport, o.hide_render = hv, hr
            o.hide_set(hs)
        done += 1
print(f"MODELS_OK {done} models in {OUT}")
