# Inhabit: architecture overview

How Inhabit works **today**, the **target** it is being moved to, and what is **planned** or **future scope**.
For the team and for Claude Code. Update this file in the same pull request as any change to the
architecture.

If this file and the code disagree, **the code is the source of truth**: flag the difference (and fix
this file), don't change the code to match it.

Related: [`command-protocol.md`](command-protocol.md) (every message, the contract),
[`deployment-proposal.md`](deployment-proposal.md) (future multi-site direction),
[`../rules/engineering-rules.md`](../rules/engineering-rules.md) (how code is written),
[`../plans/`](../plans/) (work in progress).

## 1. What Inhabit is

A digital bathroom showroom. A photorealistic bathroom is rendered live in Unreal Engine 5. A visitor
changes the taps, commode, washbasin, shower head, wall tiles, lighting and every finish **by voice or
from a phone** (or puts a picture of their own tile on the walls), looks around, sees a 2D floor plan, moves fittings, and can rebuild the room from an
uploaded floor plan. Products are real Kohler models from a data catalogue.

## 2. How it runs today (the demo)

One Windows PC with an NVIDIA RTX card runs everything:

```
 Phone page (/)  ── HTTPS / WSS through a Cloudflare quick tunnel ──┐
 TV page (/tv, Edge full-screen on the PC or any browser) ──────────┤
                                                                    ▼
                    Control server (Node + TypeScript, port 8787)
                    state · undo · catalogue · voice · plan moves · uploads
      ┌───────────────┬────────────────┬──────────────────┬─────────────┐
 ffmpeg → whisper.cpp   Piper          head_track.py      read_plan.py     │ WebSocket (JSON)
 speech to text         spoken reply   webcam → head       floor plan       ▼
                                       position            → room size    Unreal 5.7, off-screen
                                                                          (CommandBusClient)
                                                                               │ Pixel Streaming
                                                                               ▼  (8080 / 8888)
                                         TV page shows the live room through /stream (WebRTC)
```

- **`tools/start-demo.ps1`** starts the control server, the Pixel Streaming signalling server, Unreal
  (rendering off-screen into the stream), the tunnel, and the TV page in Edge. `stop-demo.ps1` stops it all.
- **Player page port:** both start scripts (`start-demo.ps1`, `package/start-inhabit.ps1`) use 8080 or the
  next free port and pass it to the control server as `STREAM_PORT`. `stop-demo.ps1` still looks on 8080.
- **Phones** reach the server through a Cloudflare quick tunnel because browsers allow the microphone only
  on `https` or `localhost`. The link changes on every start.
- **Remote viewing:** the same link + `/tv` shows the room anywhere; the video goes peer to peer over
  WebRTC using public STUN servers (`tools/stream-peer-options.json`).
- **Client package:** `tools/make-package.ps1` builds a zip with the cooked Unreal game, the compiled
  control server, node, ffmpeg and the voice tools; `package/setup.ps1` installs it and
  `package/start-inhabit.ps1` starts it on the client's PC and restarts the room if it closes or loses its
  picture link for 20 s.
- **Stream health:** Unreal encodes AV1 (H.264, the default, leaks memory while watched; cards without AV1
  fall back to VP8) and runs at 30 frames a second; the TV page reloads the player when the picture stands
  still for 30 s.

## 3. Principles

1. **The control server is the single source of truth**: choices, undo history, catalogue. Unreal holds no
   business logic; it only renders what it is told.
2. **Voice and touch produce the same commands** (a `set` from a phone tap and from "brass tap" are applied
   by the same code).
3. **Every change is checked against the catalogue** before it is applied.
4. **Unreal and the video stream are view-only.** Commands come from the phone page and the TV page's own
   controls (look around, end session, 2D/3D, head tracking, upload).
5. **The room runs offline.** Speech, rendering, head tracking and commands run on the PC. (Known gap:
   phones currently reach it through the internet tunnel; local HTTPS would remove that.)
6. **Privacy:** audio is transcribed on the PC and deleted straight away; webcam frames are only read in
   memory for head position. Nothing is recorded or sent off the machine.

## 4. Components today

