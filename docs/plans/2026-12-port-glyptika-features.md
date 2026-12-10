# Plan: rebuild the Glyptika features on the new structure

| | |
|---|---|
| **Started** | 2026-12-09 |
| **Goal** | Rebuild the features made on the Glyptika PC from 3 to 8 December 2026 (commits `02314c9` to `05f1281`, never pushed) on today's `main`, in the modular structure, with schemas and tests. Visitors should see the same features his build had. |
| **Source** | His folder, unzipped **outside this repo** at `D:\Inhabit-glyptika-2026-12-08\` (read-only reference). The zip has **no `.git` folder**, so there are no commits, only the final files: compare them with this repo at `26ea584` (his base). Summary of his changes: `CHANGES-2026-12-03-to-12-08.md` (his notes, not committed). |
| **Rules** | `CLAUDE.md` and `docs/rules/engineering-rules.md` |
| **Architecture** | `docs/architecture/overview.md`, `docs/architecture/command-protocol.md` |

## Why rebuild instead of merge

His commits start at `26ea584`. Since then `main` has had 104 commits touching 341 files: the pages are now React,
the server is in feature folders, the level script is split into steps, and the C++ client is split into files. Almost
none of his code changes apply as they are. So we read what he built and write it again in the new structure.
His **binary files** (Blender scene, mockup images, thumbnails, the baked water) can't be rewritten, so they are copied
from the zip.

## How we work

- **One phase per branch and PR** (`feat/…` or `fix/…`), Conventional Commits, `npm run check` (server and tablet),
  Ruff and the Python tests green before each commit. The owner reviews and merges. Phase 1 is docs only and goes
  straight to `main`.
- **Same behaviour as his build** unless the owner decides otherwise (see Open questions). Where his code and his notes
  disagree, his code wins. Write down any difference in **Decisions**.
- **New messages are additive:** a schema file for each one in `schema/<feature>/`, regenerate the types
  (`npm run schema:types`), add C++ parsing in `CommandBusMessages` and tests, and document it in `command-protocol.md`.
  Old clients keep working.
- **Generated files are regenerated, never copied or hand-edited:** `unreal/Content/`, `tablet/assets/model3d.js`,
  `plan.json`, `control-server/src/generated/`. The one exception is the water meshes, which are copied from his zip
  (see Decisions).
- **One phase per chat.** At the end of a phase: run the checks, update the progress table and the **Handoff**, report
  what changed, the numbers and what wasn't checked. Then stop.

## Starting a phase

1. Read `CLAUDE.md`, the rules, this plan (decisions, open questions, handoff) and the phase's section in
   `CHANGES-2026-12-03-to-12-08.md`.
2. Read his real changes for that feature by comparing his files with his base, for example
   `git diff --no-index <(git show 26ea584:control-server/src/voice.ts) D:/Inhabit-glyptika-2026-12-08/control-server/src/voice.ts`
   (bash), or `git show 26ea584:<path>` next to his file. All his commits are combined in his files, so use the CHANGES
   notes to tell the features apart.
3. Tell the owner what the phase will deliver (folders, messages, screens) and what it won't touch.
4. `git switch main && git pull`, then create the branch. Mark the phase *In progress*.
5. Build it, test it, verify it in the running demo where the table below says so, then report and stop.

## Phase 0: get his work (owner)

- [x] Friend zipped his repo folder, and it is unzipped at `D:\Inhabit-glyptika-2026-12-08\` (2026-12-09).
- [x] Checked present: `docs/mockups/` (`presets.json` and 13 images), `docs/how-inhabit-works.html`,
      `blender/room/room_shell.blend`, `add_commodes.py`, `thumb_commodes.py`, `bake_water.py`,
      `control-server/src/tile.test.ts`, and the water meshes in `unreal/Content/Inhabit/Meshes/Water/`:
      252 shower (`SM_Water_{A,B,C}`, 24 start and 60 loop frames each) and 210 tap (`SM_TapWater_<tap>_<basin>`,
      10 pairs, 6 start and 15 loop frames each), with no missing frames.
- [x] Not in the zip: `.git` (no commit history), `blender/export/water.fbx` (only needed to re-bake), `node_modules`.
- [ ] We can't tell whether he had changes he never committed. Ask him if anything after `05f1281` was left
      uncommitted. His files may include them.
- [ ] Friend may now delete his folder and `git clone` the repo again (his zip is the backup).

## Phases

Order: small and low-risk first. The shower angle needs the water. The mockups card comes last because the presets set
things that earlier phases add.

### 1. Docs: mockups and overview (straight to `main`)
- Copy `docs/mockups/` (`presets.json` and the 13 images) from the zip.
- `docs/how-inhabit-works.html` and `.pdf`: copy, then correct whatever no longer matches the code (React pages,
  feature folders). Add both to `docs/README.md`.

### 2. `feat/voice-input`: faster, cleaner audio input
- `control-server/src/voice/speech/`: Whisper runs greedy (`-bs 1 -bo 1 -nf -sns -nth 0.5`), with those values in
  config. Drop phantom results ("you", "Thank you.") that Whisper makes up from silence. This is a pure rule with its own tests.
- `voice/intent/`: `addressed(text, pending, engaged)`. For `ENGAGED_MS` (12 s) after a reply, a short sentence that
  names a catalogue item counts as a request without "Inhabit". Chat words still don't. Port his
  `intent.test.ts` cases.
- Accept the `X-Listen: direct` header on `POST /voice` (optional, so old phones still work). Add it to the request
  schema and the docs.
- Phone (`tablet/src/features/voice`): a sentence ends after 600 ms of quiet (was 900), quiet voices are boosted
  before sending, and tapping the mic sends the next 10 s straight to the system.
- Check: unit tests, then **real speech on a real phone** (his build never checked this).

### 3. `feat/water`: baked shower and tap water, flush
- Copy his 462 water meshes (`unreal/Content/Inhabit/Meshes/Water/`) from the zip. Port `blender/bake_water.py`
  (with his thinner streaks) so they can be re-baked later.
- Messages `water`, `tap`, `flush`: schemas in `schema/fixtures/`, a `fixtures/` feature in the server (routes →
  controller → service → rules), added to the room state and snapshot if his server kept it there.
- Unreal: a new `CommandBusWater.cpp/.h`, one actor that plays the flipbook by swapping meshes and follows the
  fitting. A new level step `inhabit_level/water.py` imports the meshes.
- Phone: the controls he had.
- Check: in the running room, shower and each tap on and off, flush, water following a fitting change.

### 4. `fix/stream-link-drop`: streaming survives link drops, 30 fps cap
- AV1 and the watchdog in `package/start-inhabit.ps1`, plus his `tools/start-demo.ps1` change.
- His `tv.html` rework (about 100 lines), rebuilt in `tablet/src/tv` and `features/stream`.
- 30 fps cap in the packaged game, set the same way he set it.
- Check: pull the network and restore it, and the TV recovers. Then the **20-minute soak test** (never run).

### 5. `feat/shower-angle`: tilt and swivel the shower head
- Message `angle` (tilt and swivel, each limited to ±30°): schema, server rule and state.
- Unreal: rotate the head about the arm tip, and the water follows. Known limit: the floor splash turns too.
- Phone: two sliders.

### 6. `feat/commodes-d-e`: two new commodes with separate lids
- `blender/add_commodes.py`, `thumb_commodes.py`, and `room/room_shell.blend` taken from the zip. Then rerun the
  exports: models, thumbnails, `plan.json`, `model3d.js` (from `tools/viewer3d/`).
- `catalogue.json`: commodes D and E, and the category `commodelidfinish` (voice words "lid", "seat", "cover").
- Intent: five commodes. Level script variants for D, E and the lid material.
- 3D viewer: lid in its own material.
- Check: the lid colour in the phone's 3D viewer (never checked).

### 7. `feat/lighting-schedule`: exact light colours, lumens and lux table
- Catalogue lighting entries carry the hex colours (Warm `#FFE5C5`, Daylight `#FFFCF8`, Evening `#FFDDB8`,
  Night `#FFCEA6`). The level script uses them.
