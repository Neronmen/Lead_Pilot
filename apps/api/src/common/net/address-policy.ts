import { BlockList, isIP } from 'node:net';

/**
 * The one SSRF policy (server-side request forgery) for every outgoing connection the API makes
 * to an address it did not choose: company websites (enrichment, the address comes from a
 * stranger's form) and webhooks (an admin typed it). Without it, "http://169.254.169.254/" (a
 * cloud's metadata service) or our own database would be one form away.
 *
 * Only a public internet address passes. Everything else is refused: private, loopback,
 * link-local, documentation, multicast and reserved ranges, and IPv6 forms that carry an IPv4
 * address inside them (mapped, compatible, NAT64, 6to4, Teredo). One list for both callers, so a
 * range added for one is never missing for the other.
 */
const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, including the cloud metadata address
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 3], // multicast, reserved and broadcast (224.0.0.0 - 255.255.255.255)
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64: embeds an IPv4 address
  ['100::', 64], // discard-only
  ['2001::', 32], // Teredo: embeds an (obfuscated) IPv4 address
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4: embeds an IPv4 address
  ['fc00::', 7], // unique local (private)
  ['fe80::', 10], // link-local
  ['fec0::', 10], // old site-local
  ['ff00::', 8], // multicast
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv6');
}

/** An IPv6 address as 16 bytes, or null when it is not one. Handles "::" and a dotted IPv4 tail. */
function ipv6Bytes(address: string): number[] | null {
  let text = address.toLowerCase();
  const tail = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (tail) {
    const [a, b, c, d] = tail.slice(1).map(Number) as [number, number, number, number];
    text =
      text.slice(0, tail.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.flatMap((g) => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255]);
}

/** The IPv4 address an IPv6 one carries (mapped ::ffff:a.b.c.d or compatible ::a.b.c.d), if any. */
function embeddedIpv4(bytes: number[]): string | null {
  const zeros = (from: number, to: number) => bytes.slice(from, to).every((b) => b === 0);
  if (zeros(0, 10) && ((bytes[10] === 0xff && bytes[11] === 0xff) || zeros(10, 12))) {
    return bytes.slice(12, 16).join('.');
  }
  return null;
}

/** Sixteen bytes back to the full IPv6 text form BlockList reads. */
function ipv6Text(bytes: number[]): string {
  const groups: string[] = [];
  for (let i = 0; i < 16; i += 2) groups.push(((bytes[i]! << 8) | bytes[i + 1]!).toString(16));
  return groups.join(':');
}

/**
 * True only for an address on the public internet. Anything that is not an IP address (a name,
 * "0x7f.0.0.1", a URL) is false: the caller resolves names first and checks what DNS returned.
 * Brackets ("[::1]") and an IPv6 zone ("fe80::1%eth0") are understood.
 */
export function isPublicAddress(address: string): boolean {
  const text =
    address
      .trim()
      .replace(/^\[|\]$/g, '')
      .split('%')[0] ?? '';
  const family = isIP(text);
  if (family === 4) return !BLOCKED.check(text, 'ipv4');
  if (family !== 6) return false;
  const bytes = ipv6Bytes(text);
  if (!bytes) return false;
  const inner = embeddedIpv4(bytes);
  if (inner !== null) return isIP(inner) === 4 && !BLOCKED.check(inner, 'ipv4');
  return !BLOCKED.check(ipv6Text(bytes), 'ipv6');
}
