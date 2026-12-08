# Inhabit: Architecture Reference

Short reference for the Inhabit demo. It reflects the original design plan. **Where the existing code differs, the code is the source of truth**; flag the difference rather than "fixing" the code to match this file.

## What it is

A digital bathroom showroom: a photorealistic 5 × 8 ft bathroom (10 ft ceiling), rendered live in Unreal Engine 5 and changed by voice or a tablet/phone.

## Demo deployment

- **Office PC (NVIDIA RTX):** runs everything: Unreal, the control server and voice/AI.
- **Delivery:** Unreal Pixel Streaming (WebRTC) to a browser on a basic demo laptop, which connects to the client TV over HDMI.
- **Controls:** a React web app on a tablet or phone.
- **Remote access:** Cloudflare Tunnel (HTTPS/WSS) with Cloudflare Access login. Video goes through a TURN server (coturn).
- **Venue internet:** 5G hotspot.

```
Tablet/phone ──WSS (tunnel)──► Control Server (Node/TS) ──localhost WS──► Unreal (off-screen)
                                   ├─► whisper.cpp (STT)                     │ Pixel Streaming
                                   ├─► llama.cpp/Ollama (intent fallback)    ▼
                                   └─► Piper (optional TTS)          Demo laptop browser → TV
```

## Core principles

1. **The control server is the single source of truth:** state, undo stack, catalogue. Unreal holds no business logic and only renders the state it receives.
2. **Voice and touch produce the same commands.**
3. **The server always sends the full state, never individual changes.** Clients reconnect and receive the full state.
4. **Every change is validated against the catalogue** before it's applied.
5. **The stream page is view-only.** Commands come only from the control app.
6. **The showroom version runs the same apps locally,** without streaming.

## Stack

| Layer | Tech |
|---|---|
| Control server | Node.js LTS, TypeScript, Fastify, `ws` |
| Control app | React, TypeScript, Vite (served by the server) |
| Stream page | Pixel Streaming frontend library (fullscreen, one "Start" click for autoplay audio) |
| Contract | JSON Schema, generating TS types; Unreal mirrors it as C++ structs |
| Renderer | UE5: C++ for the WebSocket/JSON client, Blueprints for scene logic |
| Voice | ffmpeg → whisper.cpp → keyword parser → local language model fallback (JSON-constrained) |

## Room state

```json
{
  "version": 42,
  "shower": { "product": "shower_rain_01", "finish": "chrome" },
  "vanity": { "product": "vanity_oak_900", "finish": "natural_oak" },
  "toilet": { "product": "toilet_wall_hung", "finish": "white" },
  "taps":   { "product": "taps_aria", "finish": "matte_black" },
  "wallTile": "tile_carrara_600",
  "floorTile": "tile_slate_600",
  "lighting": "daylight",
  "layout": "vanity_right",
  "camera": "door",
  "showerRunning": false
}
```

- **Undo:** a stack of previous states.
- **Reset:** `defaults.json`.
- **IDs:** `catalogue.json` defines all IDs (products with finishes and aliases, tiles, finishes, lighting, cameras, layouts). The same IDs are used everywhere.

## Messages (JSON, `type` field)

- **App → server:**
  - `command` — `{id, action, target?, value?}`
  - `voice_start`
  - `voice_end` (audio)
  - `save_share`
- **Actions:** `set_product`, `set_finish`, `set_tile`, `set_lighting`, `set_layout`, `set_camera`, `shower_on`, `shower_off`, `undo`, `reset`.
- **Server → app:** `state`, `assistant`, `transcript`, `status`.
- **Server → Unreal:** `apply_state {version, state}`, `capture {id, quality, width, height}`.
- **Unreal → server:** `hello {appVersion, protocolVersion}`, `applied {version}`, `error {version, message}`, `capture_done {id, path}`.

## Voice pipeline

1. Push-to-talk audio from the app.
2. ffmpeg converts it to 16 kHz mono WAV.
3. whisper.cpp transcribes it (prompt includes catalogue names).
4. The keyword parser matches catalogue names and aliases.
5. If that fails, the local language model is called with the text, state and catalogue.
6. The command is validated, applied and broadcast.

Unknown options get a clarification reply listing what's available. Target: under 2 s end to end.

## Unreal conventions

- **Asset mapping:** a data table maps product ID → mesh, material and anchor.
- **Loading:** all demo assets are preloaded at startup.
- **Finishes:** material instance parameters.
- **Lighting moods:** preset bundles.
- **Layouts:** named anchors.
- **Cameras:** CineCameraActors with smooth blends.
- **Shower:** Niagara particles + looping water texture + audio.
- **Applying state:** compare with the current scene, change only what differs, then reply `applied`.
- **Capture:** path-traced 4K PNG.
- **Launch:** `-RenderOffScreen` with Pixel Streaming. Auto-reconnect to the server.

## Repo layout (planned)

`/server`, `/control-app`, `/view-page`, `/unreal`, `/schema`, `/catalogue`

## Gotchas

- **Microphone needs HTTPS.** The tunnel provides it; locally, use mkcert.
- **Audio formats differ:** iPad records AAC/MP4, Android records WebM. Normalise both with ffmpeg.
- **Shared GPU:** Unreal, NVENC, Whisper and the language model all share it. Keep the models small.
- **TURN is required for video.** Cloudflare Tunnel can't carry WebRTC media.
- **Browsers block audio autoplay,** so the stream page needs one user click to start.

## Out of scope here

Multi-site deployment (local rendering at each site, a central control plane, an agent on each PC, OTA updates, licensing) is covered separately in `deployment-architecture-proposal.md`.
