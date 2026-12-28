import { md5, sha256 } from 'hash-wasm';
import { area, num, randomInt, select, text, unit, type Specs } from './engine';
import { b64, fromB64, fromHex, hex } from './encode';

const url64 = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bitLength = (b: Uint8Array) => {
  const i = b.findIndex((x) => x !== 0);
  return i < 0 ? 0 : (b.length - i - 1) * 8 + 32 - Math.clz32(b[i]);
};
const DJANGO = 'abcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*(-_=+)';

/** RFC 7638: SHA-256 over the required members only, in alphabetical order, with no spaces. */
const thumbprint = async (j: Record<string, unknown>) => {
  const need = j.kty === 'RSA' ? ['e', 'kty', 'n'] : j.kty === 'EC' ? ['crv', 'kty', 'x', 'y'] : ['crv', 'kty', 'x'];
  return url64(fromHex(await sha256(JSON.stringify(Object.fromEntries(need.map((k) => [k, j[k]]))))));
};
const describeJwk = (j: Record<string, unknown>) => (j.kty === 'RSA' ? `RSA, ${bitLength(fromB64(String(j.n)))} bits` : j.kty === 'EC' ? `EC ${String(j.crv)}` : String(j.crv));
type Algo = { name: string; hash?: string; namedCurve?: string };
const subtle = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (e) {
    if ((e as Error).name === 'NotSupportedError') throw new Error('This browser cannot read that kind of key yet. Try a current version of Chrome, Firefox or Safari.');
    throw new Error('The key could not be read. Check that it was copied completely and is not damaged.');
  }
};

