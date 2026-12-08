# CLAUDE.md

Guidance for Claude Code working in this repository.

## What this is

Inhabit is an immersive room for showing bathroom fittings. A visitor changes taps, tiles, lighting and so on by voice or from a phone, and Unreal renders the room live on the screens.

The code works well as a demo but wasn't built to scale. **The current goal is to give it production foundations** (the rules below) without breaking the demo. Read `docs/project-overview.md` for the architecture and file map, and `docs/command-protocol.md` for the JSON messages.

## Layout and commands

| Folder | What it is |
|---|---|
| `control-server/` | Node/TypeScript hub (port 8787): state, undo, catalogue, voice, layout. The core |
| `unreal/` | UE 5.7 project. `Source/CommandBusClient/` is the C++ side of the protocol. `Content/` is built by `Scripts/build_level.py`, never edited by hand |
| `tablet/` | Phone page (`index.html`) and TV page (`tv.html`), served by the control server |
| `tools/` | Setup, start/stop scripts, Python floor-plan reader and head tracker |
| `blender/` | Master room file and export scripts |
| `package/` | Install bundle for a client machine |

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

## Rules (always follow)

### 1. Git and GitHub hygiene

1. **`main` stays deployable.** Never commit code straight to `main`. Anything on `main` must build and pass tests. Exception: documentation-only changes (Markdown, `CLAUDE.md`, `docs/`) may be committed directly to `main`.
2. **Each feature or fix lives on a short-lived branch off `main`** (`feat/...`, `fix/...`, `refactor/...`, `chore/...`). Keep branches small and focused; one concern per branch.
3. **A PR is merged only after review.** Open a PR for every change. Never merge a PR yourself.
4. **Never commit unnecessary files.** Build output, downloaded tools/models, caches, logs, secrets, `.env` files and personal or draft documents stay out. Check `git status` before committing and add new patterns to `.gitignore` instead of committing them. Stage files by name, not `git add -A`.
5. **Tests from the start.** New logic comes with automated tests; bug fixes come with a test that would have caught the bug. Run `npm test` before every commit that touches `control-server/`. Pure logic (intent parsing, layout maths, state rules) should be tested without starting the server, Unreal or the voice tools.
6. **CI (planned).** CI with GitHub Actions will be added later; don't set it up unless asked. Until then, run the tests locally before opening a PR. Keep every component testable from a single command so it can move into CI unchanged.
7. **Conventional Commits.** Every commit message follows [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, in the imperative, lower case, no full stop.
   - Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `style`, `revert`.
   - Scope is the area touched, e.g. `control-server`, `voice`, `intent`, `unreal`, `tablet`, `tools`, `blender`.
   - Breaking changes (e.g. to the command protocol) use `!` after the type/scope and a `BREAKING CHANGE:` footer.
   - Examples: `feat(voice): ask which tap when the name is unclear`, `fix(tablet): keep plan view in sync after undo`, `docs: add CLAUDE.md`.
   - PR titles follow the same format.

### 2. Logging and error tracking

- Use **one shared logger module** per component, not bare `console.log`/`console.warn` in new code. When touching code that uses `console.*`, move it to the logger.
- Logs are **structured** (JSON lines): timestamp, level (`debug`/`info`/`warn`/`error`), component (e.g. `voice`, `headtrack`, `floorplan`), message, and context fields. Once a site/device identity exists, include it in every line.
- **Never swallow errors silently.** An empty `catch {}` needs a comment saying why it's safe; otherwise log it with context.
- Errors go through **one error-reporting function**, so an error tracking service (e.g. Sentry) can be plugged in later in one place. It must work offline: buffer locally and send when the connection is back.
- Write logs to rotating files as well as the console, so they can be collected from a remote machine later.
- Never log secrets, audio, camera frames or personal data.

### 3. Data and multi-tenancy

There is no database yet. When persistent data is added, design it for many clients from day one:

- Every row of client data carries a **`tenant_id`** (the client company) and, where relevant, a **`site_id`** (one room). `NOT NULL`, with foreign keys.
- **Enforce isolation at the database level**, not only in application code: foreign keys, `NOT NULL`, `CHECK` and `UNIQUE (tenant_id, ...)` constraints, and row-level security (e.g. Postgres RLS) so a query can't read another tenant's rows even if the app forgets a filter.
- Schema changes go through **versioned migrations** checked into the repo. Never change a schema by hand.
- Use stable IDs (UUIDs) rather than names for tenants, sites, devices and products.

### 4. Feature flags

- New or risky features ship **behind a flag**, so they can be turned on for specific clients/sites only, and switched off without a redeploy.
- Read flags through **one flags module**, never ad-hoc env checks scattered around the code. Flags resolve in this order: site override → tenant override → default.
- Flags must have a **safe default that works offline** (the room must still run if the flag source can't be reached).
- Name flags clearly (`voice.large_model`, `layout.drag_fittings`) and remove a flag once its feature is fully rolled out.

## Future direction: design so this fits later

The product is expected to grow from one hand-run room into **many rooms at client sites**. Each site will run its own **local PC** (Unreal rendering, head tracking, voice, control server), and **our central server** will manage all sites: monitoring, updates, licensing, remote support and analytics. Don't build the central side unless asked, but make every change compatible with it:

- **The room must run fully offline.** Nothing in the real-time path (rendering, head tracking, voice, commands) may depend on the internet or on our servers. Cloud features are optional add-ons that fail gracefully.
- **Outbound-only.** A site connects out to our servers over TLS. Don't add anything that needs inbound ports opened on a client's network.
- **No hardcoded site specifics.** Ports, paths, hostnames, room sizes, catalogue choices and credentials come from config (files or env), with sensible defaults. Secrets never go in code or the repo.
- **Identity and versions.** Code should be ready to know which tenant, site and device it is, and which app/content version it runs. Keep `docs/command-protocol.md` the single source of truth for messages, and evolve the protocol in backwards-compatible ways (add a version field rather than silently changing message shapes).
- **Supervisable processes.** Each process should start cleanly on boot, survive being restarted at any time without losing important state, and expose a simple health check (e.g. a `/health` endpoint), so a watchdog can restart it and report on it.
- **Content separate from code.** Products, finishes, scenes and layouts stay data-driven (like `catalogue.json`), so content can be updated without a new engine build.
- **Telemetry-ready.** Health and usage events (sessions, commands, errors, FPS, crashes) should go through the logger as structured events, so they can be shipped to a central server later.
- **Privacy.** Camera and microphone input is used only in real time. Never record, store or send video frames or audio off the machine; only numeric data (e.g. head position) and text commands. Any future personal data must follow India's Digital Personal Data Protection Act, 2023.
- **Security basics.** No default or shared passwords, TLS for anything leaving the machine, validate all input arriving over HTTP/WebSocket.

## Working style

- Prefer small, single-purpose modules over large "god files". `server.ts` and `intent.ts` are planned to be split up; don't make them bigger: put new logic in its own module with its own tests.
- Keep changes small and on a branch; explain trade-offs when a rule above conflicts with keeping the demo working, and ask before taking a shortcut.
- When unsure whether something belongs in the local room or the future central server, ask.
