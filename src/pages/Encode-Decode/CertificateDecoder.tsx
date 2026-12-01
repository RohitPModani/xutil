import { useDeferredValue, useEffect, useRef, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, EmptyState, Field, FileDrop, KeyValueList, Output, Panel, TextArea, TwoPane, type KeyValueItem } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

// cert:start
/* ---- A small DER reader: definite lengths, single-byte tags ------------- */

interface Asn1 {
  tag: number;
  body: Uint8Array;
  /** Length of the whole TLV, header included. */
  size: number;
}

function readAsn1(buf: Uint8Array, at = 0): Asn1 {
  if (at + 2 > buf.length) throw new Error('The DER data is cut short.');
  const tag = buf[at];
  if ((tag & 0x1f) === 0x1f) throw new Error('Unsupported ASN.1 tag.');
  let len = buf[at + 1];
  let head = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || at + 2 + n > buf.length) throw new Error('Unsupported or truncated DER length.');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[at + 2 + i];
    head += n;
  }
  if (at + head + len > buf.length) throw new Error('The DER data is cut short.');
  return { tag, body: buf.subarray(at + head, at + head + len), size: head + len };
}

function children(node: Asn1): Asn1[] {
  const out: Asn1[] = [];
  for (let at = 0; at < node.body.length; ) {
    const child = readAsn1(node.body, at);
    out.push(child);
    at += child.size;
  }
  return out;
}

// ponytail: arcs are plain numbers, exact up to 2^53; switch to BigInt if a 2.25.<uuid> OID ever matters.
function readOid(node: Asn1): string {
  const arcs: number[] = [];
  let value = 0;
  for (const byte of node.body) {
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      arcs.push(value);
      value = 0;
    }
  }
  const first = arcs.shift() ?? 0;
  const top = Math.min(2, Math.floor(first / 40));
  return [top, first - top * 40, ...arcs].join('.');
}

