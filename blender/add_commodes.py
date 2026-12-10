# Adds commode options D and E to room_shell.blend, each as two objects so the lid and the base can be coloured apart:
#   SM_Commode_D (base + tank)  SM_Commode_D_Lid (seat and lid)   floor-standing, two-piece, square-shouldered
#   SM_Commode_E (bowl)         SM_Commode_E_Lid (seat and lid)   wall-hung, compact, round-front
# They stand where the other commodes do: back to the ledge face (x 0.20 m), centred on y 1.55 m, facing +x.
# Concept shapes (no Kohler model number): both are lofted from rounded cross-sections, vertices in world space,
# object transform left at identity (like SM_Commode_C), material slot 0 = M_Ceramic_White (Unreal swaps it).
#   blender -b room/room_shell.blend --python add_commodes.py     (saves the .blend; run it once)
# Running it again replaces the four objects with the same shapes.
import math

import bmesh
import bpy

O = bpy.data.objects
YC = 1.55  # centre line of the commodes (y, m)
RING = 72  # points around each cross-section


def ring(z, cx, a, b, n):
    """One closed outline: a superellipse (n = 2 an ellipse, bigger = squarer), half width a (y), half depth b (x)."""
    pts = []
    for i in range(RING):
        t = 2 * math.pi * i / RING
        c, s = math.cos(t), math.sin(t)
        pts.append((cx + b * math.copysign(abs(c) ** (2 / n), c), YC + a * math.copysign(abs(s) ** (2 / n), s), z))
    return pts


def rounded(sections, r_bottom, r_top, steps=6):
    """Sections [(z, cx, a, b, n)] lowest first, plus a quarter-round edge at the bottom and the top."""
    z0, cx0, a0, b0, n0 = sections[0]
    z1, cx1, a1, b1, n1 = sections[-1]
    out = []
    for k in range(steps):  # bottom edge: from inset r_bottom at z0 up to the wall at z0 + r_bottom
        t = math.pi / 2 * k / steps
        inset = r_bottom * (1 - math.sin(t))
        out.append((z0 + r_bottom * (1 - math.cos(t)), cx0, a0 - inset, b0 - inset, n0))
    out += [s for s in sections if z0 + r_bottom < s[0] < z1 - r_top]
    for k in range(steps + 1):  # top edge: wall at z1 - r_top in to inset r_top at z1
        t = math.pi / 2 * k / steps
        inset = r_top * (1 - math.cos(t))
        out.append((z1 - r_top + r_top * math.sin(t), cx1, a1 - inset, b1 - inset, n1))
    return out


def loft(bm, sections):
    rings = [[bm.verts.new(p) for p in ring(*s)] for s in sections]
    for lo, hi in zip(rings, rings[1:], strict=False):
        for i in range(RING):
            bm.faces.new((lo[i], lo[(i + 1) % RING], hi[(i + 1) % RING], hi[i]))
    bm.faces.new(rings[0][::-1])  # bottom
    bm.faces.new(rings[-1])  # top


def make(name, build, hidden=True):
    if name in O:
        bpy.data.objects.remove(O[name], do_unlink=True)
    bm = bmesh.new()
    build(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(bpy.data.materials["M_Ceramic_White"])
    ob = bpy.data.objects.new(name, me)
    bpy.data.collections["Fixtures"].objects.link(ob)
    ob.hide_viewport = ob.hide_render = hidden
    return ob


# ------------------------------------------------------------------ D: two-piece, floor-standing
def d_base(bm):
    bowl = [(0.0, 0.56, 0.125, 0.20, 2.8), (0.10, 0.55, 0.15, 0.26, 2.6), (0.25, 0.545, 0.18, 0.31, 2.4)]
    loft(bm, rounded([*bowl, (0.40, 0.54, 0.195, 0.325, 2.3)], 0.02, 0.012))
    tank = [(0.37, 0.325, 0.19, 0.11, 5.0), (0.60, 0.325, 0.188, 0.108, 5.0), (0.80, 0.325, 0.182, 0.104, 5.0)]
    loft(bm, rounded(tank, 0.01, 0.025))
    button = [(0.80, 0.325, 0.022, 0.022, 2.0), (0.812, 0.325, 0.022, 0.022, 2.0)]
    loft(bm, rounded(button, 0.001, 0.004, 3))  # flush button


def d_lid(bm):
    loft(bm, rounded([(0.400, 0.555, 0.190, 0.312, 2.2), (0.445, 0.555, 0.190, 0.312, 2.2)], 0.004, 0.013))
    hinge = [(0.400, 0.265, 0.115, 0.03, 4.0), (0.435, 0.265, 0.115, 0.03, 4.0)]
    loft(bm, rounded(hinge, 0.002, 0.006, 3))  # hinge block


# ------------------------------------------------------------------ E: wall-hung, round-front
def e_base(bm):
    bowl = [
        (0.12, 0.42, 0.12, 0.20, 2.4),
        (0.22, 0.44, 0.155, 0.235, 2.5),
        (0.32, 0.455, 0.175, 0.255, 2.5),
        (0.42, 0.46, 0.18, 0.26, 2.5),
        (0.44, 0.46, 0.18, 0.26, 2.5),
    ]
    loft(bm, rounded(bowl, 0.03, 0.010))


def e_lid(bm):
    loft(bm, rounded([(0.440, 0.463, 0.178, 0.255, 2.1), (0.474, 0.463, 0.178, 0.255, 2.1)], 0.003, 0.012))
    hinge = [(0.440, 0.245, 0.10, 0.03, 3.0), (0.470, 0.245, 0.10, 0.03, 3.0)]
    loft(bm, rounded(hinge, 0.002, 0.006, 3))  # hinge cover


make("SM_Commode_D", d_base)
make("SM_Commode_D_Lid", d_lid)
make("SM_Commode_E", e_base)
make("SM_Commode_E_Lid", e_lid)
bpy.ops.wm.save_mainfile()
NAMES = ("SM_Commode_D", "SM_Commode_D_Lid", "SM_Commode_E", "SM_Commode_E_Lid")
print("COMMODES_OK", [(n, len(O[n].data.vertices)) for n in NAMES])
