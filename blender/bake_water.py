# Running water, baked here and played back by the 3D room (nothing is simulated live, so it costs the GPU next to
# nothing: one small hidden mesh is shown at a time).
#   blender -b room/room_shell.blend --python bake_water.py  ->  export/water.fbx  (then unreal/Scripts/build_level.py)
# Shower, per head (A, B, C): SM_Water_<head>_S00..S23 (the water starting) and _L00..L59 (a 2 s loop).
#   Drops leave the head's spray face (measured from the model) inside a small cone, fall under gravity, and break into
#   a few splash droplets where they meet the tray or the glass. Each is drawn as a thin streak, the length it travels
#   in 1/45 s (the eye's motion blur). The water collects on the tray as a thin film that spreads out from where the
#   spray lands and ripples under it (its own material, M_WaterFilm).
# Tap, per tap and basin it can stand over: SM_TapWater_<tap>_<basin>_S00..S05, _L00..L14 (a 0.5 s loop). A smooth
#   stream from the spout's outlet, narrowing as it speeds up, wobbling a little, splashing where it meets the basin.
# Everything repeats exactly once a loop, so the loops have no seam; 30 frames a second. Vertices are in world space,
# like every other mesh of the room. Outlets, landing points and the tray are measured from room_shell.blend here.
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(bpy.data.filepath)
OUT = os.path.abspath(os.path.join(HERE, "..", "export", "water.fbx"))
FPS = 30
G = np.array([0.0, 0.0, -9.81])
STREAK = 1 / 45  # seconds of travel drawn as one streak
TRAY_Z, TRAY = 0.04, (1.6, 3.048, 1.6, 2.438)  # tray top (m) and its x/y extent
GLASS_Y, GLASS_X = 1.61, 1.61  # inside faces of the front and side glass
rng = np.random.default_rng(7)

# Unhide everything: Blender doesn't move a hidden object to its place (see export_room.py).
for o in bpy.data.objects:
    o.hide_viewport = False
    o.hide_render = False
    o.hide_set(False)
bpy.context.view_layer.update()
DG = bpy.context.evaluated_depsgraph_get()


# ---------------------------------------------------------------- shapes
def basis(d):
    d = np.array(d, float) / np.linalg.norm(d)
    a = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 1.0, 0])
    u = np.cross(d, a)
    u /= np.linalg.norm(u)
    return d, u, np.cross(d, u)


def tube(bm, pts, radii, sides, mat=0):
    """A smooth tube through pts (open ends): a streak (2 points, 3 sides) or a stream (many points)."""
    rings = []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        if np.linalg.norm(d) < 1e-6:
            d = np.array([0, 0, -1.0])
        _, u, w = basis(d)
        rings.append(
            [
                bm.verts.new(
                    p + (u * math.cos(2 * math.pi * k / sides) + w * math.sin(2 * math.pi * k / sides)) * radii[i]
                )
                for k in range(sides)
            ]
        )
    for a, b in zip(rings, rings[1:], strict=False):  # each ring with the next
        for k in range(sides):
            f = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            f.smooth = True
            f.material_index = mat


def pos(p0, v0, t):
    return p0 + v0 * t + 0.5 * G * t * t


def streak(bm, p0, v0, age, r):
    a, b = pos(p0, v0, max(0.0, age - STREAK)), pos(p0, v0, age)
    if np.linalg.norm(b - a) < 1e-5:
        b = a + np.array([0, 0, -1e-3])
    tube(bm, [a, b], [r, r], 3)


