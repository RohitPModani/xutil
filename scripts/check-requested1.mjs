// Checks for the IPv6 subnet calculator, WireGuard config generator, SPF & DMARC generator
// and RAID calculator. Expected values come from the RFC examples cited next to them, from
// node:crypto (OpenSSL) for X25519, or are worked by hand; none is produced by the code under test.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const transpile = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const utilSrc = (file) => readFileSync(file, 'utf8').replace(/^export /gm, '');
const NOBLE = `import { x25519 } from ${JSON.stringify(pathToFileURL('node_modules/@noble/curves/ed25519.js').href)};\n`;

/** Pure helpers from a page: the code between the Logic and Page banners, with the utils it imports in scope. */
async function load(file, names, { utils = [], noble = false } = {}) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('/* ---- Logic');
  const end = src.indexOf('/* ---- Page');
  if (start < 0 || end < start) throw new Error(`${file}: Logic / Page banners not found`);
  const body = utils.map(utilSrc).join('\n') + src.slice(start, end) + `\nexport { ${names.join(', ')} };`;
  return import('data:text/javascript,' + encodeURIComponent((noble ? NOBLE : '') + transpile(body)));
}

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  const norm = (v) => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x));
  if (norm(got) !== norm(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', norm(got), '\n  want', norm(want));
  }
};
const throws = (name, fn, re) => {
  total++;
  try {
    const got = fn();
    bad++;
    console.log('FAIL', name, 'got', JSON.stringify(got, (_, x) => (typeof x === 'bigint' ? `${x}n` : x)), 'want an error');
  } catch (e) {
    if (re && !re.test(e.message)) {
      bad++;
      console.log('FAIL', name, 'error', JSON.stringify(e.message), 'did not match', re);
    }
  }
};

