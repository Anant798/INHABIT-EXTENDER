"""The Variant Sets match the control server's catalogue: CommandBusClient switches a set by the "set" message's
category and a variant by its value, so a name that differs is an option that silently does nothing."""

import json
import os
import unittest

from inhabit_level.light_values import STATES
from inhabit_level.material_values import FINISH_VALUES, FINISHES, TILE_COLOURS, material_table
from inhabit_level.settings import ROOT
from inhabit_level.variant_values import FINISH_MESHES, MODELS, WALL_PIECES, lit_meshes, tiled_walls

CATALOGUE = os.path.join(ROOT, "control-server", "src", "catalogue", "catalogue.json")


def variant_sets():
    """{set name: [variant names]} in the order variants.py builds them."""
    sets = {cat: list(options) for cat, options in MODELS.items()}
    sets.update({cat: FINISH_VALUES[FINISHES[cat]] for cat in FINISH_MESHES})
    sets["walltile"] = list(TILE_COLOURS)
    sets["lighting"] = list(STATES)
    return sets


class CatalogueTest(unittest.TestCase):
    def test_every_catalogue_item_and_option_is_a_variant(self):
        with open(CATALOGUE, encoding="utf8") as f:
            catalogue = {item: [o["value"] for o in options] for item, options in json.load(f).items()}
        self.assertEqual(variant_sets(), catalogue)

    def test_the_finish_sets_are_the_finish_meshes(self):
        self.assertEqual(set(FINISH_MESHES), set(FINISHES))


class CommodeLidTest(unittest.TestCase):
    def test_every_lid_shows_with_its_commode_and_takes_the_lid_finish_not_the_base_one(self):
        lids = [m for meshes in MODELS["commode"].values() for m in meshes if m.endswith("_Lid")]
        self.assertEqual(lids, ["SM_Commode_D_Lid", "SM_Commode_E_Lid"])
        self.assertEqual(FINISH_MESHES["commodelidfinish"], lids)
        self.assertFalse(set(lids) & set(FINISH_MESHES["commodefinish"]))
        for v in "DE":
            self.assertIn(f"SM_Commode_{v}", FINISH_MESHES["commodefinish"])


class WallsTest(unittest.TestCase):
    def test_twelve_wall_pieces_four_walls_three_each(self):
        self.assertEqual(len(WALL_PIECES), 12)
        self.assertEqual(WALL_PIECES[:3], ["SM_WallPiece_S_L", "SM_WallPiece_S_R", "SM_WallPiece_S_H"])

    def test_pieces_tile_along_their_wall(self):
        walls = tiled_walls()
        self.assertEqual(walls["SM_WallPiece_N_H"], "M_WallTileX_")
        self.assertEqual(walls["SM_WallPiece_E_L"], "M_WallTileY_")
        self.assertEqual(walls["SM_Room_Ledge"], "M_WallTile_")

    def test_every_tiled_wall_has_a_material_in_every_colour(self):
        mats = material_table({"T_WallFluted_Beige_D", "T_WallFluted_Grey_D"})
        for prefix in set(tiled_walls().values()):
            for colour in TILE_COLOURS:
                self.assertIn(prefix + colour, mats)

    def test_every_finish_has_a_material(self):
        mats = material_table(set())
        for kind, values in FINISH_VALUES.items():
            for v in values:
                self.assertIn(f"M_{kind}_{v}", mats)


class LitMeshesTest(unittest.TestCase):
    def test_led_strips_and_downlights_in_the_given_order(self):
        names = ["SM_Downlight_1", "SM_Tap_A", "SM_LED_Cove", "SM_Downlight_0"]
        self.assertEqual(lit_meshes(names), ["SM_Downlight_1", "SM_LED_Cove", "SM_Downlight_0"])


if __name__ == "__main__":
    unittest.main()
