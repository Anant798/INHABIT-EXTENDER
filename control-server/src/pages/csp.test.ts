import test from "node:test";
import assert from "node:assert/strict";
import { tvPagePolicy } from "./csp";

test("tvPagePolicy: the page's own WebSocket for a host name, an address or an IPv6 address, with a port", () => {
  for (const host of ["localhost:8787", "abc-def.trycloudflare.com", "192.168.1.20:8787", "[::1]:8787"])
    assert.match(
      tvPagePolicy(host),
      new RegExp(`connect-src 'self' ws://${host.replace(/[.[\]]/g, "\\$&")} wss://`),
      host,
    );
});

test("tvPagePolicy: no Host header, or one that isn't a host, leaves the WebSocket to 'self'", () => {
  for (const host of [undefined, "", "a b", "x;script-src *", "evil.com/path", "a:b:c"])
    assert.match(tvPagePolicy(host), /connect-src 'self'; frame-src/, String(host));
});
