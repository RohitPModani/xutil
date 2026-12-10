import { useDeferredValue, useEffect, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, Input, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { HS, isHs, parseObject, secretBytes, signJwt, verifyJwt, type HsAlg, type Verified } from '../../utils/jwt';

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
