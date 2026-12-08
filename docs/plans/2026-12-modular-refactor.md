# Plan: modular refactor

| | |
|---|---|
| **Started** | 2026-12-08 |
| **Goal** | Turn the control server into a **modular monolith** (one folder per feature, each with routes → controller → service → rules), move the pages to React, split the tools and Unreal code, all on the agreed stack and **without changing behaviour** |
| **Rules** | `CLAUDE.md` and `docs/rules/engineering-rules.md` |
| **Architecture** | `docs/architecture/overview.md` (today, target §9, planned §10) |

## How we work

- **No behaviour changes.** JSON messages, URLs, ports and what the room does stay exactly the same. Unreal, the phone and the TV must not notice. Rebuilt pages (React) must look and behave as they do today.
- **One feature per phase.** Each phase moves one or two whole features out of `server.ts` into finished feature folders, so every PR shows real structure. Groundwork is added only as the feature needs it.
- **Strangler pattern:** from phase 2 the server runs on Express; migrated features are mounted as routers, and everything not yet migrated still runs through the old `server.ts` handler, mounted last. `server.ts` shrinks every phase and is deleted in phase 8.
- **One phase = one branch + one PR** (`refactor/<area>`), Conventional Commits, tests green after every commit.
- **After each phase:** run the checks, update the progress table and the handoff, update `docs/architecture/overview.md` if the structure changed, report with numbers, and **stop for review**.
- The integration tests (`control-server/src/test.ts`) test the server from the outside, so they keep passing unchanged while code moves underneath. Each feature gets its own unit tests.
- Planned features (overview §10) are built **after** the refactor, each with its own plan. The refactor's message contract only leaves room for them (e.g. a version field).

## Starting a phase (each phase runs in its own new chat)

1. Read `CLAUDE.md`, `docs/rules/engineering-rules.md`, `docs/architecture/overview.md` §9 and this plan (decisions, open questions, handoff).
2. Take the next phase marked *Not started* (or the one the owner names). Mark it *In progress*.
3. **Tell the owner what the phase will deliver:** which feature folders will exist at the end, which routes and messages move, what stays in `server.ts`.
4. `git switch main && git pull`, then create the phase branch.
5. Do only that phase. Decide technical details yourself and record them in **Decisions**; ask the owner (with a recommendation) about anything product-facing.
6. When done: run the checks, fill in the status (with test counts), update **Handoff**, and report: what changed, numbers, what wasn't verified, decisions taken, decisions needed. Then stop.

## Baseline (2026-12-08, before any change)

| Measure | Value |
|---|---|
| `npm test` (control-server) | **47 tests, 47 pass**, ~30 s |
| Largest files (lines) | `plan.js` 984 · `index.html` 740 · `server.ts` 591 · `build_level.py` 563 · `intent.ts` 424 · `test.ts` 420 · `CommandBusClient.cpp` 330 · `tv.html` 307 |
| Logging | bare `console.*` |
| Config | `process.env` read in `server.ts` and `voice.ts` |
| Python / C++ / page tests | none |

## Tech stack