- The level script writes `tablet/assets/lighting.json` (lumens and lux for each light and mood). This is a pure
  calculation in `light_values.py` with Python tests. Keep it separate from the existing `lights.json`.
- Phone: the table.

### 8. `feat/tile-studio`: a custom tile picture on the walls
- Server: `POST`/`GET /tile-image` (PNG or JPEG, 10 MB limit), message `tile` and its schema (replaces his
  `parseTile`). Choosing a catalogue wall tile clears the custom tile. Port his `tile.test.ts`.
- Level script `materials.py`: `M_Inhabit` gets `AutoAxis`, `TileW`, `TileH`, `GroutWidth`, `GroutColor`.
- Unreal: fetch the picture over HTTP (from the local server only), then build a dynamic material on all the wall
  pieces.
- Phone: file picker downscaled to 1024 px, roughness, luster, brightness, tile size in mm, grout width and colour.
  Reuse `features/upload` where it fits.

### 9. `feat/mockups-card`: four one-tap designs
- The four presets (Calacatta Ivory, Noir & Gold, Emerald Retreat, Grey Spa) served by the catalogue feature, not
  embedded in the page. Each button sends that design's `set` messages, the same way his did.
- Phone: a "Mockups" card with buttons Mockup 1 to 4.

## Verification per phase

| Phase | Tests | In the running demo |
|---|---|---|
| 1 | — | Links open |
| 2 | Server unit (speech filter, `addressed`), Vitest (mic) | Real speech on a phone |
| 3 | Schema, service, C++ message tests | Water on, off, flush, follows the fitting |
| 4 | Vitest (TV) | Link drop and recovery, 20-minute soak test |
| 5 | Schema, rule (limits), C++ | Sliders move the head and the water |
| 6 | Catalogue, intent, Python variant tables | D and E in the room and in the 3D viewer, lid colour |
| 7 | Python (`light_values`), Vitest (table) | Colours in the room, table on the phone |
| 8 | `tile` schema and rules, upload limits, C++ | Upload a picture, it shows on the walls, a catalogue tile clears it |
| 9 | Vitest (card sends the right messages) | Each mockup sets the room |

## Open questions (the owner answers before the phase starts)