function readString(node: Asn1): string {
  const b = node.body;
  let out = '';
  if (node.tag === 0x1e) {
    for (let i = 0; i + 1 < b.length; i += 2) out += String.fromCharCode((b[i] << 8) | b[i + 1]); // BMPString
  } else if (node.tag === 0x1c) {
    for (let i = 0; i + 3 < b.length; i += 4) out += String.fromCodePoint(((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0); // UniversalString
  } else if (node.tag === 0x14) {
    for (const byte of b) out += String.fromCharCode(byte); // TeletexString, read as Latin-1
  } else {
    out = new TextDecoder().decode(b);
  }
  return out;
}

function readTime(node: Asn1): Date {
  const s = new TextDecoder().decode(node.body);
  const utc = node.tag === 0x17;
  const m = (utc ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/ : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:\.\d+)?Z$/).exec(s);
  if (!m) throw new Error(`Unreadable date "${s}".`);
  let year = Number(m[1]);
  if (utc) year += year < 50 ? 2000 : 1900; // RFC 5280 §4.1.2.5.1
  return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

const hex = (bytes: Uint8Array, sep = '') =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join(sep)
    .toUpperCase();

/** A DER INTEGER without the sign-guard zeros. */
function unsigned(bytes: Uint8Array): Uint8Array {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  return bytes.subarray(i);
}

/** A serial number as `openssl x509 -serial` prints it. */
function serialHex(bytes: Uint8Array): string {
  if (!(bytes[0] & 0x80)) return hex(unsigned(bytes));
  // Negative: forbidden by RFC 5280 but present in a few old roots. Two's complement to sign and magnitude.
  const magnitude = Uint8Array.from(bytes, (b) => ~b & 0xff);
  for (let i = magnitude.length - 1; i >= 0; i--) {
    magnitude[i]++;
    if (magnitude[i] !== 0) break; // no carry
  }
  return `-${hex(unsigned(magnitude))}`;
}

const bitLength = (bytes: Uint8Array) => {
  const u = unsigned(bytes);
  return u.length && u[0] ? (u.length - 1) * 8 + (32 - Math.clz32(u[0])) : 0;
};

/* ---- OID names ---------------------------------------------------------- */

const ATTRIBUTES: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.4': 'SN',
  '2.5.4.5': 'serialNumber',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.9': 'street',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '2.5.4.12': 'title',
  '2.5.4.15': 'businessCategory',
  '2.5.4.17': 'postalCode',
  '2.5.4.42': 'GN',
  '2.5.4.97': 'organizationIdentifier',
  '1.2.840.113549.1.9.1': 'emailAddress',
  '0.9.2342.19200300.100.1.1': 'UID',
  '0.9.2342.19200300.100.1.25': 'DC',
  '1.3.6.1.4.1.311.60.2.1.1': 'jurisdictionL',
  '1.3.6.1.4.1.311.60.2.1.2': 'jurisdictionST',
  '1.3.6.1.4.1.311.60.2.1.3': 'jurisdictionC',
};

const SIGNATURE_ALGORITHMS: Record<string, string> = {
  '1.2.840.113549.1.1.4': 'md5WithRSAEncryption',
  '1.2.840.113549.1.1.5': 'sha1WithRSAEncryption',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS',
  '1.2.840.113549.1.1.11': 'sha256WithRSAEncryption',
  '1.2.840.113549.1.1.12': 'sha384WithRSAEncryption',
  '1.2.840.113549.1.1.13': 'sha512WithRSAEncryption',
  '1.2.840.10045.4.1': 'ecdsa-with-SHA1',
  '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256',
  '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384',
  '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512',
  '1.2.840.10040.4.3': 'dsa-with-SHA1',
  '2.16.840.1.101.3.4.3.2': 'dsa-with-SHA256',
  '1.3.101.112': 'ED25519',
  '1.3.101.113': 'ED448',
};

const RSA_KEYS = ['1.2.840.113549.1.1.1', '1.2.840.113549.1.1.10'];
const EC_KEY = '1.2.840.10045.2.1';
const OTHER_KEYS: Record<string, { name: string; bits?: number }> = {
  '1.3.101.110': { name: 'X25519', bits: 253 },
  '1.3.101.111': { name: 'X448', bits: 448 },
  '1.3.101.112': { name: 'Ed25519', bits: 256 },
  '1.3.101.113': { name: 'Ed448', bits: 456 },
  '1.2.840.10040.4.1': { name: 'DSA' },
};

const CURVES: Record<string, { name: string; bits: number }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256 (prime256v1)', bits: 256 },
  '1.3.132.0.34': { name: 'P-384 (secp384r1)', bits: 384 },
  '1.3.132.0.35': { name: 'P-521 (secp521r1)', bits: 521 },
  '1.3.132.0.10': { name: 'secp256k1', bits: 256 },
  '1.3.36.3.3.2.8.1.1.7': { name: 'brainpoolP256r1', bits: 256 },
  '1.3.36.3.3.2.8.1.1.11': { name: 'brainpoolP384r1', bits: 384 },
  '1.3.36.3.3.2.8.1.1.13': { name: 'brainpoolP512r1', bits: 512 },
};

const KEY_USAGE = [
  'Digital Signature',
  'Non Repudiation',
  'Key Encipherment',
  'Data Encipherment',
  'Key Agreement',
  'Certificate Sign',
  'CRL Sign',
  'Encipher Only',
  'Decipher Only',
];

const EXTENDED_KEY_USAGE: Record<string, string> = {
  '1.3.6.1.5.5.7.3.1': 'TLS Web Server Authentication',
  '1.3.6.1.5.5.7.3.2': 'TLS Web Client Authentication',
  '1.3.6.1.5.5.7.3.3': 'Code Signing',
  '1.3.6.1.5.5.7.3.4': 'E-mail Protection',
  '1.3.6.1.5.5.7.3.8': 'Time Stamping',
  '1.3.6.1.5.5.7.3.9': 'OCSP Signing',
  '2.5.29.37.0': 'Any Extended Key Usage',
};