| Part | Today | Target | Phase |
|---|---|---|---|
| Control server | Node + TypeScript, Node's own `http`, `ws` | Node LTS + TypeScript, **Express 5**, `ws` on the same HTTP server | 2 (Express), 2–8 (features) |
| Logging | pino | pino + request logging with request ids | Done; requests in 9 |
| Message contract | Hand-written checks in `server.ts` | **JSON Schema** in `schema/`, checked with **Ajv**, TypeScript types generated; Unreal mirrors it in C++ | 2 (set-up), each feature its own messages; C++ in 14 |
| Database | None | **Prisma**, once a database is added | Not in this refactor |
| Phone and TV pages | Plain HTML + inline JS | **React + TypeScript + Vite**, built into `tablet/dist`, served by Express | 11–12 |
| Tests | `node:test` | `node:test` (server), **Vitest + Testing Library** (pages) | With each phase |
| Lint, format, coverage | None | ESLint + Prettier (+ Ruff), coverage floors, one `npm run check` | 9 |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-08 | Refactor **everything**: control server, pages, plan maths, Python tools, Unreal C++ and level script | Owner wants the whole project modular |
| 2026-12-08 | Product options come from `catalogue.json`, not a hand-typed list in `intent.ts` | One source of truth; a new product = edit the JSON only. Checked: the lists match today in the same order |
| 2026-12-08 | Logger: **pino** | Standard JSON logs, simple setup, readable in development via `pino-pretty`; fits shipping logs to a central server later |
| 2026-12-08 | ~~Pages: no build step, native ES modules~~ **Superseded** the same day by React + Vite | — |
| 2026-12-08 | `plan.js`: **keep the server loading it in a sandbox**, but split the maths into its own file; the server loads only the maths | Lowest risk; keeps 2D plan and 3D room in agreement. How the React pages share it is settled in phase 11 |
| 2026-12-08 | `tablet/assets/model3d.js` is generated (from `tools/viewer3d/`) and is **not** refactored by hand | Generated code is regenerated, never edited |
| 2026-12-08 | ~~Control server layered by folder (`routes/`, `controllers/`, `services/`, `domain/`)~~ **Superseded** the same day by the modular monolith (below) | — |
| 2026-12-08 | Finish categories = names ending in `finish` (`isFinish()` in `catalogue/`), not a `kind` field | Leaves `catalogue.json` and `GET /catalogue` unchanged; a unit test pins the five finishes |
| 2026-12-08 | Logs are JSON on stdout everywhere; readable only through `npm run dev` (piped to `pino-pretty`, a dev dependency) | Keeps the client package small; JSON is what a central server will collect |
| 2026-12-08 | A bad env value (e.g. `PORT=abc`) now stops start-up instead of falling back to the default | Rulebook §0.4 / §6: fail loudly. Empty values still count as unset, as before |
| 2026-12-08 | The client package installs the server's runtime packages with `npm ci --omit=dev` instead of copying `node_modules/ws` | pino brings its own dependencies; the lockfile is the single list |
| 2026-12-08 | HTTP framework: **Express 5** (not Fastify as in the original design) | Owner's choice |
| 2026-12-08 | Database access: **Prisma**, whenever a database is added | Owner's choice |
| 2026-12-08 | Phone and TV pages: **React + TypeScript + Vite**, as in the original design | Owner's choice |
| 2026-12-08 | Messages: **JSON Schema** contract with generated types, as in the original design | One contract for server, pages and Unreal; describes today's messages, doesn't change them |
| 2026-12-08 | **Modular monolith:** one folder per feature, each with routes → controller → service → rules; `core/` for infrastructure only; features import each other only through `index.ts`; one-way dependencies, events for the way back (rules §4.1) | Owner's choice after weighing layer-first vs feature-first: features can grow without spreading across folders, and shared code has clear rules |
| 2026-12-08 | **One feature per phase**, with the old `server.ts` handler mounted behind the migrated routers until it is empty | Owner wants visible structure from every PR; keeps each PR small and the demo working |
| 2026-12-08 | Lint/format, coverage floors, request ids + security headers and LF line endings are added together in one later **tooling foundations** phase (9) | Owner's choice; keeps feature phases focused |
| 2026-12-08 | Planned features (full state + Unreal replies; shower, floor tiles, 4K capture) come **after** the refactor | Owner's choice: the refactor changes no behaviour |
| 2026-12-08 | Docs organised: `docs/architecture/` (overview, protocol, deployment proposal), `docs/rules/` (rulebook, tailored to Inhabit), `docs/plans/`; `CLAUDE.md` is a short hub; docs are written for the team as well as Claude | Owner's choice |
| 2026-12-08 | Claude decides technical details within the stack and records them; asks first about anything product-facing (rules §1) | Owner's choice |

## Target structure

The feature map, dependency directions and page structure are in `docs/architecture/overview.md` §9.2;
the rules in `docs/rules/engineering-rules.md` §4.1. Below: what each feature folder holds, and where
today's code goes.

### A feature folder

```
room/
  index.ts                 front door: what other features may use (RoomSession type, events, ...)
  room.routes.ts           Express router (GET /state) + WebSocket handlers (set, undo, end-session), with validation
  room.controller.ts       calls the service, sends replies and broadcasts
  room.service.ts          RoomSession: choices, undo history; returns the messages to send
  pairing.ts               pure rule: Vox basin needs a wall tap
  room.events.ts           changed, session-ended
  room.schema.json         JSON Schema for its messages (or schema/room/*.json; settled in phase 2)
  room.service.test.ts, pairing.test.ts, ...
```

### `core/`

```
core/
  config.ts                (moved from src/config.ts)
  logger.ts                (moved from src/logger.ts)
  errors.ts                typed errors + the Express error handler (today's reply shapes)
  validate.ts              Ajv: checks an HTTP body or WebSocket message against its schema
  ws-hub.ts                connections, broadcast, routes each message type to the feature that registered it
  http.ts                  size-limited body, not-found handler (empty 404, as today)
  events.ts                the small typed event bus features use
```

### Where today's code goes

