// Fingerprints are what `ssh-keygen -lf` and `ssh-keygen -E md5 -lf` print for these throwaway keys.
// Thumbprints (kid) were worked out separately in Python from the DER, following RFC 7638.
import { createPublicKey, generateKeyPairSync } from 'node:crypto';

const ED = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHDKLO/BGRVZv7PiDQaEkLQRH9PMH9qof7XgVchq460U';
const RSA = 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQDfjhRllQw1kqfsU7G8evTUl2ApZ8/JtTMcsCmpy2q5ymgvSA2/aQSy+FlVoB7kW/+K8KarurLM/hm3cyZpZ0NM/XQ77Kk6xsc/PxU2LC7CBhoRzcy7lnMMgBfOBEWOFsorZSSPt20S6/vk4mVCz0eweZgyE19khIH5i7qXLqYHEWVv9iMhqdUSC+4mPcJfmLxXG5QMvhhwy7+cuN62jghECaD9PC+hRkbb9TOWaRZRqyNpCFt98ZwmV7sIW7E9ZvAx9WVLBzvEvLJ+zS9rcZmJ6MQ4T9JqC6BkQpByzBv4Ce6hmzKbZQvFR6iYSKt7mSD9kDt7wyAVqqq7y3jCOWND rsa@example.com';
const EC = 'ecdsa-sha2-nistp384 AAAAE2VjZHNhLXNoYTItbmlzdHAzODQAAAAIbmlzdHAzODQAAABhBLAKN+smosMSlvlxU1uU55N8OPWumpjYwQ/uzFMD1MitXrgYN8w4wUv0wUXQR7HDODvvzNugW1cXvpPGliduKfOXPdeJbXQ5seSy8VtEaChzEQUPsWHXbbNf1JQu9st4Cw== ec@example.com';
const RSA_PEM = "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA6fh3rgJZX6n+5NoxTmNu\nlAXC3MKj6MV+CxYPOPGed2yvbd/4OegAL2FqnYb/p+nDD1w4CVAoUxwY5DLQ4Wtd\neRvIgWPSRTlmNM8wAs0rsMFNdlDW1YREGkpAmKD7frnmn+483LKPLuHOfPTyb8om\nwCfioDyXgBuWGaFsPmDMJz1mZcdFuPSS99p1QZOA5pxPcYlmA5H+wqlWaB/KKAWu\nbvzBJ4B9W74nYvRIX7AX9wtksDFoUTPc8oyg1AWPZN2E3xWaqHh1AR2du8ZFAsCC\niQa88aOrtXRC/vTuG6lEGm7xmX6lM5/iMCyQyrzpTnUrQc3JockGeL1X27GOzs9T\n2QIDAQAB\n-----END PUBLIC KEY-----";
const EC_PEM = '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQ5SHg7ofS3nf8XJtolRCpUYQ8Fiv\np94KsfjYzBEEqYONITUy1FEEP0znN3SXQJvuJF3/EQGCvrHmxTDN7T3lag==\n-----END PUBLIC KEY-----\n';
const EC_JWK = { kty: 'EC', crv: 'P-256', x: 'Q5SHg7ofS3nf8XJtolRCpUYQ8Fivp94KsfjYzBEEqYM', y: 'jSE1MtRRBD9M5zd0l0Cb7iRd_xEBgr6x5sUwze095Wo' };
// Private keys are made here for each run, so that none is kept in the repository. Node's own JWK export is the reference.
const pair = (type, options) => {
  const { publicKey, privateKey } = generateKeyPairSync(type, { ...options, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  return { publicKey, privateKey, jwk: createPublicKey(publicKey).export({ format: 'jwk' }) };
};
const p384 = pair('ec', { namedCurve: 'P-384' });
const ed = pair('ed25519', {});
const rsa = pair('rsa', { modulusLength: 2048 });
const same = (o, jwk, secret) => { const j = JSON.parse(o.text); return (Object.entries(jwk).every(([k, v]) => j[k] === v) && !!j.d === secret && !('alg' in j) && !('key_ops' in j) && j.kid.length === 43) || 'JWK differs'; };

export default {
  'secret-key-generator': [
    [{}, { text: /^[0-9a-f]{64}$/, Entropy: 256, Characters: 64 }],
    [{ f: 'b64', n: 16 }, { text: /^[A-Za-z0-9+/]{22}==$/, Entropy: 128 }],
    [{ f: 'url', n: 64 }, { text: /^[\w-]{86}$/, Entropy: 512 }],
    [{ f: 'laravel' }, { text: /^base64:[A-Za-z0-9+/]{43}=$/, Entropy: 256 }],
    [{ f: 'django' }, { text: /^[a-z0-9!@#$%^&*(\-_=+)]{50}$/, Entropy: 282, Characters: 50 }],
    [{ n: 8 }, { error: /16/ }],
    [{ n: 129 }, { error: /128/ }],
  ],
  'hash-identifier': [
    [{}, { 'Most likely': 'MD5', Length: 32, note: /cannot tell MD5 from NTLM/, table: { 1: ['NTLM', null] } }],
    [{ t: ' da39a3ee5e6b4b0d3255bfef95601890afd80709 ' }, { 'Most likely': 'SHA-1' }],
    [{ t: 'E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855' }, { 'Most likely': 'SHA-256', count: 3 }],
    [{ t: 'cbf43926' }, { 'Most likely': 'CRC32' }],
    [{ t: '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy' }, { 'Most likely': 'bcrypt, cost 10' }],
    [{ t: '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG' }, { 'Most likely': 'Argon2 (argon2id)', table: { 0: [null, 'Memory 65536 KiB, 3 passes, 4 threads'] } }],
    [{ t: '$6$rounds=5000$saltsalt$abc' }, { 'Most likely': 'SHA-512 crypt' }],
    [{ t: '$1$salt$abc' }, { 'Most likely': 'MD5 crypt' }],
    [{ t: 'pbkdf2_sha256$600000$salt$hash=' }, { 'Most likely': 'PBKDF2 with SHA-256', table: { 0: [null, /600,000 rounds.*Django/] } }],
    [{ t: '$pbkdf2-sha512$25000$salt$hash' }, { 'Most likely': 'PBKDF2 with SHA-512', table: { 0: [null, /Passlib/] } }],
    [{ t: '$scrypt$ln=16,r=8,p=1$salt$hash' }, { 'Most likely': 'scrypt' }],
    [{ t: '*2470C0C06DEE42FD1618BB99005ADCA2EC9D1E19' }, { 'Most likely': 'MySQL 4.1 and later' }],
    [{ t: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln' }, { 'Most likely': 'JSON Web Token (JWT)', note: /token, not a hash/ }],
    [{ t: '123e4567-e89b-42d3-a456-426614174000' }, { 'Most likely': 'UUID, version 4' }],
    [{ t: '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=' }, { 'Most likely': 'SHA-256 in Base64' }],
    [{ t: 'hello' }, { error: /does not look like a hash/ }],
    [{ t: 'abcdef123' }, { error: /does not look like a hash/ }],
  ],
  'ssh-key-fingerprint': [
    [{}, { 'SHA256 fingerprint': 'SHA256:T1AvHAjdxGbf+Nx2jDsUNRBmRIzTlt9SSmybzo29xks', 'MD5 fingerprint': 'MD5:2d:30:a9:b4:30:34:18:7c:cc:38:a3:bf:7d:89:ab:c6', 'Key type': 'ED25519', Bits: 256, Comment: 'deploy@example.com', text: '256 SHA256:T1AvHAjdxGbf+Nx2jDsUNRBmRIzTlt9SSmybzo29xks deploy@example.com (ED25519)' }],
    [{ t: RSA }, { 'MD5 fingerprint': 'MD5:8f:84:2c:fa:f7:65:f6:62:28:04:e0:a5:20:d6:6d:0c', Bits: 2048, text: '2048 SHA256:dZru4lHqyUmZo9W+z/8qHEspd9ds838t0x0KCAmGsNY rsa@example.com (RSA)' }],
    [{ t: `# a comment\n${EC}\n` }, { 'MD5 fingerprint': 'MD5:b0:bb:bf:d1:61:73:29:d9:ad:51:f6:cc:d2:2f:8b:4c', text: '384 SHA256:IndzAmBQvMbOuU3QL5YyqxmmPHMq8FRpVMvVhNJqVto ec@example.com (ECDSA)' }],
    [{ t: ED }, { Comment: 'None', text: '256 SHA256:T1AvHAjdxGbf+Nx2jDsUNRBmRIzTlt9SSmybzo29xks no comment (ED25519)' }],
    [{ t: `command="/bin/true",no-pty ${ED} two words` }, { text: '256 SHA256:T1AvHAjdxGbf+Nx2jDsUNRBmRIzTlt9SSmybzo29xks two words (ED25519)' }],
    [{ t: '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----' }, { error: /private key/ }],
    [{ t: 'hello there' }, { error: /not an OpenSSH public key/ }],
    [{ t: ED.slice(0, -8) }, { error: /cut short/ }],
    [{ t: ED.replace('ssh-ed25519', 'ssh-rsa') }, { error: /does not match the type/ }],
  ],
  'pem-to-jwk-converter': [
    [{}, { Key: 'EC P-256', Part: 'Public key', 'Key ID (RFC 7638 thumbprint)': 'Da_aWK-ycGP61KIoKLfUadD6YXRhZWroGtWwBx09Z2U' }],
    [{}, (o) => { const j = JSON.parse(o.text); return (j.x === EC_JWK.x && j.y === EC_JWK.y && j.kty === 'EC' && j.crv === 'P-256' && !j.d) || 'wrong point'; }],
    [{ t: RSA_PEM }, { Key: 'RSA, 2048 bits', 'Key ID (RFC 7638 thumbprint)': '2__BLNngmonHJpmn1DGgDjLPp8wdH_PXEOIbLbh16Zg' }],
    [{ t: JSON.stringify({ ...EC_JWK, alg: 'ES256', use: 'sig', kid: 'mine' }) }, { text: EC_PEM, Part: 'Public key (SPKI)', 'Key ID (RFC 7638 thumbprint)': 'Da_aWK-ycGP61KIoKLfUadD6YXRhZWroGtWwBx09Z2U' }],
    [{ t: JSON.stringify({ keys: [rsa.jwk] }) }, { text: rsa.publicKey }],
    [{ t: p384.privateKey }, (o) => same(o, p384.jwk, true)],
    [{ t: p384.publicKey }, (o) => same(o, p384.jwk, false)],
    [{ t: ed.privateKey }, (o) => same(o, ed.jwk, true)],
    [{ t: rsa.privateKey }, (o) => same(o, rsa.jwk, true)],
    [{ t: '-----BEGIN RSA PRIVATE KEY-----\nMIIB\n-----END RSA PRIVATE KEY-----' }, { error: /PKCS#1.*openssl pkcs8 -topk8/ }],
    [{ t: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----' }, { error: /certificate.*openssl x509 -pubkey/ }],
    [{ t: 'hello' }, { error: /Paste a PEM block/ }],
    [{ t: '{"kty":"oct","k":"AAAA"}' }, { error: /no PEM form/ }],
    [{ t: EC_PEM.replace('MFkw', 'MFkx') }, { error: /could not be read/ }],
  ],
};
