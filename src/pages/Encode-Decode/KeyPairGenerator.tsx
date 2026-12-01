import { useEffect, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Field, GenerateButton, Input, Output, Panel, Segmented, TwoPane, type SegmentedOption } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

// keys:start
type KeyType = 'rsa-2048' | 'rsa-3072' | 'rsa-4096' | 'ed25519';

const toB64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const fromB64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const pem = (label: string, der: Uint8Array, width = 64) =>
  `-----BEGIN ${label}-----\n${toB64(der)
    .match(new RegExp(`.{1,${width}}`, 'g'))!
    .join('\n')}\n-----END ${label}-----\n`;

/* ---- SSH wire encoding (RFC 4251 §5) ------------------------------------ */

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u32 = (n: number) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const sshString = (value: Uint8Array | string) => {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return concat(u32(bytes.length), bytes);
};
/** An unsigned big-endian integer as an mpint: no leading zeros, plus one 0x00 when the top bit is set. */
const mpint = (value: Uint8Array) => {
  let i = 0;
  while (i < value.length - 1 && value[i] === 0) i++;
  const trimmed = value.subarray(i);
  return sshString(trimmed[0] & 0x80 ? concat(Uint8Array.of(0), trimmed) : trimmed);
};

const isRsa = (jwk: JsonWebKey) => jwk.kty === 'RSA';
const field = (jwk: JsonWebKey, name: 'n' | 'e' | 'd' | 'p' | 'q' | 'qi' | 'x') => fromB64Url(jwk[name] ?? '');
const sshType = (jwk: JsonWebKey) => (isRsa(jwk) ? 'ssh-rsa' : 'ssh-ed25519');

/** The key blob that follows the type name in an authorized_keys line (RFC 4253 §6.6, RFC 8709 §4). */
const sshPublicBlob = (jwk: JsonWebKey) =>
  isRsa(jwk) ? concat(sshString('ssh-rsa'), mpint(field(jwk, 'e')), mpint(field(jwk, 'n'))) : concat(sshString('ssh-ed25519'), sshString(field(jwk, 'x')));

const cleanComment = (comment: string) => comment.replace(/[\r\n]+/g, ' ').trim();

const sshPublicLine = (jwk: JsonWebKey, comment: string) => `${sshType(jwk)} ${toB64(sshPublicBlob(jwk))}${cleanComment(comment) ? ` ${cleanComment(comment)}` : ''}`;

/** SHA-256 of the public blob, unpadded Base64: the form `ssh-keygen -l` and `known_hosts` tooling show. */
async function sshFingerprint(jwk: JsonWebKey): Promise<string> {
  return `SHA256:${toB64(new Uint8Array(await crypto.subtle.digest('SHA-256', sshPublicBlob(jwk)))).replace(/=+$/, '')}`;
}

function keyBits(jwk: JsonWebKey): number {
  if (!isRsa(jwk)) return 256;
  const n = field(jwk, 'n');
  let i = 0;
  while (i < n.length - 1 && n[i] === 0) i++;
  return (n.length - i - 1) * 8 + (32 - Math.clz32(n[i]));
}

/** One line of `ssh-keygen -lf key.pub` output. */
const fingerprintLine = (jwk: JsonWebKey, fingerprint: string, comment: string) =>
  `${keyBits(jwk)} ${fingerprint} ${cleanComment(comment) || 'no comment'} (${isRsa(jwk) ? 'RSA' : 'ED25519'})`;

/**
 * An unencrypted private key in OpenSSH's own format (PROTOCOL.key, "openssh-key-v1").
 * `checkint` is the random word ssh writes twice so a wrong passphrase can be detected.
 */
function opensshPrivateKey(jwk: JsonWebKey, comment: string, checkint: number): string {
  const f = (name: Parameters<typeof field>[1]) => field(jwk, name);
  const secret = isRsa(jwk)
    ? concat(sshString('ssh-rsa'), mpint(f('n')), mpint(f('e')), mpint(f('d')), mpint(f('qi')), mpint(f('p')), mpint(f('q')))
    : concat(sshString('ssh-ed25519'), sshString(f('x')), sshString(concat(f('d'), f('x'))));
  const body = concat(u32(checkint), u32(checkint), secret, sshString(cleanComment(comment)));
  // Padded with 1, 2, 3… to the cipher block size, which is 8 for "none".
  const padding = Uint8Array.from({ length: (8 - (body.length % 8)) % 8 }, (_, i) => i + 1);
  const file = concat(
    new TextEncoder().encode('openssh-key-v1\0'),
    sshString('none'),
    sshString('none'),
    sshString(''),
    u32(1),
    sshString(sshPublicBlob(jwk)),
    sshString(concat(body, padding))
  );
  return pem('OPENSSH PRIVATE KEY', file, 70);
}

interface Material {
  /** The private key as a JWK: the source for both SSH formats. */
  jwk: JsonWebKey;
  pkcs8: string;
  spki: string;
  fingerprint: string;
  checkint: number;
}

