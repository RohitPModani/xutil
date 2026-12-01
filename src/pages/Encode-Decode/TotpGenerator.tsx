import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, ClearButton, CopyButton, EmptyState, Field, GenerateButton, Input, Output, Panel, PreviewBox, Segmented, Toolbar, TwoPane, ValueBlock } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { downloadUrl } from '../../utils/download';

// totp:start
type Algorithm = 'SHA1' | 'SHA256' | 'SHA512';
const HASHES: Record<Algorithm, string> = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 Base32. Spaces, hyphens, lower case and missing padding are accepted. */
function base32Decode(input: string): Uint8Array {
  const clean = input.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const c of clean) {
    const i = BASE32.indexOf(c);
    if (i === -1) throw new Error(`"${c}" is not a Base32 character. A secret uses the letters A to Z and the digits 2 to 7.`);
    value = ((value << 5) | i) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 0xff);
    }
  }
  if (out.length === 0) throw new Error('That secret is too short to hold a single byte.');
  return Uint8Array.from(out);
}

function base32Encode(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(value >>> bits) & 31];
    }
  }
  if (bits) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/** RFC 4226 HOTP: HMAC over the 8-byte counter, dynamically truncated to `digits`. */
async function hotp(key: Uint8Array, counter: number, digits: number, algorithm: Algorithm): Promise<string> {
  const message = new DataView(new ArrayBuffer(8));
  message.setUint32(0, Math.floor(counter / 2 ** 32));
  message.setUint32(4, counter >>> 0);
  const hmacKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: HASHES[algorithm] }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, message));
  const at = mac[mac.length - 1] & 0x0f;
  const code = (mac[at] & 0x7f) * 2 ** 24 + (mac[at + 1] << 16) + (mac[at + 2] << 8) + mac[at + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

/** RFC 6238 TOTP: HOTP with the counter set to the number of whole periods since the Unix epoch. */
const totp = (key: Uint8Array, unixSeconds: number, period: number, digits: number, algorithm: Algorithm) =>
  hotp(key, Math.floor(unixSeconds / period), digits, algorithm);

interface OtpConfig {
  secret: string;
  issuer: string;
  account: string;
  digits: number;
  period: number;
  algorithm: Algorithm;
}

/** The Key URI format authenticator apps read from a QR code: otpauth://totp/Issuer:account?secret=… */
function parseOtpauth(uri: string): OtpConfig {
  const m = /^otpauth:\/\/([^/?#]+)\/([^?#]*)\?([^#]*)/i.exec(uri.trim());
  if (!m) throw new Error('Not an otpauth URI. It should look like otpauth://totp/Issuer:account?secret=….');
  if (m[1].toLowerCase() !== 'totp') throw new Error(`This is an otpauth "${m[1]}" key. Only time-based (totp) keys are supported.`);
  const query = new URLSearchParams(m[3]);
  let label: string;
  try {
    label = decodeURIComponent(m[2]);
  } catch {
    throw new Error('The label in this URI has a broken percent-escape.');
  }
  const secret = query.get('secret');
  if (!secret) throw new Error('This URI has no secret parameter.');
  const digits = Number(query.get('digits') ?? 6);
  if (digits !== 6 && digits !== 8) throw new Error('The digits parameter must be 6 or 8.');
  const period = Number(query.get('period') ?? 30);
  if (!Number.isInteger(period) || period < 1) throw new Error('The period parameter must be a whole number of seconds.');
  const algorithm = (query.get('algorithm') ?? 'SHA1').toUpperCase();
  if (!(algorithm in HASHES)) throw new Error(`Algorithm ${algorithm} is not supported. Use SHA1, SHA256 or SHA512.`);
  const colon = label.indexOf(':');
  return {
    secret,
    issuer: query.get('issuer') ?? (colon === -1 ? '' : label.slice(0, colon)),
    account: (colon === -1 ? label : label.slice(colon + 1)).trim(),
    digits,
    period,
    algorithm: algorithm as Algorithm,
  };
}

function buildOtpauth(c: OtpConfig): string {
  const label = [c.issuer, c.account].filter(Boolean).map(encodeURIComponent).join(':');
  const issuer = c.issuer ? `&issuer=${encodeURIComponent(c.issuer)}` : '';
  return `otpauth://totp/${label}?secret=${c.secret}${issuer}&algorithm=${c.algorithm}&digits=${c.digits}&period=${c.period}`;
}

/** 160 random bits, the length RFC 4226 recommends, as 32 Base32 characters. */
const randomSecret = () => base32Encode(crypto.getRandomValues(new Uint8Array(20)));
// totp:end

type Digits = '6' | '8';

const NO_CODES = { current: '', next: '' };

export default function TotpGenerator() {
  const [input, setInput] = useState('');
  const [issuer, setIssuer] = useState('');
  const [account, setAccount] = useState('');
  const [digits, setDigits] = useState<Digits>('6');
  const [periodText, setPeriodText] = useState('30');
  const [algorithm, setAlgorithm] = useState<Algorithm>('SHA1');
  const [uriError, setUriError] = useState('');
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [codes, setCodes] = useState(NO_CODES);
  const [qr, setQr] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 250);
    return () => window.clearInterval(timer);
  }, []);

  // An otpauth URI is unpacked into the fields, so the fields are always what the code is made from.
  const onSecret = (text: string) => {
    setUriError('');
    if (!/^\s*otpauth:/i.test(text)) {
      setInput(text);
      return;
    }
    try {
      const c = parseOtpauth(text);
      setInput(c.secret);
      setIssuer(c.issuer);
      setAccount(c.account);
      setDigits(String(c.digits) as Digits);
      setPeriodText(String(c.period));
      setAlgorithm(c.algorithm);
    } catch (e) {
      setInput(text);
      setUriError(getErrorMessage(e, 'Could not read this otpauth URI.'));
    }
  };

  const secret = useMemo(() => {
    if (!input.trim() || uriError) return { key: null, error: uriError };
    try {
      return { key: base32Decode(input), error: '' };
    } catch (e) {
      return { key: null, error: getErrorMessage(e, 'Not a Base32 secret.') };
    }
  }, [input, uriError]);

  const period = Number(periodText);
  const periodOk = Number.isInteger(period) && period >= 1 && period <= 86_400;
  const key = periodOk ? secret.key : null;
  const counter = periodOk ? Math.floor(now / period) : 0;
  const remaining = periodOk ? period - (now % period) : 0;

  useEffect(() => {
    if (!key) {
      setCodes(NO_CODES);
      return;
    }
    let live = true;
    // The start of this period and of the next one, so the effect runs once per period, not once per tick.
    Promise.all([counter, counter + 1].map((c) => totp(key, c * period, period, Number(digits), algorithm)))
      .then(([current, next]) => live && setCodes({ current, next }))
      .catch(() => live && setCodes(NO_CODES));
    return () => {
      live = false;
    };
  }, [key, counter, period, digits, algorithm]);

  const uri = useMemo(
    () => (key ? buildOtpauth({ secret: base32Encode(key), issuer: issuer.trim(), account: account.trim(), digits: Number(digits), period, algorithm }) : ''),
    [key, issuer, account, digits, period, algorithm]
  );
  const qrUri = useDeferredValue(uri);

  useEffect(() => {
    if (!qrUri) {
      setQr('');
      return;
    }
    let live = true;
    QRCode.toDataURL(qrUri, { width: 480, margin: 1, errorCorrectionLevel: 'M' })
      .then((png) => live && setQr(png))
      .catch(() => live && setQr(''));
    return () => {
      live = false;
    };
  }, [qrUri]);

  const clear = () => {
    setInput('');
    setIssuer('');
    setAccount('');
    setUriError('');
    setDigits('6');
    setPeriodText('30');
    setAlgorithm('SHA1');
  };

  const fill = codes.current && periodOk ? (remaining / period) * 100 : 0;

  return (
    <ToolPage id="totp">
      <Panel
        title="Code"
        actions={
          <>
            <GenerateButton size="sm" variant="ghost" label="Random secret" onClick={() => onSecret(randomSecret())} />
            <ClearButton onClick={clear} disabled={!input && !issuer && !account} />
          </>
        }
      >
        <TwoPane>
          <div className="space-y-4">
            <Field label="Secret" htmlFor="totp-secret" hint="Base32, as shown under a setup QR code. Paste an otpauth:// URI here to unpack it." error={secret.error}>
              <Input id="totp-secret" value={input} onChange={(e) => onSecret(e.target.value)} placeholder="JBSWY3DPEHPK3PXP" autoComplete="off" spellCheck={false} autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Digits">
                <Segmented
                  label="Digits"
                  value={digits}
                  onChange={setDigits}
                  options={[
                    { value: '6', label: '6' },
                    { value: '8', label: '8' },
                  ]}
                />
              </Field>
              <Field label="Period (seconds)" htmlFor="totp-period" error={periodOk ? undefined : 'A whole number from 1 to 86400.'}>
                <Input id="totp-period" type="number" min={1} max={86400} inputMode="numeric" value={periodText} onChange={(e) => setPeriodText(e.target.value)} />
              </Field>
            </div>
            <Field label="Algorithm" hint="Almost every service uses SHA-1, 6 digits and 30 seconds. Change these only if the setup page says so.">
              <Segmented
                label="Algorithm"
                value={algorithm}
                onChange={setAlgorithm}
                options={[
                  { value: 'SHA1', label: 'SHA-1' },
                  { value: 'SHA256', label: 'SHA-256' },
                  { value: 'SHA512', label: 'SHA-512' },
                ]}
              />
            </Field>
          </div>

          <div>
            <div className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Current code</div>
            <ValueBlock value={codes.current} actions={<CopyButton text={codes.current} size="md" variant="primary" />} />
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{codes.current ? `Changes in ${remaining} s` : 'Enter a secret to see its code'}</span>
                <span className="font-mono text-ink">{codes.next ? `next ${codes.next}` : ''}</span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-surface" aria-hidden="true">
                <div className="h-1.5 rounded-full bg-primary" style={{ width: `${fill}%` }} />
              </div>
            </div>
            <p className="mt-3 text-xs text-muted">
              The code depends on this device's clock. If a service rejects it, check that the clock is set automatically. Codes are computed on this page; the secret is not stored or sent.
            </p>
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Set up an authenticator app">
        <TwoPane>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Issuer" htmlFor="totp-issuer" hint="The service name.">
                <Input id="totp-issuer" mono={false} value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Example" />
              </Field>
              <Field label="Account" htmlFor="totp-account" hint="Usually an email address.">
                <Input id="totp-account" mono={false} value={account} onChange={(e) => setAccount(e.target.value)} placeholder="alice@example.com" />
              </Field>
            </div>
            <Output label="otpauth URI" value={uri} rows={4} placeholder="The key URI for the secret above appears here" />
          </div>
          <div>
            <PreviewBox height="h-64">
              {qr ? (
                <img src={qr} alt="QR code of the otpauth URI" width={240} height={240} className="h-auto max-h-full w-auto rounded" />
              ) : (
                <EmptyState>A QR code for the secret above appears here</EmptyState>
              )}
            </PreviewBox>
            <Toolbar className="mt-3">
              <Button disabled={!qr} icon={<Download className="h-4 w-4" aria-hidden="true" />} onClick={() => downloadUrl(qr, 'totp-qr.png')}>
                Download PNG
              </Button>
            </Toolbar>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