const EXTENSIONS: Record<string, string> = {
  '2.5.29.14': 'Subject Key Identifier',
  '2.5.29.15': 'Key Usage',
  '2.5.29.17': 'Subject Alternative Name',
  '2.5.29.18': 'Issuer Alternative Name',
  '2.5.29.19': 'Basic Constraints',
  '2.5.29.30': 'Name Constraints',
  '2.5.29.31': 'CRL Distribution Points',
  '2.5.29.32': 'Certificate Policies',
  '2.5.29.35': 'Authority Key Identifier',
  '2.5.29.37': 'Extended Key Usage',
  '1.3.6.1.5.5.7.1.1': 'Authority Information Access',
  '1.3.6.1.5.5.7.1.24': 'TLS Feature',
  '1.3.6.1.4.1.11129.2.4.2': 'CT Precertificate SCTs',
  '1.3.6.1.4.1.11129.2.4.3': 'CT Precertificate Poison',
};

/* ---- X.509 and PKCS#10 -------------------------------------------------- */

interface KeyInfo {
  algorithm: string;
  bits?: number;
  curve?: string;
}

interface Extensions {
  san: string[];
  basicConstraints: string;
  keyUsage: string[];
  extKeyUsage: string[];
  subjectKeyId: string;
  authorityKeyId: string;
  /** Extensions that are present but not decoded here, by name. */
  other: string[];
}

interface Decoded {
  kind: 'certificate' | 'csr';
  version: number;
  /** Hex, as `openssl x509 -serial` prints it. Empty for a CSR. */
  serial: string;
  subject: string;
  issuer: string;
  notBefore: Date | null;
  notAfter: Date | null;
  key: KeyInfo;
  signatureAlgorithm: string;
  extensions: Extensions;
}

/** A distinguished name in the order it is stored: `C=GB, O=Example, CN=example.com`. */
function readName(node: Asn1): string {
  return children(node)
    .map((rdn) =>
      children(rdn)
        .map((pair) => {
          const [type, value] = children(pair);
          const id = readOid(type);
          return `${ATTRIBUTES[id] ?? id}=${readString(value)}`;
        })
        .join(' + ')
    )
    .join(', ');
}

function readPublicKey(spki: Asn1): KeyInfo {
  const [algorithm, key] = children(spki);
  const [algorithmOid, params] = children(algorithm);
  const id = readOid(algorithmOid);
  if (RSA_KEYS.includes(id)) {
    // BIT STRING: one unused-bits byte, then SEQUENCE { modulus, exponent }.
    const [modulus] = children(readAsn1(key.body, 1));
    return { algorithm: 'RSA', bits: bitLength(modulus.body) };
  }
  if (id === EC_KEY) {
    const curveOid = params?.tag === 0x06 ? readOid(params) : '';
    const curve = CURVES[curveOid];
    return { algorithm: 'EC', curve: curve?.name ?? (curveOid || 'explicit parameters'), bits: curve?.bits };
  }
  const other = OTHER_KEYS[id];
  return { algorithm: other?.name ?? id, bits: other?.bits };
}

function ipv6(b: Uint8Array): string {
  const groups = Array.from({ length: 8 }, (_, i) => ((b[2 * i] << 8) | b[2 * i + 1]).toString(16));
  // RFC 5952: collapse the longest run of two or more zero groups.
  let best = -1;
  let bestLen = 1;
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && groups[j] === '0') j++;
    if (j - i > bestLen) {
      best = i;
      bestLen = j - i;
    }
    if (j > i) i = j;
  }
  return best === -1 ? groups.join(':') : `${groups.slice(0, best).join(':')}::${groups.slice(best + bestLen).join(':')}`;
}

function readGeneralName(node: Asn1): string {
  const text = () => new TextDecoder().decode(node.body);
  switch (node.tag) {
    case 0x81:
      return `email:${text()}`;
    case 0x82:
      return `DNS:${text()}`;
    case 0x86:
      return `URI:${text()}`;
    case 0x87:
      return `IP:${node.body.length === 4 ? Array.from(node.body).join('.') : node.body.length === 16 ? ipv6(node.body) : hex(node.body, ':')}`;
    case 0xa4:
      return `DirName:${readName(readAsn1(node.body))}`;
    case 0x88:
      return `RID:${readOid(node)}`;
    default:
      return node.tag === 0xa0 ? 'otherName' : `[${node.tag & 0x1f}]`;
  }
}

