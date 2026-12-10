"""The lights (light_values.py) as rect, point and spot lights, tagged for CommandBusClient; their positions for the
floor-plan code; the lighting schedule for the phone; and the lighting moods."""

import json

import unreal

from .light_values import (
    DOWN,
    LM_PER_W,
    RECTS,
    SPOT_HEIGHT,
    SPOTS,
    STATES,
    led_material,
    lighting_schedule,
    mirror_ring,
    watts,
)
from .settings import LIGHTING_JSON, LIGHTS_JSON
from .units import plan_mm, unreal_cm


def rotator(r):
    roll, pitch, yaw = r
    return unreal.Rotator(roll=roll, pitch=pitch, yaw=yaw)


def ue(x, y, z):
    return unreal.Vector(*unreal_cm(x, y, z))


def spawn_lights(spawn):
    """{name: light actor}, all movable, in lumens."""
    lights = {}
    for name, (x, y, z, sx, sy, rot) in RECTS.items():
        a = spawn(unreal.RectLight, ue(x, y, z), rotator(rot), name)
        lc = a.rect_light_component
        # Down-facing: local Y = world Y, local Z = world X. Mirror light: Y = world Y, Z = up.
        lc.set_editor_property("source_width", sy * 100)
        lc.set_editor_property("source_height", sx * 100)
        lc.set_editor_property("barn_door_angle", 88)
        lights[name] = a
    for name, (x, y, z) in mirror_ring():
        a = spawn(unreal.PointLight, ue(x, y, z), unreal.Rotator(0, 0, 0), name)
        a.point_light_component.set_editor_property("source_radius", 2)
        # hidden behind the mirror; 8 shadowed lights overflow VSM
        a.point_light_component.set_editor_property("cast_shadows", False)
        lights[name] = a
    for name, (x, y) in SPOTS.items():
        a = spawn(unreal.SpotLight, ue(x, y, SPOT_HEIGHT), rotator(DOWN), name)
        lc = a.spot_light_component
        lc.set_editor_property("outer_cone_angle", 35)  # Blender spot size 70 deg, blend 0.6
        lc.set_editor_property("inner_cone_angle", 14)
        lc.set_editor_property("source_radius", 3)
        lights[name] = a
    for a in lights.values():
        lc = a.light_component
        lc.set_mobility(unreal.ComponentMobility.MOVABLE)
        lc.set_editor_property("intensity_units", unreal.LightUnits.LUMENS)
        lc.set_editor_property("attenuation_radius", 800)
    return lights


def tag_lights(lights):
    """Lights go with a room resized from an uploaded floor plan: each is tagged for CommandBusClient, and where each
    one is (plan mm) is written to tablet/assets/lights.json for the floor-plan code (plan.js resize, via the control
    server)."""
    pos = {}
    for name, a in lights.items():
        a.set_editor_property("tags", [unreal.Name(name)])
        p = a.get_actor_location()
        pos[name] = plan_mm(p.x, p.y, p.z)
    with open(LIGHTS_JSON, "w", encoding="utf8", newline="\n") as f:
        json.dump(pos, f, separators=(",", ":"))


def write_lighting_schedule():
    """Each mood's light colour and the lumens and lux of every kind of light (light_values.lighting_schedule) to
    tablet/assets/lighting.json, for the phone's lighting table."""
    with open(LIGHTING_JSON, "w", encoding="utf8", newline="\n") as f:
        json.dump(lighting_schedule(), f, indent=1)


def apply_lighting(state, lights, mi, act):
    """Put the level in one lighting mood: every light's intensity and colour, the LED strips and diffusers."""
    s = STATES[state]
    for name, a in lights.items():
        lc = a.light_component
        lc.set_intensity(watts(name, s) * LM_PER_W)
        lc.set_light_color(unreal.LinearColor(*s["color"], 1))
    led_name, lens_name = led_material(state)
    led, lens = mi[led_name], mi[lens_name]
    for n in act:
        if n.startswith("SM_LED_"):
            act[n].static_mesh_component.set_material(0, led)
        elif n.startswith("SM_Downlight_"):
            act[n].static_mesh_component.set_material(0, lens)
