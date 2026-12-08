# Plan: modular refactor

| | |
|---|---|
| **Started** | 2026-12-08 |
| **Goal** | Break the codebase into small, single-purpose modules on the agreed tech stack, with production foundations (config, logging, tests), **without changing behaviour** |
| **Rules** | `CLAUDE.md` and `docs/rules/engineering-rules.md` |
| **Design reference** | `docs/architecture/overview.md` (the original design plan). Where the code differs from it, the code is the source of truth; differences are listed below, not "fixed" |

## How we work

- **No behaviour changes.** JSON messages, URLs, ports and what the room does stay exactly the same. Unreal, the phone and the TV must not notice. Rebuilt pages (React) must look and behave as they do today.
- **One phase = one branch + one PR** (`refactor/<area>`), Conventional Commits, tests green after every commit.
- **After each phase:** run the checks, update the progress table and the handoff note below, report with numbers, and **stop for review** before starting the next phase.
- The existing integration tests (`control-server/src/test.ts`) test the server from the outside, so they must keep passing unchanged while code moves underneath. New unit tests are added for each module that gets pulled out.

## Starting a phase (each phase runs in its own new chat)

1. Read `CLAUDE.md`, `docs/rules/engineering-rules.md`, this plan (stack, decisions, open questions, handoff) and, for context, `docs/architecture/overview.md`.
2. Take the next phase marked *Not started* (or the one the owner names). Mark it *In progress*. Tell the owner which layer(s) of the target structure the phase builds.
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

## Tech stack

| Part | Today | Target | When |
|---|---|---|---|
| Control server | Node + TypeScript, Node's own `http`, `ws` | Node LTS + TypeScript, **Express 5**, `ws` on the same HTTP server | Phase 5 |
| Logging | pino | pino + `pino-http` (one line per request, request ids) | Done; `pino-http` in phase 5 |
| Message contract | Hand-written checks in `server.ts` | **JSON Schema** files in `schema/`, validated with **Ajv**; TypeScript types generated from them; Unreal mirrors them as C++ structs | Phase 2 (C++ in phase 11) |
| Database | None | **Prisma** for anything database-related, once a database is added (rules in `CLAUDE.md`) | Not in this refactor |
| Phone and TV pages | Plain HTML + inline JS | **React + TypeScript + Vite**, built into `tablet/dist` and served by Express | Phases 8–9 |
| Tests | `node:test` | `node:test` for the server; **Vitest + Testing Library** for the pages | With each phase |
| Voice | ffmpeg → whisper.cpp → keyword rules → Piper | Same | — |
| Renderer | UE 5.7, C++ `CommandBusClient` | Same, split into modules | Phase 11 |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-08 | Refactor **everything**: control server, pages, plan maths, Python tools, Unreal C++ and level script | Owner wants the whole project modular |
| 2026-12-08 | Product options come from `catalogue.json`, not a hand-typed list in `intent.ts` | One source of truth; a new product = edit the JSON only. Checked: the lists match today in the same order |
| 2026-12-08 | Logger: **pino** | Standard JSON logs, simple setup, readable in development via `pino-pretty`; fits shipping logs to a central server later |
| 2026-12-08 | ~~Pages: no build step, native ES modules~~ **Superseded** the same day by React + Vite (below) | — |
| 2026-12-08 | `plan.js`: **keep the server loading it in a sandbox**, but split the maths into its own file; the server loads only the maths | Lowest risk; keeps 2D plan and 3D room in agreement. How the React pages share it is settled in phase 8 |
| 2026-12-08 | `tablet/assets/model3d.js` is generated (from `tools/viewer3d/`) and is **not** refactored by hand | Generated code is regenerated, never edited |
| 2026-12-08 | Control server is **layered: routes → controllers → services → domain**, with the import rules in *Target structure* | Owner's definition of modular: each request's path is easy to follow, and each layer can be tested alone |
| 2026-12-08 | Finish categories = names ending in `finish` (`isFinish()` in `catalogue/`), not a `kind` field | Leaves `catalogue.json` and `GET /catalogue` unchanged; a unit test pins the five finishes |
| 2026-12-08 | Logs are JSON on stdout everywhere; readable only through `npm run dev` (piped to `pino-pretty`, a dev dependency) | Keeps the client package small; JSON is what a central server will collect |
| 2026-12-08 | A bad env value (e.g. `PORT=abc`) now stops start-up instead of falling back to the default | Rulebook §0.4 / §6: fail loudly. Empty values still count as unset, as before |
| 2026-12-08 | The client package installs the server's runtime packages with `npm ci --omit=dev` instead of copying `node_modules/ws` | pino brings its own dependencies; the lockfile is the single list |
| 2026-12-08 | HTTP framework: **Express 5** (not Fastify as in `docs/architecture/overview.md`) | Owner's choice |
| 2026-12-08 | Database access: **Prisma**, whenever a database is added | Owner's choice; schema and migrations in one place |
| 2026-12-08 | Phone and TV pages: **React + TypeScript + Vite**, as in `docs/architecture/overview.md` | Owner's choice: use the stack from the design plan |
| 2026-12-08 | Messages: **JSON Schema** contract with generated types, as in `docs/architecture/overview.md` | One contract for server, pages and Unreal (rulebook §4); describes today's messages, doesn't change them |

