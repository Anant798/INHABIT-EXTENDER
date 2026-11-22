# Unreal Engine project (UE 5.7)

`Inhabit.uproject` with two C++ modules: `Inhabit` (game module) and `CommandBusClient`
(listens to the control server). Plugins on: Variant Manager, Variant Manager Content,
Pixel Streaming 2. Builds from the command line without opening the editor:

```powershell
& "C:\Program Files\Epic Games\UE_5.7\Engine\Build\BatchFiles\Build.bat" InhabitEditor Win64 Development -Project="$PWD\Inhabit.uproject" -WaitMutex
```

Message format: `../docs/command-protocol.md`.

## Still to do in the editor

1. **Level:** import `../blender/export/room_shell.fbx` (re-export from
   `../blender/room/room_shell.blend` when the 3D artist updates it). It holds the room and
   both options of all eight Kohler fixtures, already in place (see `../blender/README.md`).
2. **Variant Sets:** add one Level Variant Sets actor. One Variant Set per category, named
   exactly `tap`, `commode`, `washbasin`, `showerhead`, `walltile`, `lighting`. Inside each,
   one Variant per value: `A`/`B`, `Grey`/`Beige`, `Warm`/`Daylight`. Each captures the
   mesh, material or light change for that option.
3. **Listener:** add a `CommandBusClient` component to a persistent actor (GameMode or a
   `BP_CommandBusManager`), set `VariantSets` to the actor from step 2, leave `ServerUrl` as
   `ws://localhost:8787`.
4. **Test:** start the control server (`cd ../control-server; npm start`), open
   http://localhost:8787, press Play. Tapping an option or saying "change the tap" should flip
   the Variant Set.
5. **Camera:** match the Blender `Camera` (the TV view): x 1.52, y -1.75, z 1.45 m, 21 mm,
   looking north, with the south wall hidden from it. See `../blender/renders/`.
6. **Lighting:** Lumen. Warm and Daylight must differ as much as the Blender renders do; the
   light values per state are in the `inhabit_variants.py` text block in the .blend.
7. **Pixel Streaming:** the signalling server ships with the engine at
   `Engine/Plugins/Media/PixelStreaming2/Resources/WebServers/SignallingWebServer`
   (`platform_scripts/cmd/start.bat`). It pins Node 22.14 and its scripts pause for a key
   press, so run it by hand in its own terminal. Launch the packaged game with
   `-PixelStreamingURL=ws://localhost:8888 -RenderOffscreen`.

`Binaries/`, `Intermediate/`, `Saved/` are git-ignored. Before the first big import, run
`git lfs track "*.uasset" "*.umap"` so binary assets go through Git LFS.
