# Plan: bathroom changes, then the kitchen

**Goal:** Rebuild the teammate's December work on today's `main`: first the bathroom changes, then the kitchen as a second room, so that a third room or a second client later is mostly data, not code.
**Docs:** docs/architecture/overview.md, docs/architecture/command-protocol.md, docs/rules/engineering-rules.md, docs/plans/2026-12-teammate-changes.md

Written 2026-12-20. The format is the one `orch` reads (`claude-kit/doc-structure.md` in the orch repo): one phase is one
run and one pull request. What he built is listed in [the list of his changes](2026-12-teammate-changes.md).

## Progress

Notes say who does the phase: **orch** (unattended, from the queue) or **session** (a Claude chat on the PC, because it
needs Blender, Unreal, binary files or the running room).

| ID | Phase | Status | PR | Notes |
|----|-------|--------|----|-------|
| P1 | Get ready | in review | | session, before the owner leaves |
| P2 | Start-up port fix | done | | orch, the trial run |
| P3 | Bathroom changes in the 3D room | not started | | session |
| P4 | Floor tiles | not started | | orch |
| P5 | Wall-hung things can change wall | not started | | orch |
| P6 | New phone look | not started | | orch |
| P7 | Bathroom check in the running room | not started | | session |
| P8 | Two rooms on the server | not started | | orch |
| P9 | Kitchen voice | not started | | orch |
| P10 | Kitchen units | not started | | orch |
| P11 | Kitchen floor plan and the TV page | not started | | orch |
| P12 | Kitchen on the phone | not started | | orch |
| P13 | Kitchen models | not started | | session, needs the teammate's files |
| P14 | Kitchen in Unreal | not started | | session |
| P15 | Switch the kitchen on | not started | | session |

## Open questions

A phase named here doesn't start until its question is answered and moved to Decisions.

| # | Question | Recommendation | Needed by |
|---|----------|----------------|-----------|
| 3 | Can the teammate send `blender/props/`, `blender/textures/P_*.jpg`, `3d files/` (Smeg, Kohler) and his `room_shell.blend`? | Ask now. If some never come: leave out the props and the two Smeg models, and use the simple tap shapes | P13 |
| 4 | When the kitchen is finished, does every installation show it, or only those set to? | A setting per site (`ROOMS`), with both rooms on for our demo | P15 |

## Decisions

| Date | Decision | Why |
|------|----------|-----|
| 2026-12-20 | (owner) Bathroom changes first, then the kitchen | Small, useful on their own, and they don't wait for the missing files |
| 2026-12-20 | (owner) Fix his known voice mistakes while rebuilding: in the bathroom "show me the floor plan" changes nothing on the floor (it answers as it does today); "black floor tiles" sets the floor without asking; a bare "white" in the kitchen asks which item instead of changing the lights | Known, small, and a visitor would notice |
| 2026-12-20 | (owner) Take his new phone look: the strip with Undo, bigger pictures and buttons | The kitchen adds 15 items; the old page would get too long |
| 2026-12-20 | Rebuild his work in today's structure, don't merge it | His version is one server file and one HTML page per screen; `main` is feature folders, React and checked messages |
| 2026-12-20 | `orch` does server, voice and page phases; a Claude session does Blender, Unreal, binary files and live checks | orch's agents have no shell, can't read outside the repo and can't build the level |
| 2026-12-20 | The kitchen stays off (`ROOMS=bathroom`, the default) until P15 | `main` stays demo-ready while the kitchen is half built |
| 2026-12-20 | His message names and shapes are kept: `module`, `arrange`, `arrangement` | His packaged build and ours understand the same messages |
| 2026-12-20 | The orch phases form one chain: each starts only after the one before is merged and the PC's `main` is updated | Every run rewrites this file's Handoff, so two open pull requests would conflict; sessions (P7, P13) rebase theirs |
| 2026-12-20 | orch's branches are named `orch/...`, not `feat/...` | orch's safety check only lets it write to `orch/` branches |

## Handoff

**P2 is done** (2026-12-21).

Done:

- `package/start-inhabit.ps1` and `tools/start-demo.ps1` start the picture server on 8080 or the next free port, and set it as `STREAM_PORT` before the control server starts.
- `start-demo.ps1` prints the port in use for the raw stream.
- `docs/architecture/overview.md` and `unreal/README.md` describe the port fallback.
- The fast and full tiers passed.

