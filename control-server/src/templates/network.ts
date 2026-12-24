import ipaddr from "ipaddr.js";

type Address = ipaddr.IPv4 | ipaddr.IPv6;
type Network = { address: Address; prefix: number };
function isIPv4(address: Address): address is ipaddr.IPv4 { return address.kind() === "ipv4"; }

function parseRule(rule: string): Network {
  if (!rule || rule.includes("%")) throw new Error(`Invalid template write CIDR: ${rule || "(empty entry)"}`);
  try {
    if (rule.includes("/")) {
      const [address, prefix] = ipaddr.parseCIDR(rule);
      return { address, prefix };
    }
    const address = ipaddr.parse(rule);
    return { address, prefix: address.kind() === "ipv4" ? 32 : 128 };
  } catch {
    throw new Error(`Invalid template write CIDR: ${rule}`);
  }
}

export function parseTrustedNetworks(raw?: string): Network[] {
  if (raw === undefined || raw.trim() === "") return [];
  return raw.split(",").map((part) => parseRule(part.trim()));
}

function asMapped(address: ipaddr.IPv4): ipaddr.IPv6 {
  return address.toIPv4MappedAddress();
}

function match(address: Address, network: Network): boolean {
  let peer = address;
  let base = network.address;
  let prefix = network.prefix;

  if (!isIPv4(base) && base.isIPv4MappedAddress() && prefix >= 96) {
    base = base.toIPv4Address();
    prefix -= 96;
    if (!isIPv4(peer)) {
      if (peer.isIPv4MappedAddress()) peer = peer.toIPv4Address();
      else return false;
    }
  } else if (isIPv4(base) && !isIPv4(peer) && peer.isIPv4MappedAddress()) {
    peer = peer.toIPv4Address();
  } else if (!isIPv4(base) && isIPv4(peer)) {
    peer = asMapped(peer);
  }

  if (isIPv4(peer) && isIPv4(base)) return peer.match(base, prefix);
  if (!isIPv4(peer) && !isIPv4(base)) return peer.match(base, prefix);
  return false;
}

export function isTrustedPeer(peerAddress: string | undefined, networks: readonly Network[]): boolean {
  if (!peerAddress) return false;
  let address: Address;
  try {
    if (peerAddress.includes("%")) return false;
    address = ipaddr.parse(peerAddress);
  } catch {
    return false;
  }
  return networks.some((network) => match(address, network));
}
