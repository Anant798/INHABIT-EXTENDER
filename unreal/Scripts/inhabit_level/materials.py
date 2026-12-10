"""Textures, the two master materials and an instance per Blender material (material_values.py)."""

import os

import unreal

from .material_values import GLASS, OPAQUE, instance_name, material_table
from .settings import TEX_DIR, G

EAL = unreal.EditorAssetLibrary
MEL = unreal.MaterialEditingLibrary


def import_file(tools, path, dest, options=None, factory=None):
    """Import one file into dest (saved, replacing what's there); returns the assets it made."""
    t = unreal.AssetImportTask()
    t.filename, t.destination_path = path, dest
    t.automated, t.save, t.replace_existing = True, True, True
    if options:
        t.options = options
    if factory:
        t.factory = factory
    tools.import_asset_tasks([t])
    return [unreal.load_asset(p) for p in t.imported_object_paths]


def import_textures(tools):
    """{name: texture} for every file in blender/textures; _N are OpenGL normal maps, _R packed masks."""
    tex = {}
    for f in sorted(os.listdir(TEX_DIR)):
        t = import_file(tools, os.path.join(TEX_DIR, f), G + "/Textures", factory=unreal.TextureFactory())[0]
        name = os.path.splitext(f)[0]
        if name.endswith("_N"):  # OpenGL normal maps from Blender
            t.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            t.set_editor_property("srgb", False)
            t.set_editor_property("flip_green_channel", True)
        elif name.endswith("_R"):
            t.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
            t.set_editor_property("srgb", False)
        EAL.save_loaded_asset(t)
        tex[name] = t
    return tex


# ---------------------------------------------------------------- graph helpers
def new_material(tools, name):
    return tools.create_asset(name, G + "/Materials", unreal.Material, unreal.MaterialFactoryNew())


def expr(mat, cls, x, y, **props):
    e = MEL.create_material_expression(mat, cls, x, y)
    for k, v in props.items():
        e.set_editor_property(k, v)
    return e


def scalar(mat, name, value, x, y):
    return expr(mat, unreal.MaterialExpressionScalarParameter, x, y, parameter_name=name, default_value=value)


def vector(mat, name, value, x, y):
    return expr(mat, unreal.MaterialExpressionVectorParameter, x, y, parameter_name=name, default_value=value)


def texparam(mat, name, tex, sampler, x, y):
    return expr(
        mat,
        unreal.MaterialExpressionTextureSampleParameter2D,
        x,
        y,
        parameter_name=name,
        texture=tex,
        sampler_type=sampler,
    )


def lerp(mat, a, a_out, b, b_out, alpha, x, y):
    node = expr(mat, unreal.MaterialExpressionLinearInterpolate, x, y)
    MEL.connect_material_expressions(a, a_out, node, "A")
    MEL.connect_material_expressions(b, b_out, node, "B")
    MEL.connect_material_expressions(alpha, "", node, "Alpha")
    return node


def mul(mat, a, a_out, b, b_out, x, y):
    m = expr(mat, unreal.MaterialExpressionMultiply, x, y)
    MEL.connect_material_expressions(a, a_out, m, "A")
    MEL.connect_material_expressions(b, b_out, m, "B")
    return m


def unary(mat, cls, src, x, y):
    e = expr(mat, cls, x, y)
    MEL.connect_material_expressions(src, "", e, "")
    return e


def binary(mat, cls, a, b, x, y):
    e = expr(mat, cls, x, y)
    MEL.connect_material_expressions(a, "", e, "A")
    MEL.connect_material_expressions(b, "", e, "B")
    return e


def const(mat, v, x, y):
    return expr(mat, unreal.MaterialExpressionConstant, x, y, r=v)


def channel(mat, src, ch, x, y):
    """One channel (0 R, 1 G, 2 B) of src."""
    e = expr(mat, unreal.MaterialExpressionComponentMask, x, y, r=(ch == 0), g=(ch == 1), b=(ch == 2), a=False)
    MEL.connect_material_expressions(src, "", e, "")
    return e


