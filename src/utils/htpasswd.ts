/**
 * `.htpasswd` lines for the Htpasswd Generator: bcrypt (`$2y$`), Apache MD5
 * (`$apr1$`) and SHA-1 (`{SHA}`), and checking a password against a line.
 */
import bcrypt from 'bcryptjs';
import { createMD5 } from 'hash-wasm';

export type HtpasswdFormat = 'bcrypt' | 'apr1' | 'sha1';

const utf8 = (s: string) => new TextEncoder().encode(s);
const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** Eight random characters from the crypt alphabet. */
export function randomApr1Salt(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ITOA64[b & 63]).join('');
}

/**
 * Apache's MD5 crypt: Poul-Henning Kamp's md5crypt with the `$apr1$` magic,
 * 1,000 rounds of MD5. Port of apr_md5_encode.
 */
export async function apr1(password: string, salt: string): Promise<string> {
  const md5 = await createMD5();
  const digest = (data: Uint8Array) => {
    md5.init();
    md5.update(data);
    return md5.digest('binary');
  };
  const pw = utf8(password);
  const s = utf8(salt.slice(0, 8));
  const magic = utf8('$apr1$');

  const alt = digest(concat(pw, s, pw));
  const parts = [pw, magic, s];
  for (let n = pw.length; n > 0; n -= 16) parts.push(alt.subarray(0, Math.min(16, n)));
  for (let n = pw.length; n; n >>= 1) parts.push(n & 1 ? new Uint8Array(1) : pw.subarray(0, 1));
  let f = digest(concat(...parts));

  for (let i = 0; i < 1000; i++) {
    const p: Uint8Array[] = [i & 1 ? pw : f];
    if (i % 3) p.push(s);
    if (i % 7) p.push(pw);
    p.push(i & 1 ? f : pw);
    f = digest(concat(...p));
  }

  let out = '';
  const to64 = (v: number, n: number) => {
    for (; n > 0; n--, v >>= 6) out += ITOA64[v & 63];
  };
  for (const [a, b, c] of [[0, 6, 12], [1, 7, 13], [2, 8, 14], [3, 9, 15], [4, 10, 5]]) to64((f[a] << 16) | (f[b] << 8) | f[c], 4);
  to64(f[11], 2);
  return `$apr1$${salt.slice(0, 8)}$${out}`;
}

/** `{SHA}` and the Base64 of the password's unsalted SHA-1. */
export async function sha1Htpasswd(password: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', utf8(password)));
  return `{SHA}${btoa(String.fromCharCode(...d))}`;
}

/** bcryptjs writes `$2b$`; Apache's own htpasswd writes `$2y$`, the same algorithm. */
export async function bcryptHtpasswd(password: string, cost: number): Promise<string> {
  return (await bcrypt.hash(password, cost)).replace(/^\$2b\$/, '$2y$');
}

export function hashFor(format: HtpasswdFormat, password: string, cost = 10): Promise<string> {
  if (format === 'bcrypt') return bcryptHtpasswd(password, cost);
  if (format === 'apr1') return apr1(password, randomApr1Salt());
  return sha1Htpasswd(password);
}

export const FORMAT_NAMES: Record<HtpasswdFormat, string> = { bcrypt: 'bcrypt', apr1: 'Apache MD5 (apr1)', sha1: 'SHA-1' };

/** Which format a stored hash is in, or null for one this page cannot check. */
export function detectFormat(hash: string): HtpasswdFormat | null {
  if (/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(hash)) return 'bcrypt';
  if (/^\$apr1\$[^$]{0,8}\$[./A-Za-z0-9]{22}$/.test(hash)) return 'apr1';
  if (/^\{SHA\}[A-Za-z0-9+/]{27}=$/.test(hash)) return 'sha1';
  return null;
}

/** `user:hash` → its parts. A line without a colon is taken as a bare hash. */
export function splitLine(line: string): { user: string; hash: string } {
  const t = line.trim();
  const colon = t.indexOf(':');
  // `$` and `{` never start a user name but always start a hash.
  if (colon < 0 || /^[${]/.test(t)) return { user: '', hash: t };
  return { user: t.slice(0, colon), hash: t.slice(colon + 1) };
}

export async function verifyHtpasswd(hash: string, password: string): Promise<boolean> {
  const format = detectFormat(hash);
  if (format === 'bcrypt') return bcrypt.compare(password, hash.replace(/^\$2y\$/, '$2b$'));
  if (format === 'apr1') return (await apr1(password, hash.split('$')[2])) === hash;
  if (format === 'sha1') return (await sha1Htpasswd(password)) === hash;
  throw new Error('Not a bcrypt, $apr1$ or {SHA} hash. Plain crypt, $1$, $5$, $6$ and {SSHA} lines are not supported.');
}

/** `user:password` lines (pasted) → pairs; the password is everything after the first colon. */
export function parsePairs(text: string): { user: string; password: string }[] {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      const colon = l.indexOf(':');
      return colon < 0 ? { user: l.trim(), password: '' } : { user: l.slice(0, colon).trim(), password: l.slice(colon + 1) };
    });
}

/** Why a user name cannot go in an .htpasswd file, or '' when it can. */
export function userError(user: string): string {
  if (!user) return 'Enter a user name.';
  if (user.includes(':')) return 'A user name cannot contain a colon: the colon separates it from the hash.';
  return '';
}
