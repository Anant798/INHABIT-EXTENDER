"""Every material instance the level uses: which master it comes from, its numbers, textures and tint.

Values copied from the Blender materials (linear colours). The table's order is the order the instances are made in.
"""

# Masters (materials.py builds them): the opaque one, and the translucent one for the shower glass and amber bottles.
OPAQUE, GLASS = "M", "MG"

WARM, DAY = (1.0, 0.78, 0.56), (1.0, 0.97, 0.94)  # LED strip colours; the lights use the same (light_values.py)

TILE_COLOURS = ("Beige", "Grey", "Calacatta", "Emerald", "BlackGold")  # the walltile options, first = default

# Finish options (control-server catalogue.json): Kohler metals for taps and shower trim, Kohler
# ceramic colours for the commode and basin. Linear colours, eyeballed from Kohler's swatches.
FINISHES = {
    "tapfinish": "Metal",
    "showerheadfinish": "Metal",
    "screenfinish": "Metal",
    "commodefinish": "Ceramic",
    "commodelidfinish": "Ceramic",  # the lid of commodes D and E, chosen apart from their base
    "washbasinfinish": "Ceramic",
}
FINISH_VALUES = {"Metal": ["Black", "Chrome", "Brass", "Bronze"], "Ceramic": ["White", "Biscuit", "Dune", "Black"]}