/* ---- IPv6 ---------------------------------------------------------------- */
{
  const { parseIpv6, compressIpv6, expandIpv6, ipv6Info, splitSubnets, ptrName, reverseZones, addressType } = await load(
    'src/pages/Reference/Ipv6Calculator.tsx',
    ['parseIpv6', 'compressIpv6', 'expandIpv6', 'ipv6Info', 'splitSubnets', 'ptrName', 'reverseZones', 'addressType'],
    { utils: ['src/utils/ipAddress.ts'] }
  );
  const c = (s) => compressIpv6(parseIpv6(s));

  // RFC 5952 §4.
  eq('5952 4.1 leading zeros', c('2001:0db8:0000:0000:0000:0000:0002:0001'), '2001:db8::2:1');
  eq('5952 4.2.1 shortest', c('2001:db8:0:0:0:0:2:1'), '2001:db8::2:1');
  eq('5952 4.2.2 single zero group kept', c('2001:db8:0:1:1:1:1:1'), '2001:db8:0:1:1:1:1:1');
  eq('5952 4.2.3 longest run', c('2001:0:0:1:0:0:0:1'), '2001:0:0:1::1');
  eq('5952 4.2.3 first run on a tie', c('2001:db8:0:0:1:0:0:1'), '2001:db8::1:0:0:1');
  eq('5952 4.3 lower case', c('2001:DB8::1'), '2001:db8::1');
  eq('5952 5 IPv4-mapped mixed', c('::ffff:c000:0201'), '::ffff:192.0.2.1');
  eq('mapped round trip', c('::ffff:192.0.2.1'), '::ffff:192.0.2.1');
  eq('unspecified', c('0:0:0:0:0:0:0:0'), '::');
  eq('loopback', c('0:0:0:0:0:0:0:1'), '::1');
  eq('trailing run', c('1:0:0:0:0:0:0:0'), '1::');
  eq(':: for one leading group is fine to read', c('::2:3:4:5:6:7:8'), '0:2:3:4:5:6:7:8');
  eq('expanded', expandIpv6(parseIpv6('2001:db8::1')), '2001:0db8:0000:0000:0000:0000:0000:0001');
  eq('embedded IPv4 value', parseIpv6('::ffff:192.0.2.1'), 0xffffc0000201n);

  throws('zone id', () => parseIpv6('fe80::1%eth0'), /Zone ids/);
  throws('two ::', () => parseIpv6('1::2::3'), /only once/);
  throws('seven groups', () => parseIpv6('1:2:3:4:5:6:7'), /eight groups/);
  throws('nine groups', () => parseIpv6('1:2:3:4:5:6:7:8:9'), /eight groups/);
  throws(':: with eight others', () => parseIpv6('1:2:3:4:5:6:7::8'), /at most seven/);
  throws('five hex digits', () => parseIpv6('12345::'), /one to four hex/);
  throws('bad IPv4 tail', () => parseIpv6('::ffff:256.0.0.1'), /0 to 255/);
  throws('stray colon', () => parseIpv6(':1:2:3:4:5:6:7'), /empty group/);
  throws('prefix 129', () => ipv6Info('2001:db8::/129'), /0 to 128/);

  // RFC 4291 §2.4 and the IANA special-purpose registry.
  const type = (s) => addressType(parseIpv6(s));
  eq('type ::', type('::'), 'Unspecified address (RFC 4291)');
  eq('type ::1', type('::1'), 'Loopback (RFC 4291)');
  eq('type fe80::1', type('fe80::1'), 'Link-local unicast (RFC 4291)');
  eq('type febf::1', type('febf::1'), 'Link-local unicast (RFC 4291)');
  eq('type fd00::1', type('fd12:3456::1'), 'Unique local (RFC 4193)');
  eq('type fc00::', type('fc00::'), 'Unique local (RFC 4193)');
  eq('type ff02::1', type('ff02::1'), 'Multicast, link-local scope (RFC 4291)');
  eq('type ff0e::1', type('ff0e::1'), 'Multicast, global scope (RFC 4291)');
  eq('type ff05::2', type('ff05::2'), 'Multicast, site-local scope (RFC 4291)');
  eq('type 2001:db8', type('2001:db8:ffff::1'), 'Documentation (RFC 3849)');
  eq('type 3fff::', type('3fff:fff::1'), 'Documentation (RFC 9637)');
  eq('type 2606:4700::', type('2606:4700::1111'), 'Global unicast');
  eq('type mapped', type('::ffff:10.0.0.1'), 'IPv4-mapped (RFC 4291)');
  eq('type 6to4', type('2002:c000:204::1'), '6to4 (RFC 3056)');
  eq('type teredo', type('2001:0:4136:e378::1'), 'Teredo (RFC 4380)');
  eq('type 4000::', type('4000::1'), 'Reserved by the IETF (not assigned)');

  // RFC 3596 §2.5 example (the RFC writes IP6.ARPA in capitals; DNS is case-insensitive).
  eq('ip6.arpa RFC 3596', ptrName(parseIpv6('4321:0:1:2:3:4:567:89ab')), 'b.a.9.8.7.6.5.0.4.0.0.0.3.0.0.0.2.0.0.0.1.0.0.0.0.0.0.0.1.2.3.4.ip6.arpa');
  eq('reverse zone /32', reverseZones(parseIpv6('2001:db8::'), 32), ['8.b.d.0.1.0.0.2.ip6.arpa']);
  eq('reverse zones /31', reverseZones(parseIpv6('2001:db8::'), 31), ['8.b.d.0.1.0.0.2.ip6.arpa', '9.b.d.0.1.0.0.2.ip6.arpa']);
  eq('reverse zones /62', reverseZones(parseIpv6('2001:db8:0:4::'), 62).length, 4);
  eq('reverse zone /0', reverseZones(0n, 0), ['ip6.arpa']);

  const info = ipv6Info('2001:db8:abcd:12::1/56');
  eq('network /56', compressIpv6(info.network), '2001:db8:abcd::');
  eq('last /56', compressIpv6(info.last), '2001:db8:abcd:ff:ffff:ffff:ffff:ffff');
  eq('count /56 = 2^72', info.count, 4722366482869645213696n);
  eq('count /64 = 2^64', ipv6Info('2001:db8::/64').count, 18446744073709551616n);
  eq('bare address is /128', [ipv6Info('2001:db8::5').prefix, ipv6Info('2001:db8::5').count], [128, 1n]);
  eq('6to4 embedded IPv4', ipv6Info('2002:c000:204::1').ipv4, '192.0.2.4');
  eq('RFC 6052 embedded IPv4', ipv6Info('64:ff9b::192.0.2.33').ipv4, '192.0.2.33');
  eq('no embedded IPv4', ipv6Info('2001:db8::1').ipv4, '');

  const s = splitSubnets(parseIpv6('2001:db8:abcd::'), 48, 64, 256);
  eq('/48 has 65,536 /64s', s.total, 65536n);
  eq('first /64s', s.subnets.slice(0, 3), ['2001:db8:abcd::/64', '2001:db8:abcd:1::/64', '2001:db8:abcd:2::/64']);
  eq('list capped', s.subnets.length, 256);
  eq('256th /64', s.subnets[255], '2001:db8:abcd:ff::/64');
  eq('/56 into /60', splitSubnets(parseIpv6('2001:db8:0:100::'), 56, 60, 256), { total: 16n, subnets: Array.from({ length: 16 }, (_, i) => `2001:db8:0:1${i.toString(16)}0::/60`) });
  eq('same prefix', splitSubnets(parseIpv6('2001:db8::'), 64, 64, 256).total, 1n);
  throws('shorter prefix', () => splitSubnets(parseIpv6('2001:db8::'), 48, 40, 256), /48 to 128/);
}