def step(mat, a, b, x, y):
    """1 where a > b, 0 where a < b (a steep ramp: saturate((a - b) * 1000))."""
    diff = binary(mat, unreal.MaterialExpressionSubtract, a, b, x, y)
    steep = binary(mat, unreal.MaterialExpressionMultiply, diff, const(mat, 1000.0, x, y + 60), x + 150, y)
    return unary(mat, unreal.MaterialExpressionSaturate, steep, x + 300, y)


# ---------------------------------------------------------------- masters
def opaque_master(tools, tex):
    """M_Inhabit. Each map has a Use* switch (0/1 lerp) so untextured materials share it."""
    m = new_material(tools, "M_Inhabit")
    s = unreal.MaterialSamplerType
    tint = vector(m, "Tint", unreal.LinearColor(1, 1, 1, 1), -900, -300)
    # Texture coordinates: the mesh's own, or (UseWorldUV=1) the world position, 1 repeat per TileW x TileH cm, along X
    # or (WorldUVAxis=1) Y and up: the wall blocks around a door moved on the floor plan are stretched cubes, and
    # keep the tiles their true size this way.
    wpos = expr(m, unreal.MaterialExpressionWorldPosition, -2100, 300)
    wx = expr(m, unreal.MaterialExpressionComponentMask, -1900, 200, r=True, g=False, b=False, a=False)
    wy = expr(m, unreal.MaterialExpressionComponentMask, -1900, 300, r=False, g=True, b=False, a=False)
    wz = expr(m, unreal.MaterialExpressionComponentMask, -1900, 400, r=False, g=False, b=True, a=False)
    for m_ in (wx, wy, wz):
        MEL.connect_material_expressions(wpos, "", m_, "")
    horiz = lerp(m, wx, "", wy, "", scalar(m, "WorldUVAxis", 0, -1900, 500), -1700, 250)
    down = mul(m, wz, "", expr(m, unreal.MaterialExpressionConstant, -1900, 600, r=-1.0), "", -1700, 400)
    app = expr(m, unreal.MaterialExpressionAppendVector, -1500, 300)
    MEL.connect_material_expressions(horiz, "", app, "A")
    MEL.connect_material_expressions(down, "", app, "B")
    # AutoAxis=1: the projection follows the surface (a wall facing east or west runs along Y, north or south along X, a
    # top face is seen from above), so one material tiles every wall, the ledge and the wall blocks alike: the Tile
    # studio's custom tile (CommandBusTile) puts one material on all of them.
    vnrm = expr(m, unreal.MaterialExpressionVertexNormalWS, -2100, 800)
    ax, ay, az = [
        unary(m, unreal.MaterialExpressionAbs, channel(m, vnrm, i, -1900, 800 + 100 * i), -1750, 800 + 100 * i)
        for i in range(3)
    ]
    side_y = step(m, ax, ay, -1600, 800)  # 1: faces east or west
    top = step(m, az, binary(m, unreal.MaterialExpressionMax, ax, ay, -1600, 950), -1600, 1000)  # 1: faces up or down
    u_auto = lerp(m, lerp(m, wx, "", wy, "", side_y, -1000, 800), "", wx, "", top, -800, 800)
    v_auto = lerp(m, down, "", wy, "", top, -800, 950)
    app_auto = expr(m, unreal.MaterialExpressionAppendVector, -600, 880)
    MEL.connect_material_expressions(u_auto, "", app_auto, "A")
    MEL.connect_material_expressions(v_auto, "", app_auto, "B")
    app = lerp(m, app, "", app_auto, "", scalar(m, "AutoAxis", 0, -900, 1100), -450, 880)
    # TileW / TileH: the size of one repeat, cm. 120 x 120 for every built-in tile (1 repeat per 1.2 m, as before); the
    # Tile studio sets the custom tile's real size.
    tile_w, tile_h = scalar(m, "TileW", 120, -900, 1200), scalar(m, "TileH", 120, -900, 1300)
    tile_size = expr(m, unreal.MaterialExpressionAppendVector, -700, 1250)
    MEL.connect_material_expressions(tile_w, "", tile_size, "A")
    MEL.connect_material_expressions(tile_h, "", tile_size, "B")
    world_uv = binary(m, unreal.MaterialExpressionDivide, app, tile_size, -300, 1000)  # cm / cm per repeat
    uvs = lerp(
        m,
        expr(m, unreal.MaterialExpressionTextureCoordinate, -1350, 150),
        "",
        world_uv,
        "",
        scalar(m, "UseWorldUV", 0, -1350, 500),
        -1150,
        250,
    )
    base = texparam(m, "BaseTex", tex["T_Plaster_D"], s.SAMPLERTYPE_COLOR, -900, -150)
    MEL.connect_material_expressions(uvs, "", base, "UVs")
    use_base = scalar(m, "UseBaseTex", 0, -900, 50)
    base_col = lerp(m, tint, "", mul(m, base, "RGB", tint, "", -600, -150), "", use_base, -350, -250)
    # Grout: GroutWidth (mm) of GroutColor along the edges of each TileW x TileH repeat; 0 = none (every built-in
    # tile). gm = 1 on the grout: the distance from the nearest repeat edge, in cm, from the fractional uvs.
    fr = unary(m, unreal.MaterialExpressionFrac, uvs, -1000, 1500)
    fu, fv = channel(m, fr, 0, -850, 1480), channel(m, fr, 1, -850, 1560)
    near_u = binary(
        m, unreal.MaterialExpressionMin, fu, unary(m, unreal.MaterialExpressionOneMinus, fu, -700, 1440), -550, 1480
    )
    near_v = binary(
        m, unreal.MaterialExpressionMin, fv, unary(m, unreal.MaterialExpressionOneMinus, fv, -700, 1620), -550, 1560
    )
    edge_u = binary(m, unreal.MaterialExpressionMultiply, near_u, tile_w, -400, 1480)
    edge_v = binary(m, unreal.MaterialExpressionMultiply, near_v, tile_h, -400, 1560)
    grout_half = binary(  # mm -> half the width, cm
        m,
        unreal.MaterialExpressionDivide,
        scalar(m, "GroutWidth", 0, -550, 1700),
        const(m, 20.0, -550, 1760),
        -350,
        1700,
    )
    edge = binary(m, unreal.MaterialExpressionMin, edge_u, edge_v, -250, 1520)
    inside = binary(m, unreal.MaterialExpressionSubtract, grout_half, edge, -150, 1600)
    gm = unary(
        m,
        unreal.MaterialExpressionSaturate,
        binary(m, unreal.MaterialExpressionMultiply, inside, const(m, 8.0, -150, 1680), -50, 1600),
        50,
        1600,
    )
    gcol = vector(m, "GroutColor", unreal.LinearColor(0.60, 0.59, 0.56, 1), -550, 1850)
    MEL.connect_material_property(
        lerp(m, base_col, "", gcol, "", gm, 100, -250), "", unreal.MaterialProperty.MP_BASE_COLOR
    )

    rough = texparam(m, "RoughTex", tex["T_WallTile_R"], s.SAMPLERTYPE_MASKS, -900, 150)
    MEL.connect_material_expressions(uvs, "", rough, "UVs")
    rough_c = scalar(m, "Roughness", 0.5, -900, 350)
    use_rough = scalar(m, "UseRoughTex", 0, -900, 450)
    tile_rough = lerp(m, rough_c, "", rough, "R", use_rough, -350, 200)
    MEL.connect_material_property(  # grout is matte
        lerp(m, tile_rough, "", const(m, 0.95, -350, 260), "", gm, -150, 200), "", unreal.MaterialProperty.MP_ROUGHNESS
    )

    # Metallic: a number, or (UseMetalTex=1) the roughness texture's green channel, for gold mosaic chips.
    use_metal = scalar(m, "UseMetalTex", 0, -900, 500)
    tile_metal = lerp(m, scalar(m, "Metallic", 0, -600, 400), "", rough, "G", use_metal, -350, 400)
    MEL.connect_material_property(  # grout isn't metal
        lerp(m, tile_metal, "", const(m, 0.0, -350, 460), "", gm, -150, 400), "", unreal.MaterialProperty.MP_METALLIC
    )

    nrm = texparam(m, "NormalTex", tex["T_WallTile_N"], s.SAMPLERTYPE_NORMAL, -900, 600)
    MEL.connect_material_expressions(uvs, "", nrm, "UVs")
    flat = expr(m, unreal.MaterialExpressionConstant3Vector, -900, 800, constant=unreal.LinearColor(0, 0, 1, 1))
    use_nrm = scalar(m, "UseNormalTex", 0, -900, 900)
    MEL.connect_material_property(
        lerp(m, flat, "", nrm, "RGB", use_nrm, -350, 650), "", unreal.MaterialProperty.MP_NORMAL
    )

    emis = scalar(m, "Emissive", 0, -600, 1000)
    MEL.connect_material_property(
        mul(m, base_col, "", emis, "", -350, 1000), "", unreal.MaterialProperty.MP_EMISSIVE_COLOR
    )
    MEL.recompile_material(m)
    EAL.save_loaded_asset(m)
    return m


