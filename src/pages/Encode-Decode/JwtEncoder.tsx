import { useDeferredValue, useEffect, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, Input, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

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

type Mode = 'encode' | 'verify';

const DEFAULT_PAYLOAD = '{\n  "sub": "1234567890",\n  "name": "Ada Lovelace",\n  "iat": 1516239022\n}';
const headerFor = (alg: HsAlg) => `{\n  "alg": "${alg}",\n  "typ": "JWT"\n}`;

const shortDate = (seconds: number) => {
  const d = new Date(seconds * 1000);
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d) : String(seconds);
};

type Outcome<T> = { data: T | null; error: string };
const NOTHING = { data: null, error: '' };

export default function JwtEncoder() {
  const [mode, setMode] = useState<Mode>('encode');
  const [alg, setAlg] = useState<HsAlg>('HS256');
  const [header, setHeader] = useState(headerFor('HS256'));
  const [payload, setPayload] = useState(DEFAULT_PAYLOAD);
  const [secret, setSecret] = useState('');
  const [base64, setBase64] = useState(false);
  const [token, setToken] = useState('');
  const [key, setKey] = useState('');
  const [signed, setSigned] = useState<Outcome<string>>(NOTHING);
  const [verified, setVerified] = useState<Outcome<Verified>>(NOTHING);

  const dHeader = useDeferredValue(header);
  const dPayload = useDeferredValue(payload);
  const dSecret = useDeferredValue(secret);
  const dToken = useDeferredValue(token);
  const dKey = useDeferredValue(key);

  useEffect(() => {
    if (!dSecret) {
      setSigned(NOTHING);
      return;
    }
    let live = true;
    Promise.resolve()
      .then(() => signJwt(dHeader, dPayload, secretBytes(dSecret, base64)))
      .then((data) => live && setSigned({ data, error: '' }))
      .catch((e: unknown) => live && setSigned({ data: null, error: getErrorMessage(e, 'Could not sign this token.') }));
    return () => {
      live = false;
    };
  }, [dHeader, dPayload, dSecret, base64]);

  useEffect(() => {
    if (!dToken.trim() || !dKey.trim()) {
      setVerified(NOTHING);
      return;
    }
    let live = true;
    verifyJwt(dToken, dKey, base64)
      .then((data) => live && setVerified({ data, error: '' }))
      .catch((e: unknown) => live && setVerified({ data: null, error: getErrorMessage(e, 'Could not verify this token.') }));
    return () => {
      live = false;
    };
  }, [dToken, dKey, base64]);

  // The header text is what gets signed; the switch only rewrites its "alg".
  const chooseAlg = (next: HsAlg) => {
    setAlg(next);
    try {
      setHeader(JSON.stringify({ ...parseObject(header, 'The header'), alg: next }, null, 2));
    } catch {
      setHeader(headerFor(next));
    }
  };
  const editHeader = (text: string) => {
    setHeader(text);
    try {
      const typed = parseObject(text, 'The header').alg;
      if (isHs(typed)) setAlg(typed);
    } catch {
      // Mid-edit; the signing step reports it.
    }
  };

  let secretLength = 0;
  try {
    secretLength = secretBytes(secret, base64).length;
  } catch {
    // Reported by the signing step.
  }
  const weak = secretLength > 0 && secretLength < HS[alg].bytes;

  const encode = mode === 'encode';
  const clear = () => {
    if (encode) {
      setHeader(headerFor(alg));
      setPayload('');
      setSecret('');
    } else {
      setToken('');
      setKey('');
    }
  };

  const base64Box = <Checkbox label="Secret is Base64-encoded" checked={base64} onChange={(e) => setBase64(e.target.checked)} />;
  const v = verified.data;
  const now = Date.now() / 1000;

  return (
    <ToolPage id="jwt_encoder">
      <Panel
        title={encode ? 'Sign' : 'Verify'}
        actions={
          <>
            <Segmented
              size="sm"
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'encode', label: 'Encode' },
                { value: 'verify', label: 'Verify' },
              ]}
            />
            <ClearButton onClick={clear} disabled={encode ? !payload && !secret : !token && !key} />
          </>
        }
      >
        {encode ? (
          <TwoPane>
            <div className="space-y-4">
              <Field label="Algorithm">
                <Segmented
                  label="Algorithm"
                  value={alg}
                  onChange={chooseAlg}
                  options={[
                    { value: 'HS256', label: 'HS256' },
                    { value: 'HS384', label: 'HS384' },
                    { value: 'HS512', label: 'HS512' },
                  ]}
                />
              </Field>
              <Field label="Header" htmlFor="jwt-header">
                <TextArea id="jwt-header" value={header} onChange={(e) => editHeader(e.target.value)} rows={4} />
              </Field>
              <Field label="Payload" htmlFor="jwt-payload" hint="Claims as a JSON object. exp, nbf and iat are seconds since 1970.">
                <TextArea id="jwt-payload" value={payload} onChange={(e) => setPayload(e.target.value)} rows={6} />
              </Field>
              <Field label="Secret" htmlFor="jwt-secret" hint="Used as UTF-8 bytes unless the box below is ticked. It stays on this page.">
                <Input id="jwt-secret" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="your-256-bit-secret" autoComplete="off" autoFocus />
              </Field>
              {base64Box}
            </div>
            <div className="space-y-4">
              <Output label="Signed token" value={signed.data ?? ''} placeholder="header.payload.signature appears once there is a secret" rows={10} fileName="jwt.txt" />
              {signed.error ? (
                <Callout tone="error">{signed.error}</Callout>
              ) : weak ? (
                <Callout tone="info">
                  This secret is {secretLength} {secretLength === 1 ? 'byte' : 'bytes'}. {alg} keys should be at least {HS[alg].bytes} bytes (RFC 7518 §3.2); a shorter one can be guessed offline from a single token.
                </Callout>
              ) : (
                <Callout tone="info">
                  The header and payload are compacted, Base64URL-encoded and signed with HMAC-{HS[alg].hash}. Anyone can read the payload; the signature only stops it being changed.
                </Callout>
              )}
            </div>
          </TwoPane>
        ) : (
          <TwoPane>
            <div className="space-y-4">
              <Field label="Token" htmlFor="jwt-token">
                <TextArea id="jwt-token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.dBjftJeZ4CVP" rows={7} autoFocus />
              </Field>
              <Field
                label="Secret or public key"
                htmlFor="jwt-key"
                hint="HS256, HS384, HS512: the shared secret. RS256, ES256: the public key as PEM (BEGIN PUBLIC KEY) or JWK."
              >
                <TextArea id="jwt-key" value={key} onChange={(e) => setKey(e.target.value)} placeholder="your-256-bit-secret" rows={4} />
              </Field>
              {base64Box}
            </div>
            <div className="space-y-4">
              {verified.error ? (
                <Callout tone="error">{verified.error}</Callout>
              ) : !v ? (
                <Callout tone="info">Paste a token and the secret or public key it should verify against.</Callout>
              ) : !v.valid ? (
                <Callout tone="error">Signature does not match ({v.alg}). The key is wrong, or the token was changed after it was signed.</Callout>
              ) : v.exp !== null && v.exp <= now ? (
                <Callout tone="error">Signature is valid ({v.alg}), but the token expired {shortDate(v.exp)}.</Callout>
              ) : v.nbf !== null && v.nbf > now ? (
                <Callout tone="info">Signature is valid ({v.alg}), but the token is not valid until {shortDate(v.nbf)}.</Callout>
              ) : (
                <Callout tone="success">
                  Signature is valid ({v.alg}){v.exp !== null ? `, and the token does not expire until ${shortDate(v.exp)}` : ''}.
                </Callout>
              )}
              <Output label="Header" value={v?.header ?? ''} placeholder="Algorithm and token type" rows={4} />
              <Output label="Payload" value={v?.payload ?? ''} placeholder="Claims" rows={7} fileName="payload.json" mime="application/json" />
            </div>
          </TwoPane>
        )}
      </Panel>
    </ToolPage>
  );
}
