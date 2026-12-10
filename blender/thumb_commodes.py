# Catalogue pictures of the commodes that have none yet (transparent 480 x 480, like the others):
#   blender -b room/room_shell.blend --python thumb_commodes.py [-- D E]   ->  ../tablet/assets/thumb-commode-<X>.png
# The .blend is not saved. Cycles, a white glaze, side-front view with the front to the right.
import math
import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.abspath(os.path.join(os.path.dirname(bpy.data.filepath), "..", "..", "tablet", "assets"))
which = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else ["D", "E"]
O = bpy.data.objects
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 96
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 480
sc.view_settings.view_transform = "Standard"

glaze = bpy.data.materials.new("ThumbGlaze")
glaze.use_nodes = True
b = glaze.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.80, 0.82, 0.84, 1)
b.inputs["Roughness"].default_value = 0.18
for k in ("Coat Weight", "Clearcoat"):  # the coat input's name in Blender 4+ and before
    if k in b.inputs:
        b.inputs[k].default_value = 1.0

w = bpy.data.worlds.new("ThumbWorld")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.82, 0.82, 0.84, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
sc.world = w

cam = bpy.data.objects.new("ThumbCam", bpy.data.cameras.new("ThumbCam"))
sc.collection.objects.link(cam)
cam.data.type = "ORTHO"
sc.camera = cam
sun = bpy.data.objects.new("ThumbSun", bpy.data.lights.new("ThumbSun", "SUN"))
sc.collection.objects.link(sun)
sun.data.energy = 2.0
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))

for ob in O:
    if ob.type == "MESH":
        ob.hide_render = True
for v in which:
    objs = [O[n] for n in (f"SM_Commode_{v}", f"SM_Commode_{v}_Lid")]
    for ob in objs:
        ob.hide_render = False
        ob.hide_viewport = False
        ob.material_slots[0].material = glaze
    pts = [ob.matrix_world @ Vector(c) for ob in objs for c in ob.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    mid = (lo + hi) / 2
    # From the front-right, a little above.
    d = Vector((math.sin(math.radians(28)), -math.cos(math.radians(28)), 0.42)).normalized()
    cam.location = mid + d * 4
    cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = max((hi - lo).x, (hi - lo).y, (hi - lo).z) * 1.5
    sc.render.filepath = os.path.join(OUT, f"thumb-commode-{v}.png")
    bpy.ops.render.render(write_still=True)
    for ob in objs:
        ob.hide_render = True
print("THUMBS_OK", which)
