"""The room's lights (from room_shell.blend, Lighting collection) and the four lighting moods.

Blender watts -> lumens at 683 lm/W; only the ratios matter, exposure is fixed in the post-process volume.
Positions are Blender metres (x east, y north, z up); rotations are (roll, pitch, yaw) degrees.
"""

import math

from .material_values import DAY, WARM

LM_PER_W = 683
DOWN = (0, -90, 0)
UP = (0, 90, 0)
RECTS = {  # name: (x, y, z, size_x, size_y, rotation)
    "L_Cove_North": (1.524, 2.378, 2.935, 3.048, 0.03, DOWN),
    "L_Cove_South": (1.524, 0.06, 2.935, 3.048, 0.03, DOWN),
    "L_Cove_West": (0.06, 1.219, 2.935, 0.03, 2.438, DOWN),
    "L_Cove_East": (2.988, 1.219, 2.935, 0.03, 2.438, DOWN),
    "L_Niche_Shower": (2.325, 2.498, 1.34, 1.0, 0.08, DOWN),
    "L_Niche_West": (-0.075, 1.6, 1.39, 0.12, 1.25, DOWN),
    "L_Vanity_Under": (2.56, 1.05, 0.29, 0.06, 0.95, DOWN),
    "L_Daylight_Fill": (1.524, 1.219, 2.795, 2.6, 2.0, DOWN),
    "L_Slat_Wash": (0.05, 1.60, 1.42, 0.03, 1.30, UP),  # grazes up the slats
}
SPOTS = {  # name: (x, y), all at SPOT_HEIGHT, pointing down
    "L_Down_Vanity": (2.70, 1.05),
    "L_Down_Shower": (2.30, 1.95),
    "L_Down_Centre": (1.00, 1.00),
    "L_Down_WC": (0.55, 1.85),
    "L_Down_Door": (1.55, 0.40),
    "L_Down_Warmer": (2.70, 0.32),
}
SPOT_HEIGHT = 2.79

# Round backlit mirror: a ring of 8 small sources just inside its rim, in the 20 mm gap to the wall
# (like the LED strip on a real one), so the halo on the wall is a circle.
MIRROR_RING = 8


def mirror_ring():
    """[(name, (x, y, z))] of the mirror's ring lights, Blender metres."""
    ring = []
    for k in range(MIRROR_RING):
        t = 2 * math.pi * k / MIRROR_RING
        ring.append((f"L_Mirror_Back_{k}", (3.040, 1.05 + 0.36 * math.cos(t), 1.70 + 0.36 * math.sin(t))))
    return ring


# Per state watts (Blender inhabit_variants.py). Fill 200, not Blender's 350: Lumen's bounce is brighter than
# Cycles here.
NICHE = {"L_Niche_Shower": 21.6, "L_Niche_West": 25.2}
EVENING, NIGHT = (1.0, 0.72, 0.48), (1.0, 0.62, 0.38)
STATES = {  # watts per group; downlights on in every mood (client). Daylight kept below white-out on the white marble;
    # Evening/Night bright enough for the dark tiles (emerald, black and gold). The first is the level's default.
    "Warm": dict(color=WARM, cove=80, niche=1.0, under=10, mirror=60, down=22, fill=0, slat=30),
    "Daylight": dict(color=DAY, cove=60, niche=0.6, under=6, mirror=40, down=24, fill=50, slat=20),
    "Evening": dict(color=EVENING, cove=40, niche=1.2, under=14, mirror=45, down=15, fill=0, slat=40),
    "Night": dict(color=NIGHT, cove=20, niche=0.6, under=16, mirror=25, down=8, fill=0, slat=10),
}


def watts(name, s):
    """A light's watts in state s (one of STATES)."""
    if name.startswith("L_Cove"):
        return s["cove"] * (0.8 if name.endswith(("West", "East")) else 1)
    if name in NICHE:
        return NICHE[name] * s["niche"]
    if name == "L_Vanity_Under":
        return s["under"]
    if name == "L_Slat_Wash":
        return s["slat"]
    if name.startswith("L_Mirror_Back"):
        return s["mirror"] / MIRROR_RING
    if name == "L_Daylight_Fill":
        return s["fill"]
    return s["down"]


def led_material(state):
    """The LED strips' material in a state, and the downlights' diffusers' (off when the downlights are)."""
    led = "M_LED_Day" if state == "Daylight" else "M_LED_Warm"
    return led, led if STATES[state]["down"] > 0 else "M_LED_Off"


def srgb(c):  # light colour is an sRGB FColor; Blender gives linear
    def f(v):
        return 1.055 * v ** (1 / 2.4) - 0.055 if v > 0.0031308 else 12.92 * v

    return round(f(c[0]) * 255), round(f(c[1]) * 255), round(f(c[2]) * 255)
