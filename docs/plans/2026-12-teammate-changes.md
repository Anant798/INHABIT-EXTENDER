# Teammate's changes, 8 to 19 December 2026

| | |
|---|---|
| **Written** | 2026-12-20 |
| **Status** | List only. Nothing has been ported yet. The work is planned in [2026-12-kitchen-and-bathroom.md](2026-12-kitchen-and-bathroom.md), bathroom first (owner, 2026-12-20). |
| **His source** | `D:\Inhabit-teammate-source-2026-12-19\` (outside the repo, read-only reference), from `Inhabit-code.zip` (94 files, text only: no images, models, Unreal content or `.git`). |
| **His build** | `D:\Inhabit-teammate-build-2026-12-19\` (outside the repo, read-only reference), the packaged client build stamped `2026-12-19 08:15 (12a5dc8)`. It is the same version as the source: his server source compiles to the same code, and every page, script and data file in it is identical. |
| **Compared with** | His own folder of 8 December, `D:\Inhabit-glyptika-2026-12-08\`. Everything in that one is already on `main` ([port plan](2026-12-port-glyptika-features.md)), so the differences below are exactly what is new. |

## In short

1. **A whole second room, a kitchen**, next to the bathroom: its own 3D room, catalogue, voice words, floor plan,
   lighting and ready-made looks, with a switch between the two rooms.
2. **A few bathroom changes:** floor tiles can be chosen, and the mirror, towel hook, vanity and basin can be moved to
   another wall on the floor plan.
3. **A reworked phone page**, for both rooms.
4. **One start-up fix** in the client package.

`main` has none of this. In the catalogue he only added items: every existing item is identical to `main`'s.

## What we have and what is still missing

The first version of this list was made from the build alone. With the source, the Unreal and Blender changes are now
listed too (section 5), and the kitchen does not have to be modelled again.

| Part | Where it is |
|---|---|
| Server, voice, tests (TypeScript) | Source folder |
| Phone and TV pages, `kitchen.json`, `kitchenplan.js`, layout icons | Source folder |
| Unreal C++ and `build_level.py` | Source folder |
| Blender scripts (`build_kitchen.py` and 5 helpers), `tools/ifc_to_obj.py` | Source folder |
| 17 kitchen catalogue pictures (`thumb-sink-A.png` and so on) | Build folder only, in `app\tablet\assets\` |
| Cleaned props: `blender/props/` (`oilbottles`, `fruitbowl`, `basil` `.blend`) and their 4 textures `blender/textures/P_*.jpg` | **Missing.** `build_kitchen.py` stops with an error without the `.blend` files |
| Real models: `3d files/Smeg/` (hob, oven) and `3d files/Kohler/kitchen/` (2 taps), kept outside git on his PC | **Missing.** Without them the two taps fall back to simple shapes, but the Smeg hob and the Smeg oven come out empty |
| `room/kitchen_shell.blend`, `kitchen_shell.fbx`, Unreal `Content/` for the kitchen | Not needed: the scripts generate them once the two rows above are there |

## 1. The kitchen (new)

### The room
- 3048 x 2438 mm, ceiling 2800 mm, in the same Unreal level as the bathroom, 8 m to the east, with its own camera.
- 12 units on a grid of 13 slots (609.6 mm wide, 600 mm deep): sink, hob with hood, fridge, dishwasher, oven tower and
  7 plain cabinets, built from 153 objects. Props: fruit bowl, oil bottles, basil, utensils, chopping board.

### What a visitor can choose (15 new catalogue items)

| Item | Options (the first is the starting one) |
|---|---|
| `kitchenlayout` | Galley, L-shape, single wall, U-shape |
| `sink` | Single bowl, double bowl, farmhouse apron |
| `kitchentap` | Gooseneck, Kohler Purist pull-out (K-7505), Kohler Simplice pull-down (K-596) |
| `hob` | Gas 4-burner, induction, Smeg ceramic (SE364ETBM) |
| `hood` | Chimney, slim canopy |
| `fridge` | Top freezer, bottom freezer, side by side |
| `oven` | Single oven tower, oven and microwave, Smeg pyrolytic (SFPA6925N2) |
| `doorfinish` | White, Sage, Walnut, Navy, Charcoal, Clay |
| `hardwarefinish` (handles and tap) | Brass, Black, Chrome, Bronze |
| `worktop` | Quartz, Granite, Oak, Concrete |
| `appliancefinish` | Steel, Black, White |
| `splashback` | White, Sage and Navy metro; the five bathroom wall tiles |
| `kitchenwall` | Cream, Sage, Clay, Mist, Slate |
| `kitchenfloor` | Stone, Oak, Slate, Ash |
| `kitchenlighting` | Warm, Daylight, Evening, Night (with colours, lumens and lux) |

Models marked "Inhabit Concept" in the catalogue are not real products. The Kohler and Smeg ones name real products.

### Arranging the units
- The fridge, sink, hob, dishwasher and oven tower can be moved to any slot the layout uses; the unit already there
  swaps places. Drag, or tap the unit and then the slot.
- A fridge, dishwasher or oven is refused in a corner slot where its door couldn't open.
- 16 ready-made furniture sets, 4 for each layout (for example "Fridge by the door").
- Choosing a layout puts its units back to that layout's own arrangement.
- The kitchen floor plan shows sizes, the clear aisle, the work triangle with a comment (tight, comfortable, long), the
  space each door needs, and a camera that can be dragged.

### Ready-made looks
Warm white, Sage and oak, Midnight, Urban grey. Each sets 8 finishes.

### Switching rooms
- A Bathroom / Kitchen switch on the phone, or by voice ("go to the kitchen", "back to the bathroom").
- Every screen follows. Switching stops the water, straightens the camera and goes back to the 3D view.
- End of session goes back to the bathroom and resets the kitchen.
- Shower, tap, flush and floor-plan upload are hidden in the kitchen, and the server ignores water, tap and flush there.
- Voice only understands the items of the room being shown.

### Messages
Two new ones, not in our `schema/`:

| Message | From a page | From the server |
|---|---|---|
| `module` | `{"type":"module","value":"bathroom"\|"kitchen"}` | The same |
| `arrange` | `{"unit":"SK","slot":"N2"}`, `{"preset":"Classic"}` or `{"reset":true}`, each with `"type":"arrange"` | `{"type":"arrange","arrangement":{unit: slot}}` |

Changed ones:
- `state` also carries `module` and `arrangement`.
- `moves` also carries the kitchen units.
- `set` accepts the 16 new items (15 kitchen items and `floortile`).
- `layout` means the kitchen's camera while the kitchen is showing.

## 2. Bathroom changes

- **Floor tiles** (`floortile`, new): Honed Stone (as today), Beige, Grey, Calacatta, Emerald, Black & Gold. On the phone,
  by voice ("grey floor") and on the floor plan's side panel.
- **Wall-hung things can change wall** on the floor plan: the mirror, towel hook, vanity and basin, dropped near another
  wall, turn to face the room and sit flush against it.
- **The mirror and the towel hook can now be moved.** They were fixed before. The mirror takes its lights and
  reflection with it.
- **They follow the basin:** when the basin moves, the mirror, hook and wall tap go along the wall with it, or to the
  new wall.
- **The toilet roll holder belongs to the commode** in the plan data, so it moves with it.

## 3. Phone and TV pages (both rooms)

- **"What's in the room" strip** at the top: six items with their current choice. Tapping one jumps to its card. It
  also has an Undo button.
- Bigger pictures and buttons; a selected chip is dark; buttons shrink slightly when pressed. The model number and
  mounting text only show on the selected model.
- A choice is shown as selected straight away, before the server answers.
- The Tile studio, lighting table and ready-made looks work in both rooms. In the kitchen the custom tile goes on the
  splashback, and choosing a catalogue splashback turns it off.
- The TV shows the kitchen's own floor plan, with the same dragging and furniture sets.

## 4. Client package

- `start-inhabit.ps1`: if port 8080 is taken by another program, the picture server uses the next free port. His comment
  says this once stopped the room from showing. `main` still has 8080 fixed in both start scripts, though our
  server already reads `STREAM_PORT`, so this is a small fix.
- The floor-plan reader, head tracker, `setup.ps1`, `stop-inhabit.ps1` and stream settings are unchanged.

## 5. Unreal and Blender

**C++ (`CommandBusClient`, 93 new lines)**
- Handles `module`: shows one room and hides the other, with its lights, using the actor tags `InhabitBath` and
  `InhabitKitchen`. The camera moves to that room's own camera. Going to the kitchen turns the water off.
- The custom tile also goes on the three kitchen splashbacks, and comes off when a catalogue tile is chosen.
- `arrange` needs no C++: the units arrive as ordinary `moves`.

**Level script (`build_level.py`, 224 new lines)**
- Imports the kitchen, and adds 16 variant sets: `floortile` and the 15 kitchen items.
- New materials: cabinet doors, worktops, appliances, walls, floors, metro splashbacks, props, and 5 bathroom floor tiles
  made from the wall tiles.
- Kitchen lights: a ceiling panel, 2 under-cabinet strips and 6 downlights, with 4 moods. Writes
  `lighting-kitchen.json`.
- A kitchen camera, and the room tags the C++ uses.

**Blender**

| Script | What it does |
|---|---|
| `build_kitchen.py` (651 lines) | Builds the whole kitchen in code and writes `kitchen.json`, which the server, pages and level script all read |
| `prep_props.py` | Shrinks the downloaded props for real-time use |
| `thumb_kitchen.py`, `layout_icons.py` | Catalogue pictures and layout icons |
| `preview_kitchen.py`, `inspect_models.py` | Quick looks while working |
| `tools/ifc_to_obj.py` | Converts Smeg's files for Blender |
| `export_room.py` (changed) | Adds the mirror and towel hook to the floor plan; the roll holder goes with the commode |

The bathroom's own shapes in `plan.json` are unchanged, so his Blender bathroom probably is too. Its `.blend` is not in
the zip, so this is not confirmed.

## 6. Tests and notes

- 64 server tests. New ones cover the kitchen (8), the mirror, hook and basin changing wall, and floor tiles.
- Nothing tests the new phone page, TV page, C++ or level script.
- His notes: `PHASE4-HANDOFF.md` (two identical copies) and new sections in `docs/HANDOFF.md` and
  `docs/command-protocol.md`. They are from 12 December and partly out of date: the three things `PHASE4-HANDOFF.md`
  lists as "not built yet" (dragging, furniture sets, kitchen camera) are in the code.

**What his notes say is unfinished:** no running water, opening doors or floor-plan upload in the kitchen; real models
still wanted for the fridge, dishwasher, hoods, gas hob and sinks; kitchen voice never tried with real speech; the new
pages never checked on a real tablet.

## Problems found while reading

| What | Detail |
|---|---|
| "Show me the floor plan" changes the floor | In the kitchen it asks "Did you mean the kitchen layout or the floor?" In the bathroom his voice rules now hear "floor" and change the floor to beige marble. Before, it said it didn't understand. Tested. |
| "Black floor tiles" asks a question | It answers "Did you mean the wall tiles or the floor tiles?" although the floor was named. Tested. |
| Just "white" in the kitchen changes the lights | It sets daylight, not the doors or walls. Tested. |
| Undo skips arranging | Moving a unit or picking a furniture set can't be undone; only a layout change can. Undoing a layout change also loses how the units were arranged. |
| A shared "current room" in the voice code | It is a global variable set on each sentence. In our structure it should be passed in. |
| Licences | The kitchen uses Smeg models from BIM&CO, Kohler's CAD files for the taps, and free BlenderKit props (fruit bowl, bottles, basil). Their licences need checking before a client gets them. |
| Paths of his PC in the scripts | `ifc_to_obj.py` and `prep_props.py` look in folders on his PC, and `build_kitchen.py` expects `3d files/` next to the repo. |

## How it fits today's code

It can't be copied over. His version is still one server file and one HTML page per screen. On `main` the server is in
feature folders, the pages are React, messages are checked against `schema/`, and `plan.js` has changed since his copy
(its rules are now in `plan-core.js`). It would be rebuilt the way his earlier features were.

| His change | Where it would go |
|---|---|
| Kitchen units, `module`, `arrange` | New server feature(s), schemas in `schema/`, the room state |
| New items | `catalogue.json` and its schema, `set` and `choices` schemas, voice `vocabulary.ts` |
| Voice per room | `control-server/src/voice/intent/` |
| Phone and TV | `tablet/src/features/`, `phone/`, `tv/` |
| Moving the mirror, hook and vanity | `plan-core.js`, `plan.js`, `blender/export_room.py`, the server's `layout/` |
| Kitchen room, floor tiles in 3D | `blender/`; new steps in `unreal/Scripts/inhabit_level/`; a new C++ file for the room switch, and `CommandBusWallTile` for the splashbacks |
| Port fix | `package/start-inhabit.ps1`, and the same in `tools/start-demo.ps1` |

## To decide

1. **Can he send the missing files?** `blender/props/`, `blender/textures/P_*.jpg` and `3d files/` (Smeg and Kohler). The
   kitchen's 3D room can't be rebuilt as he had it without them. Also his `blender/room/room_shell.blend`, to confirm it is unchanged.
2. ~~Does the kitchen go in now?~~ Yes, after the bathroom changes (owner, 2026-12-20).
3. ~~Do we want the new phone look (strip, bigger cards)?~~ Yes (owner, 2026-12-20).

## How this was checked

- Compared every file of his source with his 8 December folder, and read the differences.
- Compiled his server and compared it with the build's; compared the build's pages and data files too.
- Ran his server tests in a separate copy: all pass (one needed the intro videos, which are not in the zip).
- Ran sample sentences through his voice rules.
- **Not done:** the build was not started, so how the kitchen looks and behaves on screen is unseen. His Blender scripts,
  level script and C++ were read, not run or compiled. Bundled programs (Node, Python, Whisper, Pixel Streaming,
  ffmpeg) were not compared.
