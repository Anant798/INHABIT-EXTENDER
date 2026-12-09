"""Blender, Unreal and floor-plan units. Blender: metres, Z up, right-handed. Unreal: cm, Y flipped. Plan: mm, x east,
y north, z up."""


def unreal_cm(x, y, z):
    """Blender metres -> Unreal cm (Y flipped)."""
    return x * 100, -y * 100, z * 100


def plan_mm(x, y, z):
    """Unreal cm -> whole plan mm (y north again)."""
    return [round(x * 10), round(-y * 10), round(z * 10)]
