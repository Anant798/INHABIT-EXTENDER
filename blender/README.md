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

## Planned layout

```
blender/
  room/room_shell.blend
  hardware/tap_a.blend, tap_b.blend, commode_a.blend, ...
  export/*.fbx            (git-ignored — regenerate, don't commit the output)
```
