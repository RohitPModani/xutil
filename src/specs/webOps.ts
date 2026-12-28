import { area, color, escapeXml, fix, linesOf, num, pos, select, text, unit, type Cell, type Specs } from './engine';

const MONTH = 30.44 * 86400;
const YEAR = 365.25 * 86400;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** Seconds as “8 hours 45 minutes 57.6 seconds”. */
const dur = (sec: number): string => {
  if (!Number.isFinite(sec) || Math.abs(sec) > 1e14) throw new Error('The result is too large to show. Use smaller numbers.');
  if (sec < 0) return `−${dur(-sec)}`;
  if (sec < 1) return sec === 0 ? '0 seconds' : `${fix(sec * 1000, 1)} milliseconds`;
  const T = Math.round(sec * 10);
  const [d, h, m, s] = [Math.floor(T / 864000), Math.floor((T % 864000) / 36000), Math.floor((T % 36000) / 600), (T % 600) / 10];
  return [d && plural(d, 'day'), h && plural(h, 'hour'), m && plural(m, 'minute'), (s || !(d || h || m)) && plural(s, 'second')].filter(Boolean).join(' ');
};

const MON = 'janfebmaraprmayjunjulaugsepoctnovdec';
const ZONE: Record<string, number> = { EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420 };
/** An RFC 5322 date as milliseconds, or NaN. Two-digit years below `pivot` are 20xx. Cookie dates ignore the zone (RFC 6265 5.1.1). */
const stamp = (s: string, pivot = 50, zoned = true): number => {
  const m = /(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s-]+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([+-]\d{4}|[A-Za-z]+)?/.exec(s);
  if (!m) return NaN;
  const mon = MON.indexOf(m[2].toLowerCase()) / 3;
  let y = Number(m[3]);
  if (m[3].length < 3) y += y < pivot ? 2000 : 1900;
  const z = m[7] ?? '';
  const off = !zoned ? 0 : /^[+-]\d{4}$/.test(z) ? (z[0] === '-' ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(3))) : ZONE[z.toUpperCase()] ?? 0;
  const [d, h, mi, sec] = [Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)];
  if (!Number.isInteger(mon) || mon < 0 || y < 1000 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 60) return NaN;
  return Date.UTC(y, mon, d, h, mi, sec) - off * 60000;
};
const utc = (ms: number) => `${new Date(ms).toISOString().slice(0, 19).replace('T', ' ')} UTC`;

