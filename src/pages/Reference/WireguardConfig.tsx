import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { x25519 } from '@noble/curves/ed25519.js';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, EmptyState, Field, GenerateButton, Input, KeyValueList, Output, Panel, Segmented, TwoPane } from '../../ui';
import { formatIpv4, parseIpv4, parseIpv6 } from '../../utils/ipAddress';
import { plural } from '../../utils/text';

/* ---- Logic (pure apart from key generation; exercised by scripts/check-requested1.mjs) */

const toB64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));

/** A WireGuard key: 32 bytes as 44 Base64 characters, the form `wg genkey` prints. */
function decodeKey(text: string): Uint8Array {
  const s = text.trim();
  let bytes: Uint8Array | null = null;
  try {
    if (/^[A-Za-z0-9+/]{43}=$/.test(s)) bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  } catch {
    bytes = null;
  }
  if (!bytes || bytes.length !== 32) throw new Error('A WireGuard key is 32 bytes written as 44 Base64 characters ending in "=".');
  return bytes;
}

/** `wg pubkey`: the X25519 public key of a private key. X25519 clamps the scalar itself (RFC 7748 §5). */
const publicKeyFor = (privateKey: string) => toB64(x25519.getPublicKey(decodeKey(privateKey)));

/** `wg genkey`: 32 random bytes, clamped as RFC 7748 §5 describes. */
function newPrivateKey(): string {
  const k = crypto.getRandomValues(new Uint8Array(32));
  k[0] &= 248;
  k[31] = (k[31] & 127) | 64;
  return toB64(k);
}

/** `wg genpsk`: 32 random bytes. */
const newPresharedKey = () => toB64(crypto.getRandomValues(new Uint8Array(32)));

interface PeerKeys {
  privateKey: string;
  publicKey: string;
  presharedKey: string;
}

function newPeerKeys(): PeerKeys {
  const privateKey = newPrivateKey();
  return { privateKey, publicKey: publicKeyFor(privateKey), presharedKey: newPresharedKey() };
}

type AllowedMode = 'full' | 'tunnel' | 'custom';

interface WgSettings {
  endpoint: string;
  port: string;
  /** The server's tunnel address with the tunnel's prefix: 10.0.0.1/24. */
  address: string;
  peers: string;
  allowedMode: AllowedMode;
  allowedCustom: string;
  dns: string;
  keepalive: string;
  presharedKeys: boolean;
}

type WgErrors = Partial<Record<keyof WgSettings, string>>;

const MAX_PEERS = 50;

/** "10.0.0.0/24" or "fd00::/64". Throws with a readable message. */
function checkCidr(entry: string): string {
  const [ip, prefix, extra] = entry.split('/');
  if (extra !== undefined || prefix === undefined || !/^\d{1,3}$/.test(prefix)) throw new Error(`"${entry}" is not a range such as 10.0.0.0/24 or ::/0.`);
  const v6 = ip.includes(':');
  if (v6) parseIpv6(ip);
  else parseIpv4(ip);
  if (Number(prefix) > (v6 ? 128 : 32)) throw new Error(`"${entry}" has a prefix longer than ${v6 ? 128 : 32}.`);
  return `${ip}/${prefix}`;
}

/** The server address, the tunnel network and one /32 per peer, skipping the network, broadcast and server addresses. */
function planAddresses(range: string, peerCount: number): { server: string; network: string; peers: string[] } {
  const [ipText, prefixText, extra] = range.trim().split('/');
  if (extra !== undefined || prefixText === undefined) throw new Error('Write the server address with the tunnel prefix, for example 10.0.0.1/24.');
  const ip = parseIpv4(ipText);
  const prefix = Number(prefixText);
  if (!/^\d{1,2}$/.test(prefixText) || prefix > 30) throw new Error('The prefix length is a number from 0 to 30.');
  const size = 2 ** (32 - prefix);
  const network = ip - (ip % size);
  const broadcast = network + size - 1;
  if (ip === network || ip === broadcast) throw new Error(`${formatIpv4(ip)} is the ${ip === network ? 'network' : 'broadcast'} address of this range. Use a host address such as ${formatIpv4(network + 1)}.`);
  if (peerCount > size - 3) throw new Error(`A /${prefix} has room for ${plural(size - 3, 'peer')} besides the server.`);
  const peers: string[] = [];
  for (let a = network + 1; peers.length < peerCount; a++) if (a !== ip) peers.push(`${formatIpv4(a)}/32`);
  return { server: `${formatIpv4(ip)}/${prefix}`, network: `${formatIpv4(network)}/${prefix}`, peers };
}

