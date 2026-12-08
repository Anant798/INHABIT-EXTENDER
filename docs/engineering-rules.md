# Engineering Rules

A project-agnostic rulebook for building software that stays maintainable. Project-specific rules,
commands and any exceptions to this rulebook live in `CLAUDE.md`; where the two differ, `CLAUDE.md`
wins.

Rules are written for both human contributors and AI coding assistants. Where they differ, the
assistant section (§1) says so. Rules about features a project doesn't have yet (user accounts, a
database, uploads) apply from the day that feature is added.

---

## 0. Principles

1. **Small, verified steps.** Do one piece of work, prove it works, report, then move on.
2. **Measure, don't eyeball.** Quality claims come with numbers: test counts, coverage, benchmarks,
   before/after metrics.
3. **One source of truth** for every rule, type, config value and piece of state. Derive the rest.
4. **Fail loudly and early.** Bad config stops start-up; bad input is refused at the boundary; errors
   are never swallowed.
5. **Security and data safety beat speed.** Nothing irreversible without an explicit yes.
6. **Honesty over optimism.** Say what was verified and what was not.

---

## 1. Working rules (humans and AI assistants)

- **Plan, then work one workstream at a time.** Keep a written plan (`docs/plans/…`) with a progress
  table. After each workstream: run the checks, update the plan, report, and **stop** for review.
- **Ask before decisions that are the owner's:** product behaviour, paid services, deleting data or
  tables, anything outward-facing (emails, public pages, posts, deploys). Always offer a
  recommendation with the question.
- **Never trim scope or skip checks to meet a deadline on your own.** If time is short, say so and let
  the owner choose.
- **Report honestly.** Never claim a check passed without running it. Report with numbers
  ("412 tests passed, coverage 96.1% lines"), list what was *not* verified, and say why.
- **Don't re-ask settled decisions.** Record decisions (with date and reason) in the plan or a
  decisions table, and read them before asking.
- **Leave a handoff.** Long work keeps a live "continue" note: what's done, what's next, findings,
  open questions. A new session (or person) must be able to pick it up from the docs alone.
- **AI assistants specifically:**
  - Follow the repo's agent file (`CLAUDE.md` / `AGENTS.md`); its hard rules override defaults.
  - If the owner reserves git for themselves, run no git command at all; say what to commit instead.
  - Never print secret values (`.env`, tokens). Check shape only (set / unset, length, prefix).
  - Never test with the owner's real accounts or data; create throwaway test data and delete it
    afterwards.
  - Verify that edits actually applied (scripted string replacements can silently miss).

---

## 2. Version control

- **Trunk-based.** `main` is always releasable and protected; every change lands through a pull
  request from a short-lived branch (hours to days). Delete the branch after merge.