def material_table(texture_names):
    """{name: (master, {scalars}, {texture parameter: texture name}, tint or None)}, in the order to make them.
    texture_names: the textures imported from blender/textures (fluted tiles only where their texture exists)."""
    mats = {
        "M_FloorStone": (
            OPAQUE,
            dict(UseBaseTex=1, UseRoughTex=1, UseNormalTex=1),
            dict(BaseTex="T_FloorStone_D", RoughTex="T_FloorStone_R", NormalTex="T_FloorStone_N"),
            None,
        ),
        "M_Plaster": (OPAQUE, dict(UseBaseTex=1, Roughness=0.9), dict(BaseTex="T_Plaster_D"), None),
        "M_Walnut": (
            OPAQUE,
            dict(UseBaseTex=1, UseNormalTex=1, Roughness=0.5),
            dict(BaseTex="T_Walnut_D", NormalTex="T_Walnut_N"),
            None,
        ),
        "M_CounterStone": (OPAQUE, dict(UseBaseTex=1, Roughness=0.4), dict(BaseTex="T_CounterStone_D"), None),
        "M_Ceramic_White": (OPAQUE, dict(Roughness=0.15), {}, (0.92, 0.92, 0.90)),
        "M_Ceramic_Dark": (OPAQUE, dict(Roughness=0.55), {}, (0.06, 0.05, 0.045)),
        "M_Metal_MatteBlack": (OPAQUE, dict(Roughness=0.42, Metallic=0.6), {}, (0.018, 0.018, 0.018)),
        "M_Mirror": (OPAQUE, dict(Roughness=0.02, Metallic=1), {}, (0.9, 0.9, 0.9)),
        "M_Label": (OPAQUE, dict(Roughness=0.6), {}, (0.85, 0.82, 0.75)),
        "M_Leaf_Olive": (OPAQUE, dict(Roughness=0.55), {}, (0.10, 0.14, 0.06)),
        "M_Stem": (OPAQUE, dict(Roughness=0.7), {}, (0.12, 0.09, 0.06)),
        "M_Oak": (OPAQUE, dict(Roughness=0.55), {}, (0.5, 0.36, 0.22)),
        "M_Paper": (OPAQUE, dict(Roughness=0.9), {}, (0.92, 0.92, 0.90)),
        "M_Plastic_Black": (OPAQUE, dict(Roughness=0.35), {}, (0.02, 0.02, 0.02)),
        "M_Soap": (OPAQUE, dict(Roughness=0.4), {}, (0.8, 0.74, 0.62)),
        # Textiles: terry-loop texture (T_Terry_*, 1 UV = 10 cm) tinted per item. Sage green towels and a
        # charcoal mat, so the soft things stand out from the beige stone instead of blending into it.
        "M_Towel": (
            OPAQUE,
            dict(UseBaseTex=1, UseNormalTex=1, Roughness=1.0),
            dict(BaseTex="T_Terry_D", NormalTex="T_Terry_N"),
            (0.30, 0.40, 0.27),
        ),
        "M_Towel_Band": (
            OPAQUE,
            dict(UseBaseTex=1, UseNormalTex=0.6, Roughness=0.9),
            dict(BaseTex="T_Terry_D", NormalTex="T_Terry_N"),
            (0.85, 0.78, 0.64),
        ),
        "M_Towel_White": (OPAQUE, dict(Roughness=0.95), {}, (0.82, 0.80, 0.76)),
        "M_BathMat": (
            OPAQUE,
            dict(UseBaseTex=1, UseNormalTex=1, Roughness=1.0),
            dict(BaseTex="T_Terry_D", NormalTex="T_Terry_N"),
            (0.30, 0.29, 0.28),
        ),  # grey shag rug
        "M_LED_Warm": (OPAQUE, dict(Emissive=40, Roughness=1), {}, WARM),
        "M_LED_Day": (OPAQUE, dict(Emissive=40, Roughness=1), {}, DAY),
        "M_LED_Off": (OPAQUE, dict(Roughness=0.35), {}, (0.70, 0.70, 0.70)),  # a downlight's diffuser when it's off
        # Restyle (client references): walnut slat wall, grey lacquer vanity, white top, grey shag rug.
        "M_Slat": (
            OPAQUE,
            dict(UseBaseTex=1, UseNormalTex=0.6, Roughness=0.55),
            dict(BaseTex="T_Walnut_D", NormalTex="T_Walnut_N"),
            (1.7, 1.3, 0.95),
        ),
        "M_SlatBacking": (OPAQUE, dict(Roughness=0.9), {}, (0.02, 0.02, 0.02)),
        "M_Lacquer_Grey": (OPAQUE, dict(Roughness=0.45), {}, (0.075, 0.075, 0.08)),
        "M_Counter_White": (OPAQUE, dict(Roughness=0.22), {}, (0.86, 0.85, 0.83)),
        "M_Glass": (
            GLASS,
            dict(Opacity=0.22, EdgeOpacity=0.65, Roughness=0.02),
            {},
            (0.80, 0.92, 0.88),
        ),  # faint green, like real glass
        "M_Glass_Amber": (GLASS, dict(Opacity=0.7, Roughness=0.05), {}, (0.55, 0.22, 0.04)),
        # The running water (water.py). The shower's streaks: glossy and solid, with a little glow. Each is about a
        # pixel wide on the TV, so the see-through glass material made them vanish entirely.
        "M_Water": (OPAQUE, dict(Roughness=0.05, Emissive=3), {}, (0.85, 0.92, 1.0)),
        # The water collected on the shower tray: clear, showing itself only by its glancing reflections (the ripples).
        "M_WaterFilm": (GLASS, dict(Opacity=0.06, EdgeOpacity=0.55, Roughness=0.01), {}, (0.9, 0.95, 1.0)),
    }
    for c in ("Beige", "Grey", "Calacatta", "Emerald"):
        # UseNormalTex < 1 flattens the relief: at 1 the cove's grazing light makes the tiles look rocky.
        mats["M_WallTile_" + c] = (
            OPAQUE,
            dict(UseBaseTex=1, UseRoughTex=1, UseNormalTex=0.4),
            dict(BaseTex=f"T_WallTile_{c}_D", RoughTex="T_WallTile_R", NormalTex="T_WallTile_N"),
            None,
        )
        if f"T_WallFluted_{c}_D" in texture_names:  # fluted tiles only come in beige and grey (no longer on the walls)
            mats["M_WallFluted_" + c] = (
                OPAQUE,
                dict(UseBaseTex=1, UseRoughTex=1, UseNormalTex=1),
                dict(BaseTex=f"T_WallFluted_{c}_D", RoughTex="T_WallTile_R", NormalTex="T_WallFluted_N"),
                None,
            )
    mats.update(
        {
            "M_Metal_Black": (OPAQUE, dict(Roughness=0.42, Metallic=0.6), {}, (0.018, 0.018, 0.018)),
            "M_Metal_Chrome": (OPAQUE, dict(Roughness=0.06, Metallic=1), {}, (0.92, 0.92, 0.92)),
            "M_Metal_Brass": (OPAQUE, dict(Roughness=0.32, Metallic=1), {}, (0.80, 0.60, 0.33)),
            "M_Metal_Bronze": (OPAQUE, dict(Roughness=0.38, Metallic=1), {}, (0.36, 0.23, 0.14)),
            "M_Ceramic_White": (OPAQUE, dict(Roughness=0.15), {}, (0.92, 0.92, 0.90)),
            "M_Ceramic_Biscuit": (OPAQUE, dict(Roughness=0.15), {}, (0.81, 0.72, 0.55)),
            "M_Ceramic_Dune": (OPAQUE, dict(Roughness=0.15), {}, (0.58, 0.48, 0.33)),
            "M_Ceramic_Black": (OPAQUE, dict(Roughness=0.12), {}, (0.02, 0.02, 0.02)),
        }
    )
    # Black tiles with a gold mosaic: metallic gold chips (G of its roughness map), glossy black chips.
    mats["M_WallTile_BlackGold"] = (
        OPAQUE,
        dict(UseBaseTex=1, UseRoughTex=1, UseNormalTex=1, UseMetalTex=1),
        dict(BaseTex="T_WallTile_BlackGold_D", RoughTex="T_WallTile_BlackGold_R", NormalTex="T_WallTile_BlackGold_N"),
        None,
    )
    # World-UV copies for the wall blocks around a moved door (stretched cubes): tiles along X or along Y.
    for c in TILE_COLOURS:
        parent, scalars, texs, col = mats["M_WallTile_" + c]
        for ax, axis in (("X", 0), ("Y", 1)):
            mats[f"M_WallTile{ax}_{c}"] = (parent, {**scalars, "UseWorldUV": 1, "WorldUVAxis": axis}, texs, col)
    return mats


def instance_name(material):
    """M_Plaster -> MI_Plaster."""
    return "MI" + material[1:]
