/**
 * Strict IPv4 and IPv6 address parsing for the network pages. Pure, so
 * scripts/check-requested1.mjs can load it. Errors carry messages fit for a Field.
 */

/** "192.0.2.1" → 3221225985. Four decimal numbers from 0 to 255. */
export function parseIpv4(text: string): number {
  const parts = text.trim().split('.');
  if (parts.length !== 4) throw new Error('An IPv4 address has four numbers separated by dots, for example 192.0.2.1.');
  return parts.reduce((acc, p) => {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new Error(`"${p}" is not a number from 0 to 255.`);
    return ((acc << 8) | Number(p)) >>> 0;
  }, 0);
}

export const formatIpv4 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

/**
 * Any RFC 4291 text form → a 128-bit BigInt: full, "::"-compressed, or with a
 * trailing dotted IPv4 part such as ::ffff:192.0.2.1. Zone ids are refused.
 */
export function parseIpv6(text: string): bigint {
  const s = text.trim();
  if (!s) throw new Error('Enter an IPv6 address.');
  if (s.includes('%')) throw new Error('Zone ids such as %eth0 only mean something on one machine, so they are not accepted here. Remove the part from % onwards.');
  if (!/^[0-9a-fA-F:.]+$/.test(s)) throw new Error('An IPv6 address uses only hex digits (0–9, a–f), colons and, for an embedded IPv4 part, dots.');
  if (!s.includes(':')) throw new Error('An IPv6 address has groups separated by colons, for example 2001:db8::1.');

  const halves = s.split('::');
  if (halves.length > 2) throw new Error('"::" can appear only once in an address.');
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const last = halves.length === 2 ? tail : head;

  let v4: number | null = null;
  if (last.length && last[last.length - 1].includes('.')) v4 = parseIpv4(last.pop()!);

  for (const g of [...head, ...tail]) {
    if (g === '') throw new Error('The address has an empty group. Use "::" for a run of zero groups, once.');
    if (!/^[0-9a-f]{1,4}$/i.test(g)) throw new Error(`"${g}" is not a group of one to four hex digits.`);
  }

  const explicit = head.length + tail.length + (v4 === null ? 0 : 2);
  if (halves.length === 2 && explicit > 7) throw new Error('Too many groups: with "::" an address can have at most seven others.');
  if (halves.length === 1 && explicit !== 8)
    throw new Error(`An IPv6 address has eight groups of hex digits and this one has ${explicit}. Use "::" to stand for a run of zero groups.`);

  const words = [...head, ...Array<string>(8 - explicit).fill('0'), ...tail].map((g) => BigInt(`0x${g}`));
  let n = words.reduce((acc, w) => (acc << 16n) | w, 0n);
  if (v4 !== null) n = (n << 32n) | BigInt(v4);
  return n;
}

/* ---- IPv4 blocks: splitting and range conversion (scripts/check-inspectors.mjs) ---- */

/** Netmask for a prefix length as an unsigned number. `<<` by 32 is a no-op in JS, so /0 is a special case. */
export const ipv4Mask = (prefix: number) => (prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0);

/** Addresses in a block of this prefix length. A power, not a shift, so /0 gives 4,294,967,296. */
export const ipv4BlockSize = (prefix: number) => 2 ** (32 - prefix);

export interface Ipv4Block {
  network: number;
  prefix: number;
}

/** "10.0.5.9/16" → { network: 10.0.0.0, prefix: 16, aligned: false }. A bare address is a /32. */
export function parseIpv4Cidr(text: string): Ipv4Block & { aligned: boolean } {
  const s = text.trim();
  if (!s) throw new Error('Enter an IPv4 block such as 10.0.0.0/16.');
  if (s.includes(':')) throw new Error('Only IPv4 is supported here. Use the IPv6 subnet calculator for IPv6.');
  const [ipText, prefixText, extra] = s.split('/');
  if (extra !== undefined) throw new Error('Use one slash: address/prefix, for example 10.0.0.0/16.');
  const ip = parseIpv4(ipText);
  if (prefixText !== undefined && (!/^\d{1,2}$/.test(prefixText) || Number(prefixText) > 32)) throw new Error('The prefix length is a number from 0 to 32.');
  const prefix = prefixText === undefined ? 32 : Number(prefixText);
  const network = (ip & ipv4Mask(prefix)) >>> 0;
  return { network, prefix, aligned: network === ip };
}

