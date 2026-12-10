/* HS256/384/512 signing, and HS*, RS256 and ES256 verification, with WebCrypto. Shared by the JWT decoder and encoder. */

// jwt:start
type HsAlg = 'HS256' | 'HS384' | 'HS512';
const HS: Record<HsAlg, { hash: string; bytes: number }> = {
  HS256: { hash: 'SHA-256', bytes: 32 },
  HS384: { hash: 'SHA-384', bytes: 48 },
  HS512: { hash: 'SHA-512', bytes: 64 },
};
const isHs = (alg: unknown): alg is HsAlg => typeof alg === 'string' && alg in HS;

type JsonObject = Record<string, unknown>;

const utf8 = (s: string) => new TextEncoder().encode(s);

const toB64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** Standard or URL-safe Base64, padded or not. */
function fromB64(s: string, what: string): Uint8Array {
  const clean = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(clean) || clean.length % 4 === 1) throw new Error(`${what} is not valid Base64.`);
  return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
}

const getMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function parseObject(text: string, name: string): JsonObject {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    throw new Error(`${name} is not valid JSON: ${getMessage(e)}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be a JSON object, like {"sub":"123"}.`);
  return value as JsonObject;
}

const secretBytes = (secret: string, base64: boolean) => (base64 ? fromB64(secret, 'The secret') : utf8(secret));

/** `header.payload.signature` with an HMAC signature. The header's `alg` picks the hash. */
async function signJwt(headerText: string, payloadText: string, secret: Uint8Array): Promise<string> {
  const header = parseObject(headerText, 'The header');
  const payload = parseObject(payloadText, 'The payload');
  if (!isHs(header.alg)) throw new Error('Set "alg" in the header to HS256, HS384 or HS512. This tool signs with HMAC only.');
  if (secret.length === 0) throw new Error('Enter a secret to sign with.');
  const input = `${toB64Url(utf8(JSON.stringify(header)))}.${toB64Url(utf8(JSON.stringify(payload)))}`;
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: HS[header.alg].hash }, false, ['sign']);
  return `${input}.${toB64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(input))))}`;
}

type PublicAlg = 'RS256' | 'ES256';

/** An SPKI PEM (`BEGIN PUBLIC KEY`) or a JWK, imported for the token's algorithm. */
async function importPublicKey(text: string, alg: PublicAlg): Promise<CryptoKey> {
  const params = alg === 'RS256' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : { name: 'ECDSA', namedCurve: 'P-256' };
  const kind = alg === 'RS256' ? 'an RSA' : 'an EC P-256';
  const trimmed = text.trim();
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(trimmed)) throw new Error('That is a private key. Verification only needs the public key; keep the private one out of web pages.');
  let format: 'jwk' | 'spki';
  let data: JsonWebKey | Uint8Array;
  if (trimmed.startsWith('{')) {
    // Only the public members: a JWK's own alg, use and key_ops can veto an otherwise fine key.
    const { kty, n, e, crv, x, y } = parseObject(trimmed, 'The JWK') as JsonWebKey;
    format = 'jwk';
    data = { kty, n, e, crv, x, y };
  } else {
    const pem = /-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/.exec(trimmed);
    if (!pem) throw new Error(`${alg} needs ${kind} public key: PEM text starting with -----BEGIN PUBLIC KEY-----, or a JWK.`);
    format = 'spki';
    data = fromB64(pem[1], 'The public key');
  }
  try {
    return format === 'jwk'
      ? await crypto.subtle.importKey('jwk', data as JsonWebKey, params, false, ['verify'])
      : await crypto.subtle.importKey('spki', data as Uint8Array, params, false, ['verify']);
  } catch {
    throw new Error(`Could not read that as ${kind} public key, which is what ${alg} needs.`);
  }
}

interface Verified {
  alg: string;
  valid: boolean;
  header: string;
  payload: string;
  /** `exp` and `nbf` in seconds, when the payload is JSON and has them. */
  exp: number | null;
  nbf: number | null;
}

async function verifyJwt(token: string, keyText: string, base64Secret: boolean): Promise<Verified> {
  const parts = token
    .trim()
    .replace(/^Bearer\s+/i, '')
    .split('.');
  if (parts.length !== 3) throw new Error('A JWT has three dot-separated parts: header.payload.signature.');
  const decode = (part: string, what: string) => new TextDecoder().decode(fromB64(part, what));
  const header = parseObject(decode(parts[0], 'The header'), 'The header');
  const payloadText = decode(parts[1], 'The payload');
  const signature = fromB64(parts[2], 'The signature');
  const data = utf8(`${parts[0]}.${parts[1]}`);
  const alg = header.alg;

  let valid: boolean;
  if (isHs(alg)) {
    const secret = secretBytes(keyText, base64Secret);
    if (secret.length === 0) throw new Error('Enter the secret this token was signed with.');
    const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: HS[alg].hash }, false, ['verify']);
    valid = await crypto.subtle.verify('HMAC', key, signature, data);
  } else if (alg === 'RS256' || alg === 'ES256') {
    const key = await importPublicKey(keyText, alg);
    valid = await crypto.subtle.verify(alg === 'RS256' ? 'RSASSA-PKCS1-v1_5' : { name: 'ECDSA', hash: 'SHA-256' }, key, signature, data);
  } else if (alg === 'none') {
    throw new Error('This token is unsigned (alg "none"), so there is no signature to verify.');
  } else {
    throw new Error(`Algorithm ${JSON.stringify(alg)} is not supported. This tool verifies HS256, HS384, HS512, RS256 and ES256.`);
  }

  let payload = payloadText;
  let claims: JsonObject = {};
  try {
    claims = parseObject(payloadText, 'The payload');
    payload = JSON.stringify(claims, null, 2);
  } catch {
    // A JWS may carry a payload that is not JSON; show it as it is.
  }
  const seconds = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return { alg, valid, header: JSON.stringify(header, null, 2), payload, exp: seconds(claims.exp), nbf: seconds(claims.nbf) };
}
// jwt:end

export { HS, isHs, parseObject, secretBytes, signJwt, verifyJwt };
export type { HsAlg, Verified };
