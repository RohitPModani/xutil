import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, TwoPane } from '../../ui';
import { formatIpv4, parseIpv6 } from '../../utils/ipAddress';

/* ---- Logic (pure; exercised by scripts/check-requested1.mjs) ----------- */

const ALL_ONES = (1n << 128n) - 1n;
const maskFor = (prefix: number) => (prefix === 0 ? 0n : (ALL_ONES << BigInt(128 - prefix)) & ALL_ONES);
const groupsOf = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - i * 16)) & 0xffffn));
const hex32 = (n: bigint) => n.toString(16).padStart(32, '0');

/** Eight four-digit groups: 2001:0db8:0000:…. */
const expandIpv6 = (n: bigint) => hex32(n).match(/.{4}/g)!.join(':');

/**
 * RFC 5952 text: lower case, no leading zeros, the longest run of two or more
 * zero groups as "::" (the first one on a tie), and IPv4-mapped addresses in
 * mixed notation (§5).
 */
function compressIpv6(n: bigint): string {
  if (n >> 32n === 0xffffn) return `::ffff:${formatIpv4(Number(n & 0xffffffffn))}`;
  const g = groupsOf(n);
  let best = -1;
  let bestLen = 1;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen) [best, bestLen] = [i, j - i];
    i = j;
  }
  const hex = g.map((w) => w.toString(16));
  if (best < 0) return hex.join(':');
  return `${hex.slice(0, best).join(':')}::${hex.slice(best + bestLen).join(':')}`;
}

/** "2001:db8::1/48" → address and prefix. A bare address is /128. */
function parseIpv6Cidr(text: string): { address: bigint; prefix: number } {
  const [addr, prefixText, extra] = text.trim().split('/');
  if (extra !== undefined) throw new Error('Use one slash: address/prefix.');
  if (prefixText !== undefined && (!/^\d{1,3}$/.test(prefixText) || Number(prefixText) > 128)) throw new Error('The prefix length is a number from 0 to 128.');
  return { address: parseIpv6(addr), prefix: prefixText === undefined ? 128 : Number(prefixText) };
}

const nibbles = (n: bigint, count: number) => hex32(n).slice(0, count).split('').reverse().join('.');

/** The PTR name for one address (RFC 3596 §2.5). */
const ptrName = (n: bigint) => `${nibbles(n, 32)}.ip6.arpa`;

/**
 * The reverse zones that cover a prefix. Zones split on 4-bit boundaries, so a
 * /62 needs four /64-style zones and a /48 needs one.
 */
function reverseZones(network: bigint, prefix: number): string[] {
  const depth = Math.ceil(prefix / 4);
  const spare = depth * 4 - prefix;
  return Array.from({ length: 2 ** spare }, (_, i) => {
    const n = network + (BigInt(i) << BigInt(128 - depth * 4));
    return depth ? `${nibbles(n, depth)}.ip6.arpa` : 'ip6.arpa';
  });
}

const MULTICAST_SCOPES: Record<number, string> = {
  1: 'interface-local',
  2: 'link-local',
  3: 'realm-local',
  4: 'admin-local',
  5: 'site-local',
  8: 'organisation-local',
  14: 'global',
};

// Most specific first: the first match wins. RFC 4291 and the IANA special-purpose registry.
const SPECIAL: [string, string][] = [
  ['::/128', 'Unspecified address (RFC 4291)'],
  ['::1/128', 'Loopback (RFC 4291)'],
  ['::ffff:0:0/96', 'IPv4-mapped (RFC 4291)'],
  ['::/96', 'IPv4-compatible, deprecated (RFC 4291)'],
  ['64:ff9b::/96', 'IPv4/IPv6 translation (RFC 6052)'],
  ['100::/64', 'Discard-only (RFC 6666)'],
  ['2001:db8::/32', 'Documentation (RFC 3849)'],
  ['2001::/32', 'Teredo (RFC 4380)'],
  ['2002::/16', '6to4 (RFC 3056)'],
  ['3fff::/20', 'Documentation (RFC 9637)'],
  ['2000::/3', 'Global unicast'],
  ['fc00::/7', 'Unique local (RFC 4193)'],
  ['fe80::/10', 'Link-local unicast (RFC 4291)'],
  ['fec0::/10', 'Site-local, deprecated (RFC 3879)'],
];
const SPECIAL_RANGES = SPECIAL.map(([cidr, label]) => ({ ...parseIpv6Cidr(cidr), label }));

function addressType(n: bigint): string {
  if (n >> 120n === 0xffn) {
    const scope = MULTICAST_SCOPES[Number((n >> 112n) & 0xfn)];
    return `Multicast${scope ? `, ${scope} scope` : ''} (RFC 4291)`;
  }
  const hit = SPECIAL_RANGES.find((r) => (n & maskFor(r.prefix)) === r.address);
  return hit ? hit.label : 'Reserved by the IETF (not assigned)';
}

/** The IPv4 address carried inside mapped, translated and 6to4 addresses. Empty when there is none. */
function embeddedIpv4(n: bigint): string {
  const low32 = formatIpv4(Number(n & 0xffffffffn));
  if (n >> 32n === 0xffffn) return low32;
  if (n >> 32n === 0x64ff9bn << 64n) return low32;
  if (n >> 112n === 0x2002n) return formatIpv4(Number((n >> 80n) & 0xffffffffn));
  return '';
}

interface Ipv6Info {
  compressed: string;
  expanded: string;
  prefix: number;
  network: bigint;
  last: bigint;
  count: bigint;
  type: string;
  ipv4: string;
  ptr: string;
  zones: string[];
}