const HOST = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*$/;

/** host:port as wg expects it; an IPv6 literal goes in brackets. */
function endpointFor(host: string, port: number): string {
  const h = host.trim().replace(/^\[(.*)\]$/, '$1');
  if (/^[0-9a-f:.]+$/i.test(h) && h.includes(':')) {
    parseIpv6(h);
    return `[${h}]:${port}`;
  }
  if (!HOST.test(h)) throw new Error('Enter a host name or IP address, without a scheme or port, for example vpn.example.com.');
  return `${h}:${port}`;
}

/** Every config as text, or the errors that stop them. Blank required fields stop the build without an error. */
function buildWireguard(s: WgSettings, server: PeerKeys, peerKeys: PeerKeys[]): { server: string; peers: string[]; errors: WgErrors } {
  const errors: WgErrors = {};
  const attempt = <T,>(key: keyof WgSettings, fn: () => T): T | undefined => {
    try {
      return fn();
    } catch (e) {
      errors[key] = (e as Error).message;
      return undefined;
    }
  };

  const port = Number(s.port);
  if (!/^\d{1,5}$/.test(s.port.trim()) || port < 1 || port > 65535) errors.port = 'The port is a number from 1 to 65535.';
  const count = Number(s.peers);
  if (!/^\d{1,3}$/.test(s.peers.trim()) || count < 1 || count > MAX_PEERS) errors.peers = `Enter a number of peers from 1 to ${MAX_PEERS}.`;
  const endpoint = s.endpoint.trim() && !errors.port ? attempt('endpoint', () => endpointFor(s.endpoint, port)) : undefined;
  const plan = s.address.trim() && !errors.peers ? attempt('address', () => planAddresses(s.address, count)) : undefined;
  const keepalive = s.keepalive.trim();
  if (keepalive && (!/^\d{1,5}$/.test(keepalive) || Number(keepalive) > 65535)) errors.keepalive = 'Enter a number of seconds from 0 to 65535, or leave it blank.';
  const dns = s.dns.split(',').map((d) => d.trim()).filter(Boolean);
  if (dns.some((d) => /\s/.test(d))) errors.dns = 'Separate DNS servers with commas.';

  let allowed: string | undefined;
  if (s.allowedMode === 'full') allowed = '0.0.0.0/0, ::/0';
  else if (s.allowedMode === 'tunnel') allowed = plan?.network;
  else {
    const entries = s.allowedCustom.split(',').map((e) => e.trim()).filter(Boolean);
    if (entries.length) allowed = attempt('allowedCustom', () => entries.map(checkCidr).join(', '));
  }

  if (!endpoint || !plan || !allowed || Object.keys(errors).length) return { server: '', peers: [], errors };

  const psk = (k: PeerKeys) => (s.presharedKeys ? [`PresharedKey = ${k.presharedKey}`] : []);
  const serverText = [
    '[Interface]',
    `Address = ${plan.server}`,
    `ListenPort = ${port}`,
    `PrivateKey = ${server.privateKey}`,
    ...plan.peers.flatMap((addr, i) => ['', `[Peer]`, `# Peer ${i + 1}`, `PublicKey = ${peerKeys[i].publicKey}`, ...psk(peerKeys[i]), `AllowedIPs = ${addr}`]),
  ].join('\n');

  const peers = plan.peers.map((addr, i) =>
    [
      '[Interface]',
      `PrivateKey = ${peerKeys[i].privateKey}`,
      `Address = ${addr}`,
      ...(dns.length ? [`DNS = ${dns.join(', ')}`] : []),
      '',
      '[Peer]',
      `PublicKey = ${server.publicKey}`,
      ...psk(peerKeys[i]),
      `Endpoint = ${endpoint}`,
      `AllowedIPs = ${allowed}`,
      ...(keepalive && Number(keepalive) > 0 ? [`PersistentKeepalive = ${Number(keepalive)}`] : []),
    ].join('\n')
  );

  return { server: `${serverText}\n`, peers: peers.map((p) => `${p}\n`), errors };
}

/* ---- Page -------------------------------------------------------------- */