def finish(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    return ob


def mat(name):  # build_level.py makes the real ones; only the slot names travel in the FBX
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


WATER, FILM = mat("M_Water"), mat("M_WaterFilm")
COLL = bpy.data.collections.new("Water")
bpy.context.scene.collection.children.link(COLL)
made = []

# ---------------------------------------------------------------- shower
LOOP, START = 2.0, 0.8  # seconds in the loop; seconds of start-up
# Spray faces measured from the models (centre, outward direction, disc radius), flow (drops a second), speed (m/s),
# cone half-angle (degrees), streak radius (m: ~2 px on the TV at 2.5 m; thinner, the anti-aliasing (TSR) averages the
# streaks away). B, the combo, sprays from both heads.
HEADS = {
    "A": [dict(c=(2.300, 2.160, 1.927), d=(0, -0.5, -0.87), r=0.05, rate=900, v=2.4, cone=9, size=0.0032)],
    "B": [
        dict(c=(2.194, 2.040, 1.823), d=(0, -0.35, -0.94), r=0.045, rate=600, v=2.0, cone=11, size=0.0032),
        dict(c=(2.411, 2.040, 1.825), d=(0, -0.35, -0.94), r=0.045, rate=600, v=2.0, cone=11, size=0.0032),
    ],
    "C": [dict(c=(2.300, 2.085, 1.930), d=(0, 0, -1), r=0.12, rate=1700, v=1.1, cone=3, size=0.003)],
}


def hit_time(p0, v0):
    """First time the drop meets the tray/floor top, the front glass or the side glass (and which)."""
    a, b, c = 0.5 * G[2], v0[2], p0[2] - TRAY_Z
    best, what = (-b - math.sqrt(b * b - 4 * a * c)) / (2 * a), "floor"
    if v0[1] < 0:
        t = (GLASS_Y - p0[1]) / v0[1]
        if 0 < t < best and p0[0] + v0[0] * t > GLASS_X:
            best, what = t, "glass_y"
    if v0[0] < 0:
        t = (GLASS_X - p0[0]) / v0[0]
        if 0 < t < best and p0[1] + v0[1] * t > GLASS_Y:
            best, what = t, "glass_x"
    return best, what


def shower_drops(model):
    """Every drop: spawn time in [0, LOOP), start, velocity, landing time, splash droplets, radius."""
    drops = []
    for h in HEADS[model]:
        d, u, w = basis(h["d"])
        for _ in range(int(h["rate"] * LOOP)):
            ang, rad = rng.uniform(0, 2 * math.pi), h["r"] * math.sqrt(rng.uniform())
            p0 = np.array(h["c"]) + u * rad * math.cos(ang) + w * rad * math.sin(ang)
            ca, cb = rng.uniform(0, 2 * math.pi), math.radians(h["cone"]) * math.sqrt(rng.uniform())
            v0 = (
                (d * math.cos(cb) + (u * math.cos(ca) + w * math.sin(ca)) * math.sin(cb))
                * h["v"]
                * rng.uniform(0.9, 1.1)
            )
            th, what = hit_time(p0, v0)
            hp, vin = pos(p0, v0, th), v0 + G * th
            sp = []
            for _ in range(rng.integers(1, 4)):  # splash: a few small droplets thrown off the surface
                if what == "floor":
                    sv = np.array(
                        [rng.normal(0, 0.45), rng.normal(0, 0.45), rng.uniform(0.3, 0.9) * min(1.0, abs(vin[2]) / 4)]
                    )
                    life = 2 * sv[2] / 9.81
                else:  # off the glass: back into the shower and down
                    sv = np.array([rng.normal(0, 0.25), rng.uniform(0.1, 0.4), rng.uniform(-0.3, 0.2)])
                    if what == "glass_x":
                        sv[[0, 1]] = sv[[1, 0]]
                    life = rng.uniform(0.08, 0.15)
                sp.append((hp.copy(), sv, max(life, 0.05)))
            drops.append((rng.uniform(0, LOOP), p0, v0, th, sp, h["size"], what == "floor", hp))
    return drops


def film(bm, t, loop, sources, centre):
    """The water collected on the tray: a 4 cm grid just above it, rippling from where the spray lands. Starting, it
    spreads out from the middle of the landing area and covers the tray by the end of the start."""
    x0, x1, y0, y1 = TRAY[0] + 0.015, TRAY[1] - 0.015, TRAY[2] + 0.015, TRAY[3] - 0.015
    nx, ny = int((x1 - x0) / 0.04), int((y1 - y0) / 0.04)
    reach = 9.0 if loop else 0.15 + 1.5 * t / START

    def h(x, y):
        z = TRAY_Z + 0.0009
        for sx, sy, f, ph in sources:  # rings spreading at 0.35 m/s; frequencies a multiple of 1/LOOP, so they loop
            dd = math.hypot(x - sx, y - sy)
            z += 0.0005 * math.sin(2 * math.pi * f * (dd / 0.35 - t) + ph) * math.exp(-dd / 0.45)
        return z

    vs = {}

    def v(i, j):
        if (i, j) not in vs:
            x, y = x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny
            vs[i, j] = bm.verts.new((x, y, h(x, y)))
        return vs[i, j]

    for i in range(nx):
        for j in range(ny):
            cx, cy = x0 + (x1 - x0) * (i + 0.5) / nx, y0 + (y1 - y0) * (j + 0.5) / ny
            if math.hypot(cx - centre[0], cy - centre[1]) > reach:
                continue
            f = bm.faces.new((v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)))
            f.smooth = True
            f.material_index = 1


def shower_frame(name, drops, sources, centre, t, loop):
    bm = bmesh.new()
    for ts, p0, v0, th, sp, size, _, _ in drops:
        for age in [(t - ts) % LOOP] if loop else ([t - ts] if t >= ts else []):
            if age <= th:
                streak(bm, p0, v0, age, size)
            else:
                for hp, sv, life in sp:
                    if age - th <= life:
                        streak(bm, hp, sv, age - th, size * 0.6)
    film(bm, t, loop, sources, centre)
    return finish(name, bm, [WATER, FILM])


