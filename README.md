# Inhabit Prototype

Voice-controlled interactive bathroom visualisation prototype, built by Glyptika Studios LLP.
Delivery: first week of January 2027. Full spec, scope and timeline: see the team brief
(linked by the project owner).

## How it fits together

One **command bus** (`command-bus/`) is the hub. Voice and the tablet page are just two
clients that send it commands; Unreal Engine is the client that applies them.

```
Push-to-talk mic -> Whisper -> phrase matcher --\
                                                  >-- command bus (WebSocket) -- Unreal (Variant Manager)
Tablet web page -------------------------------/
```

## Repo layout

| Folder | Owns | Status |
| --- | --- | --- |
| `command-bus/` | Unreal developer | Working Node.js relay server |
| `tablet/` | Graphic designer + Unreal developer | Static web page, talks to the command bus |
| `voice/` | Unreal developer | Push-to-talk -> Whisper -> phrase match -> command bus |
| `unreal/` | Unreal developer | UE5 project (added once scaffolded in-editor; large binary files use Git LFS) |
| `blender/` | 3D artist | Room scene + 8 hardware models, exported as FBX for Unreal |
| `docs/` | PM/QA | Links to the team brief and specs |

## Command protocol

Every client speaks one JSON message shape over WebSocket:

```json
{"type": "set", "category": "tap", "value": "B"}
```

`category` is one of: `tap`, `commode`, `washbasin`, `showerhead`, `walltile`, `lighting`.
The bus keeps the last value per category as shared state (`GET /state`) so a client that
joins late (e.g. Unreal after a relaunch) can sync up immediately.

## Getting started

```powershell
cd command-bus
npm install
npm test
npm start
```

Then open `tablet/index.html` in a browser (it connects to `ws://localhost:8787`) and watch
`npm start`'s console log the commands arriving.