type Header = [name: string, value: string];
/** Header lines with folded ones joined (RFC 5322 2.2.3). Mail stops at the first blank line; HTTP keeps the last response. */
const headersOf = (src: string, http = false): Header[] => {
  let list: Header[] = [];
  for (const l of linesOf(src)) {
    if (!l.trim()) {
      if (list.length && !http) break;
      continue;
    }
    if (http && /^HTTP\/[\d.]+\s+\d{3}/i.test(l.trim())) {
      list = [];
      continue;
    }
    if (/^[ \t]/.test(l) && list.length) {
      const last = list[list.length - 1];
      last[1] = `${last[1]} ${l.trim()}`.trim();
      continue;
    }
    const m = /^([!-9;-~]+)[ \t]*:[ \t]*(.*)$/.exec(l.trim());
    if (m) list.push([m[1], m[2]]);
  }
  return list;
};
const pick = (list: Header[], name: string) => list.filter(([n]) => n.toLowerCase() === name).map(([, v]) => v);
/** RFC 2047 encoded words, as in “=?UTF-8?B?…?=”. */
const words = (s: string) =>
  s.replace(/(\?=)\s+(?==\?)/g, '$1').replace(/=\?([^?\s]+)\?([bq])\?([^?\s]*)\?=/gi, (all, cs: string, e: string, t: string) => {
    try {
      const bin = e.toLowerCase() === 'b' ? atob(t) : t.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      return new TextDecoder(cs.replace(/\*.*$/, '')).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch {
      return all;
    }
  });
const domainOf = (v: string) => {
  const a = /<([^<>]*)>\s*$/.exec(v)?.[1] ?? v;
  const at = a.lastIndexOf('@');
  return at < 0 ? '' : a.slice(at + 1).trim().replace(/[>\s"].*$/, '').toLowerCase();
};
const email = (s: string) => {
  const t = s.trim();
  if (!/^[^\s@<>"',;:\\()[\]\ud800-\udfff]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(t)) throw new Error('That is not an email address. Enter one such as hello@example.com.');
  return t;
};

const MAIL = `Delivered-To: asha@example.org
Received: by 2002:a05:6402:1a2b:b0:5c9:4f2d:7e1a with SMTP id k11csp482913edv;
        Mon, 14 Dec 2026 02:15:09 -0800 (PST)
Received: from mail-out.example.com (mail-out.example.com. [198.51.100.25])
        by mx.google.com with ESMTPS id d9si1234567wrx.221.2026.12.14.02.15.08
        for <asha@example.org>
        (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384 bits=256/256);
        Mon, 14 Dec 2026 02:15:08 -0800 (PST)
Received: from app-7.internal.example.com (app-7.internal.example.com [10.0.4.17])
        by mail-out.example.com (Postfix) with ESMTPSA id 4F2A91C0063
        for <asha@example.org>; Mon, 14 Dec 2026 10:15:03 +0000 (UTC)
Return-Path: <bounce@mail.example.com>
Received-SPF: pass (google.com: domain of bounce@mail.example.com designates 198.51.100.25 as permitted sender) client-ip=198.51.100.25;
Authentication-Results: mx.google.com;
       dkim=pass header.i=@example.com header.s=s2026 header.b=QmFzZTY0;
       spf=pass (google.com: domain of bounce@mail.example.com designates 198.51.100.25 as permitted sender) smtp.mailfrom=bounce@mail.example.com;
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=example.com
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=example.com; s=s2026;
        h=from:to:subject:date:message-id; bh=47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=;
        b=QmFzZTY0
Date: Mon, 14 Dec 2026 10:15:02 +0000
From: "Example Bikes" <news@example.com>
To: Asha Rao <asha@example.org>
Subject: =?UTF-8?Q?Your_order_has_shipped_=E2=9C=94?=
Message-ID: <20261214101502.4F2A91C0063@mail-out.example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8`;

const HTTP = `HTTP/2 200
date: Mon, 14 Dec 2026 10:15:02 GMT
content-type: text/html; charset=utf-8
server: nginx/1.24.0
x-powered-by: Express
strict-transport-security: max-age=31536000; includeSubDomains
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
referrer-policy: strict-origin-when-cross-origin
cache-control: public, max-age=600
etag: W/"5f2a-18c9d3b7a40"
set-cookie: session=abc123; Path=/; HttpOnly; SameSite=Lax
set-cookie: theme=dark; Path=/; Max-Age=31536000`;

const ATTR = /^(domain|path|expires|max-age|secure|httponly|samesite|partitioned|priority)$/i;
const pair = (p: string): [string, string] => {
  const i = p.indexOf('=');
  return i < 0 ? ['', p.trim()] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
};

const KNOWN = new Map<string, [as: string, type?: string]>([
  ['woff2', ['font', 'font/woff2']], ['woff', ['font', 'font/woff']], ['ttf', ['font', 'font/ttf']], ['otf', ['font', 'font/otf']],
  ['css', ['style']], ['js', ['script']], ['mjs', ['script']], ['vtt', ['track']],
  ['png', ['image']], ['jpg', ['image']], ['jpeg', ['image']], ['gif', ['image']], ['ico', ['image']],
  ['svg', ['image', 'image/svg+xml']], ['webp', ['image', 'image/webp']], ['avif', ['image', 'image/avif']],
]);

const THUMBS: [string, string][] = [['default', '120 × 90'], ['mqdefault', '320 × 180'], ['hqdefault', '480 × 360'], ['sddefault', '640 × 480'], ['maxresdefault', '1280 × 720']];
const ytId = (v: string) => {
  const t = v.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return '';
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const seg = u.pathname.split('/').filter(Boolean);
  const first = seg[0] ?? '';
  const id = host === 'youtu.be' ? first : /^youtube(-nocookie)?\.com$/.test(host) ? (first === 'watch' ? u.searchParams.get('v') : /^(shorts|embed|live|v|e)$/.test(first) ? seg[1] : '') : /^(i\d?\.ytimg\.com|img\.youtube\.com)$/.test(host) && /^vi(_webp)?$/.test(first) ? seg[1] : '';
  return id && /^[\w-]{11}$/.test(id) ? id : '';
};

const SIZES: Record<string, Cell[][]> = {
  og: [['Link preview (og:image)', '1200 × 630', '1.91:1'], ['Square post', '1080 × 1080', '1:1'], ['Story', '1080 × 1920', '9:16'], ['Page cover', '851 × 315', '2.7:1'], ['Profile picture', '320 × 320', '1:1']],
  x: [['Link preview (large card)', '1200 × 628', '1.91:1'], ['Post image', '1600 × 900', '16:9'], ['Header', '1500 × 500', '3:1'], ['Profile picture', '400 × 400', '1:1']],
  li: [['Link preview', '1200 × 627', '1.91:1'], ['Square post', '1200 × 1200', '1:1'], ['Personal cover', '1584 × 396', '4:1'], ['Company cover', '1128 × 191', '5.9:1'], ['Profile picture', '400 × 400', '1:1']],
  ig: [['Square post', '1080 × 1080', '1:1'], ['Portrait post', '1080 × 1350', '4:5'], ['Landscape post', '1080 × 566', '1.91:1'], ['Story or reel', '1080 × 1920', '9:16'], ['Profile picture', '320 × 320', '1:1']],
  yt: [['Video thumbnail', '1280 × 720', '16:9'], ['Channel banner', '2560 × 1440', '16:9'], ['Banner area shown on every screen', '1546 × 423', '3.65:1'], ['Channel picture', '800 × 800', '1:1'], ['Short', '1080 × 1920', '9:16']],
  pin: [['Standard pin', '1000 × 1500', '2:3'], ['Square pin', '1000 × 1000', '1:1'], ['Profile picture', '165 × 165', '1:1']],
  tt: [['Video or photo post', '1080 × 1920', '9:16'], ['Profile picture', '200 × 200', '1:1']],
  wa: [['Link preview (og:image)', '1200 × 630', '1.91:1'], ['Status', '1080 × 1920', '9:16'], ['Profile picture', '500 × 500', '1:1']],
};

const specs: Specs = {
  'uptime-calculator': {
    fields: [
      select('m', 'Work out', [['d', 'Downtime from uptime'], ['u', 'Uptime from downtime']]),
      num('p', 'Uptime', 99.9, { min: 0, max: 100, hint: 'Per cent, such as 99.9.', when: (r) => r.m !== 'u' }),
      pos('t', 'Downtime a month', 45, { when: (r) => r.m === 'u' }),
      select('q', 'Counted in', [['60', 'Minutes'], ['1', 'Seconds'], ['3600', 'Hours']], '60', { when: (r) => r.m === 'u' }),
    ],
    lead: false,
    run: ({ n, s }) => {
      const table = {
        caption: 'Common levels',
        head: ['Uptime', 'A day', 'A month', 'A year'],
        rows: [90, 95, 99, 99.5, 99.9, 99.95, 99.99, 99.999].map((x): Cell[] => [`${x}%`, dur((86400 * (100 - x)) / 100), dur((MONTH * (100 - x)) / 100), dur((YEAR * (100 - x)) / 100)]),
      };
      if (s.m === 'u') {
        const sec = n.t * Number(s.q);
        if (sec > MONTH) throw new Error('That is longer than a month of 30.44 days. Enter a shorter downtime.');
        const f = sec / MONTH;
        return { rows: [['Uptime', unit((1 - f) * 100, '%', 4)], ['Downtime a day', dur(86400 * f)], ['Downtime a week', dur(604800 * f)], ['Downtime a year', dur(YEAR * f)]], table };
      }
      const f = (100 - n.p) / 100;
      return { rows: [['Downtime a day', dur(86400 * f)], ['Downtime a week', dur(604800 * f)], ['Downtime a month', dur(MONTH * f)], ['Downtime a year', dur(YEAR * f)]], table };
    },
    about: {
      seo: 'Uptime Calculator: SLA Percentage to Downtime',
      intro: 'An uptime calculator that turns a percentage such as 99.9% into the downtime it allows per day, week, month and year, and works backwards too.',
      notes: ['Allowed downtime is the period multiplied by the share that may be down: 0.1% of a day is 86.4 seconds.', 'A month is counted as 30.44 days and a year as 365.25 days, the long-run averages.', 'The other direction divides the downtime by the length of a month to give the percentage.', 'It does not know how a contract counts planned maintenance or partial outages. Read the agreement for that.'],
      example: 'Uptime 99.9%\nA day: 1 minute 26.4 seconds\nA month: 43 minutes 50 seconds\nA year: 8 hours 45 minutes 57.6 seconds',
      faq: [['What does “three nines” mean?', 'An uptime of 99.9%, which allows about 8 hours 46 minutes of downtime a year. Four nines, 99.99%, allows about 53 minutes.'], ['Why does my provider quote a slightly different figure?', 'Some count a month as 30 days or the real calendar month. At 99.9% the difference is under a minute.'], ['Does planned maintenance count as downtime?', 'That depends on the agreement. Many exclude maintenance that was announced in advance.']],
    },
  },
  'email-header-analyzer': {
    fields: [area('h', 'Headers', MAIL, { rows: 14, hint: 'In Gmail: the three dots, then “Show original”. In Outlook: File, then Properties.' })],
    lead: false,
    run: ({ s }) => {
      const list = headersOf(s.h);
      if (!list.length) throw new Error('No headers found. Paste the raw headers, with lines such as “Received:” and “From:”.');
      const first = (n: string) => pick(list, n)[0] ?? '';
      const one = (n: string) => words(first(n)) || 'Not given';
      const hops = pick(list, 'received').reverse().map((v) => {
        const at = v.lastIndexOf(';');
        const bare = v.replace(/\([^()]*\)/g, ' ');
        const word = (re: RegExp) => re.exec(bare)?.[1].replace(/;$/, '') ?? '';
        return { from: word(/^\s*from\s+(\S+)/i), by: word(/(?:^|\s)by\s+(\S+)/i), via: word(/\swith\s+(.+?)(?=\s+(?:id|for|via)\s|\s*;|\s*$)/i).trim(), t: at < 0 ? NaN : stamp(v.slice(at + 1)) };
      });
      let prev = NaN;
      let skew = false;
      const rows = hops.map((h, i): Cell[] => {
        const timed = Number.isFinite(h.t);
        const delay = timed && Number.isFinite(prev) ? dur((h.t - prev) / 1000) : '—';
        if (timed && h.t < prev) skew = true;
        if (timed) prev = h.t;
        return [i + 1, h.from || '—', h.by || '—', h.via || '—', timed ? utc(h.t) : 'No time', delay];
      });
      const times = hops.map((h) => h.t).filter(Number.isFinite);
      const auth = first('authentication-results');
      const verdict = (method: string, prop: RegExp) =>
        auth.split(';').map((p) => p.trim()).filter((p) => p.toLowerCase().startsWith(`${method}=`)).map((p) => {
          const r = /^[a-z]+=([a-z]+)/i.exec(p)?.[1].toLowerCase() ?? '';
          const who = prop.exec(p)?.[1].replace(/^@/, '');
          return r && who && who !== 'none' ? `${r} (${who})` : r;
        }).filter(Boolean).join(', ');
      const spf = verdict('spf', /smtp\.mailfrom=(\S+)/i) || (/^[a-z]+/i.exec(first('received-spf'))?.[0].toLowerCase() ?? '');
      const dkim = verdict('dkim', /header\.[di]=(\S+)/i);
      const dmarc = verdict('dmarc', /header\.from=(\S+)/i);
      const notes: string[] = [];
      const [fd, rd, rt] = [domainOf(first('from')), domainOf(first('return-path')), domainOf(first('reply-to'))];
      if (fd && rd && fd !== rd) notes.push(rd.endsWith(`.${fd}`) || fd.endsWith(`.${rd}`) ? `Return-Path uses ${rd}, part of the same domain as the From address at ${fd}. That is usual for bulk mail.` : `The From address is at ${fd} but bounces go to ${rd}. Mailing services do this and so do forgeries, so check that DKIM or DMARC passes for ${fd}.`);
      if (fd && rt && rt !== fd) notes.push(`Replies go to ${rt}, not to ${fd}.`);
      const failed = [spf, dkim, dmarc].some((x) => /fail|permerror/.test(x));
      if (failed) notes.push('At least one check failed. Treat the message with care.');
      if (skew) notes.push('A negative delay means the clocks of two servers disagree.');
      return {
        rows: [
          ['From', one('from')], ['To', one('to')], ['Subject', one('subject')], ['Date', one('date')], ['Message-ID', one('message-id')], ['Return-Path', one('return-path')],
          ['Hops', hops.length], ['Total transit time', times.length > 1 ? dur((times[times.length - 1] - times[0]) / 1000) : 'Needs two hops with a time'],
          ['SPF', spf || 'Not reported'], ['DKIM', dkim || 'Not reported'], ['DMARC', dmarc || 'Not reported'],
        ],
        table: { caption: 'Route, oldest hop first', head: ['Hop', 'From', 'By', 'With', 'Time', 'Delay'], rows },
        note: notes.join(' ') || undefined,
        tone: failed ? 'error' : undefined,
      };
    },
    about: {
      seo: 'Email Header Analyzer: Hops, SPF, DKIM and DMARC',
      intro: 'An email header analyser that lists each server a message passed, how long every hop took, and what SPF, DKIM and DMARC said about the sender.',
      notes: ['Folded lines are joined first, as RFC 5322 describes. Each server adds its Received line at the top, so the route is read from the bottom up.', 'A delay is the time on one hop minus the time on the one before, with time zones taken into account.', 'SPF, DKIM and DMARC verdicts come from the topmost Authentication-Results line, which your own mail provider wrote.', 'It reads what the headers say and cannot prove them. Lines below the first server you trust may have been forged by the sender.'],
      faq: [['Where do I find the raw headers?', 'In Gmail open the message, press the three dots and choose “Show original”. In Outlook open File, then Properties. In Apple Mail choose View, Message, All Headers.'], ['Why is a delay negative?', 'The clocks of two servers differ by a few seconds. It is harmless.'], ['The From and Return-Path domains differ. Is it spam?', 'Not by itself. Newsletters and shop systems send through a mailing service with its own bounce address. A DMARC pass for the From domain is the stronger sign.']],
    },
  },
  'http-header-checker': {
    fields: [area('h', 'Response headers', HTTP, { rows: 12, hint: 'The output of curl -I https://example.com, or the headers from your browser’s network panel.' })],
    lead: 'Security headers',
    run: ({ s }) => {
      const list = headersOf(s.h, true);
      if (!list.length) throw new Error('No headers found. Paste the output of curl -I, with lines such as “content-type: text/html”.');
      const get = (n: string) => pick(list, n).join(', ');
      let ok = 0;
      const good = (v: string) => (ok++, v);

      const hstsRaw = get('strict-transport-security');
      const age = Math.min(Number(/max-age\s*=\s*"?(\d+)/i.exec(hstsRaw)?.[1] ?? 0), 1e10);
      const hsts = !hstsRaw ? 'Missing. A first visit can still go over plain HTTP.' : age === 0 ? 'Switched off: max-age is 0 or absent.' : age < 15768000 ? `On for ${dur(age)}, which is short. Use at least six months.` : good(`On for ${dur(age)}${/includesubdomains/i.test(hstsRaw) ? ', subdomains included' : ''}`);

      const cspRaw = get('content-security-policy');
      const dirs = cspRaw.split(/[;,]/).map((d) => d.trim());
      const dir = (n: string) => dirs.find((d) => d.toLowerCase().split(/\s+/)[0] === n);
      const src = dir('script-src') ?? dir('default-src');
      const weak = !src ? ['it has no script-src or default-src'] : /'(nonce-|sha(256|384|512)-|strict-dynamic)/i.test(src) ? [] : [/'unsafe-inline'/i.test(src) && 'it allows inline scripts', /'unsafe-eval'/i.test(src) && 'it allows eval'].filter((x): x is string => Boolean(x));
      const csp = !cspRaw ? (get('content-security-policy-report-only') ? 'Report-only: breaches are reported but nothing is blocked.' : 'Missing. Nothing limits where scripts may load from.') : weak.length ? `Present, but ${weak.join(' and ')}.` : good('Present');

      const nosniff = get('x-content-type-options');
      const xcto = !nosniff ? 'Missing. Add “nosniff”.' : /^\s*nosniff\s*$/i.test(nosniff) ? good('nosniff') : 'Present, but the only valid value is “nosniff”.';

      const xfo = get('x-frame-options').trim();
      const fa = dir('frame-ancestors');
      const framing = fa ? good(`Set in the policy: ${fa}`) : /^(deny|sameorigin)$/i.test(xfo) ? good(`X-Frame-Options: ${xfo.toUpperCase()}`) : xfo ? 'X-Frame-Options has a value browsers ignore. Use DENY or SAMEORIGIN.' : 'Missing. Other sites can show this page inside a frame.';

      const refRaw = get('referrer-policy').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
      const ref = refRaw[refRaw.length - 1] ?? '';
      const referrer = !ref ? 'Missing. Browsers then use strict-origin-when-cross-origin.' : /^(unsafe-url|no-referrer-when-downgrade)$/.test(ref) ? `${ref} sends the full address to other sites.` : good(ref);

      const permissions = get('permissions-policy') ? good('Present') : 'Missing. It can switch off the camera, microphone and location.';

      const cookies = pick(list, 'set-cookie').map((c) => {
        const lacks = [!/;\s*secure\s*(;|$)/i.test(c) && 'no Secure', !/;\s*httponly\s*(;|$)/i.test(c) && 'no HttpOnly', !/;\s*samesite\s*=/i.test(c) && 'no SameSite'].filter(Boolean);
        return lacks.length ? `${pair(c.split(';')[0])[0] || 'unnamed'}: ${lacks.join(', ')}` : '';
      });
      const cookie = !cookies.length ? 'None set' : cookies.filter(Boolean).join('; ') || 'All have Secure, HttpOnly and SameSite';

      const server = get('server');
      const shown = [/\d/.test(server) && `Server: ${server}`, get('x-powered-by') && `X-Powered-By: ${get('x-powered-by')}`, get('x-aspnet-version') && `X-AspNet-Version: ${get('x-aspnet-version')}`].filter(Boolean);

      const ccRaw = get('cache-control').toLowerCase();
      const cc = ccRaw.split(',').map((x) => x.trim());
      const secs = (n: string) => {
        const v = cc.find((x) => x.startsWith(`${n}=`))?.slice(n.length + 1).replace(/"/g, '') ?? '';
        return /^\d+$/.test(v) ? Math.min(Number(v), 1e10) : NaN;
      };
      const [max, shared] = [secs('max-age'), secs('s-maxage')];
      const cache = !ccRaw.trim() ? 'Missing. Browsers guess how long to keep the page.' : cc.includes('no-store') ? 'Never stored' : [
        cc.includes('no-cache') || max === 0 ? 'Checked with the server every time' : Number.isFinite(max) ? `Fresh for ${dur(max)}` : 'No lifetime given',
        Number.isFinite(shared) && `shared caches keep it for ${dur(shared)}`,
        cc.includes('private') && 'only the visitor’s browser may keep it',
        cc.includes('public') && 'shared caches may keep it',
        cc.includes('immutable') && 'never rechecked while fresh',
      ].filter(Boolean).join('; ');
      const etagRaw = get('etag');
      const etag = etagRaw ? (/^W\//.test(etagRaw) ? 'Weak validator: the browser can ask whether the page changed' : 'Strong validator: the browser can ask whether the page changed') : get('last-modified') ? 'None, but Last-Modified does the same job' : 'Missing';

      return {
        rows: [
          ['Security headers', `${ok} of 6 in place`],
          ['Strict-Transport-Security', hsts], ['Content-Security-Policy', csp], ['X-Content-Type-Options', xcto], ['Framing', framing], ['Referrer-Policy', referrer], ['Permissions-Policy', permissions],
          ['Cookies', cookie], ['Software named', shown.length ? shown.join(', ') : 'No versions shown'], ['Cache-Control', cache], ['ETag', etag],
        ],
        table: { caption: 'Headers', head: ['Header', 'Value'], rows: list.map(([n, v]) => [n, v]) },
        tone: ok === 6 ? 'success' : undefined,
      };
    },
    about: {
      seo: 'HTTP Header Checker: Security Headers Report',
      intro: 'An HTTP header checker that reads pasted response headers, reports which security headers are missing or weak, and sums up cookies and caching.',
      notes: ['It looks for six headers: Strict-Transport-Security, Content-Security-Policy, X-Content-Type-Options, framing rules, Referrer-Policy and Permissions-Policy.', 'A policy is called weak when its script rule allows inline scripts or eval without a nonce or hash. HSTS is called short below six months.', 'Cookies are checked for Secure, HttpOnly and SameSite, and Server or X-Powered-By lines for version numbers.', 'It reads only what you paste and fetches nothing. With several responses, as from curl -IL, the last one is used.'],
      faq: [['How do I get the headers?', 'Run curl -I https://example.com in a terminal, or open the network panel of your browser, click the page request and copy the response headers.'], ['Do I need all six headers?', 'HSTS, nosniff and a framing rule suit almost every site. A Content-Security-Policy takes more work but does the most against injected scripts.'], ['Is X-Frame-Options still needed?', 'The frame-ancestors rule of a Content-Security-Policy replaces it. Sending both does no harm.']],
    },
  },
  'cookie-parser': {
    fields: [area('c', 'Cookie header', 'Set-Cookie: __Host-session=abc123; Path=/; Secure; HttpOnly; SameSite=Lax\nSet-Cookie: theme=dark%20blue; Domain=.example.com; Max-Age=2592000; SameSite=None', { rows: 6, hint: 'A Cookie: header, or one Set-Cookie: line for each cookie.' })],
    run: ({ s }) => {
      const lines = linesOf(s.c).map((l) => l.trim()).filter(Boolean);
      if (!lines.some((l) => l.includes('='))) throw new Error('No cookies found. Paste a Cookie header such as “a=1; b=2”, or Set-Cookie lines.');
      if (lines.length > 500) throw new Error('Enter at most 500 lines.');
      const dec = (v: string) => {
        try {
          const d = decodeURIComponent(v);
          return d === v ? '' : d;
        } catch {
          return '';
        }
      };
      const warn: string[] = [];
      const sent: Cell[][] = [];
      const set: Cell[][] = [];
      for (const line of lines) {
        const m = /^(set-cookie|cookie)\s*:\s*(.*)$/i.exec(line);
        const parts = (m ? m[2] : line).split(';').map((p) => p.trim());
        const isSet = m ? m[1].toLowerCase() === 'set-cookie' : parts.slice(1).some((p) => ATTR.test(p.split('=')[0].trim()));
        if (!isSet) {
          for (const p of parts.filter(Boolean)) sent.push([pair(p)[0], pair(p)[1], dec(pair(p)[1])]);
          continue;
        }
        const [name, value] = pair(parts[0]);
        if (!name && !value) continue;
        const a = new Map<string, string>();
        for (const p of parts.slice(1).filter(Boolean)) a.set((p.includes('=') ? pair(p)[0] : p).toLowerCase(), p.includes('=') ? pair(p)[1] : '');
        const label = name || 'The unnamed cookie';
        const [secure, domain, path] = [a.has('secure'), (a.get('domain') ?? '').replace(/^\./, '').toLowerCase(), a.get('path') ?? ''];
        const [ma, ex, ss] = [a.get('max-age'), a.get('expires'), a.get('samesite')];
        let life = 'Session';
        if (ma !== undefined && /^-?\d+$/.test(ma)) {
          const sec = Math.min(Number(ma), 1e12);
          life = sec <= 0 ? 'Expires at once' : dur(sec);
          if (sec > 400 * 86400) warn.push(`${label}: browsers cap a lifetime at 400 days.`);
        } else if (ex !== undefined) {
          const t = stamp(ex, 70, false);
          if (Number.isFinite(t)) life = t <= Date.now() ? `Expired on ${utc(t)}` : `Until ${utc(t)}`;
          else warn.push(`${label}: the Expires date is not in the usual form, such as Wed, 21 Oct 2026 07:28:00 GMT.`);
        }
        if (ma !== undefined && !/^-?\d+$/.test(ma)) warn.push(`${label}: Max-Age must be a whole number of seconds, so browsers ignore it.`);
        const known = /^(strict|lax|none)$/i.test(ss ?? '');
        const same = known ? `${ss![0].toUpperCase()}${ss!.slice(1).toLowerCase()}` : 'Not set';
        if (ss !== undefined && !known) warn.push(`${label}: SameSite has a value browsers do not know, so it counts as not set.`);
        if (same === 'None' && !secure) warn.push(`${label}: SameSite=None without Secure is rejected by browsers.`);
        if (/^__secure-/i.test(name) && !secure) warn.push(`${label}: the __Secure- prefix needs the Secure attribute.`);
        if (/^__host-/i.test(name) && (!secure || path !== '/' || a.has('domain'))) warn.push(`${label}: the __Host- prefix needs Secure, Path=/ and no Domain.`);
        set.push([name, value, dec(value), domain || 'This host only', path.startsWith('/') ? path : 'Default', life, secure ? 'Yes' : 'No', a.has('httponly') ? 'Yes' : 'No', same]);
      }
      const head = ['Name', 'Value', 'Decoded'];
      const rows = set.length ? [...set, ...sent.map((r) => [...r, '', '', '', '', '', ''])] : sent;
      if (!rows.length) throw new Error('No cookies found. Paste a Cookie header such as “a=1; b=2”, or Set-Cookie lines.');
      return {
        rows: [['Cookies', rows.length], ['Warnings', warn.length]],
        table: { head: set.length ? [...head, 'Domain', 'Path', 'Lifetime', 'Secure', 'HttpOnly', 'SameSite'] : head, rows },
        note: warn.join(' ') || undefined,
      };
    },
    about: {
      seo: 'Cookie Parser: Read Cookie and Set-Cookie Headers',
      intro: 'A cookie parser that splits a Cookie or Set-Cookie header into names, values and attributes, shows each lifetime and warns about unsafe settings.',
      notes: ['A Cookie header is split at semicolons into name and value pairs. A Set-Cookie line holds one cookie followed by its attributes.', 'Max-Age wins over Expires when both are present, as browsers do. Neither means the cookie lasts until the browser closes.', 'Warnings cover SameSite=None without Secure and the rules for the __Host- and __Secure- name prefixes.', 'Values are shown as sent, with a URL-decoded copy where that differs. It does not decode Base64 or signed tokens.'],
      faq: [['What is the difference between Cookie and Set-Cookie?', 'A server sends Set-Cookie to store a cookie, with attributes such as Path and Secure. The browser sends back only names and values in the Cookie header.'], ['What does the __Host- prefix do?', 'Browsers accept such a cookie only with Secure, with Path=/ and without Domain, so a subdomain cannot overwrite it.'], ['Why is the lifetime capped at 400 days?', 'The current cookie standard asks browsers to limit how long a cookie may live. Chrome already does.']],
    },
  },
  'website-bandwidth-calculator': {
    fields: [pos('v', 'Visitors a month', 50000), pos('p', 'Pages per visit', 3), pos('s', 'Average page size', 2.2), select('u', 'Size in', [['1e6', 'MB'], ['1e3', 'KB']]), num('c', 'Served from cache or CDN', 60, { min: 0, max: 100, hint: 'Per cent that your own server does not send.' }), num('k', 'Peak, times the average', 5, { min: 1, hint: 'Busy hours often run at three to ten times the average.' })],
    run: ({ n, s }) => {
      const views = n.v * n.p;
      const bytes = views * n.s * Number(s.u);
      const own = bytes * (1 - n.c / 100);
      const rate = (own * 8) / 1e6 / MONTH;
      return { rows: [['Your server sends', unit(own / 1e9, 'GB a month', 2)], ['All traffic', unit(bytes / 1e9, 'GB a month', 2)], ['Cache or CDN sends', unit((bytes - own) / 1e9, 'GB a month', 2)], ['Page views', unit(views, 'a month', 0)], ['Average rate', unit(rate, 'Mbit/s', 3)], ['Rough peak rate', unit(rate * n.k, 'Mbit/s', 3)]] };
    },
    about: {
      seo: 'Website Bandwidth Calculator: GB a Month',
      intro: 'A website bandwidth calculator that turns monthly visitors, pages per visit and page size into GB a month, with average and peak Mbit/s.',
      notes: ['Transfer is visitors × pages per visit × page size. The cached share is taken off to give what your own server sends.', 'The average rate spreads that over a month of 30.44 days. The peak is the average times the factor you set.', 'A GB is counted as 1,000 MB, as hosting companies bill it.', 'It leaves out bots, downloads, video and API calls, which can outweigh the pages themselves.'],
      example: '50,000 visitors × 3 pages × 2.2 MB = 330 GB\n60% from a CDN leaves 132 GB for your server',
      faq: [['How do I find my average page size?', 'Open the network panel of your browser, reload the page with the cache switched off and read the transferred total at the bottom.'], ['What peak factor should I use?', 'Five suits a site with a normal daily rhythm. Use ten or more if a newsletter or a television mention sends everyone at once.'], ['Is bandwidth the same as transfer?', 'Hosts use both words for the GB sent in a month. Strictly, bandwidth is the rate in Mbit/s and transfer is the amount.']],
    },
  },
  'email-signature-generator': {
    fields: [text('n', 'Name', 'Asha Rao'), text('r', 'Role', 'Product Designer', { optional: true }), text('c', 'Company', 'Example Studio', { optional: true }), text('p', 'Phone', '+44 20 7946 0958', { optional: true }), text('e', 'Email', 'asha@example.com', { optional: true }), text('w', 'Website', 'example.com', { optional: true }), color('k', 'Colour', '#1d4ed8')],
    run: ({ s }) => {
      const ink = s.k.toLowerCase();
      const font = 'font-family:Arial,Helvetica,sans-serif;';
      const small = 'font-size:13px;line-height:18px;color:#555555;';
      const out: [inner: string, style: string][] = [[escapeXml(s.n.trim()), `font-size:16px;line-height:22px;font-weight:bold;color:${ink};`]];
      const a = (href: string, label: string) => `<a href="${escapeXml(href)}" style="color:${ink};text-decoration:none;">${escapeXml(label)}</a>`;
      const sub = [s.r.trim(), s.c.trim()].filter(Boolean).join(' · ');
      if (sub) out.push([escapeXml(sub), `${small}padding-bottom:6px;`]);
      if (s.p.trim()) {
        const tel = s.p.replace(/[^\d+]/g, '');
        if (!/^\+?\d{3,15}$/.test(tel)) throw new Error('Enter the phone number in digits, such as +44 20 7946 0958.');
        out.push([a(`tel:${tel}`, s.p.trim()), small]);
      }
      if (s.e.trim()) out.push([a(`mailto:${email(s.e)}`, email(s.e)), small]);
      if (s.w.trim()) {
        const t = s.w.trim();
        let u: URL | null = null;
        try {
          u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
        } catch {
          u = null;
        }
        if (!u || !u.hostname.includes('.') || u.username || u.password) throw new Error('Enter a website such as example.com.');
        out.push([a(u.href, `${u.host}${u.pathname === '/' ? '' : u.pathname}`), small]);
      }
      const rows = out.map(([inner, style]) => `  <tr><td style="border-left:3px solid ${ink};padding-left:12px;${font}${style}">${inner}</td></tr>`);
      return { text: `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">\n${rows.join('\n')}\n</table>`, textLabel: 'HTML', file: 'signature.html', note: 'Open the downloaded file in a browser, select the signature, copy it and paste it into the signature box of your mail program.' };
    },
    about: {
      seo: 'Email Signature Generator: HTML for Gmail, Outlook',
      intro: 'An email signature generator that builds a plain HTML signature from tables and inline styles, so it looks the same in Gmail, Outlook and Apple Mail.',
      notes: ['The layout is one table with a style on every cell. Mail programs strip style sheets and many CSS rules, but keep these.', 'Phone, email and website become links. Everything you type is escaped, so a stray < cannot break the markup.', 'It uses Arial, which every device has, because mail programs do not load web fonts reliably.', 'There is no logo: an image must be hosted somewhere public, and many readers block images by default.'],
      faq: [['How do I add it to Gmail?', 'Download the file, open it in a browser, select and copy the signature, then paste it under Settings, General, Signature.'], ['How do I add it to Outlook?', 'Copy it from the browser in the same way and paste it under Signatures in the settings. New Outlook and Outlook on the web keep the formatting.'], ['Why not use a more modern layout?', 'Outlook for Windows draws mail with the Word engine, which ignores flexbox and grid. Tables are the layout it handles reliably.']],
    },
  },
  'email-obfuscator': {
    fields: [text('e', 'Email address', 'hello@example.com'), text('t', 'Link text', '', { optional: true, hint: 'Leave empty to show the address itself.' })],
    run: ({ s }) => {
      const e = email(s.e);
      const label = s.t.trim();
      const at = e.lastIndexOf('@');
      const [user, host] = [e.slice(0, at), e.slice(at + 1)];
      const ent = (x: string) => [...x].map((c) => `&#${c.codePointAt(0)};`).join('');
      const js = (x: string) => JSON.stringify(x).replace(/</g, '\\u003c');
      const blocks = [
        ['HTML entities', ent(e)],
        ['Link with entities', `<a href="${ent(`mailto:${encodeURIComponent(user).replace(/%2B/g, '+')}@${host}`)}">${label ? escapeXml(label) : ent(e)}</a>`],
        ['Script', `<script>(function(){var u=${js(user)},d=${js(host)},s=document.currentScript,a=document.createElement("a");a.href="mailto:"+encodeURIComponent(u)+"@"+d;a.textContent=${label ? js(label) : 'u+"@"+d'};s.parentNode.insertBefore(a,s);})();</script>`],
        ['CSS direction', `<span style="unicode-bidi:bidi-override;direction:rtl;">${escapeXml([...e].reverse().join(''))}</span>`],
      ];
      return {
        text: blocks.map(([n, code]) => `<!-- ${n} -->\n${code}`).join('\n\n'),
        textLabel: 'HTML',
        file: 'email.html',
        table: {
          head: ['Method', 'Clickable', 'How much it helps'],
          rows: [
            ['HTML entities', 'No', 'Little. It stops scrapers that search the raw page for an @ sign. Any real HTML parser decodes it.'],
            ['Link with entities', 'Yes', 'Little, for the same reason, but visitors can click it.'],
            ['Script', 'Yes', 'A lot. Most scrapers do not run scripts. Visitors without JavaScript see nothing.'],
            ['CSS direction', 'No', 'Some. The page holds the address backwards. Copying gives it backwards too, and screen readers may read it that way.'],
          ],
        },
      };
    },
    about: {
      seo: 'Email Obfuscator: Hide an Address from Scrapers',
      intro: 'An email obfuscator that writes your address four ways that are harder for scrapers to read, and says honestly how much protection each gives.',
      notes: ['Entities write every character as a number, such as &#64; for the @ sign. Browsers show the address as normal.', 'The script keeps the name and the domain apart and joins them in the visitor’s browser into a working mailto link.', 'The CSS method stores the address backwards and lets the browser draw it right to left.', 'None of these stops a scraper that runs a full browser. They cut the amount of spam and do not end it.'],
      faq: [['Which method should I use?', 'The script hides the address best and keeps it clickable. Use the entity link where scripts are not allowed.'], ['Do entities still work against spam?', 'Only against the crudest scrapers. Decoding entities takes one line of code.'], ['Is a contact form better?', 'It hides the address completely, but needs a server and its own spam protection.']],
    },
  },
  'resource-hints-generator': {
    fields: [
      area('u', 'Addresses', 'preconnect https://fonts.gstatic.com crossorigin\n/fonts/inter-var.woff2\n/css/site.css\n/img/hero.avif\n/js/app.mjs\ndns-prefetch https://www.googletagmanager.com\n/pricing', { rows: 8, hint: 'One a line. A hint name in front of an address overrides the choice below.' }),
      select('r', 'Hint', [['auto', 'Choose for me'], 'preload', 'preconnect', 'dns-prefetch', 'prefetch', 'modulepreload']),
    ],
    lead: false,
    run: ({ s }) => {
      const lines = linesOf(s.u).map((l) => l.trim()).filter(Boolean);
      if (lines.length > 200) throw new Error('Enter at most 200 addresses.');
      const tags: string[] = [];
      const links: string[] = [];
      lines.forEach((line, i) => {
        const m = /^(preload|preconnect|dns-prefetch|prefetch|modulepreload)\s+(\S.*)$/i.exec(line);
        const cross = / crossorigin$/i.test(m ? m[2] : line);
        const raw = (m ? m[2] : line).replace(/\s+crossorigin$/i, '');
        const bad = new Error(`Line ${i + 1} is not an address: ${raw.slice(0, 60)}. Use https://example.com/file.css or /file.css.`);
        const abs = /^(https?:)?\/\//i.test(raw);
        if (/[\s<>"'`\\]/.test(raw) || !(abs || /^\.{0,2}\//.test(raw) || /\.[a-z\d]{1,5}([?#].*)?$/i.test(raw))) throw bad;
        let u: URL;
        try {
          u = new URL(raw, 'https://x.invalid');
        } catch {
          throw bad;
        }
        if (!/^https?:$/.test(u.protocol)) throw bad;
        const ext = /\.([a-z\d]+)$/i.exec(u.pathname)?.[1].toLowerCase() ?? '';
        const rel = m?.[1].toLowerCase() ?? (s.r !== 'auto' ? s.r : abs && u.pathname === '/' && !u.search ? 'preconnect' : ext === 'mjs' ? 'modulepreload' : !ext || /^(html?|php|aspx?)$/.test(ext) ? 'prefetch' : 'preload');
        const host = rel === 'preconnect' || rel === 'dns-prefetch';
        if (host && !abs) throw new Error(`Line ${i + 1}: ${rel} needs a full address such as https://cdn.example.com.`);
        const href = host ? (raw.startsWith('//') ? `//${u.host}` : u.origin) : raw;
        const attrs: [string, string][] = [];
        if (rel === 'preload') {
          const [as, type] = KNOWN.get(ext) ?? ['fetch'];
          attrs.push(['as', as]);
          if (type) attrs.push(['type', type]);
          if (as === 'font' || as === 'fetch' || cross) attrs.push(['crossorigin', '']);
        } else if (cross && rel !== 'dns-prefetch') attrs.push(['crossorigin', '']);
        tags.push(`<link rel="${rel}" href="${escapeXml(href)}"${attrs.map(([k, v]) => (v ? ` ${k}="${v}"` : ` ${k}`)).join('')}>`);
        links.push(`<${href}>; rel=${rel}${attrs.map(([k, v]) => (!v ? `; ${k}` : k === 'type' ? `; ${k}="${v}"` : `; ${k}=${v}`)).join('')}`);
      });
      if (!tags.length) throw new Error('Enter at least one address.');
      return { rows: [['Tags', tags.length], ['Link header', `Link: ${links.join(', ')}`]], text: tags.join('\n'), textLabel: 'HTML', file: 'hints.html', note: tags.filter((t) => t.includes('rel="preload"')).length > 6 ? 'That is a lot of preloads. Keep them for what the first screen needs, or they compete with each other.' : undefined };
    },
    about: {
      seo: 'Resource Hints Generator: Preload and Preconnect',
      intro: 'A resource hints generator that writes preload, preconnect, dns-prefetch, prefetch and modulepreload link tags, plus the matching HTTP Link header.',
      notes: ['With “Choose for me”, a bare origin gets preconnect, an .mjs file modulepreload, a page prefetch and any other file preload.', 'For preload the as value comes from the file extension: font, style, script, image or track, and fetch for anything else.', 'Fonts always get crossorigin, because browsers fetch fonts without credentials and would otherwise download the file twice.', 'It cannot see your page, so it cannot tell which files matter. Preload only what the first screen needs.'],
      faq: [['What is the difference between preload and prefetch?', 'Preload fetches a file the current page needs soon, at high priority. Prefetch fetches something for a likely next page when the browser is idle.'], ['When do I add crossorigin to preconnect?', 'When the connection will carry fonts or fetch requests, as with fonts.gstatic.com. Write crossorigin after the address on that line.'], ['Tags or the Link header?', 'Both work. The header reaches the browser before the HTML is parsed, and servers can send it as an early hint.']],
    },
  },
  'youtube-thumbnail-links': {
    fields: [text('u', 'YouTube link', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', { hint: 'A watch, youtu.be, shorts, embed or live link, or the video ID alone.' })],
    lead: false,
    run: ({ s }) => {
      const id = ytId(s.u);
      if (!id) throw new Error('That is not a YouTube video link. Paste one such as https://youtu.be/jNQXAC9IVRw.');
      return {
        rows: [['Video ID', id], ...THUMBS.map(([n, px]): [string, Cell] => [`${n}.jpg, ${px}`, `https://i.ytimg.com/vi/${id}/${n}.jpg`]), ...THUMBS.map(([n, px]): [string, Cell] => [`${n}.webp, ${px}`, `https://i.ytimg.com/vi_webp/${id}/${n}.webp`])],
        note: 'The two largest sizes exist only where the uploaded video was large enough. This page builds the addresses and loads nothing from YouTube.',
      };
    },
    about: {
      seo: 'YouTube Thumbnail Links: Every Size of a Video',
      intro: 'A YouTube thumbnail link builder that reads the video ID from any link and lists the address of every thumbnail size, in JPEG and WebP.',
      notes: ['The 11-character video ID is read from watch, youtu.be, shorts, embed and live links, or typed alone.', 'Each address follows YouTube’s fixed pattern: i.ytimg.com/vi/ID/size.jpg, and vi_webp with .webp for the WebP copies.', 'Nothing is requested from YouTube, so the page cannot tell whether the video or a given size exists.', 'A thumbnail belongs to the person who uploaded the video. Ask before using it elsewhere.'],
      faq: [['Why does maxresdefault give an error?', 'It exists only for videos uploaded in high definition. Use sddefault or hqdefault, which nearly every video has.'], ['Why does hqdefault have black bars?', 'The 4:3 sizes (default, hqdefault and sddefault) pad a widescreen picture. mqdefault and maxresdefault are 16:9.'], ['Is the link checked?', 'Only its form. The ID must be 11 letters, digits, hyphens or underscores.']],
    },
  },
  'open-graph-image-sizes': {
    fields: [select('n', 'Network', [['og', 'Open Graph and Facebook'], ['x', 'X'], ['li', 'LinkedIn'], ['ig', 'Instagram'], ['yt', 'YouTube'], ['pin', 'Pinterest'], ['tt', 'TikTok'], ['wa', 'WhatsApp']])],
    run: ({ s }) => ({ table: { head: ['Image', 'Pixels', 'Ratio'], rows: SIZES[s.n] ?? SIZES.og }, note: 'Networks change these sizes now and then. Check the network’s own help pages before a large job.' }),
    about: {
      seo: 'Social Image Sizes: Open Graph, X, Instagram',
      intro: 'A social image size guide with the recommended pixels and aspect ratio for posts, stories, covers and link previews on eight social networks.',
      notes: ['The sizes are the widely published recommendations: large enough to stay sharp on a phone, in the shape each network crops to.', 'A 1200 × 630 image set as og:image serves as the link preview on Facebook, LinkedIn, WhatsApp and most chat apps.', 'Keep text and faces near the middle. Profile pictures are cut to a circle and covers are cropped differently on phones.', 'Networks change sizes without notice, and it leaves out advertising formats, which have their own rules.'],
      faq: [['What size should an og:image be?', '1200 × 630 pixels, a ratio of 1.91:1. Keep the file small, because some apps skip large preview images.'], ['Can I use one image everywhere?', 'For link previews, yes: 1200 × 630 works almost everywhere. Posts and stories need their own shapes.'], ['Does X read Open Graph tags?', 'Yes. Without twitter:image it falls back to og:image. Add twitter:card with summary_large_image for the wide preview.']],
    },
  },
};

export default specs;
