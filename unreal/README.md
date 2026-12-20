# Unreal Engine project (UE 5.7)

`Inhabit.uproject` with two C++ modules: `Inhabit` (game module) and `CommandBusClient`
(listens to the control server). Plugins on: Variant Manager, Variant Manager Content,
Pixel Streaming 2. Builds from the command line without opening the editor:

```powershell
& "C:\Program Files\Epic Games\UE_5.7\Engine\Build\BatchFiles\Build.bat" InhabitEditor Win64 Development -Project="$PWD\Inhabit.uproject" -WaitMutex
```

The commands here assume the engine's default install folder. If it is elsewhere (`D:\EpicGames\UE_5.7`, say), use
that path; `tools/setup.ps1` and `tools/start-demo.ps1` read it from `UE_ROOT`.

Message format: `../docs/architecture/command-protocol.md` and `../schema/`.

## The listener (`Source/CommandBusClient/`)

| File | What |
| --- | --- |
| `CommandBusClient` | `UCommandBusClient` (the component) and `ACommandBusActor` (the actor the level script places): wires the rest together, eases the TV camera each frame |
| `CommandBusConnection` | The WebSocket to the control server, a retry every 2 s, and the `GET /state` backup on start |
| `CommandBusMessages` | Parsing: one C++ struct per message Unreal acts on (`set`, `camera`, `head`, `layout`, `moves`, `water`, `tap`, `angle`, `tile`, `state`), mirroring `schema/` |
| `CommandBusVariants` | `set`: switches the Variant Set named by the category to the variant named by the value |
| `CommandBusMoves` | `moves`: places the objects moved on the floor plan, by actor tag |
| `CommandBusView` | `camera`, `layout`'s camera entry and `head`: the TV camera's turn, spot and head movement (plain maths) |
| `CommandBusWallTile` | `tile`: the Tile studio's custom wall tile. Fetches the picture from the control server (`GET /tile-image?v=N`, once per version), makes it a texture and puts one dynamic instance of `M_Inhabit` (with the tile's size, grout and finish) on every wall piece; off, the walls get the chosen `walltile` variant back and the picture is let go |
| `CommandBusFrameRate` | The room's frame cap, set at start: 30 frames a second, or `-InhabitFps=N` (10 to 120). Uncapped, the room ran at 99% GPU and late frames smeared the lighting |
| `Tests/` | Automation tests for the parsing and the camera maths (see Test) |

## The level is built by a script

`Scripts/build_level.py` makes `/Game/Maps/Bathroom` (the startup map) from the Blender export.
Nothing in `Content/` is edited by hand: change the .blend or the script, then rebuild. It also writes
`../tablet/assets/lights.json` (where each light is, for the floor-plan code) and `../tablet/assets/lighting.json`
(the lighting schedule the phone shows: per mood, the lights' colour as hex and the lumens and lux of every kind of
light; design values worked out in `light_values.py`, `lighting_schedule()`).