## Differences between the code and `docs/architecture/overview.md`

The code wins. The refactor **does not** change any of these; each one becomes a feature only if the owner asks.

| Topic | `docs/architecture/overview.md` | The code today |
|---|---|---|
| Messages | `command {id, action, target?, value?}`; actions `set_product`, `set_finish`, `set_tile`, ... | `set {category, value}`, `undo`, `camera`, `view`, `layout`, `room`, `headtrack`, `end-session` (`docs/architecture/command-protocol.md`) |
| Full state | Server always sends the full state | Full `state` on connect, then one message per change |
| State shape | Nested `{product, finish}` per fitting, `floorTile`, `showerRunning`, `version` | Flat categories, each finish its own category (`tapfinish`, ...); no floor tile, shower water or version |
| Unreal replies | `hello`, `applied`, `error`, `capture_done`; server sends `apply_state`, `capture` | Unreal only receives; none of these messages exist |
| Voice intent | Keyword parser + local language model fallback | Keyword rules only, no language model (team decision, see `intent.ts`) |
| Reset | `defaults.json` | `end-session` returns every item to its first catalogue option |
| Remote video | Cloudflare Access login, TURN server (coturn) | cloudflared tunnel; only public STUN servers in `tools/stream-peer-options.json` (no TURN) |
| Repo layout | `/server`, `/control-app`, `/view-page`, `/schema`, `/catalogue` | `control-server/`, `tablet/`, `tools/`, `unreal/`, `blender/` (kept; `schema/` added in phase 2) |
| Server framework | Fastify | Node `http` today; Express from phase 5 (owner's choice) |
| Built since the design | — | Head tracking, floor-plan upload, 2D plan with moves, look-around camera, TV page, 3D model viewer |

## Target structure

### `control-server/src/`: routes → controllers → services → domain (Express)

A request (HTTP) or a message (WebSocket) enters through a **route**, is handled by a **controller**, the
work is done by a **service**, and the rules are pure **domain** code.

```
main.ts                     start-up only: config, logger, (licence check later), listen
app.ts                      composition root: creates the services and controllers, builds the Express app,
                            mounts the routes and middleware, attaches the WebSocket hub. The only place
                            that constructs things (replaces createServer)
config.ts                   every env var, with defaults; refuses bad values              (done, phase 1)
logger.ts                   pino, one child logger per component, reportError()           (done, phase 1)

routes/                     WHICH handler. Express routers, no logic
  index.ts                  mounts every router
  state.routes.ts           GET /state
  catalogue.routes.ts       GET /catalogue
  voice.routes.ts           POST /voice
  floorplan.routes.ts       POST /floorplan
  pages.routes.ts           /, /index.html, /tv, /tv.html, /assets/*
  stream.routes.ts          /stream/*
  health.routes.ts          GET /health (new)
  ws.routes.ts              message type → controller: {"type":"set"} → choices.set, binary frame → headtrack.frame, ...

controllers/                HOW to answer. One per feature: take the validated input, call services, send the
                            reply / broadcast. No business rules, no processes, no files
  choices.controller.ts     set, undo, end-session, GET /state
  catalogue.controller.ts   GET /catalogue
  view.controller.ts        camera (look around), view (3D / plan)
  layout.controller.ts      layout (plan moves), room (uploaded plan's size and door)
  voice.controller.ts       POST /voice
  floorplan.controller.ts   POST /floorplan
  headtrack.controller.ts   headtrack on/off, camera frames
  pages.controller.ts       the two pages and /assets/* (Range, for iPad Safari video)
  stream.controller.ts      /stream/*, /stream-ws (the Pixel Streaming pass-through)
  health.controller.ts      GET /health

middleware/                 Express middleware
  validate.ts               checks a body / message against its JSON Schema (Ajv) before the controller runs
  body.ts                   size-limited raw body (10 MB), as today
  request-log.ts            pino-http: one line per request, request id; health probes not logged
  error-handler.ts          the one place errors become replies: typed errors → today's status codes and bodies
  not-found.ts              empty 404, as today (not Express's HTML page)

services/                   WHAT happens. Plain values in, plain values out; never sees a request, a response
                            or a socket
  room.service.ts           RoomSession: choices, undo history, camera, view, layout, room size, end-session.
                            Methods return the messages to broadcast instead of sending them
  voice.service.ts          one spoken turn: dialogue memory per session (60 s), intent, apply through the
                            room service, reply text
  speech.service.ts         Whisper (speech-to-text), Piper (text-to-speech), ffmpeg, tool paths, warm-up
  headtrack.service.ts      the Python head tracker: start, stop, frames in, head positions out
  floorplan.service.ts      runs read_plan.py on an uploaded plan
  layout.service.ts         plan maths loaded in a sandbox; movesFor() → Unreal moves

domain/                     the RULES. Pure: no I/O, no clock, no randomness. Unit-tested directly
  pairing.ts                Vox basin needs a wall tap
  intent/                   sentence → action or question: vocabulary, fuzzy, resolve, handle, addressed

protocol/                   loads schema/*.json into Ajv; exports validators and the generated types
catalogue/                  catalogue.json and its accessors: the product data              (done, phase 1)
ws/hub.ts                   connections and broadcast; hands each message to ws.routes
```

And at the repository root:

```
schema/                     JSON Schema per message (set, undo, camera, view, layout, room, headtrack, end-session,
                            and every server → client message). The contract for server, pages and Unreal
```

**Layer rules** (a test that scans the imports enforces them from phase 5):

| Layer | May import | Must not |
|---|---|---|
| `routes/` | `controllers/`, `middleware/`, `express` | contain logic |
| `controllers/` | `services/`, `protocol/` types, `ws/`, `logger` | spawn processes, read files, hold business rules |
| `services/` | `domain/`, `catalogue/`, `protocol/` types, `config`, `logger` | import `express`, `ws`, `routes/`, `controllers/` or `middleware/` |
| `domain/` | `catalogue/`, other `domain/` | do any I/O, read the clock, use randomness |

**Testing per layer:** domain and services get unit tests (services with fake processes); controllers get
tests with fake services; the existing `test.ts` (split by feature in phase 5) stays the end-to-end check
through routes and `app.ts`.

`RoomSession` is an object rather than local variables inside `createServer`: today there is one per server, and later one server can hold one per site, with tenant and site ids attached.

**Express must not change replies.** Watch for: `X-Powered-By` (turn it off), Express's HTML 404 and error
pages (replace with today's empty 404 and JSON errors), `express.static`'s extra headers and its handling of
`..` (keep today's flat folder and extension allow-list; `test.ts` covers both), and the WebSocket upgrade
(stays on the same HTTP server, `/stream-ws` still proxied).

**Error replies keep today's shapes** (`{"error": "too_large"}` etc.), because the pages read them. The
rulebook's `{message, code, details}` shape would be a protocol change; it is not part of this refactor.

**Where today's code goes**

| Today | Goes to |
|---|---|
| `server.ts`: `isSetCommand`, `parseLayout`, `parseRoom`, camera checks | `schema/` + `protocol/` |
| `server.ts`: state, history, `applySet`, `applyUndo`, `endSession`, camera, view, layout, room | `services/room.service.ts` |
| `server.ts`: `pairing()`, `WALL_OF` | `domain/pairing.ts` |
| `server.ts`: `onVoice` | `controllers/voice.controller.ts` + `services/voice.service.ts` |
| `server.ts`: `setHeadtrack`, `headFrame` | `services/headtrack.service.ts` + `controllers/headtrack.controller.ts` |
| `server.ts`: `readFloorPlan`, `POST /floorplan` | `services/floorplan.service.ts` + `controllers/floorplan.controller.ts` |
| `server.ts`: `loadPlan`, `movesFor` | `services/layout.service.ts` |
| `server.ts`: `serveAsset`, page handlers | `routes/pages.routes.ts` + `controllers/pages.controller.ts` |
| `server.ts`: `proxyStream`, `proxyStreamSocket` | `controllers/stream.controller.ts` |
| `server.ts`: `readBody`, `sendJson` | `middleware/body.ts`, Express's `res.json` |
| `server.ts`: the `if (req.url === ...)` chain | `routes/*.routes.ts` |
| `server.ts`: the `ws.on("message")` chain | `routes/ws.routes.ts` + `ws/hub.ts` |
| `server.ts`: `createServer` | `app.ts` (then `server.ts` is deleted) |
| `voice.ts` | `services/speech.service.ts` |
| `intent.ts` | `domain/intent/` |

### `tablet/`: React + TypeScript + Vite

```
tablet/
  package.json, vite.config.ts   two pages in one build: index.html (phone) and tv.html (TV) → tablet/dist
  index.html, tv.html            Vite entry pages
  src/
    services/                    the only code that talks to the network: connection.ts (WebSocket +
                                 reconnect + room state store), catalogue.ts, upload.ts, recorder.ts (mic)
    phone/                       App.tsx; components: CataloguePanel, Viewer3D, LookDial, PlanSheet, VoiceButton
    tv/                          App.tsx; components: Intro, Look, PlanView, HeadtrackCamera, Session
    plan/                        plan drawing and editing (drag, turn, snap) as components, on top of plan-core
    shared/                      types generated from schema/, shared components and styles
  assets/                        videos, thumbnails, plan.json, lights.json, models, model3d.js (generated),
                                 plan-core.js (maths; also loaded by the server)
```

Components draw and handle taps; only `services/` talk to the network. URLs stay the same (`/`, `/tv`,
`/assets/...`). How Vite's hashed file names, `/assets/` and the server's sandboxed `plan-core.js` fit together
is settled at the start of phase 8.

### Python tools, Unreal, level script

- `tools/headtrack/`: split the pure maths (`head_from`, `OneEuro` filter) from the frame I/O loop; add unit tests.
- `tools/floorplan/`: split image loading, door finding and number fitting from the model call; add unit tests for the pure parts.
- `unreal/Scripts/build_level.py` → a small package: `materials.py`, `meshes.py`, `lights.py`, `walls.py`, `variants.py`, with `build_level.py` as the entry point.
- `unreal/Source/CommandBusClient/`: separate the connection, message parsing (C++ structs matching `schema/`) and the appliers (variants, moves, camera/head).
- `blender/` scripts are already small; out of scope unless asked.

## Phases and progress

| # | Branch | Work | Status |
|---|---|---|---|
| 1 | `refactor/foundations` | Groundwork only, no layers yet: `config.ts`, `logger.ts` (pino), `catalogue/` with options from the JSON; replace `console.*`; `main.ts` | Done, awaiting review: **61 tests, 61 pass** (47 existing + 14 new), build clean |
| 2 | `refactor/protocol` | `schema/` (JSON Schema for every message), `protocol/` (Ajv validators, generated TS types) + unit tests; `server.ts` uses them | Not started |
| 3 | `refactor/room-service` | `services/room.service.ts` (choices, undo, end-session, camera, view, layout, room) + `domain/pairing.ts` + unit tests | Not started |
| 4 | `refactor/services` | `services/`: speech, voice, headtrack, floorplan, layout + unit tests with fake processes | Not started |
| 5 | `refactor/express` | Express 5: `app.ts`, `routes/`, `controllers/`, `middleware/` (validation, request log, error handler), `ws/hub.ts`; delete `server.ts`; add `/health`; layer-rules test; split `test.ts` by feature | Not started |
| 6 | `refactor/intent` | Split `intent.ts` into `domain/intent/`; `intent.test.ts` unchanged | Not started |
| 7 | `refactor/plan-core` | Split `plan.js` into `plan-core.js` (maths) and the drawing / editing code; server loads only the core | Not started |
| 8 | `refactor/tablet-react-tv` | Vite + React + TS set-up in `tablet/`, served by Express; TV page rebuilt in React; Vitest + Testing Library | Not started |
| 9 | `refactor/tablet-react-phone` | Phone page rebuilt in React (catalogue, 3D viewer, look dial, plan, voice) | Not started |
| 10 | `refactor/python-tools` | Head tracker and floor-plan reader split + unit tests | Not started |
| 11 | `refactor/unreal` | `build_level.py` package; `CommandBusClient` split, message structs matching `schema/` | Not started |
| 12 | `docs/refactor` | Write `docs/project-overview.md` (architecture, layers, file map); update `README.md`, `CLAUDE.md` | Not started |

## Verification per phase

| Phase | How it's checked |
|---|---|
| 1–7 | `npm test` passes (47 existing + new unit tests); `npm run build` clean; demo smoke test: start, change a tap by phone and by voice, undo, move a fitting on the plan |
| 8–9 | Page tests (Vitest) pass; smoke test on phone (incl. iPad Safari) and TV: catalogue, 3D viewer, look dial, plan, voice, head tracking, end session; pages look as before (side-by-side screenshots) |
| 10 | New Python unit tests; head tracking and plan upload still work in the demo |
| 11 | **Owner check needed:** C++ compiles in Unreal and the level rebuilds identically; can't be verified from the command line here |

## Open questions (to settle when the phase starts)

- **Now:** `docs/architecture/overview.md` is in the working folder but not committed. Commit it (e.g. as `docs/design-plan.md`) so every chat and teammate sees the same reference? It mentions `deployment-architecture-proposal.md`, which isn't in the repo.
- **Phase 2:** generate TS types from the schemas at build time (`json-schema-to-typescript`) or write the schemas in TypeScript and export JSON Schema (TypeBox). Recommendation: plain JSON Schema files + generation, since Unreal must read the same contract.
- **Phase 8:** build output and URLs: keep `/assets/...` for videos and models, let Vite hash only its own JS/CSS; how the pages load `plan-core.js` (ES module import vs the global the server's sandbox needs). The client package and `start-demo.ps1` gain a page build step.
- **Phase 10:** Python test runner: stdlib `unittest` (nothing to install) or `pytest`. Recommendation: `unittest` for now, since the tools use an embedded Python from `tools/bin/`.
- **Phase 11:** Can the owner build the Unreal project and rebuild the level after the change, to verify it?
- **Database (later, not this refactor):** which database Prisma talks to (Postgres for row-level security, as `CLAUDE.md` suggests, or SQLite on an offline site PC). Decide when the first table is needed.

## Handoff

**Done:** plan written; baseline recorded. Phase 1 (`refactor/foundations`): `src/config.ts`, `src/logger.ts` (`componentLogger()`, `reportError()`), `src/catalogue/` (with `catalogue.json`), `src/main.ts` as the entry (`dist/main.js`). No `process.env` outside `config.ts`, no `console.*` in `src/`. `npm test` now runs `"dist/**/*test.js"`, so tests in sub-folders count.

**Phase 1 not verified:** the demo smoke test (phone, voice, undo, plan move) and `tools/make-package.ps1` end to end (needs the cooked Unreal build). Checked instead: the server starts from `dist/main.js`, serves `/`, `/state`, `/catalogue`; `PORT=abc` exits 1; the package's `npm ci --omit=dev` step works in a temp folder.

**Plan changes after phase 1 (owner):**
1. The target is explicitly layered (routes → controllers → services → domain); see *Target structure*, including where today's code goes.
2. Tech stack from `docs/architecture/overview.md`, with **Express** instead of Fastify and **Prisma** for any database: JSON Schema contract (phase 2), Express (phase 5), React + Vite pages (phases 8–9, superseding "no build step"). Phases renumbered to 12. The differences between that design and today's code are listed; none are changed by the refactor.

Phase 1's work is unchanged by either.

**Notes for later phases:** `server.ts` is 580 lines (was 591), `intent.ts` 379 (was 424). `server.ts` still holds component loggers for `layout`, `headtrack`, `voice` and `floorplan`; they move with their code in phase 4. All logs go to stdout now (warnings used to go to stderr, so the package's `server-errors.log` only gets crashes).

**Next:** phase 2, `refactor/protocol`, after phase 1 is reviewed and merged.