| Today | Goes to | Phase |
|---|---|---|
| `src/config.ts`, `src/logger.ts` | `core/` | 2 |
| `src/catalogue/` | `catalogue/` + `catalogue.routes.ts` (GET /catalogue) | 2 |
| `readBody`, `sendJson`, 404, error replies | `core/http.ts`, `core/errors.ts` | 2 |
| `createServer`, the `upgrade` handler, `wss.on("connection")` | `app.ts`, `core/ws-hub.ts` | 2 |
| `isSetCommand`, state, history, `applySet`, `applyUndo`, `endSession`, `pairing()` | `room/` | 3 |
| camera and view handling | `view/` | 4 |
| `parseLayout`, `parseRoom`, `loadPlan`, `movesFor`, layout and room messages | `layout/` | 4 |
| `onVoice`, dialogues, `voice.ts`, `intent.ts` (moved whole) | `voice/`, `voice/speech/`, `voice/intent/` | 5 |
| `intent.ts` split into vocabulary, fuzzy, resolve, handle, addressed | `voice/intent/` | 6 |
| `setHeadtrack`, `headFrame` | `headtrack/` | 7 |
| `readFloorPlan`, `POST /floorplan` | `floorplan/` | 7 |
| `serveAsset`, page handlers | `pages/` | 8 |
| `proxyStream`, `proxyStreamSocket` | `stream/` | 8 |
| what's left of `server.ts` | deleted | 8 |

**Express must not change replies.** Turn off `X-Powered-By`; replace Express's HTML 404 and error pages
with today's empty 404 and JSON errors; keep today's flat asset folder and extension allow-list instead of
`express.static`'s defaults; the WebSocket upgrade stays on the same HTTP server with `/stream-ws` still
proxied. `test.ts` covers these.

### `tablet/` (phases 11–12)

```
tablet/
  package.json, vite.config.ts   two pages in one build: index.html (phone), tv.html (TV) → tablet/dist
  src/
    core/                        connection (WebSocket + reconnect), room state store, API calls, generated types
    features/                    catalogue, viewer3d, look, plan, voice, session, intro, headtrack, upload
                                 (each: components, hooks, tests; only core/ talks to the network)
    phone/main.tsx, tv/main.tsx  page entries: put features together
  assets/                        videos, thumbnails, plan.json, lights.json, models, model3d.js (generated),
                                 plan-core.js (maths; also loaded by the server)
```

URLs stay the same (`/`, `/tv`, `/assets/...`).

### Python tools, Unreal, level script

- `tools/headtrack/`: split the pure maths (`head_from`, `OneEuro` filter) from the frame I/O loop; add unit tests.
- `tools/floorplan/`: split image loading, door finding and number fitting from the model call; add unit tests for the pure parts.
- `unreal/Scripts/build_level.py` → a small package: `materials.py`, `meshes.py`, `lights.py`, `walls.py`, `variants.py`, with `build_level.py` as the entry point.
- `unreal/Source/CommandBusClient/`: separate the connection, message parsing (C++ structs matching `schema/`) and the appliers (variants, moves, camera/head).
- `blender/` scripts are already small; out of scope unless asked.

## Phases and progress

| # | Branch | Delivers | Status |
|---|---|---|---|
| 1 | `refactor/foundations` | Groundwork only, no feature folders yet: `config.ts`, `logger.ts` (pino), `catalogue/` with options from the JSON; `console.*` replaced; `main.ts` | Done, awaiting review: **61 tests, 61 pass** (47 existing + 14 new), build clean |
| 2 | `refactor/express-core` | Express 5 app (`app.ts`), `core/` (config, logger moved; errors, validation, WebSocket hub, events), `schema/` set-up with Ajv and generated types; **`catalogue/` and `health/` as the first complete features** (GET /catalogue, new GET /health); old handler mounted behind them; boundary test; `command-protocol.md` option tables brought in line with `catalogue.json` | Not started |
| 3 | `refactor/room` | **`room/`**: choices, undo, pairing, end-session; GET /state; `set`, `undo`, `end-session` messages and schemas | Not started |
| 4 | `refactor/view-layout` | **`view/`** (camera, view) and **`layout/`** (layout, room, 3D moves; listens to room events) | Not started |
| 5 | `refactor/voice` | **`voice/`**: POST /voice, dialogue memory, `speech/` (Whisper, Piper, ffmpeg), `intent/` (moved whole) | Not started |
| 6 | `refactor/intent` | `voice/intent/` split into vocabulary, fuzzy, resolve, handle, addressed; `intent.test.ts` unchanged | Not started |
| 7 | `refactor/headtrack-floorplan` | **`headtrack/`** and **`floorplan/`** | Not started |
| 8 | `refactor/pages-stream` | **`pages/`** and **`stream/`**; `server.ts` deleted; `test.ts` split by feature | Not started |
| 9 | `chore/tooling-foundations` | ESLint + Prettier (+ Ruff), one `npm run check`, coverage floors, request ids + request logging + security headers, `.gitattributes` for LF; each in its own commit | Not started |
| 10 | `refactor/plan-core` | Split `plan.js` into `plan-core.js` (maths) and the drawing / editing code; server loads only the core | Not started |
| 11 | `refactor/tablet-react-tv` | Vite + React + TS set-up in `tablet/`, served by Express; **TV page** rebuilt as features; Vitest + Testing Library | Not started |
| 12 | `refactor/tablet-react-phone` | **Phone page** rebuilt as features (catalogue, 3D viewer, look dial, plan, voice) | Not started |
| 13 | `refactor/python-tools` | Head tracker and floor-plan reader split + unit tests | Not started |
| 14 | `refactor/unreal` | `build_level.py` package; `CommandBusClient` split, message structs matching `schema/` | Not started |

