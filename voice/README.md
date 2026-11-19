# Voice control

Push-to-talk -> Whisper (offline speech-to-text) -> fuzzy match against `phrases.json` ->
send the matched command to the command bus -> local text-to-speech reply.

Not built yet — this needs Whisper installed on the target GPU machine to run for real.
`phrases.json` is the one file that can be written and agreed now, so PM/QA and the
Unreal developer can test the command bus end-to-end before voice is wired in (use
`mock_say.py` to fire commands as if voice heard them).

## Files

- `phrases.json` — the ~30 recognised phrases, mapped to a command-bus message. Extend this
  list; it's the actual spec for what the showroom can say.
- `mock_say.py` — sends one command to the bus by phrase, no microphone or Whisper needed.
  `python mock_say.py "change the tap"`

## Still to build

- [ ] Whisper STT wired to a push-to-talk key/button
- [ ] Fuzzy match (e.g. `difflib` or `rapidfuzz`) with a "did you mean…" fallback when the
      best match is weak
- [ ] Local TTS for the spoken reply
