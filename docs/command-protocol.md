# Command protocol (server <-> Unreal, server <-> website)

Agreed format: **JSON over WebSocket**, one message per frame, UTF-8.
Reference server: `control-server/`. Reference Unreal client: `unreal/Source/CommandBusClient/`.

## Endpoint

- WebSocket: `ws://<server-host>:8787`
- HTTP on the same port: `GET /state`, `GET /catalogue`, `POST /voice`

Every client (Unreal, website, tablet) connects to the same WebSocket. The server is the
only source of truth for what is selected.

## Messages a client sends

| Message | Meaning |
| --- | --- |
| `{"type":"set","category":"tap","value":"B"}` | Select option `B` for the tap |
| `{"type":"undo"}` | Revert the last change |

`category` is exactly one of: `tap`, `commode`, `washbasin`, `showerhead`, `walltile`, `lighting`.

`value` per category (case-sensitive):

| category | values |
| --- | --- |
| `tap`, `commode`, `washbasin`, `showerhead` | `A`, `B` |
| `walltile` | `Grey`, `Beige` |
| `lighting` | `Warm`, `Daylight` |

## Messages the server sends

| Message | When | What a client does |
| --- | --- | --- |
| `{"type":"state","state":{"tap":"B",...}}` | Once, right after connecting | Apply every entry |
| `{"type":"set","category":"tap","value":"B"}` | Every change, to every client | Apply it |
| `{"type":"set","category":"tap","value":""}` | Undo back to "nothing chosen" | Reset that item to its default |
| `{"type":"error","reason":"bad_command"}` | Only to the sender, on a bad message | Log it |
| `{"type":"voice","transcript":"...","reply":"..."}` | After each spoken command, to every client | Show the caption (optional) |

## Unreal side (Ujjwal)

The level has one Level Variant Sets actor. Variant Set names equal the `category` strings;
Variant names equal the `value` strings. Applying a message is one call:

```cpp
VariantSetsActor->SwitchOnVariantByName(Category, Value);
```

`CommandBusClient` already does this, reconnects every 2 s if the server drops, and syncs
`GET /state` on start. It compiles against UE 5.7.

## Voice (Anant)

The website records audio and `POST`s it to `/voice` (any format ffmpeg reads; webm from
`MediaRecorder` is fine). The server runs Whisper, matches the phrase, asks a clarifying
question when needed, and answers:

```json
{
  "transcript": "change the tap",
  "reply": "Done. The tap is now option B.",
  "command": {"type": "set", "category": "tap", "value": "B"},
  "audio": "<base64 WAV of the spoken reply>"
}
```

`command` is absent when the server asked a question instead (for example
"Which one: the tap, commode, washbasin or showerhead?"). The next `/voice` call answers it.
Text can be sent instead of audio for testing: `POST /voice` with
`{"text":"change the tap"}` and `Content-Type: application/json`.