## Verification per phase

| Phase | How it's checked |
|---|---|
| 1–10 | `npm test` passes (47 existing + new unit tests); `npm run build` clean; demo smoke test: start, change a tap by phone and by voice, undo, move a fitting on the plan, end session |
| 9 | Also: `npm run check` passes with zero warnings; coverage floors recorded |
| 11–12 | Page tests (Vitest) pass; smoke test on phone (incl. iPad Safari) and TV: catalogue, 3D viewer, look dial, plan, voice, head tracking, end session; pages look as before (side-by-side screenshots) |
| 13 | New Python unit tests; head tracking and plan upload still work in the demo |
| 14 | **Owner check needed:** C++ compiles in Unreal and the level rebuilds identically; can't be verified from the command line here |

## Open questions (to settle when the phase starts)

- **Phase 2:** where schemas live: one `schema/` folder at the repo root (shared with Unreal and the pages) or one file per feature. Recommendation: `schema/` at the root, one file per message, because Unreal and the pages read the same files. Generate TS types with `json-schema-to-typescript`.
- **Phase 2:** `docs/architecture/command-protocol.md`'s option table is out of date (lists `tap` A–B and `walltile` Beige, Grey; `catalogue.json` has A–D and five tiles). Fix the doc to match the code when writing the schemas.
- **Phase 11:** build output and URLs: keep `/assets/...` for videos and models, let Vite hash only its own JS/CSS; how the pages load `plan-core.js` (ES module import vs the global the server's sandbox needs). The client package and `start-demo.ps1` gain a page build step.
- **Phase 13:** Python test runner: stdlib `unittest` (nothing to install) or `pytest`. Recommendation: `unittest`, since the tools use an embedded Python from `tools/bin/`.
- **Phase 14:** Can the owner build the Unreal project and rebuild the level after the change, to verify it?
- **Database (later, not this refactor):** which database Prisma talks to (Postgres for row-level security, or SQLite on an offline site PC). Decide when the first table is needed.

## Handoff

**Done:** Phase 1 (`refactor/foundations`): `src/config.ts`, `src/logger.ts` (`componentLogger()`, `reportError()`), `src/catalogue/` (with `catalogue.json`), `src/main.ts` as the entry (`dist/main.js`). No `process.env` outside `config.ts`, no `console.*` in `src/`. `npm test` runs `"dist/**/*test.js"`, so tests in sub-folders count.

**Phase 1 not verified:** the demo smoke test (phone, voice, undo, plan move) and `tools/make-package.ps1` end to end (needs the cooked Unreal build). Checked instead: the server starts from `dist/main.js`, serves `/`, `/state`, `/catalogue`; `PORT=abc` exits 1; the package's `npm ci --omit=dev` step works in a temp folder.

**After phase 1 the owner reset the target and the docs:** modular monolith (feature folders), one feature per phase, a later tooling phase, planned features after the refactor; docs reorganised (`docs/architecture/`, `docs/rules/`, short `CLAUDE.md`). Phase 1's code is unchanged; phase 2 moves `config.ts` and `logger.ts` into `core/` and turns `catalogue/` into a full feature.

**Notes for later phases:** `server.ts` is 580 lines (was 591), `intent.ts` 379 (was 424). `server.ts` still holds component loggers for `layout`, `headtrack`, `voice` and `floorplan`; they move with their features. All logs go to stdout now (warnings used to go to stderr, so the package's `server-errors.log` only gets crashes).

**Next:** phase 2, `refactor/express-core`, after the phase 1 PR is reviewed and merged.
