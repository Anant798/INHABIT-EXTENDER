"""The build, step by step: clear the old map, materials, meshes, level, lights, camera, Variant Sets, save, quit."""

import unreal

from . import lights as light_actors
from .materials import EAL, import_textures, material_instances
from .meshes import import_meshes, place_meshes, spawner
from .scene import command_bus, mirror_reflection, post_process, tv_camera
from .settings import MAP, G
from .variants import build_variant_sets


def clear():
    unreal.EditorLoadingAndSavingUtils.new_blank_map(False)  # the old map may be open; unload it before deleting
    for p in (G, MAP):
        if EAL.does_directory_exist(p) or EAL.does_asset_exist(p):
            EAL.delete_directory(p) if EAL.does_directory_exist(p) else EAL.delete_asset(p)


def run():
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    clear()
    tex = import_textures(tools)
    mi = material_instances(tools, tex)
    mesh = import_meshes(tools, mi)

    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    les.new_level(MAP)
    spawn = spawner(eas)
    act = place_meshes(spawn, mesh)
    lights = light_actors.spawn_lights(spawn)
    light_actors.tag_lights(lights)

    tv_camera(spawn)
    post_process(spawn)
    mirror_reflection(spawn)
    command_bus(spawn)

    lvs = build_variant_sets(act, lights, mi, lambda state: light_actors.apply_lighting(state, lights, mi, act))

    les.save_current_level()
    EAL.save_loaded_asset(lvs)
    unreal.log(f"INHABIT_BUILD_OK meshes={len(mesh)} lights={len(lights)}")
    unreal.SystemLibrary.quit_editor()