The steps are in `Scripts/inhabit_level/`, run in order by `build.py`: `materials.py` (textures, the two
masters, an instance per material), `meshes.py` (the FBX's meshes and the hidden wall blocks), `lights.py`,
`scene.py` (TV camera, exposure, mirror, listener) and `variants.py`. The numbers and names they use are in
`material_values.py`, `light_values.py`, `variant_values.py` and `units.py`, which don't need the editor and
have unit tests (see Test).

```powershell
& "C:\Program Files\Epic Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor.exe" "$PWD\Inhabit.uproject" -ExecutePythonScript="$PWD\Scripts\build_level.py"
```

Close the editor first. The editor opens, builds the level (about 8 minutes with the water) and quits. The log line
`INHABIT_BUILD_OK meshes=... water=462 lights=...` says it finished and saved; the editor can then crash while it
quits ("the level editor is not started up yet", exit code 3) because it quits before its window has opened: that
happens after the save and doesn't affect the level. Before
building, export `../blender/export/room_shell.fbx` from `../blender/room/room_shell.blend` (see
`../blender/README.md`). It needs the full editor: the headless `-run=pythonscript` commandlet
crashes in UE 5.7.4's FBX importer.

What it builds:

| Part | What |
| --- | --- |
| Textures, materials | `/Game/Inhabit/Textures` from `../blender/textures`; one master `M_Inhabit` (plus `M_Inhabit_Glass`), an `MI_` instance per Blender material with the same values. `M_Inhabit`'s world-position tiling has the Tile studio's parameters: `AutoAxis` (the projection follows each face, so one material fits every wall piece), `TileW` / `TileH` (one repeat, cm; 120 for every built-in tile, as before), `GroutWidth` (mm; 0, none, for every built-in tile) and `GroutColor` |
| Meshes | `/Game/Inhabit/Meshes`, one actor per Blender object, all at the origin (vertices are in world space) |
| Water | The running water's baked frames (`../blender/bake_water.py`), in `/Game/Inhabit/Meshes/Water`: 3 shower heads x (24 start + 60 loop) and 10 tap-and-basin pairs x (6 + 15), 462 meshes, each placed hidden at the origin. They are **not** rebuilt: the build keeps that folder, imports `../blender/export/water.fbx` over it only when a new bake is there, and gives every frame this build's `MI_Water` / `MI_WaterFilm`. `CommandBusWater` shows one frame at a time, 30 a second, on one actor that stands where the shower head or tap stands |
| Lights | Blender's 12 lights as rect and spot lights, watts x 683 = lumens. Fixed exposure in the `PostProcess` volume (`EXPOSURE` in the script) |
| `Camera_TV` | Between the door and the middle of the room (1.05, 0.70 m, height 1.50 m), 100° lens, looking diagonally at the shower; the commode and the door are a short turn away. Fixed in place; turns and tilts (±30°) with the phone's sliders or by dragging on `/tv` (`camera` message, eased in `CommandBusClient::TickComponent`). Auto-activates for player 0 |
| `LVS_Bathroom` | Variant Sets `tap`, `commode`, `washbasin`, `showerhead` (`A`/`B` swap visibility; showerhead B has its own lower arm), `tapfinish`, `showerheadfinish`, `commodefinish`, `washbasinfinish` (swap the material on every model; the shower one also covers arms, mixer and drain), `commodelidfinish` (the separate lids of commodes D and E; D and E show their lid with them), `walltile` (`Beige`/`Grey` swap wall materials), `lighting` (`Warm`/`Daylight` set every light's intensity and colour, and the LED strip material) |
| `MirrorReflection` | Planar reflection on the mirror: a true mirror image (Lumen's reflection smeared and doubled it). Needs `r.AllowGlobalClipPlane` |
| `CommandBus` | `ACommandBusActor`: the listener. Finds the Variant Sets actor by itself, retries every 2 s until the control server is up |

Renderer (`Config/DefaultEngine.ini`): DX12 SM6, Lumen with hardware ray tracing, ray-traced
shadows (the long cove strips need area shadows), no baked lighting.

## Test

**Unit tests, no level needed.** The listener's parsing and camera maths (23 automation tests,
`Inhabit.CommandBus`: messages, moves, view, water timing, frame cap, shower head angle, wall tile), headless after a build:

```powershell
& "C:\Program Files\Epic Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "$PWD\Inhabit.uproject" -ExecCmds="Automation RunTests Inhabit.CommandBus;Quit" -nullrhi -unattended -nosplash
```

Exit code 0 when all pass; each result is a `Test Completed. Result={...}` line. The level script's
tables (Variant Sets against `catalogue.json`, `lights.json` against the light positions, `lighting.json` against
the moods and the catalogue's colours, the textures)
are tested with the Python tools: `uv run tools/run_python_tests.py` from the repo root.

**By hand.** Start the control server (`cd ../control-server; npm start`), then launch the game:

```powershell
& "C:\Program Files\Epic Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor.exe" "$PWD\Inhabit.uproject" -game -windowed -ResX=1600 -ResY=900
```

Open http://localhost:8787; tapping an option or saying "change the tap" flips the Variant Set.

## Pixel Streaming

`../tools/start-demo.ps1` runs it all (see the top-level README). The pieces:

- **Signalling server + player page:** the engine's `PixelStreaming2/Resources/WebServers`, copied
  to `../tools/bin/ps-web` and built by `../tools/setup.ps1`. Runs on the system Node 24; the
  engine's own `start.bat` is skipped because it downloads a private Node and asks an online
  service for the public IP. Player page on port 8080 (or the next free port if 8080 is taken;
  `start-demo.ps1` prints it), Unreal connects on 8888.
- **Unreal:** `-game -RenderOffscreen -PixelStreamingConnectionURL=ws://localhost:8888`
  (`-PixelStreamingURL` still works but is the legacy name). Uncooked for now; package the game
  before the showroom.

On the showroom network, other devices open `http://<PC's IP>:8080` (or the port
`start-demo.ps1` printed). That works on one LAN
without a TURN server; across the internet it needs TURN (not set up).

`Binaries/`, `Intermediate/`, `Saved/` are git-ignored. `*.uasset` and `*.umap` go through Git LFS.
