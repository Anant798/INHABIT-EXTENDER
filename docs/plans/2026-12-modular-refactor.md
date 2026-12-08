# Plan: modular refactor

| | |
|---|---|
| **Started** | 2026-12-08 |
| **Goal** | Break the codebase into small, single-purpose modules with production foundations (config, logging, tests), **without changing behaviour** |
| **Rules** | `CLAUDE.md` and `docs/engineering-rules.md` |

## How we work

- **No behaviour changes.** JSON messages, URLs, ports and what the room does stay exactly the same. Unreal, the phone and the TV must not notice.
- **One phase = one branch + one PR** (`refactor/<area>`), Conventional Commits, tests green after every commit.
- **After each phase:** run the checks, update the progress table and the handoff note below, report with numbers, and **stop for review** before starting the next phase.
- The existing integration tests (`control-server/src/test.ts`) test the server from the outside, so they must keep passing unchanged while code moves underneath. New unit tests are added for each module that gets pulled out.

## Starting a phase (each phase runs in its own new chat)

1. Read `CLAUDE.md`, `docs/engineering-rules.md` and this plan (decisions, open questions, handoff).
2. Take the next phase marked *Not started* (or the one the owner names). Mark it *In progress*.
3. `git switch main && git pull`, then create the phase branch.
4. Do only that phase. Ask the owner (with a recommendation) when a decision is theirs; record the answer in **Decisions**.
5. When done: run the checks, fill in the status (with test counts), update **Handoff**, and report to the owner: what changed, numbers, what wasn't verified, decisions needed. Then stop.

## Baseline (2026-12-08, before any change)

| Measure | Value |
|---|---|
| `npm test` (control-server) | **47 tests, 47 pass**, ~30 s |
| Largest files (lines) | `plan.js` 984 · `index.html` 740 · `server.ts` 591 · `build_level.py` 563 · `intent.ts` 424 · `test.ts` 420 · `CommandBusClient.cpp` 330 · `tv.html` 307 |
| Logging | bare `console.*` |
| Config | `process.env` read in `server.ts` and `voice.ts` |
| Python / C++ / page tests | none |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-08 | Refactor **everything**: control server, pages, plan maths, Python tools, Unreal C++ and level script | Owner wants the whole project modular |
| 2026-12-08 | Product options come from `catalogue.json`, not a hand-typed list in `intent.ts` | One source of truth; a new product = edit the JSON only. Checked: the lists match today in the same order |
| 2026-12-08 | Logger: **pino** | Standard JSON logs, simple setup, readable in development via `pino-pretty`; fits shipping logs to a central server later |
| 2026-12-08 | Pages: **no build step**. Split into native ES modules (`<script type="module">`) and separate CSS files | Pages are small; edit and refresh, no tooling. A build step can be added later if they grow |
| 2026-12-08 | `plan.js`: **keep the server loading it in a sandbox**, but split the maths into its own file; the server loads only the maths | Lowest risk; keeps 2D plan and 3D room in agreement; works without a build step |
| 2026-12-08 | `tablet/assets/model3d.js` is generated (from `tools/viewer3d/`) and is **not** refactored by hand | Generated code is regenerated, never edited |
| 2026-12-08 | Finish categories = names ending in `finish` (`isFinish()` in `catalogue/`), not a `kind` field | Leaves `catalogue.json` and `GET /catalogue` unchanged; a unit test pins the five finishes |
| 2026-12-08 | Logs are JSON on stdout everywhere; readable only through `npm run dev` (piped to `pino-pretty`, a dev dependency) | Keeps the client package small; JSON is what a central server will collect |
| 2026-12-08 | A bad env value (e.g. `PORT=abc`) now stops start-up instead of falling back to the default | Rulebook §0.4 / §6: fail loudly. Empty values still count as unset, as before |
| 2026-12-08 | The client package installs the server's runtime packages with `npm ci --omit=dev` instead of copying `node_modules/ws` | pino brings its own dependencies; the lockfile is the single list |

## Target structure

### `control-server/src/`

```
main.ts                start-up only: config, logger, listen
app.ts                 wires the modules together (replaces createServer)
config.ts              every env var, with defaults; the only place reading process.env; refuses bad values
logger.ts              pino instance + child loggers per component + reportError()

catalogue/             catalogue.json, CATEGORIES, OPTIONS (from the JSON), NAMES, optionName, modelNumber
protocol/              message types + validators: set, undo, camera, view, layout, room, headtrack, end-session
room/                  pure logic, no network or files
  session.ts           RoomSession: choices, camera, view, layout, room size, undo history; methods return
                       the messages to send instead of sending them
  pairing.ts           Vox basin / wall-tap rule
layout/                loads plan maths (sandbox), movesFor() → Unreal moves
intent/                vocabulary.ts, fuzzy.ts, resolve.ts, handle.ts, addressed.ts, index.ts
voice/                 stt.ts (Whisper), tts.ts (Piper), binaries.ts (tool paths), dialogue.ts (per-session pending question)
headtrack/tracker.ts   starts/stops the Python tracker, passes frames, emits head positions
floorplan/reader.ts    runs read_plan.py
http/                  body.ts, respond.ts, static.ts, stream-proxy.ts, router.ts, routes/{state,catalogue,voice,floorplan,health}.ts
ws/hub.ts              connections, broadcast, dispatch each message type to its handler
```

