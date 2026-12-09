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
| Logging | pino + request logging with request ids | pino + request logging with request ids | Done (requests in 9) |
| Message contract | Hand-written checks in `server.ts` | **JSON Schema** in `schema/`, checked with **Ajv**, TypeScript types generated; Unreal mirrors it in C++ | 2 (set-up), each feature its own messages; C++ in 14 |
| Database | None | **Prisma**, once a database is added | Not in this refactor |
| Phone and TV pages | Plain HTML + inline JS | **React + TypeScript + Vite**, built into `tablet/dist`, served by Express | 11–12 |
| Tests | `node:test` | `node:test` (server), **Vitest + Testing Library** (pages) | With each phase |
| Lint, format, coverage | ESLint + Prettier, Node coverage with floors, `npm run check`; Ruff for Python | ESLint + Prettier (+ Ruff), coverage floors, one `npm run check` | Done in 9 |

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
| 2026-12-08 | **Schemas live in `schema/` at the repo root, one file per message, one subfolder per feature** (`schema/catalogue/`, `schema/health/`, `schema/common/`, later `schema/room/` ...); the client package copies `schema/` | Owner's choice (phase 2 open question): Unreal and the pages read the same files, and each message sits with the feature that owns it |
| 2026-12-08 | Phase 2 branches from `refactor/foundations` (stacked): phase 1 isn't merged; the owner merges both together | Owner's choice |
| 2026-12-08 | `core/events.ts` and Ajv checks of HTTP bodies / WebSocket messages wait for phase 3 | Phase 2 has no event and no incoming message to check; groundwork comes with the feature that needs it |
| 2026-12-08 | Schema `$id` = the file's path under `schema/`; Ajv draft 2020-12, `strict` and `allErrors`; generated types committed in `control-server/src/generated/` (one file per schema, from `title`); `npm test` runs `schema:check` and fails on stale or leftover types | Types stay readable in review and in the pages later; strict Ajv throws instead of printing to the console |
| 2026-12-08 | `catalogue.json` checked against `schema/catalogue/` at start-up (replaces most of `parseCatalogue`); options may carry extra fields, as before; "each value once per item" stays in code (`repeatedValues`) | JSON Schema can't say "unique by a field"; extra fields were allowed before |
| 2026-12-08 | Express parity: `X-Powered-By` and ETags off, strict + case-sensitive routing, JSON written with plain `application/json` (`core/http` `sendJson`), `HEAD /catalogue` stays 404 | Replies must not change; `test.ts` pins these |
| 2026-12-08 | Accepted differences under Express: `/catalogue?x=1` answers 200 (was 404: the old handler compared the whole URL); a synchronous throw in the old handler now answers 500 instead of crashing the process | Neither page sends a query; the second only affects failures |
| 2026-12-08 | `GET /health` = `{status: "ok", version, uptime}` (version from `package.json`, uptime in whole seconds, clock passed in); answers `HEAD` too | Rules §7/§14; watchdogs often use `HEAD` |
| 2026-12-08 | WebSocket hub: one handler per message type; unregistered types go to `server.ts` (fallback); with no fallback the hub answers `bad_command` itself; binary frames, connect and close are hooks | Features register types one by one while `server.ts` keeps the rest |
| 2026-12-08 | `catalogue/` = `categories.ts` (pure rules), `catalogue.service.ts` (load + check), controller, routes, `index.ts`; `CATALOGUE` / `OPTIONS` stay module constants | Read-only content loaded once; `intent.ts` and `server.ts` use them at import. Room state becomes an object in phase 3 |
| 2026-12-08 | `npm run build` clears `dist/` first | `tsc` never deletes old output: a moved test kept running from its stale copy |
| 2026-12-08 | The boundary test also holds the old top-level files (`server.ts`, `intent.ts`, `voice.ts`) to the front-door rule, and skips its own file (its sample imports are strings) | — |
| 2026-12-08 | Phase 3 branches from `refactor/express-core` (stacked), as phase 2 did from phase 1 | Phases 1 and 2 aren't merged yet |
| 2026-12-08 | `core/events.ts`: each feature owns a typed bus (`createEventBus<M>()`); other features get only the listening side (`EventSource`). Listeners run synchronously in subscription order; a listener's error reaches the emitter | Fixed order keeps the broadcast order fixed; nothing is swallowed |
| 2026-12-08 | Ajv at the hub: `hub.on(type, handler, schemaId)` checks each message before the handler; a mismatch answers `bad_command` with `received`. The schema is looked up at registration (a typo stops start-up). Handlers refuse by throwing `MessageRefused("bad_command" \| "nothing_to_undo")` (`core/errors`); other handler errors are not caught, as before | One place answers refused messages, like the HTTP error handler |
| 2026-12-08 | Client message schemas (`set`, `undo`, `end-session`) leave `additionalProperties` open; server-only ones (`session-ended`, choices) close it. "The value is one of the item's options" stays in code (`RoomSession.isOption`) | Extra fields have always been ignored; options are catalogue content, not contract |
| 2026-12-08 | `room/` = `pairing.ts` (pure; option names passed in), `room.service.ts` (`RoomSession`: choices + history, returns the set messages and the pairing note), `room.controller.ts` (runs the commands: broadcast + events; `RoomCommands` = `choices`, `set`, `undo`, `endSession` for voice), `room.routes.ts` (GET /state + the three messages), `room.events.ts`. The pairing caption (`voice` message with an empty transcript) is still sent by room | Layers as rules §4.1; voice keeps calling the same commands the WebSocket uses |
| 2026-12-08 | Room events: `changed {categories}` after a set's or undo's `set` messages; `session-ended` between end-session's `set` messages and the `session-ended` message. `server.ts` listens: 3D moves on `changed`; on `session-ended` it resets voice questions, camera, view, layout, room size and head tracking and sends their messages | The rest of end-session belongs to features that arrive later |
| 2026-12-08 | `RoomSession.set` throws on a value the item doesn't have (the voice path only ever passes catalogue values) | Fail loudly rather than store a value Unreal has no variant for |
| 2026-12-08 | Accepted differences: on end-session the `headtrack` off message now comes after the eleven `set`s instead of before them (still before `camera` … `session-ended`; with the tracker running it was already sent later, when the process exits); `/state?x=1` answers 200 (was 404), as `/catalogue` did in phase 2. `HEAD /state` stays 404 | No page or Unreal depends on that order or sends a query |
| 2026-12-08 | The Express middleware for HTTP bodies waits for the first migrated route with a body (`POST /voice`, phase 5) | GET /state has no body; groundwork comes with the feature that needs it, as `events.ts` did |
| 2026-12-09 | Phase 4 branches from `main` (phases 1–3 merged) | — |
| 2026-12-09 | `view/` = `camera.ts` (pure: `look()`, `PITCH_MIN`/`PITCH_MAX`), `view.service.ts` (`ViewSession`: angles + mode), controller, `view.routes.ts` (`viewRoutes(controller, hub)`: WebSocket only, no Express router), `index.ts`. `layout/` = `normalise.ts` and `moves.ts` (pure: rounding; `toUnrealMove()`, `MOVING`), `plan-files.ts` (`planFiles(assetsDir)`: reads plan.js once in a sandbox, plan.json and lights.json on every call), `layout.service.ts` (`LayoutSession`: layout, room, `moves(choices)`), controller, routes, `index.ts` | Layers as rules §4.1; the plan files are injected (`PlanSource`) so the service is tested with a stand-in |
| 2026-12-09 | Schemas: `view/camera`, `view/view`, `layout/layout`, `layout/room` are "both ways" with `additionalProperties` open (extra fields were always ignored); `layout/moves` is server-only and closed. Ranges, the 40-key limit and the key pattern are in the schema; rounding stays in code. Camera's "at least one angle" is an `anyOf` whose branches repeat the property (`"yaw": true`), as Ajv's `strictRequired` wants | All of today's checks fit in JSON Schema; `UnrealMove`, `RoomSize`, `Layout` are now generated types instead of hand-written ones |
| 2026-12-09 | Listener order is set in `app.ts`: `createLegacy` subscribes to `session-ended` first (voice questions, headtrack), then `view`, then `layout`; `layout` also takes `changed`. `app.test.ts` pins the end-session message order | Subscription order is message order (phase 3 decision) |
| 2026-12-09 | The connect-time `state` message stays one message, still put together in `server.ts`, from `view.state()` and `layout.state()` (each feature's part; layout adds `moves` only when something is moved) | Keeps the message byte-for-byte; where it finally lives is decided in phase 8 when `server.ts` goes |
| 2026-12-09 | `app.ts` passes the assets folder (`tablet/assets`) to `planFiles()`; `server.ts` keeps its own copy of the path for `/assets` until `pages/` (phase 8) | One wiring place; no behaviour change |
| 2026-12-09 | Bad `camera`, `view`, `layout` and `room` messages are refused by the hub's schema check instead of hand code in `server.ts`; no visible difference was found (same `bad_command` with `received`, same cases accepted). Unit tests pin 4 bad cameras, 10 bad layouts and 7 bad rooms | Same reply, one place |
| 2026-12-09 | Phase 5 branches from `refactor/view-layout` (stacked): phase 4 isn't merged yet | As phases 2 and 3 did |
| 2026-12-09 | `voice/` = `voice.service.ts` (`VoiceService`: `transcribe`, `respond` with the dialogue memory and the undo reply, `spoken`, `forget`; room commands, `Speech`, clock and logger passed in), `voice.controller.ts` (`post`, `onSessionEnded`), `voice.routes.ts` (`voiceRouter(controller, log)`), `speech/speech.ts` (`voice.ts` moved whole), `intent/intent.ts` + `intent.test.ts` (moved whole; only the catalogue import path changed), `index.ts` (exports `speech` as a namespace for `main.ts` and `app.ts`) | Layers as rules §4.1; fake speech and a fake clock make the dialogue timeout and the 503/422 paths testable |
| 2026-12-09 | Body middleware: `core/http` `rawBody({limit, tooLarge})` reads the whole body into `req.body` as a Buffer (via `readBody`, 10 MB), not `express.json()`/`express.raw()` | `/voice` takes JSON or any audio type, decided by `Content-Type` *including* `application/json`, and must keep its replies; body-parser would differ on edge cases (strict JSON, gzip, empty bodies). `POST /floorplan` (phase 7) needs the same |
| 2026-12-09 | Old error shapes through the one error handler: `HttpError.reply` (set with `oldReply(err, body)`) replaces `{message, code, details}`; `errorHandler(log, {what, internal})` sets the log message and the 500 body. The voice router mounts its own `errorHandler(voiceLog, {what: "Voice request failed", internal: {error: "internal"}})` | Rules §5: errors are thrown and answered in one place, while old routes keep their shapes. A router-level handler catches only that router's errors |
| 2026-12-09 | The JSON body is checked with Ajv in the route (`voice/request.schema.json`: an object with a string `text`; `session` anything, used only when a string; extra fields open); any mismatch answers `text_required`. The 500-character cut stays in code (`MAX_TEXT`). Schemas `voice/reply`, `voice/voice` (the caption; room's pairing caption is typed with it too) and `voice/error` are server-only and closed; tests validate the route's replies against them | All of today's checks fit; truncation isn't a refusal |
| 2026-12-09 | Voice's `session-ended` listener is subscribed in `app.ts` before `createLegacy` (which now only turns head tracking off) | It sends nothing, so message order is unchanged (`app.test.ts`) |
| 2026-12-09 | Accepted differences: a JSON body that isn't an object (`null`) answers `400 {"error":"text_required"}` (was `500 {"error":"internal"}`: a crash reading `.text`); `POST /voice?x=1` is answered (was 404), as `/catalogue` and `/state` were; the 500's log line now carries `method` and `path` | Failure paths only; no page sends either |
| 2026-12-09 | Phase 6 branches from `refactor/voice` (stacked): phases 4 and 5 aren't merged yet | As phases 2–5 did |
| 2026-12-09 | `voice/intent/` = `vocabulary.ts` (word lists, `ALL`, `ITEMS`, `words()`, `hasPhrase()`), `fuzzy.ts` (`editDistance`, `near`, `findFuzzyValue`, `fuzzyCategories`), `resolve.ts` (`exactCategories`, `findValue`, `valueIn`, `toFinish`, `resolve`, `ownersOf`, `categoryForValue`, `list`, `describe`), `handle.ts` (`Action`, `Pending`, `Turn`, `HELP`, `handle`), `addressed.ts` (its own `REQUEST_START`, `CHAT`, `MAX_REQUEST_WORDS`). `intent.ts` stays as the folder's front door (re-exports) | `intent.test.ts` imports `./intent` and must stay unchanged; `voice.service.ts` keeps its import. Code moved as it was; the only edits are the old `findCategories` split into `exactCategories` + `fuzzyCategories` (fuzzy still only when no exact word) and the help phrases named `HELP_WORDS` |
| 2026-12-09 | Equivalence checked by running the phase 5 build's `intent.js` and the new one on a generated corpus (35,891 sentences × 6 open questions × 3 room states: 861,472 comparisons, 0 differences). The script isn't kept in the repo | A one-off proof for a pure move; the unit tests stay |

| 2026-12-09 | Phase 7 branches from `main` (phases 4–6 merged) | — |
| 2026-12-09 | A head tracker that can't start counts as stopped (`HeadTracker.stopped()`, shared with exit): the screens get `head` 0,0,0 and `headtrack` off, as when it exits | Owner's go-ahead after phase 7; before, tracking stayed "on" until a restart |
| 2026-12-09 | `headtrack/` = `tracker-lines.ts` (pure: `encodeFrame`, `splitLines`, `trackerLine`, `MAX_FRAME`), `tracker-process.ts` (`launchTracker(python, toolsDir)`: spawns `head_track.py`, splits its stdout into lines), `headtrack.service.ts` (`HeadTracker<Owner>`: one process, the camera owner, the busy flag; `turn`, `frame`, `left`, `isOn`), controller (`state`, `onHeadtrack`, `onFrame`, `onClose`, `onSessionEnded`), `headtrack.routes.ts` (`headtrack` on the hub with its schema, binary frames, close), `index.ts` | Layers as rules §4.1. The owner is a type parameter so the service never sees a socket; the process is injected (`LaunchTracker`) so it is tested without Python. What the tracker reports on its own (positions, stopping) goes to a `tell` function passed in (`hub.broadcast` in `app.ts`); what a command answers is returned to the controller |
| 2026-12-09 | `floorplan/` = `plan-types.ts` (pure: `planExtension`), `plan-reader.ts` (`planReader(python, toolsDir)`: `read_plan.py` with `execFile`, never rejects), `floorplan.service.ts` (`FloorplanService`: temp file, read, remove; reader, temp folder and ids passed in), controller, `floorplan.routes.ts` (`floorplanRouter`: type check → `rawBody` → controller; its own `errorHandler`), `index.ts` | As the phase 5 note planned; the 415 still comes before the body is read |
| 2026-12-09 | Schemas: `headtrack/headtrack` is "both ways", `additionalProperties` open, `error` only from the server; `headtrack/head` (server-only, closed, `{x,y,z}` or `{lost:true}`), `floorplan/plan` (the 200 reply, closed) and `floorplan/error` (closed) describe what the Python tools print. The server passes the tools' output on unchecked, as before; tests validate stand-in output against them | Checking the tools' output at run time would change replies; the schemas document the contract for the pages and Unreal |
| 2026-12-09 | `server.ts` no longer has a hub fallback: every WebSocket message type belongs to a feature, and the hub answers unknown types `bad_command` itself (same reply). `hub.fallback()` stays in `core/ws-hub.ts` unused until phase 8 removes it with `server.ts` | — |
| 2026-12-09 | Accepted differences: `POST /floorplan?x=1` is answered (was 404), as `/voice` was; an upload whose connection fails mid-body (not over 10 MB) now answers 500 instead of 413 (nobody is left to read it); a `Content-Type` naming an `Object` property (`constructor`, `toString`) answers 415 (was a crash or a garbage file name); the 500's log line carries `method` and `path` | Failure paths only |
| 2026-12-09 | Equivalence checked with phase 6's build (`main`) and the new one side by side on spare ports, against stand-in `head_track.py` and `read_plan.py` (real child processes, canned output): 80 lines of replies and broadcasts, identical except the random temp-file names. The stand-ins and script aren't kept | No Python with OpenCV or torch on this PC |
| 2026-12-09 | Phase 8 branches from `main` (phase 7 and the head tracker fix merged) | — |
| 2026-12-09 | `pages/` = `assets.ts` (pure: `ASSET_TYPES`, `assetType()`, `byteRange()`), `pages.service.ts` (`PagesService({pages, assets})`: `page()`, `asset()` with type, size and a reader), controller (`page(which)`; `asset` decodes the name from the raw URL, as before), `pages.routes.ts` (GET for `/`, `/index.html`, `/tv`, `/tv.html`; `/assets/` as a RegExp route so a bad escape stays the controller's 400 instead of the router's; HEAD answers the empty 404 as before), `index.ts`. `app.ts` passes `tablet/` and `tablet/assets` (the one copy of the path) | Layers as rules §4.1; the folders are injected so the routes are tested on a temp folder |
| 2026-12-09 | `stream/` = `upstream.ts` (pure: `upstreamPath`, `upstreamHeaders`, `upgradeRequest`), `stream.service.ts` (`StreamUpstream(port)`: `get` and `connect` to the stream server, given values not the request), controller (`get`: status, headers and body passed on, 502 sentence when down; `onUpgrade`: bytes both ways, either side failing closes both), `stream.routes.ts` (`streamRoutes(controller, hub)`: GET `/stream/` as a RegExp route + `hub.upgrade("/stream-ws")`), `index.ts`. The port is `config.streamPort`, passed in by `app.ts` | Layers as rules §4.1; the routes are tested against a stand-in HTTP + WebSocket server on a random port |
| 2026-12-09 | The connect-time `state` message is a small feature, **`snapshot/`**: `SnapshotService` takes the four parts as functions (`app.ts` gives `room.choices`, `view.state`, `layout.state`, `headtrack.state`), so it imports none of those features; the controller sends it with `hub.send`; the route is `hub.onConnection`. Keys stay in their old order, `moves` only when the layout gives them. It is the only connect hook, registered where `createLegacy` registered its own | The phase 4 handoff left "app.ts or a small feature" open: a feature keeps `app.ts` wiring only and gives the message a home, a schema and tests |
| 2026-12-09 | `schema/snapshot/state.schema.json` (server-only, closed) describes the `state` message with `$ref`s to `room/choices`, `layout/layout`'s `layout`, `layout/room`'s `room` and `layout/moves`'s `move`. A `$ref` to another file is **relative to the referring file** (`../room/choices.schema.json`), as Ajv resolves it against `$id`; `scripts/schema-types.ts` now resolves each schema's refs from its own folder to match (no other generated file changed) | First cross-file refs: one shape, one place |
| 2026-12-09 | `hub.fallback()` removed with `server.ts`; its test replaced by one for the no-handler reply (incl. a message that isn't an object). The hub's reply for unknown types is unchanged | Nothing called it since phase 7 |
| 2026-12-09 | `test.ts` split into `src/integration/<feature>.test.ts` (catalogue, health, layout, pages, room, server, view, voice) with the helpers (`openClient`, `say`, `hear`) in `integration/client.ts`; the 22 tests' bodies and the helpers moved unchanged (checked by script). The pairing tests sit with room (the rule is room's), though they go through voice. The boundary test counts everything under `integration/` as test code (it may use `ws`) but still holds it to the front doors | One file per feature, as planned; the whole server is still tested from the outside |
| 2026-12-09 | Accepted difference: the pages with a query (`/?x=1`, `/index.html?x=1`, `/tv?x=1`, `/tv.html?x=1`) answer the page (were 404: the old handler compared the whole URL), as `/catalogue`, `/state` and `/voice` did | No page or link sends a query; an answer is the friendlier failure |
| 2026-12-09 | Equivalence checked with phase 7's build (`main` + the head tracker fix) and the new one side by side on a spare port, with a stand-in stream server (HTTP + WebSocket echo) on `STREAM_PORT`: the pages, HEAD and wrong methods, 17 asset URLs (traversal, bad escape, hidden, unknown type), 7 `Range` headers on the real intro video, `/stream/...` with headers and query, `/stream-ws` both ways, both again with the stand-in stopped, and a WebSocket script (connect `state`, changes, unknown types, bad JSON, a late screen's `state` with moves, end-session, `state` after). 101 lines, identical except the accepted difference. The script isn't kept | — |
| 2026-12-09 | Phase 9 branches from `main` (phase 8 merged) | — |
| 2026-12-09 | **No Content-Security-Policy in phase 9**: today's pages run inline scripts, so a CSP would need `'unsafe-inline'`; a strict one comes with the React pages (phases 11–12). Listed in rules Appendix B | Owner's choice (asked at the start of phase 9) |
| 2026-12-09 | Security headers from a small `core/security.ts` middleware, not helmet: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, on every reply except `/stream/*` (Pixel Streaming's own). `same-origin`, not `no-referrer`, so the TV's iframe request for `/stream/` still carries its referrer. Nothing frames the pages (the TV opens as an Edge app) | Three fixed headers need no package (rules §11) |
| 2026-12-09 | Request ids and logging in `core/requests.ts` (not pino-http): a random UUID per request in `X-Request-Id` (one sent by the client is ignored: the phone link is public), one `Request` line on close with `requestId`, `method`, `path` (no query), `status`, `ms`, `aborted` when the client gave up. `/health` not logged; `/assets/*` and `/stream/*` at `debug` when under 400; else info / warn (4xx) / error (5xx). The error handler's report carries the request id. Clock and id generator injectable for tests | Rules §7; a few lines instead of a package |
| 2026-12-09 | Prettier: 120 columns, double quotes, semicolons (as the code was written), LF. Ignores `dist/`, `src/generated/` (its generator formats it) and `src/catalogue/catalogue.json` (product content in its own compact layout) | Smallest sweep; generated and hand-kept content left alone |
| 2026-12-09 | ESLint flat config: `recommendedTypeChecked` (not `strictTypeChecked`: 550 findings, mostly style) plus the rulebook's rules (`eqeqeq`, `no-console`, `no-floating-promises` with node:test's `test()` allowed, `no-explicit-any`, `consistent-type-imports`, `_` for unused). Tests may use `JSON.parse` results untyped, fake async methods without `await`, and stringify WebSocket Buffers. tsconfig gains `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noImplicitReturns` (no new errors) | Rules §3; each relaxation has its reason in `eslint.config.mjs` |
| 2026-12-09 | Controllers' handlers are arrow properties (were method shorthand), and the interface members passed around (`WsHub.broadcast`, `TrackerEvents`, `RoomCommands.choices`, `CatalogueView.name`) are declared as properties, so `unbound-method` stays on | They never used `this`; now the linter can tell |
| 2026-12-09 | Coverage: Node's own `--experimental-test-coverage` (no c8), over `dist/` without tests, `integration/` and `generated/`; floors 93 % lines, 90 % branches, 85 % functions (totals were 94.00 / 90.57 / 86.32). `npm run test:coverage`; `npm run check` = typecheck + lint + format check + test:coverage. Thresholds need Node 22.8+ | No new package; raise the floors as coverage grows |
| 2026-12-09 | `.gitattributes`: `* text=auto eol=lf`; `.bat`, `.cmd`, `.ps1` and `package/*.txt` keep CRLF in the working tree; images, models, video, PDF, docx, blend marked binary. The index was already all LF, so renormalising changed no file | Client PC scripts stay as they are today |
| 2026-12-09 | `plan-core.js` is a plain script setting `window.InhabitPlanCore` (no ES module yet); `plan.js` reads it at load, so the pages load it first. The server and the plan tests load it with `loadPageScript()` (`layout/plan-files.ts`). The `_test` export and the unused `offOf` alias are gone | Same loading as before for the pages and the server; phase 11 decides whether it becomes a module |
| 2026-12-09 | The server runs `plan-core.js` **in its own realm** (`vm.compileFunction` with its own `window`, no module scope) instead of a new vm context. Refines the 2026-12-08 sandbox decision: still no `require`, but the script shares the server's built-ins | In a new context every `Math`/`Set`/`Object` lookup is slow: `moves()` took 420–520 ms on the event loop, now ~60 ms. The file is the repo's own code, so the context was never a security boundary |
| 2026-12-09 | Phase 11 (owner): the demo and the client package **need the TV page prebuilt** (`npm run build` in `tablet/`), as they need the server built; `start-demo.ps1` and `make-package.ps1` stop with a message without it. The package copies `tablet/assets`, `tablet/dist` and the phone page only | No build on the demo or client PC; no source or `node_modules` in the package |
| 2026-12-09 | Phase 11 (owner): a strict **Content-Security-Policy on the TV page** now (`pages/csp.ts`); the phone page gets one with its rebuild (phase 12) | The React page runs no inline script; the phone page still does |
| 2026-12-09 | `tablet/` is its own npm project (own `package.json`, lockfile, `npm run check`), not part of the server's. Vite builds `tv.html` into `tablet/dist`; its hashed JS/CSS go to `dist/app/`, served at `/app/*` (cached a year, flat folder, the assets' extension allow-list); `/tv` is never cached. `publicDir` off: `/assets/` stays the server's flat folder and the page loads `plan.css`, `plan-core.js`, `plan.js`, `upload.js` from it with `vite-ignore` | Rules §14 (hashed names, HTML never cached); the server's own build and tests stay independent of the page's |
| 2026-12-09 | `plan-core.js`, `plan.js`, `upload.js` (and `intro.js` for the phone) **stay plain scripts**; the TV's `plan` and `upload` features wrap `window.InhabitPlan` / `window.InhabitUpload` through typed fronts (`plan-script.ts`). The intro is ported to React (`features/intro`) | Answers phase 11's open question: the server still loads `plan-core.js` as a global (`loadPageScript`), and the phone (phase 12) still shares them; porting the plan's drawing is a change of its own |
| 2026-12-09 | Message types in the page come from the server's generated files (`@schema/*` → `control-server/src/generated/`, type-only imports), not a second generation step | One source of truth (rules §4.2); nothing of the server is bundled |
| 2026-12-09 | Page state: a `RoomStore` fed by a pure `reduce()` over the server's messages (`useSyncExternalStore`); local changes (view while the server is down, a drag on the plan, "no camera allowed") are applied as the same messages. Counters (`viewSeq`, `headtrack.seq`, `endedSeq`) keep the old page's "on every message" behaviour (the plan re-reads its geometry on every view message; every headtrack off stops the camera; every session-ended shows the thank-you) | Same behaviour as the old handlers, testable without a DOM |
| 2026-12-09 | The old page's `body.idle` / `body.planview` classes sit on the page's `.tv` wrapper (same rules otherwise, same cascade order); the server's tests use a stand-in TV build (`createServer({ tvBuild })`); `/tv` before the build answers 503 with a plain note and the server logs it at start-up (`pages` logger) | React owns its root, not `<body>`; the server must not need the page built to be tested |
| 2026-12-09 | Kept as the old page did: a failed plan fetch is only logged in the browser console (`eslint-disable` with the reason), not shown on screen | Showing a message is a visible change: for the owner, with phase 12 |
| 2026-12-09 | Ruff 0.17.6 pinned in `ruff.toml` (repo root), run with `uvx` (nothing installed in the project); 120 columns, `py311`, rules E, F, I, UP, B. Excluded: `unreal/Samples`, `tools/bin`, `tools/models`, and `tools/floorplan/xplor_predict.py` (XPLOR's code, kept unchanged). E741 off for `blender/` (`O = bpy.data.objects`); `spawn()`'s defaults keep a `noqa: B008`. mypy not added (Appendix B) | Format sweep checked by comparing each file's `ast.dump` before and after |
| 2026-12-09 | Phase 12 (owner): when the plan's geometry (`plan.json`) fails to load, **both pages stay console-only** and keep the last drawing, as before | No visible change in the refactor; an on-screen message is a small follow-up |
| 2026-12-09 | Phase 12 (owner): `tablet/assets/intro.js` **deleted**; both pages use the React intro (`features/intro`, which takes the video's accessible name as `label`: each page kept its own) | Nothing loads it any more (rules §3: no dead code) |
| 2026-12-09 | The phone page is Vite's second input (`index.html`), served from `tablet/dist` like `/tv`: `PagesDirs.phone` is gone, both pages answer 503 with a note before the build, both are `no-cache`, each has its policy from `pagePolicy(page, host)`. The phone's adds `media-src data:` (spoken replies are `data:` WAVs) and `connect-src blob:` (three.js fetches the models' textures from `blob:` URLs) and has `frame-src 'none'`. What both pages share is one chunk named `app/shared-*.js`. The server tests' option is now `pagesBuild` | One way to serve both pages (rules §14); every host a page needs is listed on purpose (rules §8) |
| 2026-12-09 | Phone features: `catalogue/` (`fittings.ts` pure: `FITTINGS`, `CHIP_SECTIONS`, `numbered`, `chosen`, `chipTitle`, `dotBackground`; `catalogue.tsx`), `viewer3d/` (`model-script.ts`: typed front of the generated `model3d.js`, loaded once on first use; `model-stage.ts`: `ModelStage`, one model and its finish; `viewer.tsx`), `voice/` (`detector.ts` `SpeechDetector` and `wav.ts` `toWav`, pure; `microphone.ts` `Microphone` with the browser passed in; `reply-player.ts`; `voice.tsx` `VoiceBar`), `status/` (`ConnectionStatus`). `look/` adds the dial (`dial.ts` pure + `LookThrottle`; `dial-look.tsx` `DialSession`, `DialLookControls`); `plan/` adds `PlanSheet` and `ScreenViewButton`; `session/` adds `useSessionEnded` (the TV's `SessionEnded` uses it too) and the phone's `SessionOver`; `UploadButton` takes `id`, `className`, `title` | Layers as rules §4.1 for the pages; the parts that can't run in jsdom (WebGL, the microphone) are behind small fronts with stand-ins in `test/fakes.ts` |
| 2026-12-09 | Each page keeps its own look-around and view-switch behaviour: the phone sends at once and then at most every 66 ms, with the last position 70 ms after the last move (`LookThrottle`); the TV keeps `LookController` (60 ms). The phone's "2D plan on the screen" only asks the server (the TV's switch also works locally when the server is down) | As the old pages did |
| 2026-12-09 | `core/`: `Connection.onStatus()` (the phone's badge), `RoomState.synced` (nothing is ticked before the server's `state`, as before), the `voice` caption in `ServerMessage`, `set` in `ClientMessage`, `postVoice()` in `api.ts`. The phone opens its WebSocket only once the catalogue is in, as before | Only `core/` talks to the network; the store stays one pure `reduce()` |
| 2026-12-09 | Accepted differences on the phone: the 3D viewer's finish chips follow every `set` of that finish from any screen (the old page repainted the model but left the old chip ticked); the slider's "10° up" text follows the finger at once (the old page updated it with each send, up to 66 ms later: React keeps the input in step); the dial and slider have `aria-valuetext` from the start (old: after the first change); the closed viewer leaves the DOM (old: hidden); `/` before the build answers 503 (it always existed before) | None changes a message; checked side by side (below) |
| 2026-12-09 | Equivalence checked with `main`'s build (old phone page) and the new one side by side on spare ports, with the same tools folder, each driven by the same script in headless Chrome 390x844 (intro, Skip, a fitting in 3D, a finish, arrow keys, Close, three chips, dial keys, tilt keys, a dial drag, Centre, the TV's view twice, the floor plan with a drag, Undo, Reset, Close, two typed requests (one a question), the upload card, end-session from another client): the **same 30 messages sent in the same order**, the same 54 received, the same visible state at all 18 checkpoints, the same console output, no exceptions, **no CSP violation**. 12 screenshots: 9 pixel-identical (the full 2,742-px page twice); the intro (another video frame), the 3D viewer twice (WebGL shading caught at another moment) and the plan (7 pixels, 1 level of anti-aliasing) differ. The script isn't kept | — |
| 2026-12-09 | Tablet coverage floors raised to 97 % lines, 90 % branches, 92 % functions (measured 98.37 / 91.03 / 93.1) | Rules §9: raise as coverage grows |
| 2026-12-09 | Python tests: stdlib **`unittest`**, `test_*.py` next to the code, run by `tools/run_python_tests.py` through `uv run`; the script's inline header (PEP 723) pins Python 3.12, numpy 2.5.5 and opencv-python-headless 5.1.0.95 | Nothing outside the stack to install or keep (the open question's recommendation); one cross-platform command, the pins in one place; 3.12 is the room's `tools/bin/python` |
| 2026-12-09 | Head tracker: `head_math.py` (`head_from`, `OneEuro`, `HeadTracker.step(faces, frame_w, t)`); `head_track.py` keeps frames, the YuNet detector and printing, and reads the clock once per frame. `--selftest` dropped: its checks are now in `test_head_math.py` | The calibration, lost grace, clipping and smoothing were inside the I/O loop and untestable; a clock passed in makes them deterministic. Old code read the clock twice in a frame: microseconds apart, no visible difference |
| 2026-12-09 | Floor-plan reader: `plan_scale.py` (`numbers_in`, `scale_note`, `fit_numbers`), `plan_shape.py` (`components`, `room_box`, `snap`, `find_door`), `plan_load.py` (`load`); `read_plan.py` keeps the model call, `preview()` and the JSON line. Tests use drawn plans (`test_helpers.py`) and a stand-in `xplor_predict` (no torch) | The plan's split (loading, door finding, number fitting, model call); the stand-in lets `read()` be tested end to end |
| 2026-12-09 | The client package leaves `test_*.py` out of `tools/floorplan` and `tools/headtrack` | As with the server's tests ("tests stay at home"); the package runs the same code |
| 2026-12-09 | Behaviour checked by running old and new side by side: the head tracker in a harness (stand-in YuNet with scripted faces, a clock moved per frame, 5,000 JPEG frames, three seeds, a camera size change); the reader as a script with a stand-in segmenter on the three sample PDFs, two PDFs without a scale note, a PNG, a non-image and a missing file | The real models and the tools' Python aren't on this PC |
| 2026-12-09 | Level script: `build_level.py` stays the entry point (same command) and puts its folder on `sys.path`; the steps are in `Scripts/inhabit_level/`: `materials.py`, `meshes.py` (FBX import, mesh actors, the hidden wall blocks and shower panel), `lights.py`, `scene.py` (TV camera, exposure, mirror, listener), `variants.py`, run in order by `build.py`. The plan's `walls.py` went into `meshes.py` (the blocks) and `variant_values.py` (their tiles): too small alone. Tables and maths without `unreal`: `material_values.py`, `light_values.py`, `variant_values.py`, `units.py`, `settings.py` | Data and maths testable outside the editor; the engine steps read top to bottom in `build.run()` |
| 2026-12-09 | The level script checked with a recording stand-in for the `unreal` module (every call, attribute write and value it is given, objects numbered in creation order; mesh names from `Content/Inhabit/Meshes`; scratch, not committed): old and new give the same 4,196-line log and the same `lights.json`; changing one light's watts shows in the diff | The real rebuild needs Blender's export, not on this PC. The stand-in is coupled to the script's every call, so it isn't kept as a test |
| 2026-12-09 | Level script tests: the Variant Sets equal `catalogue.json`'s items and options exactly; `lights.json` equals the light positions; every texture named exists; the derived material rows. Run by `tools/run_python_tests.py` with the tools' tests | A name that differs from the catalogue is an option that silently does nothing in Unreal |
| 2026-12-09 | `srgb()` deleted from the level script: nothing called it (in the old script either) | Owner's choice (phase 14 review) |
| 2026-12-09 | C++ client: `CommandBusConnection` (WebSocket, 2 s retry, `GET /state`), `CommandBusMessages` (plain C++ structs, one per message Unreal acts on, mirroring `schema/`; `ParseCommandBusMessage()`), `CommandBusVariants` (`SwitchCommandBusVariant()`), `CommandBusMoves` (`FCommandBusMover`, `CommandBusPlacement()`), `CommandBusView` (`FCommandBusView`: camera, layout camera, head; easing and pose, no engine objects). `UCommandBusClient` keeps its name and `UPROPERTY`s, so the level loads unchanged | Plain structs, not `USTRUCT`s: nothing reflects over them. Parsing stays as forgiving as before (missing or wrong-typed fields keep defaults); the server validates before sending |
| 2026-12-09 | Unchanged on purpose: log lines (still `LogTemp`, same text), the order a `state` is applied in (camera, layout, moves, choices). Changed: the socket, timer and HTTP callbacks are weak lambdas on the component (were raw captures of it) | A dedicated log category would change what the smoke tests grep for. The weak lambdas only matter at teardown |
| 2026-12-09 | C++ tests: Unreal automation tests (`IMPLEMENT_SIMPLE_AUTOMATION_TEST`, `Inhabit.CommandBus.*`, in `Tests/`, compiled only `WITH_DEV_AUTOMATION_TESTS`), run headless with `UnrealEditor-Cmd -nullrhi`; `PrivateIncludePaths` gets the module folder for `Tests/` | The engine's own framework, no new dependency. They pin Unreal's Json behaviour the parser relies on: a number where a string should be is read as its text (`3` -> `"3"`) |
| 2026-12-09 | Behaviour checked live, old against new: control server + Unreal (`-game -RenderOffscreen`, no streaming or tunnel), a script playing a phone (4 sets, camera, a layout moving the commode and the camera, a model change, undo, camera 179 then -179, end-session); Unreal's 22 `[CommandBus]` lines identical, every set applied, moves 163 placed, 0 not found | The camera's movement isn't in the log; the view's maths is covered by the automation tests |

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
  room.service.test.ts, pairing.test.ts, ...
```

Its messages' schemas live in `schema/room/` at the repo root (one file per message), with generated types in
`control-server/src/generated/room/`. `catalogue/` and `health/` (phase 2) are the working examples.

### `core/`

```
core/
  config.ts                (moved from src/config.ts; phase 2)
  logger.ts                (moved from src/logger.ts; phase 2)
  errors.ts                typed errors + the Express error handler (phase 2)
  validate.ts              Ajv over schema/ (phase 2: files; phase 3: WebSocket messages; HTTP bodies with the first route that has one)
  ws-hub.ts                connections, broadcast, routes each message type to the feature that registered it (phase 2)
  http.ts                  sendJson, size-limited readBody, strict router, empty 404 (phase 2)
  events.ts                the small typed event bus features use (phase 3)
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
| the connect-time `state` message | `snapshot/` | 8 |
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
| 2 | `refactor/express-core` | Express 5 app (`app.ts`), `core/` (config, logger moved; errors, validation, WebSocket hub, events), `schema/` set-up with Ajv and generated types; **`catalogue/` and `health/` as the first complete features** (GET /catalogue, new GET /health); old handler mounted behind them; boundary test | Done, awaiting review: **92 tests, 92 pass** (61 before + 31 new), build clean, schema types current. `events.ts` moved to phase 3 |
| 3 | `refactor/room` | **`room/`**: choices, undo, pairing, end-session; GET /state; `set`, `undo`, `end-session` messages and schemas; `core/events.ts`; Ajv checks at the route / hub | Done, awaiting review: **114 tests, 114 pass** (92 before + 22 new), build clean, schema types current. Body middleware moved to phase 5 |
| 4 | `refactor/view-layout` | **`view/`** (camera, view) and **`layout/`** (layout, room, 3D moves; listens to room events) | Done, awaiting review: **138 tests, 138 pass** (114 before + 24 new), build clean, schema types current |
| 5 | `refactor/voice` | **`voice/`**: POST /voice, dialogue memory, `speech/` (Whisper, Piper, ffmpeg), `intent/` (moved whole) | Done, awaiting review: **154 tests, 154 pass** (138 before + 16 new), build clean, schema types current |
| 6 | `refactor/intent` | `voice/intent/` split into vocabulary, fuzzy, resolve, handle, addressed; `intent.test.ts` unchanged | Done, awaiting review: **170 tests, 170 pass** (154 before + 16 new), build clean, schema types current |
| 7 | `refactor/headtrack-floorplan` | **`headtrack/`** and **`floorplan/`** | Done, awaiting review: **191 tests, 191 pass** (170 before + 21 new), build clean, schema types current |
| 8 | `refactor/pages-stream` | **`pages/`** and **`stream/`**; `server.ts` deleted; `test.ts` split by feature | Done, awaiting review: **212 tests, 212 pass** (192 before + 20 new), build clean, schema types current. The connect-time `state` became **`snapshot/`** |
| 9 | `chore/tooling-foundations` | ESLint + Prettier (+ Ruff), one `npm run check`, coverage floors, request ids + request logging + security headers, `.gitattributes` for LF; each in its own commit | Done, awaiting review: **219 tests, 219 pass** (212 before + 7 new), `npm run check` clean (zero lint warnings), coverage 94.17 % lines / 90.88 % branches / 86.54 % functions (floors 93 / 90 / 85), Ruff clean. No CSP yet (owner: with the React pages) |
| 10 | `refactor/plan-core` | Split `plan.js` into `plan-core.js` (maths) and the drawing / editing code; server loads only the core | Done, awaiting review: **221 tests, 221 pass** (219 before + 2 new), `npm run check` clean, coverage 94.93 % lines / 90.58 % branches / 88.56 % functions. `LayoutSession.moves()` 420–520 ms → ~60 ms |
| 11 | `refactor/tablet-react-tv` | Vite + React + TS set-up in `tablet/`, served by Express; **TV page** rebuilt as features; Vitest + Testing Library | Done, awaiting review: server **226 tests, 226 pass** (221 before + 5 new), `npm run check` clean, coverage 94.96 / 90.58 / 88.41 %; tablet **36 tests, 36 pass**, `npm run check` clean, coverage 97.54 % lines / 90.35 % branches / 89.92 % functions (floors 96 / 88 / 87). CSP on the TV page |
| 12 | `refactor/tablet-react-phone` | **Phone page** rebuilt as features (catalogue, 3D viewer, look dial, plan, voice) | Done, awaiting review: server **227 tests, 227 pass** (226 before + 1 new), `npm run check` clean, coverage 95.04 / 90.65 / 88.41 %; tablet **76 tests, 76 pass** (36 before + 40 new), `npm run check` clean, coverage 98.37 % lines / 91.03 % branches / 93.1 % functions (floors raised to 97 / 90 / 92). CSP on both pages |
| 13 | `refactor/python-tools` | Head tracker and floor-plan reader split + unit tests | Done, awaiting review: **43 Python tests, 43 pass** (head tracker 16, floor-plan reader 27); Ruff clean; old and new outputs byte-identical (see Decisions). Server and tablet untouched |
| 14 | `refactor/unreal` | `build_level.py` package; `CommandBusClient` split, message structs matching `schema/` | Done, awaiting review: **12 Unreal automation tests, 12 pass** (new); Python **66 tests, 66 pass** (43 before + 23 new); editor and game targets compile with no warnings; Ruff clean. Old and new level scripts make the same 4,196 engine calls; old and new clients log the same 22 `[CommandBus]` lines in a live run. Level rebuilt from a fresh Blender export with the old and the new script: identical to the committed level (2,734-line dump); old and new clients' screenshots match within render noise |

## Verification per phase

| Phase | How it's checked |
|---|---|
| 1–10 | `npm test` passes (47 existing + new unit tests); `npm run build` clean; demo smoke test: start, change a tap by phone and by voice, undo, move a fitting on the plan, end session |
| 9 | Also: `npm run check` passes with zero warnings; coverage floors recorded |
| 11–12 | Page tests (Vitest) pass; smoke test on phone (incl. iPad Safari) and TV: catalogue, 3D viewer, look dial, plan, voice, head tracking, end session; pages look as before (side-by-side screenshots) |
| 13 | New Python unit tests; head tracking and plan upload still work in the demo |
| 14 | C++ compiles (editor and game targets) and its automation tests pass headless; the level script's tables have Python tests and its engine calls are compared old against new with a stand-in `unreal` module; the level is rebuilt with both scripts from a fresh export and dumped (assets, actors, variant sets, every variant switched); the client is run live, old and new, with the log and screenshots compared |

## Open questions (to settle when the phase starts)

- **Phase 14 (answered):** UE 5.7 is on this PC (`D:\EpicGames\UE_5.7`, `UE_ROOT`) and, since 2026-12-09, Blender 5.3.1
  (`D:\Blender`, the portable zip), so the C++ and the level rebuild were both verified here.
- **Database (later, not this refactor):** which database Prisma talks to (Postgres for row-level security, or SQLite on an offline site PC). Decide when the first table is needed.

## Handoff

**Done:** Phase 1 (`refactor/foundations`): `src/config.ts`, `src/logger.ts` (`componentLogger()`, `reportError()`), `src/catalogue/` (with `catalogue.json`), `src/main.ts` as the entry (`dist/main.js`). No `process.env` outside `config.ts`, no `console.*` in `src/`. `npm test` runs `"dist/**/*test.js"`, so tests in sub-folders count.

**Phase 1 not verified:** the demo smoke test (phone, voice, undo, plan move) and `tools/make-package.ps1` end to end (needs the cooked Unreal build). Checked instead: the server starts from `dist/main.js`, serves `/`, `/state`, `/catalogue`; `PORT=abc` exits 1; the package's `npm ci --omit=dev` step works in a temp folder.

**After phase 1 the owner reset the target and the docs:** modular monolith (feature folders), one feature per phase, a later tooling phase, planned features after the refactor; docs reorganised (`docs/architecture/`, `docs/rules/`, short `CLAUDE.md`). Phase 1's code is unchanged; phase 2 moves `config.ts` and `logger.ts` into `core/` and turns `catalogue/` into a full feature.

**Notes for later phases:** `server.ts` is 580 lines (was 591), `intent.ts` 379 (was 424). `server.ts` still holds component loggers for `layout`, `headtrack`, `voice` and `floorplan`; they move with their features. All logs go to stdout now (warnings used to go to stderr, so the package's `server-errors.log` only gets crashes).

**Done:** Phase 2 (`refactor/express-core`, stacked on `refactor/foundations`):
- `app.ts` builds an Express 5 app (`createServer()`; `main.ts` and `test.ts` import it). It mounts `health/`, `catalogue/`, then the old handler from `server.ts` (`createLegacy(hub)`), then the empty 404 and the error handler.
- `core/ws-hub.ts` owns the WebSocket server: `hub.on(type, handler)` for features, `fallback` for `server.ts`, hooks for connect, close and binary, `upgrade("/stream-ws", ...)` for the stream proxy.
- `core/` also has `config`, `logger`, `errors` (typed errors and the handler), `http` (`sendJson`, `readBody`, `createRouter`, `notFound`) and `validate` (Ajv over `schema/`).
- `schema/` (README, `catalogue/`, `health/`, `common/error`, `common/ws-error`). `npm run schema:types` regenerates `src/generated/`, and `npm test` fails if it is stale.
- `boundary.test.ts`.
- The client package now copies `schema/` (`tools/make-package.ps1`).

**Phase 2 verified:**
- `npm test`: 92 tests, 92 pass.
- `dist/main.js` started on a spare port: `/`, `/tv`, `/state`, `/catalogue`, `/health` and `/assets/logo.svg` answer 200 without `X-Powered-By` or ETag; `/nope` and `HEAD /catalogue` give empty 404s; `/stream/` gives 502 with nothing streaming. Over the WebSocket: `state` on connect, `bad_json`, then a `set` that `/state` shows.
- `PORT=abc` exits 1.
- The ts-node path (`npm run dev`) serves `/health` and `/catalogue`.
- A copy of the package layout (dist without tests, `npm ci --omit=dev`, `catalogue.json`, `schema/`) starts and serves both.

**Phase 2 not verified:**
- The demo smoke test with Unreal, a phone, voice and a plan move.
- `/stream-ws` against a running Pixel Streaming server; only the routing is unit-tested.
- `tools/make-package.ps1` end to end (it needs the cooked Unreal build).

**Notes for phase 3 (`room/`):**
- Register `set`, `undo` and `end-session` with `hub.on(...)` and add their schemas in `schema/room/`.
- Add `core/events.ts` (room emits `changed` and `session-ended`). `server.ts`'s `endSession` resets camera, view, layout, room and headtrack, which belong to features that arrive later, so until then `server.ts` should listen to `session-ended`.
- Add Ajv checks at the hub (e.g. `hub.on(type, handler, schemaId)`) and an Express middleware for bodies.
- Bad messages must keep answering `{"type":"error","reason":"bad_command","received":...}` (`schema/common/ws-error`).
- Move room state into a `RoomSession` object.
- `server.ts` is 517 lines (was 580). Its catch-all handler body is still indented as when it sat inside `wss.on("connection")`; Prettier (phase 9) fixes that.
- Git warns "LF will be replaced by CRLF" on every commit: `.gitattributes` comes in phase 9.

**Done:** Phase 3 (`refactor/room`, stacked on `refactor/express-core`):
- `room/` is a complete feature: `RoomSession` (choices, undo history of 100), `pairing.ts`, controller, routes (`GET /state`; `set`, `undo`, `end-session` on the hub), events (`changed`, `session-ended`), `index.ts`.
- `schema/room/`: `set`, `undo`, `end-session`, `session-ended`, `choices`; types in `src/generated/room/`. A test checks that `set`'s categories and `choices`' keys are exactly the catalogue's items.
- `core/events.ts` (typed bus); `core/ws-hub.ts` checks registered types against their schema; `core/errors.ts` has `MessageRefused`; `core/validate.ts` has `schemaCheck()` (looked up once).
- `app.ts` builds the room (`RoomSession` with the catalogue's options and names, the controller, the router) and passes `RoomCommands` and the room's events to `createLegacy(hub, roomCmd, roomEvents)`.
- `server.ts` (472 lines, was 541) keeps no choices or history: the voice path uses `roomCmd.choices()`, `.set()`, `.undo()`; the undo reply text (`undoReply()`) stays with voice.

**Phase 3 verified:**
- `npm test`: 114 tests, 114 pass; `src/test.ts` unchanged.
- `dist/main.js` on a spare port: `state` on connect; `set` broadcast; a bad value answered `bad_command` with `received`; `undo`, then `nothing_to_undo`; the Vox pairing (two `set`s and the caption); `GET /state`; `HEAD /state` and `/State` 404; `/health`, `/catalogue` 200; end-session sends the eleven `set`s, `headtrack`, `camera`, `view`, `layout`, `room`, `moves`, `session-ended`, and `/state` is `{}` after.
- The ts-node path (`npm run dev`'s entry) serves `/state` and `/health`.

**Phase 3 not verified:**
- The demo smoke test with Unreal, a phone, voice and a plan move.
- The old end-session order (headtrack before the `set`s) was read from the code, not captured from a running old build.

**Notes for phase 4 (`view/`, `layout/`):**
- Register `camera` and `view` (in `view/`), `layout` and `room` (in `layout/`) with `hub.on(type, handler, schemaId)` and schemas in `schema/view/` and `schema/layout/`; a bad value throws `MessageRefused("bad_command")`.
- Both listen to the room's `session-ended` instead of `server.ts`. Subscription order is message order: today the listener sends `headtrack`, `camera`, `view`, `layout`, `room`, `moves`. Subscribe `view/` before `layout/` in `app.ts`; headtrack (still in `server.ts`, phase 7) and the voice questions keep their listener there.
- `layout/` needs the choices for the 3D moves: `RoomCommands.choices()` through `../room` (layout → room). It takes over the `changed` listener (moves when a moved model changes).
- The connect-time `state` message is still put together in `server.ts` from every feature's state. Decide in phase 4 or 8 how features contribute their part (e.g. each a connect hook, merged in one message: the message must stay one).
- `server.ts`'s fallback still answers `bad_command` itself for unknown types.

**Phases 1–3 merged** into `main` (PRs #1–#3, merge commits), branches deleted.

**Demo smoke test after the merge (2026-12-08, `main` at b1cfad7):** `tools/start-demo.ps1` with Unreal running and streaming; a script played the phone and TV over the WebSocket and `POST /voice`: tap B, "brass tap" as text, a Piper-spoken "change the lighting to daylight" through ffmpeg and Whisper, undo, a plan move of the commode, end-session. Every reply and broadcast was as expected, and Unreal's log shows each change applied (moves: 163 objects placed, 0 not found). Not covered: a real phone and looking at the picture on the TV. Note: a shell started before ffmpeg or `UE_ROOT` were installed doesn't see them; start the demo from a fresh window.

**Done:** Phase 4 (`refactor/view-layout`, from `main`):
- `view/` is a complete feature: `look()` (wrap, clamp, round), `ViewSession`, controller (`state()`, `onCamera`, `onView`, `onSessionEnded`), `viewRoutes` (`camera`, `view` on the hub), `index.ts`.
- `layout/` is a complete feature: `normaliseLayout`/`normaliseRoom`, `toUnrealMove`/`MOVING`, `planFiles()`, `LayoutSession`, controller (`state()`, `onLayout`, `onRoom`, `onChanged`, `onSessionEnded`), `layoutRoutes` (`layout`, `room` on the hub), `index.ts`. It reads the choices through `room`'s front door (layout → room).
- `schema/view/` (`camera`, `view`) and `schema/layout/` (`layout`, `room`, `moves`); types in `src/generated/view/` and `src/generated/layout/`.
- `app.ts` builds both, wires their room listeners after `createLegacy`'s, and gives `createLegacy` their `state()` for the connect message.
- `server.ts` is 319 lines (was 472): head tracking, voice, floor-plan upload, pages, assets, stream and the connect-time `state`. Its fallback now handles only `headtrack`.
- New tests: `view/camera.test.ts`, `view/view.routes.test.ts`, `layout/normalise.test.ts`, `layout/moves.test.ts`, `layout/layout.service.test.ts`, `layout/layout.routes.test.ts`, `app.test.ts` (end-session order).

**Phase 4 verified:**
- `npm test`: 138 tests, 138 pass; `src/test.ts` unchanged.
- `dist/main.js` on a spare port: `camera` (190 → -170), `view`, `layout` (rounded) + `moves` (105 placements), `room` + door `layout` + `moves`, a too-small room and a bad `headtrack` answered `bad_command`, a `set` of a moved commode followed by `moves`; a late screen's `state` has the camera, view, room and moves; end-session sends the eleven `set`s, `headtrack`, `camera`, `view`, `layout`, `room`, `moves`, `session-ended`, and `/state` is `{}` after.
- The ts-node path serves `/health` and the connect `state`.

**Phase 4 not verified:**
- The demo smoke test with Unreal, a phone, voice and a plan move (the 3D moves were checked as messages, not in Unreal).

**Notes for phase 5 (`voice/`):**
- `voice/` takes `POST /voice` (first route with a body: add the Express body middleware and Ajv on the JSON body), `onVoice`, `undoReply`, the dialogue memory and `PENDING_TTL_MS`, `voice.ts` → `voice/speech/`, `intent.ts` moved whole to `voice/intent/`.
- It takes over the dialogue part of `server.ts`'s `session-ended` listener; subscribe it in `app.ts` where `createLegacy` subscribes now (before `view`), so the order stays (it sends nothing itself; headtrack does).
- Error replies of `POST /voice` keep their old shapes (`{"error":"too_large"}`, ...).
- The connect-time `state` is still put together in `server.ts`.

**Done:** Phase 5 (`refactor/voice`, stacked on `refactor/view-layout`):
- `voice/` is a complete feature: `VoiceService` (transcript, reply with the dialogue memory and `PENDING_TTL_MS`, undo reply, spoken reply, `forget()`), controller (`post`, `onSessionEnded`), `voiceRouter` (`POST /voice`: `rawBody`, the JSON-or-audio check, its own error handler), `speech/speech.ts`, `intent/intent.ts` + `intent.test.ts`, `index.ts`.
- `core/http` has `rawBody()`; `core/errors` has `HttpError.reply`, `oldReply()` and `errorHandler(log, {what, internal})`.
- `schema/voice/` (`request`, `reply`, `voice`, `error`); types in `src/generated/voice/`.
- `app.ts` builds voice (`VoiceService(room, speech, Date.now, voiceLog)`), mounts its router before the old handler and subscribes it to `session-ended` first. `main.ts` uses `speech` from `./voice`.
- `server.ts` is 236 lines (was 319): head tracking, floor-plan upload, pages, assets, stream and the connect-time `state`. `createLegacy` now takes only `choices` from the room.
- New tests: `voice/voice.service.test.ts` (6), `voice/voice.routes.test.ts` (7), an old-shape `errorHandler` test, a `rawBody` test, `app.test.ts` (end-session forgets a voice question).

**Phase 5 verified:**
- `npm test`: 154 tests, 154 pass; `src/test.ts` unchanged.
- The new build (`dist/main.js`) and phase 4's build (from a worktree), side by side on spare ports with the real Whisper, Piper and ffmpeg, got the same script: text, question and answer per session, undo, ambient chat, `bad_json`, `text_required`, `empty_audio`, a Piper-spoken WAV ("change the lighting to daylight" → lighting Daylight through ffmpeg and Whisper), junk audio (422 with ffmpeg's message), an 11 MB upload (both reset the connection mid-upload, as `readBody` always did), `GET /voice` 404. The outputs were identical except the two accepted differences (`null` body, `?x=1`).
- The ts-node path answers `POST /voice`.

**Phase 5 demo smoke test (2026-12-09, `refactor/voice` at a60e9c7):** `tools/start-demo.ps1` with Unreal streaming. A script played a phone over the WebSocket and `POST /voice` (tap B, "brass tap" as text, a Piper-spoken "change the lighting to daylight" through ffmpeg and Whisper, a "which one?" question answered, ambient chat ignored, voice undo, phone undo, a plan move of the commode, end-session). Every reply and broadcast was as expected, and Unreal's log shows each change applied (moves: 163 placed, 0 not found). Then the owner used a real phone and the TV: everything worked.

**Finding (not from this phase): Unreal died after about 12 minutes**, and the pages showed "no streamers available". Its log stops mid-session with no crash report. At the same time Windows logged a low virtual memory event: UnrealEditor.exe was using 50.7 GB, WSL/Docker (`vmmem`) 11.6 GB and an unrelated Python 3.4 GB, against a 73.4 GB limit (64 GB RAM + a 9.5 GB page file). The control server, the signalling server and the tunnel kept running. Still open: whether Unreal's memory grows during a session (a leak, e.g. per variant change or per stream viewer) or is that high from the start. Next run: log its memory over a session.

**Notes for phase 6 (`voice/intent/` split):**
- `intent.ts` (335 lines) and `intent.test.ts` now sit in `voice/intent/`; only `voice.service.ts` imports them (`handle`, `addressed`, `describe`, `Pending`). Keep `intent.test.ts` unchanged while splitting.

**Notes for phase 7 (`headtrack/`, `floorplan/`):**
- `POST /floorplan` can use `rawBody({ tooLarge: { error: "That file is over 10 MB." } })` and a router-level `errorHandler(floorplanLog, { what: "Floor plan upload failed", internal: { error: "internal" } })`. Its type check (415) comes *before* the body is read today; keep that order.
- Head tracking's `session-ended` listener is the only one left in `createLegacy`; it must stay before `view`'s in `app.ts`.

**Done:** Phase 6 (`refactor/intent`, stacked on `refactor/voice`):
- `voice/intent/intent.ts` (was 379 lines) is an 11-line front door over `vocabulary.ts` (103), `fuzzy.ts` (38), `resolve.ts` (90), `handle.ts` (132), `addressed.ts` (39). `intent.test.ts` and `voice.service.ts` unchanged.
- New tests: `vocabulary.test.ts` (5, incl. every colour, mood and model word names a catalogue option), `fuzzy.test.ts` (4), `resolve.test.ts` (7).

**Phase 6 verified:**
- `npm test`: 170 tests, 170 pass.
- Old and new `intent.js` side by side: 861,472 comparisons, 0 differences (see Decisions).
- `dist/main.js` on a spare port: `POST /voice` "brass tap", "make it black" (asks which), "the tap" (answers it); `/state` shows the change. The ts-node path loads the rules.

**Phase 6 not verified:** the demo smoke test with Unreal and a real phone (nothing outside `voice/intent/` changed).

**Phases 4–6 merged** into `main` (PRs #5, #7, #8).

**Done:** Phase 7 (`refactor/headtrack-floorplan`, from `main`):
- `headtrack/` is a complete feature: `HeadTracker` (one tracker, the camera owner, frames dropped while busy or over 2 MB; exit puts the head back and says off), `launchTracker()`, pure line and frame rules, controller, routes (`headtrack` message, binary frames, close), `index.ts`.
- `floorplan/` is a complete feature: `FloorplanService` (temp file → reader → removed), `planReader()`, `planExtension()`, controller, `floorplanRouter` (415 before the body, 413, 422, 500 with the old shapes), `index.ts`.
- `schema/headtrack/` (`headtrack`, `head`) and `schema/floorplan/` (`plan`, `error`); types in `src/generated/headtrack/` and `src/generated/floorplan/`.
- `app.ts` builds both, passing `config.python` and `config.toolsDir`; head tracking's `session-ended` listener is subscribed between voice's and view's, so the end-session order is unchanged (`app.test.ts`).
- `server.ts` is 127 lines (was 246): pages, assets, the stream pass-through and the connect-time `state` (head tracking's part from `headtrack.state()`). `createLegacy(hub, room, view, layout, headtrack)` no longer takes the room's events and registers no WebSocket handler.
- New tests: `headtrack/tracker-lines.test.ts` (4), `headtrack/headtrack.service.test.ts` (6), `headtrack/headtrack.routes.test.ts` (3), `floorplan/plan-types.test.ts` (2), `floorplan/floorplan.service.test.ts` (2), `floorplan/floorplan.routes.test.ts` (4).

**Phase 7 verified:**
- `npm test`: 191 tests, 191 pass; `src/test.ts` unchanged.
- Old (`main`) and new builds side by side with stand-in Python tools (see Decisions): bad `headtrack`s, off when off, on, owner's and others' frames, a lost face, a late screen's `state`, another screen taking over, a tracker error, a non-owner leaving, off, the tracker exiting by itself, on then end-session, the owner leaving; `POST /floorplan` PNG, PDF with a parameter, JPEG, a plan the reader refuses, a reader with no answer, a crashing reader, GIF, no type, `IMAGE/PNG`, an empty body, 11 MB (both reset the connection), `GET /floorplan` 404. Identical. The same with a Python that doesn't exist, and the log lines match.
- The ts-node path answers `POST /floorplan` (415) and `/health`.

**Phase 7 not verified:**
- The real tracker and plan reader (no Python with OpenCV / torch on this PC), and the demo smoke test with Unreal, a phone and the TV's camera.

**Finding (not from this phase):** when the tracker's Python can't be started (e.g. `tools/bin/python` missing), Node reports only `error`, never `exit`, so head tracking stayed "on" for good, until the server restarted. **Fixed** after phase 7 with the owner's go-ahead (`fix/headtrack-start-error`): a start error now counts as the tracker stopping, so every screen gets `head` 0,0,0 and `headtrack` off right after the `on`, and the button can be pressed again. 192 tests pass; checked on a running server with a Python that doesn't exist, and the normal path gave the same 80 lines as phase 7's check.

**Notes for phase 8 (`pages/`, `stream/`):**
- What's left in `server.ts`: the two pages, `serveAsset` (flat folder, extension allow-list, `Range`), `proxyStream`, `proxyStreamSocket` (already given to `hub.upgrade` in `app.ts`) and the connect-time `state` (room, view, layout and headtrack parts). Decide where that message lives (e.g. `app.ts` or a small `session/` feature merging the parts).
- Remove `hub.fallback()` from `core/ws-hub.ts` (and its test) when `server.ts` goes; nothing calls it now.
- `app.ts` and `server.ts` each hold the `tablet/assets` path; `pages/` should take it from `app.ts`.
- Split `test.ts` by feature (the plan's phase 8 row).

**Phase 7 merged** into `main` (PR #9); the head tracker fix in PR #10.

**Done:** Phase 8 (`refactor/pages-stream`, from `main`):
- `pages/` is a complete feature: the phone and TV pages, `/assets/*` (flat folder, extension allow-list, `Range`), with the folders passed in by `app.ts`.
- `stream/` is a complete feature: `/stream/*` and the `/stream-ws` upgrade passed through to Pixel Streaming on `config.streamPort`.
- `snapshot/` (new): the connect-time `state` message, from each feature's `state()`; `schema/snapshot/state.schema.json` and its generated type.
- `server.ts` is deleted; `app.ts` mounts only feature routers, then the empty 404 and the error handler. `hub.fallback()` is gone.
- `src/test.ts` is now `src/integration/` (one file per feature + `client.ts`).
- `scripts/schema-types.ts` resolves cross-file `$ref`s from the schema's own folder.
- New tests: `pages/assets.test.ts` (2), `pages/pages.routes.test.ts` (5), `stream/upstream.test.ts` (3), `stream/stream.routes.test.ts` (5), `snapshot/snapshot.service.test.ts` (4), `snapshot/snapshot.routes.test.ts` (1).

**Phase 8 verified:**
- `npm test`: 212 tests, 212 pass.
- Old and new builds side by side (see Decisions): 101 lines, identical except the pages answering a query.
- The ts-node path serves `/`, `/tv`, `/assets/logo.svg`, `/health`, and `/stream/` answers 502 with nothing streaming.

**Phase 8 demo smoke test (2026-12-09, `refactor/pages-stream` at cef7b25):** `tools/start-demo.ps1 -Dx11` (the PC has a Quadro P6000) with Unreal streaming. `/`, `/tv`, an asset, `/catalogue`, `/state`, `/health` and `/stream/` answered the same locally and through the tunnel; a `Range` request gave 206; `/stream-ws` reached the real signalling server (its `config` message came back). A script then played a phone over the WebSocket and `POST /voice`: tap B, "brass tap" as text, a Piper-spoken "change the lighting to daylight" through ffmpeg and Whisper, "make it black" (asked which) answered "the tap", ambient chat ignored, voice undo, phone undo, a plan move of the commode, a late screen's `state` (with 105 moves), end-session (eleven `set`s, `headtrack`, `camera`, `view`, `layout`, `room`, `moves`, `session-ended`; `/state` `{}` after). Every reply and broadcast was as expected, and Unreal's log shows each change applied (moves: 163 objects placed, 0 not found, twice). Unreal used 2.3 GB at the end.

**Phase 8 not verified:** a real phone and looking at the picture on the TV.

**Finding (not from this phase):** `LayoutSession.moves()` takes **420–520 ms** (measured alone in Node: 105 placements through `plan.js` in its sandbox). It runs on the event loop for every `layout` and `room` message, every model change while something is moved, end-session, and every screen that connects while something is moved, so the server answers nothing else for that long. The code is unchanged since phase 4. Phase 10 (`plan-core`) is the natural place to measure where the time goes and fix it.

**Notes for phase 9 (tooling foundations):**
- Every feature's router answers HEAD with `router.head(url, notFound)` before its GET (catalogue, room, pages, stream); a helper in `core/http` could do it, but it's a refactor of its own.
- Request ids and request logging will see the `/assets/*` and `/stream/*` traffic too (videos, the player page's files); consider logging those at `debug`.
- Security headers must not reach the `/stream/*` replies (they are the stream server's own) and must leave the pages working in iPad Safari; check with the integration tests and on a phone.
- Prettier will reformat the files written before it (e.g. the long lines in `integration/`).

**Phase 8 merged** into `main` (PR #11).

**Done:** Phase 9 (`chore/tooling-foundations`, from `main`), one commit per piece:
- `.gitattributes`: LF for text files; Windows scripts and the package's read-me keep CRLF; binaries marked.
- Prettier (`npm run format`, `format:check`) and a formatting sweep; ESLint (`npm run lint`, zero warnings) with
  type-checked rules and the stricter tsc flags (`npm run typecheck`), and the fixes it asked for (type-level only).
- Coverage floors (`npm run test:coverage`) and **`npm run check`** = typecheck + lint + format check + tests with
  coverage.
- `core/requests.ts`: `X-Request-Id` on every reply, one log line per request (see Decisions). `core/security.ts`:
  nosniff, `X-Frame-Options`, `Referrer-Policy`, not on `/stream/*`. Both mounted first in `app.ts`.
- `ruff.toml` at the repo root, a format sweep and lint fixes for the Python (8 files; XPLOR's file left out).
- New tests: `core/requests.test.ts` (4), `core/security.test.ts` (1), `integration/server.test.ts` (2: request ids,
  security headers incl. none on `/stream/`).
- Docs: `CLAUDE.md` and `README.md` commands, overview §4 and §9, rules §2 line endings and Appendix B.

**Phase 9 verified:**
- `npm run check`: typecheck clean, 0 lint problems, Prettier clean, **219 tests, 219 pass**, coverage 94.17 % lines,
  90.88 % branches, 86.54 % functions; a floor set above the total fails the run (checked with 99 %).
- Prettier sweep: the compiled JavaScript is identical with whitespace removed, except trailing commas. Ruff sweep:
  each file's Python AST is identical. `uvx ruff@0.17.6 check .` and `format --check .` pass; every file parses.
- `dist/main.js` on a spare port: `/`, `/tv`, `/state`, `/catalogue`, `/health`, `/assets/logo.svg`, `/nope` carry a
  UUID `X-Request-Id` and the three security headers; `/stream/` (nothing streaming) its 502 with an id and none of
  them; a `Range` request 206; `POST /voice` "brass tap" 200 with speech. The log has one `Request` line each (info,
  warn for the 404, error for the 502), none for `/health`, the asset only at debug, no transcript. Over the
  WebSocket: `state`, a `set` broadcast, `bad_json`. The ts-node path serves `/health` with the new headers.

**Phase 9 not verified:**
- The demo smoke test with Unreal, a real phone (incl. iPad Safari) and the TV: the security headers are the only
  change a browser sees; the TV's `/stream/` iframe is same-origin and gets no new headers.
- The Python scripts weren't run (they need Blender, Unreal, torch or PyMuPDF); the lint fixes are small rewrites
  (lambdas to defs, an import moved, a local renamed), checked by Ruff's pyflakes rules and by parsing.

**Notes for phase 10 (`plan-core`):**
- Run `npm run check` before every commit. New files get Prettier's layout; `src/generated/` and `catalogue.json`
  are ignored on purpose.
- `tablet/` has no lint or format set-up yet (phases 11–12 bring Vite, ESLint and Prettier for the pages);
  `plan.js` is loaded by the server in a sandbox (`layout/plan-files.ts`), so a split must keep `window.InhabitPlan`.
- Measure `LayoutSession.moves()` (420–520 ms, phase 8 finding) before and after.
- Every feature router still answers HEAD with `router.head(url, notFound)` (phase 8 note); untouched here.

**Done:** Phase 10 (`refactor/plan-core`, from `main`):
- `tablet/assets/plan-core.js` (559 lines): the plan's maths, no DOM, as `window.InhabitPlanCore` (geometry, `prepare`,
  `place`, `withOff`, `doorAt`, `resize`, `doorLayout`, `moves3d`, and the constants the drawing needs).
- `tablet/assets/plan.js` (439 lines, was 984): drawing and dragging (`render`, `interact`, `look`), the same
  `window.InhabitPlan` for the pages (`render`, `interact`, `moves3d`, `look`, `resize`, `doorLayout`). `index.html`
  and `tv.html` load `/assets/plan-core.js` before it.
- `layout/plan-files.ts`: `loadPageScript()` runs a page script with its own `window`, in the server's realm (see
  Decisions); `planFiles()` loads only `plan-core.js`.
- `src/plan.test.ts` moved to `layout/plan-core.test.ts` (assertions unchanged; it loads the core as the server does).
- New tests: `layout/plan-files.test.ts` (2).
- References updated: `moves` schema description (and its generated type), command protocol, overview §3, README,
  `blender/export_room.py` comments.

**Phase 10 verified:**
- `npm run check`: typecheck, lint, format clean; **221 tests, 221 pass**; coverage 94.93 / 90.58 / 88.56 %.
- Old `plan.js` (in the old sandbox) against the new `plan-core.js` (in the server's realm): 7 fixed cases (moves,
  resized rooms, `doorLayout`, the resized plan) byte-identical, and 999 random comparisons of `moves3d`, `prepare`,
  `place` and `doorLayout` (300 random layouts, models and room sizes): 0 differences.
- Speed: `moves3d` alone, median 370–413 ms → 55 ms; `LayoutSession.moves()` from the build, median ~60 ms (first call
  ~220 ms while cold), ~90 ms for a resized room.
- Headless Chrome, old `plan.js` against the new pair: four renders (incl. a resized room, a moved door, the camera)
  give the same SVG, side panel and stats (97,115 bytes each), and select, drag, nudge, rotate, undo, redo and reset
  send the same layouts.
- `dist/main.js` on a spare port: `/` and `/tv` load `plan-core.js` before `plan.js`; `/assets/plan-core.js` 200 as
  JavaScript; a `layout` and a `room` over the WebSocket get their `moves` (105 placements); no warnings in the log.
- Ruff clean on `blender/export_room.py` (comments only).

**Phase 10 not verified:** the demo smoke test with Unreal, a real phone (incl. iPad Safari) and the TV.

**Notes for phase 11 (React TV page):**
- The pages use `InhabitPlan.render`/`interact`/`look`/`resize` and `plan-core.js` must load first. The server needs
  `plan-core.js` to stay a plain script that sets `window.InhabitPlanCore` (or `loadPageScript` changes with it).
- `plan.js` still builds the SVG and side panel by hand (`innerHTML` for the panel); the React plan feature can wrap
  it first and port it later.
- `showerFit` has an unused `room` parameter (old; untouched). `tablet/` still has no lint set-up.

**Phase 10 merged** into `main` (PR #13).

**Done:** Phase 11 (`refactor/tablet-react-tv`, from `main`), one commit per piece:
- `build(tablet)`: `tablet/` is an npm project: Vite 8 + React 19 + TypeScript (strict), ESLint (type-checked +
  React hooks rules), Prettier, Vitest + Testing Library (jsdom) with coverage floors, `npm run check`, `npm run dev`
  (Vite on 5173, proxying the page's WebSocket and the server's routes to 8787).
- `refactor(tablet)`: the TV page in React. `tablet/tv.html` is Vite's entry; `src/core/` (connection, room store,
  API, message types, error boundary), `src/features/` (stream, look, intro, plan, upload, headtrack, session,
  screen, each with an `index.ts`), `src/tv/` (`TvApp`, the keys, `tv.css`, `main.tsx`). The server's `pages/`
  serves `/tv` from `tablet/dist` and `/app/*`; its tests use a stand-in build.
- `feat(pages)`: the TV page's Content-Security-Policy (`pages/csp.ts`).
- `build(tools)`: `start-demo.ps1` and `make-package.ps1` need `tablet/dist/tv.html`; the package copies only
  `tablet/assets`, `tablet/dist` and `tablet/index.html`.
- New tests: server `pages/csp.test.ts` (2), `pages/pages.routes.test.ts` (+3: no-cache and CSP, 503 before the
  build, `/app/*`); tablet 36 (core 10, look 4, stream 1, intro 3, camera frames 2, error boundary 1, keys 4, the
  TV page as a viewer sees it 12).
- Docs: `CLAUDE.md` and `README.md` commands, overview §4 and §9.2, protocol (`/tv`, `/app/*`), rules Appendix B.

**Phase 11 verified:**
- Server `npm run check`: **226 tests, 226 pass**, coverage 94.96 / 90.58 / 88.41 %. Tablet `npm run check`:
  typecheck, lint, format clean, **36 tests, 36 pass**, coverage 97.54 % lines / 90.35 % branches / 89.92 %
  functions, build clean (`tv-*.js` 234 kB, 74 kB gzipped; `tv-*.css` 3.6 kB).
- Old (`main`, from a worktree) and new builds side by side on spare ports, each driven by the same script in
  headless Chrome 1920x1080 (intro, Skip, arrow keys, Home, a drag, idle fade, P, select the commode, nudge, R,
  Ctrl+Z, Esc, a mouse drag on the plan, the upload card (P ignored while open), back to 3D, H with no camera, end
  session asked, Esc, asked again, confirmed, the thank-you): the **same 28 steps and WebSocket messages** byte for
  byte (camera angles, `view`, 4 `layout`s, `end-session`), the same console output (the stream's 502 with Unreal
  off, two 404s, on both), no exceptions, **no CSP violation**. 10 screenshots: 8 pixel-identical; the other two differ only
  in a fade caught at a different moment and the upload card's blinking text cursor. (The first run found the end
  dialog's two buttons closer together: the HTML had a space between them; fixed.)
- `/tv` headers (no-cache, CSP with the page's own ws/wss), `/app/*` (type, length, a year's cache), a 503 before
  the build. `npm run dev`: Vite's page reached the server's WebSocket through the proxy and got its `state`.

**Phase 11 not verified:**
- The demo smoke test with Unreal, the real TV (Edge, the launcher's window), a real camera for head tracking, and
  the intro's sound: the page and its CSP were only checked in headless Chrome without a stream or a camera.
- `tools/make-package.ps1` end to end (needs the cooked Unreal build); `start-demo.ps1` not run.

**Notes for phase 12 (React phone page):**
- Add `index.html` as a second Vite input (`rollupOptions.input`) and serve `/` from `tablet/dist` like `/tv`
  (then `PagesDirs.phone` goes, and `make-package.ps1` stops copying `tablet/index.html`); give it a CSP too (the
  phone needs the microphone and the 3D viewer: check `model3d.js` for `eval`/`new Function` and blob workers).
- Reuse `src/core/` (connection, store, API) and the `plan`, `upload`, `look`, `session`, `intro` features; the
  phone needs `catalogue`, `viewer3d` (wraps the generated `model3d.js`), `voice`. `intro.js` and `upload.js`
  can go once nothing loads them (ask before deleting).
- `RoomStore` already merges `state` and applies `set`, `layout`, `room`; the phone also reads `moves`? (check the
  old page) and `error` replies (`bad_command`, `nothing_to_undo`), which `parseServerMessage` ignores today.
- A failed plan fetch is still console-only (Decisions); the phone page shows errors on screen today, so pick one
  way for both with the owner.
- `showerFit`'s unused `room` parameter and the HEAD routes (phase 8/10 notes) are still untouched.

**Phase 11 merged** into `main` (PR #14).

**Done:** Phase 12 (`refactor/tablet-react-phone`, from `main`):
- The phone page in React: `tablet/index.html` is Vite's second entry; `src/phone/` (`PhoneApp`, `main.tsx`,
  `phone.css`: the old page's styles, unchanged); new features `catalogue`, `viewer3d`, `voice`, `status`; `look`,
  `plan`, `session`, `intro`, `upload` and `core/` extended (see Decisions). `assets/intro.js` deleted.
- Server `pages/`: `/` and `/index.html` from `tablet/dist`, never cached, with the phone's
  Content-Security-Policy (`pagePolicy`); 503 with a note before the build, like `/tv`.
- `start-demo.ps1` and `make-package.ps1` need `tablet/dist/index.html` too; the package no longer copies
  `tablet/index.html`. `npm run dev` serves the phone page at `/` (the WebSocket there still goes to the server) and
  passes `/voice` through.
- New tests: tablet 40 (the phone page as a visitor sees it 16, dial rules and throttle 6, catalogue rules 2, model
  stage 3, model script 2, speech detection and WAV 3, microphone and reply player 8); server `pages/csp.test.ts`
  (+1), the page route tests reworked for both pages.
- Docs: `CLAUDE.md`, `README.md`, overview §4 and §9.2, protocol (`/`, `/app/*`), rules Appendix B (the phone's CSP
  and page tests are no longer gaps).

**Phase 12 verified:**
- Server `npm run check`: **227 tests, 227 pass**, coverage 95.04 / 90.65 / 88.41 %. Tablet `npm run check`:
  typecheck, lint, format clean, **76 tests, 76 pass**, coverage 98.37 / 91.03 / 93.1 %, build clean
  (`phone-*.js` 13.9 kB, `tv-*.js` 5.6 kB, `shared-*.js` 236.5 kB / 74.1 kB gzipped, `phone-*.css` 8.5 kB).
- Old and new phone pages side by side in headless Chrome (see Decisions): the same messages, states and console,
  no CSP violation; 9 of 12 screenshots pixel-identical, the rest explained.
- `/` headers on the running build (no-cache, the phone's CSP with its own ws/wss). `npm run dev`: Vite serves `/`
  and `/tv.html`, its WebSocket at `/` got the server's `state`, `/catalogue` and `POST /voice` answered.

**Phase 12 not verified:**
- A real phone (incl. iPad Safari), its real microphone (headless Chrome had none: both pages showed "Microphone
  blocked"), wake lock, the intro's sound, pinch-zoom on the plan, the 3D viewer on a phone's GPU, and the demo
  smoke test with Unreal and the TV.
- `tools/make-package.ps1` end to end (needs the cooked Unreal build); `start-demo.ps1` not run.

**Phase 12 demo smoke test (2026-12-09, `refactor/tablet-react-phone` at e38445f):** `tools/start-demo.ps1 -Dx11`
with Unreal streaming; the tunnel served `/`, `/tv`, `/catalogue` and `/health`. The owner tested the new phone page
on a real phone and the TV: everything worked as expected.

**Finding (not from this phase, same in the old page):** the dial follows every `camera` message from the server
while no finger is on it, including the echo of its own earlier sends. Arrow keys pressed faster than the echo
comes back (seen in the side-by-side run, keys sent back to back by the script) can jump back a step; with 150 ms between keys
both pages behave. Not visible with a finger (held while dragging). A fix (ignore echoes of this phone's own
recent sends) would be a behaviour change: for the owner.

**Notes for phase 13 (Python tools):**
- Open question (top of this plan): `unittest` or `pytest`. Nothing in `tablet/` or `control-server/` should need
  to change; the server's `headtrack/` and `floorplan/` stand-in tests describe what the tools print
  (`schema/headtrack/head`, `schema/floorplan/plan`).
- Still untouched from earlier notes: `showerFit`'s unused `room` parameter, the HEAD routes helper.

**Phase 12 merged** into `main` (PR #15).

**Done:** Phase 13 (`refactor/python-tools`, from `main`):
- `tools/headtrack/`: `head_math.py` (`head_from`, `OneEuro`, `HeadTracker`: calibration, lost grace, clipping,
  smoothing, the line to print), `head_track.py` (52 lines, was 126: frames, the detector, printing),
  `test_head_math.py` (16, incl. the old `--selftest` checks).
- `tools/floorplan/`: `plan_scale.py`, `plan_shape.py`, `plan_load.py`; `read_plan.py` (75 lines, was 207: the
  model call, `preview()`, the JSON line); `test_plan_scale.py` (8), `test_plan_shape.py` (12), `test_read_plan.py`
  (7, `read()` with a stand-in segmenter, `load()` of an image), `test_helpers.py` (drawn test plans).
  `xplor_predict.py` and `make_samples.py` unchanged.
- `tools/run_python_tests.py`: `uv run tools/run_python_tests.py` runs both folders' tests (see Decisions).
- `tools/make-package.ps1` leaves the Python tests out.
- Docs: `CLAUDE.md` and `README.md` commands (README "Python tests"), overview §4 and §9.1, rules §9 and
  Appendix B ("No Python tests" removed).

**Phase 13 verified:**
- `uv run tools/run_python_tests.py`: **43 tests, 43 pass**; two deliberate breaks (the clip limit, `fit_numbers`)
  each fail the run with exit 1. `uvx ruff@0.17.6 check .` and `format --check .` clean.
- Old and new side by side (see Decisions): the head tracker's output identical for three seeds (about 3,100 lines
  each, about 70 `lost`); the reader's 8 answers identical byte for byte, previews included. With the stand-in, the
  three sample PDFs read back as drawn (2700 x 2300, door S at 1000, 800 wide; 3300 x 2600, N 1250, 800;
  3600 x 2400, S 900, 900); a PDF without a note took its scale from the written 3000 x 2400.
- The new `head_track.py` starts as the server starts it (`python -W ignore -u head_track.py`, the sibling import
  found) and exits 0 when its input closes.

**Phase 13 not verified:**
- The real tools: no `tools/bin/python` with torch, no YuNet model and no XPLOR weights on this PC. Head tracking
  and plan upload in the demo (rules §9: before merging anything that touches the room).
- `tools/make-package.ps1` end to end (needs the cooked Unreal build); the new line was only read.

**Finding (not from this phase):** an uploaded **image** (PNG, JPEG) always ends in "No scale on the drawing ...
Type the size in": only a PDF gives a scale note or written numbers (no text is read from images). The server and
the pages accept images. Whether to read numbers from images (OCR) or accept only PDFs is for the owner.

**Notes for phase 14 (Unreal):**
- Open question (top of this plan): can the owner build the Unreal project and rebuild the level to verify it?
- mypy on the Python's pure code is still a known gap (rules Appendix B); `head_math.py`, `plan_scale.py` and
  `plan_shape.py` are the natural first targets.
- Still untouched from earlier notes: `showerFit`'s unused `room` parameter, the HEAD routes helper.

**Phase 13 merged** into `main` (PR #16).

**Done:** Phase 14 (`refactor/unreal`, from `main`):
- `unreal/Scripts/`: `build_level.py` (17 lines, was 712; same command) runs `inhabit_level/build.py`. Engine steps:
  `materials.py`, `meshes.py`, `lights.py`, `scene.py`, `variants.py`. No `unreal` import: `material_values.py`,
  `light_values.py`, `variant_values.py`, `units.py`, `settings.py`. Tests: `test_material_values.py` (7),
  `test_light_values.py` (9), `test_variant_values.py` (7), found by `tools/run_python_tests.py`.
- `unreal/Source/CommandBusClient/`: `CommandBusClient.cpp` (115 lines, was 330: wiring and the camera tick),
  `CommandBusConnection`, `CommandBusMessages`, `CommandBusVariants`, `CommandBusMoves`, `CommandBusView`;
  `Tests/CommandBusMessagesTest.cpp` (8), `Tests/CommandBusViewTest.cpp` (4). `Build.cs`: the module folder on the
  private include path.
- Docs: `unreal/README.md` (the listener's files, the level package, Test), `CLAUDE.md`, `README.md` (Python
  tests), overview §4 and §9.1, `command-protocol.md` (the structs), rules §9 (the Unreal rows).

**Phase 14 verified:**
- `Build.bat InhabitEditor` and `Build.bat Inhabit` (the game, no editor code) Win64 Development: succeeded, no
  warnings. The old code built the same way first, as a baseline.
- `UnrealEditor-Cmd ... -ExecCmds="Automation RunTests Inhabit.CommandBus;Quit" -nullrhi`: **12 tests, 12 pass**,
  exit 0. The first run had 3 failures (my wrong guesses about the Json reader, see Decisions), and it exited
  non-zero then, so a failing test fails the command.
- `uv run tools/run_python_tests.py`: **66 tests, 66 pass**. `uvx ruff@0.17.6 check .` and `format --check .` clean.
- Level script, old and new against a recording stand-in for `unreal` (see Decisions): the same 4,196 calls, the
  same `lights.json` (also equal to the committed one).
- Live, old client and new (see Decisions): the same 22 `[CommandBus]` lines.

**Phase 14 verified after review (2026-12-09, Blender 5.3.1 installed in `D:\Blender`):**
- Export: `export_room.py` on `room_shell.blend` wrote the FBX and a `plan.json` equal to the committed one but
  for its `generated` time (restored).
- Rebuild with the old script (from `main`) and with the new one, from that FBX: both `INHABIT_BUILD_OK meshes=126
  lights=23`. A read-only dump (scratch script run with `UnrealEditor-Cmd -run=pythonscript`: 204 assets with
  texture settings, material parents and parameters, mesh slots and bounds; 168 actors with transforms, tags,
  meshes, materials, visibility, light, camera, post-process and reflection settings; the 11 Variant Sets'
  bindings and captured properties; then every variant switched on and what it changed): **old, new and the
  committed level identical**, 2,734 lines each. `lights.json` unchanged. The rebuilt `.uasset` files differ in
  bytes only, so the committed `Content/` was restored rather than recommitted.
- The camera in the picture: the game in a window (`-game -windowed`, no streaming), a script playing a phone
  (look right and down, move the view's spot on the plan, look left and up, Emerald tiles + Evening light +
  basin C + brass, end session), a capture of Unreal's own window after each step. Every step looks right, and
  end session returns to the start view. Old client against new: mean pixel difference 0.41-0.83 per step,
  against 0.82 between two captures of the same view (Lumen's noise) and 63.8 between two different views.

**Phase 14 not verified:**
- Head tracking in the picture (no camera script), Pixel Streaming, and a real phone and TV: the owner's demo
  smoke test before merging.
- `tools/make-package.ps1` end to end (unchanged; needs the cooked build).

**Decisions needed (owner):**
- ~~`light_values.srgb()` is unused: delete it?~~ Deleted (owner, 2026-12-09).
- The level script's stand-in `unreal` module could become a committed test (catches a typo in an engine step
  without a 2-minute editor run), but it would need updating with every change to the script. Recommendation: no.

**Notes for after the refactor:**
- A `LogCommandBus` log category instead of `LogTemp`, when the smoke tests no longer grep the old lines.
- mypy on the Python's pure code is still a known gap (rules Appendix B); the `*_values.py` modules, `head_math.py`,
  `plan_scale.py` and `plan_shape.py` are the natural first targets.
- Still untouched from earlier notes: `showerFit`'s unused `room` parameter, the HEAD routes helper.

**Next:** the refactor's phases are all done once phase 14 is merged. Planned features (overview §10) each get
their own plan.
