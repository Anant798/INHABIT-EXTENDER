# e2e: whole-system tests

Playwright tests of the parts together: the **built** control server on a port of its own, the real pages in the
**installed Chrome**, and a stand-in Unreal that records what the room would be told. Plan and phases:
[`../docs/plans/2026-12-e2e-tests.md`](../docs/plans/2026-12-e2e-tests.md).

## Run

```powershell
cd control-server; npm run build     # the tests run dist/main.js
cd ../tablet; npm run build          # and the pages in tablet/dist
cd ../e2e
npm install                          # once; downloads no browser (the tests use the installed Chrome)
npm run e2e                          # every test; a report is written to playwright-report/
npm run check                        # typecheck, lint, format check. Before every commit
```

The tests run beside the demo: each test starts its own server on a free port with its own state, so the room on
`8787` is never touched. A failed test keeps a trace, a screenshot and the server's log in `test-results/`
(`npx playwright show-trace <trace.zip>`).

## What's here

| Path                   | What it is                                                                                                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `playwright.config.ts` | Chrome (`channel: "chrome"`), the `phone` project (a Pixel 7's screen, with touch), reduced motion so the intro video doesn't play                                                                  |
| `fixtures/server.ts`   | Starts `control-server/dist/main.js` on a free port, waits for `/health`, stops it. The voice and Python tools point at an empty folder, so Whisper isn't loaded and `tools/setup.ps1` isn't needed |
| `fixtures/unreal.ts`   | The stand-in Unreal: a WebSocket client (Node's own) on the server's port that records every message; `waitFor(match)`                                                                              |
| `fixtures/index.ts`    | `test` with the `server` and `unreal` fixtures; pages open at the test's server (`baseURL`)                                                                                                         |
| `fixtures/phone.ts`    | `openPhone` (waits for the link and the state), `anotherPhone` (a second phone, its own context), `card` (by its heading), `touchDrag` (a finger, through Chrome's own touch input)                 |
| `tests/smoke.spec.ts`  | The smallest whole-system check                                                                                                                                                                     |
| `tests/phone/`         | The phone page: every card (catalogue, lid colours, lighting table, Mockups, water, look-around, shower angle, Tile studio, floor plan, upload, 3D viewer, typed voice), two phones, 360 px wide    |

## Writing a test

Import `test` and `expect` from `../fixtures/index.js`. Ask for `unreal` when a test checks what the room gets:

```ts
await page.getByRole("button", { name: "Grey Marble" }).tap();
await unreal.waitFor((m) => m.type === "set" && m.category === "walltile" && m.value === "Grey");
```

Find elements as a visitor would (role and name), not by CSS class. Never wait a fixed time: wait for what should
happen (`expect(...).toHave...`, `unreal.waitFor`). To look only at what comes after a tap, take a mark first:

```ts
const from = unreal.mark();
await page.getByRole("button", { name: "Centre the view" }).tap();
await unreal.waitFor((m) => m.type === "camera" && m.yaw === 0, { from });
```

`unreal.send(msg)` sends as another screen would (the TV's `end-session`, another phone's change);
`server.restart()` drops every link and starts a new room on the same port. A finger's drag is `touchDrag(page, from,
to)`: Playwright's `touchscreen` only taps. What isn't installed in the tests (the floor-plan reader, Whisper, Piper)
is answered by `page.route` or left out.