def glass_master(tools):
    """M_Inhabit_Glass: translucent, for the shower glass and the amber bottles."""
    mg = new_material(tools, "M_Inhabit_Glass")
    mg.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    mg.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    MEL.connect_material_property(
        vector(mg, "Tint", unreal.LinearColor(0.95, 0.98, 0.97, 1), -400, -100),
        "",
        unreal.MaterialProperty.MP_BASE_COLOR,
    )
    # Glass shows itself at glancing angles (Fresnel), like a real screen: faint face-on, brighter edge-on.
    fres = expr(mg, unreal.MaterialExpressionFresnel, -700, 150, exponent=3.0)
    MEL.connect_material_property(
        lerp(
            mg,
            scalar(mg, "Opacity", 0.12, -700, 50),
            "",
            scalar(mg, "EdgeOpacity", 0.6, -700, 250),
            "",
            fres,
            -400,
            100,
        ),
        "",
        unreal.MaterialProperty.MP_OPACITY,
    )
    MEL.connect_material_property(scalar(mg, "Roughness", 0.02, -400, 200), "", unreal.MaterialProperty.MP_ROUGHNESS)
    MEL.connect_material_property(
        expr(mg, unreal.MaterialExpressionConstant, -400, 300, r=1.0), "", unreal.MaterialProperty.MP_SPECULAR
    )
    MEL.recompile_material(mg)
    EAL.save_loaded_asset(mg)
    return mg


def material_instances(tools, tex):
    """Both masters, then {material name: instance} for every row of material_values.material_table()."""
    masters = {OPAQUE: opaque_master(tools, tex), GLASS: glass_master(tools)}
    mi = {}
    for name, (parent, scalars, texs, col) in material_table(tex).items():
        inst = tools.create_asset(
            instance_name(name),
            G + "/Materials",
            unreal.MaterialInstanceConstant,
            unreal.MaterialInstanceConstantFactoryNew(),
        )
        MEL.set_material_instance_parent(inst, masters[parent])
        for k, v in scalars.items():
            MEL.set_material_instance_scalar_parameter_value(inst, k, v)
        for k, v in texs.items():
            MEL.set_material_instance_texture_parameter_value(inst, k, tex[v])
        if col:
            MEL.set_material_instance_vector_parameter_value(inst, "Tint", unreal.LinearColor(*col, 1))
        EAL.save_loaded_asset(inst)
        mi[name] = inst
    return mi
