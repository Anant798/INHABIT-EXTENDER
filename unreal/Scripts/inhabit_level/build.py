"""The build, step by step: clear the old map, materials, meshes, water, level, lights, camera, Variant Sets, save,
quit."""

import unreal

from . import lights as light_actors
from .materials import EAL, import_textures, material_instances
from .meshes import import_meshes, place_meshes, spawner
from .scene import command_bus, mirror_reflection, post_process, tv_camera
from .settings import MAP, G
from .variants import build_variant_sets
from .water import import_water, place_water
from .water_values import WATER_DIR


def clear():
    """The old map and everything the last build made, but not the baked water frames: those come from Blender
    (blender/bake_water.py), not from this build, and are kept in the project (water.py gives them new materials)."""
    unreal.EditorLoadingAndSavingUtils.new_blank_map(False)  # the old map may be open; unload it before deleting
    if EAL.does_asset_exist(MAP):
        EAL.delete_asset(MAP)
    if EAL.does_directory_exist(G):
        for path in EAL.list_assets(G, recursive=True, include_folder=False):
            if not path.startswith(WATER_DIR + "/"):
                EAL.delete_asset(path)


def run():
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    clear()
    tex = import_textures(tools)
    mi = material_instances(tools, tex)
    mesh = import_meshes(tools, mi)
    water = import_water(tools, mi)

    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    les.new_level(MAP)
    spawn = spawner(eas)
    act = place_meshes(spawn, mesh)
    place_water(spawn, water)
    lights = light_actors.spawn_lights(spawn)
    light_actors.tag_lights(lights)
    light_actors.write_lighting_schedule()

    tv_camera(spawn)
    post_process(spawn)
    mirror_reflection(spawn)
    command_bus(spawn)

    lvs = build_variant_sets(act, lights, mi, lambda state: light_actors.apply_lighting(state, lights, mi, act))

    les.save_current_level()
    EAL.save_loaded_asset(lvs)
    unreal.log(f"INHABIT_BUILD_OK meshes={len(mesh)} water={len(water)} lights={len(lights)}")
    unreal.SystemLibrary.quit_editor()