None yet. The first five were answered on 2026-12-09 (see Decisions).

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-09 | Rebuild on `main` from his zip, not merge or rebase | 104 commits and 341 files have changed since his base. A merge would conflict almost everywhere. |
| 2026-12-09 | (owner) Each feature is rebuilt **exactly as he built it**; improvements come later as follow-ups | Same behaviour as the build that was checked live |
| 2026-12-09 | (owner) Phase 3: **copy his 462 water `.uasset` files** from the zip instead of re-baking. This is the one exception to "generated files are regenerated". `bake_water.py` is still ported, so the water can be re-baked later | His bake was checked live; no `water.fbx` in the zip, and a re-bake needs Blender time for no visible gain |
| 2026-12-09 | (owner) Phase 6: commodes D and E are **shown to visitors** although they are concept shapes with no SKU | As his build did |
| 2026-12-09 | (owner) Phase 7: the lumens and lux table is **labelled as design values** on the phone | They are not a real fixture schedule |
| 2026-12-09 | (owner) Phase 8: the uploaded tile picture is kept **in memory only**, so it's gone on restart and at end of session | Simplest, and nothing a visitor uploads stays on disk |
| 2026-12-09 | Phase 2: the greedy Whisper flags (`-bs 1 -bo 1 -nf -sns`) are fixed in `voice/speech/speech.ts`; only the "no speech" threshold is a setting (`WHISPER_NO_SPEECH_THOLD`, 0 to 1, default 0.5, in `core/config.ts` and `.env.example`). The start-up warm-up keeps the old flags, as his did | The flags are the decoding method; the threshold is the one value worth tuning per room |
| 2026-12-09 | Phase 2: phantom results and noise marks are removed by a pure `cleanTranscript()` in `voice/speech/transcript.ts` (his `PHANTOM` pattern unchanged) | A rule with its own tests, apart from the process calls |
| 2026-12-09 | Phase 2: `X-Listen` is a header, so it has no field in `voice/request.schema.json` (that schema is the JSON body); it is described there and in `command-protocol.md`. On the server `direct` is answered like no header, which is what his server did (only `ambient` was checked) | Headers aren't part of the body contract; same behaviour as his build |
| 2026-12-09 | Phase 2: "engaged" counts from the last answered sentence of that phone session (typed or spoken), as his `dialogues` time did. On the phone, whether a stretch is direct is decided when it is sent, as his was (a stretch queued behind a slow answer may go out after the 10 s and so as ambient) | Same behaviour as his build |
| 2026-12-09 | Phase 1: `how-inhabit-works.html` keeps his layout and text; only facts that changed were corrected (React pages, feature folders, file names, line counts, test counts, Whisper fallback, added a message-contract row and the server and page libraries). The PDF is printed from the HTML with Edge headless (`msedge --headless --no-pdf-header-footer --print-to-pdf=...`) | The code is the source of truth; the PDF must match the HTML |
| 2026-12-10 | Phase 3: `water` and `tap` are **required** fields of the `state` message (the server always sends them, as his did). Old readers ignore extra fields; the pages treat a state without them as off | One shape, as `headtrack` |
| 2026-12-10 | Phase 3: the TV page gets his Shower / Tap / Flush buttons (keys W / T / L, 3D only) and his Web Audio sounds, not only the phone pills | His build had them there; the sound has to come from the room's speakers |
| 2026-12-10 | Phase 3: `build.clear()` deletes `/Game/Inhabit` asset by asset and keeps `Meshes/Water`; `water.py` loads the frames (or imports `blender/export/water.fbx` when a new bake is there) and sets `MI_Water` / `MI_WaterFilm` by slot name every build | The copied frames are the one exception to "generated is regenerated" and must survive a rebuild; their materials are rebuilt each time |
| 2026-12-10 | Phase 3: the level's actor index moved out of `FCommandBusMover` into `CommandBusActors`, shared by the moves and the water; the water's frame timing is a pure `FCommandBusFlipbook` with tests | His code had one `FindActor` in the client; today's client is split into files |
| 2026-12-10 | Phase 3: a missing water frame is logged once, not every frame (his logged it on every tick) | Same behaviour otherwise; a log flood helps nobody |
| 2026-12-10 | Phase 3: `bake_water.py` ported with Ruff's style; the tap's frame function became a top-level `tap_frame(..., stream)` (Ruff B023). Same random numbers in the same order | Behaviour unchanged; a test bake made all 462 frames |
| 2026-12-10 | (owner) Phase 4: **AV1 where the card can encode it.** Both start scripts ask Unreal for AV1, as his did; a card without AV1 (this PC's Quadro P6000) makes Unreal fall back to VP8 by itself (`Falling back to VP8 software video encoding`), so no detection code is needed. `start-demo.ps1` gets `-Codec AV1\|H264\|VP8` (default AV1); `-Dx11` is now only needed with `-Codec H264` on Pascal | Tested here: AV1 asked for, VP8 used, picture fine on Direct3D 12 and memory flat while watched (it leaked ~1.5 GB a minute with H.264) |
| 2026-12-10 | Phase 4: the TV's stall check counts the video's **decoded frames** (`getVideoPlaybackQuality().totalVideoFrames`), not its `currentTime` as his did. Same rule otherwise: checked every 10 s, reloaded after 3 still checks (30 s) | Tested here: with the room killed, a live WebRTC video's `currentTime` keeps running, so his check never fired and the TV stayed on "Disconnected. Click to restart."; with frames it recovered by itself |
| 2026-12-10 | Phase 4: the 30 fps cap is set in the C++ client's `BeginPlay` (so it also applies to `start-demo.ps1`'s editor `-game`), read by a pure `FCommandBusFrameRate::FromCommandLine` with a test; `-InhabitFps=N`, 10 to 120 | His code; `t.MaxFPS` on the command line is overridden by the game's user settings |
| 2026-12-10 | Phase 4: the watchdog stays in `package/start-inhabit.ps1` only (not `start-demo.ps1`), unchanged | As his build |
| 2026-12-10 | Phase 5: `angle` belongs to the `fixtures/` feature (schema `schema/fixtures/angle.schema.json`, pure rule `fixtures/angle.ts`). It is a **required** field of `state` (his server sent it only when not straight); end-session sends it before water and tap, as his did | One shape, as `water` and `tap`; old readers ignore it, the pages treat a state without it as straight |
| 2026-12-10 | Phase 5: the out-of-range rule is his: any number is accepted and kept to ±30, rounded to 0.1; a missing or non-number angle is refused (`bad_command`) | Same behaviour as his `parseAngle` |
| 2026-12-10 | Phase 5: Unreal: `CommandBusShowerHead` (his `Pose()`, his pivots and rotation order) with the maths as a pure `CommandBusAimedHead()` under test; `FCommandBusActors` keeps where a move put each actor (his `Placed`), and the heads are aimed again after every `moves` | Today's client is split into files; the angle and a plan move must compose, as his did |
| 2026-12-10 | Phase 5: the phone's sliders sit under the shower head's card through a new `extras` slot of `CatalogueCards`, so the catalogue doesn't import the fixtures feature; the 40 ms send delay and his labels are unchanged, his `ANGLE_SIGN` (+1) is dropped | Features import each other only through their front door, and one way |
| 2026-12-10 | Phase 6: his `room_shell.blend` copied (main's was still his base); `add_commodes.py` and `thumb_commodes.py` ported with Ruff's style (his unused `WALL_X` dropped). The port run on main's old .blend gives his four meshes vertex for vertex, and the re-export gives his `plan.json` and his D / E models (only the exporter's version string differs) | Proof the port and the copied .blend agree |
| 2026-12-10 | Phase 6: only the new files from the re-export are committed (`model-commode-D/E.glb`, `thumb-commode-D/E.png`, `plan.json`); the other 13 models came out identical apart from the exporter's version string (Blender 5.3 here, 5.2 his) and are left as they were | A version string is not a change |
| 2026-12-10 | Phase 6: `commodelidfinish` is a new item everywhere an item is listed (catalogue and its schema, `set`, `choices`, the server's `CATEGORIES`, the level's tables); appended last in `catalogue.json`, after `commodefinish` in the item order, as his. His lighting hex colours, also in his `catalogue.json`, wait for phase 7 | Additive: old screens ignore an item they don't know; the C++ client switches Variant Sets by name, so it needs no change |
| 2026-12-10 | Phase 6: voice as his: "lid", "lids", "seat", "cover" name the lid; D and E have his words; "5 / five / fifth" is E and 6 to 9 say "only has five options". A bare "black" now belongs to six items, so it still asks which | Same behaviour as his build |
| 2026-12-10 | Phase 6: which models have a lid is his rule, the catalogue's `mount` text containing "lid" (`hasLid()` in `features/catalogue/fittings.ts`), on fittings that declare a lid item (`Fitting.lid`, the commode only). The card's note names the models from the catalogue ("commodes 4 and 5") instead of his fixed text; same words | Same behaviour; content stays in the catalogue |
| 2026-12-10 | Phase 6: the 3D viewer always passes a lid finish (`ShowOptions.lid`, `ModelView.finish(name, lid)`), the base's finish when the model has no lid of its own, as his page did; `model3d.js` rebuilt with three 0.187 and esbuild in a scratch folder (the build from the old source gave today's file byte for byte; the new one is byte for byte his) | His code; generated files are regenerated |
| 2026-12-10 | Phase 7: the catalogue's lighting moods get his `hex` and his `swatch` (set to the same colour), as his `catalogue.json`. The colours come **from** the lights (each mood's linear colour in `STATES`, as sRGB), so the level script doesn't read the catalogue (the plan's "the level script uses them" was not what his did); a Python and a server test check that the catalogue's `hex` and `lighting.json`'s agree | His code; one source for the light colour (the level), the catalogue's copy checked against it |
| 2026-12-10 | Phase 7: the schedule is a pure `lighting_schedule()` (with `srgb_hex()`, his `srgb()` without `unreal.Color`) in `light_values.py`, his constants and light groups unchanged; `lights.write_lighting_schedule()` writes it in the build, after `lights.json`. Its output is his `lighting.json` byte for byte | A pure calculation with tests, apart from the editor |
| 2026-12-10 | Phase 7: `lighting.json` stays a static asset with a schema (`schema/catalogue/lighting.schema.json`, type `LightingSchedule`); the phone asks for it at start next to the catalogue (`fetchLighting()`). If it can't be had the chips still show the colour and there is no table, and no message, as his page (`.catch(() => {})`) | It is extra detail on a card that works without it |
| 2026-12-10 | Phase 7: the rebuild's only new output is `lighting.json`, so only it is committed; the rest of `Content/` the rebuild rewrote was restored (no level change: lights, colours and materials are untouched) | A rewritten asset with nothing changed is not a change |
| 2026-12-10 | Phase 8: the custom tile is its own server feature, `tile/` (schemas `schema/tile/tile.schema.json`, both ways, and `upload.schema.json`), not part of `room/`: it listens to the room's `changed` (a `walltile` chosen or undone turns it off, told only if it was on, as his `clearTile`) and `session-ended`. `tile` is a **required** field of `state` (his sent it only when on); end-session sends it after `angle`, `water`, `tap` (his: between `angle` and `water`) | One shape, as `water`, `tap` and `angle`; old readers ignore it. The order of the end-session messages is the listeners' order in `app.ts` |
| 2026-12-10 | Phase 8: his `parseTile` limits are in the schema (`w`, `h` 20–2400, `grout` 0–30, `roughness` and `luster` 0–1, `brightness` 0.2–2, `groutColor` `#rrggbb`), the defaults in a pure `tileLook()`, refused `bad_command`; on with no picture is refused by the service. One difference: `on:false` with an out-of-range number is now refused too (his ignored the numbers when off) | One schema shape for the message; the phone never sends numbers with off |
| 2026-12-10 | Phase 8: **end-session also forgets the picture** (`GET /tile-image` 404 again; his kept it until a restart), as the owner decided on 2026-12-09; versions keep counting within a server run. The phone's studio starts afresh on `session-ended` | Owner decision: nothing a visitor uploads stays |
| 2026-12-10 | Phase 8: `POST /tile-image` is a new route, so its errors are `{message, code, details}` (rules §5) with his sentences as `message` (his were `{"error": ...}`); the 413 is cut off mid-upload like the other uploads' (`readBody`), so its reply may not arrive. The bytes check (PNG signature, JPEG `FF D8`, 100 bytes at least) is his, a pure `isPicture()` | The rules' shape for new routes; the phone shows `message` |
| 2026-12-10 | Phase 8: Unreal `CommandBusWallTile` (his `ApplyTile` / `ApplyTileLook`), the maths in pure `CommandBusTileLook()`, `CommandBusTileUrl()` and `CommandBusTileWalls()` under test. Two differences: off also **lets the picture go** (his kept it: after a server restart versions start at 1 again and his cache would show the old picture under the new one's version), and the `state`'s tile is applied **after** its choices (a catalogue tile from the choices would cover a picture already fetched) | Same look and behaviour otherwise; both fix a wrong picture on the walls |
| 2026-12-10 | Phase 8: `materials.py`: his `M_Inhabit` graph node for node (positions too); his helpers became module functions taking the material (`unary`, `binary`, `const`, `channel`, `step`; his `step` lambda is Ruff E731). `TileW` / `TileH` default 120 and `GroutWidth` 0, so every built-in tile is as before | His code, in Ruff's style |
| 2026-12-10 | Phase 8: phone `features/tile/` (`TileStudio`, `picture.ts`: `fitWithin()`, `startHeight()`, `shrinkInBrowser`), under the wall tiles' card through `CatalogueCards`' `extras` (now for chip cards too); the catalogue unticks the wall tiles while the custom tile is on (his `setTile`). The upload goes through `core/api.ts` (`postTileImage`). His labels, limits, 120 ms send delay and texts unchanged; the grout slider has an `aria-label` ("Grout width"), and his `.studio .viewBtns { margin-top: 0 }` is in (it also tightens the shower angle's button, as on his page) | Features import each other only through their front door; only `core/` talks to the network |
| 2026-12-10 | Phase 9: his four presets are `control-server/src/catalogue/mockups.json`, a list of `{name, choices}` in his order (Mockup 1 to 4); each `choices` is his object unchanged, items in his order (the order the sets go out). Schema `schema/catalogue/mockups.schema.json` (`choices` is `room/choices.schema.json`, at least one item); at start-up `parseMockups()` also checks every choice is a catalogue option (pure `unknownChoices()`), and a bad file stops the server, as `catalogue.json` does. `docs/mockups/presets.json` stays as his record of the renders | The catalogue feature owns its content; the names (from his keys) tell the designs apart in the file |
| 2026-12-10 | Phase 9: served at a new `GET /mockups` (the catalogue's router; GET only, exact path, as `/catalogue`), not inside `GET /catalogue` | Additive: `/catalogue`'s shape (one key per item) stays as the pages, the level script and Unreal read it |
| 2026-12-10 | Phase 9: the phone as his: a "Mockups" card first in the catalogue ("four finished looks · tap one to apply it"), chips "Mockup 1" to "Mockup 4"; a tap sends one `set` per item in the design's order (pure `mockupSets()`); a chip is ticked when every item is the one in the room (pure `mockupOn()` with the catalogue cards' own test, so a design isn't ticked while the Tile studio's tile is on). Without `/mockups` (an older server) there is no card and no message, as the lighting table. Each `set` is its own undo step, as his | Same behaviour as his build; his order also makes the pairing rule come out right (a server test applies every design from the start and from each other one) |
| 2026-12-10 | Phase 9: `tools/make-package.ps1` copies `mockups.json` next to `catalogue.json` | The server reads it from `src/catalogue/` at start-up, as the catalogue |

## Phases and progress

| # | Phase | Branch | Status |
|---|---|---|---|
| 0 | Get his work | — | Done (zip without `.git`) |
| 1 | Docs: mockups, overview | `main` | Done (2026-12-09) |
| 2 | Voice input | `feat/voice-input` | Done (2026-12-09, PR #18) |
| 3 | Water, tap, flush | `feat/water` | Done (2026-12-10, PR #19 merged) |
| 4 | Link drop, 30 fps | `fix/stream-link-drop` | Done (2026-12-10, PR #20 merged) |
| 5 | Shower angle | `feat/shower-angle` | Done (2026-12-10, PR #21 merged) |
| 6 | Commodes D and E | `feat/commodes-d-e` | Done (2026-12-10, PR #22 merged) |
| 7 | Lighting schedule | `feat/lighting-schedule` | Done (2026-12-10, PR #23 merged) |
| 8 | Tile studio | `feat/tile-studio` | Done (2026-12-10, PR #24 merged) |
| 9 | Mockups card | `feat/mockups-card` | Done (2026-12-10, PR #25 merged) |

## Handoff

Phase 0 done: his files are at `D:\Inhabit-glyptika-2026-12-08\` (no `.git`).

Phase 1 done (2026-12-09, straight to `main`): `docs/mockups/` copied unchanged (`presets.json` and 13 images);
`docs/how-inhabit-works.html` and `.pdf` copied and corrected to today's code (3 pages); both listed in `docs/README.md`.
Counts used in the overview: 227 server tests, 76 page tests, 66 Python tests, 12 C++ tests. The presets in
`docs/mockups/presets.json` were not checked against the catalogue: phase 9 does that when it serves them.

Phase 2 done (2026-12-09, `feat/voice-input`, PR #18 merged): server `voice/speech/transcript.ts` (phantom
filter) and greedy Whisper flags with `WHISPER_NO_SPEECH_THOLD`; `addressed(text, pending, engaged)` and
`ENGAGED_MS` (12 s) in the voice service; `X-Listen: direct` documented (schema descriptions, `command-protocol.md`,
`overview.md`). Phone: 600 ms end of sentence, quiet voices boosted (`boost()` in `wav.ts`), tapping the listening mic
sends the next 10 s as `direct` (`Microphone.tap()`, label "Go ahead, I'm listening"). Tests: 232 server (was 227),
81 page (was 76); Python and C++ untouched. **Checked live** in the running demo (CPU
Whisper, base.en): silence gives nothing; Piper-spoken requests, an engaged follow-up and chat behave as intended;
the owner then checked real speech on a real phone and found it all good. Not checked: the new flags with the GPU
Whisper and large-v3-turbo (not installed on this PC).
Next: phase 3, `feat/water`.

Phase 3 done (2026-12-10, `feat/water`, PR #19 merged): messages `water`, `tap`, `flush`
(`schema/fixtures/`, server feature `fixtures/`, `water` and `tap` in `state`, off at end-session, not undone).
Unreal: `CommandBusWater` (his flipbook player, 30 fps, follows the chosen head, tap and basin and their plan moves),
`CommandBusActors`, parsing and tests. Level step `inhabit_level/water.py` and `water_values.py`; `clear()` keeps
`Meshes/Water`; his 462 frames copied (identical to the zip); `MI_Water`, `MI_WaterFilm` added. `blender/bake_water.py`
ported (a test bake gave 462 frames in 99 s; its output was not used). Pages: `features/fixtures/` (phone pills, TV
buttons, keys W / T / L, his sounds). Docs: `command-protocol.md`, `overview.md`, `unreal/README.md` (water, build
time, the quit crash, `UE_ROOT`), `blender/README.md`.
Tests: 240 server (was 232), 90 page (was 81), 70 Python (was 66), 15 C++ (was 12). Level rebuilt
(`INHABIT_BUILD_OK meshes=126 water=462 lights=23`; the editor then crashed while quitting, after the save, see
`unreal/README.md`). **Checked live** (room run windowed, driven over the WebSocket, screenshots): shower A and C on,
the water follows the head; tap A over basin A and tap D over basin C; the stream follows a 300 mm vanity move;
end-session turns both off. **Not checked:** the sounds (nothing to listen with here), the tray film's ripples
(not visible in the screenshots), the TV and phone buttons in a real browser (only page tests), the packaged
game (`make-package.ps1`) and the Pixel Streaming picture.
Next: phase 4, `fix/stream-link-drop`.

Phase 4 done (2026-12-10, `fix/stream-link-drop`, PR #20 merged): both start scripts ask Unreal for AV1 (`start-demo.ps1 -Codec
AV1|H264|VP8`, default AV1); `package/start-inhabit.ps1` has his watchdog (room closed, or no streamer link for
20 s: restart, `logs\watchdog.log`); the TV reloads the player after 30 s with no new frame
(`features/stream`: `watchStall`); the C++ client caps the room at 30 fps (`CommandBusFrameRate`, `-InhabitFps=N`).
Docs: `README.md`, `unreal/README.md`, `overview.md`. Tests: 240 server (unchanged), 94 page (was 90), 70 Python
(unchanged), 16 C++ (was 15). **Checked live** (`start-demo.ps1 -NoTv`, a headless Edge on `/tv` read over DevTools):
on this Quadro P6000 AV1 falls back to VP8 by itself and the picture is fine on Direct3D 12; the TV gets 30.0 fps;
killing the signalling server doesn't stop the picture (Unreal rejoins in 2 s); killing and restarting Unreal: his
`currentTime` check never fired (the TV stayed on "Disconnected"), the frame check reloaded it and the picture was
back in ~75 s with no click; **20-minute soak** through the tunnel link: Unreal 5,632 to 5,644 MB, 4.2 to 4.7 CPU
cores, GPU 61 to 83 %, ~30 fps throughout, no streamer disconnect. **Not checked:** the watchdog (no packaged build
on this PC; the log line it matches was checked in the signalling server's log), the packaged game, AV1 on an
RTX 40 card, a real network cable pulled between the TV and the PC.
Next: phase 5, `feat/shower-angle`.

Phase 5 done (2026-12-10, `feat/shower-angle`, PR #21 merged): message `angle` (`{"type":"angle","pitch","yaw"}`, each kept to ±30 and
rounded to 0.1, either alone; `schema/fixtures/angle.schema.json`, `fixtures/angle.ts`, in `state`, straight at
end-session, not undone). Unreal: `CommandBusShowerHead` turns each head about its arm tip (his pivots), on top of any
move (`FCommandBusActors::Place`/`PlacedPose`); the water follows because it copies the head's transform. Phone:
Tilt / Swivel sliders and "Straight again" under the shower head's card (`features/fixtures/shower-angle.tsx`).
Docs: `command-protocol.md`, `overview.md`, `unreal/README.md`. Tests: 246 server (was 240), 100 page (was 94),
70 Python (unchanged), 19 C++ (was 16). **Checked live** (room run windowed, driven over the WebSocket, screenshots):
heads A, B and C tilt and swivel about their arm tips and the water follows; the angle survives a room resize that
moves the head (55 cm east, 46 cm north); end-session straightens it. **Seen live, his behaviour, kept:** near +30°
tilt (and +30° / -30° on B and C) the baked spray passes through the side glass and lands on the vanity; `yaw` +
swings the spray west, the right of someone under the head facing into the room but the **left** on the TV picture.
**Not checked:** the sliders on a real phone (page tests only), the packaged game, the floor splash up close.
Next: phase 6, `feat/commodes-d-e`.

Phase 6 done (2026-12-10, `feat/commodes-d-e`, PR #22 merged): commodes D (Studio Two-Piece) and E (Studio Wall-Hung Round), concept
shapes with no SKU, each with a separate lid, and the new item `commodelidfinish` (White, Biscuit, Dune, Black).
Blender: his `room_shell.blend`; `add_commodes.py`, `thumb_commodes.py` ported; `export_models.py` exports a lid as
material `Lid`, `export_room.py` moves it with its commode; re-exported `plan.json` (= his), `model-commode-D/E.glb`
(= his), `thumb-commode-D/E.png` (new renders, same look). Server: catalogue, schemas (`catalogue`, `set`, `choices`),
`CATEGORIES`, his voice words and five-model numbering. Level: D and E in the `commode` set with their lids,
`commodelidfinish` set; rebuilt (`INHABIT_BUILD_OK meshes=130 water=462 lights=23`, all of `Content/` rewritten as
every rebuild does). Pages: lid colours under the commode card ("Lid colour (commodes 4 and 5: ...)") and in the 3D
viewer for D and E; `model3d.js` rebuilt (= his). Docs: `command-protocol.md`, `overview.md`, `blender/README.md`,
`unreal/README.md`. Tests: 247 server (was 246), 102 page (was 100), 71 Python (was 70), C++ untouched (19, not
rerun: no C++ change). **Checked live** (room run windowed, driven over the WebSocket and `POST /voice` text,
screenshots): D white with a black lid; E black with a biscuit lid; E's lid moves with it on a 300 mm plan move; A
ignores the lid colour; "commode 4", "make the seat white" and "commode 6" ("only has five options") by voice;
end-session clears it all. The lid colour in the real `model3d.js` (headless Edge, software WebGL): D and E show a
lid apart from the base, repainted live, A one colour. **Not checked:** the lid row on a real phone (page tests and a
desktop browser only), real speech of the new words, the packaged game.
Next: phase 7, `feat/lighting-schedule`.

Phase 7 done (2026-12-10, `feat/lighting-schedule`, PR #23 merged): the catalogue's four lighting moods carry his `hex`
(and his `swatch`, the same colour); `schema/catalogue/catalogue.schema.json` has an optional `hex`. Level script:
pure `lighting_schedule()` / `srgb_hex()` in `light_values.py` (his 8 lm per unit, 0.5 utilisation, 7.43 m2 floor,
his nine light groups), written by `lights.write_lighting_schedule()` to `tablet/assets/lighting.json`, with
`schema/catalogue/lighting.schema.json`. Level rebuilt (`INHABIT_BUILD_OK meshes=130 water=462 lights=23`):
`lighting.json` came out byte for byte his and `lights.json` unchanged; only `lighting.json` committed, the rewritten
`Content/` restored. Phone: the lighting chips show "#FFE5C5 · 305 lx", and under them the table of the mood in the
room with his "Design values" note (`features/catalogue/lighting.ts`, `lighting-schedule.tsx`, `fetchLighting()` in
`core/api.ts`). Docs: `command-protocol.md`, `overview.md`, `unreal/README.md`, `README.md`. Tests: 250 server (was
247), 109 page (was 102), 78 Python (was 71), C++ untouched (19, not rerun: no C++ change). **Checked live** (the built
control server and phone page in a headless Edge over DevTools): `/assets/lighting.json` served, the four chips show
colour and lux, the table shows Warm's 9 rows (4,535 lm, 305 lx) and follows a tap on Night (1,593 lm, 107 lx).
**Not checked:** the table on a real phone (narrow screens: the table is 5 columns), the colours in the room (not
changed by this phase), the packaged game. On this PC the editor is at `D:\EpicGames\UE_5.7`, not the README's path.
Next: phase 8, `feat/tile-studio`.

Phase 8 done (2026-12-10, `feat/tile-studio`, PR #24 merged): a custom wall tile from a picture. Server feature `tile/`:
`POST /tile-image` (PNG or JPEG by type and first bytes, 10 MB, `{"v":n}`; errors `{message, code, details}`),
`GET /tile-image` (no-store, 404 without), message `tile` (`schema/tile/`; his limits and defaults; on with no picture
refused), `tile` in `state`; a `walltile` chosen or undone turns it off; end-session turns it off and forgets the
picture (in memory only). Level: `M_Inhabit` has his `AutoAxis`, `TileW`, `TileH`, `GroutWidth`, `GroutColor`
(`materials.py`); rebuilt (`INHABIT_BUILD_OK meshes=130 water=462 lights=23`, exit 0; `lights.json` and
`lighting.json` unchanged; all 673 `Content/` files rewritten, committed as in phase 6). Unreal: `CommandBusWallTile`
(fetch from the server once per version, one dynamic material on the 17 wall pieces; off gives the `walltile` variant
back and lets the picture go), parsing and tests. Phone: `features/tile/` Tile studio under the wall tiles' card (picture
shrunk to 1024 px, size, grout, finish; catalogue tiles unticked while it is on). Docs: `command-protocol.md`,
`overview.md`, `unreal/README.md`, `README.md`, `schema/README.md`. Tests: 267 server (was 250), 120 page (was 109),
78 Python (unchanged), 23 C++ (was 19). **Checked live** (built server, room run windowed, driven over HTTP and the
WebSocket, screenshots): the built-in Beige tile looks as before; a 2:1 test picture at 300 × 150 mm with 3 mm white
grout covers every wall and the niche, upright, floor untouched; a change to 600 × 600, 10 mm dark grout, brightness
0.6 applies without fetching the picture again; choosing Grey puts Grey back; on again fetches it again; the room
restarted with the tile on shows it over the state's Grey; undoing the wall tile turns it off; end-session turns it off,
`GET /tile-image` is 404 and a new `tile` on is refused. **Not checked:** the Tile studio on a real phone (page tests
only; the file picker, the shrinking canvas and the colour picker are browser code), the door's wall blocks after a
room resize with the tile on (not in the camera's view), the packaged game.
Next: phase 9, `feat/mockups-card`.

Phase 9 done (2026-12-10, `feat/mockups-card`, PR #25 merged): his four designs (Calacatta Ivory, Noir & Gold, Emerald Retreat,
Grey Spa) in `control-server/src/catalogue/mockups.json` (= his `presets.json` choices, same order), schema
`schema/catalogue/mockups.schema.json`, checked against the catalogue at start-up (all four are valid), served at
`GET /mockups`; packaged by `make-package.ps1`. Phone: the Mockups card first in the catalogue, Mockup 1 to 4, each
sending its 11 `set` messages in his order, ticked while the room is that design (`features/catalogue/mockups.ts`,
`fetchMockups()` in `core/api.ts`). No new message, no Unreal or level change. Docs: `command-protocol.md`,
`overview.md`, `docs/README.md`, `schema/README.md`. Tests: 274 server (was 267), 126 page (was 120), Python and C++
untouched (78, 23; not rerun: no change). **Checked live** (the built server and phone page in a headless Edge over
DevTools): the card shows first; Mockup 1 to 4, then 4 to 1, then 2 and 3, each leaves `GET /state` exactly that
design (the pairing rule's moves on the way are put right) and ticks only its own chip. Then the owner ran the whole demo
from this branch (`start-demo.ps1`, the Unreal client rebuilt) and checked every phase's features live, the Mockups in
the rendered room included, and found them all working. **Not checked:** the packaged game.
This was the last phase: every feature of his build is on `main` once this PR is merged.
