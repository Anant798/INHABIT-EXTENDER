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
| `tests/`               | The tests (`*.spec.ts`)                                                                                                                                                                             |

## Writing a test

Import `test` and `expect` from `../fixtures/index.js`. Ask for `unreal` when a test checks what the room gets:

```ts
await page.getByRole("button", { name: "Grey Marble" }).tap();
await unreal.waitFor((m) => m.type === "set" && m.category === "walltile" && m.value === "Grey");
```

Find elements as a visitor would (role and name), not by CSS class. Never wait a fixed time: wait for what should
happen (`expect(...).toHave...`, `unreal.waitFor`).