function ipv6Info(text: string): Ipv6Info {
  const { address, prefix } = parseIpv6Cidr(text);
  const network = address & maskFor(prefix);
  return {
    compressed: compressIpv6(address),
    expanded: expandIpv6(address),
    prefix,
    network,
    last: network | (ALL_ONES ^ maskFor(prefix)),
    count: 1n << BigInt(128 - prefix),
    type: addressType(address),
    ipv4: embeddedIpv4(address),
    ptr: ptrName(address),
    zones: reverseZones(network, prefix),
  };
}

/** The first `limit` subnets of length `newPrefix` inside network/prefix, and how many there are in all. */
function splitSubnets(network: bigint, prefix: number, newPrefix: number, limit: number): { total: bigint; subnets: string[] } {
  if (newPrefix < prefix || newPrefix > 128) throw new Error(`The subnet prefix must be from ${prefix} to 128.`);
  const total = 1n << BigInt(newPrefix - prefix);
  const step = 1n << BigInt(128 - newPrefix);
  const shown = total < BigInt(limit) ? Number(total) : limit;
  return { total, subnets: Array.from({ length: shown }, (_, i) => `${compressIpv6(network + BigInt(i) * step)}/${newPrefix}`) };
}

/* ---- Page -------------------------------------------------------------- */

const SUBNET_LIMIT = 256;
const big = (n: bigint) => n.toLocaleString();

export default function Ipv6Calculator() {
  const [input, setInput] = useState('2001:db8:abcd::/48');
  const [subnetText, setSubnetText] = useState('64');

  const result = useMemo(() => {
    if (!input.trim()) return null;
    try {
      return { info: ipv6Info(input), error: '' };
    } catch (e) {
      return { info: null, error: (e as Error).message };
    }
  }, [input]);
  const info = result?.info ?? null;

  const split = useMemo(() => {
    if (!info || !subnetText.trim()) return null;
    if (!/^\d{1,3}$/.test(subnetText.trim())) return { error: 'Enter a prefix length, for example 64.' };
    try {
      return splitSubnets(info.network, info.prefix, Number(subnetText), SUBNET_LIMIT);
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [info, subnetText]);

  const rows = info
    ? [
        { label: 'Address', value: info.compressed },
        { label: 'Expanded', value: info.expanded },
        { label: 'Network', value: `${compressIpv6(info.network)}/${info.prefix}` },
        { label: 'First address', value: compressIpv6(info.network) },
        { label: 'Last address', value: compressIpv6(info.last) },
        { label: 'Addresses', value: `${big(info.count)} (2^${128 - info.prefix})`, copy: info.count.toString() },
        { label: 'Address type', value: info.type, mono: false },
        ...(info.ipv4 ? [{ label: 'Embedded IPv4', value: info.ipv4 }] : []),
        { label: 'PTR name', value: info.ptr },
        { label: info.zones.length > 1 ? `Reverse zones (${info.zones.length})` : 'Reverse zone', value: info.zones.join('\n'), copy: info.zones.join('\n') },
      ]
    : [];

  const subnetList = split && 'subnets' in split ? split : null;
  const subnetError = split && 'error' in split ? split.error : '';

  return (
    <ToolPage id="ipv6_calc">
      <Panel title="Network" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <Field label="IPv6 address / prefix" htmlFor="ipv6-input" hint="Compressed, full or with an IPv4 tail such as ::ffff:192.0.2.1. A bare address is read as /128." error={result?.error || undefined}>
            <Input id="ipv6-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="2001:db8:abcd::/48" maxLength={60} autoComplete="off" spellCheck={false} autoFocus />
          </Field>
          <Output label="Result" copyText={rows.map((r) => `${r.label}: ${r.copy ?? r.value}`).join('\n')}>
            <div className="flex min-h-[21rem] flex-col justify-center">
              {rows.length > 0 ? <KeyValueList items={rows} className="[&_dd]:whitespace-pre-line" /> : <EmptyState>{result?.error ? 'Fix the address to see the result' : 'Enter an address with a prefix length'}</EmptyState>}
            </div>
          </Output>
        </TwoPane>
      </Panel>

      <Panel title="Subnets">
        <TwoPane>
          <Field
            label="Split into subnets of prefix"
            htmlFor="ipv6-subnet"
            hint={info ? `From ${info.prefix} to 128. A /64 is the usual size for one LAN.` : 'Enter a network above first.'}
            error={subnetError || undefined}
          >
            <Input id="ipv6-subnet" inputMode="numeric" value={subnetText} onChange={(e) => setSubnetText(e.target.value)} placeholder="64" maxLength={3} autoComplete="off" disabled={!info} />
          </Field>
          <div className="min-w-0 space-y-1.5">
            <Output
              label="Subnets"
              value={subnetList ? subnetList.subnets.join('\n') : ''}
              placeholder="Subnets appear here"
              rows={10}
              wrap={false}
              fileName="ipv6-subnets.txt"
            />
            <p className="min-h-4 text-xs text-muted" aria-live="polite">
              {subnetList &&
                (subnetList.total > BigInt(SUBNET_LIMIT)
                  ? `Showing the first ${SUBNET_LIMIT.toLocaleString()} of ${big(subnetList.total)} subnets (2^${Number(subnetText) - (info?.prefix ?? 0)}).`
                  : `${big(subnetList.total)} ${subnetList.total === 1n ? 'subnet' : 'subnets'}.`)}
            </p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
