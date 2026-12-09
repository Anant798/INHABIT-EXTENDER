"""The material table: every texture it names exists, and the derived rows (fluted, world-UV) are made as described."""

import os
import unittest

from inhabit_level.material_values import GLASS, OPAQUE, TILE_COLOURS, instance_name, material_table
from inhabit_level.settings import TEX_DIR

TEXTURES = {os.path.splitext(f)[0] for f in os.listdir(TEX_DIR)}


class MaterialTableTest(unittest.TestCase):
    def test_every_texture_named_is_in_blender_textures(self):
        for name, (_, _, texs, _) in material_table(TEXTURES).items():
            for tex in texs.values():
                self.assertIn(tex, TEXTURES, name)

    def test_the_masters_shaders_use_textures_that_exist(self):  # materials.py's defaults for the master
        self.assertLessEqual({"T_Plaster_D", "T_WallTile_R", "T_WallTile_N"}, TEXTURES)

    def test_fluted_tiles_only_where_their_texture_is(self):
        mats = material_table({"T_WallFluted_Grey_D"})
        self.assertIn("M_WallFluted_Grey", mats)
        self.assertNotIn("M_WallFluted_Beige", mats)

    def test_world_uv_copies_keep_the_tile_and_add_the_axis(self):
        mats = material_table(TEXTURES)
        for c in TILE_COLOURS:
            parent, scalars, texs, col = mats["M_WallTile_" + c]
            for ax, axis in (("X", 0), ("Y", 1)):
                self.assertEqual(
                    mats[f"M_WallTile{ax}_{c}"], (parent, {**scalars, "UseWorldUV": 1, "WorldUVAxis": axis}, texs, col)
                )

    def test_only_glass_and_the_shower_trays_water_use_the_glass_master(self):
        glass = [n for n, (parent, *_) in material_table(TEXTURES).items() if parent == GLASS]
        self.assertEqual(glass, ["M_Glass", "M_Glass_Amber", "M_WaterFilm"])
        self.assertTrue(all(row[0] in (OPAQUE, GLASS) for row in material_table(TEXTURES).values()))

    def test_ceramic_white_keeps_its_first_place(self):  # its second entry only repeats the values
        self.assertEqual(list(material_table(TEXTURES)).index("M_Ceramic_White"), 4)

    def test_instance_name(self):
        self.assertEqual(instance_name("M_WallTileX_Grey"), "MI_WallTileX_Grey")


if __name__ == "__main__":
    unittest.main()