| Folder | What it is | Main files |
|---|---|---|
| `control-server/` | The hub: state, undo, catalogue, voice, plan moves, uploads, stream pass-through. Express 5 + `ws` on one port, a modular monolith (§9.2) | `src/app.ts` (builds the server), `src/core/` (config, logger, errors, HTTP helpers, request ids and request logging, security headers, Ajv validation, WebSocket hub, event bus), feature folders `src/catalogue/` (with `catalogue.json` and the ready-made designs, `mockups.json`), `src/health/`, `src/room/` (choices, undo, pairing, end-session), `src/view/` (camera, 2D/3D view), `src/layout/` (plan moves, room size, 3D moves) `src/voice/` (`POST /voice`, dialogue memory; `speech/`: ffmpeg, Whisper, Piper; `intent/`: the voice rules), `src/headtrack/` (the head tracker process, camera frames, head positions), `src/fixtures/` (the shower, the basin tap and the flush, the shower head's angle), `src/tile/` (the Tile studio's custom wall tile: `POST`/`GET /tile-image`, the picture in memory only), `src/floorplan/` (`POST /floorplan`, the plan reader), `src/snapshot/` (the `state` message a screen gets on connect), `src/pages/` (`/`, `/tv` from `tablet/dist`, `/app/*`, `/assets/*`; the TV page's Content-Security-Policy) and `src/stream/` (`/stream/*`, `/stream-ws`); `src/integration/` tests the whole server over the wire |
| `schema/` | The message contract: JSON Schemas, one file per message, one folder per feature; TS types generated into `control-server/src/generated/` | `README.md`, `catalogue/`, `health/`, `room/`, `view/`, `layout/`, `voice/`, `headtrack/`, `fixtures/`, `tile/`, `floorplan/`, `snapshot/`, `common/` |
| `tablet/` | The two web pages, served by the control server | `index.html` (phone) and `tv.html` (TV), with `src/` (React + TypeScript, built by Vite into `dist/`; `src/core/` connection, room state, API; `src/features/` catalogue, viewer3d, voice, look, plan, upload, intro, session, status, stream, headtrack, fixtures, tile, screen; `src/phone/` and `src/tv/` the pages), `assets/plan-core.js` (2D plan maths, no DOM; also runs inside the server), `assets/plan.js` (2D plan drawing and dragging, on top of the core), `assets/model3d.js` (3D viewer, generated from `tools/viewer3d/`) |
| `unreal/` | UE 5.7 project | `Source/CommandBusClient/` (C++ client: `CommandBusConnection` the WebSocket, `CommandBusMessages` structs mirroring `schema/`, `CommandBusVariants`, `CommandBusMoves`, `CommandBusWater` (the baked running water), `CommandBusShowerHead` (the head's angle), `CommandBusWallTile` (the custom wall tile, its picture fetched from the server), `CommandBusView` applying them, `CommandBusActors` the level's actors by name and where they were placed; `Tests/` automation tests), `Scripts/build_level.py` (builds the level, steps in `Scripts/inhabit_level/`; `Content/` is never edited by hand) |
| `tools/` | Setup, start/stop, packaging, Python helpers | `setup.ps1`, `start-demo.ps1`, `headtrack/` (`head_track.py`: frames and the face detector; `head_math.py`: the maths), `floorplan/` (`read_plan.py`: the model call and the answer; `plan_load.py`, `plan_scale.py`, `plan_shape.py`), `run_python_tests.py`, `viewer3d/` |
| `blender/` | Master room and export scripts | `export_room.py` (→ `plan.json`), `export_models.py` (→ the phone's 3D models) |
| `package/` | Install scripts for a client PC | `setup.ps1`, `start-inhabit.ps1` (plain ASCII: PowerShell 5.1) |

## 5. Room state today

The server keeps one room for everyone:

```json
{
  "state":  { "tap": "B", "washbasin": "C", "walltile": "Grey", "lighting": "Evening", "tapfinish": "Brass" },
  "camera": { "yaw": -45, "pitch": 10 },
  "view": "3d",
  "layout": { "commode": { "dx": 300, "dy": 0, "r": 1 } },
  "room": { "w": 3300, "d": 2600, "h": 2700, "door": { "wall": "N", "at": 1250 } },
  "headtrack": false
}
```

- **Choices** are flat: one value per category. Models are letters (`A`–`E`), looks are names (`Grey`,
  `Evening`), and **each piece's finish is its own category** (`tapfinish`, `commodefinish`, ...). An item
  not yet chosen shows its first catalogue option.
- **Catalogue:** `control-server/src/catalogue/catalogue.json` defines every category, option, name, model
  number and swatch (the lighting moods also their lights' exact colour, `hex`). It is shared with the pages through
  `GET /catalogue`. A new product = a JSON edit. The level build also writes `tablet/assets/lighting.json`, the
  lighting schedule the phone shows under the lighting chips (lumens and lux per light and mood, labelled as design
  values); the moods' `hex` there and in the catalogue must agree (a Python and a server test check it).
  `mockups.json` next to it holds four ready-made designs (`GET /mockups`, checked against the catalogue at start-up):
  the phone's Mockups card applies one with a tap, as one `set` per item.
- **Pairing rule:** the Vox rectangle basin needs a wall-mounted tap; choosing one brings the other along,
  and one undo reverts both.
- **Undo:** a history of up to 100 actions (one action may change two items). Camera, view, layout and room
  size are not undone.
- **End session:** every item back to its first option, camera and view reset, plan moves and room size
  cleared, head tracking off, open voice questions forgotten.

## 6. Messages today

JSON over one WebSocket (`ws://<host>:8787`) plus a few HTTP routes on the same port. Clients send `set`,
`undo`, `end-session`, `camera`, `view`, `layout`, `room` and `headtrack`; the server sends a full `state`
once on connect, then **one message per change** (`set`, `camera`, `layout`, `moves`, `head`, `voice`,
`session-ended`, ...) to every client. HTTP: `GET /state`, `GET /catalogue`, `GET /mockups`, `GET /health`, `POST /voice`,
`POST /floorplan`, the pages and `/assets/*`, `/stream/*`.

Every message and its rules: [`command-protocol.md`](command-protocol.md); the machine-checked contract is
in `schema/` (so far the catalogue, the health reply, the room's, view's and layout's messages and the error replies; the rest
follow feature by feature). Change messages only in backwards-compatible ways (add a version, don't
silently change shapes).

## 7. Voice today

1. The phone page listens all the time and sends each stretch of speech (16 kHz mono WAV, quiet voices
   boosted; a sentence ends after 600 ms of quiet) to `POST /voice`, marked `X-Listen: ambient`, or
   `X-Listen: direct` for 10 s after the visitor taps the mic.
2. ffmpeg converts the audio; **whisper.cpp** transcribes it greedily (large-v3-turbo on the GPU, base.en on
   the CPU as fallback), prompted with the catalogue's names. What it invents from silence ("Thank you.")
   is dropped.
3. **`addressed()`** decides whether an ambient sentence was meant for the system; chat between people is
   ignored. For 12 s after a reply, a short sentence naming a catalogue item counts without "Inhabit".
4. **Keyword rules** (`voice/intent/`, no language model) turn it into a command, a clarifying question ("Did
   you mean the tap or the shower head?") or a confirmation for a misheard word. An open question waits
   60 seconds per phone session.
5. The command is applied like a tap on the phone, broadcast, and the reply is spoken back by **Piper**.

## 8. Unreal today

- One **Level Variant Sets** actor: variant set names equal the categories, variant names equal the
  values; a `set` is `SwitchOnVariantByName(category, value)`.
- **`moves`** place named actors (cm, yaw, stretch) for plan moves and resized rooms; worked out by the
  server from the same plan maths the pages use, so the 2D plan and the 3D room can't disagree.
- **`camera`** turns and tilts the view; **`head`** offsets the camera by the tracked head position
  (`HeadGain`, `FocusDistance`).
- `CommandBusClient` reconnects every 2 s and reads `GET /state` on start. It never replies to the server.
- The level is built by `unreal/Scripts/build_level.py`; `unreal/Content/` is generated.

## 9. Target architecture (being reached through the refactor)

Agreed in December 2026; progress and order in
[`../plans/2026-12-modular-refactor.md`](../plans/2026-12-modular-refactor.md).

### 9.1 Tech stack

| Part | Stack |
|---|---|
| Control server | Node LTS + TypeScript, **Express 5**, `ws`, pino |
| Message contract | **JSON Schema** in `schema/`, checked with Ajv, TypeScript types generated from it; Unreal mirrors it as C++ structs |
| Database (when one is needed) | **Prisma** |
| Phone and TV pages | **React + TypeScript + Vite**, built to `tablet/dist`, served by the control server |
| Tests | `node:test` (server, with Node's own coverage and floors), Vitest + Testing Library (pages), Python `unittest` (tools and the level script's tables: `uv run tools/run_python_tests.py`), Unreal automation tests (the C++ client's parsing and camera maths, headless); Playwright for the whole system end to end (`e2e/`: the built server, the pages in the installed Chrome, a stand-in Unreal; being extended: [`../plans/2026-12-e2e-tests.md`](../plans/2026-12-e2e-tests.md)) |
| Lint and format | ESLint (typescript-eslint, type-checked) + Prettier for TypeScript, one `npm run check`; Ruff for Python |
| Renderer | Unreal Engine 5.7; C++ for the WebSocket/JSON client |
| Voice | ffmpeg → whisper.cpp → keyword rules → Piper, all offline |

### 9.2 Modular monolith

One server process, built from **feature modules**. Each feature folder holds its own route → controller →
service → pure rules; `core/` holds infrastructure only. The rules (front door, one-way dependencies,
events) are in [engineering rules §4](../rules/engineering-rules.md#4-architecture-and-code-organisation).

```
control-server/src/
  main.ts           start-up only (licence check goes here later)
  app.ts            builds the Express app, mounts every feature's router, attaches the WebSocket hub
  core/             config, logger, errors, validation middleware, WebSocket hub, HTTP helpers, request log, security headers
  catalogue/        products and options, ready-made designs; GET /catalogue, GET /mockups
  room/             choices, undo, pairing rule, end-session; GET /state; set / undo / end-session
  view/             look-around camera, 3D / plan mode; camera / view
  layout/           plan moves, uploaded room size, 3D moves for Unreal; layout / room / moves
  voice/            POST /voice: speech (Whisper, Piper), dialogue memory, intent rules
  headtrack/        head tracker process, camera frames in, head positions out
  fixtures/         the running water: shower and basin tap on / off, flush, shower head angle; water / tap / flush / angle
  tile/             the Tile studio's custom wall tile: POST / GET /tile-image (in memory only); tile
  floorplan/        POST /floorplan: runs the floor-plan reader
  snapshot/         the state message a screen gets on connect, from each feature's part
  pages/            /, /tv (built pages), /app/*, /assets/*; the pages' Content-Security-Policy
  stream/           /stream/*, /stream-ws (Pixel Streaming pass-through)
  health/           GET /health
  integration/      tests of the whole server over HTTP and WebSocket, one file per feature
```

**Who depends on whom** (arrows point to what is used; nothing points back):

```
voice ──► room ──► catalogue          layout ──► room, catalogue
headtrack, fixtures, floorplan, snapshot, pages, stream, health, view ──► core only
tile ──► catalogue (the Category type)
room emits events (changed, session-ended); layout, view, voice, headtrack, fixtures and tile listen to them
app.ts hands snapshot each feature's state() (room, view, layout, headtrack, fixtures, tile), so snapshot imports none of them
```

The pages follow the same idea: `tablet/src/features/<feature>/` (the TV page's: stream, look, intro, plan,
upload, headtrack, fixtures (buttons and the water's sounds), session, screen; the phone's: catalogue, viewer3d, voice,
look, fixtures, tile, plan, upload, intro, session, status), `tablet/src/core/` (connection, room state store, API, message types from `schema/`; only `core/` talks to
the network), and one entry per page (`tablet/src/phone/`, `tablet/src/tv/`). The plan's drawing (`assets/plan.js`), the upload card (`assets/upload.js`)
and the 3D viewer (`assets/model3d.js`, generated) are still plain scripts both pages load; the `plan`, `upload` and
`viewer3d` features wrap them.

## 10. Planned (after the refactor, each with its own plan)

- **Full state and Unreal replies.** The server sends the whole room state with a version number instead
  of one message per change, and Unreal answers `hello {appVersion, protocolVersion}`,
  `applied {version}` and `error {version, message}`. The state's shape (the original design nested
  `{product, finish}` per fitting) is decided in that plan.
- **New room features:** floor tiles, and a path-traced 4K capture with save and share. (The running shower and
  tap are built: water baked in Blender, played by Unreal, the sound made on the TV page.)

## 11. Future scope (not decided)

- **Language model fallback** for sentences the keyword rules don't understand (local llama.cpp/Ollama,
  JSON-constrained; engineering rules §8 on language models apply).
- **Remote access hardening:** a login in front of the tunnel (Cloudflare Access) and a TURN server
  (coturn) so video works on strict networks.
- **Many sites:** local rendering at each client site, managed centrally (agent, monitoring, updates,
  licensing): [`deployment-proposal.md`](deployment-proposal.md). Nothing from it is built unless asked,
  but every change must stay compatible with it (engineering rules §18). What scaling needs, item by item, with its
  status: [`BUILD_FOR_SCALE.md`](BUILD_FOR_SCALE.md).

## 12. Gotchas

- **The microphone needs HTTPS.** The tunnel provides it; locally, use mkcert or `localhost`.
- **Audio formats differ by device** (iPad AAC/MP4, Android WebM); ffmpeg normalises everything.
- **One GPU is shared** by Unreal, the video encoder and Whisper. Keep models small.
- **Strict networks need TURN** for the video; STUN alone fails in some offices and hotels.
- **Browsers block sound until the first tap or click**, so the TV page shows a "Sound on" button.
- **Package scripts must stay plain ASCII:** Windows PowerShell 5.1 misreads other characters.

## 13. Glossary

| Term | Meaning |
|---|---|
| Category | One changeable thing: `tap`, `walltile`, `tapfinish`, ... |
| Option / value | One choice for a category: `B`, `Grey`, `Brass` |
| Finish | A piece's colour or metal, its own category (`tapfinish`) |
| Pairing rule | Vox rectangle basin ↔ wall-mounted tap |
| Layout | Moves made on the 2D plan (mm offsets, quarter turns) |
| Moves | The same moves converted for Unreal (cm, yaw, stretch) |
| Room | Size and door from an uploaded floor plan |
| End session | Reset for the next visitor |
| Feature module | A folder owning one feature end to end (route → controller → service → rules) |
| Front door | A feature's `index.ts`: the only file other features may import |
| `core/` | Shared infrastructure, no feature logic |
| Pixel Streaming | Unreal's video stream to a browser over WebRTC |