`RoomSession` is an object rather than local variables inside `createServer`: today there is one per server, and later one server can hold one per site, with tenant and site ids attached.

### `tablet/`

```
index.html, tv.html    markup only
assets/css/            phone.css, tv.css, plan.css (exists)
assets/js/shared/      connection.js (WebSocket + reconnect), catalogue.js, intro.js, upload.js
assets/js/phone/       main.js, catalogue-panel.js, viewer3d.js, look-dial.js, plan-sheet.js, voice.js
assets/js/tv/          main.js, look.js, plan-view.js, headtrack-camera.js, session.js
assets/plan/           plan-core.js (maths: geometry, layout, moves3d, resize, doorLayout; loaded by the server too)
                       plan-render.js (SVG drawing), plan-interact.js (drag, turn, snap)
```

`plan-core.js` stays a classic script that sets one global, because the server loads it in a sandbox. Everything else on the pages becomes an ES module.

### Python tools, Unreal, level script

- `tools/headtrack/`: split the pure maths (`head_from`, `OneEuro` filter) from the frame I/O loop; add unit tests.
- `tools/floorplan/`: split image loading, door finding and number fitting from the model call; add unit tests for the pure parts.
- `unreal/Scripts/build_level.py` → a small package: `materials.py`, `meshes.py`, `lights.py`, `walls.py`, `variants.py`, with `build_level.py` as the entry point.
- `unreal/Source/CommandBusClient/`: separate the connection, message parsing and the appliers (variants, moves, camera/head).
- `blender/` scripts are already small; out of scope unless asked.

## Phases and progress

| # | Branch | Work | Status |
|---|---|---|---|
| 1 | `refactor/foundations` | `config.ts`, `logger.ts` (pino), `catalogue/` with options from the JSON; replace `console.*`; `main.ts` | Done, awaiting review: **61 tests, 61 pass** (47 existing + 14 new), build clean |
| 2 | `refactor/protocol` | `protocol/` types and validators + unit tests | Not started |
| 3 | `refactor/room-session` | `room/` (state, undo, pairing, end-session) as pure code + unit tests | Not started |
| 4 | `refactor/services` | `voice/`, `headtrack/`, `floorplan/`, `layout/`, stream proxy, static files | Not started |
| 5 | `refactor/transport` | `http/` routes, `ws/hub.ts`, `app.ts`; delete `server.ts`; add `/health`; split `test.ts` by feature | Not started |
| 6 | `refactor/intent` | Split `intent.ts` into `intent/`; `intent.test.ts` unchanged | Not started |
| 7 | `refactor/plan-core` | Split `plan.js` into `plan-core.js` / `plan-render.js` / `plan-interact.js`; server loads only the core | Not started |
| 8 | `refactor/tablet` | CSS and JS out of `index.html` and `tv.html` into modules | Not started |
| 9 | `refactor/python-tools` | Head tracker and floor-plan reader split + unit tests | Not started |
| 10 | `refactor/unreal` | `build_level.py` package; `CommandBusClient` split | Not started |
| 11 | `docs/refactor` | Update `docs/project-overview.md`, `README.md`, `CLAUDE.md` file map | Not started |

## Verification per phase

| Phase | How it's checked |
|---|---|
| 1–7 | `npm test` passes (47 existing + new unit tests); `npm run build` clean; demo smoke test: start, change a tap by phone and by voice, undo, move a fitting on the plan |
| 8 | Smoke test on phone (incl. iPad Safari) and TV: catalogue, 3D viewer, look dial, plan, voice, head tracking, end session |
| 9 | New Python unit tests; head tracking and plan upload still work in the demo |
| 10 | **Owner check needed:** C++ compiles in Unreal and the level rebuilds identically; can't be verified from the command line here |

## Open questions (to settle when the phase starts)

- **Phase 9:** Python test runner: stdlib `unittest` (nothing to install) or `pytest`. Recommendation: `unittest` for now, since the tools use an embedded Python from `tools/bin/`.
- **Phase 10:** Can the owner build the Unreal project and rebuild the level after the change, to verify it?

## Handoff

**Done:** plan written; baseline recorded. Phase 1 (`refactor/foundations`): `src/config.ts`, `src/logger.ts` (`componentLogger()`, `reportError()`), `src/catalogue/` (with `catalogue.json`), `src/main.ts` as the entry (`dist/main.js`). No `process.env` outside `config.ts`, no `console.*` in `src/`. `npm test` now runs `"dist/**/*test.js"`, so tests in sub-folders count.

**Phase 1 not verified:** the demo smoke test (phone, voice, undo, plan move) and `tools/make-package.ps1` end to end (needs the cooked Unreal build). Checked instead: the server starts from `dist/main.js`, serves `/`, `/state`, `/catalogue`; `PORT=abc` exits 1; the package's `npm ci --omit=dev` step works in a temp folder.

**Notes for later phases:** `server.ts` is 580 lines (was 591), `intent.ts` 379 (was 424). `server.ts` still holds component loggers for `layout`, `headtrack`, `voice` and `floorplan`; they move with their code in phase 4. All logs go to stdout now (warnings used to go to stderr, so the package's `server-errors.log` only gets crashes).

**Next:** phase 2, `refactor/protocol`, after phase 1 is reviewed and merged.