const specs: Specs = {
  'secret-key-generator': {
    fields: [
      select('f', 'Format', [['hex', 'Hex'], ['b64', 'Base64'], ['url', 'Base64URL'], ['laravel', 'Laravel APP_KEY'], ['django', 'Django SECRET_KEY']]),
      num('n', 'Length in bytes', 32, { min: 16, max: 128, int: true, when: (r) => r.f !== 'laravel' && r.f !== 'django' }),
    ],
    action: 'New key',
    run: ({ n, s }) => {
      if (s.f === 'django') {
        const key = Array.from({ length: 50 }, () => DJANGO[randomInt(DJANGO.length)]).join('');
        return { rows: [['Entropy', unit(50 * Math.log2(DJANGO.length), 'bits', 0)], ['Characters', 50]], text: key, textLabel: 'Key', note: 'In a .env file put this key in quotes, because it can hold # and $ signs.' };
      }
      const bytes = crypto.getRandomValues(new Uint8Array(s.f === 'laravel' ? 32 : n.n));
      const key = s.f === 'hex' ? hex(bytes) : s.f === 'url' ? url64(bytes) : s.f === 'laravel' ? `base64:${b64(bytes)}` : b64(bytes);
      return { rows: [['Entropy', unit(bytes.length * 8, 'bits')], ['Characters', key.length]], text: key, textLabel: 'Key' };
    },
    about: {
      seo: 'Secret Key Generator: Hex, Base64, Django',
      intro: 'A secret key generator for JWT signing secrets, API keys, Laravel APP_KEY and Django SECRET_KEY values, made in your browser as hex or Base64.',
      notes: [
        'The bytes come from crypto.getRandomValues, the browser’s cryptographic generator. Nothing is sent anywhere, and the key is gone when you close the tab.',
        'Every byte carries 8 bits of entropy. 32 bytes give 256 bits, which is enough for HS256 and for AES-256.',
        'A Laravel key is `base64:` followed by 32 random bytes in Base64. A Django key is 50 characters from the set Django itself uses, about 282 bits.',
        'Hex doubles the length and Base64 adds a third, but the entropy stays the same. It depends only on the number of random bytes.',
      ],
      example: '32 bytes as hex\n64 characters, 256 bits of entropy',
      faq: [
        ['How long should a JWT secret be?', 'At least as long as the hash: 32 bytes for HS256, 48 for HS384 and 64 for HS512.'],
        ['Is it safe to make a key on a web page?', 'This page makes it on your device and does not send it. For production keys, a command such as `openssl rand -hex 32` on the server itself is the cautious choice.'],
        ['Hex or Base64?', 'They hold the same bytes. Hex is easier to read and check. Base64 is shorter. Use what your framework expects.'],
      ],
    },
  },
  'hash-identifier': {
    fields: [text('t', 'Hash', '5f4dcc3b5aa765d61d8327deb882cf99', { hint: 'One hash, as it appears in the file or database.' })],
    lead: 'Most likely',
    run: ({ s }) => {
      const t = s.t.trim();
      if (t.length > 2000) throw new Error('That is too long for a hash. Paste one hash only.');
      const kinds: [string, string][] = [];
      let chars = 'Letters, digits and $ separators';
      let note = 'Hashes with a prefix name their own kind, so this reading is reliable.';
      let m: RegExpExecArray | null;
      if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(t)) {
        kinds.push(['JSON Web Token (JWT)', 'Three Base64URL parts joined by dots, and the first starts with eyJ']);
        chars = 'Base64URL and dots';
        note = 'This is a token, not a hash. Anyone can read its header and payload. Only the third part is a signature.';
      } else if ((m = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(t))) {
        kinds.push([`UUID, version ${m[1]}`, '32 hex digits in groups of 8, 4, 4, 4 and 12']);
        chars = 'Hexadecimal and dashes';
        note = 'A UUID is an identifier, not a password hash. Only versions 3 and 5 are made by hashing a name.';
      } else if ((m = /^\$2([abxy]?)\$(\d\d)\$[./A-Za-z0-9]{53}$/.exec(t))) {
        kinds.push([`bcrypt, cost ${Number(m[2])}`, `Starts with $2${m[1]}$, then the cost, a salt of 22 characters and a hash of 31`]);
        note = 'The cost is a power of two: each step up doubles the work of checking one password.';
      } else if ((m = /^\$(argon2(?:id|i|d))\$(?:v=\d+\$)?m=(\d+),t=(\d+),p=(\d+)\$/.exec(t))) {
        kinds.push([`Argon2 (${m[1]})`, `Memory ${m[2]} KiB, ${m[3]} passes, ${m[4]} threads`]);
      } else if (/^\$(scrypt|7)\$/.test(t)) {
        kinds.push(['scrypt', 'Starts with $scrypt$ or $7$']);
      } else if ((m = /^\$?pbkdf2[-_]?(sha\d+)?\$(\d+)\$/i.exec(t))) {
        kinds.push([`PBKDF2 with ${(m[1] ?? 'sha1').toUpperCase().replace('SHA', 'SHA-')}`, `${Number(m[2]).toLocaleString('en-US')} rounds, in the form ${t.startsWith('$') ? 'Passlib' : 'Django'} writes`]);
      } else if (/^\$1\$/.test(t)) {
        kinds.push(['MD5 crypt', 'Starts with $1$: the old Linux and BSD password format']);
      } else if (/^\$apr1\$/.test(t)) {
        kinds.push(['Apache MD5 (apr1)', 'Starts with $apr1$: the format of .htpasswd files']);
      } else if (/^\$5\$/.test(t)) {
        kinds.push(['SHA-256 crypt', 'Starts with $5$: a Linux password format']);
      } else if (/^\$6\$/.test(t)) {
        kinds.push(['SHA-512 crypt', 'Starts with $6$: the usual format in /etc/shadow']);
      } else if (/^\$y\$/.test(t)) {
        kinds.push(['yescrypt', 'Starts with $y$: the default in current Debian, Ubuntu and Fedora']);
      } else if (/^\*[0-9a-f]{40}$/i.test(t)) {
        kinds.push(['MySQL 4.1 and later', 'A star and 40 hex digits: SHA-1 applied twice']);
        chars = 'A star, then hexadecimal';
      } else if (/^[0-9a-f]+$/i.test(t)) {
        chars = 'Hexadecimal';
        note = 'Hashes of one length look alike. The order here goes by how common each kind is, not by proof.';
        if (t.length === 8) kinds.push(['CRC32', '8 hex digits, 32 bits: a checksum, not a secure hash'], ['Adler-32', 'The same length; used inside zlib']);
        if (t.length === 16) kinds.push(['MySQL before 4.1', '16 hex digits: the old PASSWORD() format'], ['CRC-64 or xxHash64', 'The same length; checksums for files']);
        if (t.length === 32) {
          kinds.push(['MD5', '32 hex digits, 128 bits: by far the most common hash of this length'], ['NTLM', 'The same length; Windows password hashes'], ['MD4', 'The same length; rare outside NTLM, which is built on it']);
          note = 'Length alone cannot tell MD5 from NTLM or MD4. Where the hash came from decides: a Windows account database means NTLM, almost anything else means MD5.';
        }
        if (t.length === 40) kinds.push(['SHA-1', '40 hex digits, 160 bits: Git commits, old certificates and file checksums'], ['RIPEMD-160', 'The same length; used in Bitcoin addresses']);
        if (t.length === 56) kinds.push(['SHA-224', '56 hex digits, 224 bits'], ['SHA3-224', 'The same length']);
        if (t.length === 64) kinds.push(['SHA-256', '64 hex digits, 256 bits: the usual choice for file checksums and signatures'], ['SHA3-256', 'The same length'], ['BLAKE2s', 'The same length']);
        if (t.length === 96) kinds.push(['SHA-384', '96 hex digits, 384 bits'], ['SHA3-384', 'The same length']);
        if (t.length === 128) kinds.push(['SHA-512', '128 hex digits, 512 bits'], ['SHA3-512', 'The same length'], ['BLAKE2b', 'The same length'], ['Whirlpool', 'The same length; rare']);
      } else if (/^[A-Za-z0-9+/]+={0,2}$/.test(t) && t.length % 4 === 0) {
        const n = fromB64(t).length;
        chars = 'Base64';
        note = 'This is the Base64 form of a hash. Convert it to hex to compare it with the usual way of writing one.';
        const why = `${n} bytes after decoding the Base64`;
        if (n === 16) kinds.push(['MD5 in Base64', why]);
        if (n === 20) kinds.push(['SHA-1 in Base64', why]);
        if (n === 28) kinds.push(['SHA-224 in Base64', why]);
        if (n === 32) kinds.push(['SHA-256 in Base64', why]);
        if (n === 48) kinds.push(['SHA-384 in Base64', why]);
        if (n === 64) kinds.push(['SHA-512 in Base64', why]);
      }
      if (!kinds.length) throw new Error('This does not look like a hash this tool knows. Check that it was copied completely, without spaces or quotes.');
      return { rows: [['Most likely', kinds[0][0]], ['Length', t.length], ['Characters', chars]], table: { caption: 'Most likely first', head: ['Kind', 'Why it fits'], rows: kinds }, note };
    },
    about: {
      seo: 'Hash Identifier: MD5, SHA, bcrypt, Argon2',
      intro: 'A hash identifier that reads the length, alphabet and prefix of a pasted hash and lists the kinds it can be, such as MD5, SHA-256, bcrypt or Argon2.',
      notes: [
        'Password hashes such as bcrypt, Argon2 and the $1$, $5$ and $6$ crypt formats name themselves in a prefix, so those are read with certainty, with their cost settings.',
        'A bare hex hash gives away only its length. 32 digits can be MD5, NTLM or MD4, and 64 can be SHA-256 or SHA3-256. The list is ordered by how common each kind is.',
        'The hash is examined in your browser and is not sent anywhere. Nothing is cracked or looked up.',
        'A JWT or a UUID is recognised too, so that you know it is not a hash at all.',
      ],
      example: '5f4dcc3b5aa765d61d8327deb882cf99\nMD5, or NTLM (32 hex digits)',
      faq: [
        ['Can it tell MD5 from NTLM?', 'No, and no tool can from the hash alone. Both are 32 hex digits. The source tells you: Windows account stores hold NTLM.'],
        ['What does the bcrypt cost mean?', 'The number after the second $ sign. Cost 12 means 4,096 rounds, and each step up doubles the time for one guess.'],
        ['Can I get the password back from a hash?', 'Not by reversing it. A hash can only be guessed at, which is why slow, salted kinds such as bcrypt and Argon2 are used for passwords.'],
      ],
    },
  },
  'ssh-key-fingerprint': {
    fields: [area('t', 'Public key', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHDKLO/BGRVZv7PiDQaEkLQRH9PMH9qof7XgVchq460U deploy@example.com', { rows: 5, hint: 'One line from a .pub file or from authorized_keys.' })],
    run: async ({ s }) => {
      if (/PRIVATE KEY/.test(s.t)) throw new Error('That is a private key. Paste the one line from the .pub file instead, and keep the private key to yourself.');
      const lines = s.t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      if (lines.length > 1) throw new Error('Paste one public key, on a single line.');
      const m = /(?:^|\s)((?:sk-)?(?:ssh-(?:ed25519|rsa|dss)|ecdsa-sha2-nistp(?:256|384|521))(?:@openssh\.com)?)\s+([A-Za-z0-9+/]+={0,2})(?:\s+(.*))?$/.exec(lines[0] ?? '');
      if (!m) throw new Error('This is not an OpenSSH public key. It should start with a type such as ssh-ed25519 or ssh-rsa, followed by the key in Base64.');
      const [, type, body, comment = ''] = m;
      const blob = fromB64(body);
      const cut = new Error('The key is cut short. Copy the whole line.');
      const parts: Uint8Array[] = [];
      for (let at = 0; at < blob.length;) {
        if (at + 4 > blob.length) throw cut;
        const n = ((blob[at] << 24) | (blob[at + 1] << 16) | (blob[at + 2] << 8) | blob[at + 3]) >>> 0;
        at += 4;
        if (at + n > blob.length) throw cut;
        parts.push(blob.subarray(at, at + n));
        at += n;
      }
      if (parts.length < 2) throw cut;
      if (String.fromCharCode(...parts[0].subarray(0, 64)) !== type) throw new Error('The key data does not match the type at the start of the line. Check that the line was copied completely.');
      const kind = `${type.includes('ed25519') ? 'ED25519' : type.includes('ecdsa') ? 'ECDSA' : type === 'ssh-rsa' ? 'RSA' : 'DSA'}${type.startsWith('sk-') ? '-SK' : ''}`;
      const bits = type.includes('ed25519') ? 256 : type.includes('ecdsa') ? Number(/nistp(\d+)/.exec(type)![1]) : bitLength(parts[type === 'ssh-rsa' ? 2 : 1] ?? new Uint8Array());
      const sha = `SHA256:${b64(fromHex(await sha256(blob))).replace(/=+$/, '')}`;
      const old = `MD5:${(await md5(blob)).match(/../g)!.join(':')}`;
      return {
        rows: [['SHA256 fingerprint', sha], ['MD5 fingerprint', old], ['Key type', kind], ['Bits', { show: String(bits), copy: String(bits) }], ['Comment', comment || 'None']],
        text: `${bits} ${sha} ${comment || 'no comment'} (${kind})`,
        textLabel: 'As ssh-keygen -lf prints it',
        note: type === 'ssh-rsa' && bits < 2048 ? 'RSA keys under 2048 bits are no longer safe, and current servers refuse them.' : type === 'ssh-dss' ? 'DSA keys are no longer accepted by current OpenSSH. Make a new Ed25519 key.' : undefined,
      };
    },
    about: {
      seo: 'SSH Key Fingerprint: SHA256 and MD5',
      intro: 'An SSH key fingerprint tool that gives the SHA256 and MD5 fingerprint, type, size and comment of a public key, exactly as ssh-keygen -lf prints them.',
      notes: [
        'The fingerprint is a hash of the key data, the Base64 part in the middle of the line. SHA256 is shown in Base64 without padding, MD5 as 16 pairs of hex digits.',
        'The size is read from the key itself: the length of the modulus for RSA, the curve for ECDSA, and always 256 for Ed25519.',
        'Only public keys are read, and the work is done in your browser. The key is not sent anywhere. A private key is refused.',
        'The comment at the end is not part of the fingerprint, so the same key with another comment gives the same result.',
      ],
      example: 'ssh-ed25519 AAAAC3… deploy@example.com\n256 SHA256:T1AvHAjdxGbf… deploy@example.com (ED25519)',
      faq: [
        ['How do I check this on my own machine?', 'Run `ssh-keygen -lf ~/.ssh/id_ed25519.pub`. For the old form add `-E md5`.'],
        ['Why does GitHub show a different format?', 'GitHub and current OpenSSH show SHA256. Older systems and some cloud consoles show MD5 with colons. Both describe the same key.'],
        ['Is it safe to share a fingerprint?', 'Yes. Neither the fingerprint nor the public key is secret. Only the private key must stay with you.'],
      ],
    },
  },
  'pem-to-jwk-converter': {
    fields: [area('t', 'PEM or JWK', '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQ5SHg7ofS3nf8XJtolRCpUYQ8Fiv\np94KsfjYzBEEqYONITUy1FEEP0znN3SXQJvuJF3/EQGCvrHmxTDN7T3lag==\n-----END PUBLIC KEY-----', { rows: 9, hint: 'A PEM block becomes a JWK. A JWK becomes PEM.' })],
    run: async ({ s }) => {
      const t = s.t.trim();
      if (t.startsWith('{')) {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(t) as Record<string, unknown>;
        } catch {
          throw new Error('That JWK is not valid JSON. Check that it was copied completely.');
        }
        const j = (Array.isArray(parsed.keys) && parsed.keys[0] && typeof parsed.keys[0] === 'object' ? parsed.keys[0] : parsed) as Record<string, unknown>;
        if (j.kty === 'oct') throw new Error('A symmetric key (kty "oct") has no PEM form. Its "k" value is the key itself in Base64URL.');
        const algo: Algo | null = j.kty === 'RSA' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : j.kty === 'EC' && ['P-256', 'P-384', 'P-521'].includes(String(j.crv)) ? { name: 'ECDSA', namedCurve: String(j.crv) } : j.kty === 'OKP' && j.crv === 'Ed25519' ? { name: 'Ed25519' } : null;
        if (!algo) throw new Error('A JWK needs a "kty" of RSA, EC with the curve P-256, P-384 or P-521, or OKP with the curve Ed25519.');
        const secret = typeof j.d === 'string';
        const clean = Object.fromEntries(Object.entries(j).filter(([k]) => !['alg', 'use', 'key_ops', 'ext', 'kid'].includes(k))) as JsonWebKey;
        const der = await subtle(async () => new Uint8Array(await crypto.subtle.exportKey(secret ? 'pkcs8' : 'spki', await crypto.subtle.importKey('jwk', clean, algo, true, [secret ? 'sign' : 'verify']))));
        const pemLabel = secret ? 'PRIVATE KEY' : 'PUBLIC KEY';
        return {
          rows: [['Key', describeJwk(j)], ['Part', secret ? 'Private key (PKCS#8)' : 'Public key (SPKI)'], ['Key ID (RFC 7638 thumbprint)', await thumbprint(j)]],
          text: `-----BEGIN ${pemLabel}-----\n${b64(der).match(/.{1,64}/g)!.join('\n')}\n-----END ${pemLabel}-----\n`,
          textLabel: 'PEM',
          file: 'key.pem',
          note: secret ? 'This is a private key. Keep the PEM as safe as the JWK it came from.' : undefined,
        };
      }
      const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(t);
      if (!m) throw new Error('Paste a PEM block that starts with -----BEGIN PUBLIC KEY----- or -----BEGIN PRIVATE KEY-----, or a JWK that starts with a curly bracket.');
      const label = m[1];
      if (label === 'RSA PRIVATE KEY' || label === 'EC PRIVATE KEY') throw new Error(`This is the older ${label === 'RSA PRIVATE KEY' ? 'PKCS#1' : 'SEC1'} form of a private key. Convert it to PKCS#8 with “openssl pkcs8 -topk8 -nocrypt -in key.pem -out key8.pem”, then paste the result.`);
      if (label === 'RSA PUBLIC KEY') throw new Error('This is the older PKCS#1 form of a public key. Convert it with “openssl rsa -RSAPublicKey_in -in key.pem -pubout”, then paste the result.');
      if (label === 'CERTIFICATE') throw new Error('This is a certificate, not a bare key. Take the public key out with “openssl x509 -pubkey -noout -in cert.pem”, then paste the result.');
      if (label === 'ENCRYPTED PRIVATE KEY') throw new Error('This private key is locked with a passphrase. Unlock a copy with “openssl pkey -in key.pem -out plain.pem”, then paste the result.');
      if (label === 'OPENSSH PRIVATE KEY') throw new Error('This is an OpenSSH private key, which is a different format. Convert it to PKCS#8 first.');
      if (label !== 'PUBLIC KEY' && label !== 'PRIVATE KEY') throw new Error('This kind of PEM block is not a key this tool reads. It needs BEGIN PUBLIC KEY or BEGIN PRIVATE KEY.');
      const der = fromB64(m[2]);
      // ponytail: the algorithm is found by its object identifier near the start, not by a full ASN.1 parse; importKey rejects anything malformed.
      const head = hex(der.subarray(0, 40));
      const algo: Algo | null = head.includes('2a864886f70d010101') ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
        : head.includes('2a8648ce3d0201') ? { name: 'ECDSA', namedCurve: head.includes('2a8648ce3d030107') ? 'P-256' : head.includes('06052b81040022') ? 'P-384' : head.includes('06052b81040023') ? 'P-521' : '' }
        : head.includes('06032b6570') ? { name: 'Ed25519' } : null;
      if (!algo || algo.namedCurve === '') throw new Error('This key uses an algorithm or curve that is not supported. RSA, EC P-256, P-384 and P-521, and Ed25519 are.');
      const secret = label === 'PRIVATE KEY';
      const jwk = await subtle(async () => (await crypto.subtle.exportKey('jwk', await crypto.subtle.importKey(secret ? 'pkcs8' : 'spki', der, algo, true, [secret ? 'sign' : 'verify']))) as Record<string, unknown>);
      delete jwk.key_ops;
      delete jwk.ext;
      delete jwk.alg;
      const kid = await thumbprint(jwk);
      return {
        rows: [['Key', describeJwk(jwk)], ['Part', secret ? 'Private key' : 'Public key'], ['Key ID (RFC 7638 thumbprint)', kid]],
        text: JSON.stringify({ kty: jwk.kty, kid, ...jwk }, null, 2),
        textLabel: 'JWK',
        file: 'key.jwk.json',
        note: secret ? 'This is a private key. The JWK holds the same secret as the PEM, so never publish it in a JWKS.' : undefined,
      };
    },
    about: {
      seo: 'PEM to JWK Converter (and JWK to PEM)',
      intro: 'A PEM to JWK converter for RSA, elliptic curve and Ed25519 keys that also turns a JWK back into PEM and adds the RFC 7638 thumbprint as the key ID.',
      notes: [
        'The conversion uses the Web Crypto functions of your browser. The key never leaves the tab: it is not sent, stored or logged.',
        'PEM must be `BEGIN PUBLIC KEY` (SPKI) or `BEGIN PRIVATE KEY` (PKCS#8). For `BEGIN RSA PRIVATE KEY`, `BEGIN EC PRIVATE KEY` or a certificate, the error tells you the openssl command that converts it.',
        'The `kid` is the SHA-256 thumbprint of RFC 7638, taken over the public parts only, so the public and the private key of a pair get the same one.',
        'PEM does not say what a key is for, so the JWK has no `alg` or `use`. Add them yourself where your server wants them, for example "alg": "RS256" and "use": "sig".',
      ],
      example: '-----BEGIN PUBLIC KEY----- (EC P-256)\n{ "kty": "EC", "crv": "P-256", "x": "…", "y": "…", "kid": "…" }',
      faq: [
        ['How do I make a JWKS from this?', 'Put the public JWK in a list: {"keys": [ … ]}. Never put a private JWK, one with a "d" member, in it.'],
        ['Is it safe to paste a private key?', 'The page works without sending anything, and you can check that in the network tab of your browser. Even so, convert production keys on a machine you trust.'],
        ['Why does my key give an error?', 'Most often it is in the older PKCS#1 form, is a certificate, or is locked with a passphrase. The message says which, and how to convert it.'],
      ],
    },
  },
};

export default specs;
