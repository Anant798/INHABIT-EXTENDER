import test from "node:test";
import assert from "node:assert/strict";
import { pagePolicy } from "./csp";

test("pagePolicy: the page's own WebSocket for a host name, an address or an IPv6 address, with a port", () => {
  for (const page of ["phone", "tv"] as const)
    for (const host of ["localhost:8787", "abc-def.trycloudflare.com", "192.168.1.20:8787", "[::1]:8787"])
      assert.match(
        pagePolicy(page, host),
        new RegExp(`connect-src 'self'( blob:)? ws://${host.replace(/[.[\]]/g, "\\$&")} wss://`),
        `${page} ${host}`,
      );
});

test("pagePolicy: no Host header, or one that isn't a host, leaves the WebSocket to 'self'", () => {
  for (const host of [undefined, "", "a b", "x;script-src *", "evil.com/path", "a:b:c"]) {
    assert.match(pagePolicy("tv", host), /connect-src 'self'; frame-src/, String(host));
    assert.match(pagePolicy("phone", host), /connect-src 'self' blob:; frame-src/, String(host));
  }
});

test("pagePolicy: the phone may play its spoken replies (data: WAVs) and read the 3D textures (blob:); it frames nothing", () => {
  const phone = pagePolicy("phone", "localhost:8787");
  assert.match(phone, /media-src 'self' data:;/);
  assert.match(phone, /connect-src 'self' blob: /);
  assert.match(phone, /frame-src 'none'/);
  const tv = pagePolicy("tv", "localhost:8787");
  assert.match(tv, /media-src 'self';/);
  assert.match(tv, /frame-src 'self'/);
});

test("pagePolicy: only the phone's exact inline scripts are allowed by hash", () => {
  const phone = pagePolicy("phone", "localhost:8787");
  const tv = pagePolicy("tv", "localhost:8787");
  for (const hash of [
    "sha256-to2CX9egzmczEQWrOXWLMY78nWgEmBhZUa5Z2LiZg5I=",
    "sha256-a4tS3lgLQp9Go3veEijH6YfwKQDKvOvzYyaBlapISBA=",
    "sha256-dUl4wFBMUwWe2FdLi2GJAOq7e0+1WPWvEBNhL+EZwvs=",
  ]) {
    assert.ok(phone.includes(`'${hash}'`));
    assert.ok(!tv.includes(hash));
  }
  assert.match(phone, /script-src 'self'/);
  assert.doesNotMatch(phone, /script-src[^;]*'unsafe-inline'/);
});
