# Command protocol

The contract between the control server, the phone page, the TV page and Unreal. **JSON over one
WebSocket**, one message per frame, UTF-8, plus a few HTTP routes on the same port.

Reference server: `control-server/`. Reference Unreal client: `unreal/Source/CommandBusClient/`.
How it fits together: [`overview.md`](overview.md).

**Changing it:** only in backwards-compatible ways (add a field or a version, never silently change a
shape or a meaning), and update this file in the same pull request. Messages are also described as JSON
Schema in `schema/` (one file per message, one folder per feature; see `schema/README.md`); this file and
the schemas must agree. Described so far: `GET /catalogue` and `GET /mockups` (`schema/catalogue/`), `GET /health`
(`schema/health/`), `set`, `undo`, `end-session`, `session-ended` and the `GET /state` reply
(`schema/room/`), `camera` and `view` (`schema/view/`), `layout`, `room` and `moves` (`schema/layout/`),
`POST /voice`'s JSON body, its answer and error replies and the `voice` caption (`schema/voice/`), `headtrack` and
`head` (`schema/headtrack/`), `water`, `tap`, `flush` and `angle` (`schema/fixtures/`), `tile` and `POST /tile-image`'s answer (`schema/tile/`), `POST /floorplan`'s answer and error replies (`schema/floorplan/`), the connect-time
`state` message (`schema/snapshot/`), the WebSocket `error` reply and the new-style HTTP error body (`schema/common/`).
The pages, their assets and the stream pass-through aren't JSON and have no schema. The server checks each incoming message that has
a schema before acting on it; one that doesn't match is answered `bad_command`, as before.

## Endpoints

All on the control server's port (default `8787`, set by `PORT`).

