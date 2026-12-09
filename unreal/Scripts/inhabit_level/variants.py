"""LVS_Bathroom: one Variant Set per catalogue item (variant_values.py), each variant captured from the level put in
that state."""

import unreal

from .light_values import STATES
from .material_values import FINISH_VALUES, FINISHES, TILE_COLOURS
from .settings import G
from .variant_values import FINISH_MESHES, MODELS, lit_meshes, tiled_walls

VML = unreal.VariantManagerLibrary


def prop(actor, suffix):
    hits = [p for p in VML.get_capturable_properties(actor) if p.endswith(suffix)]
    assert hits, (actor.get_actor_label(), suffix)
    return hits[0]


def material_prop(actor):
    props = VML.get_capturable_properties(actor)
    hits = [p for p in props if "Material" in p and "Overlay" not in p and "Cache" not in p]
    assert hits, props
    return hits[0]


def build_variant_sets(act, lights, mi, apply_lighting):
    """Every Variant Set, leaving the level in each set's first state. Returns the Level Variant Sets asset."""
    lvs = VML.create_level_variant_sets_asset("LVS_Bathroom", G)
    VML.create_level_variant_sets_actor(lvs)

    def variant_set(name, values, setup, actors):
        """setup(value) puts the level in that state; then every actor's props are captured into it."""
        vs = unreal.VariantSet()
        vs.set_display_text(name)
        VML.add_variant_set(lvs, vs)
        for value in values:
            var = unreal.Variant()
            var.set_display_text(value)
            VML.add_variant(vs, var)
            setup(value)
            for actor, paths in actors:
                VML.add_actor_binding(var, actor)
                for p in paths:
                    VML.capture_property(var, actor, p)
        setup(values[0])  # leave the level in the default state

    for cat, options in MODELS.items():
        acts = [(act[n], opt) for opt, names in options.items() for n in names]

        def show(v, acts=acts):
            for actor, opt in acts:
                actor.static_mesh_component.set_visibility(v == opt)

        variant_set(cat, list(options), show, [(actor, [prop(actor, "/ Visible")]) for actor, _ in acts])

    for cat, names in FINISH_MESHES.items():
        kind = FINISHES[cat]
        acts = [act[n] for n in names]

        def finish(v, acts=acts, kind=kind):
            for actor in acts:
                actor.static_mesh_component.set_material(0, mi[f"M_{kind}_{v}"])

        variant_set(cat, FINISH_VALUES[kind], finish, [(actor, [material_prop(actor)]) for actor in acts])

    walls = tiled_walls()

    def tile(v):
        for n, m in walls.items():
            act[n].static_mesh_component.set_material(0, mi[m + v])

    tile(TILE_COLOURS[0])
    variant_set("walltile", list(TILE_COLOURS), tile, [(act[n], [material_prop(act[n])]) for n in walls])

    first = next(iter(STATES))
    apply_lighting(first)
    leds = [act[n] for n in lit_meshes(act)]
    variant_set(
        "lighting",
        list(STATES),
        apply_lighting,
        [(a, [prop(a, "/ Intensity"), prop(a, "/ Light Color")]) for a in lights.values()]
        + [(a, [material_prop(a)]) for a in leds],
    )
    return lvs
