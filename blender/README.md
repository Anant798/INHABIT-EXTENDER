# Blender scene

`room/room_shell.blend` is the whole bathroom: the 10 x 8 x 12 ft room (3.048 x 2.438 x 3.658 m)
and the eight Kohler fixtures, both options of each. Export it to `export/room_shell.fbx`
(git-ignored) for Unreal: File > Export > FBX, Apply Scale "FBX All".

## Fixtures (collection `Fixtures`)

Option A is visible, option B hidden; Unreal's Variant Sets switch them.

| Object | Kohler model | Placed |
| --- | --- | --- |
| `SM_Tap_A` | Purist K-14404-4A tall single-handle faucet | Counter, behind the basin |
| `SM_Tap_B` | Purist K-T14414-4 wall-mount faucet trim | East wall, 1.15 m |
| `SM_Commode_A` | Veil K-6299 wall-hung compact elongated | West wall, rim 430 mm |
| `SM_Commode_B` | Veil K-6300 hidden-cord wall-hung | West wall, rim 430 mm |
| `SM_Washbasin_A` | Veil K-20704 21 in oval vessel | Counter, east wall |
| `SM_Washbasin_B` | Veil K-20703 16 in round vessel | Counter, east wall |
| `SM_Showerhead_A` | Purist K-939-G single-function showerhead | On the arm |
| `SM_Showerhead_B` | Purist K-23219-G 2-in-1 shower combo | On the arm |
| `SM_ShowerArm` | Purist K-933 shower arm and flange (shared) | North wall, flange at 2.03 m |
| `SM_Vanity_Counter` | Placeholder slab, 1000 x 550 mm, top 720 mm | East wall |

Known clash: **Tap A with Basin B.** The deck tap's spout (~960 mm) sits below the tall
vessel's rim (1,103 mm). Every other pairing works. Needs a client decision.

## Where the models come from

Kohler CAD library (`https://techcomm.kohler.com/techcomm/cad/<model>.obj`), downloaded to
`E:\Projects\Inhabit\3d files\Kohler\<item>\<A|B>_K-<model>\` with the .3ds, .skp and 2D
.dwg/.dxf drawings. They stay outside git (Kohler's files, 126 MB).
The OBJs are in inches with mixed axes. To re-import one: File > Import > Wavefront OBJ with
Forward Y, Up Z, scale 0.0254, then rotate X 90° for K-6300 and K-20704, and X 90° then Z -90°
for K-14404-4A. All the others need no rotation. Then set the pivot as below.

## Conventions

- 1 unit = 1 m, Z up. Each fixture's back is at local +Y and its front faces -Y.
- Pivot at the real mounting point: back-face centre for wall items, base centre for deck items.
- Materials: `M_Chrome` (metal 1.0, roughness 0.08), `M_Ceramic_White` (roughness 0.15).

## Still to do

- [ ] False-ceiling design and height with the client (flat placeholder at 2.95 m)
- [ ] Wall tile materials (grey, beige) and floor tile, 4K tileable PBR
- [ ] Real vanity counter design
- [ ] Shower glass and mirror, if the client wants them
