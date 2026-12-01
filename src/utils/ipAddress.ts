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