Not verified:

- The manual check was not done: with something else listening on 8080, `tools/start-demo.ps1` should show the room.
- Neither start script was run for real, including the packaged one on a client PC, and no test found by searching for their names or ports exercises them.
- The rest of P2's loop (Telegram, push, pull request, merge, updating `main`) is not confirmed by the checks listed here.
- Manual check not done: Unreal build and automation tests (unreal/README.md)
- Manual check not done: Demo smoke test in the running room (docs/rules/engineering-rules.md, section 9)
- Manual check not done: with something listening on 8080, `tools/start-demo.ps1` shows the room. This phase also proves the whole loop: Telegram, push, pull request, merge, update `main`.

Next:

- `tools/stop-demo.ps1` still stops whatever listens on 8080, so during the manual check it will also kill the other program; our picture server is still found through port 8888 (this script was outside P2's scope).
- P3 (bathroom changes in the 3D room: Blender export and Unreal level) starts after P2 is merged and the PC's `main` is updated.

## How it runs while the owner is away

1. **Start phases from Telegram:** `/phase inhabit docs/plans/2026-12-kitchen-and-bathroom.md P4`. Several can be queued:
   one whose earlier phase isn't finished waits by itself. `/queue` shows what runs and why something waits.
2. **orch asks on Telegram** when it needs a decision, and before every push.
3. **Review and merge the pull request** in the GitHub app. orch never merges.
4. **Update `main` on the PC after each merge.** orch starts from the PC's own `main` and doesn't download it, so without
   this the next phase keeps waiting. Either tell a Claude session "merged, update main", or have the small scheduled task
   from P1 do it.
5. **Session phases:** open the Claude app on the phone or laptop and start a new chat in this folder ("do phase P3 of the
   kitchen plan"). One phase per chat. Don't leave uncommitted changes to tracked files: orch won't start a run then.

| If this happens | Then |
|---|---|
| Claude's usage limit is reached | orch pauses, says so, and tries again every 30 minutes |
| The PC restarts | orch comes back by itself. The Claude app doesn't until someone signs in to Windows, so session phases stop |
| The Claude app can't be reached | Connect with VS Code or `ssh` over Tailscale from the laptop and use `claude` in the terminal |
| The PC is off or has no internet | Nothing can be done remotely |

orch and the sessions share one Claude subscription, so heavy session work can bring on the usage limit for both.

## Built to scale

**What these phases build in** (each phase below follows this):

- **A room is data.** One list says which rooms exist and which catalogue items belong to each. Server, voice and pages
  read it; no `if (kitchen)` spread around the code. A third room is then a catalogue section, models and a layout file.
- **Rooms per site.** `ROOMS` in the config says which rooms an installation shows.
- **No shared variables.** His "current room" in the voice code becomes a parameter, and state lives in session objects, so
  one server can hold several rooms or sites later.
- **Content is checked at start-up.** `kitchen.json` gets a schema, like `catalogue.json`.
- **Measured, not assumed.** His notes say the hidden room costs nothing. P14 measures frame rate, graphics memory and
  level build time with one room and with two.

**What comes after, each with its own plan** (order from
[`BUILD_FOR_SCALE.md`](../architecture/BUILD_FOR_SCALE.md); not part of these phases):

| Order | Work | Why then |
|---|---|---|
| 1 | Finish the whole-system tests (phases 4 to 8 of [that plan](2026-12-e2e-tests.md)) | Two rooms double what can break |
| 2 | The packaged room with an agent that restarts it | A client room must run without us |
| 3 | Phone pairing and rate limits | Today anyone with the link controls the room |
| 4 | Content packs and a product import pipeline | Best designed once two rooms show what differs. Needs the owner's decision |
| 5 | Monitoring and updating many sites | Needs the owner's decision |

## Phases

Rules for every orch phase: messages change only by adding; every new message gets a schema and an entry in
`command-protocol.md`; tests for one success and one refusal at least; `overview.md` updated when the structure changes. His
code for the phase is in `docs/reference/teammate-2026-12/` (added by P1): follow its behaviour, not its structure.

### P1 — Get ready

**Goal:** Everything orch needs is in place and proven before the owner leaves.
**Scope:**
- The `test/e2e-phone` branch (finished, 2 commits) gets its pull request and is merged, so the new phone work starts from it.
- In a second pull request: `orchestrator.yaml`, the `.gitignore` line for `.orch/`, this plan and the list of his changes; `CLAUDE.md` and
  `docs/README.md` point to this plan.
- `docs/reference/teammate-2026-12/`: his text source as reference (new files with `.txt` added to the name so no tool checks
  them, changed files as diffs against 8 December), with a README. Removed again in P15.
- The files orch can't copy: the 17 kitchen pictures, 4 layout icons, `kitchen.json` and `lighting-kitchen.json` into
  `tablet/assets/`. Nothing shows them yet.
- `orchestrator.yaml`: before the checks, regenerate the schema types and run the formatters (the agents have no shell to do
  it); in the full tier, build both parts and run `e2e/`.
- orch's worktrees move to `D:\orch-worktrees` (C: has about 10 GB free) and `orch serve` is restarted.
- If the owner agrees: a scheduled task that updates the PC's `main` from GitHub every 5 minutes (fast-forward only).

**Out of scope:** any change to what the demo does.
**Depends on:** nothing
**Done when:**
- `orch config check` passes, and `orch plan check` accepts this file on `main`.
- `git status` in the checkout shows no changed tracked files, and the checkout is not on `main`.
- The full tier passes when run by hand, `npm run e2e` included.

**Manual checks:** the owner's list: merge both pull requests; ask the teammate for his files; pause Windows updates for a
week; turn on "Run unattended" in Tailscale; restart the PC without signing in and check that Telegram's `/status` and `ssh`
from the laptop still work; then sign in, open the Claude app, and leave the PC on and locked.

### P2 — Start-up port fix

**Goal:** The room still shows when another program uses port 8080.
**Scope:**
- `package/start-inhabit.ps1` and `tools/start-demo.ps1` take the next free port from 8080 for the picture server and pass it
  to the control server as `STREAM_PORT`, set before the control server starts.
- The port printed by `start-demo.ps1` is the one in use.

**Out of scope:** the streamer port 8888, the control server's port, and everything else in the scripts.
**Depends on:** P1
**Done when:**
- Both scripts contain no fixed player port apart from the starting value, and the control server starts after `STREAM_PORT` is
  set.
- The fast and full tiers pass.

**Manual checks:** with something listening on 8080, `tools/start-demo.ps1` shows the room. This phase also proves the whole
loop: Telegram, push, pull request, merge, update `main`.

### P3 — Bathroom changes in the 3D room

**Goal:** The 3D room and the floor-plan data are ready for P4 and P5.
**Scope:**
- `blender/export_room.py`: the mirror (with its 8 lights and reflection) and the towel hook become plan items; the roll
  holder goes with the commode. `plan.json` is regenerated.
- `unreal/Scripts/inhabit_level/`: the `floortile` variant set (Stone first, then the 5 wall tiles), its materials, and a tag
  on the mirror's reflection so it can be moved. Table tests, then the level is rebuilt.
- The level has one more variant set than the server knows until P4. That changes nothing a visitor sees.

**Out of scope:** the server, the pages, the kitchen.
**Depends on:** P2
**Done when:**
- The level build ends with `INHABIT_BUILD_OK`; the Python, server and page tests pass with the new `plan.json`.
- Each floor tile is seen in the running room, switched by a test message.
- The existing items' shapes in `plan.json` are unchanged.

**Manual checks:** none. Until P5 the mirror and hook show on the 2D plan but can't be dragged.

### P4 — Floor tiles

**Goal:** A visitor can choose the bathroom floor by phone and by voice.
**Scope:**
- `floortile` in the catalogue, its schemas, the server's item list and the choices; default Stone.
- Voice: "floor", "floors", "flooring" name it; "floor standing toilet" is still a commode; "grey tiles" is still the walls.
  The "floor plan" and "black floor tiles" mistakes as decided (see Decisions).
- Phone: a Floor tiles card. Plan side panel: the floor's name and picture.
- e2e: the card's chips reach the stand-in Unreal.

**Out of scope:** the level (done in P3), the kitchen floor.
**Depends on:** P3
**Done when:**
- A test covers each of the voice sentences above, and an unknown floor value is refused.
- The fast and full tiers pass.

**Manual checks:** the floor changes in the running room (done in P7).

### P5 — Wall-hung things can change wall

**Goal:** On the floor plan, the mirror, towel hook, towel warmer, towel bar, vanity and basin can move to another wall.
**Scope:**
- `tablet/assets/plan-core.js`: dropped near another wall, the item turns to face the room and sits flush against it. The
  mirror and hook follow the basin along its wall and onto a new wall; their own shift is added to that. The wall tap does the
  same.
- `plan.js` draws and drags them.
- His 4 plan tests (in the reference `plan.test` diff) carried over to `plan-core.test.ts`, and an e2e test that drags the
  mirror.

**Out of scope:** the shower, the glass and the door.
**Depends on:** P3, P4
**Done when:**
- The carried-over tests pass, and the moves sent to Unreal include the mirror, its 8 lights and its reflection together.
- Every earlier plan test passes, apart from the one that said a wall item only slides.

**Manual checks:** the mirror's reflection is right on its new wall (done in P7).

### P6 — New phone look

**Goal:** The phone page is easier to use and ready for a second room.
**Scope:**
- The "What's in the room" strip: six items with their current choice; tapping one scrolls to its card; an Undo button that
  sends `undo`.
- Bigger pictures and buttons, a dark selected chip, press feedback; the model number and mounting text only on the selected
  model.
- A choice shows as selected straight away and is corrected by the server's answer.

**Out of scope:** the room switch and anything about the kitchen; the TV page.
**Depends on:** P5
**Done when:**
- Component tests for the strip, Undo, and a choice the server changes (the tap and basin pairing).
- e2e passes, including the 360 px width tests.

**Manual checks:** the owner looks at it on a real phone.

### P7 — Bathroom check in the running room

**Goal:** Proof that the bathroom changes work together in the real room.
**Scope:**
- The demo started from `main`: every floor tile by phone and voice; the mirror, hook, vanity and basin on each wall; undo;
  end of session puts everything back.
- Screenshots for the owner. Bugs found are fixed in this phase's pull request.

**Out of scope:** new features.
**Depends on:** P6
**Done when:**
- Each point above is recorded as checked, with a screenshot.

**Manual checks:** the owner agrees the bathroom part is finished.

### P8 — Two rooms on the server

**Goal:** The server knows two rooms and which one is showing, with the kitchen still off.
**Scope:**
- The 15 kitchen items in the catalogue, with a list of rooms and the items of each.
- `ROOMS` in the config: which rooms this site shows. Default `bathroom`. A wrong name stops start-up.
- A new server feature for the room switch: message `module`, both ways. Switching stops the water, centres the camera and goes
  back to 3D. End of session returns to the first room.
- `state` gains `module` and `modules` (the rooms this site shows).
- Water, tap and flush are ignored outside the bathroom. A choice for a room the site doesn't show is refused.
- A custom tile goes on the splashback in the kitchen; a catalogue splashback turns it off.
- Voice still only knows the bathroom's items.

**Out of scope:** moving kitchen units, kitchen voice, the pages, Unreal.
**Depends on:** P6
**Done when:**
- With `ROOMS` unset, every earlier message and reply is the same, apart from the added fields in `state`.
- Tests with both rooms on: switch, new screen told, water ignored, end of session; and `module` refused when the kitchen is off.

**Manual checks:** none.

### P9 — Kitchen voice

**Goal:** The kitchen can be controlled by voice.
**Scope:**
- The words for the 15 items. The room showing is passed into the voice rules, which only look at that room's items.
- "Go to the kitchen" and "back to the bathroom" switch rooms. "Kitchen tap" names the tap, not the room.
- A help sentence per room. A bare "white" as decided (see Decisions).

**Out of scope:** moving units by voice, speech recognition itself.
**Depends on:** P8
**Done when:**
- His kitchen voice tests pass, and every earlier bathroom sentence gives the same result.
- With the kitchen off, kitchen sentences do nothing.

**Manual checks:** real speech in the running room (done in P15).

### P10 — Kitchen units

**Goal:** The server can arrange the kitchen's units.
**Scope:**
- A `kitchen/` server feature: `kitchen.json` with a schema, checked at start-up.
- Message `arrange`: move a unit to a slot (the one there swaps), a ready-made furniture set, or reset. A fridge, dishwasher or
  oven tower is refused where its door can't open.
- The units' places go to Unreal in `moves`, next to the bathroom's. Choosing or undoing a layout uses that layout's own
  arrangement.
- The kitchen keeps its own camera spot. `state` gains `arrangement`.

**Out of scope:** undo for moving a unit (his version has none; a follow-up), the pages.
**Depends on:** P9
**Done when:**
- His `kitchen.test` cases pass: every unit's position, swaps, refusals, sets, reset, new screens told.
- With the kitchen off, `arrange` is refused and `moves` is unchanged.

**Manual checks:** none.

### P11 — Kitchen floor plan and the TV page

**Goal:** The TV shows the kitchen's own floor plan, with the units movable on it.
**Scope:**
- The kitchen plan drawing, one shared script used by both pages: sizes, aisle, work triangle, door space, draggable units
  (tap, then tap a slot also works), draggable camera, furniture sets in the side panel.
- TV page: follows the room showing; hides Shower, Tap, Flush and plan upload in the kitchen.
- e2e: drag a unit, pick a set, switch rooms.

**Out of scope:** the phone page.
**Depends on:** P10
**Done when:**
- Component and e2e tests for the points above pass with both rooms on.
- With the kitchen off, the TV page looks and works as before.

**Manual checks:** none.

### P12 — Kitchen on the phone

**Goal:** A visitor can use the whole kitchen from the phone.
**Scope:**
- The Bathroom / Kitchen switch, shown only when the site has both rooms.
- The kitchen's cards: layout with the arrange plan and furniture sets, 6 model cards, 8 finish cards, its lighting table, the
  4 ready-made looks (served like the bathroom's mockups, not written into the page).
- The strip, Tile studio, lighting table and looks follow the room showing.
- e2e: every kitchen card, two phones in step across a switch, 360 px width.

**Out of scope:** a 3D viewer for kitchen models (his version has none).
**Depends on:** P11
**Done when:**
- Component and e2e tests pass with both rooms on.
- With the kitchen off, the page is the same as after P6.

**Manual checks:** the owner looks at it on a real phone (done in P15).

### P13 — Kitchen models

**Goal:** The kitchen's 3D models can be built from our repo.
**Scope:**
- `blender/`: `build_kitchen.py` and its helpers in our style, without paths of his PC; the props and their textures.
- The Smeg and Kohler source files stay outside git, with their place set by one variable and written in `blender/README.md`.
- `kitchen.json`, the layout icons and the 17 pictures regenerated and compared with his.
- The licence of every downloaded model written down: author, source, terms.

**Out of scope:** new or better models.
**Depends on:** P1
**Done when:**
- The script runs on this PC (Blender 5.3), and its `kitchen.json` matches his apart from explained differences.
- His `room_shell.blend` is compared with ours.

**Manual checks:** the owner decides about any licence that doesn't allow our use.

### P14 — Kitchen in Unreal

**Goal:** The room on the TV can show the kitchen.
**Scope:**
- Level steps for the kitchen: import, materials, lights and 4 moods, camera, its 15 variant sets, room tags, and
  `lighting-kitchen.json`.
- C++: a file of its own for the room switch (shows one room, hides the other with its lights, moves the camera); the custom
  tile on the splashbacks. Automation tests for the parsing and the rules.
- Measured with one room and with two: frame rate, graphics memory, level build time.

**Out of scope:** running water, opening doors.
**Depends on:** P10, P13
**Done when:**
- The C++ tests pass and the level build ends with `INHABIT_BUILD_OK`.
- Every kitchen item, layout and furniture set is seen in the running room.
- The bathroom holds 30 frames a second, as before.

**Manual checks:** the owner looks at the screenshots.

### P15 — Switch the kitchen on

**Goal:** Both rooms are in the demo.
**Scope:**
- `ROOMS` set as decided in question 4; `.env.example`, start scripts and package follow.
- The whole kitchen checked in the running room: phone, TV, real speech, switching back and forth, end of session.
- A client package built and started with both rooms.
- Docs: README, overview, `how-inhabit-works`. `docs/reference/teammate-2026-12/` removed.

**Out of scope:** the scaling work listed above.
**Depends on:** P7, P12, P14
**Done when:**
- Every check above is recorded. `npm run e2e` passes with one room and with two.
- A 20-minute run with changes every few seconds shows steady memory.

**Manual checks:** the owner tries both rooms with a real phone and voice, and confirms the licences before a client gets it.