export interface Ipv4Subnet {
  cidr: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  usable: number;
  total: number;
}

/** Every address a subnet list shows. RFC 3021: both addresses of a /31 are usable; a /32 is one host. */
export function ipv4Subnet({ network, prefix }: Ipv4Block): Ipv4Subnet {
  const total = ipv4BlockSize(prefix);
  const broadcast = network + total - 1;
  const pointToPoint = prefix >= 31;
  return {
    cidr: `${formatIpv4(network)}/${prefix}`,
    network: formatIpv4(network),
    broadcast: formatIpv4(broadcast),
    firstHost: formatIpv4(pointToPoint ? network : network + 1),
    lastHost: formatIpv4(pointToPoint ? broadcast : broadcast - 1),
    usable: pointToPoint ? total : total - 2,
    total,
  };
}

/** Equal subnets of `newPrefix` inside a block: the true count, and the first `limit` of them. */
export function splitIpv4(block: Ipv4Block, newPrefix: number, limit = 1024): { total: number; subnets: Ipv4Subnet[] } {
  if (!Number.isInteger(newPrefix) || newPrefix > 32) throw new Error('The new prefix length is a number up to 32.');
  if (newPrefix < block.prefix) throw new Error(`A /${block.prefix} cannot be split into larger /${newPrefix} blocks. Use a prefix from ${block.prefix} to 32.`);
  const total = 2 ** (newPrefix - block.prefix);
  const size = ipv4BlockSize(newPrefix);
  const subnets = Array.from({ length: Math.min(total, limit) }, (_, i) => ipv4Subnet({ network: block.network + i * size, prefix: newPrefix }));
  return { total, subnets };
}

/** The prefix that gives at least `count` equal subnets: the count is rounded up to a power of two. */
export function prefixForSubnetCount(prefix: number, count: number): number {
  if (!Number.isInteger(count) || count < 1) throw new Error('Enter a whole number of subnets, 1 or more.');
  const newPrefix = prefix + Math.ceil(Math.log2(count));
  if (newPrefix > 32) throw new Error(`A /${prefix} holds ${ipv4BlockSize(prefix).toLocaleString('en-GB')} addresses, so it cannot be split into ${count.toLocaleString('en-GB')} subnets. Ask for fewer.`);
  return newPrefix;
}

/** The fewest CIDR blocks that cover start to end inclusive and nothing else. Plain number arithmetic, so nothing goes negative. */
export function ipv4RangeToCidrs(start: number, end: number): Ipv4Block[] {
  if (end < start) throw new Error(`The end address ${formatIpv4(end)} is below the start address ${formatIpv4(start)}. Swap them.`);
  const blocks: Ipv4Block[] = [];
  let at = start;
  while (at <= end) {
    // The largest block that starts on `at` (its lowest set bit), halved until it fits what is left.
    let size = at === 0 ? 2 ** 32 : (at & -at) >>> 0;
    while (size > end - at + 1) size /= 2;
    blocks.push({ network: at, prefix: 32 - Math.log2(size) });
    at += size;
  }
  return blocks;
}

/** "192.168.0.1 - 192.168.0.254" (hyphen, dash, comma, "to" or a space between) → both ends. One address is a range of one. */
export function parseIpv4Range(text: string): { start: number; end: number } {
  const parts = text.trim().split(/\s*[-–—,]\s*|\s+to\s+|\s+/i);
  if (parts.length > 2) throw new Error('Write a range as two addresses, for example 192.168.0.1 - 192.168.0.254.');
  if (parts.some((p) => p.includes('/'))) throw new Error('That is CIDR notation, not a range. Switch to "CIDR to range" to expand it.');
  const start = parseIpv4(parts[0]);
  const end = parts.length === 2 ? parseIpv4(parts[1]) : start;
  if (end < start) throw new Error(`The end address ${formatIpv4(end)} is below the start address ${formatIpv4(start)}. Swap them.`);
  return { start, end };
}
