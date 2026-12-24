import test from "node:test";
import assert from "node:assert/strict";
import { isTrustedPeer, parseTrustedNetworks } from "./network";

test("IPv4 exact and CIDR matching includes prefix boundaries without string-prefix matches", () => {
  assert.equal(isTrustedPeer("192.168.1.10", parseTrustedNetworks("192.168.1.10")), true);
  assert.equal(isTrustedPeer("192.168.1.11", parseTrustedNetworks("192.168.1.10")), false);
  assert.equal(isTrustedPeer("192.168.1.255", parseTrustedNetworks("192.168.1.0/24")), true);
  assert.equal(isTrustedPeer("192.168.2.0", parseTrustedNetworks("192.168.1.0/24")), false);
  assert.equal(isTrustedPeer("203.0.113.45", parseTrustedNetworks("0.0.0.0/0")), true);
  assert.equal(isTrustedPeer("192.168.1.10", parseTrustedNetworks("192.168.1.10/32")), true);
});

test("IPv6 exact and CIDR matching normalizes equivalent representations and prefix edges", () => {
  assert.equal(isTrustedPeer("2001:0db8:0:0:0:0:0:1", parseTrustedNetworks("2001:db8::1")), true);
  assert.equal(isTrustedPeer("2001:db8::2", parseTrustedNetworks("2001:db8::1")), false);
  assert.equal(isTrustedPeer("2001:db8:abcd::1", parseTrustedNetworks("2001:db8::/32")), true);
  assert.equal(isTrustedPeer("2001:db9::1", parseTrustedNetworks("2001:db8::/32")), false);
  assert.equal(isTrustedPeer("2001:db8::1", parseTrustedNetworks("::/0")), true);
  assert.equal(isTrustedPeer("2001:db8::1", parseTrustedNetworks("2001:db8::1/128")), true);
});

test("IPv4-mapped IPv6 peers match equivalent IPv4 and mapped IPv6 ranges", () => {
  assert.equal(isTrustedPeer("::ffff:192.168.1.10", parseTrustedNetworks("192.168.1.10")), true);
  assert.equal(isTrustedPeer("::ffff:192.168.1.10", parseTrustedNetworks("192.168.1.0/24")), true);
  assert.equal(isTrustedPeer("192.168.1.200", parseTrustedNetworks("::ffff:192.168.1.0/120")), true);
  assert.equal(isTrustedPeer("192.168.2.1", parseTrustedNetworks("::ffff:192.168.1.0/120")), false);
});

test("empty allowlist denies all; malformed addresses and prefixes fail configuration", () => {
  assert.deepEqual(parseTrustedNetworks(""), []);
  assert.equal(isTrustedPeer("127.0.0.1", parseTrustedNetworks()), false);
  assert.equal(isTrustedPeer("not-an-ip", parseTrustedNetworks("0.0.0.0/0")), false);
  for (const value of ["10.0.0.0/33", "2001:db8::/129", "bad-address", "10.0.0.1/24/extra", "10.0.0.0/", "10.0.0.0/24,,192.168.0.0/16"])
    assert.throws(() => parseTrustedNetworks(value), /Invalid template write CIDR/);
});