function readExtensions(list: Asn1): Extensions {
  const out: Extensions = { san: [], basicConstraints: '', keyUsage: [], extKeyUsage: [], subjectKeyId: '', authorityKeyId: '', other: [] };
  for (const ext of children(list)) {
    const parts = children(ext);
    const id = readOid(parts[0]);
    try {
      // extnValue is an OCTET STRING wrapping the DER of the extension itself.
      const value = readAsn1(parts[parts.length - 1].body);
      if (id === '2.5.29.17') out.san = children(value).map(readGeneralName);
      else if (id === '2.5.29.19') {
        const fields = children(value);
        const ca = fields[0]?.tag === 0x01 && fields[0].body[0] !== 0;
        const pathLen = fields.find((f) => f.tag === 0x02);
        out.basicConstraints = `CA:${ca ? 'TRUE' : 'FALSE'}${pathLen ? `, pathlen:${pathLen.body.reduce((n, b) => n * 256 + b, 0)}` : ''}`;
      } else if (id === '2.5.29.15') {
        const bits = value.body.subarray(1);
        out.keyUsage = KEY_USAGE.filter((_, i) => (bits[i >> 3] ?? 0) & (0x80 >> (i & 7)));
      } else if (id === '2.5.29.37') {
        out.extKeyUsage = children(value).map((n) => EXTENDED_KEY_USAGE[readOid(n)] ?? readOid(n));
      } else if (id === '2.5.29.14') out.subjectKeyId = hex(value.body, ':');
      else if (id === '2.5.29.35') {
        const keyId = children(value).find((n) => n.tag === 0x80);
        if (keyId) out.authorityKeyId = hex(keyId.body, ':');
        else out.other.push(EXTENSIONS[id]);
      } else out.other.push(EXTENSIONS[id] ?? id);
    } catch {
      out.other.push(`${EXTENSIONS[id] ?? id} (unreadable)`);
    }
  }
  return out;
}

const NO_EXTENSIONS = (): Extensions => readExtensions({ tag: 0x30, body: new Uint8Array(0), size: 0 });

function decodeDer(der: Uint8Array): Decoded {
  // Outside the try: a certificate that was only half copied should say so.
  const root = readAsn1(der);
  try {
    const [body, signature] = root.tag === 0x30 ? children(root) : [];
    if (!body || !signature || body.tag !== 0x30) throw new TypeError('not a signed structure');
    const fields = children(body);
    const signatureOid = readOid(children(signature)[0]);
    const signatureAlgorithm = SIGNATURE_ALGORITHMS[signatureOid] ?? signatureOid;

    // CertificationRequestInfo is { version, subject, publicKey, [0] attributes };
    // a TBSCertificate has at least six fields even at version 1.
    if (fields[0].tag === 0x02 && fields.length <= 4) {
      const requested = fields[3]
        ? children(fields[3])
            .map(children)
            .find(([type]) => readOid(type) === '1.2.840.113549.1.9.14')
        : undefined;
      return {
        kind: 'csr',
        version: fields[0].body[0] + 1,
        serial: '',
        subject: readName(fields[1]),
        issuer: '',
        notBefore: null,
        notAfter: null,
        key: readPublicKey(fields[2]),
        signatureAlgorithm,
        extensions: requested ? readExtensions(children(requested[1])[0]) : NO_EXTENSIONS(),
      };
    }

    const versioned = fields[0].tag === 0xa0;
    const [serial, , issuer, validity, subject, spki] = versioned ? fields.slice(1) : fields;
    const [notBefore, notAfter] = children(validity);
    const extensions = fields.find((f) => f.tag === 0xa3);
    return {
      kind: 'certificate',
      version: versioned ? children(fields[0])[0].body[0] + 1 : 1,
      serial: serialHex(serial.body),
      subject: readName(subject),
      issuer: readName(issuer),
      notBefore: readTime(notBefore),
      notAfter: readTime(notAfter),
      key: readPublicKey(spki),
      signatureAlgorithm,
      extensions: extensions ? readExtensions(children(extensions)[0]) : NO_EXTENSIONS(),
    };
  } catch {
    // Whatever went wrong inside (a missing field, a nested length that overruns), the cause is the same.
    throw new Error('This is DER data, but not a well-formed X.509 certificate or PKCS#10 request.');
  }
}

/* ---- PEM ---------------------------------------------------------------- */

