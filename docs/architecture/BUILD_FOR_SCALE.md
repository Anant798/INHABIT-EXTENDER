# Build for scale

What Inhabit needs, beyond the code it has, to run many rooms for many clients. Written 2026-12-10, after the
Glyptika port (`../plans/2026-12-port-glyptika-features.md`) put every feature on `main`.

**Where we are:** the code is ready to grow (a modular monolith in feature folders, a JSON Schema for every message,
tests in every part, one logger and one config). The product is built for **one room, set up and run by hand**.
What's missing is mostly around the code: testing the whole system, running each room without us, getting content
in, and managing many sites.

Each item says its **status**: *Now* (being worked on), *Next* (agreed, not started), *Later* (planned for later),
*Decide* (needs a product decision from the owner first). Nothing here is built until it has its own plan in
`../plans/`.

## Order

| # | Work | Status |
|---|---|---|
| 1 | Automated tests of the whole system (§1) | **Now** |
| 2 | Packaged build as the normal way to run, with an agent and watchdog (§3.1) | Next |
| 3 | Phone pairing and access control (§2.1) | Next |
| 4 | Heartbeat, monitoring and alerts (§4) | Decide |
| 5 | Content packs and a product import pipeline (§5) | Decide, before a second client with its own catalogue |
| 6 | CI (§6) | **Later** (owner, 2026-12-10) |

## 1. Automated tests of the whole system (Now)

Each part is tested on its own (server `node:test`, pages Vitest, Python `unittest`, C++ Unreal Automation), but
phone → server → Unreal has only ever been checked by hand, phase by phase. Missing:

- **End-to-end tests of the pages:** the real phone and TV pages in a real browser against the real server: every
  card sends the right messages, the state comes back, two phones stay in step, end-session clears everything.
- **Contract tests with a stand-in Unreal:** a fake Unreal client on the WebSocket that checks every message it gets
  against `schema/`, so a server change that breaks Unreal fails a test.
- **Room-in-the-loop tests:** the packaged game started offscreen, driven over the WebSocket, checked by what it
  reports (and by screenshots against approved ones, with a tolerance for lighting noise). Needs Unreal to report
  what it applied (overview §10, "Unreal replies").
- **Voice tests:** fixed recordings (made with Piper, never real visitors) through `POST /voice` with the real
  Whisper, checking the transcript's intent, not its exact words.
- **Package smoke test:** `make-package.ps1`'s output installs and starts, the server answers, the room streams.
- **Soak test:** 20 minutes with a viewer and steady changes; memory, fps and disconnects recorded.

Tools and phases: [`../plans/2026-12-e2e-tests.md`](../plans/2026-12-e2e-tests.md) (Playwright for the browser,
`node:test` for the rest; approved by the owner 2026-12-10).

## 2. One room, more visitors

Each site renders on its own PC, so visitors don't cost cloud capacity; one server per room holding its state in
memory is enough for a showroom, and several phones on one room already work (the last change wins).

### 2.1 Access control (Next)
- Anyone with the tunnel link controls the room while it runs. Pair a phone instead: a QR code on the TV carries a
  short-lived token; the server refuses a phone without one. A login (Cloudflare Access) in front of the tunnel for
  staff.
- Rate limits on the phone's routes and messages (rules, Appendix B).

### 2.2 Video on strict networks
- A TURN server (coturn) so the picture gets through office and hotel networks; STUN alone fails there.

## 3. Each room runs without us

### 3.1 Packaged build and agent (Next)
- The demo runs `UnrealEditor -game`; a client room must run the **packaged game**. The packaged game wasn't
  checked in any phase of the Glyptika port.
- An **agent**, a background service apart from Unreal: start on boot, notice a crash or hang, restart, report.
  Today only `package/start-inhabit.ps1` has a watchdog.
- **Kiosk-mode Windows:** auto-login, auto-start, no client admin, BitLocker, firewall
  (`deployment-proposal.md` §3.2, §4.7).

### 3.2 Configuration per site
- Ports, paths, the Unreal location and the video codec are partly fixed in scripts or set by hand per PC (this PC
  needs `UE_ROOT`). One site config file, read by the config module and the start scripts, checked at start-up.

### 3.3 Persistence
- State, undo and uploads live in memory and are gone on restart: right for privacy, but there is no record of
  sessions for analytics or billing. A small local database (Prisma is in the stack) for session counts and
  events, never audio, camera frames or transcripts.

## 4. See and manage many sites (Decide)

Designed in [`deployment-proposal.md`](deployment-proposal.md), not built; its roadmap in order:

1. **Harden each room** (§3.1 above).
2. **See the fleet:** heartbeat, health (fps, GPU temperature and load, version, disk), alerts. Logs today stay on
   each PC.
3. **Reach the fleet:** VPN and remote desktop with per-person access.
4. **Update the fleet:** signed builds, background download, rollback, staged rollouts; content updated apart from
   the engine build.
5. **Control the fleet:** device identity, licensing with an offline grace period.

Rule kept throughout: **a room works fully with no internet**; our servers going down only stops updates and
monitoring. Needs the owner's answers to the proposal's open questions (§7: commercial model, who owns the
hardware, custom backend or an IoT platform).

## 5. More products and more clients (Decide)

Adding a product is engineering work today: model it in Blender and export it, add it to the level script's tables
and rebuild the level (about 670 generated files), add it to `catalogue.json` (and to the schema and `CATEGORIES`
if it's a new kind of item), then build and ship a new package. The brand ("Kohler"), the single bathroom shell and
the mockups are tied to one client.

- **Content packs per client:** catalogue, models, thumbnails, mockups and branding, loaded by the room and pages
  at run time instead of built into the level.
- **A product import pipeline:** a model file and a data sheet become a catalogue entry with thumbnails, without
  code changes.
- **Room shells per client,** beyond resizing the one bathroom.

## 6. CI (Later)

**Planned for later** (owner, 2026-12-10): CI runs on GitHub's servers and slows development down, so it is not
set up yet. Until then every check runs locally before each commit (`npm run check` in `control-server/` and
`tablet/`, Ruff, `uv run tools/run_python_tests.py`, and the C++ tests when C++ changes). When it is set up: the
server, pages and Python on every pull request; the C++ build and the room tests on a Windows machine with a GPU.
