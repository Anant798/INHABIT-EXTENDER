# Engineering rules (Inhabit)

How code is written and changed in this repository: for the team and for AI coding assistants.
`CLAUDE.md` repeats the few rules that must never be missed and points here for the rest; the two must
never disagree (if they do, fix the docs and ask the owner).

Rules about things Inhabit doesn't have yet (user sign-in, a database, an error tracker) are in
[Appendix A](#appendix-a-when-we-add) and apply from the day that thing is added. Rules Inhabit doesn't
meet yet are listed in [Appendix B](#appendix-b-known-gaps), so nobody mistakes them for done.

How Inhabit works: [`../architecture/overview.md`](../architecture/overview.md).

---

## 0. Principles

1. **Small, verified steps.** Do one piece of work, prove it works, report, then move on.
2. **Measure, don't eyeball.** Quality claims come with numbers: test counts, coverage, timings,
   before/after.
3. **One source of truth** for every rule, type, config value and piece of state. Derive the rest.
4. **Fail loudly and early.** Bad config stops start-up; bad input is refused at the boundary; errors
   are never swallowed.
5. **Security, privacy and data safety beat speed.** Nothing irreversible without an explicit yes.
6. **Honesty over optimism.** Say what was verified and what was not.
7. **The room must keep working.** Nothing may break the live demo; offline operation comes first (§18).

---

## 1. Working rules (humans and AI assistants)

- **Plan, then work one workstream at a time.** Keep a written plan in `docs/plans/` with a progress
  table, decisions and a handoff. After each workstream: run the checks, update the plan, report, and
  **stop** for review.
- **Say what the work will deliver before starting it:** which features, folders or screens will exist
  at the end, and what will not change yet. If a step is groundwork with nothing visible, say so up front.
- **Who decides what:**
  - **Decide yourself, then record it** (in the plan's decisions table) and list it in the report:
    technical details within the agreed stack (§3, `CLAUDE.md`): file and function names, internal APIs,
    test structure, which library of the agreed stack to use for a detail.
  - **Ask the owner first, with a recommendation:** anything a visitor, the room, the TV, the phone, the
    client package or a message would notice; a new dependency or tool outside the agreed stack;
    deleting data or files; anything outward-facing (emails, public pages, deploys, paid services).
- **Never trim scope or skip checks on your own.** If time is short, say so and let the owner choose.
- **Report honestly.** Never claim a check passed without running it. Report with numbers ("61 tests,
  61 pass"), list what was *not* verified, and say why.
- **Don't re-ask settled decisions.** Read the plan's decisions table before asking.
- **Leave a handoff.** A new chat or teammate must be able to continue from the docs alone.
- **The code is the source of truth** over design docs. When they differ, flag it and fix the doc; don't
  change the code to match a doc without asking.
- **AI assistants specifically:**
  - Follow `CLAUDE.md`; its hard rules override defaults.
  - Never print secret values (`.env`, tokens). Check shape only (set / unset, length, prefix).
  - Never test with the owner's real accounts or data; create throwaway test data and delete it.
  - Verify that edits actually applied (scripted replacements can silently miss or misfire), and read a
    diff's size before committing: a one-line change must show as one line.
  - Never merge a pull request.

---

## 2. Version control

- **Trunk-based.** `main` is always demo-ready. Code changes land through a pull request from a
  short-lived branch, reviewed and merged by the owner. Delete the branch after merge.
- **Docs-only changes** (Markdown, `CLAUDE.md`, `docs/`) may be committed straight to `main`, unless a
  branch already changes the same files (then they go on that branch to avoid conflicts).
- **Branch names:** `<type>/<short-kebab-summary>`, types `feat`, `fix`, `refactor`, `chore`, `docs`, `test`.
- **Conventional Commits** for every commit and PR title: `<type>(<scope>): <imperative summary>`
  (≤ ~72 chars, no trailing period). Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`,
  `build`, `ci`. Scopes: `control-server`, `voice`, `intent`, `protocol`, `unreal`, `tablet`, `tools`,
  `blender`, `package`, `docs`. Example: `feat(voice): ask which tap when the name is unclear`.
  Breaking change: `!` after the type and a `BREAKING CHANGE:` footer.
- **Atomic commits.** One logical change each; tests green after every commit. Never mix a refactor, a
  formatting sweep or a dependency bump into a feature.
- **Write the *why*** in the body; the diff already shows the *what*.
- **Stage files by name** after checking `git status`. Personal or draft documents in the working folder
  are never committed.
- **Nothing is pushed until the owner says so** (owner, 2026-12-10). Commit locally as you go; when a piece of
  work is done (a branch ready for review, the fixes after a review, a finished docs change), report it and wait.
  Push or open a PR only when the owner asks, then one push per branch. Bookkeeping (a PR number, "merged" in a plan's progress table) is not pushed on its own: it goes in with
  the next real change, or into the branch before its one push.
- **Pull/rebase before you push.** Never force-push a shared branch.
- **Never commit:** `node_modules/`, build output (`dist/`), `.env` files, credentials, downloaded tools
  and models (`tools/bin/`, `tools/models/`), OS junk. Unreal assets go through Git LFS.
- **Line endings:** LF for text files, enforced by `.gitattributes`; Windows-only scripts (`.bat`, `.cmd`, `.ps1`)
  and the client package's read-me keep CRLF.

### Pull requests

- One PR = one focused change, describable in one sentence.
- Description: what changed, why, how it was tested (numbers), what wasn't verified.
- **PR checklist:**
  - [ ] One change; title is a Conventional Commit summary.
  - [ ] Input validated at the boundary (§5).
  - [ ] Tests added or updated; full suite passes locally.
  - [ ] Lint, format and typecheck pass; no stray debug prints.
  - [ ] No secrets or generated files committed by hand.
  - [ ] `.env.example` updated for new config.
  - [ ] Docs updated: `architecture/overview.md` when architecture changed, `command-protocol.md` when
        messages changed, the plan's progress table.
  - [ ] Demo smoke test done, or listed as not done.

---

## 3. Code style, tooling and stack

- **The agreed stack** (`CLAUDE.md`, overview §9.1): Node + TypeScript, Express 5, `ws`, pino, JSON Schema
  + Ajv, Prisma (when a database exists), React + TypeScript + Vite for the pages, `node:test` and Vitest, Playwright for end-to-end tests (`e2e/`, plan
  `../plans/2026-12-e2e-tests.md`).
  Don't add another library for something the stack already covers.
- **Tooling is the source of truth, not taste:** formatter + linter + type checker, run the same way
  locally and in CI.
  - TypeScript: Prettier + ESLint (flat config, typescript-eslint), TypeScript `strict`.
  - Python: Ruff (lint + format); mypy on pure code.
- **One command per component runs everything CI will run** (e.g. `npm run check` = typecheck + lint +
  format check + tests). Run it before every commit.
- **Zero warnings.**
- **Strictness:** TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noImplicitReturns`. Lint: no floating promises
  (`void` for deliberate fire-and-forget), no `any`, `===` only, type-only imports for types, no `console`
  in server code, React's hooks rules in the pages. Prefix intentionally unused parameters with `_`.
- **A disabled rule needs a reason** next to it. No blanket disables.
- **Tooling changes go in their own `chore`/`build` commits**, never mixed into other work.
- **Never hand-format.** Formatting sweeps go in their own commit.
- **File and import casing must match the disk exactly** (Linux is case-sensitive).
- **No hardcoded hosts, URLs, ports, paths, room sizes or keys** in application code (§6).
- **No dead code.** Delete obsolete files and switched-off features.
- **Generated code is generated:** `unreal/Content/` (from `build_level.py`), `tablet/assets/model3d.js`
  (from `tools/viewer3d/`), `plan.json` (from Blender), types from `schema/`. Never hand-edit; regenerate.

---

## 4. Architecture and code organisation

### 4.1 Modular monolith

The control server is **one process built from feature modules**; the pages follow the same pattern. The
feature map for Inhabit is in the overview (§9.2).

- **One folder per feature** (`room/`, `voice/`, `catalogue/`, `layout/`, ...). It owns everything about
  that feature: its routes, controller, service, pure rules, schemas, tests.
- **Inside a feature, layers point one way:**

  | Layer | File | Does | Must not |
  |---|---|---|---|
  | Routes | `<feature>.routes.ts` | Maps URLs (an Express router) and WebSocket message types to controller functions, with their validation | Contain logic |
  | Controller | `<feature>.controller.ts` | Takes validated input, calls the service, sends the reply or broadcast | Hold business rules, spawn processes, read files |
  | Service | `<feature>.service.ts` | Does the work; plain values in, plain values out | See a request, a response or a socket; import Express or `ws` |
  | Rules | e.g. `pairing.ts`, `intent/` | Pure logic | Do I/O, read the clock, use randomness |

- **`core/` is infrastructure only:** config, logger, errors, validation middleware, the WebSocket hub,
  HTTP helpers. Every feature may use `core/`; `core/` never imports a feature. Code moves into `core/`
  only when two or more features need it **and** it contains nothing feature-specific.
- **Each feature has one front door:** its `index.ts` exports what other features may use. Other features
  import only `../room` (the `index.ts`), never `../room/room.service`.
- **Dependencies point one way** (e.g. `voice → room → catalogue`). A feature that needs to tell others
  something emits an **event** (`room` emits `session-ended`; `layout`, `view`, `voice` and `headtrack`
  listen) instead of importing them. No cycles.
- **`app.ts` is the only place that constructs and wires things** (creates services, mounts routers,
  subscribes listeners). `main.ts` only starts it.
- **A test checks the boundaries:** no imports past a front door, no cycles, nothing from `core/` into a
  feature, no Express or `ws` in services or rules.
- **When a feature grows,** split it inside its own folder (`voice/speech/`, `voice/intent/`); don't
  spread it into other features or into `core/`.
- **State objects, not module variables:** room state lives in an object (`RoomSession`) so one server can
  later hold one room per site, with tenant and site ids.

### 4.2 General rules

- **Keep entry points thin.** New behaviour goes into the layer it belongs to, never back into a route,
  controller or page component.
- **One model, many views.** The room state is changed only through named commands (`set`, `undo`,
  `end-session`, ...) that enforce the rules; one command = one undo step. Derived data is computed,
  never stored.
- **Pure code is pure:** no I/O, no clock, no randomness in rules (callers pass times and ids). The plan
  maths is shared by the pages and the server so the 2D plan and the 3D room can't disagree.
- **Contracts live in one place:** messages are described in `docs/architecture/command-protocol.md` and
  `schema/` (JSON Schema). Types are generated from the schema, never hand-written twice; Unreal mirrors
  it. Change messages only in backwards-compatible ways: add a version, don't silently change a shape.
- **Content separate from code:** products, finishes, scenes and layouts are data (`catalogue.json`,
  `plan.json`), updatable without a code or engine build.
- **Slow work** (floor-plan reading, speech) runs in child processes with a timeout and a clear
  "unavailable" answer when the tool is missing or fails; never block the event loop.
- **Determinism:** the same input gives the same result (fixed order, stable tie-breaks), so voice rules
  and plan maths can be tested exactly.
- **Tunable values live in one place** with a comment saying how each default was chosen.

---

## 5. Validation and errors

- **Validate everything that crosses a boundary:** WebSocket messages and HTTP bodies (against `schema/`
  with Ajv, in the route, before the controller runs), uploaded files, files read from disk
  (`catalogue.json`, `plan.json`), output of the Python tools, environment variables.
- **Errors are thrown and answered in one place:** controllers and services throw typed errors
  (`BadRequest`, `PayloadTooLarge`, `UnsupportedType`, `Unprocessable`, `ServiceUnavailable`, ...); one
  error handler in `core/` turns them into replies. No `try/catch` just to send a 500.
- **Reply shapes:** existing replies keep the shapes the pages read today (`{"error": "too_large"}`,
  WebSocket `{"type":"error","reason":...}`). **New** HTTP routes use
  `{"message": "Human sentence.", "code": "STABLE_UPPER_SNAKE_CODE", "details": []}`. Moving old routes to
  the new shape is a message change (§4.2): versioned, and asked for first.
- **Status codes:** `400` bad input, `404` unknown route (empty body, as today), `413` too large, `415`
  wrong file type, `422` understood but unusable (e.g. a plan that can't be read), `503` a tool or
  dependency missing.
- **Unknown errors** go through `reportError()` (§7) and answer `500`.
- **Pages:** a failed action always shows a message on screen, never only a console line; a repeated
  message replaces the previous one; React pages have an error boundary.

---

## 6. Configuration and secrets

- **Config comes from environment variables, read only in `core/config`** (`control-server/src/core/config.ts`): every
  variable declared with its type and default; a bad value **stops start-up** with a message naming it.
  No `process.env` / `os.environ` anywhere else.
- **No hardcoded site specifics:** ports, paths, hostnames, room sizes and credentials come from config.
- **Every component commits a `.env.example`** listing every variable with no real values; update it in
  the same change that adds config.
- **Never commit secrets.** If one leaks (committed, pasted, logged), **rotate it**; deleting the commit
  isn't enough.
- **Optional services are off unless configured,** with code paths that do nothing, so development and
  tests need no accounts.

---

## 7. Logging, monitoring and telemetry

- **One structured logger** (pino), with a child logger per component (`voice`, `headtrack`, `floorplan`,
  `layout`, `intent`, ...). Never `console` / `print` in application code; replace any you touch.
  Facts in fields, a short sentence as the message: `log.info({ ms }, "Speech-to-text warmed up")`.
- **Fields:** the component always; the site and device id once they exist; the app version.
- **Readable in development** (`npm run dev` pipes through `pino-pretty`), **JSON otherwise, silent in
  tests.** Level from config.
- **Never log** audio, camera frames, transcripts tied to a person, request bodies, secrets or tokens.
- **Errors go through one `reportError()`** so an error tracker can be plugged in later; it must work
  offline (buffer locally, send when back online).
- **Requests:** one log line per HTTP request (method, path, status, duration) with a request id that is
  also returned in a response header; `info` for 2xx/3xx, `warn` for 4xx, `error` for 5xx; health checks
  not logged.
- **Telemetry-ready:** health and usage events (sessions, commands, errors, FPS, crashes) are structured
  log events, so they can be shipped to a central server later (§18).
- **Health endpoints:** `/health` (process up) and, when there are dependencies to check, `/ready`.
  Readiness never depends on optional internet services.

---

## 8. Security

- **Headers:** helmet or equivalent (nosniff, frame protection, no `X-Powered-By`); every external host a
  page needs is listed in its content security policy on purpose.
- **Uploads** (`POST /floorplan`, `POST /voice`): type allow-list, size limit (10 MB), check the file's
  first bytes, temp files with random names deleted afterwards.
- **Static files:** a flat folder and an extension allow-list; paths can never escape it.
- **Never render untrusted HTML** (`dangerouslySetInnerHTML`, `innerHTML`) with user or uploaded data.
- **The phone link is public while the demo runs** (anyone with it can use the phone page); keep it
  short-lived and never expose more than the phone page needs.
- **Language models (if the fallback is ever built):** the model only proposes a small, validated command;
  the server applies it through the normal rules. Off unless configured, time-limited, offline, and the
  visitor's words are never logged.
- **Rate limits** on uploads and voice once the server is reachable by more than the room's own phones.
- **Dependencies:** `npm audit --omit=dev --audit-level=high` (and `pip-audit`) before releases; fix by
  upgrading.
- User sign-in, sessions and authorization: Appendix A.

---

## 9. Testing

- **Every change ships with tests:** at least one happy path and one failure path.
- **Levels:**

  | Level | What | Tools |
  |---|---|---|
  | Unit | Pure rules and services (with fake processes), next to the code (`x.test.ts`) | `node:test`, Vitest |
  | Integration | The real server over HTTP and WebSocket on a random port (`control-server/src/integration/`, one file per feature) | `node:test` + `ws` + `fetch` |
  | Component | Page components as a user sees them; network faked; any unfaked request fails the test | Vitest + Testing Library |
  | Python | Pure maths of the head tracker and floor-plan reader (`test_*.py` next to the code) | `unittest` (`uv run tools/run_python_tests.py`) |
  | Unreal | The C++ client's parsing and camera maths; the level script's tables | Unreal automation tests (headless); Python `unittest` |
  | Unreal build | Compiles; the level rebuilds identically | Owner check in the editor (the rebuild needs the Blender export) |
  | End to end | The built server on its own port, the real pages in the installed Chrome, a stand-in Unreal that records what the room is told (`e2e/`) | Playwright (`npm run e2e` in `e2e/`, before each PR) |
  | Demo smoke test | Start the demo; change a tap by phone and by voice; undo; move a fitting on the plan; end session | By hand, before merging anything that touches the room |

- **Per HTTP route:** happy path, bad input (400), too large (413), wrong type (415) where relevant.
- **Per WebSocket message:** applied and broadcast; bad message answered with an `error` to the sender only.
- **Deterministic:** no real clocks, randomness or network in tests; fake processes for Whisper, Piper and
  the Python tools.
- **Coverage floors** per component, raised as coverage grows, never lowered to pass.
- **Code that can't run in tests** (WebGL, the GPU, Unreal) is split into pure, tested functions; the rest
  is covered by the smoke test.
- **Don't claim something is tested if it isn't.** A flaky test is a bug: fix the cause.

---

## 10. Databases and migrations (Prisma)

There is no database yet. When one is added:

- **Prisma for all access:** the schema in `schema.prisma`, changes only through `prisma migrate`; no raw
  queries except inside migrations. Regenerate the Prisma client after every schema change.
- **Many clients from day one:** every row of client data carries a `tenant_id` (the client company) and,
  where relevant, a `site_id` (one room), `NOT NULL` with foreign keys. UUIDs for tenants, sites, devices
  and products.
- **Isolation in the database, not only in code:** foreign keys, `NOT NULL`, `CHECK`,
  `UNIQUE (tenant_id, ...)` and row-level security. Prisma's schema can't express `CHECK` or row-level
  security, so those go in SQL inside Prisma migrations.
- **Never edit or delete an applied migration**; fix forward. Name migrations by what they do
  (`add_sites_unique_name`). Create them against a disposable database, never the main one.
- **Production gets only `prisma migrate deploy`**, after an explicit yes. Never `migrate reset` or
  `db push` against a real database.
- **Data migrations** are scripts with a dry run by default, an explicit `--apply`, a report and safe
  re-runs.
- Dropping tables or columns that hold data is the owner's decision.
- Test databases: Appendix A.

---

## 11. Dependencies

- **Commit lockfiles** and install from them (`npm ci`); the client package installs runtime packages
  with `npm ci --omit=dev`.
- One package manager per ecosystem (npm; uv for Python). Pin the runtime version (`engines`, `.nvmrc`,
  `.python-version`).
- **Add dependencies deliberately:** prefer the standard library and the agreed stack; justify new ones;
  remove unused ones. Dependency changes go in their own `build`/`chore(deps)` commits.
- **Third-party content** (product models, textures, fonts, ML models, sounds) needs a licence that allows
  our use; record author, licence and source.
- **Downloaded tools and models** (Whisper, Piper, Python, ML weights) are fetched by `tools/setup.ps1`,
  never committed and never downloaded at run time.

---

## 12. Platform and local environment

- **The room runs on Windows only** (Unreal, GPU drivers, the `.exe` voice tools). The control server and
  its tests must also run on Linux, so CI can run them.
- **Set up from scratch on each machine** (`npm ci`, `tools/setup.ps1`); never copy dependency folders.
- **npm scripts are shell-neutral** (npm uses `cmd.exe` on Windows): no `$(…)`, `rm -rf`, `VAR=x cmd`;
  quote globs so Node expands them.
- **Client package scripts are plain ASCII** (Windows PowerShell 5.1 misreads other characters).
- Document every run command in `README.md` or `CLAUDE.md`.
- Missing large artefacts (models, weights) give a clear "unavailable" state, never a crash or a silent
  fallback.

---

## 13. Documentation

- **Where things are written** (index: `docs/README.md`):
  - `CLAUDE.md`: hard rules, commands, pointers. Short.
  - `docs/architecture/overview.md`: how Inhabit works now, the target, planned and future scope.
  - `docs/architecture/command-protocol.md`: every message.
  - `docs/architecture/deployment-proposal.md`: future multi-site direction.
  - `docs/rules/engineering-rules.md`: this file.
  - `docs/plans/`: dated plans with progress, decisions and handoff.
- **Foundational docs** (overview, protocol, rules) describe how things are, with no progress status;
  update them in the **same PR** that changes behaviour or architecture.
- **Plans** hold progress, decisions (with date and reason) and findings.
- **Write for the team:** plain sentences, the *why* of non-obvious choices, a comment next to a magic
  number.

---

## 14. Deployment and operations

- **Build once, ship the same artefact;** sites differ only through config.
- **The client package** (`tools/make-package.ps1`) contains no source: compiled server, cooked Unreal
  game, tools and models. Record its version (`version.txt`).
- **Pages:** hashed file names for built JS/CSS with long cache lifetimes; never cache the HTML pages.
- **Supervisable processes:** each starts cleanly on boot, survives a restart at any time without losing
  important state, and exposes `/health` so a watchdog can restart it and report on it.
- **Start-up goes through one place** (`main.ts`), where a signed, expiring licence check can be added.
- Keep a written start/stop guide and a way back to the previous package.

---

## 15. Definition of done

1. **All checks green, with numbers:** typecheck, lint, format, tests (and coverage once floors exist),
   build.
2. **New behaviour has tests at the right level** (§9); the demo smoke test is done or listed as not done.
3. **Docs updated:** overview, protocol, `.env.example`, the plan's progress table and handoff.
4. **A short report:** what changed, what was verified (numbers) and what wasn't, decisions taken and
   decisions needed.
5. **Stop** and let the owner review and merge before starting the next piece.

---

## 16. The basics

- Keep the working tree clean; commit only what you meant to change.
- Leave the code better than you found it: small safe clean-ups are welcome; big ones get their own PR.
- Write for the next person, who is usually future you.

---

## 17. Feature flags

- New or risky features ship behind a flag, so they can be switched on for specific clients or sites and
  off without a redeploy.
- Read flags through **one flags module** in `core/`. Resolution order: site override → tenant override
  → default.
- Every flag has a safe default that works offline. Remove the flag once the feature is fully rolled out.

---

## 18. Sites, offline and privacy

Inhabit is expected to grow from one hand-run room into many rooms at client sites, each with its own
PC, managed from our central servers
([`../architecture/deployment-proposal.md`](../architecture/deployment-proposal.md)). Don't build the
central side unless asked, but keep every change compatible with it:

- **The room runs fully offline.** Nothing in the real-time path (rendering, head tracking, voice,
  commands) depends on the internet or on our servers. Cloud features are optional and fail gracefully.
- **Outbound-only.** The site PC opens connections to our servers over TLS; never require inbound ports
  on a client's network.
- **Identity and versions:** code is ready to know its tenant, site and device, and its app and content
  version.
- **Supervisable, telemetry-ready, licensing-ready:** §7 and §14.
- **Content separate from code:** §4.2.
- **Privacy:** camera and microphone input is used only in real time. Never record, store or send video
  frames or audio off the machine; only numbers (e.g. head position) and text commands. Personal data, if
  ever collected, follows India's Digital Personal Data Protection Act, 2023.

---

## Appendix A: when we add…

**User sign-in** (team dashboard, client portal):

- Sessions in `httpOnly`, `Secure`, `SameSite` cookies, never tokens in `localStorage` or response bodies;
  short-lived, revocable.
- CSRF: `SameSite` plus an `Origin` allow-list on state-changing requests.
- Passwords with bcrypt (cost ≥ 12) or argon2; the same answer for "unknown user" and "wrong password".
- One-time tokens (reset, confirmation): random, single use, stored only as a hash, expiring.
- Every resource loaded through an ownership check (tenant/site); someone else's id answers `404`.
  Roles checked in middleware. Rate limits on sign-in.
- Account deletion removes the user's rows and files.
- An audit trail of security events (sign-in, role changes, remote commands, licence changes): action,
  actor id, time; never secrets or bodies.

**An error tracker** (e.g. Sentry): plugged in behind `reportError()`, off unless configured, unexpected
errors only, scrubbed (ids only, no bodies or transcripts), buffered offline.

**A database:** tests use a separate test database configured in a git-ignored `.env.test`; the test
set-up refuses to run against the main database; every test starts from empty tables.

**Containers:** a single `docker compose up` for the server side, alongside the native set-up.

---

## Appendix B: known gaps

Rules above that Inhabit doesn't meet yet. Remove a line when it's fixed. Most are scheduled in
[`../plans/2026-12-modular-refactor.md`](../plans/2026-12-modular-refactor.md).

- No CI (GitHub Actions); checks run locally. Planned for later (`../architecture/BUILD_FOR_SCALE.md` §6); don't set it up unless asked.
- What the Python tools print (head positions, the floor-plan reader's answer) has a schema in `schema/` but is
  passed on unchecked at run time, as before the refactor; only tests check stand-in output against it.
- No `/ready` endpoint (only `/health`).
- Ruff runs on the Python, but mypy doesn't yet.
- No feature flags module.
- Phones reach the room through the internet tunnel (§18 offline rule): local HTTPS would remove that.
- The phone link has no login and no rate limits.
- Uploads are checked by declared type, not by their first bytes.