const fromB64 = (s: string): Uint8Array => {
  try {
    return Uint8Array.from(atob(s.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  } catch {
    throw new Error('The text between the BEGIN and END lines is not valid Base64.');
  }
};

const toPem = (label: string, der: Uint8Array) =>
  `-----BEGIN ${label}-----\n${btoa(Array.from(der, (b) => String.fromCharCode(b)).join(''))
    .match(/.{1,64}/g)!
    .join('\n')}\n-----END ${label}-----\n`;

/** DER of every certificate or CSR in the text: PEM blocks, or one bare Base64 body. */
function pemBlocks(input: string): Uint8Array[] {
  const found = [...input.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g)];
  if (found.length === 0) {
    const bare = input.replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/]+=*$/.test(bare) && bare.startsWith('MI')) return [fromB64(bare)];
    throw new Error('No certificate found. Paste PEM text that starts with -----BEGIN CERTIFICATE----- or -----BEGIN CERTIFICATE REQUEST-----.');
  }
  const wanted = found.filter((m) => m[1].includes('CERTIFICATE'));
  if (wanted.length === 0) {
    const labels = [...new Set(found.map((m) => m[1]))].join(', ');
    throw new Error(`This is a ${labels} block, not a certificate or CSR.${/PRIVATE/.test(labels) ? ' Keep private keys out of web pages.' : ''}`);
  }
  return wanted.map((m) => fromB64(m[2]));
}

async function fingerprint(der: Uint8Array, algorithm: 'SHA-1' | 'SHA-256'): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest(algorithm, der)), ':');
}

interface Entry extends Decoded {
  sha1: string;
  sha256: string;
}

async function decodeAll(input: string): Promise<Entry[]> {
  return Promise.all(
    pemBlocks(input).map(async (der) => {
      const decoded = decodeDer(der);
      const isCert = decoded.kind === 'certificate';
      return { ...decoded, sha1: isCert ? await fingerprint(der, 'SHA-1') : '', sha256: isCert ? await fingerprint(der, 'SHA-256') : '' };
    })
  );
}

const DAY = 86_400_000;

/** Where `now` falls in the validity window, with whole days to or since the nearest edge. */
function validity(notBefore: Date, notAfter: Date, now: number): { state: 'valid' | 'expired' | 'pending'; days: number } {
  if (now > notAfter.getTime()) return { state: 'expired', days: Math.floor((now - notAfter.getTime()) / DAY) };
  if (now < notBefore.getTime()) return { state: 'pending', days: Math.ceil((notBefore.getTime() - now) / DAY) };
  return { state: 'valid', days: Math.floor((notAfter.getTime() - now) / DAY) };
}

const describeKey = (key: KeyInfo) => [key.algorithm, key.curve, key.bits ? `${key.bits} bit` : ''].filter(Boolean).join(' · ');

const utc = (d: Date) => d.toISOString().replace('T', ' ').replace('.000Z', ' UTC');
// cert:end

