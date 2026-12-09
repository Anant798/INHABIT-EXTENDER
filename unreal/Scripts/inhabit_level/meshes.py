"""The Blender meshes: imported from the FBX, one movable actor each at the origin, plus the hidden pieces a
floor-plan move can bring in (wall blocks around a moved door, a second front glass panel for the shower)."""

import unreal

from .materials import EAL, import_file
from .settings import FBX, G
from .variant_values import WALL_PIECES


def fbx_options():
    """Static meshes, one per Blender object, no materials, textures, lightmap UVs or collision."""
    ui = unreal.FbxImportUI()
    ui.import_materials = ui.import_textures = ui.import_as_skeletal = False
    ui.static_mesh_import_data.combine_meshes = False
    ui.static_mesh_import_data.generate_lightmap_u_vs = False
    ui.static_mesh_import_data.auto_generate_collision = False
    return ui


def import_meshes(tools, mi):
    """{name: static mesh} from the FBX, each slot given the material instance of the same name."""
    mesh = {}
    for sm in import_file(tools, FBX, G + "/Meshes", fbx_options()):
        if not isinstance(sm, unreal.StaticMesh):
            continue
        name = sm.get_name().replace("room_shell_", "")
        for i, slot in enumerate(sm.static_materials):
            sm.set_material(i, mi[str(slot.material_slot_name)])
        EAL.save_loaded_asset(sm)
        mesh[name] = sm
    assert "SM_Towel_Bath" in mesh and "SM_Showerhead_B" in mesh, sorted(mesh)
    return mesh


def spawner(eas):
    """spawn(cls, loc, rot, label): an actor in the open level, labelled."""

    def spawn(cls, loc=unreal.Vector(0, 0, 0), rot=unreal.Rotator(0, 0, 0), label=None):  # noqa: B008 (only read)
        a = eas.spawn_actor_from_class(cls, loc, rot)
        if label:
            a.set_actor_label(label)
        return a

    return spawn


def mesh_actor(spawn, name, mesh):
    """A movable mesh actor at the origin, tagged with its name (CommandBusClient finds it by the tag: labels are
    editor-only). Vertices are baked in world space, so the origin is its place; variants toggle its visibility and
    floor-plan moves place it."""
    a = spawn(unreal.StaticMeshActor, label=name)
    c = a.static_mesh_component
    c.set_static_mesh(mesh)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    a.set_editor_property("tags", [unreal.Name(name)])
    return a


def place_meshes(spawn, mesh):
    """{name: actor}: every imported mesh, then the hidden pieces, squashed to nothing until a move places them."""
    act = {name: mesh_actor(spawn, name, sm) for name, sm in mesh.items()}

    def hidden(name, m):
        a = mesh_actor(spawn, name, m)
        a.set_actor_scale3d(unreal.Vector(0.001, 0.001, 0.001))
        act[name] = a

    # Wall blocks: the engine's 1 m cube, tiled from world position. The shower's second front panel and frame
    # fill the gap left of its door when the door slides.
    cube = unreal.load_asset("/Engine/BasicShapes/Cube.Cube")
    for name in WALL_PIECES:
        hidden(name, cube)
    hidden("SM_Shower_Glass_Front_A", mesh["SM_Shower_Glass_Return"])
    hidden("SM_Shower_Frame_Front_A", mesh["SM_Shower_Frame_Return"])
    return act