/* ---- WireGuard ------------------------------------------------------------ */
{
  const { publicKeyFor, newPrivateKey, newPresharedKey, planAddresses, endpointFor, buildWireguard, decodeKey } = await load(
    'src/pages/Reference/WireguardConfig.tsx',
    ['publicKeyFor', 'newPrivateKey', 'newPresharedKey', 'planAddresses', 'endpointFor', 'buildWireguard', 'decodeKey'],
    { utils: ['src/utils/ipAddress.ts', 'src/utils/text.ts'], noble: true }
  );
  const b64 = (hex) => Buffer.from(hex, 'hex').toString('base64');
  // OpenSSL's X25519, as `wg pubkey` computes it: PKCS#8 wrapper for a raw X25519 private key.
  const opensslPub = (privB64) => {
    const der = Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), Buffer.from(privB64, 'base64')]);
    return createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })).export({ format: 'jwk' }).x.replace(/-/g, '+').replace(/_/g, '/') + '=';
  };

  const rfcA = b64('a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4');
  eq('RFC 7748 §5.2 scalar → public matches OpenSSL', publicKeyFor(rfcA), opensslPub(rfcA));
  eq('RFC 7748 §5.2 scalar → public', publicKeyFor(rfcA), 'HJ/Yj0VgbZMqgMcYJK4VHRXXPnfeOOjgAIUuYU+ucBk=');
  eq('RFC 7748 §6.1 Alice', publicKeyFor(b64('77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a')), b64('8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a'));
  eq('RFC 7748 §6.1 Bob', publicKeyFor(b64('5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb')), b64('de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f'));
  for (let i = 0; i < 5; i++) {
    const k = newPrivateKey();
    const bytes = Buffer.from(k, 'base64');
    eq(`generated key ${i} is clamped 32 bytes`, [k.length, bytes.length, bytes[0] & 7, bytes[31] & 0xc0], [44, 32, 0, 0x40]);
    eq(`generated key ${i} public matches OpenSSL`, publicKeyFor(k), opensslPub(k));
  }
  eq('preshared key', [newPresharedKey().length, Buffer.from(newPresharedKey(), 'base64').length], [44, 32]);
  throws('short key', () => decodeKey('abc='), /44 Base64/);
  throws('hex key', () => publicKeyFor('a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4'), /44 Base64/);

  eq('plan /24', planAddresses('10.0.0.1/24', 3), { server: '10.0.0.1/24', network: '10.0.0.0/24', peers: ['10.0.0.2/32', '10.0.0.3/32', '10.0.0.4/32'] });
  eq('plan skips the server', planAddresses('10.0.0.5/29', 5).peers, ['10.0.0.1/32', '10.0.0.2/32', '10.0.0.3/32', '10.0.0.4/32', '10.0.0.6/32']);
  throws('plan /29 is full', () => planAddresses('10.0.0.5/29', 6), /room for 5 peers/);
  throws('plan network address', () => planAddresses('10.0.0.0/24', 1), /network address/);
  throws('plan broadcast address', () => planAddresses('10.0.0.255/24', 1), /broadcast address/);
  throws('plan /31', () => planAddresses('10.0.0.1/31', 1), /0 to 30/);
  eq('endpoint host', endpointFor('vpn.example.com', 51820), 'vpn.example.com:51820');
  eq('endpoint IPv6 in brackets', endpointFor('2001:db8::1', 51820), '[2001:db8::1]:51820');
  throws('endpoint with scheme', () => endpointFor('https://vpn.example.com', 51820), /host name/);

  const fixed = (hex) => {
    const privateKey = b64(hex.repeat(32));
    return { privateKey, publicKey: publicKeyFor(privateKey), presharedKey: b64('ee'.repeat(32)) };
  };
  const server = fixed('a0');
  const peers = [fixed('b0'), fixed('c0')];
  const settings = { endpoint: 'vpn.example.com', port: '51820', address: '10.8.0.1/24', peers: '2', allowedMode: 'full', allowedCustom: '', dns: '1.1.1.1, 9.9.9.9', keepalive: '25', presharedKeys: true };
  const out = buildWireguard(settings, server, peers);
  eq('server config', out.server, [
    '[Interface]', 'Address = 10.8.0.1/24', 'ListenPort = 51820', `PrivateKey = ${server.privateKey}`, '',
    '[Peer]', '# Peer 1', `PublicKey = ${peers[0].publicKey}`, `PresharedKey = ${peers[0].presharedKey}`, 'AllowedIPs = 10.8.0.2/32', '',
    '[Peer]', '# Peer 2', `PublicKey = ${peers[1].publicKey}`, `PresharedKey = ${peers[1].presharedKey}`, 'AllowedIPs = 10.8.0.3/32', '',
  ].join('\n'));
  eq('peer 2 config', out.peers[1], [
    '[Interface]', `PrivateKey = ${peers[1].privateKey}`, 'Address = 10.8.0.3/32', 'DNS = 1.1.1.1, 9.9.9.9', '',
    '[Peer]', `PublicKey = ${server.publicKey}`, `PresharedKey = ${peers[1].presharedKey}`, 'Endpoint = vpn.example.com:51820', 'AllowedIPs = 0.0.0.0/0, ::/0', 'PersistentKeepalive = 25', '',
  ].join('\n'));

  // Well formed: sections and Key = value lines only, keys from wg(8)/wg-quick(8), keys that pair up.
  const KNOWN = { Interface: ['PrivateKey', 'ListenPort', 'Address', 'DNS'], Peer: ['PublicKey', 'PresharedKey', 'AllowedIPs', 'Endpoint', 'PersistentKeepalive'] };
  for (const [name, text] of [['server', out.server], ['peer 1', out.peers[0]], ['peer 2', out.peers[1]]]) {
    let section = '';
    const problems = [];
    for (const line of text.trimEnd().split('\n')) {
      const head = /^\[(Interface|Peer)\]$/.exec(line);
      if (head) section = head[1];
      else if (line && !line.startsWith('#')) {
        const m = /^(\w+) = (\S.*)$/.exec(line);
        if (!m || !KNOWN[section]?.includes(m[1])) problems.push(line);
      }
    }
    eq(`${name} config is well formed`, problems, []);
  }
  eq('peer [Peer] key is the server public key', out.peers[0].match(/\[Peer\]\nPublicKey = (\S+)/)[1], opensslPub(server.privateKey));
  eq('server lists peer 1 public key', out.server.includes(`PublicKey = ${opensslPub(peers[0].privateKey)}`), true);

  const variant = (patch) => buildWireguard({ ...settings, ...patch }, server, peers);
  eq('tunnel-only AllowedIPs', /AllowedIPs = 10\.8\.0\.0\/24\n/.test(variant({ allowedMode: 'tunnel' }).peers[0]), true);
  eq('custom AllowedIPs', /AllowedIPs = 10\.8\.0\.0\/24, fd00::\/64\n/.test(variant({ allowedMode: 'custom', allowedCustom: '10.8.0.0/24, fd00::/64' }).peers[0]), true);
  eq('no psk, no dns, no keepalive', /PresharedKey|DNS|Persistent/.test(variant({ presharedKeys: false, dns: '', keepalive: '' }).peers[0] + variant({ presharedKeys: false }).server), false);
  eq('bad port', variant({ port: '70000' }).errors.port, 'The port is a number from 1 to 65535.');
  eq('bad port gives no configs', variant({ port: '70000' }).server, '');
  eq('bad custom range', /not a range/.test(variant({ allowedMode: 'custom', allowedCustom: '10.0.0.0' }).errors.allowedCustom), true);
  eq('blank endpoint: no error, no config', [variant({ endpoint: '' }).errors, variant({ endpoint: '' }).server], [{}, '']);
}

