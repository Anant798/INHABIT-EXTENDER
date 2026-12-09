"""What each Variant Set switches. A set's name is the control server's item (catalogue.json, the "set" message's
category) and each variant's name is an option's value: CommandBusClient switches them by name."""

# Each option shows its own meshes. Showerhead B hangs from its own, lower arm (heads at ~1.75 m).
# Option C: Kohler Brazn K-21748, Vox K-2660-1, 10" rainhead K-13689-G on its K-10124 wall arm.
# Commodes D and E (concepts, blender/add_commodes.py) have a separate lid, shown with them and coloured on its own.
MODELS = {
    "tap": {"A": ["SM_Tap_A"], "B": ["SM_Tap_B"], "C": ["SM_Tap_C"], "D": ["SM_Tap_D"]},
    "commode": {
        "A": ["SM_Commode_A"],
        "B": ["SM_Commode_B"],
        "C": ["SM_Commode_C"],
        "D": ["SM_Commode_D", "SM_Commode_D_Lid"],
        "E": ["SM_Commode_E", "SM_Commode_E_Lid"],
    },
    "washbasin": {"A": ["SM_Washbasin_A"], "B": ["SM_Washbasin_B"], "C": ["SM_Washbasin_C"]},
    "showerhead": {
        "A": ["SM_Showerhead_A", "SM_ShowerArm_A"],
        "B": ["SM_Showerhead_B", "SM_ShowerArm_B"],
        "C": ["SM_Showerhead_C", "SM_ShowerArm_C"],
    },
}

# Finish of each piece: swaps the material on both models (and the shower's arm, mixer and drain).
FINISH_MESHES = {
    "tapfinish": [
        "SM_Tap_A",
        "SM_Tap_B",
        "SM_Tap_C",
        "SM_Tap_D",
        "SM_Vanity_Pull_0",
        "SM_Vanity_Pull_1",
    ],  # pulls match the tap
    "showerheadfinish": [
        "SM_Showerhead_A",
        "SM_Showerhead_B",
        "SM_Showerhead_C",
        "SM_ShowerArm_A",
        "SM_ShowerArm_B",
        "SM_ShowerArm_C",
        "SM_ShowerMixer_Plate",
        "SM_ShowerMixer_Lever",
        "SM_Shower_Drain",
    ],
    # The shower screen's frame is chosen on its own (client: not tied to the shower fittings).
    "screenfinish": [
        "SM_Shower_Channel_Wall",
        "SM_Shower_Channel_Floor",
        "SM_Shower_Post",
        "SM_Shower_Frame_Top",
        "SM_Shower_Frame_Edge",
        "SM_Shower_Frame_Door",
        "SM_Shower_Frame_Return",
        "SM_Shower_Frame_Pull",
        "SM_Shower_Frame_Front_A",
    ],
    "commodefinish": ["SM_Commode_A", "SM_Commode_B", "SM_Commode_C", "SM_Commode_D", "SM_Commode_E"],
    "commodelidfinish": ["SM_Commode_D_Lid", "SM_Commode_E_Lid"],  # the lids of D and E, apart from their base
    "washbasinfinish": ["SM_Washbasin_A", "SM_Washbasin_B", "SM_Washbasin_C"],
}

# Wall blocks (left of / right of / above an opening) for when the room door moves on the floor plan, one set per
# wall (south, north, west, east). meshes.py makes them, hidden until a move places them.
WALL_PIECES = [f"SM_WallPiece_{w}_{k}" for w in "SNWE" for k in "LRH"]


def tiled_walls():
    """{mesh: material prefix} the walltile set retiles; the prefix + a tile colour names the material."""
    walls = {
        "SM_Room_Wall_South": "M_WallTile_",
        "SM_Room_Wall_North": "M_WallTile_",
        "SM_Room_Wall_East": "M_WallTile_",
        "SM_Room_Wall_West": "M_WallTile_",
        "SM_Room_Ledge": "M_WallTile_",
    }  # all marble now; the slats are the feature
    # The blocks are stretched cubes, tiled from world position: along X on the south and north walls, Y on the others.
    walls.update({p: ("M_WallTileX_" if p.split("_")[2] in "SN" else "M_WallTileY_") for p in WALL_PIECES})
    return walls


def lit_meshes(names):
    """The meshes the lighting set restyles: LED strips and downlight diffusers, in the order given."""
    return [n for n in names if n.startswith(("SM_LED_", "SM_Downlight_"))]