for model in HEADS:
    drops = shower_drops(model)
    lands = np.array([d[7][:2] for d in drops if d[6]])
    centre = lands.mean(axis=0)
    sources = [
        (*lands[i], rng.choice([1.5, 2.0, 2.5]), rng.uniform(0, 2 * math.pi))
        for i in rng.choice(len(lands), 7, replace=False)
    ]
    for k in range(int(START * FPS)):  # from 1/30 s: at 0 there is no water yet (and Unreal rejects an empty mesh)
        made.append(shower_frame(f"SM_Water_{model}_S{k:02d}", drops, sources, centre, (k + 1) / FPS, False))
    for k in range(int(LOOP * FPS)):
        made.append(shower_frame(f"SM_Water_{model}_L{k:02d}", drops, sources, centre, k / FPS, True))

# ---------------------------------------------------------------- tap
TAP_LOOP, TAP_START = 0.5, 0.2
TAP_BASINS = {"A": "AB", "C": "AB", "B": "ABC", "D": "ABC"}  # deck taps don't stand over the Vox basin (C)


def tree(name):
    ob = bpy.data.objects[name].evaluated_get(DG)
    me = ob.to_mesh()
    mw = ob.matrix_world
    t = BVHTree.FromPolygons([mw @ x.co for x in me.vertices], [p.vertices[:] for p in me.polygons])
    faces = [((mw.to_3x3() @ p.normal).normalized(), mw @ p.center, p.area) for p in me.polygons]
    ob.to_mesh_clear()
    return t, faces


def outlet(tap):
    """The spout's opening: the downward faces at the spout's far end from the wall (the wall is east, high x)."""
    _, faces = tree(f"SM_Tap_{tap}")
    down = [(c, a) for n, c, a in faces if n.z < -0.8]
    xmin = min(c.x for c, a in down)
    tip = [(c, a) for c, a in down if c.x < xmin + 0.02]
    ctr = sum((c * a for c, a in tip), Vector()) / sum(a for c, a in tip)
    return np.array(ctr), max((c - ctr).xy.length for c, a in tip)


def tap_frame(name, t, loop, stream):
    """One frame of a tap's stream: (outlet, its radius, its speed, the fall to the basin, the wobble's phase, the
    splash droplets), as measured and drawn for that tap and basin."""
    o, r0, v0, fall, wob, splash = stream
    bm = bmesh.new()
    front = fall if loop else min(fall, v0 * t + 4.905 * t * t)
    n = 18
    pts, radii = [], []
    for i in range(n + 1):
        s = front * i / n  # how far below the outlet
        v = math.sqrt(v0 * v0 + 2 * 9.81 * s)
        wx = 0.0012 * (s / max(fall, 0.01)) * math.sin(2 * math.pi * (4 * t - 6 * s) + wob)  # 4 Hz: 2 a loop
        pts.append(o + np.array([wx, 0.6 * wx, -s]))
        radii.append(r0 * math.sqrt(v0 / v))
    tube(bm, pts, radii, 8)
    if loop or front >= fall:
        hit = o + np.array([0, 0, -fall])
        for ts, ang, sp, up in splash:  # droplets thrown up and out of the stream's landing
            age = (t - ts) % TAP_LOOP
            sv = np.array([sp * math.cos(ang), sp * math.sin(ang), up])
            if age < 2 * up / 9.81:
                streak(bm, hit + np.array([0, 0, 0.002]), sv, age, 0.0011)
    return finish(name, bm, [WATER])


for tap, basins in TAP_BASINS.items():
    o, r_out = outlet(tap)
    r0, v0 = min(r_out * 0.6, 0.007), 0.7  # the aerator's stream, and its speed leaving it (m/s)
    for basin in basins:
        bt, _ = tree(f"SM_Washbasin_{basin}")
        hz = bt.ray_cast(Vector(o) + Vector((0, 0, -0.002)), Vector((0, 0, -1)))[0].z
        fall = o[2] - hz
        wob = rng.uniform(0, 2 * math.pi)
        splash = [
            (rng.uniform(0, TAP_LOOP), rng.uniform(0, 2 * math.pi), rng.uniform(0.25, 0.6), rng.uniform(0.3, 0.8))
            for _ in range(36)
        ]

        stream = (o, r0, v0, fall, wob, splash)
        for k in range(int(TAP_START * FPS)):
            made.append(tap_frame(f"SM_TapWater_{tap}_{basin}_S{k:02d}", (k + 1) / FPS, False, stream))
        for k in range(int(TAP_LOOP * FPS)):
            made.append(tap_frame(f"SM_TapWater_{tap}_{basin}_L{k:02d}", k / FPS, True, stream))

bpy.ops.object.select_all(action="DESELECT")
for ob in made:
    ob.select_set(True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.fbx(
    filepath=OUT,
    use_selection=True,
    object_types={"MESH"},
    apply_scale_options="FBX_SCALE_UNITS",
    mesh_smooth_type="FACE",
)
tris = [sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in made]
assert all(len(ob.data.polygons) for ob in made), "an empty frame (Unreal rejects it)"
print(f"WATER_OK {len(made)} frames, {min(tris)}-{max(tris)} triangles a frame, {OUT}")  # the .blend is not saved
