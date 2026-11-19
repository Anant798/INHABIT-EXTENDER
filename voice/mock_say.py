#!/usr/bin/env python3
"""Send a command-bus message as if voice recognised `phrase` — no mic, no Whisper.
Lets the Unreal developer test variant switching before the real voice pipeline exists.

Usage: python mock_say.py "change the tap"
"""
import difflib
import json
import sys
import urllib.request
from pathlib import Path

BUS_HTTP = "http://localhost:8787"
PHRASES_PATH = Path(__file__).parent / "phrases.json"


def best_match(said: str, phrases: list[dict]) -> dict | None:
    choices = [p["phrase"] for p in phrases]
    hit = difflib.get_close_matches(said.lower(), choices, n=1, cutoff=0.5)
    if not hit:
        return None
    return next(p for p in phrases if p["phrase"] == hit[0])


def send_over_ws(category: str, value: str) -> None:
    # Minimal RFC6455 client handshake, no dependency, good enough for a one-shot CLI message.
    import socket
    import base64
    import os

    key = base64.b64encode(os.urandom(16)).decode()
    sock = socket.create_connection(("localhost", 8787))
    sock.send(
        f"GET / HTTP/1.1\r\nHost: localhost:8787\r\nUpgrade: websocket\r\n"
        f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode()
    )
    sock.recv(4096)  # handshake response, ignored

    payload = json.dumps({"type": "set", "category": category, "value": value}).encode()
    mask = os.urandom(4)
    masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    frame = bytes([0x81, 0x80 | len(payload)]) + mask + masked
    sock.send(frame)
    sock.close()


def main() -> None:
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    phrases = json.loads(PHRASES_PATH.read_text())
    match = best_match(sys.argv[1], phrases)
    if not match:
        print(f"No close phrase match for: {sys.argv[1]!r}")
        sys.exit(1)
    send_over_ws(match["category"], match["value"])
    print(f"Sent: {match['category']} = {match['value']} (matched {match['phrase']!r})")


if __name__ == "__main__":
    main()
