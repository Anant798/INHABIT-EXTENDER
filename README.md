# inhabit · prototype

Voice-controlled interactive bathroom visualisation, built by Glyptika Studios LLP.
Delivery: first week of January 2027.

## How it fits together

The **control server** (`control-server/`) is the hub. The website or tablet sends it speech
or taps; it decides what was meant, asks back when unsure, and tells Unreal what to change.

```
mic (website/tablet) --audio--> control server: ffmpeg -> Whisper -> phrase rules -> Piper reply
tablet buttons ------json-----> control server
                                     | WebSocket, JSON (docs/architecture/command-protocol.md)
                                     v
                     Unreal (Variant Manager, Pixel Streaming)
```

All speech runs offline on the PC: whisper.cpp for speech-to-text, Piper for the spoken reply.

## Folders

| Folder | What | Status |
| --- | --- | --- |
| `control-server/` | TypeScript server: state, undo, catalogue, `/voice` with clarification | Working, 36 tests |
| `tablet/` | The phone page (product names, finish swatches, always-on mic, look-around dial; served at `/`) and the TV page (served at `/tv`), both React + Vite, built into `tablet/dist` | Working |
| `tools/` | `setup.ps1` downloads whisper.cpp, Piper and their models and builds the Pixel Streaming web server (git-ignored); `start-demo.ps1` starts everything | Working |
| `unreal/` | UE 5.7 project: Bathroom level (built by `Scripts/build_level.py`), Variant Sets for all six categories, `CommandBus` listener | Working end to end: voice/tablet → server → Unreal → browser via Pixel Streaming |
| `blender/` | 10 x 8 x 12 ft room, finished (stone tiles, fluted wall, cove lighting, vanity), all 8 Kohler fixtures | Ready for Unreal |
| `docs/` | `command-protocol.md`: the JSON contract between server, website and Unreal | Agreed |

## Set up on a new PC

Windows 10/11 with an RTX-class GPU (the room uses hardware ray tracing). Install:

- **Git with Git LFS** (the Unreal assets are LFS files): `winget install Git.Git GitHub.GitLFS`, then `git lfs install`
- **Unreal Engine 5.7** from the Epic Games Launcher, and **Visual Studio 2022** with "Game development with C++"
  (to compile the project's two C++ modules)
- **Node 22+** and **ffmpeg** on PATH: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg`

```powershell
git clone https://github.com/glyptikapc1/Inhabit-Prototype.git
cd Inhabit-Prototype
powershell -ExecutionPolicy Bypass -File tools\setup.ps1      # speech models, Pixel Streaming server
cd control-server; npm install; npm run build; cd ..
cd tablet; npm install; npm run build; cd ..   # the TV page
cd unreal; & "C:\Program Files\Epic Games\UE_5.7\Engine\Build\BatchFiles\Build.bat" InhabitEditor Win64 Development -Project="$PWD\Inhabit.uproject" -WaitMutex; cd ..
powershell -ExecutionPolicy Bypass -File tools\start-demo.ps1
```

The bathroom level is already built and committed, so Blender isn't needed to run the demo; it is
only for changing the room (`blender/README.md`, then the level build in `unreal/README.md`). The
original Kohler CAD downloads stay outside the repo (see `blender/README.md` for the source links).
Team brief (how it works, how it was built, where it lives, how to read the code): `docs/inhabit-team-brief.pdf` (Word: `.docx`). Client sheets: `docs/inhabit-design-card.jpg`, `docs/inhabit-variant-sheet.png`, `docs/inhabit-mood-sheet.jpg`.

## Run it

Needs Node 22+ and ffmpeg on PATH (`winget install Gyan.FFmpeg`).

```powershell
powershell -ExecutionPolicy Bypass -File tools\setup.ps1
cd control-server
npm install
npm run check   # typecheck, lint, format check, tests with coverage
npm run build
cd ..\tablet
npm install
npm run check   # typecheck, lint, format check, page tests with coverage, build
npm run build   # both pages (tablet/dist); / and /tv say to build them until then
cd ..\control-server
npm start
```

Open http://localhost:8787 and allow the microphone. It then listens until the page is closed:
just say what you want ("the round basin", "brass tap", "grey tiles", "warmer lights", "undo"),
or type it. People talking to each other is ignored; see below.

**The whole demo** (control server, Pixel Streaming, Unreal rendering offscreen, HTTPS tunnel),
once the steps above and the level build (`unreal/README.md`) are done:

```powershell
powershell -ExecutionPolicy Bypass -File tools\start-demo.ps1
```

It prints three addresses:

| Where | Address |
| --- | --- |
| Room, on the TV | http://localhost:8787/tv: the intro (with sound), then the live room full-screen; drag with the mouse or use the arrow keys to look around (Home re-centres); full screen with the button at the top left, F or a double-click (Esc leaves). **End session** (top right, asks first) resets the room for the next visitor and switches connected phones' microphones off. **2D Floor Plan** (next to it, or P; also from the phone) swaps the room for a CAD-style plan measured from the 3D model: room and wall dimensions, every fixture's size, its distances to the walls and the clear space in front, door swings, and the clear walking floor in m². A clean CAD-style sheet: white floor, solid walls, numbered fixtures, dimensions in brass outside the room; the side panel lists every item, the finishes and the areas. It redraws on every change; **3D View** goes back, nothing is reset. The phone has the same plan (**Floor plan on this phone**, live) and can switch the big screen too. **Move things on either plan, and the 3D room follows:** fittings, the vanity (its basin and tap go with it), the ledge (with what stands on it) move freely, kept in the room and snapping flush within 50 mm of what they back onto; wall items and taps slide along their wall; the shower's side and front glass slide to make the cubicle wider or deeper (at least 1000 x 700), the tray, drain, glass and shower door following. Fittings, the vanity and the ledge also turn 90° (**Rotate**, R, or a double-click). The room door can go in any wall and change its swing, on the plan only (a moved hole in a 3D wall would need a rebuild). With a mouse, drag the item; on a touch screen, tap it, then hold the round **✥ handle** beside it and drag (a finger elsewhere still scrolls and zooms). A moved model stays put when it's swapped in 3D. On the PC: arrow keys nudge 50 mm (Shift 500), Esc deselects, Ctrl+Z / Ctrl+Y undo and redo; the phone has Undo and Reset; **Layout changed · Reset** puts everything back. End session clears the moves. Opened for you in Edge with sound allowed; `-NoTv` skips it |
| Tablet page on this PC | http://localhost:8787 |
| Tablet page on a phone or tablet, with mic | `https://<random>.trycloudflare.com`, copied to the clipboard |

Stop everything with `powershell -ExecutionPolicy Bypass -File tools\stop-demo.ps1`.

**The stream's video encoder is AV1.** Pixel Streaming's default, H.264, leaks memory while someone watches
(about 1.5 GB a minute per viewer) until Unreal dies and the TV shows "no streamers available". A card that
can't encode AV1 (before RTX 40: GTX 10xx, Quadro P6000, RTX 20 and 30) makes Unreal fall back to VP8 by
itself (`Falling back to VP8 software video encoding` in its log): memory stays flat, at the cost of CPU.
`-Codec H264` or `-Codec VP8` chooses another; `-Dx11` (Direct3D 11, visibly worse lighting) stops the H.264
leak on a Pascal card.

**The room is capped at 30 frames a second** (`-InhabitFps=N` on Unreal's command line, 10 to 120, changes it).
Uncapped it ran at 99% GPU, and any other load made frames late, which smears the lighting.

**The TV reloads the picture by itself** when it has stood still for 30 seconds (the link dropped and the
player gave up, or the room restarted). On a client PC, `start-inhabit.ps1` also restarts the room if it
closes or loses its picture link for 20 seconds (`logs\watchdog.log` says which).

**Intro videos:** `tablet/assets/intro-vertical.mp4` plays on phones (portrait), `intro-landscape.mp4`
(the client's horizontal 16 s intro, 1920 x 1080, loudness matched to the vertical one) on the PC display and
landscape screens. They play with sound when the browser allows it: the launcher's Edge window always does;
elsewhere a "Sound on" button appears and any tap, click or key turns the sound on (browsers don't
allow a site to start sound before the first interaction, phones never do).

The phone link is a Cloudflare quick tunnel (no account): a new random link every start, and
anyone who has it can use the tablet page while the demo runs. Phones need it because browsers
allow the microphone only on `https` or `localhost`. For a fixed link (e.g. a showroom QR code),
set up a named Cloudflare tunnel on a Glyptika domain.

**The room from anywhere:** the same link + `/tv` shows the live room on any TV or laptop with Chrome or Edge,
in another city too, while this PC runs it (the start window prints it). The control server passes the stream
through (`/stream/` page, `/stream-ws` connection); the video goes peer to peer over WebRTC, finding its way
with the public STUN relays in `tools/stream-peer-options.json`. Needs about 10–20 Mbps upload here. Very strict
networks (some offices, hotels) also need a TURN relay: add one to that file (e.g. Cloudflare's TURN service).

## Fittings in 3D (phone catalogue)

Tapping a fitting on the phone opens its real 3D model: drag to turn, pinch to zoom, with the chosen finish.
The models are `tablet/assets/model-<item>-<model>.glb`, exported from the room by
`blender -b room/room_shell.blend --python export_models.py` (in `blender/`); the viewer is three.js,
bundled into `tablet/assets/model3d.js` by `node tools/viewer3d/build.js` (source `tools/viewer3d/model3d.src.js`).

## Your own tile (phone Tile studio)

Under the **Wall tiles** card on the phone: choose a picture of one tile (PNG or JPEG; the phone makes it at most
1024 px and sends it to the control server), set its real width and height in mm, the grout's width and colour, and
its roughness, luster and brightness. The 3D room repeats it across every wall at that size (`CommandBusWallTile`
fetches the picture from the server). **Back to the catalogue tile**, or choosing a catalogue tile, puts the walls
back. The picture is kept in the server's memory only: a restart or **End session** forgets it.

## Head tracking (PC webcam)

**Head tracking** on the PC display (or **H**) turns it on: sit still for a moment (that pose is the centre),
then move your head and the room moves with it, as if seen through a window. `tools/headtrack/head_track.py`
(run by the control server) finds your face and eyes in the PC's webcam with OpenCV's YuNet model
(`tools/models/face_detection_yunet_2023mar.onnx`, from github.com/opencv/opencv_zoo) and streams the head's
position in real centimetres (the eye gap, about 6.3 cm, is the ruler); Unreal moves its camera 1.6 times as far
(`CommandBusClient`: `HeadGain`, `FocusDistance`), so standing up raises the view and it looks down. Out of
the picture (standing up): the view holds. Nothing is recorded. End session turns it off.

## Upload a floor plan

On the PC display's 2D plan (**Upload floor plan**, bottom left) or the phone (**View** card), choose a PDF of
one room. The control server reads it with XPLOR's trained model (`tools/floorplan/read_plan.py`, weights
`tools/models/xplor-best.pt`, Python + PyTorch CPU in `tools/bin/python`): the room's inside width and depth
(scale from the PDF's "1:N" note, else its written dimensions) and where the door is. You check the sizes, type
the ceiling height (no plan has it) and **Build this room**: both plans and the 3D room take the new size. The
3D room is the built room re-fitted (`plan-core.js` `resize`): walls, floor and ceiling to the new size, fittings and
lights kept to their walls and corners, the door moved to where the plan has it. Samples to try:
`docs/sample-plans/*.pdf` (made by `tools/floorplan/make_samples.py`).

Set up on a new PC: `uv python install 3.12`, copy that Python to `tools\bin\python`, then
`uv pip install --python tools\bin\python\python.exe --break-system-packages torch --index-url https://download.pytorch.org/whl/cpu`
and `... segmentation-models-pytorch==0.5.0 opencv-python-headless scikit-image pymupdf`; put XPLOR's `best.pt`
(from the project lead) at `tools\models\xplor-best.pt`.

## Python tests

The head tracker's maths (`tools/headtrack/head_math.py`) and the floor-plan reader's pure parts
(`tools/floorplan/plan_scale.py`, `plan_shape.py`, and `read_plan.py` with a stand-in for XPLOR's model) have
unit tests (stdlib `unittest`, files `test_*.py` next to the code). So do the level script's tables
(`unreal/Scripts/inhabit_level/`: the Variant Sets against `catalogue.json`, `lights.json`, `lighting.json`, the
textures). From
the repo root:

```powershell
uv run tools/run_python_tests.py   # uv fetches Python 3.12 and the pinned numpy and OpenCV (the script's header)
uvx ruff@0.17.6 check .; uvx ruff@0.17.6 format --check .
```

No torch, PyMuPDF, models or camera needed. The client package leaves the tests out.

## Client package

A zip for a client's PC with no source code in it: the room as a packaged Unreal game (cooked `.pak`),
the control server as compiled JavaScript, plus node, ffmpeg, the voice tools and the tunnel.

1. Package the room (about 30 min the first time):
   `RunUAT.bat BuildCookRun -project=<repo>\unreal\Inhabit.uproject -noP4 -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -archive -archivedirectory=E:\Projects\Inhabit\Package\Unreal -nodebuginfo`
2. `cd control-server; npm run build`, then `cd ..\tablet; npm run build`
3. `powershell -ExecutionPolicy Bypass -File tools\make-package.ps1` writes `E:\Projects\Inhabit\Package\Inhabit-Setup.zip`.

On the client's PC: unzip, double-click **Setup and start Inhabit**. `package\setup.ps1` checks Windows,
the graphics card, memory, disk and Edge, installs the Visual C++ runtime only if it is missing, copies
everything to `%LOCALAPPDATA%\Inhabit`, adds an **Inhabit** desktop icon and starts it
(`package\start-inhabit.ps1`; logs in `%LOCALAPPDATA%\Inhabit\logs`). The client instructions are
`package\READ ME FIRST.txt`. Keep the package scripts plain ASCII: Windows PowerShell 5.1 misreads
other characters.

## What the voice understands

Deterministic phrase rules (`control-server/src/voice/intent/intent.ts`), no LLM:

- **Clear request:** acts and confirms. "Change the tap" → "Done. The tap is now the Purist Wall-Mount Tap."
  The names on the buttons work too: "the round basin", "the combo shower", "the deck tap".
- **Item missing:** asks which. "Show me option B" → "Which one should I change: …?"
- **Two items:** "Did you mean the tap or the shower head?"
- **Misheard word:** confirms first. "Change the comode" → "Did you mean the commode?" (yes / no)
- **Wrong option for an item:** "The tap doesn't come in grey. Did you mean the wall tiles?"
- **Finishes:** a piece plus a colour or the word finish/colour changes that piece's finish:
  "brass tap", "chrome shower", "black basin", "change the commode colour" (steps through them).
  "Make it black" asks which piece. Plain "change the tap" still swaps the model.
- **Third models and moods:** "basin c", "the rectangular basin", "rain shower", "the rimless commode";
  lighting "evening" / "moody" and "night light".
- **Pairing:** the Vox rectangle basin needs a wall tap; picking it with a deck tap brings the wall tap of
  the same series (Purist or Vive) along, and says so.
- **Undo, help**, and a plain reply for anything else.

A question waits 60 seconds for an answer, then is forgotten.

### Always-on mic: request or conversation?

The page sends every stretch of speech; the server transcribes it and acts only when it's
addressed to the system (`addressed()` in `voice/intent/intent.ts`, tested with real sentences):

- **Acts on:** short requests ("brass tap", "grey tiles please"), sentences that start like a
  request ("show me…", "can you…", "could we try…", "I'd like…", "switch…", "let's see…"), a short
  answer to a question the system just asked, and anything starting with **"Inhabit, …"**.
- **Ignores:** sentences with no product, colour or mood in them; opinions and chat ("I think the
  black tap looks better", "do you like the chrome one", "she wanted grey"); anything over 14 words;
  the system's own reply heard back through the speaker (the page also mutes the mic while it speaks).
- When in doubt it ignores, so a missed request can be repeated with "Inhabit, …".

Audio is transcribed on this PC and deleted straight after; nothing is stored. Through the phone
tunnel it travels encrypted via Cloudflare.
