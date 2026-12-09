"""The running water: the baked frames (water_values.py), each with the level's water materials, placed hidden in the
level. CommandBusWater (C++) shows one frame at a time while the shower or tap runs, and placing them here is also what
cooks them into the packaged game."""

import os

import unreal

from .materials import EAL, import_file
from .meshes import fbx_options, mesh_actor
from .water_values import WATER_DIR, WATER_FBX, frame_names


def import_water(tools, mi):
    """{name: static mesh}: from blender/export/water.fbx when there is a new bake, else the frames already in the
    project (unreal/Content/Inhabit/Meshes/Water, kept by build.clear). Either way each slot (M_Water, M_WaterFilm) is
    given this build's material instance of that name, as the room's meshes are."""
    if os.path.exists(WATER_FBX):
        import_file(tools, WATER_FBX, WATER_DIR, fbx_options())
    mesh = {}
    for name in frame_names():
        sm = unreal.load_asset(f"{WATER_DIR}/{name}")
        assert isinstance(sm, unreal.StaticMesh), f"missing water frame {name}: bake it (blender/bake_water.py)"
        for i, slot in enumerate(sm.static_materials):
            sm.set_material(i, mi[str(slot.material_slot_name)])
        EAL.save_loaded_asset(sm)
        mesh[name] = sm
    return mesh


def place_water(spawn, mesh):
    """{name: actor}: every frame at the origin (its shape is baked in place), hidden in game, casting no shadow."""
    act = {}
    for name, sm in mesh.items():
        a = mesh_actor(spawn, name, sm)
        a.set_actor_hidden_in_game(True)
        a.static_mesh_component.set_editor_property("cast_shadow", False)
        act[name] = a
    return act