async function exportPair(pair: CryptoKeyPair): Promise<Material> {
  const subtle = crypto.subtle;
  const [pkcs8, spki, jwk] = await Promise.all([subtle.exportKey('pkcs8', pair.privateKey), subtle.exportKey('spki', pair.publicKey), subtle.exportKey('jwk', pair.privateKey)]);
  return {
    jwk,
    pkcs8: pem('PRIVATE KEY', new Uint8Array(pkcs8)),
    spki: pem('PUBLIC KEY', new Uint8Array(spki)),
    fingerprint: await sshFingerprint(jwk),
    checkint: crypto.getRandomValues(new Uint32Array(1))[0],
  };
}

function generatePair(type: KeyType): Promise<CryptoKeyPair> {
  if (type === 'ed25519') return crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;
  // RSASSA-PKCS1-v1_5 exports with the plain rsaEncryption OID, so the key is not tied to one use.
  return crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: Number(type.slice(4)), publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' }, true, ['sign', 'verify']);
}
// keys:end

const RSA_OPTIONS: SegmentedOption<KeyType>[] = [
  { value: 'rsa-2048', label: 'RSA 2048' },
  { value: 'rsa-3072', label: 'RSA 3072' },
  { value: 'rsa-4096', label: 'RSA 4096' },
];
const ED25519_OPTION: SegmentedOption<KeyType> = { value: 'ed25519', label: 'Ed25519' };

export default function KeyPairGenerator() {
  const [type, setType] = useState<KeyType>('rsa-2048');
  const [comment, setComment] = useState('');
  const [hasEd25519, setHasEd25519] = useState(false);
  const [material, setMaterial] = useState<Material | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Ed25519 reached WebCrypto late; offer it only where a key can really be made.
  useEffect(() => {
    let live = true;
    generatePair('ed25519').then(
      () => live && setHasEd25519(true),
      () => undefined
    );
    return () => {
      live = false;
    };
  }, []);

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      setMaterial(await exportPair(await generatePair(type)));
    } catch (e) {
      setMaterial(null);
      setError(getErrorMessage(e, 'This browser could not generate that key.'));
    }
    setBusy(false);
  };

  const jwk = material?.jwk;
  const name = jwk ? (isRsa(jwk) ? 'id_rsa' : 'id_ed25519') : 'id_rsa';
  const made = jwk ? (isRsa(jwk) ? `RSA ${keyBits(jwk)}` : 'Ed25519') : '';
  const waiting = busy ? 'Generating…' : 'Press Generate';

  return (
    <ToolPage id="key_pair">
      <Panel title="Generate" actions={<GenerateButton size="sm" onClick={generate} loading={busy} label={material ? 'Generate another' : 'Generate'} />}>
        <div className="grid gap-4 md:grid-cols-[auto_1fr]">
          <Field label="Key type" hint={hasEd25519 ? 'Ed25519 is the usual choice for SSH. Use RSA where Ed25519 is not accepted.' : 'This browser cannot generate Ed25519 keys, so only RSA is offered.'}>
            <Segmented label="Key type" value={type} onChange={setType} options={hasEd25519 ? [...RSA_OPTIONS, ED25519_OPTION] : RSA_OPTIONS} />
          </Field>
          <Field label="Comment" htmlFor="key-comment" hint="Optional. Ends the public key line and is stored in the OpenSSH private key.">
            <Input id="key-comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="you@example.com" autoComplete="off" />
          </Field>
        </div>

        {error && (
          <Callout tone="error" className="mt-4">
            {error}
          </Callout>
        )}

        <TwoPane className="mt-4">
          <div className="space-y-4">
            <Output
              label={`Public key · OpenSSH${made ? ` · ${made}` : ''}`}
              value={jwk ? sshPublicLine(jwk, comment) : ''}
              placeholder={waiting}
              rows={5}
              fileName={`${name}.pub`}
            />
            <Output label="Fingerprint · ssh-keygen -lf" value={material && jwk ? fingerprintLine(jwk, material.fingerprint, comment) : ''} placeholder={waiting} rows={2} />
            <Output label="Public key · SPKI PEM" value={material?.spki ?? ''} placeholder={waiting} rows={6} wrap={false} fileName="public.pem" mime="application/x-pem-file" />
          </div>
          <div className="space-y-4">
            <Output
              label="Private key · OpenSSH"
              value={material && jwk ? opensshPrivateKey(jwk, comment, material.checkint) : ''}
              placeholder={waiting}
              rows={8}
              wrap={false}
              fileName={name}
            />
            <Output label="Private key · PKCS#8 PEM" value={material?.pkcs8 ?? ''} placeholder={waiting} rows={8} wrap={false} fileName="private.pem" mime="application/x-pem-file" />
          </div>
        </TwoPane>

        <Callout tone="info" className="mt-4">
          <p>
            Keys are made by this browser's WebCrypto and exist only on this page until you copy or download them. Both private keys are the same key in two formats, and neither has a passphrase: after saving, run <code>chmod 600 {name}</code> and <code>ssh-keygen -p -f {name}</code> to
            add one.
          </p>
          <p className="mt-1.5 text-muted">
            Use the OpenSSH file with <code>ssh</code>; use PKCS#8 with OpenSSL, JWT libraries and most language runtimes. Some OpenSSH builds, including the one shipped with macOS, cannot read an Ed25519 key in PKCS#8.
          </p>
        </Callout>
      </Panel>
    </ToolPage>
  );
}
