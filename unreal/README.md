# Unreal Engine project

Owner: Unreal developer. Not scaffolded yet — create the UE5 project here with:

- [ ] Level Variant Sets for each of: tap, commode, washbasin, showerhead, walltile, lighting
- [ ] First-person pawn, yaw clamped to the side walls, pitch locked at 0
- [ ] Lumen lighting, two presets (Warm ~3000K, Daylight ~5000K)
- [ ] A WebSocket client plugin (e.g. the built-in `WebSockets` module) connecting to
      `ws://localhost:8787`, applying every `{"type":"set",...}` message to the matching
      Variant Set, and requesting `GET /state` on startup to sync

Once the UE5 project exists, `.uproject`, `Content/`, `Config/`, `Source/` are committed;
`Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/` stay git-ignored (see `.gitignore`).
Large `.uasset`/`.umap` files should go through Git LFS — run
`git lfs track "*.uasset" "*.umap"` before the first import.