- **Branch names:** `<type>/<short-kebab-summary>` or `<type>/<issue-id>-<summary>`.
- **Conventional Commits:** `<type>(<scope>): <imperative summary>` (≤ ~72 chars, no trailing
  period). Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`. Breaking
  change: `!` after the type and a `BREAKING CHANGE:` footer.
- **Atomic commits.** One logical change each. Never mix a refactor, a formatting sweep or a
  dependency bump into a feature.
- **Write the *why*** in the body; the diff already shows the *what*.
- **Pull/rebase before you push.** Never force-push a shared branch.
- **Never commit:** dependency folders (`node_modules/`, `.venv/`), build output, `.env` files,
  credentials, large binaries (model weights, datasets), OS junk. `.gitignore` covers them; never
  force-add around it.
- **Line endings:** pick one (LF) and enforce it with `.gitattributes` (`* text=auto eol=lf`). Never
  reintroduce CRLF when editing.

### Pull requests

- One PR = one focused change, describable in one sentence.
- Description: what changed, why, how it was tested, linked issue.
- CI green and at least one approval before merge. No "fix it after merge".
- **PR checklist:**
  - [ ] One change; title is a Conventional Commit summary.
  - [ ] Input validation and authorization / ownership checks where relevant.
  - [ ] Tests added or updated; full suite passes locally.
  - [ ] Lint, format and typecheck pass; no stray debug prints.
  - [ ] No secrets or generated files committed.
  - [ ] `.env.example` updated for new config.
  - [ ] Docs updated when behaviour or architecture changed.

---

## 3. Code style and linting

- **Tooling is the source of truth, not taste.** Formatter + linter + type checker, run identically
  locally and in CI.
  - JS/TS: Prettier + ESLint (flat config, typescript-eslint), TypeScript `strict`.
  - Python: Ruff (lint + format) + mypy (strict on application code).
- **One command runs everything CI runs** (e.g. `npm run check` = typecheck + lint + format check +
  tests). Run it before every commit. Provide `lint:fix` and `format` for automatic fixes.
- **Zero warnings.** Treat warnings as errors in CI.
- **Recommended strictness beyond defaults:**
  - TypeScript: `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`,
    `noImplicitOverride`, `noImplicitReturns`.
  - Lint: no floating (un-awaited) promises (use `void` for deliberate fire-and-forget), no `any`,
    `===` only, type-only imports for types, no `console` in server code (use the logger), the UI
    framework's own rules in UI code.
  - Prefix intentionally unused parameters with `_`.
- **A disabled rule needs a reason** next to it (in the config, or `// eslint-disable-next-line
  <rule> -- why`). No blanket disables.
- **Never hand-format.** Formatting sweeps go in their own commit.
- **Naming:** clear, consistent, matching the surrounding code.
- **File and import casing must match the disk exactly** (Linux CI is case-sensitive even if your
  machine isn't).
- **No hardcoded hosts, URLs, ports or keys** in application code. Read them from config.
- **No dead code.** Delete obsolete files and switched-off features instead of leaving them around.
  A rule/feature that doesn't earn its place is removed, not disabled.
- **Generated code is generated.** Never hand-edit it; regenerate it, commit it if consumers need it,
  and make CI fail when it is stale.

---

## 4. Architecture and code organisation

- **Layer the code; keep entry points thin.**
  - *Pure logic* (no framework, no I/O): domain rules, geometry, calculations. Easy to unit test.
  - *State and behaviour* (hooks, services, one concern each).
  - *Rendering / transport* (components, controllers, routes): wires the above together, holds
    little logic.
  New behaviour goes into the layer it belongs to, not back into the page or controller.
- **One document / model, many views.** When several views edit the same data, keep one canonical
  stored shape and change it only through named **commands** that enforce the rules (one command =
  one undo step). Views and derived data (summaries, totals, validation warnings, alternative
  views) are computed, never stored.
- **Shared packages are pure:** no I/O, no clocks, no randomness (callers pass ids and times). Lint
  can enforce it (ban `Math.random`, `Date.now` there).
- **Contracts between services** live in one place (e.g. JSON Schema) shared by every language;
  generate types from them, never hand-write duplicates. Version contracts (`thing-v1`, `thing-v2`)
  and keep readers for old versions until data is migrated.
- **Slow work runs as a background job**, not inside a request: store the input, create a job,
  answer `202`, process it in a worker (claim with locking, leases, retries with backoff), and let the
  client poll. Distinguish permanent failures (don't retry) from transient ones (retry).
- **CPU-heavy work goes off the main thread / event loop** (worker thread or process) with a timeout
  and a clear "unavailable" answer when it fails.
- **Determinism:** algorithms that produce user-visible results should give the same output for the
  same input (fixed candidate order, stable tie-breaks). It makes tests and comparisons possible.
- **Tunable values live in one config object** with a comment saying how each default was chosen.

---

## 5. Validation and errors

- **Validate everything that crosses a boundary** with a schema library (Zod, Pydantic, Ajv):
  request params / query / body, responses from other services, files you read, rows with JSON
  columns, environment variables, LLM output.
- Each route declares its schemas and validates **before** the handler, which then receives typed,
  cleaned input.
- Client code validates the API responses it depends on, with schemas tied to the shared types.
- **Errors are thrown, and answered in one place.** Handlers throw typed errors (`BadRequest`,
  `Unauthorized`, `NotFound`, `Conflict`, `PayloadTooLarge`, `Unprocessable`,
  `ServiceUnavailable`); one error middleware turns them into a single response shape:

  ```json
  { "message": "Human sentence for the user.", "code": "STABLE_UPPER_SNAKE_CODE", "details": [] }
  ```

  - No `try/catch` just to send a 500; no ad-hoc status codes in handlers.
  - Library errors (validation, bad JSON, upload limits, unique / not-found DB errors) are mapped in
    the same middleware.
  - Unknown errors are a 500 whose real message is shown only outside production.
  - `code` is a stable contract the client may branch on: add a new code rather than reword a message
    the client depends on.
  - Validation failures: `400 VALIDATION_FAILED` with `details: [{ path, message }]`; user-facing
    schema messages are full sentences.
- **Status code discipline:** `401` means "not signed in" only. Someone else's resource is `404`
  (never confirm other users' ids). `409` for stale versions / conflicts, `422` for rule violations,
  `429` with `Retry-After` for rate limits, `503` when a dependency is down.
- **Optimistic concurrency** for documents edited from several places: send a version, answer `409`
  when stale.
- **UI:** a failed user action always shows a message (toast), never only a console log. Repeating
  messages replace themselves (toast id). Form errors stay inline. Wrap the app in an error boundary.

---

## 6. Configuration and secrets

- **Config comes from environment variables**, read in exactly one module that declares every
  variable with a schema (type, default, production-only requirements) and **refuses to start** with
  a message naming any bad value. No stray `process.env.X` / `os.environ[...]` elsewhere.
- **Production refuses unsafe settings** (weak secrets, dev-only drivers, disabled rate limits,
  missing mail / URL config).
- **Every service commits a `.env.example`** with every variable name and no real values; update it
  in the same change that adds config.
- **Never commit secrets.** If one leaks (committed, pasted, printed into a log or chat), **rotate it**:
  deleting the commit is not enough. Rotate every key before a public launch.
- Secrets travel between machines by hand (password manager), never through git.
- Client-side "public" keys still go through config, not scattered in code.
- Optional external services are **off unless configured**, with no-op code paths, so development and
  tests need no accounts.

---

## 7. Logging, monitoring and audit

- **Use a structured logger** (pino, structlog, stdlib JSON), never `print` / `console` in
  application code. Facts in fields, a short sentence as the message:
  `logger.info({ jobId, ms }, 'Job finished')`.
- **Request ids:** every request gets one (accept the caller's `X-Request-Id`, else generate), it is
  on every log line and returned in the response header, and is forwarded to downstream services so
  one id traces a request across services.
- One log line per request (method, path, status, duration, user id): `info` for 2xx/3xx, `warn` for
  4xx, `error` with stack for 5xx. Don't log health probes.
- **Never log secrets or personal data:** passwords, tokens, auth / cookie headers, request bodies,
  emails, whole user rows, user-written content. Configure redaction as a safety net, but don't log
  them in the first place.
- Readable logs in development, JSON in production, silent in tests. Level from config.
- **Error tracking** (Sentry or similar): off unless a DSN is set; report unexpected errors only
  (5xx, failed jobs that aren't permanent, failed background tasks), never 4xx. Scrub reports: user
  is an id only; drop cookies, bodies, query strings; mask emails and token-like values. Upload
  source maps from the build that is deployed, then don't serve them.
- **Audit trail** for security events (e.g. sign-in, failed sign-in, role or permission change,
  remote commands, licence changes, deletions): action, actor id, IP, user agent; never secrets or
  bodies. Writing it
  never fails the request. Purge after a retention period.
- Health endpoints: `/health` (process up) and `/ready` (own dependencies such as the database). Don't
  make readiness depend on optional external services.

---

## 8. Security

- **Headers:** helmet or equivalent (nosniff, frame protection, HSTS, strict CSP without
  `'unsafe-inline'` scripts, no `X-Powered-By`). Every external host the browser needs must be listed
  in the CSP deliberately; document why any relaxation exists.
- **Accounts** (sessions, CSRF, passwords, one-time tokens, account deletion below) apply once the
  app has user sign-in.
- **Sessions:** httpOnly, `Secure`, `SameSite` cookies; never tokens in `localStorage` or response
  bodies. Short-lived signed tokens with an id (revocable on logout) and a per-user version (bump to
  sign out everywhere). Sliding renewal if needed.
- **CSRF:** `SameSite` plus an `Origin` / `Referer` allow-list check on state-changing methods.
- **Passwords:** bcrypt (cost ≥ 12) or argon2. Same answer and similar timing for "unknown user" and
  "wrong password". "Forgot password" answers the same for unknown emails.
- **One-time tokens** (reset, confirmation): random, single use, stored only as a hash, expiring; a new
  request cancels the old one.
- **Authorization on every resource:** load through an "owned by this user" helper; foreign ids →
  `404`. Roles checked by middleware.
- **Rate limits** on the whole API and tighter on sign-in, mail-sending, uploads and expensive or
  paid operations (e.g. LLM calls, per-user quota). Shared store (Redis) when running more than one
  process; set the proxy trust correctly or everyone shares one limit.
- **Uploads:** type allow-lists, size limits, check the file's magic bytes (not just the extension),
  storage keys that can't escape their folder, body size caps on JSON.
- **Private files:** store references, never public URLs, in the database; hand out short-lived
  signed links on read; when signing data the client can influence, allow only the user's own
  prefixes.
- **Never render untrusted HTML** (`dangerouslySetInnerHTML`, `innerHTML`, `v-html`) with user data.
- **LLM features:** the model proposes a small, validated intent; the server resolves and applies it
  through the normal rules. Never let a model write stored data directly. Show the user a preview
  before applying. Off unless configured; time-budgeted; per-user quota; never log the user's words.
- **Dependencies:** run `npm audit --omit=dev --audit-level=high` / `pip-audit` in CI; fix by
  upgrading.
- **Account deletion** removes the user's rows and stored files.
- Keep a **known-gaps** list in the docs rather than pretending they don't exist.

---

## 9. Testing

### Principles

- **Every feature ships with tests**: at least one happy path and one failure path. A feature isn't
  done until its tests exist and pass.
- **Test at the right level:**

  | Level | What | Tools (examples) |
  |---|---|---|
  | Unit | Pure logic, next to the code (`x.test.ts`). No DB, network or `.env`. | Vitest, Jest, pytest |
  | Integration | The real app over HTTP (no port) against a real **test** database; external services mocked. | Supertest, httpx / TestClient |
  | Component | UI as a user sees it: query by role / label / text, act with user events; API faked at the network layer; any unfaked request fails the test. | React Testing Library, MSW |
  | End-to-end | User **journeys** in a real browser against real client + API + test DB. Set up state and check outcomes through the API, not pixels. | Playwright |
  | Visual / perf | Pixel baselines on one fixed scene/page, budgets (draw calls, bundle size, frame time). Update baselines on purpose and review the images. | Playwright snapshots |

- **Per API route, cover:** happy path, validation (400), not signed in (401), someone else's id
  (404), conflicts (409), and limits (413/429) where relevant.
- **Coverage floors** (statements, branches, functions, lines) enforced in CI. **Raise them as
  coverage grows; never lower them to pass.** Compare at two decimals so rounding can't hide a miss.
- **Tests must be deterministic:** no real clocks, randomness or network; fixed seeds; fake timers;
  fixed time steps for simulations.
- **Fakes for what's hard to run:** fake external APIs (a tiny local server that mimics the real one,
  including its failures), fake clients for Redis / storage. Real-service contract tests run only when
  a test instance is configured, and the coverage floors must pass without them.
- **Code that can't run in the test environment** (WebGL, canvas, GPU) is split into pure, tested
  functions; the rest is covered by e2e and manual checks.
- **Don't claim something is tested if it isn't.** List what's covered and what's not.
- A flaky test is a bug: capture the trace, fix the cause, don't just retry.

### Test databases (hard rule)

- Tests use a **separate test database** (branch / container), configured in a gitignored
  `.env.test` locally or a CI secret.
- The test config **refuses to run if the test database is the same as the main one** (compare host /
  endpoint). Never remove that guard.
- Every test starts from empty tables (seed shared reference data once).
- Integration tests and e2e that share one test database never run at the same time.
- Test users use a reserved domain (`*@example.test`) and are deleted after the run.

### Measuring quality (ML, ranking, heuristics, LLM prompts)

- Build an **evaluation harness** over a fixed, labelled dataset that runs the real pipeline and
  reports metrics (precision / recall / F1, error counts, latency, accuracy per case).
- Commit a **baseline** file; every change reports before/after against it; save a new baseline only
  when the change is accepted.
- **Tune on a validation split, report on a held-out test split**, so the yardstick isn't tuned to.
- Define **guard rails** (max allowed drop per metric). A change that doesn't improve the numbers is
  removed.
- Record hashes of inputs and outputs in each run's manifest so runs are comparable and identical
  outputs are recognisable.
- For LLM features: version the prompt and intent shape, run the eval on every model or prompt
  change, and keep one baseline per model.

---

## 10. Databases and migrations

- **Schema changes only through migrations**, never by hand on a live database.
- **Never edit or delete an applied migration.** Fix forward with a new one. Name migrations
  meaningfully (`add_<table>_<what>`, e.g. `add_orders_unique_reference`).
- **Create migrations against a disposable database** (test branch, local container), never the main
  one. Commit the schema and its migration together.
- **CI proves the migrations rebuild the schema exactly** (diff migrations vs schema on a shadow
  database).
- **Production gets only "deploy" migrations** (apply pending, never reset), and only after an
  explicit yes. Never run dev / reset / push commands against the main database.
- With a connection pooler, run migrations through the **direct** host; the app keeps the pooled URL.
- **Data migrations** are scripts with a **dry run by default**, an explicit `--apply`, a report
  (migrated / skipped / notes / failures) and idempotency (a re-run reports "already done").
- Review schema changes carefully; they're the hardest thing to reverse. Dropping columns or tables
  that hold data is the owner's decision; keep legacy data read-only until then.
- After a schema change, make sure generated clients are actually regenerated (a locked or stale
  generated client can fail silently).

---

## 11. Dependencies

- **Commit lockfiles** and install from them in CI (`npm ci`, `uv sync --frozen`), so a stale lockfile
  fails the build.
- Use one package manager per ecosystem (npm / pnpm; uv for Python, no hand-kept
  `requirements.txt`). Pin the runtime version (`.nvmrc` / `engines`, `.python-version`).
- **Add dependencies deliberately:** prefer the standard library and existing tools; justify new ones;
  remove unused ones.
- Dependency bumps go in their own `chore(deps):` commits.
- Vendored copies of third-party files (decoders, WASM) are kept byte-equal to the installed package
  by a test.
- Third-party content (models, textures, fonts, data) needs a licence that allows your use; record
  author, licence (SPDX id) and source for each item, and show required credits.
- External sources are fetched once by a build script and cached with hashes; never a runtime
  dependency.

---

## 12. Cross-platform and local environment

- State the supported platforms in the agent file. Code that runs in CI or containers must also run
  on Linux, even if the product itself targets one OS.
- **Set up from scratch on each machine** (`npm ci`, `uv sync`); never copy dependency folders
  between machines.
- **Package scripts are shell-neutral:** npm runs scripts with `cmd.exe` on Windows, so no `$(…)`,
  `rm -rf`, `VAR=x cmd`, `find`. Use Node scripts or cross-platform tools.
- Document every run command (dev servers, tests, checks) in the README / agent file.
- Large artefacts (weights, datasets) are shared outside git; the app reports a clear "unavailable"
  state without them instead of crashing or silently falling back.
- Prefer a single containerised way to run the backend (`docker compose up`) as well as native.

---

## 13. Documentation

- **Foundational docs** (product, architecture, deployment, features, this rulebook) are timeless: no
  build status inside them. Update them in the same change that alters behaviour or architecture.
- **Plans and status reports** hold progress, decisions and findings, dated.
- **Agent file** (`CLAUDE.md` / `AGENTS.md`): short and current; hard rules, environment quirks, state,
  pointers to detail.
- **Guides** for humans doing manual steps (deploy, set up a service): click-by-click, with what to
  check after each step.
- Contracts have a README describing each schema and its versions.
- Record the *why* of non-obvious choices (a comment next to a magic number, a decision log entry).

---

## 14. Deployment and operations

- Build once, deploy the same artefact; config differs only through environment variables.
- Production refuses to start with unsafe or missing config (see §6).
- Serve hashed static assets with long cache lifetimes; never cache `index.html`.
- Rotate every secret before the first public launch; after any leak, rotate again.
- Private services (GPU boxes, internal APIs) are reached over a private network or authenticated
  tunnel with a shared secret, never exposed publicly without auth.
- Keep a written deploy guide and a rollback path. Database migrations deploy separately and
  explicitly.

---

## 15. Definition of done

A workstream or feature is done when:

1. **All checks are green, with numbers reported:** typecheck, lint (zero warnings), format, unit +
   integration tests with coverage floors, migration check (if the schema changed), build, e2e.
2. **New behaviour has tests at the right level** (§9).
3. **Docs updated:** rulebook / architecture where behaviour changed, `.env.example` for new config,
   contract README for schema changes, the plan's progress table.
4. **A short report:** what changed, what was verified (numbers) and what was not, files to commit,
   decisions needed from the owner.
5. **Stop** and let the owner review and commit before starting the next piece.

---

## 16. The basics (don't skip these)

- Keep the working tree clean; commit or stash before switching context.
- Commit only what you meant to change.
- Leave the code better than you found it: small safe clean-ups are welcome, big refactors get their
  own PR.
- Write for the next person, who is usually future you.
