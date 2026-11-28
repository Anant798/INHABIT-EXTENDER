# Turntables for the phone catalogue's 3D view: every fixture in every finish, seen from 24 angles around it.
# blender -b room/room_shell.blend --python render_turntables.py  ->  frames in a temp folder, then
# tools/make-spins.ps1 joins each set into one strip: ../tablet/assets/spin-<item>-<model>-<finish>.jpg
# Same studio, finishes and framing as render_variants.py (the variant sheet), so the two match.
import bpy, os, math, tempfile
from mathutils import Vector

OUT = os.path.join(tempfile.gettempdir(), "inhabit-spins")
os.makedirs(OUT, exist_ok=True)
STEPS = 24  # one frame every 15 degrees
METAL = {"Black": ((0.018,) * 3, 0.42, 0.6), "Chrome": ((0.92,) * 3, 0.06, 1), "Brass": ((0.80, 0.60, 0.33), 0.32, 1),
         "Bronze": ((0.36, 0.23, 0.14), 0.38, 1)}
CERAMIC = {"White": ((0.92, 0.92, 0.90), 0.15, 0), "Biscuit": ((0.81, 0.72, 0.55), 0.15, 0),
           "Dune": ((0.58, 0.48, 0.33), 0.15, 0), "Black": ((0.02,) * 3, 0.12, 0)}
ITEMS = {"tap": ("ABCD", METAL), "washbasin": ("ABC", CERAMIC), "commode": ("ABC", CERAMIC), "showerhead": ("ABC", METAL)}
ELEVATION = {"showerhead": -0.45}  # look up at shower heads (their spray face), down at the rest

prefs = bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        break
    except TypeError:
        pass

O = bpy.data.objects
main = bpy.context.scene
sc = bpy.data.scenes.new("Spins")
sc.render.engine = "CYCLES"; sc.cycles.device = "GPU"; sc.cycles.samples = 48; sc.cycles.use_denoising = True
sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 320
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = main.view_settings.view_transform
w = bpy.data.worlds.new("SpinWorld"); w.use_nodes = True
N = w.node_tree.nodes; L = w.node_tree.links  # the variant sheet's studio horizon: metals need something to reflect
tc = N.new("ShaderNodeTexCoord"); xyz = N.new("ShaderNodeSeparateXYZ"); ramp = N.new("ShaderNodeValToRGB")
E = ramp.color_ramp.elements
E[0].position = 0.30; E[0].color = (0.75, 0.73, 0.70, 1)
E[1].position = 0.62; E[1].color = (0.95, 0.93, 0.90, 1)
E.new(0.47).color = (0.04, 0.04, 0.045, 1)
mr = N.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1
L.new(tc.outputs["Generated"], xyz.inputs[0]); L.new(xyz.outputs["Z"], mr.inputs["Value"]); L.new(mr.outputs[0], ramp.inputs[0])
L.new(ramp.outputs[0], N["Background"].inputs[0]); N["Background"].inputs[1].default_value = 0.8
sc.world = w
cam = bpy.data.objects.new("SpinCam", bpy.data.cameras.new("SpinCam")); cam.data.lens = 50
key = bpy.data.objects.new("SpinKey", bpy.data.lights.new("SpinKey", "AREA")); key.data.energy = 90; key.data.size = 0.6
for ob in (cam, key):
    sc.collection.objects.link(ob)
sc.camera = cam


def material(name, col, rough, metal):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


done = 0
for item, (models, finishes) in ITEMS.items():
    for v in models:
        o = O[f"SM_{item.capitalize()}_{v}"]
        sc.collection.objects.link(o)
        was = (o.hide_render, o.hide_viewport, o.material_slots[0].material)
        o.hide_render = o.hide_viewport = False
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); m = e.to_mesh()
        ws = [e.matrix_world @ p.co for p in m.vertices]; e.to_mesh_clear()
        mn = Vector([min(p[i] for p in ws) for i in range(3)]); mx = Vector([max(p[i] for p in ws) for i in range(3)])
        c = (mn + mx) / 2; r = (mx - mn).length / 2
        dist, up = r / 0.36 * 1.15, ELEVATION.get(item, 0.4)
        for f, spec in finishes.items():
            o.material_slots[0].material = material(f"Spin_{f}", *spec)  # slot 0, as Unreal swaps it
            for k in range(STEPS):  # the camera and its light go round together: the object seems to turn
                a = -math.pi / 2 + 2 * math.pi * k / STEPS  # frame 0 = from the front (-Y), as the thumbnails
                d = Vector((math.cos(a), math.sin(a), up)).normalized()
                cam.location = c + d * dist
                cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
                kd = Vector((math.cos(a - 0.4), math.sin(a - 0.4), 0.3)).normalized()
                key.location = c + kd * (r * 4 + 0.3)
                key.rotation_euler = (c - key.location).to_track_quat("-Z", "Y").to_euler()
                sc.render.filepath = os.path.join(OUT, f"{item}-{v}-{f}-{k:02d}.png")
                bpy.ops.render.render(write_still=True, scene=sc.name)
                done += 1
        o.material_slots[0].material = was[2]; o.hide_render, o.hide_viewport = was[:2]
        sc.collection.objects.unlink(o)
print(f"SPINS_OK {done} frames in {OUT}")  # the .blend is not saved: nothing here changes the room
