# Blender assets

Owner: 3D artist. Nothing to commit yet — waiting on client reference images and dimensioned
drawings (due 20 Nov per the brief). Kohler CAD references, once downloaded from Studio Kohler,
go in `E:\Projects\Inhabit\3d files\Kohler` (outside this repo — CAD source files are large and
license-restricted; only the exported, cleaned assets below belong in git, via Git LFS).

## Standards (see the team brief for the full spec)

- Scale: metric, 1 Blender unit = 1 metre; Z up, product faces +Y
- Pivots at the real mounting point, so variants swap in place
- Naming: `SM_Tap_A`, `M_Tile_Wall_Grey`, `T_Tile_Wall_Grey_BaseColor`
- Export: FBX per asset, applied transforms, one material slot per surface type
- Textures: PBR, 2K hardware / 4K tiles, separate normal + roughness maps

## Status

- [x] `room/room_shell.blend` — floor, 4 walls, false ceiling, built to the exact spec
      (3.048 x 2.438 x 3.658 m / 10x8x12 ft, false ceiling at 2.95 m placeholder height),
      plus 3 crude placeholder blockouts (`_PLACEHOLDER` suffix) standing in for the commode,
      washbasin and shower until the real Kohler models exist. Exported to
      `export/room_shell.fbx` for Unreal.
- [ ] False-ceiling height and design confirmed with client (currently a flat placeholder,
      not the real coffer/cove detail)
- [ ] 8 hardware models, built from Kohler CAD + client drawings — CAD folder
      (`E:\Projects\Inhabit\3d files\Kohler`) is still empty, nothing to model from yet
- [ ] Materials: PBR wall tile (2 colours), floor tile, chrome/ceramic fixture materials

## Layout

```
blender/
  room/room_shell.blend    # committed
  hardware/tap_a.blend, tap_b.blend, commode_a.blend, ...   # not started
  export/*.fbx              (git-ignored — regenerate, don't commit the output)
```
