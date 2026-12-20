# The teammate's code, December 2026 (reference only)

What he built from 8 to 19 December 2026, for rebuilding it in today's structure
([plan](../../plans/2026-12-kitchen-and-bathroom.md), [list of changes](../../plans/2026-12-teammate-changes.md)).
Nothing here is built, imported or tested. It is removed in the plan's last phase.

- `new/`: files he added, whole. `.txt` is added to the name so that no linter or formatter checks them.
- `changed/`: files he changed, as diffs against his own version of 8 December. That version is already rebuilt on `main`,
  so a diff shows exactly what is new. Its line numbers are his files', not ours.

| His file | What it is | Phase |
|---|---|---|
| `changed/start-inhabit.ps1.diff` | Free port for the picture server | P2 |
| `changed/export_room.py.diff` | Mirror and towel hook on the floor plan | P3 |
| `changed/build_level.py.diff` | Floor tiles (P3); the kitchen's level (P14) | P3, P14 |
| `changed/catalogue.json.diff` | `floortile` (P4) and the 15 kitchen items (P8) | P4, P8 |
| `changed/intent.ts.diff`, `changed/intent.test.ts.diff` | Voice: floor tiles (P4), the kitchen and switching rooms (P9) | P4, P9 |
| `changed/plan.js.diff`, `changed/plan.css.diff`, `changed/plan.test.ts.diff` | Things that change wall. Our plan rules are in `tablet/assets/plan-core.js` | P4, P5 |
| `changed/index.html.diff` | Phone: the strip and new look (P6), the kitchen (P12) | P6, P12 |
| `changed/server.ts.diff`, `changed/test.ts.diff`, `changed/command-protocol.md.diff` | Rooms (P8), arranging the kitchen (P10) | P8, P10 |
| `new/kitchen.ts.txt`, `new/kitchen.test.ts.txt` | The kitchen's units and slots; tests of rooms, voice and units | P8, P9, P10 |
| `new/kitchenplan.js.txt` | The kitchen's floor plan drawing | P11 |
| `changed/tv.html.diff` | TV page: follows the room, kitchen plan | P11 |
| `new/build_kitchen.py.txt` and the other `.py.txt` files | Kitchen models, pictures, props, the IFC converter | P13 |
| `changed/CommandBusClient.cpp.diff`, `changed/CommandBusClient.h.diff` | Showing one room and hiding the other | P14 |

Not here: his pictures, `kitchen.json` and `lighting-kitchen.json` are already in `tablet/assets/`.