| Route | What |
|---|---|
| WebSocket `ws://<host>:8787` | Every client (Unreal, phone, TV) connects here. The server is the only source of truth for what is selected |
| `GET /state` | The current choices only: `{"tap":"B","walltile":"Grey",...}` (items never chosen are absent) |
| `GET /catalogue` | `catalogue.json` as written: per category, its options with names, models, labels, swatches and images; the lighting moods also carry `hex`, the exact sRGB colour the room's lights are set to (`#FFE5C5`) |
| `GET /mockups` | The ready-made designs, `control-server/src/catalogue/mockups.json` as written (`schema/catalogue/mockups.schema.json`): a list of `{name, choices}`, `choices` an option value per item, in the order they are sent. The phone shows them as the Mockups card (Mockup 1 to 4); a tap sends one `set` per item in that order, nothing new on the wire. Checked at start-up: every choice must be a catalogue option. The renders are in `docs/mockups/` |
| `GET /health` | The server process is up: `{"status":"ok","version":"0.2.0","uptime":61}` (uptime in seconds). Also answers `HEAD`. For watchdogs and start scripts; says nothing about Unreal or the voice tools |
| `POST /voice` | Speech or text in, reply out ([Voice](#voice)) |
| `POST /floorplan` | A floor plan in, the room's size and door out ([Floor plan upload](#floor-plan-upload)) |
| `POST /tile-image`, `GET /tile-image` | The Tile studio's picture of one tile: in from the phone, out to Unreal and the phones ([Tile studio](#tile-studio)) |
| `GET /`, `/index.html` | Phone page, built by Vite (`tablet/dist/index.html`); never cached, with its own Content-Security-Policy (everything from this server; spoken replies as `data:` audio, the 3D models' textures as `blob:`). `503` with a plain-text note until it is built |
| `GET /tv`, `/tv.html` | TV page, built by Vite (`tablet/dist/tv.html`); never cached, with a Content-Security-Policy (everything from this server). `503` with a plain-text note until it is built |
| `GET /app/<file>` | The pages' hashed scripts and styles from `tablet/dist/app/` (flat, known extensions only); cached for a year |
| `GET /assets/<file>` | Page files from `tablet/assets/` (one flat folder, known extensions only; supports `Range` for video). Among them `lighting.json`, the lighting schedule the phone shows under the lighting chips (written by the level build; `schema/catalogue/lighting.schema.json`): per mood its `hex`, lumens in all, lux across the room and, per kind of light, how many and lumens each and in all. Design values, not a real fixture schedule |
| `GET /stream/...`, WebSocket `/stream-ws` | Pass-through to Pixel Streaming's player page and signalling server on this PC (`STREAM_PORT`, default `8080`) |

Anything else answers `404` with an empty body. Paths match exactly (`/Catalogue` and `/catalogue/` are
404s); routes answer only the methods listed (`HEAD /catalogue` is a 404).

Error replies: the routes above keep their own shapes (`{"error": ...}`, listed per route). Routes added
from now on answer errors as `{"message": "A sentence.", "code": "STABLE_CODE", "details": []}`
(`schema/common/error.schema.json`).

## Messages a client sends

| Message | Meaning |
| --- | --- |
| `{"type":"set","category":"tap","value":"B"}` | Select option `B` for the tap ([values](#categories-and-values)) |
| `{"type":"undo"}` | Revert the last change (a pairing change reverts both items) |
| `{"type":"end-session"}` | End the visitor's session (TV page): every choice and the view back to default, undo history and open voice questions forgotten, plan moves and room size cleared, head tracking off |
| `{"type":"camera","yaw":-45,"pitch":10}` | Look around, degrees from the default view; either may be sent alone. Yaw turns all the way round (any angle is wrapped into -180..180, so 190 = -170); pitch -75 (down) .. 100 (up), clamped. Not a choice, so not undone |
| `{"type":"view","mode":"plan"}` | What the TV page shows: `"3d"` (the live room) or `"plan"` (the 2D floor plan). Not undone; `end-session` sets `"3d"` |
| `{"type":"layout","layout":{"commode":{"dx":300,"dy":0,"r":1}}}` | Positions moved on the 2D plan: mm offsets keyed by category or plan item id (doors `door-0`, `door-1`; key `camera` moves the 3D view's spot), optional `r` of 0..3 quarter turns clockwise (a door: its swing). At most 40 keys of 1–32 letters, digits, `_` or `-`; each offset within ±10 000 mm, rounded to whole mm. Replaces the whole layout. `end-session` clears it |
| `{"type":"room","room":{"w":3300,"d":2600,"h":2700,"door":{"wall":"N","at":1250}}}` | A room from an uploaded floor plan: inside width 1800–6000, depth 1500–5000, ceiling height 2100–3600 (mm), and optionally the door's wall (`S`, `N`, `W`, `E`) and middle (0–6000 mm from its west / south end). `"room":null` goes back to the room as built. Replaces the layout with the door's move. `end-session` clears it |
| `{"type":"headtrack","on":true}` | Head tracking on / off. The screen that turns it on becomes the camera owner; it then sends its webcam frames as **binary** WebSocket messages (one JPEG each, at most 2 MB). Frames from any other client, or arriving while the tracker is busy, are dropped. Off when that screen disconnects and after `end-session` |
| `{"type":"water","on":true}` | The shower on / off: Unreal plays the baked water at the chosen shower head, the TV page plays its sound. Not undone; `end-session` turns it off |
| `{"type":"tap","on":true}` | The basin tap on / off: the baked stream for the chosen tap and basin, its sound on the TV page. Not undone; `end-session` turns it off |
| `{"type":"flush"}` | Flush the commode. A moment, not a state: passed on to every screen (the lids are closed, so it is only heard, on the TV page) |
| `{"type":"angle","pitch":10,"yaw":-5}` | Aim the shower head, degrees from how it was placed: `pitch` tilts it (up +), `yaw` swivels it about the vertical (the room's right as seen from the shower +); either may come alone. Each is kept to -30 .. 30 and rounded to 0.1. Not undone; `end-session` straightens it |
| `{"type":"tile","on":true,"w":600,"h":300,"grout":2,"groutColor":"#999999","roughness":0.3,"luster":0,"brightness":1}` | The Tile studio's own tile on every wall, once a picture is uploaded (`POST /tile-image`; before that: `bad_command`). Any number may be left out (defaults: 600 × 600 mm, no grout, `#999999`, roughness 0.3, luster 0, brightness 1); limits: `w`, `h` 20–2400 mm, `grout` 0–30 mm, `groutColor` `#rrggbb`, `roughness` and `luster` 0–1, `brightness` 0.2–2, else `bad_command`. `{"type":"tile","on":false}`: the chosen catalogue tile again (the picture is kept). Not undone; choosing or undoing a catalogue wall tile turns it off; `end-session` turns it off and forgets the picture |

## Messages the server sends

| Message | When | What a client does |
| --- | --- | --- |
| `{"type":"state","state":{"tap":"B",...},"camera":{"yaw":0,"pitch":0},"view":"3d","layout":{},"room":null,"headtrack":false,"water":false,"tap":false,"angle":{"pitch":0,"yaw":0},"tile":{"type":"tile","on":false,"image":"/tile-image"}}` (+ `"moves":[...]` when something is moved or the room is resized) | Once, right after connecting | Apply everything. Items absent from `state` show their first option |
| `{"type":"set","category":"tap","value":"B"}` | Every change and every undo, to every client (an undo back to "never chosen" sends the first option) | Apply it |
| `{"type":"camera","yaw":-45,"pitch":10}` | After every `camera`, and after `end-session` | Turn and tilt the view (Unreal eases into it) |
| `{"type":"view","mode":"plan"}` | After every `view`, and after `end-session` | The TV page shows that view; phones update their button |
| `{"type":"layout","layout":{...}}` | After a `layout` or `room`, and after `end-session` | Both plans redraw; Unreal moves its camera by `layout.camera` (dx, dy mm; missing = its placed spot) |
| `{"type":"room","room":{...}\|null}` | After a `room`, and after `end-session` | Both plans redraw at the new size |
| `{"type":"moves","moves":[{"objects":["SM_Commode_A"],"x":30,"y":5,"yaw":90,"sx":1,"sy":1}]}` | After every `layout` or `room`, after `end-session`, and after a model change while something is moved | Unreal places each named object: cm, Unreal axes, yaw in degrees, stretch `sx`/`sy` (negative = mirrored); wall blocks also get `z` and `sz`. Every object of every model, identity when unmoved. Worked out by the server from `tablet/assets/plan-core.js` + `plan.json` |
| `{"type":"head","x":0.2,"y":-0.1,"z":0.05}` | About 25 a second while head tracking is on: cm of real head movement from the starting pose (x right, y up, z nearer). `{"type":"head","lost":true}` = no face, the view holds. `{"type":"head","x":0,"y":0,"z":0}` when tracking stops | Unreal moves its camera with the head |
| `{"type":"headtrack","on":true}` | When tracking turns on or off; `{"type":"headtrack","on":false,"error":"..."}` when the tracker fails (a tracker that can't start at all: `head` 0,0,0 and `headtrack` off right after the `on`) | The TV page shows the button state |
| `{"type":"water","on":true}`, `{"type":"tap","on":true}` | After every `water` / `tap`, and after `end-session` (off) | Unreal plays or stops the baked water (it follows the chosen shower head, tap and basin, and their moves on the plan); the TV page plays or stops the sound; every screen shows the button |
| `{"type":"flush"}` | After every `flush` (extra fields dropped) | The TV page plays the flush sound; Unreal does nothing |
| `{"type":"angle","pitch":10,"yaw":-5}` | After every `angle` (both angles), and after `end-session` (0, 0) | Unreal turns the shower heads about the end of their arms, and the water turns with them (the baked floor splash too, so it floats or sinks a little near the limits); phones move their sliders |
| `{"type":"tile","on":true,"v":3,"w":600,"h":300,"grout":2,"groutColor":"#999999","roughness":0.3,"luster":0,"brightness":1,"image":"/tile-image"}`, `{"type":"tile","on":false,"image":"/tile-image"}` | After every `tile` (on: every number, `v` the picture's version), after a `set` or `undo` of `walltile` while it is on (off, after the `set`), and after `end-session` (off) | Unreal fetches `image?v=<v>` once per version and puts it on every wall piece at that size, with that grout and finish; off, the walls get the chosen catalogue tile back. Phones show it in the Tile studio and untick the catalogue tiles while it is on |
| `{"type":"voice","transcript":"...","reply":"..."}` | After every spoken request that was acted on or answered; also with `"transcript":""` when a phone tap triggered the pairing rule, to say why | Show the caption |
| `{"type":"session-ended"}` | After `end-session` (preceded by a `set` for every category, `headtrack`, `angle`, `water`, `tap`, `tile`, `camera`, `view`, `layout`, `room` and `moves`) | Phones switch the microphone off and show "Session ended" |
| `{"type":"error","reason":"bad_json"}` | Only to the sender: the frame wasn't JSON | Log it |
| `{"type":"error","reason":"bad_command","received":{...}}` | Only to the sender: unknown type or invalid fields | Log it |
| `{"type":"error","reason":"nothing_to_undo"}` | Only to the sender: `undo` with an empty history | Ignore or show it |

## Categories and values

Case-sensitive. The first value is what the scene starts with. Any other pair is answered with
`bad_command`. **`control-server/src/catalogue/catalogue.json` is the authority** (names, Kohler model
numbers, swatches); this table summarises it and must be updated with it.

| category | values |
| --- | --- |
| `tap` | `A` Purist tall deck, `B` Purist wall-mount, `C` Vive tall deck, `D` Vive wall-mount |
| `commode` | `A` Veil compact, `B` Veil one-piece, `C` Brazn rimless, `D` Studio two-piece, `E` Studio wall-hung round (D and E are Inhabit concept shapes, no Kohler SKU, each with a separate lid) |
| `washbasin` | `A` Veil oval vessel, `B` Vox round vessel, `C` Vox rectangle vessel |
| `showerhead` | `A` Purist single-spray, `B` Purist 2-in-1 combo, `C` Contemporary 10" rainhead |
| `walltile` | `Beige`, `Grey`, `Calacatta`, `Emerald`, `BlackGold` |
| `lighting` | `Warm`, `Daylight`, `Evening` (downlights off: cove, niches, mirror glow, slat wash), `Night` (under-vanity glow and dimmed niches) |
| `tapfinish`, `showerheadfinish`, `screenfinish` | `Black`, `Chrome`, `Brass`, `Bronze` (Kohler -BL, -CP, -2MB, -BV; `screenfinish` is the shower screen's frame) |
| `commodefinish`, `washbasinfinish`, `commodelidfinish` | `White`, `Biscuit`, `Dune`, `Black` (Kohler -0, -96, -NY, -7; `commodelidfinish` is the lid and seat of commodes `D` and `E`, coloured apart from their base, which takes `commodefinish`; the other commodes ignore it) |

**Pairing rule:** the deck taps (`tap` `A` Purist, `C` Vive) can't serve the Vox rectangle basin
(`washbasin` `C`, which covers the counter where they stand). Setting the basin to `C` while the tap is
`A` or `C` also sets the wall tap of the same series (`B` or `D`); setting a deck tap while the basin is
`C` also sets `washbasin` `A`. Clients receive both `set` messages and a `voice` caption saying why; one
`undo` reverts both.

## Voice

`POST /voice` takes either audio (any format ffmpeg reads; the phone page sends 16 kHz mono WAV) or text
for testing (`Content-Type: application/json`, body `{"text":"change the tap"}`, at most 500 characters
used). Up to 10 MB.

| Header / field | Meaning |
|---|---|
| `X-Session` (or `"session"` in a JSON body) | Which phone is talking, so a clarifying question waits for that phone's answer (60 s). Default `showroom` |
| `X-Listen: ambient` | Always-on microphone: act only if the sentence was addressed to the system |
| `X-Listen: direct` | The visitor tapped the mic: the sentence is for the system, answered like a typed one (the phone sends it for 10 s after the tap). Optional: no header means the same |

With `X-Listen: ambient`, a sentence counts as addressed when it starts with "Inhabit", answers the
question the system just asked that phone, or is a short request naming something in the catalogue
("show me the brass tap", "grey tiles"). For 12 s after the system answered that phone, any sentence of
up to 8 words that names something in the catalogue counts too ("brass instead"); chat ("my sister has a
black basin") never does. Speech-to-text drops what Whisper makes up from silence ("you", "Thank you."),
so such a recording is heard as nothing.

Answer (`200`):

```json
{
  "transcript": "change the tap",
  "reply": "Done. The tap is now tap 2, the Purist Wall-Mount Tap.",
  "command": {"type": "set", "category": "tap", "value": "B"},
  "audio": "<base64 WAV of the spoken reply>"
}
```

- `command` is `{"type":"set",...}`, `{"type":"undo"}`, or absent when the server asked a question
  instead ("Did you mean the tap or the shower head?"); the next `/voice` call answers it.
- `audio` is absent when text-to-speech isn't installed or fails; the text reply still comes.
- Ambient speech not meant for the system: `{"transcript":"...","ignored":true}`, nothing broadcast.

Errors: `400 {"error":"bad_json"}`, `400 {"error":"text_required"}` (also when the JSON isn't an object), `400 {"error":"empty_audio"}`,
`413 {"error":"too_large"}`, `422 {"error":"transcription_failed","detail":"..."}`,
`503 {"error":"whisper_not_installed","fix":"run tools/setup.ps1"}`, `500 {"error":"internal"}`.

## Floor plan upload

`POST /floorplan` with a PDF, PNG or JPEG as the body and its type as `Content-Type`, up to 10 MB. Read by
`tools/floorplan/read_plan.py` (XPLOR's model), about 15 s.

- `200 {"w":..., "d":..., "door":{"wall","at","width"}|null, "scale":..., "preview":...}`: the room's inside
  size (mm) and its door. The page then lets the visitor check it and sends a `room` message.
- `415 {"error":"Upload a PDF, PNG or JPEG floor plan."}`, `413 {"error":"That file is over 10 MB."}`,
  `422 {"error":"..."}` (the plan couldn't be read, with a sentence saying why), `500 {"error":"internal"}`.

## Tile studio

`POST /tile-image` with a PNG or JPEG of one tile as the body and its type as `Content-Type`, up to 10 MB (the
phone sends a JPEG at most 1024 px on its long side). The first bytes must be the type's (a PNG's signature, a
JPEG's `FF D8`), and at least 100 bytes. The picture is kept **in memory only**, until the next upload, `end-session`
or a restart; nothing changes in the room until a `tile` message turns it on.

- `200 {"v":3}`: the picture's version (uploads counted since the server started).
- `415 {"message":"Upload a PNG or JPEG picture of the tile.","code":"UNSUPPORTED_TYPE","details":[]}` (another
  type), `415 {"message":"That file isn't a PNG or JPEG picture.",...}` (the bytes aren't the type), `413` over 10 MB
  (the upload is cut off there, so the reply may not arrive), `500 {"message":...,"code":"INTERNAL",...}`. A new
  route, so errors are `schema/common/error.schema.json`.

`GET /tile-image` (any `?v=`): the picture as it came, its own `Content-Type`, `Cache-Control: no-store`; `404`
with an empty body when there is none.

## Unreal side

The level has one Level Variant Sets actor. Variant Set names equal the `category` strings; Variant names
equal the `value` strings. Applying a `set` is one call:

```cpp
VariantSetsActor->SwitchOnVariantByName(Category, Value);
```

`CommandBusClient` handles `state`, `set`, `camera`, `head`, `layout` (its `camera` key), `moves`, `water` and
`tap` (`CommandBusWater`: one actor shows the baked frames placed hidden in the level, 30 a second), `angle`
(`CommandBusShowerHead`: each head turns about its arm tip, on top of any move on the plan), `tile`
(`CommandBusWallTile`: fetches the picture from the same server over HTTP and puts one dynamic material of
`M_Inhabit` on every wall piece; after the `state`'s choices, so it lies over the catalogue tile), and ignores
the rest (a `flush` too); `CommandBusMessages.h` has a C++ struct for each, mirroring its schema. It reads
`GET /state` on start, reconnects every 2 s if the server drops, and never sends messages. It compiles against UE 5.7.
