# CLAUDE.md

Guidance for Claude Code working in this repository.

**Rules:** general engineering rules live in [`docs/rules/engineering-rules.md`](docs/rules/engineering-rules.md) and apply here. This file adds what is specific to Inhabit, including where Inhabit differs from the rulebook. **Where they disagree, this file wins.**

## What this is

Inhabit is an immersive room for showing bathroom fittings. A visitor changes taps, tiles, lighting and so on by voice or from a phone, and Unreal renders the room live on the screens.

The code works well as a demo but wasn't built to scale. **The current goal is to give it production foundations** (modular code, tests, logging, config, flags) without breaking the demo. Read `docs/architecture/command-protocol.md` for the JSON messages. The architecture and file map go in `docs/project-overview.md` (not written yet; until then, see the refactor plan's *Target structure*). `docs/architecture/overview.md` is the original design plan: use it for intent and the tech stack, but **where the code differs, the code is the source of truth**; flag the difference instead of changing the code to match (the plan lists the known ones).

## Tech stack

| Part | Stack |
|---|---|
| Control server | Node LTS + TypeScript, **Express 5** (replacing Node's own `http` in refactor phase 5), `ws`, pino |
| Message contract | **JSON Schema** in `schema/`, validated with Ajv, TypeScript types generated from it; Unreal mirrors it in C++ (from phase 2) |
| Database | **Prisma**, for anything database-related (none yet; rules below) |
| Phone and TV pages | **React + TypeScript + Vite**, built to `tablet/dist`, served by the control server (from phase 8; plain HTML until then) |
| Tests | `node:test` for the server; Vitest + Testing Library for the pages |
| Renderer | Unreal Engine 5.7, C++ for the WebSocket/JSON client |
| Voice | ffmpeg → whisper.cpp → keyword rules (no language model) → Piper, all offline |

Don't add another framework or library for something this stack already covers.

## Layout and commands

| Folder | What it is |
|---|---|
| `control-server/` | Node/TypeScript hub (port 8787): state, undo, catalogue, voice, layout. The core |
| `unreal/` | UE 5.7 project. `Source/CommandBusClient/` is the C++ side of the protocol. `Content/` is built by `Scripts/build_level.py`, never edited by hand |
| `tablet/` | Phone page (`index.html`) and TV page (`tv.html`), served by the control server (moving to React + Vite) |
| `tools/` | Setup, start/stop scripts, Python floor-plan reader and head tracker |
| `blender/` | Master room file and export scripts |
| `package/` | Install bundle for a client machine |
| `docs/` | Protocol, overview, engineering rules, plans (`docs/plans/`) |

```powershell
cd control-server
npm install
npm test          # compiles, then runs src/*.test.ts with node --test
npm run build
npm run dev       # runs the server with ts-node

tools/setup.ps1       # download Whisper, Piper, models; build streaming server
tools/start-demo.ps1  # start everything
tools/stop-demo.ps1
```

**Platform:** the room runs on Windows only (Unreal, GPU drivers, the `.exe` voice tools). The control server and its tests must still run on Linux, so CI can run them later.

## Inhabit-specific rules and exceptions to the rulebook

### Git

- **Docs-only changes** (Markdown, `CLAUDE.md`, `docs/`) may be committed straight to `main`. Everything else goes through a short branch (`feat/`, `fix/`, `refactor/`, `chore/`) and a reviewed PR. Never merge a PR yourself.
- **Conventional Commits** for every commit and PR title (rulebook §2). Scopes are the area touched: `control-server`, `voice`, `intent`, `protocol`, `unreal`, `tablet`, `tools`, `blender`, `docs`. Example: `feat(voice): ask which tap when the name is unclear`.
- Stage files by name; check `git status` first. Personal or draft documents in the working folder are never committed.

### Checks and CI

- **CI (GitHub Actions) is planned for later; don't set it up unless asked.** Until then, run the checks locally before every commit and PR. Keep one command per component that runs everything CI will run.
- Lint/format tooling (ESLint + Prettier, Ruff for Python) and `.gitattributes` line-ending rules are **not set up yet**. Adopt them in their own `chore`/`build` commits, not mixed into other work.

### Logging and errors

- One shared logger per component (rulebook §7); no new bare `console.*` in the control server, and replace them when touching that code.
- Log fields include the component (`voice`, `headtrack`, `floorplan`, `intent`, ...) and, once it exists, the site/device id.
- Errors go through one `reportError()` so an error tracker can be plugged in later. It must work offline: buffer locally, send when back online.
- Never log audio, camera frames, transcripts tied to a person, or secrets.

### Data and multi-tenancy

There is no database yet. When one is added, use **Prisma** for all access (schema in `schema.prisma`, changes only through `prisma migrate`; no raw queries except in migrations), and design for many clients from day one:

- Every row of client data carries a `tenant_id` (the client company) and, where relevant, a `site_id` (one room): `NOT NULL`, with foreign keys.
- **Enforce isolation in the database**, not only in code: foreign keys, `NOT NULL`, `CHECK`, `UNIQUE (tenant_id, ...)` and row-level security (e.g. Postgres RLS). Prisma's schema can't express `CHECK` or RLS, so those go in SQL inside Prisma migrations.
- UUIDs for tenants, sites, devices and products. Migrations per rulebook §10.

### Feature flags

- New or risky features ship behind a flag, so they can be enabled for specific clients/sites and switched off without a redeploy.
- Read flags through **one flags module**. Resolution order: site override → tenant override → default.
- Every flag has a safe default that works offline. Remove the flag once the feature is fully rolled out.

### Code structure

- **A modular refactor is in progress:** see `docs/plans/2026-12-modular-refactor.md`. Each phase runs in its own chat; follow the plan's "Starting a phase" steps and keep its progress table and handoff up to date.
- Small, single-purpose modules (rulebook §4). `server.ts` and `intent.ts` are being split up; don't make them bigger.
- **The control server is layered: routes → controllers → services → domain.** Routes (Express routers, plus one table for WebSocket message types) only map a URL or message type to a controller; validation middleware checks input against `schema/` first; controllers call services and send replies; services do the work and never see an HTTP request, response or socket; domain code is pure. Imports only point down that chain. New code goes into the layer it belongs to, never back into a route or controller. Full layout and import rules: the refactor plan's *Target structure*.
- Room logic (state, undo, pairing rules, layout maths) stays pure and unit-tested; HTTP/WebSocket code only wires it up.
- `docs/architecture/command-protocol.md` is the single source of truth for messages. Change messages in backwards-compatible ways (add a version field rather than silently changing shapes).

## Future direction: design so this fits later

The product is expected to grow from one hand-run room into **many rooms at client sites**. Each site will run its own **local PC** (Unreal rendering, head tracking, voice, control server), and **our central server** will manage all sites: monitoring, updates, licensing, remote support and analytics. Don't build the central side unless asked, but keep every change compatible with it:

- **The room must run fully offline.** Nothing in the real-time path (rendering, head tracking, voice, commands) may depend on the internet or on our servers. Cloud features are optional and fail gracefully.
- **Outbound-only.** The site PC opens connections to our servers over TLS (the server can still send commands back over them). Never require inbound ports on a client's network.
- **No hardcoded site specifics.** Ports, paths, hostnames, room sizes and credentials come from config, read in one module (rulebook §6).
- **Identity and versions.** Code should be ready to know its tenant, site and device, and its app/content version.
- **Supervisable processes.** Each process starts cleanly on boot, survives a restart at any time without losing important state, and exposes `/health`, so a watchdog can restart it and report on it.
- **Content separate from code.** Products, finishes, scenes and layouts stay data-driven (like `catalogue.json`), so content can be updated without a new engine build.
- **Telemetry-ready.** Health and usage events (sessions, commands, errors, FPS, crashes) go through the logger as structured events, so they can be shipped to a central server later.
- **Licensing-ready.** Keep start-up behind one place where a signed, expiring licence check can be added later.
- **Privacy.** Camera and microphone input is used only in real time. Never record, store or send video frames or audio off the machine; only numeric data (e.g. head position) and text commands. Personal data, if ever collected, follows India's Digital Personal Data Protection Act, 2023.