/* ---- SPF & DMARC ------------------------------------------------------------ */
{
  const { buildSpf, parseSpf, countLookups, splitTxt, unquoteTxt, buildDmarc, parseDmarc } = await load(
    'src/pages/Webmaster/DnsRecordGenerator.tsx',
    ['buildSpf', 'parseSpf', 'countLookups', 'splitTxt', 'unquoteTxt', 'buildDmarc', 'parseDmarc'],
    { utils: ['src/utils/ipAddress.ts'] }
  );
  const blank = { a: false, mx: false, ip4: '', ip6: '', include: '', other: '', all: '-all' };

  // RFC 7208 §4.6.4: include, a, mx, ptr, exists and redirect= query DNS; ip4, ip6, all and exp= do not.
  eq('lookups counted', countLookups(['a', 'mx', 'include:_spf.google.com', 'ip4:192.0.2.1', 'ip6:2001:db8::/32', 'exists:%{i}.example.com', 'redirect=example.net', 'ptr', 'exp=explain.example.com']), 6);
  eq('qualified and with targets', countLookups(['~include:x.example', '-a:mail.example.com', '?mx/24', '+a']), 4);
  eq('not a mechanism prefix', countLookups(['all', 'aa', 'mxx:foo']), 0);
  const eleven = buildSpf({ ...blank, include: Array.from({ length: 11 }, (_, i) => `_spf${i}.example.com`).join('\n') });
  eq('11 includes', eleven.lookups, 11);

  eq('basic SPF', buildSpf({ ...blank, mx: true, ip4: '192.0.2.0/24', include: '_spf.google.com', all: '-all' }).value, 'v=spf1 mx ip4:192.0.2.0/24 include:_spf.google.com -all');
  eq('everything', buildSpf({ a: true, mx: true, ip4: '192.0.2.1, 198.51.100.0/24', ip6: '2001:db8::/32', include: 'include:spf.protection.outlook.com', other: 'exists:%{i}._spf.example.com', all: '~all' }).value,
    'v=spf1 a mx ip4:192.0.2.1 ip4:198.51.100.0/24 ip6:2001:db8::/32 include:spf.protection.outlook.com exists:%{i}._spf.example.com ~all');
  eq('bad ip4', /0 to 255/.test(buildSpf({ ...blank, ip4: '300.1.1.1' }).errors.ip4), true);
  eq('bad ip4 prefix', /0 to 32/.test(buildSpf({ ...blank, ip4: '192.0.2.0/33' }).errors.ip4), true);
  eq('bad ip6', Boolean(buildSpf({ ...blank, ip6: 'zz::1' }).errors.ip6), true);
  eq('bad include', /not a domain/.test(buildSpf({ ...blank, include: 'not a domain' }).errors.include), true);
  eq('second all in other', /already part/.test(buildSpf({ ...blank, other: '-all' }).errors.other), true);

  // RFC 1035 §3.3: a character-string holds at most 255 octets; RFC 7208 §3.3 joins them with nothing between.
  const long = `v=spf1 ${Array.from({ length: 40 }, (_, i) => `ip4:192.0.2.${i}`).join(' ')} -all`;
  const quoted = splitTxt(long);
  const parts = [...quoted.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  eq('long value length', long.length > 255, true);
  eq('split into 255-character strings', parts.map((p) => p.length), [255, 255, long.length - 510]);
  eq('split joins back', unquoteTxt(quoted), long);
  eq('short value is one string', splitTxt('v=spf1 -all'), '"v=spf1 -all"');
  eq('exactly 255 is one string', splitTxt('x'.repeat(255)).split('" "').length, 1);
  eq('256 is two strings', splitTxt('x'.repeat(256)).split('" "').length, 2);

  const record = 'v=spf1 a mx ip4:192.0.2.1 ip6:2001:db8::/32 include:_spf.google.com ~include:x.example -all';
  eq('SPF round trip', buildSpf(parseSpf(record)).value, record);
  eq('SPF parse fields', parseSpf(record), { a: true, mx: true, ip4: '192.0.2.1', ip6: '2001:db8::/32', include: '_spf.google.com', other: '~include:x.example', all: '-all' });
  eq('SPF parse quoted zone line', parseSpf('@ IN TXT "v=spf1 mx include:_spf.goo" "gle.com ~all"').include, '_spf.google.com');
  eq('SPF without all is neutral', parseSpf('v=spf1 mx').all, '?all');
  eq('SPF +all', parseSpf('v=spf1 all').all, '+all');
  throws('not SPF', () => parseSpf('v=spf2 mx'), /starts with v=spf1/);

  const dmarcBlank = { p: 'none', sp: '', pct: '', rua: '', ruf: '', adkim: 'r', aspf: 'r', fo: [] };
  eq('DMARC minimal', buildDmarc(dmarcBlank).value, 'v=DMARC1; p=none');
  const full = { p: 'reject', sp: 'quarantine', pct: '50', rua: 'dmarc@example.com\nmailto:agg@example.net!10m', ruf: 'mailto:f@example.com', adkim: 's', aspf: 's', fo: ['d', '1'] };
  eq('DMARC full', buildDmarc(full).value, 'v=DMARC1; p=reject; sp=quarantine; pct=50; rua=mailto:dmarc@example.com,mailto:agg@example.net!10m; ruf=mailto:f@example.com; adkim=s; aspf=s; fo=1:d');
  eq('pct 100 is the default, left out', buildDmarc({ ...dmarcBlank, pct: '100' }).value, 'v=DMARC1; p=none');
  eq('fo=0 is the default, left out', buildDmarc({ ...dmarcBlank, fo: ['0'] }).value, 'v=DMARC1; p=none');
  eq('pct 101', buildDmarc({ ...dmarcBlank, pct: '101' }).errors.pct, 'The percentage is a whole number from 0 to 100.');
  eq('pct text', Boolean(buildDmarc({ ...dmarcBlank, pct: 'half' }).errors.pct), true);
  eq('rua not an email', buildDmarc({ ...dmarcBlank, rua: 'reports' }).errors.rua, '"reports" is not an email address.');
  eq('DMARC round trip', buildDmarc(parseDmarc(buildDmarc(full).value).fields).value, buildDmarc(full).value);
  eq('DMARC unknown tag noted', parseDmarc('v=DMARC1; p=none; ri=86400').notes.length, 1);
  throws('DMARC without p', () => parseDmarc('v=DMARC1; rua=mailto:a@example.com'), /no p= tag/);
  throws('DMARC wrong version', () => parseDmarc('v=DMARC2; p=none'), /starts with v=DMARC1/);
  throws('DMARC v not first', () => parseDmarc('p=none; v=DMARC1'), /starts with v=DMARC1/);
  throws('DMARC bad policy', () => parseDmarc('v=DMARC1; p=block'), /none, quarantine or reject/);
  throws('DMARC bad alignment', () => parseDmarc('v=DMARC1; p=none; adkim=x'), /relaxed/);
  throws('DMARC bad fo', () => parseDmarc('v=DMARC1; p=none; fo=2'), /0, 1, d and s/);
}

/* ---- RAID ------------------------------------------------------------------ */
{
  const { raidCapacity } = await load('src/pages/Calculators/RaidCalculator.tsx', ['raidCapacity']);
  const TB = 1e12;
  // Six 4 TB disks, worked by hand: usable = data disks × 4 TB.
  const six = (level) => {
    const r = raidCapacity(level, 6, 4 * TB);
    return [r.usable / TB, r.lost / TB, Math.round(r.efficiency * 1e4) / 1e4, r.survives, r.survivesAtBest];
  };
  eq('RAID 0, 6 × 4 TB', six('raid0'), [24, 0, 1, 0, 0]);
  eq('RAID 1, 6 × 4 TB', six('raid1'), [4, 20, 0.1667, 5, 5]);
  eq('RAID 5, 6 × 4 TB', six('raid5'), [20, 4, 0.8333, 1, 1]);
  eq('RAID 6, 6 × 4 TB', six('raid6'), [16, 8, 0.6667, 2, 2]);
  eq('RAID 10, 6 × 4 TB', six('raid10'), [12, 12, 0.5, 1, 3]);
  eq('RAIDZ1, 6 × 4 TB', six('raidz1'), [20, 4, 0.8333, 1, 1]);
  eq('RAIDZ2, 6 × 4 TB', six('raidz2'), [16, 8, 0.6667, 2, 2]);
  eq('RAIDZ3, 6 × 4 TB', six('raidz3'), [12, 12, 0.5, 3, 3]);
  eq('RAID 5, 3 × 2 TB', raidCapacity('raid5', 3, 2 * TB).usable / TB, 4);
  eq('RAID 1, 2 × 1 TB', raidCapacity('raid1', 2, TB).usable / TB, 1);
  eq('4 TB is 3.638 TiB', Math.round((raidCapacity('raid0', 2, 4 * TB).usable / 2 / 1024 ** 4) * 1000) / 1000, 3.638);
  throws('RAID 0, 1 disk', () => raidCapacity('raid0', 1, TB), /at least 2/);
  throws('RAID 5, 2 disks', () => raidCapacity('raid5', 2, TB), /at least 3/);
  throws('RAID 6, 3 disks', () => raidCapacity('raid6', 3, TB), /at least 4/);
  throws('RAID 10, 5 disks', () => raidCapacity('raid10', 5, TB), /even number/);
  throws('RAIDZ3, 4 disks', () => raidCapacity('raidz3', 4, TB), /at least 5/);
}

console.log(bad ? `${bad} of ${total} checks failed` : `${total} checks passed`);
process.exit(bad ? 1 : 0);
