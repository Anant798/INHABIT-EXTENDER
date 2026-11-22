# inhabit · prototype

Voice-controlled interactive bathroom visualisation, built by Glyptika Studios LLP.
Delivery: first week of January 2027.

## How it fits together

The **control server** (`control-server/`) is the hub. The website or tablet sends it speech
or taps; it decides what was meant, asks back when unsure, and tells Unreal what to change.

```
mic (website/tablet) --audio--> control server: ffmpeg -> Whisper -> phrase rules -> Piper reply
tablet buttons ------json-----> control server
                                     | WebSocket, JSON (docs/command-protocol.md)
                                     v
                     Unreal (Variant Manager, Pixel Streaming)
```

All speech runs offline on the PC: whisper.cpp for speech-to-text, Piper for the spoken reply.

## Folders

| Folder | What | Status |
| --- | --- | --- |
| `control-server/` | TypeScript server: state, undo, catalogue, `/voice` with clarification | Working, 19 tests |
| `tablet/` | Branded control page with hold-to-talk, served by the control server at `/` | Working |
| `tools/` | `setup.ps1` downloads whisper.cpp, Piper and their models and builds the Pixel Streaming web server (git-ignored); `start-demo.ps1` starts everything | Working |
| `unreal/` | UE 5.7 project: Bathroom level (built by `Scripts/build_level.py`), Variant Sets for all six categories, `CommandBus` listener | Working end to end: voice/tablet → server → Unreal → browser via Pixel Streaming |
| `blender/` | 10 x 8 x 12 ft room, finished (stone tiles, fluted wall, cove lighting, vanity), all 8 Kohler fixtures | Ready for Unreal |
| `docs/` | `command-protocol.md`: the JSON contract between server, website and Unreal | Agreed |

## Run it

Needs Node 22+ and ffmpeg on PATH (`winget install Gyan.FFmpeg`).

```powershell
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
cd control-server
npm install
npm test
npm run build
npm start
```

Open http://localhost:8787. Hold the button and speak, or type a command such as
"change the tap", "grey tiles", "warmer lights", "show me option B", "undo".

**The whole demo** (control server, Pixel Streaming, Unreal rendering offscreen, HTTPS tunnel),
once the steps above and the level build (`unreal/README.md`) are done:

```powershell
powershell -ExecutionPolicy Bypass -File tools\start-demo.ps1
```

It prints three addresses:

| Where | Address |
| --- | --- |
| Room, on the TV | http://localhost:8080 |
| Tablet page on this PC | http://localhost:8787 |
| Tablet page on a phone or tablet, with mic | `https://<random>.trycloudflare.com`, copied to the clipboard |

Stop everything with `powershell -ExecutionPolicy Bypass -File tools\stop-demo.ps1`.

The phone link is a Cloudflare quick tunnel (no account): a new random link every start, and
anyone who has it can use the tablet page while the demo runs. Phones need it because browsers
allow the microphone only on `https` or `localhost`. For a fixed link (e.g. a showroom QR code),
set up a named Cloudflare tunnel on a Glyptika domain.

## What the voice understands

Deterministic phrase rules (`control-server/src/intent.ts`), no LLM:

- **Clear request:** acts and confirms. "Change the tap" → "Done. The tap is now option B."
- **Item missing:** asks which. "Show me option B" → "Which one should I change: …?"
- **Two items:** "Did you mean the tap or the shower head?"
- **Misheard word:** confirms first. "Change the comode" → "Did you mean the commode?" (yes / no)
- **Wrong option for an item:** "The tap doesn't come in grey. Did you mean the wall tiles?"
- **Finishes:** a piece plus a colour or the word finish/colour changes that piece's finish:
  "brass tap", "chrome shower", "black basin", "change the commode colour" (steps through them).
  "Make it black" asks which piece. Plain "change the tap" still swaps the model.
- **Pairing:** the tall basin needs the wall tap; picking one brings the other along and says so.
- **Undo, help**, and a plain reply for anything else.

A question waits 60 seconds for an answer, then is forgotten.
