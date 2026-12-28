// Expected values: hand arithmetic, RFC 5322 (dates, folding), RFC 6265bis (cookie attributes and prefixes), RFC 8601 (Authentication-Results).
const OUTLOOK = `Received: from AM6PR04MB1234.eurprd04.prod.outlook.com (2603:10a6:20b:1a::12)
 by DB7PR04MB5678.eurprd04.prod.outlook.com with HTTPS; Tue, 15 Dec 2026
 09:00:07 +0000
Received: from smtp.mailer.example.net (203.0.113.9) by
 AM6PR04MB1234.eurprd04.prod.outlook.com (2603:10a6:20b:1a::12) with Microsoft
 SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id
 15.20.7091.11; Tue, 15 Dec 2026 10:00:05 +0100
Authentication-Results: spf=fail (sender IP is 203.0.113.9)
 smtp.mailfrom=mailer.example.net; dkim=none (message not signed)
 header.d=none;dmarc=fail action=quarantine header.from=bank.example;compauth=fail reason=000
Return-Path: bounce@mailer.example.net
From: Your Bank <service@bank.example>
Reply-To: help@elsewhere.example
Subject: =?utf-8?B?SGVsbG8g4pyU?=
Date: Tue, 15 Dec 2026 09:59:58 +0100`;