const days = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}`;

function rows(e: Entry): KeyValueItem[] {
  const x = e.extensions;
  const optional: [string, string][] = [
    ['Subject', e.subject],
    ['Issuer', e.issuer],
    ['Valid from', e.notBefore ? utc(e.notBefore) : ''],
    ['Valid until', e.notAfter ? utc(e.notAfter) : ''],
    ['Serial number', e.serial],
    ['Alternative names', x.san.join(', ')],
    ['Public key', describeKey(e.key)],
    ['Signature algorithm', e.signatureAlgorithm],
    ['Basic constraints', x.basicConstraints],
    ['Key usage', x.keyUsage.join(', ')],
    ['Extended key usage', x.extKeyUsage.join(', ')],
    ['Subject key ID', x.subjectKeyId],
    ['Authority key ID', x.authorityKeyId],
    ['Other extensions', x.other.join(', ')],
    ['SHA-1 fingerprint', e.sha1],
    ['SHA-256 fingerprint', e.sha256],
    ['Version', String(e.version)],
  ];
  return optional.filter(([, value]) => value).map(([label, value]) => ({ label, value }));
}

function Validity({ entry }: { entry: Entry }) {
  if (!entry.notBefore || !entry.notAfter) {
    return <Callout tone="info">A signing request has no validity period, serial number or issuer: the certificate authority adds those.</Callout>;
  }
  const v = validity(entry.notBefore, entry.notAfter, Date.now());
  if (v.state === 'expired') return <Callout tone="error">Expired {days(v.days)} ago, on {utc(entry.notAfter)}.</Callout>;
  if (v.state === 'pending') return <Callout tone="info">Not valid yet: starts in {days(v.days)}, on {utc(entry.notBefore)}.</Callout>;
  return (
    <Callout tone="success">
      Within its validity period: {days(v.days)} remaining, until {utc(entry.notAfter)}.
    </Callout>
  );
}

const EMPTY: { entries: Entry[]; error: string } = { entries: [], error: '' };

export default function CertificateDecoder() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [result, setResult] = useState(EMPTY);
  const deferred = useDeferredValue(text);
  const loads = useRef(0);

  useEffect(() => {
    if (!deferred.trim()) {
      setResult(EMPTY);
      return;
    }
    let live = true;
    decodeAll(deferred)
      .then((entries) => live && setResult({ entries, error: '' }))
      .catch((e: unknown) => live && setResult({ entries: [], error: getErrorMessage(e, 'Could not decode this input.') }));
    return () => {
      live = false;
    };
  }, [deferred]);

  // A DER file becomes PEM in the text box, so the box is always what is decoded.
  const loadFile = async (f: File) => {
    const id = ++loads.current;
    setFile(f);
    let next = '';
    let problem = '';
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (bytes[0] === 0x30 && bytes[1] >= 0x80) {
        let label = 'CERTIFICATE';
        try {
          if (decodeDer(bytes).kind === 'csr') label = 'CERTIFICATE REQUEST';
        } catch {
          // Leave the label; decoding the text reports what is wrong.
        }
        next = toPem(label, bytes);
      } else if (bytes.includes(0)) problem = 'That file is neither PEM text nor a DER certificate or CSR.';
      else next = new TextDecoder().decode(bytes);
    } catch {
      problem = 'Could not read the file.';
    }
    if (id !== loads.current) return;
    setText(next);
    setFileError(problem);
  };

  const clear = () => {
    loads.current++;
    setText('');
    setFile(null);
    setFileError('');
  };

  const { entries, error } = result;

  return (
    <ToolPage id="cert_decoder">
      <Panel title="Decode" actions={<ClearButton onClick={clear} disabled={!text && !file} />}>
        <TwoPane>
          <div className="space-y-4">
            <Field
              label="Certificate or CSR"
              htmlFor="cert-input"
              hint="Decoded locally. Nothing is checked against a certificate authority: the signature and the chain of trust are not verified."
              error={error}
            >
              <TextArea
                id="cert-input"
                value={text}
                onChange={(e) => {
                  loads.current++;
                  setText(e.target.value);
                  setFile(null);
                  setFileError('');
                }}
                placeholder={'-----BEGIN CERTIFICATE-----\nMIIDjDCCAnSgAwIBAgIJAL…\n-----END CERTIFICATE-----'}
                rows={12}
                autoFocus
              />
            </Field>
            <FileDrop accept="" hint="PEM or DER" label="Or open a file" maxSizeMB={1} file={file} onFile={loadFile} onClear={clear} />
            {fileError && <Callout tone="error">{fileError}</Callout>}
          </div>

          <div className="space-y-4">
            {entries.length === 0 && (
              <Output label="Fields" copyText="">
                <EmptyState>Subject, issuer, validity, key and fingerprints appear here</EmptyState>
              </Output>
            )}
            {entries.map((entry, i) => {
              const items = rows(entry);
              const title = entry.kind === 'csr' ? 'Certificate signing request' : 'Certificate';
              return (
                <div key={i} className="space-y-3">
                  <Output
                    label={entries.length > 1 ? `${title} ${i + 1} of ${entries.length}` : title}
                    copyText={items.map((r) => `${r.label}: ${r.value}`).join('\n')}
                    fileName={entry.kind === 'csr' ? 'csr.txt' : 'certificate.txt'}
                  >
                    <KeyValueList items={items} />
                  </Output>
                  <Validity entry={entry} />
                </div>
              );
            })}
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
