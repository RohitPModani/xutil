import type { SEODescriptionContent } from './types';

export const keysSeo: Record<string, SEODescriptionContent> = {
  certDecoder: {
    title: 'Certificate Decoder',
    seo: 'Certificate Decoder: Decode X.509 and CSR Online | XUtil',
    body: `A certificate decoder that reads an X.509 certificate or CSR in PEM or DER and shows its subject, issuer, validity dates, key and fingerprints.

## How to use

1. Paste PEM text that starts with \`-----BEGIN CERTIFICATE-----\` or \`-----BEGIN CERTIFICATE REQUEST-----\`, or open a file. A binary DER file is converted to PEM in the text box, so what you see is what is decoded.
2. Read the fields on the right. Each row has its own Copy button, and the whole list can be copied or downloaded as text.
3. Under a certificate, one line says whether today falls inside its validity period, with the days remaining or the days since it expired.
4. Paste a bundle with several blocks, such as a full chain file, and each certificate is decoded in the order it appears.

## What it does

The page parses the DER structure itself, with a small ASN.1 reader, and shows:

- **Subject and issuer** in the order they are stored, for example \`C=GB, O=Example Ltd, CN=example.com\`.
- **Valid from and valid until** in UTC, and the serial number in hex as \`openssl x509 -serial\` prints it.
- **Alternative names**: DNS names, IP addresses, email addresses, URIs and directory names from the subject alternative name extension.
- **Public key**: RSA with its modulus size, EC with its named curve (P-256, P-384, P-521, secp256k1, Brainpool), Ed25519 or Ed448.
- **Signature algorithm**, **basic constraints**, **key usage**, **extended key usage**, and the subject and authority key identifiers where present.
- **SHA-1 and SHA-256 fingerprints** of the DER bytes, computed with WebCrypto and formatted as \`openssl x509 -fingerprint\` does.

For a PKCS#10 signing request it shows the subject, public key, signature algorithm and the extensions being requested. A request has no issuer, serial number or dates, because the certificate authority adds those.

What it does not do:

- It does not verify the signature, build or validate a chain of trust, or check revocation through CRL or OCSP. A forged certificate decodes just as cleanly as a real one.
- "Within its validity period" compares two dates with your device's clock and nothing more.
- Other extensions, such as certificate policies, authority information access, CRL distribution points and certificate transparency timestamps, are listed by name but not decoded.
- It does not read private keys, PKCS#12 (\`.pfx\`, \`.p12\`) or PKCS#7 (\`.p7b\`) files.

## Example

\`\`\`
Subject              C=DE, O=XUtil EC, OU=Platform, CN=ec.xutil.test
Issuer               C=DE, O=XUtil EC, OU=Platform, CN=ec.xutil.test
Valid from           2026-11-30 16:20:00 UTC
Valid until          2027-02-28 16:20:00 UTC
Serial number        DF7CA62266FF2767
Alternative names    DNS:ec.xutil.test, DNS:*.ec.xutil.test, IP:192.0.2.10, IP:2001:db8::1, …
Public key           EC · P-256 (prime256v1) · 256 bit
Signature algorithm  ecdsa-with-SHA256
Basic constraints    CA:FALSE
Key usage            Digital Signature, Key Agreement
SHA-256 fingerprint  44:A2:81:4D:81:DE:C8:1F:22:DF:5E:16:E8:A9:88:0F:…
\`\`\`

## Privacy

The certificate is parsed and hashed by JavaScript on this page. Nothing you paste or open is uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I check when an SSL certificate expires?',
        a: 'Paste the certificate in PEM form and read the Valid until row, which is the notAfter date in UTC. The line under the fields gives the number of days remaining, or how long ago it expired. To fetch a live site certificate first, run openssl s_client -connect example.com:443 -showcerts and copy the first BEGIN CERTIFICATE block.',
      },
      {
        q: 'What is the difference between a certificate and a CSR?',
        a: 'A CSR (certificate signing request, PKCS#10) is what you send to a certificate authority: your public key, the names you want, and a signature made with your private key. The certificate is what comes back: the same key and names plus an issuer, a serial number and validity dates, signed by the authority.',
      },
      {
        q: 'What is a subject alternative name in a certificate?',
        a: 'The subject alternative name (SAN) extension lists every hostname, IP address, email address or URI the certificate is valid for. Browsers match the address bar against the SAN list only and ignore the common name, so a certificate without the right SAN entry is rejected even if its CN matches.',
      },
      {
        q: 'Does decoding a certificate show whether it is trusted?',
        a: 'No. Decoding only reads what the certificate says about itself. Trust depends on verifying the signature against the issuer, following the chain to a root your system trusts, and checking revocation, which this tool does not do. Use openssl verify or a TLS client for that.',
      },
    ],
  },
  samlDecoder: {
    title: 'SAML Decoder',
    seo: 'SAML Decoder: Decode SAML Request and Response | XUtil',
    body: `A SAML decoder that turns an encoded SAMLRequest or SAMLResponse into readable XML and lists its issuer, NameID, conditions and attributes.

## How to use

1. Paste the value of the \`SAMLRequest\` or \`SAMLResponse\` parameter. A whole redirect URL, a form body or the XML itself also work; the parameter is picked out for you.
2. The decoded XML appears on the right, indented. Switch to **Original** to see the XML exactly as it was sent.
3. Read the summary: message type, transport, issuer, destination, status, NameID, audience, the NotBefore and NotOnOrAfter conditions, IDs and session index. Attributes are listed in their own table.
4. The notes above the summary say whether the conditions have expired and which elements carry a signature.

## What it does

SAML messages travel in two encodings, and the tool works out which one it has by looking at the bytes:

| Binding | Encoding | Typical use |
| --- | --- | --- |
| HTTP-Redirect | raw DEFLATE, then Base64, then URL-encoding | AuthnRequest and logout messages in a query string |
| HTTP-POST | Base64 only | Responses posted from a form |

- URL-encoding is removed first, including a value that was encoded twice. Line breaks inside the Base64 and the URL-safe alphabet are accepted.
- Redirect-binding messages are inflated with the browser's built-in \`DecompressionStream\`.
- Formatting only changes the whitespace between tags; the tags themselves are kept verbatim. Use the **Original** view when you are debugging a signature, because re-indented XML no longer matches its digest.
- Attribute rows show the friendly name or the last part of a long claim URI; Copy gives the full names.
- The expiry note compares the Conditions element with your device's clock. A real service provider usually allows a few minutes of clock skew.

What it does not do:

- It does not verify the XML signature or the query-string signature of a redirect. It reports which elements are signed and shows the embedded X.509 certificate, which you can paste into the Certificate Decoder.
- It cannot read an encrypted assertion; it tells you the assertion is encrypted and shows the rest of the message.
- It does not validate the message against the SAML schema, and it rejects input over 2 MB.

## Example

\`\`\`
input   fZFLT8MwEIT/iuV7XuUh1UoihVaISgUiGjhwQSZZqCU/Uu8Gyr/HpCDa…

Message       AuthnRequest
Transport     Redirect binding (DEFLATE + Base64)
Issuer        https://sp.example.com/metadata
Destination   https://idp.example.com/sso
ACS URL       https://sp.example.com/acs
ID            _req42
\`\`\`

## Privacy

Decoding, inflating and formatting all run in JavaScript on this page. The message is not uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I decode a SAML response?',
        a: 'Copy the SAMLResponse value from the form post in your browser developer tools (Network tab, the request to the assertion consumer service) and paste it here. It is Base64-encoded XML, so the tool decodes it and shows the assertion, its conditions and its attributes.',
      },
      {
        q: 'Why is a SAMLRequest unreadable after Base64 decoding?',
        a: 'A SAMLRequest sent in a redirect URL is compressed with raw DEFLATE before it is Base64-encoded, so plain Base64 decoding gives binary data. It has to be URL-decoded, Base64-decoded and then inflated, which this tool does in one step.',
      },
      {
        q: 'Is it safe to paste a SAML response into an online decoder?',
        a: 'A SAML response holds personal data and, until its NotOnOrAfter time a few minutes after issue, can be replayed to log in. This tool decodes it in your browser without sending it anywhere, but treat any response from a production system as a credential and prefer test accounts.',
      },
      {
        q: 'What does NotOnOrAfter mean in a SAML assertion?',
        a: 'NotOnOrAfter is the instant at which the assertion stops being valid; a service provider must reject it at or after that time. Together with NotBefore it forms the validity window, which identity providers usually keep to a few minutes to limit replay.',
      },
    ],
  },
  jwtEncoder: {
    title: 'JWT Encoder & Verifier',
    seo: 'JWT Encoder: Sign and Verify JWT Online | XUtil',
    body: `A JWT encoder that signs a header and payload with HS256, HS384 or HS512, and verifies the signature of a token against a secret or public key.

## How to use

1. In **Encode**, pick the algorithm, edit the header and payload JSON, and type the secret. The signed token appears as soon as there is a secret.
2. Tick **Secret is Base64-encoded** when your key is stored as Base64 rather than typed as text.
3. In **Verify**, paste a token and the secret it was signed with. For RS256 or ES256 tokens, paste the public key as PEM (\`-----BEGIN PUBLIC KEY-----\`) or as a JWK.
4. The result says whether the signature matches, and the decoded header and payload are shown beside it.

## What it does

- **Signing:** the header and payload are parsed, written back as compact JSON with the keys in the order you typed them, Base64URL-encoded without padding, and joined with a dot. That string is signed with HMAC-SHA-256, 384 or 512 through WebCrypto. The \`alg\` in the header decides which; the algorithm switch only rewrites that field.
- **Verifying:** the algorithm is read from the token header. HS256, HS384 and HS512 are checked against the secret; RS256 (RSASSA-PKCS1-v1_5 with SHA-256) and ES256 (ECDSA on P-256 with SHA-256) are checked against the public key.
- After a valid signature the \`exp\` and \`nbf\` claims are compared with your device's clock, and an expired or not yet valid token is reported.
- A secret shorter than the hash output (32, 48 or 64 bytes) gets a warning, because RFC 7518 requires at least that much and a short secret can be guessed offline from a single token.

What it does not do:

- It signs with HMAC only. It does not create RS256 or ES256 tokens, and no private key is ever asked for.
- It does not verify RS384, RS512, PS256, ES384, ES512 or EdDSA, and it does not handle encrypted tokens (JWE).
- It refuses tokens with \`alg\` set to \`none\`, and it does not check \`iss\`, \`aud\` or any other claim.
- A certificate or a PKCS#1 \`BEGIN RSA PUBLIC KEY\` block is not accepted as a key. Extract the public key with \`openssl x509 -pubkey -noout\` first.

## Example

\`\`\`
header   {"alg":"HS256","typ":"JWT"}
payload  {"sub":"1234567890","name":"John Doe","iat":1516239022}
secret   your-256-bit-secret

→ eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
\`\`\`

## Privacy

Signing and verification use the browser's WebCrypto API on this page. The secret, the keys and the tokens are not uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I create a JWT with HS256?',
        a: 'Write a header of {"alg":"HS256","typ":"JWT"} and a payload of claims, Base64URL-encode each, join them with a dot, and sign that string with HMAC-SHA-256 using your secret. The token is the two encoded parts and the encoded signature joined by dots, which is what this tool produces as you type.',
      },
      {
        q: 'How do I verify a JWT signature?',
        a: 'Recompute the signature over the first two parts of the token with the same algorithm and key, and compare it with the third part. For HS256 the key is the shared secret; for RS256 or ES256 it is the public key of the issuer. Switch this tool to Verify, paste both, and it reports whether they match.',
      },
      {
        q: 'What is the difference between HS256 and RS256?',
        a: 'HS256 is symmetric: one secret both signs and verifies, so every service that can check a token can also forge one. RS256 is asymmetric: a private key signs and a public key verifies, so the public key can be shared freely. Use HS256 inside one system and RS256 or ES256 when other parties verify your tokens.',
      },
      {
        q: 'Is the payload of a JWT encrypted?',
        a: 'No. A signed JWT is only Base64URL-encoded, so anyone who holds the token can read the header and payload. The signature stops the contents being changed, not being read. Do not put passwords or other secrets in a JWT.',
      },
    ],
  },
  totpGenerator: {
    title: 'TOTP Code Generator',
    seo: 'TOTP Generator: 2FA Codes from a Secret Online | XUtil',
    body: `A TOTP generator that shows the current and next one-time code for a Base32 secret or otpauth URI, and makes new secrets with a QR code.

## How to use

1. Paste a Base32 secret, the string a service shows under its setup QR code. Pasting a whole \`otpauth://\` URI works too: it is unpacked into the fields.
2. The current code appears with the seconds left before it changes, and the next code beside it.
3. Leave digits, period and algorithm alone unless the service states other values. Almost all use 6 digits, 30 seconds and SHA-1.
4. To set up a new key, press **Random secret**, fill in the issuer and account, and scan the QR code with an authenticator app or copy the otpauth URI.

## What it does

- **The code** follows RFC 6238: the number of whole periods since 1 January 1970 UTC is signed with HMAC using the secret, and the result is cut down to 6 or 8 decimal digits as RFC 4226 describes. HMAC with SHA-1, SHA-256 or SHA-512 runs in WebCrypto.
- **The secret** is read as Base32. Lower case, spaces, hyphens and \`=\` padding are accepted.
- **Random secret** draws 160 bits from the browser's secure random source, which gives 32 Base32 characters.
- **The otpauth URI** has the form \`otpauth://totp/Issuer:account?secret=…&issuer=…&algorithm=SHA1&digits=6&period=30\`, the key URI format that authenticator apps read. The QR code is drawn on this page from that URI and can be downloaded as a PNG.

What it does not do:

- It handles time-based keys only. Counter-based \`otpauth://hotp\` keys and proprietary schemes such as Steam Guard are not supported.
- It does not read a QR code image. Decode the image with a QR reader first and paste the URI.
- It does not keep secrets: reloading the page clears everything.
- It uses your device's clock. If the clock is off by more than about one period, the codes will be rejected.

## Example

\`\`\`
secret     GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ   (ASCII 12345678901234567890)
time       1970-01-01 00:00:59 UTC  → counter 1
algorithm  SHA-1, period 30 s

8 digits → 94287082   (RFC 6238 test vector)
6 digits → 287082
\`\`\`

## Privacy

Codes, secrets and the QR code are computed in JavaScript on this page. The secret is not uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How does a TOTP code work?',
        a: 'The service and your authenticator share a secret. Both divide the current Unix time by the period, usually 30 seconds, sign that counter with HMAC using the secret, and reduce the result to six digits. Because both sides compute the same number from the same time, the code proves you hold the secret without sending it.',
      },
      {
        q: 'Is it safe to enter a 2FA secret into a website?',
        a: 'The secret is the second factor: anyone who has it can produce your codes for good. This page computes codes locally and sends nothing, but a browser extension or a shared computer can still see what you type. Use it for test accounts and development, and keep the secrets of real accounts in an authenticator app.',
      },
      {
        q: 'Why is my TOTP code not accepted?',
        a: 'The usual cause is a clock that is off by more than 30 seconds, so set the device time automatically. Otherwise check that the secret was copied in full and that digits, period and algorithm match what the service expects; a few services use 8 digits or SHA-256.',
      },
      {
        q: 'What is an otpauth URI?',
        a: 'It is the text inside a 2FA setup QR code, for example otpauth://totp/Example:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example. It carries the secret, the account label and optionally the algorithm, digits and period, so an authenticator app can be configured with one scan.',
      },
    ],
  },
  keyPairGenerator: {
    title: 'RSA & SSH Key Generator',
    seo: 'RSA Key Generator: RSA and SSH Key Pairs Online | XUtil',
    body: `An RSA and SSH key generator that creates RSA 2048, 3072, 4096 and Ed25519 key pairs in your browser, as PEM and OpenSSH files.

## How to use

1. Choose a key type. Ed25519 is offered only when your browser can generate it.
2. Add a comment if you want one, such as an email address. It ends the public key line and is stored in the OpenSSH private key; you can change it after generating without making a new key.
3. Press **Generate**. RSA 4096 can take several seconds.
4. Copy or download each output. The OpenSSH pair is named \`id_ed25519\` and \`id_ed25519.pub\`, or \`id_rsa\` and \`id_rsa.pub\`.
5. After saving a private key, run \`chmod 600\` on it, and \`ssh-keygen -p -f\` on the OpenSSH file to add a passphrase.

## What it does

Keys are generated by the browser's WebCrypto API; RSA keys use the public exponent 65537. Each pair is shown in these forms:

| Output | Format | First line |
| --- | --- | --- |
| Public key · OpenSSH | one line for \`authorized_keys\` | \`ssh-rsa …\` or \`ssh-ed25519 …\` |
| Fingerprint | the line \`ssh-keygen -lf\` prints | \`256 SHA256:… comment (ED25519)\` |
| Public key · SPKI PEM | X.509 SubjectPublicKeyInfo | \`-----BEGIN PUBLIC KEY-----\` |
| Private key · OpenSSH | OpenSSH's own format, unencrypted | \`-----BEGIN OPENSSH PRIVATE KEY-----\` |
| Private key · PKCS#8 PEM | PKCS#8, unencrypted | \`-----BEGIN PRIVATE KEY-----\` |

- The two private outputs are the same key in two formats. Use the OpenSSH file with \`ssh\`, and PKCS#8 with OpenSSL, JWT libraries and most language runtimes.
- The fingerprint is the SHA-256 hash of the public key blob in unpadded Base64, the value SSH shows when it asks you to confirm a key.
- Some OpenSSH builds, including the one shipped with macOS, cannot read an Ed25519 key in PKCS#8, which is why the OpenSSH format is provided.

What it does not do:

- It does not protect the private key with a passphrase. Both private outputs are unencrypted until you add one yourself.
- It does not produce PKCS#1 (\`BEGIN RSA PRIVATE KEY\`), PuTTY \`.ppk\`, ECDSA or DSA keys, certificates or signing requests.
- It does not keep keys. Generating again or leaving the page discards the pair for good.

## Example

\`\`\`
Public key · OpenSSH
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINM0KNDPC6fsjW7LU+e/Zaj7Nc7kkMF68xAvMUiVZbYt deploy key

Fingerprint
256 SHA256:lKeP2n84XeiD9qKCwLXXrbRuJUTFS29YzPy1dMgRcOA deploy key (ED25519)

Public key · SPKI PEM
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA0zQo0M8Lp+yNbstT579lqPs1zuSQwXrzEC8xSJVlti0=
-----END PUBLIC KEY-----
\`\`\`

## Privacy

Keys are generated and encoded by your browser on this page. Neither the private nor the public key is uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'Is it safe to generate SSH keys in a browser?',
        a: 'The keys come from the browser WebCrypto API, which uses the operating system random source, and this page never sends them anywhere. The weak points are the browser itself and the clipboard, so for a long-lived production key running ssh-keygen on the machine that will hold it is the better habit. For test systems, CI and lab machines a browser-made key is fine.',
      },
      {
        q: 'Should I use RSA or Ed25519 for SSH?',
        a: 'Use Ed25519 unless something you connect to does not support it. Its keys are short, fast and have no size parameter to get wrong. Choose RSA with 3072 bits or more for older servers, appliances and services that only accept RSA.',
      },
      {
        q: 'What is the difference between an OpenSSH private key and a PKCS#8 key?',
        a: 'They are two containers for the same key. The OpenSSH format (BEGIN OPENSSH PRIVATE KEY) is what ssh-keygen writes and every OpenSSH tool reads. PKCS#8 (BEGIN PRIVATE KEY) is the standard container that OpenSSL, Java, Go, Node and most libraries expect.',
      },
      {
        q: 'How do I add a passphrase to an SSH private key?',
        a: 'Save the OpenSSH private key to a file, restrict it with chmod 600, then run ssh-keygen -p -f followed by the file name and enter a new passphrase when asked. The key stays the same; only the file is re-encrypted.',
      },
    ],
  },
};
