// Expected values: RFC 7208 (SPF terms, lookup limit), RFC 6376 and RFC 8463 (DKIM tags and keys; sizes from the keys' generator), RFC 7489 Appendix C (reports), hand counts.
const K1024 = 'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDcXogQZR9BX3JXiuQTKIHku3PdBhxYpjXcYHvZEaGkSuZN0ROVYPO2v6ENr/78mxClB4P+IJKFUqTZ8NVJP2S+wxJBUWCazwlWH1qXrZuezPLoJSoASSuIfM4Die3Z8aNZNSLYnbZGU/zCvKAcPS2tO8F7iVfDRXxommxzUdZwKQIDAQAB';
const K512 = 'MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBALPa/m1VUwOSGdcbj3ag+ubUp1s4vc8pKTdqJp4p6+2tyNLDUCC/+44cJvl8FBTZhK4HfkpaUw18QP0AVO4hasECAwEAAQ==';

export default {
  'spf-record-checker': [
    [{}, { Verdict: 'Valid', 'DNS lookups': '3 of 10', 'Unlisted senders': 'Fail: reject', Problems: 0, Warnings: 0, count: 6, tone: 'success', table: { 1: ['ip4:198.51.100.0/24', 'Mechanism', 'Pass (+)', null, 0], 5: ['-all', 'Mechanism', 'Fail (-)', 'Every other sender', 0] } }],
    [{ r: '"v=spf1 a mx ptr include:a.example include:b.example include:c.example include:d.example include:e.example include:f.example include:g.example" " exists:%{i}.x.example +all ip4:300.1.1.1"' }, { Verdict: 'Not valid', 'DNS lookups': '11 of 10', 'Unlisted senders': 'Pass: anyone may send', Problems: 3, Warnings: 2, tone: 'error', note: /300\.1\.1\.1 is not a valid IPv4.*\+all lets anyone.*needs 11 DNS lookups.*1 mechanism after.*ptr is deprecated/ }],
    [{ r: 'v=spf1 ip6:2001:db8::/32 ip4:192.0.2.1 a:mail.example.com/28 redirect=_spf.example.com' }, { Verdict: 'Valid', 'DNS lookups': '2 of 10', 'Unlisted senders': 'Not stated', Problems: 0, Warnings: 0 }],
    [{ r: 'v=spf1 ip6:2001:db8::/129 ip4:192.0.2.0/33 foo:bar -all ~all redirect=x.example' }, { Verdict: 'Not valid', Problems: 4, Warnings: 2 }],
    [{ r: 'spf1 include:x.example ?all' }, { Verdict: 'Not valid', Problems: 2, note: /must start with v=spf1/ }],
    [{ r: `v=spf1 ${'ip4:192.0.2.1 '.repeat(20)}-all` }, { Problems: 1, note: /longer than 255/ }],
    [{ r: 'v=DMARC1; p=none' }, { error: /starts with v=spf1/ }],
  ],
  'dkim-record-checker': [
    [{}, { Verdict: 'Valid', 'Key type': 'RSA', 'Key size': '2048 bits', 'Public exponent': '65537', Problems: 0, Warnings: 0, count: 3, tone: 'success' }],
    [{ r: `"v=DKIM1; k=rsa; t=y; p=${K1024.slice(0, 100)}" "${K1024.slice(100)}"` }, { Verdict: 'Valid, with warnings', 'Key size': '1024 bits', Problems: 0, Warnings: 2, note: /1024 bits.*t=y/ }],
    [{ r: `k=rsa; p=${K512}` }, { Verdict: 'Not valid', 'Key size': '512 bits', Problems: 1, tone: 'error' }],
    [{ r: 'v=DKIM1; k=ed25519; p=lYaN/4eegUBp85PoVw44Gdp3uhb2GgKRCt6TBF1/N6A=' }, { Verdict: 'Valid', 'Key type': 'Ed25519', 'Key size': '256 bits', Problems: 0 }],
    [{ r: 'v=DKIM1; p=' }, { Verdict: 'Not valid', 'Key size': 'No key', note: /revoked/ }],
    [{ r: 'v=DKIM1; x=1; h=sha1; p=MIIB!!' }, { Verdict: 'Not valid', 'Key size': 'Not readable', Problems: 1, Warnings: 2, note: /not valid base64.*x is not a known tag.*sha256/ }],
    [{ r: 'k=rsa; v=DKIM1; p=AAAA' }, { Problems: 2, note: /first tag.*readable RSA/ }],
    [{ r: 'hello there' }, { error: /No p= tag/ }],
    [{ r: 'v=spf1 -all' }, { error: /SPF or DMARC/ }],
  ],
  'dmarc-report-analyzer': [
    [{}, { 'Pass rate': '94.7%', Messages: 150, 'Passed DMARC': 142, 'Failed DMARC': 8, Sources: 2, 'Reported by': 'google.com (noreply-dmarc-support@google.com)', Period: '2026-12-20 00:00 UTC to 2026-12-20 23:59 UTC', Domain: 'example.com', 'Published policy': 'p=quarantine; sp=none; pct=100; adkim=r; aspf=r', count: 2, table: { 0: ['198.51.100.25', 142, 'none', 'pass', 'pass', 'example.com'], 1: ['203.0.113.9', 8, 'quarantine', 'fail', 'fail', 'example.com'] } }],
    [{ x: '<feedback><policy_published><domain>a.example</domain><p>none</p></policy_published><record><row><source_ip>192.0.2.1</source_ip><count>3</count><policy_evaluated><disposition>none</disposition><dkim>fail</dkim><spf>pass</spf></policy_evaluated></row></record><record><row><source_ip>192.0.2.2</source_ip><count>1</count><policy_evaluated><dkim>fail</dkim><spf>fail</spf></policy_evaluated></row></record><record><row><source_ip>192.0.2.1</source_ip><count>x</count></row></record></feedback>' }, { 'Pass rate': '75.0%', Messages: 4, 'Passed DMARC': 3, 'Failed DMARC': 1, Sources: 2, 'Reported by': 'Not stated', Period: 'not stated to not stated', 'Published policy': 'p=none', count: 3 }],
    [{ x: '<rss><channel/></rss>' }, { error: /root element must be <feedback>/ }],
    [{ x: '<feedback></feedback>' }, { error: /no <record>/ }],
    [{ x: 'not xml' }, { error: /./ }],
  ],
  'email-list-cleaner': [
    [{}, { 'Valid addresses': 3, 'Duplicates removed': 1, 'Badly formed': 4, 'To check': 1, text: /^asha@example\.org\nben@example\.com\ncarla@gmial\.com$/, count: 5, table: { 0: ['carla@gmial.com', 'Kept', /typing mistake/], 1: ['dan@@example.com', 'Removed', 'More than one @ sign'], 2: ['no-at-sign.example.com', 'Removed', 'No @ sign'], 3: ['erin..smith@example.com', 'Removed', /dot in the wrong place/], 4: ['fay@example', 'Removed', 'The domain is not valid'] } }],
    [{ a: 'Zed@B.example a@C.EXAMPLE\nzed@b.example; john smith@a.example', o: 'd', f: 'c' }, { 'Valid addresses': 2, 'Duplicates removed': 1, 'Badly formed': 1, 'To check': 0, text: /^Zed@b\.example, a@c\.example$/, table: { 0: ['john smith@a.example', 'Removed', 'Contains a space'] } }],
    [{ a: `${'x'.repeat(65)}@a.example, ${'y'.repeat(60)}@${'d'.repeat(63)}.${'e'.repeat(63)}.${'f'.repeat(63)}.example, ok@a.example, b@gmail.con, c@-bad.example`, o: 'a' }, { 'Valid addresses': 2, 'Badly formed': 3, 'To check': 1, text: /^b@gmail\.con\nok@a\.example$/ }],
    [{ a: ' , ; ,' }, { error: /No addresses found/ }],
  ],
  'url-list-cleaner': [
    [{}, { Unique: 4, 'Links read': 5, 'Duplicates removed': 1, 'Not valid': 2, text: /^http:\/\/blog\.example\.co\.uk\/post-1\/\nhttps:\/\/example\.com\/shoes\/\?size=42\nhttps:\/\/example\.org\/about\nhttps:\/\/shop\.example\.com\/cart$/, note: /2 lines left out.*not a link, ftp:/ }],
    [{ m: 'd' }, { Unique: 3, text: /^example\.co\.uk\nexample\.com\nexample\.org$/, table: { 0: ['example.co.uk', 1], 1: ['example.com', 3], 2: ['example.org', 1] } }],
    [{ m: 'h', o: '' }, { Unique: 4, table: { 0: ['example.com', 2], 1: ['blog.example.co.uk', 1], 2: ['example.org', 1], 3: ['shop.example.com', 1] } }],
    [{ u: 'http://A.example:80/x/#top\nhttp://a.example/x?utm_source=a&b=1', t: '', f: '', s: 'r' }, { Unique: 2, 'Not valid': 0, text: /^http:\/\/a\.example\/x#top\nhttp:\/\/a\.example\/x\?utm_source=a&b=1$/ }],
    [{ u: 'hello\nmailto:a@b.example' }, { error: /No web links found/ }],
  ],
  'keyword-combiner': [
    [{}, { Combinations: 12, Shown: 12, 'Lists used': 3, text: /^buy running shoes online\nbuy running shoes uk\nbuy trail shoes online\n[\s\S]*\nbest trail shoes uk$/ }],
    [{ a: 'red\nblue\nred', b: 'hat', c: '', j: 'h', w: 'e' }, { Combinations: 2, 'Lists used': 2, text: /^\[red-hat\]\n\[blue-hat\]$/ }],
    [{ a: 'a\nb', b: '1\n2', c: '', j: 'n', w: 'p' }, { Combinations: 4, text: /^"a1"\n"a2"\n"b1"\n"b2"$/ }],
    [{ a: Array.from({ length: 150 }, (_, i) => `a${i}`).join('\n'), b: Array.from({ length: 100 }, (_, i) => `b${i}`).join('\n'), c: '' }, { Combinations: 15000, Shown: 10000, note: /first 10,000 of 15,000/ }],
    [{ a: Array.from({ length: 101 }, (_, i) => `a${i}`).join('\n'), b: Array.from({ length: 100 }, (_, i) => `b${i}`).join('\n'), c: Array.from({ length: 100 }, (_, i) => `c${i}`).join('\n') }, { error: /1,010,000 combinations/ }],
  ],
};
