# Unreal Engine project

Owner: Unreal developer. The C++ that talks to the command bus is written and in
`Source/CommandBusClient/` — drop it into the project once it exists. I don't have an
Unreal Editor MCP connection in this session (unlike Blender), so the in-editor steps below
are still manual.

## 1. Create the project (in-editor, one time)

- New UE5 project, **C++** (not Blueprint-only — `CommandBusClient` needs a C++ target),
  Games > Blank, with Starter Content off.
- Project Settings > Plugins: enable **WebSockets**, **HTTP**, **Variant Manager**.
- Copy `Source/CommandBusClient/` into the new project's `Source/` folder, alongside the
  project's own module. Add `"CommandBusClient"` to the project's `.uproject` Modules list
  and to the main module's `Build.cs` `PublicDependencyModuleNames` (or just compile it as
  its own module — the `.Build.cs` here already declares it as one).
- Generate project files and build once to confirm it compiles.

## 2. Import the room

- Import `../blender/export/room_shell.fbx` (regenerate it from `blender/room/room_shell.blend`
  any time the 3D artist updates the scene).
- Replace the `_PLACEHOLDER` blockout meshes with the real Kohler models once they're exported
  from Blender.

## 3. Variant Sets

Create a `LevelVariantSetsActor` in the level with one **Variant Set per category**, named
*exactly* `tap`, `commode`, `washbasin`, `showerhead`, `walltile`, `lighting` (lowercase,
matching `voice/phrases.json` and the tablet page) — `CommandBusClient` switches by that
name. Inside each, one **Variant per option** (`A`, `B`, or `Grey`/`Beige`, `Warm`/`Daylight`),
each capturing the property change that swaps the mesh/material/light preset.

## 4. Wire up CommandBusClient

- Add a `UCommandBusClient` component to a persistent actor (the GameMode or a dedicated
  `BP_CommandBusManager`).
- Set `VariantSets` to the `LevelVariantSetsActor` from step 3.
- Set `ServerUrl` (default `ws://localhost:8787` — change the host once this runs on the
  showroom PC with the command bus).
- Play in Editor with `command-bus` running (`npm start`) and the tablet page open — clicking
  an option should flip the matching Variant Set.

## 5. The rest, per the brief

- [ ] First-person pawn, yaw clamped to the side walls, pitch locked at 0
- [ ] Lumen lighting, two presets (Warm ~3000K, Daylight ~5000K) as part of the `lighting`
      Variant Set
- [ ] Package a Windows build, confirm 60 fps at 1440p on the target PC (RTX 4070, 16 GB RAM)

Large `.uasset`/`.umap` files should go through Git LFS — run `git lfs track "*.uasset"
"*.umap"` before the first import. `Binaries/`, `Intermediate/`, `Saved/`,
`DerivedDataCache/` stay git-ignored (see `.gitignore`).