const DEFAULTS: WgSettings = {
  endpoint: '',
  port: '51820',
  address: '10.0.0.1/24',
  peers: '3',
  allowedMode: 'full',
  allowedCustom: '',
  dns: '1.1.1.1',
  keepalive: '25',
  presharedKeys: true,
};

const freshKeys = (n: number) => ({ server: newPeerKeys(), peers: Array.from({ length: n }, newPeerKeys) });

export default function WireguardConfig() {
  const [s, setS] = useState<WgSettings>(DEFAULTS);
  const [keys, setKeys] = useState(() => freshKeys(Number(DEFAULTS.peers)));
  const [serverKeyText, setServerKeyText] = useState('');
  const [deriveText, setDeriveText] = useState('');
  const [qr, setQr] = useState<string[]>([]);

  const set = <K extends keyof WgSettings>(key: K, value: WgSettings[K]) => setS((p) => ({ ...p, [key]: value }));
  const setPeers = (value: string) => {
    set('peers', value);
    const n = Math.min(MAX_PEERS, Number(value) || 0);
    setKeys((k) => (k.peers.length >= n ? k : { ...k, peers: [...k.peers, ...Array.from({ length: n - k.peers.length }, newPeerKeys)] }));
  };

  // An existing server key replaces the generated one, so new peers can join a running server.
  const serverKey = useMemo(() => {
    if (!serverKeyText.trim()) return { keys: keys.server, error: '' };
    try {
      return { keys: { ...keys.server, privateKey: serverKeyText.trim(), publicKey: publicKeyFor(serverKeyText) }, error: '' };
    } catch (e) {
      return { keys: null, error: (e as Error).message };
    }
  }, [serverKeyText, keys.server]);

  const built = useMemo(
    () => (serverKey.keys ? buildWireguard(s, serverKey.keys, keys.peers) : { server: '', peers: [], errors: {} as WgErrors }),
    [s, serverKey.keys, keys.peers]
  );

  const peersKey = built.peers.join('\0');
  useEffect(() => {
    let live = true;
    const configs = peersKey ? peersKey.split('\0') : [];
    Promise.all(configs.map((c) => QRCode.toDataURL(c, { width: 240, margin: 1, errorCorrectionLevel: 'M' }))).then(
      (urls) => live && setQr(urls),
      () => live && setQr([])
    );
    return () => {
      live = false;
    };
  }, [peersKey]);

  const derived = useMemo(() => {
    if (!deriveText.trim()) return { value: '', error: '' };
    try {
      return { value: publicKeyFor(deriveText), error: '' };
    } catch (e) {
      return { value: '', error: (e as Error).message };
    }
  }, [deriveText]);

  const e = built.errors;
  const waiting = Object.keys(e).length || serverKey.error ? 'Fix the settings to see the configs' : 'Fill in the endpoint and addresses to see the configs';

  return (
    <ToolPage id="wireguard">
      <Callout tone="info">Keys are generated in this browser with X25519 and are never sent anywhere. Nothing is stored: reloading the page makes new keys.</Callout>

      <Panel title="Settings" actions={<GenerateButton size="sm" variant="secondary" label="New keys" onClick={() => setKeys(freshKeys(Math.max(keys.peers.length, 1)))} />}>
        <TwoPane>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field label="Server endpoint" htmlFor="wg-endpoint" hint="The public host name or IP address clients connect to." error={e.endpoint}>
                <Input id="wg-endpoint" value={s.endpoint} onChange={(ev) => set('endpoint', ev.target.value)} placeholder="vpn.example.com" maxLength={253} autoComplete="off" spellCheck={false} autoFocus />
              </Field>
              <Field label="Listen port" htmlFor="wg-port" error={e.port}>
                <Input id="wg-port" inputMode="numeric" value={s.port} onChange={(ev) => set('port', ev.target.value)} placeholder="51820" maxLength={5} autoComplete="off" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field label="Server tunnel address" htmlFor="wg-address" hint="The server's address inside the tunnel, with the tunnel's prefix. Peers get the next free addresses." error={e.address}>
                <Input id="wg-address" value={s.address} onChange={(ev) => set('address', ev.target.value)} placeholder="10.0.0.1/24" maxLength={18} autoComplete="off" />
              </Field>
              <Field label="Peers" htmlFor="wg-peers" hint={`Up to ${MAX_PEERS}.`} error={e.peers}>
                <Input id="wg-peers" inputMode="numeric" value={s.peers} onChange={(ev) => setPeers(ev.target.value)} placeholder="3" maxLength={3} autoComplete="off" />
              </Field>
            </div>
            <Field label="Server private key (optional)" htmlFor="wg-server-key" hint="Paste the key of a running server to add peers to it. Blank uses a new key." error={serverKey.error || undefined}>
              <Input id="wg-server-key" value={serverKeyText} onChange={(ev) => setServerKeyText(ev.target.value)} placeholder="Generated" maxLength={60} autoComplete="off" spellCheck={false} />
            </Field>
          </div>

          <div className="space-y-4">
            <Field label="Peer AllowedIPs" hint="What each peer sends through the tunnel.">
              <Segmented
                label="Peer AllowedIPs"
                value={s.allowedMode}
                onChange={(v) => set('allowedMode', v)}
                options={[
                  { value: 'full', label: 'All traffic' },
                  { value: 'tunnel', label: 'Tunnel only' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
            </Field>
            {s.allowedMode === 'custom' && (
              <Field label="Custom AllowedIPs" htmlFor="wg-allowed" hint="Comma-separated ranges, for example 10.0.0.0/24, 192.168.1.0/24." error={e.allowedCustom}>
                <Input id="wg-allowed" value={s.allowedCustom} onChange={(ev) => set('allowedCustom', ev.target.value)} placeholder="10.0.0.0/24, 192.168.1.0/24" autoComplete="off" spellCheck={false} />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field label="DNS (optional)" htmlFor="wg-dns" hint="Comma-separated. Blank keeps the peer's own DNS." error={e.dns}>
                <Input id="wg-dns" value={s.dns} onChange={(ev) => set('dns', ev.target.value)} placeholder="1.1.1.1" autoComplete="off" spellCheck={false} />
              </Field>
              <Field label="Keepalive (s)" htmlFor="wg-keepalive" hint="25 suits NAT." error={e.keepalive}>
                <Input id="wg-keepalive" inputMode="numeric" value={s.keepalive} onChange={(ev) => set('keepalive', ev.target.value)} placeholder="25" maxLength={5} autoComplete="off" />
              </Field>
            </div>
            <Checkbox label="Add a preshared key for each peer" checked={s.presharedKeys} onChange={(ev) => set('presharedKeys', ev.target.checked)} />
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Server">
        <div className="space-y-3">
          <Output label="wg0.conf" value={built.server} placeholder={waiting} rows={14} wrap={false} fileName="wg0.conf" />
          <p className="text-xs text-muted">
            Save as /etc/wireguard/wg0.conf and start it with wg-quick up wg0. For the All traffic option the server must also forward and masquerade the peers’ traffic (for example
            net.ipv4.ip_forward=1 and a NAT rule); those lines depend on its firewall and network interface, so they are not added here.
          </p>
        </div>
      </Panel>

      <Panel title="Peers">
        {built.peers.length === 0 ? (
          <EmptyState>{waiting}</EmptyState>
        ) : (
          <div className="space-y-6">
            {built.peers.map((config, i) => (
              <div key={i} className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
                <Output label={`Peer ${i + 1}`} value={config} rows={11} wrap={false} fileName={`peer${i + 1}.conf`} />
                <div className="flex flex-col items-center justify-center gap-1">
                  {qr[i] ? (
                    <img src={qr[i]} alt={`QR code of the peer ${i + 1} config`} width={180} height={180} className="rounded border border-line bg-white" />
                  ) : (
                    <div className="h-[180px] w-[180px] rounded border border-line bg-surface" aria-hidden="true" />
                  )}
                  <span className="text-xs text-muted">Scan in the WireGuard app</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Public key from a private key">
        <TwoPane>
          <Field label="Private key" htmlFor="wg-derive" hint="The same result as wg pubkey." error={derived.error || undefined}>
            <Input id="wg-derive" value={deriveText} onChange={(ev) => setDeriveText(ev.target.value)} placeholder="44 Base64 characters" maxLength={60} autoComplete="off" spellCheck={false} />
          </Field>
          <Output label="Public key" copyText={derived.value}>
            {derived.value ? <KeyValueList items={[{ label: 'Public key', value: derived.value }]} /> : <EmptyState>Paste a private key</EmptyState>}
          </Output>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