export default {
  'uptime-calculator': [
    [{}, { 'Downtime a day': '1 minute 26.4 seconds', 'Downtime a week': '10 minutes 4.8 seconds', 'Downtime a month': '43 minutes 50 seconds', 'Downtime a year': '8 hours 45 minutes 57.6 seconds', table: { 6: ['99.99%', '8.6 seconds', '4 minutes 23 seconds', '52 minutes 35.8 seconds'] } }],
    [{ p: 99 }, { 'Downtime a day': '14 minutes 24 seconds', 'Downtime a year': '3 days 15 hours 39 minutes 36 seconds' }],
    [{ p: 100 }, { 'Downtime a year': '0 seconds' }],
    [{ m: 'u', t: 43.8336 }, { Uptime: 99.9, 'Downtime a day': '1 minute 26.4 seconds' }],
    [{ m: 'u', t: 1, q: '3600' }, { Uptime: 99.8631 }],
    [{ m: 'u', t: 50000 }, { error: /longer than a month/ }],
    [{ p: 101 }, { error: /from 0 to 100/ }],
  ],
  'email-header-analyzer': [
    [{}, { Hops: 3, 'Total transit time': '6 seconds', SPF: 'pass (bounce@mail.example.com)', DKIM: 'pass (example.com)', DMARC: 'pass (example.com)', Subject: 'Your order has shipped ✔', From: '"Example Bikes" <news@example.com>', 'Message-ID': '<20261214101502.4F2A91C0063@mail-out.example.com>', table: { 0: [1, 'app-7.internal.example.com', 'mail-out.example.com', 'ESMTPSA', '2026-12-14 10:15:03 UTC', '—'], 1: [2, 'mail-out.example.com', 'mx.google.com', 'ESMTPS', '2026-12-14 10:15:08 UTC', '5 seconds'], 2: [3, '—', '2002:a05:6402:1a2b:b0:5c9:4f2d:7e1a', 'SMTP', '2026-12-14 10:15:09 UTC', '1 second'] }, note: /part of the same domain/ }],
    [{ h: OUTLOOK }, { Hops: 2, 'Total transit time': '2 seconds', SPF: 'fail (mailer.example.net)', DKIM: 'none', DMARC: 'fail (bank.example)', Subject: 'Hello ✔', tone: 'error', note: /bounces go to mailer\.example\.net.*Replies go to elsewhere\.example/, table: { 0: [1, 'smtp.mailer.example.net', 'AM6PR04MB1234.eurprd04.prod.outlook.com', 'Microsoft SMTP Server', '2026-12-15 09:00:05 UTC', '—'] } }],
    [{ h: 'Received: from a.example by b.example; Thu, 1 Jan 26 00:00:10 EST\nReceived: from c.example by a.example; Thu, 1 Jan 2026 05:00:20 GMT' }, { 'Total transit time': '−10 seconds', SPF: 'Not reported', note: /clocks/ }],
    [{ h: 'hello there' }, { error: /No headers found/ }],
  ],
  'http-header-checker': [
    [{}, { 'Security headers': '4 of 6 in place', 'Strict-Transport-Security': 'On for 365 days, subdomains included', 'Content-Security-Policy': /^Missing/, Framing: 'X-Frame-Options: SAMEORIGIN', Cookies: 'session: no Secure; theme: no Secure, no HttpOnly, no SameSite', 'Software named': 'Server: nginx/1.24.0, X-Powered-By: Express', 'Cache-Control': 'Fresh for 10 minutes; shared caches may keep it', ETag: /^Weak/, count: 12 }],
    [{ h: "HTTP/1.1 301 Moved\r\nLocation: https://example.com/\r\n\r\nHTTP/1.1 200 OK\r\nStrict-Transport-Security: max-age=86400\r\nContent-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: unsafe-url\r\nPermissions-Policy: camera=()\r\nCache-Control: no-store\r\nSet-Cookie: a=1; Secure; HttpOnly; SameSite=Strict\r\nServer: cloudflare" }, { 'Security headers': '3 of 6 in place', 'Strict-Transport-Security': /^On for 1 day, which is short/, 'Content-Security-Policy': 'Present, but it allows inline scripts.', Framing: "Set in the policy: frame-ancestors 'none'", 'Referrer-Policy': /^unsafe-url sends/, Cookies: 'All have Secure, HttpOnly and SameSite', 'Software named': 'No versions shown', 'Cache-Control': 'Never stored', ETag: 'Missing', count: 8 }],
    [{ h: 'just some words' }, { error: /No headers found/ }],
  ],
  'cookie-parser': [
    [{}, { Cookies: 2, Warnings: 1, note: /^theme: SameSite=None without Secure/, table: { 0: ['__Host-session', 'abc123', '', 'This host only', '/', 'Session', 'Yes', 'Yes', 'Lax'], 1: ['theme', 'dark%20blue', 'dark blue', 'example.com', 'Default', '30 days', 'No', 'No', 'None'] } }],
    [{ c: 'Cookie: a=1; b=hello%20world; c' }, { Cookies: 3, Warnings: 0, count: 3, table: { 1: ['b', 'hello%20world', 'hello world'], 2: ['', 'c', ''] } }],
    [{ c: '__Host-id=1; Domain=example.com; Secure; Path=/; Max-Age=abc; Expires=Wed, 21 Oct 2099 07:28:00 GMT' }, { Warnings: 2, note: /Max-Age must be a whole number.*__Host- prefix needs/, table: { 0: ['__Host-id', '1', '', 'example.com', '/', 'Until 2099-10-21 07:28:00 UTC', 'Yes', 'No', 'Not set'] } }],
    [{ c: 'Set-Cookie: old=; Expires=Thu, 01-Jan-70 00:00:00 GMT; Max-Age=0\nSet-Cookie: __Secure-x=1; expires=Sun, 06 Nov 1994 08:49:37 GMT' }, { Warnings: 1, table: { 0: ['old', '', '', null, null, 'Expires at once'], 1: ['__Secure-x', '1', '', null, null, 'Expired on 1994-11-06 08:49:37 UTC'] } }],
    [{ c: 'no cookies here' }, { error: /No cookies found/ }],
  ],
  'website-bandwidth-calculator': [
    [{}, { 'Your server sends': 132, 'All traffic': 330, 'Cache or CDN sends': 198, 'Page views': 150000, 'Average rate': 0.402, 'Rough peak rate': 2.008 }],
    [{ v: 1000, p: 1, s: 500, u: '1e3', c: 0, k: 1 }, { 'Your server sends': 0.5, 'All traffic': 0.5, 'Average rate': 0.002 }],
    [{ c: 120 }, { error: /from 0 to 100/ }],
  ],
  'email-signature-generator': [
    [{}, { text: /^<table cellpadding="0" cellspacing="0" border="0"[^>]*>\n {2}<tr><td style="[^"]*font-weight:bold;color:#1d4ed8;">Asha Rao<\/td><\/tr>\n[\s\S]*Product Designer · Example Studio[\s\S]*<a href="tel:\+442079460958"[^>]*>\+44 20 7946 0958<\/a>[\s\S]*<a href="mailto:asha@example\.com"[^>]*>asha@example\.com<\/a>[\s\S]*<a href="https:\/\/example\.com\/"[^>]*>example\.com<\/a><\/td><\/tr>\n<\/table>$/ }],
    [{ n: '<b>A & B</b>', r: '"x"', c: '', p: '', e: '', w: '' }, (o) => o.text.includes('&lt;b&gt;A &amp; B&lt;/b&gt;') && o.text.includes('&quot;x&quot;') && !o.text.includes('<b>') && (o.text.match(/<tr>/g) ?? []).length === 2],
    [{ e: 'nobody' }, { error: /not an email address/ }],
    [{ w: 'javascript:alert(1)' }, { error: /website/ }],
  ],
  'email-obfuscator': [
    [{}, { text: /^<!-- HTML entities -->\n&#104;&#101;&#108;&#108;&#111;&#64;&#101;&#120;&#97;&#109;&#112;&#108;&#101;&#46;&#99;&#111;&#109;\n\n<!-- Link with entities -->\n<a href="&#109;&#97;&#105;&#108;&#116;&#111;&#58;&#104;[^"]*">&#104;[\s\S]*var u="hello",d="example\.com"[\s\S]*direction:rtl;">moc\.elpmaxe@olleh<\/span>$/, count: 4 }],
    [{ e: 'a+b@example.com', t: '</script><b>Mail' }, (o) => (o.text.match(/<\/script>/g) ?? []).length === 1 && o.text.includes('&lt;/script&gt;&lt;b&gt;Mail</a>') && o.text.includes('a.textContent="\\u003c/script>\\u003cb>Mail"') && !o.text.includes('<b>')],
    [{ e: 'nobody' }, { error: /not an email address/ }],
    [{ e: 'a\ud800b@example.com' }, { error: /not an email address/ }],
  ],
  'resource-hints-generator': [
    [{}, { Tags: 7, text: '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="/css/site.css" as="style">\n<link rel="preload" href="/img/hero.avif" as="image" type="image/avif">\n<link rel="modulepreload" href="/js/app.mjs">\n<link rel="dns-prefetch" href="https://www.googletagmanager.com">\n<link rel="prefetch" href="/pricing">', 'Link header': /^Link: <https:\/\/fonts\.gstatic\.com>; rel=preconnect; crossorigin, <\/fonts\/inter-var\.woff2>; rel=preload; as=font; type="font\/woff2"; crossorigin, <\/css\/site\.css>; rel=preload; as=style, / }],
    [{ u: 'https://cdn.example.com/a.js?v=1&x=2\n//cdn.example.com/lib/x.css\ndata.json', r: 'preload' }, { text: '<link rel="preload" href="https://cdn.example.com/a.js?v=1&amp;x=2" as="script">\n<link rel="preload" href="//cdn.example.com/lib/x.css" as="style">\n<link rel="preload" href="data.json" as="fetch" crossorigin>' }],
    [{ u: 'https://cdn.example.com/lib/app.js', r: 'dns-prefetch' }, { text: '<link rel="dns-prefetch" href="https://cdn.example.com">', 'Link header': 'Link: <https://cdn.example.com>; rel=dns-prefetch' }],
    [{ u: '/css/site.css', r: 'preconnect' }, { error: /Line 1: preconnect needs a full address/ }],
    [{ u: '/a.css\nnot an address' }, { error: /Line 2 is not an address/ }],
  ],
  'youtube-thumbnail-links': [
    [{}, { 'Video ID': 'jNQXAC9IVRw', 'default.jpg, 120 × 90': 'https://i.ytimg.com/vi/jNQXAC9IVRw/default.jpg', 'maxresdefault.jpg, 1280 × 720': 'https://i.ytimg.com/vi/jNQXAC9IVRw/maxresdefault.jpg', 'hqdefault.webp, 480 × 360': 'https://i.ytimg.com/vi_webp/jNQXAC9IVRw/hqdefault.webp' }],
    [{ u: 'youtu.be/a-b_c1D2e3F?t=42' }, { 'Video ID': 'a-b_c1D2e3F' }],
    [{ u: 'https://m.youtube.com/shorts/a-b_c1D2e3F?feature=share' }, { 'Video ID': 'a-b_c1D2e3F' }],
    [{ u: 'https://www.youtube-nocookie.com/embed/a-b_c1D2e3F' }, { 'Video ID': 'a-b_c1D2e3F' }],
    [{ u: 'https://www.youtube.com/live/a-b_c1D2e3F?si=xyz' }, { 'Video ID': 'a-b_c1D2e3F' }],
    [{ u: 'https://music.youtube.com/watch?list=PL123&v=a-b_c1D2e3F' }, { 'Video ID': 'a-b_c1D2e3F' }],
    [{ u: 'https://vimeo.com/watch?v=a-b_c1D2e3F' }, { error: /not a YouTube video link/ }],
    [{ u: 'https://www.youtube.com/watch?v=short' }, { error: /not a YouTube video link/ }],
  ],
  'open-graph-image-sizes': [
    [{}, { count: 5, table: { 0: ['Link preview (og:image)', '1200 × 630', '1.91:1'], 3: ['Page cover', '851 × 315', '2.7:1'] }, note: /change these sizes/ }],
    [{ n: 'ig' }, { table: { 1: ['Portrait post', '1080 × 1350', '4:5'], 3: ['Story or reel', '1080 × 1920', '9:16'] } }],
    [{ n: 'yt' }, { table: { 0: ['Video thumbnail', '1280 × 720', '16:9'], 1: ['Channel banner', '2560 × 1440', '16:9'] } }],
  ],
};
