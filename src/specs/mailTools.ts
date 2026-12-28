import { area, check, select, type Cell, type Specs } from './engine';
import { parseXml } from './data';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** A TXT record as published: quoted strings are joined with nothing between them (RFC 7208 3.3). */
const txt = (src: string) => {
  const parts = [...src.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const list = parts.length ? parts : [src.trim()];
  return { rec: list.join('').trim(), longest: Math.max(...list.map((p) => p.length)), split: parts.length > 1 };
};
const verdict = (bad: string[], warn: string[]) => (bad.length ? 'Not valid' : warn.length ? 'Valid, with warnings' : 'Valid');
const tone = (bad: string[], warn: string[]) => (bad.length ? 'error' : warn.length ? 'info' : 'success');

/* ---- SPF (RFC 7208) ----------------------------------------------------- */

const ip4ok = (a: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(a) && a.split('.').every((o) => Number(o) <= 255);
const ip6ok = (a: string) => {
  if (!/^[0-9a-f:.]+$/i.test(a) || !a.includes(':')) return false;
  try {
    return Boolean(new URL(`http://[${a}]/`));
  } catch {
    return false;
  }
};
const cidr = (len: string | undefined, max: number) => len === undefined || (/^\d{1,3}$/.test(len) && Number(len) <= max);

/* ---- DKIM (RFC 6376, RFC 8463) ------------------------------------------ */

const derAt = (b: Uint8Array, i: number) => {
  let len = b[i + 1];
  let p = i + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let k = 0; k < n; k++) len = len * 256 + b[p++];
  }
  if (!(p + len <= b.length)) throw new Error('short');
  return { tag: b[i], start: p, end: p + len };
};
/** Modulus size and exponent of an RSA key, as SubjectPublicKeyInfo or bare RSAPublicKey. */
const rsaKey = (b: Uint8Array) => {
  const top = derAt(b, 0);
  let n = derAt(b, top.start);
  if (top.tag !== 0x30) throw new Error('not a sequence');
  if (n.tag === 0x30) {
    const oid = derAt(b, n.start);
    if ([...b.subarray(oid.start, oid.end)].map((x) => x.toString(16).padStart(2, '0')).join('') !== '2a864886f70d010101') throw new Error('not rsa');
    const bits = derAt(b, n.end);
    if (bits.tag !== 3) throw new Error('no key');
    n = derAt(b, derAt(b, bits.start + 1).start);
  }
  if (n.tag !== 2) throw new Error('no modulus');
  let i = n.start;
  while (i < n.end - 1 && b[i] === 0) i++;
  const e = derAt(b, n.end);
  let exp = 0;
  for (let j = e.start; j < e.end && e.end - e.start <= 6; j++) exp = exp * 256 + b[j];
  return { size: (n.end - i - 1) * 8 + b[i].toString(2).length, exp };
};

/* ---- DMARC reports (RFC 7489 Appendix C) -------------------------------- */

type X = ReturnType<typeof parseXml>;
const kids = (n: X | undefined, name: string) => (n ? n.kids.filter((k): k is X => typeof k !== 'string' && k.name === name) : []);
const val = (n: X | undefined, ...path: string[]) => {
  for (const p of path) n = kids(n, p)[0];
  return n ? n.kids.filter((k) => typeof k === 'string').join('').trim() : '';
};
const when = (v: string) => (/^\d{1,11}$/.test(v) ? `${new Date(Number(v) * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC` : 'not stated');

const REPORT = `<?xml version="1.0" encoding="UTF-8"?>
<feedback>
  <report_metadata>
    <org_name>google.com</org_name>
    <email>noreply-dmarc-support@google.com</email>
    <report_id>13190401177475355441</report_id>
    <date_range>
      <begin>1797724800</begin>
      <end>1797811199</end>
    </date_range>
  </report_metadata>
  <policy_published>
    <domain>example.com</domain>
    <adkim>r</adkim>
    <aspf>r</aspf>
    <p>quarantine</p>
    <sp>none</sp>
    <pct>100</pct>
  </policy_published>
  <record>
    <row>
      <source_ip>198.51.100.25</source_ip>
      <count>142</count>
      <policy_evaluated>
        <disposition>none</disposition>
        <dkim>pass</dkim>
        <spf>pass</spf>
      </policy_evaluated>
    </row>
    <identifiers>
      <header_from>example.com</header_from>
    </identifiers>
    <auth_results>
      <dkim><domain>example.com</domain><result>pass</result><selector>s2026</selector></dkim>
      <spf><domain>mail.example.com</domain><result>pass</result></spf>
    </auth_results>
  </record>
  <record>
    <row>
      <source_ip>203.0.113.9</source_ip>
      <count>8</count>
      <policy_evaluated>
        <disposition>quarantine</disposition>
        <dkim>fail</dkim>
        <spf>fail</spf>
      </policy_evaluated>
    </row>
    <identifiers>
      <header_from>example.com</header_from>
    </identifiers>
    <auth_results>
      <spf><domain>mailer.example.net</domain><result>pass</result></spf>
    </auth_results>
  </record>
</feedback>`;

const specs: Specs = {
  'spf-record-checker': {
    fields: [area('r', 'SPF record', 'v=spf1 ip4:198.51.100.0/24 include:_spf.google.com include:sendgrid.net mx -all', { rows: 4 })],
    run: ({ s }) => {
      const { rec, longest } = txt(s.r);
      if (/^v=(dkim|dmarc)1/i.test(rec)) throw new Error('That is a DKIM or DMARC record. Paste the TXT record that starts with v=spf1.');
      const terms = rec.split(/\s+/).filter(Boolean);
      const bad: string[] = [];
      const warn: string[] = [];
      const versioned = /^v=spf1$/i.test(terms[0] ?? '');
      if (!versioned) bad.push('The record must start with v=spf1.');
      let [lookups, alls, redirects, exps, afterAll, ptr] = [0, 0, 0, 0, 0, false];
      let allQ = '';
      const rows: Cell[][] = versioned ? [[terms[0], 'Version', '', 'This is an SPF record', '']] : [];
      for (const t of terms.slice(versioned ? 1 : 0)) {
        const m = /^([+\-~?]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?:([:/])(.*))?$/i.exec(t);
        const mod = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(t);
        if (m) {
          const [q, name, sep, arg] = [m[1] || '+', m[2].toLowerCase(), m[3] ?? '', m[4] ?? ''];
          const domain = sep === ':' ? arg.split('/')[0] : '';
          const [addr, len, extra] = arg.split('/');
          const dns = !/^(all|ip4|ip6)$/.test(name);
          if (alls) afterAll++;
          if (dns) lookups++;
          let means = '';
          if (name === 'all') {
            alls++;
            allQ = q;
            means = 'Every other sender';
            if (sep) bad.push('“all” takes no value.');
          } else if (name === 'include') {
            means = `Senders allowed by the SPF record of ${domain}`;
          } else if (name === 'exists') {
            means = `Any sender for which ${domain} resolves`;
          } else if (name === 'a') {
            means = `The A and AAAA addresses of ${domain || 'this domain'}`;
          } else if (name === 'mx') {
            means = `The mail servers (MX) of ${domain || 'this domain'}`;
          } else if (name === 'ptr') {
            ptr = true;
            means = 'Senders whose reverse DNS name is in the domain';
          } else {
            means = `The address or range ${arg}`;
            const ok = sep === ':' && extra === undefined && (name === 'ip4' ? ip4ok(addr) && cidr(len, 32) : ip6ok(addr) && cidr(len, 128));
            if (!ok) bad.push(`${t} is not a valid ${name === 'ip4' ? 'IPv4' : 'IPv6'} address or range.`);
          }
          if (/^(include|exists)$/.test(name) && !domain) bad.push(`${name} needs a domain, as in ${name}:example.com.`);
          rows.push([t, 'Mechanism', { '+': 'Pass (+)', '-': 'Fail (-)', '~': 'Softfail (~)', '?': 'Neutral (?)' }[q] ?? '', means, dns ? 1 : 0]);
        } else if (mod) {
          const name = mod[1].toLowerCase();
          if (name === 'redirect') {
            redirects++;
            lookups++;
            rows.push([t, 'Modifier', '', `Use the SPF record of ${mod[2]} when nothing here matches`, 1]);
          } else if (name === 'exp') {
            exps++;
            rows.push([t, 'Modifier', '', `The explanation for a failure is read from ${mod[2]}`, 0]);
          } else rows.push([t, 'Modifier', '', 'Unknown modifier; receivers ignore it', 0]);
        } else {
          bad.push(`${t} is not a known mechanism, so receivers return a permanent error.`);
          rows.push([t, 'Unknown', '', 'Not part of SPF', 0]);
        }
      }
      if (alls > 1) bad.push('There is more than one “all”. Keep one, at the end.');
      if (allQ === '+') bad.push('+all lets anyone send mail as this domain. Use -all or ~all.');
      if (redirects > 1 || exps > 1) bad.push('redirect and exp may each appear only once.');
      if (lookups > 10) bad.push(`The record needs ${lookups} DNS lookups. The limit is 10, and receivers return a permanent error beyond it.`);
      if (longest > 255) bad.push('One string is longer than 255 characters. Split the record into several quoted strings.');
      if (afterAll) warn.push(`${plural(afterAll, 'mechanism')} after “all” can never match.`);
      if (ptr) warn.push('ptr is deprecated: it is slow and many receivers skip it.');
      if (redirects && alls) warn.push('redirect is ignored because the record has “all”.');
      if (!alls && !redirects) warn.push('There is no “all” and no redirect, so unlisted senders get a neutral result.');
      return {
        rows: [
          ['Verdict', verdict(bad, warn)],
          ['DNS lookups', `${lookups} of 10`],
          ['Unlisted senders', { '+': 'Pass: anyone may send', '-': 'Fail: reject', '~': 'Softfail: accept but mark', '?': 'Neutral: no opinion' }[allQ] ?? 'Not stated'],
          ['Problems', bad.length],
          ['Warnings', warn.length],
          ['Length', `${rec.length} characters`],
        ],
        table: { head: ['Term', 'Kind', 'Result on a match', 'Meaning', 'DNS lookups'], rows },
        note: [...bad, ...warn, 'Lookups made inside included records cannot be followed offline, so the real total may be higher.'].join(' '),
        tone: tone(bad, warn),
      };
    },
    about: {
      seo: 'SPF Record Checker: Syntax and Lookup Count',
      intro: 'Paste an SPF record to see what each term means, how many DNS lookups it costs and which mistakes would make receivers reject it.',
      notes: [
        'The record is read by the rules of RFC 7208: each mechanism is listed with its qualifier and what it allows.',
        'include, a, mx, ptr, exists and redirect each cost one DNS lookup, and a receiver stops with a permanent error after ten.',
        'Nothing is looked up, so the lookups inside included records are not counted and the addresses behind a name are not shown.',
      ],
      faq: [
        ['What is the limit of 10 DNS lookups?', 'A receiver may make at most ten DNS queries while checking one SPF record, counting those inside included records. Beyond that the check ends in a permanent error and the mail is treated as unauthenticated.'],
        ['Should I end with -all or ~all?', 'Both tell receivers that unlisted senders are not yours. -all asks for a hard fail and ~all for a soft fail. With DMARC in place the two are treated almost the same; never use +all.'],
        ['Why is ptr discouraged?', 'It makes the receiver do slow reverse DNS queries that often fail, and RFC 7208 says it should not be published. List the addresses or use a and mx instead.'],
      ],
    },
  },

  'dkim-record-checker': {
    fields: [area('r', 'DKIM record', 'v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAlnVqNMv0sZkxk8lMb0lIAPm/PCZcbfvMJJDUHIKJcgLlKpQ6J/FPUilJsMXWfKTaqJmcKYoymFLwaFoLqqQLEQx1cbQEu+WAMdoNvTHgi0hgSbPUKD86mSih+XJ/0Zm+ZzXi0m+4a0TvXrKMbvkPlOXEoQcmckTYH1zidTecx5lHofSSH8OiXVNj9iOfQUyq1zrwxlWR7yBEFr6MJgNRPg391vpsnSSoYigwNc4DGZrq5zgVvSDZK1Zbf9sc4KRUNLNRCgTSEZxCphClh8DGqc40wggr3+QbEooKjjGztpIkLwLJzOTFFrOQFOB5rfXKpSRi9ZxmnWbwJpasC8PS5wIDAQAB', { rows: 6 })],
    run: ({ s }) => {
      const { rec } = txt(s.r);
      if (/^v=(spf|dmarc)1/i.test(rec)) throw new Error('That is an SPF or DMARC record. Paste the DKIM record, which holds a p= tag.');
      const tags = rec.split(';').map((t) => t.trim()).filter(Boolean).map((t): [string, string] => {
        const i = t.indexOf('=');
        return i < 0 ? ['', t] : [t.slice(0, i).trim(), t.slice(i + 1).trim()];
      });
      const get = (k: string) => tags.find(([n]) => n === k)?.[1];
      const p = get('p')?.replace(/\s+/g, '');
      if (p === undefined) throw new Error('No p= tag found. Paste the whole TXT record, which starts with v=DKIM1 and holds the key after p=.');
      const bad: string[] = [];
      const warn: string[] = [];
      const MEAN: Record<string, string> = { v: 'Version', k: 'Key type', p: 'Public key, in base64', h: 'Hash algorithms accepted', t: 'Flags', s: 'Service types', n: 'Note for people' };
      const v = get('v');
      if (v !== undefined && (tags[0][0] !== 'v' || v !== 'DKIM1')) bad.push('v must be the first tag and must be exactly DKIM1.');
      if (new Set(tags.map(([n]) => n)).size < tags.length) bad.push('A tag appears more than once.');
      for (const [n] of tags) if (!MEAN[n]) warn.push(`${n || 'A tag without ='} is not a known tag; receivers ignore it.`);
      const k = get('k') ?? 'rsa';
      const ed = k === 'ed25519';
      let size = 0;
      let exp = 0;
      if (!ed && k !== 'rsa') bad.push(`k=${k} is not a key type that DKIM knows. Use rsa or ed25519.`);
      else if (!p) bad.push('p is empty: this key has been revoked and every signature made with it fails.');
      else if (!/^[A-Za-z0-9+/]+={0,2}$/.test(p) || p.length % 4) bad.push('p is not valid base64. Check that the key was copied whole.');
      else {
        const bytes = Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
        if (ed) {
          if (bytes.length === 32) size = 256;
          else bad.push('An Ed25519 key must be exactly 32 bytes.');
        } else {
          try {
            ({ size, exp } = rsaKey(bytes));
            if (size < 1024) bad.push(`The key has ${size} bits. Receivers reject keys under 1024 bits.`);
            else if (size < 2048) warn.push(`The key has ${size} bits. Use 2048 bits or more.`);
          } catch {
            bad.push('p does not hold a readable RSA public key.');
          }
        }
      }
      if ((get('t') ?? '').split(':').some((f) => f.trim() === 'y')) warn.push('t=y marks the domain as testing DKIM, so receivers may ignore failures. Remove it once signing works.');
      const h = get('h');
      if (h !== undefined && !h.split(':').some((x) => x.trim() === 'sha256')) warn.push('h does not allow sha256, the only hash receivers still trust.');
      const svc = get('s');
      if (svc !== undefined && !svc.split(':').some((x) => /^(\*|email)$/.test(x.trim()))) warn.push('s does not include email, so the key cannot be used for mail.');
      return {
        rows: [
          ['Verdict', verdict(bad, warn)],
          ['Key type', ed ? 'Ed25519' : k === 'rsa' ? 'RSA' : 'Unknown'],
          ['Key size', size ? `${size} bits` : p ? 'Not readable' : 'No key'],
          ...(exp ? [['Public exponent', String(exp)] as [string, Cell]] : []),
          ['Problems', bad.length],
          ['Warnings', warn.length],
        ],
        table: { head: ['Tag', 'Value', 'Meaning'], rows: tags.map(([n, x]) => [n, x.length > 40 ? `${x.slice(0, 24)}… (${x.replace(/\s+/g, '').length} characters)` : x, MEAN[n] ?? 'Unknown']) },
        note: [...bad, ...warn].join(' ') || 'The record is well formed and the key is strong enough.',
        tone: tone(bad, warn),
      };
    },
    about: {
      seo: 'DKIM Record Checker: Tags and Key Size',
      intro: 'Paste a DKIM TXT record to read its tags, measure the public key in bits and find revoked, weak or badly copied keys.',
      notes: [
        'The record is split into its tags as RFC 6376 describes, and quoted strings split across several lines are joined first.',
        'For RSA the p value is decoded and its ASN.1 structure is read as far as the modulus, whose length is the key size; an Ed25519 key is always 32 bytes.',
        'Nothing is looked up, so paste the record itself; the tool cannot tell whether it is published under the right selector.',
      ],
      faq: [
        ['How long should a DKIM key be?', 'Use 2048 bits. RFC 8301 tells receivers to reject RSA keys shorter than 1024 bits, and 1024-bit keys are accepted but no longer thought safe.'],
        ['What does an empty p= mean?', 'It means the key has been revoked. Mail signed with that selector fails DKIM, which is the right way to retire an old key.'],
        ['What is t=y?', 'It says the domain is still testing DKIM. Receivers may then treat a failed signature as if the mail were unsigned, so remove the flag once signing works.'],
      ],
    },
  },

  'dmarc-report-analyzer': {
    fields: [area('x', 'Aggregate report (XML)', REPORT, { rows: 12 })],
    lead: 'Pass rate',
    run: ({ s }) => {
      const root = parseXml(s.x);
      if (root.name !== 'feedback') throw new Error('That is not a DMARC aggregate report. Its root element must be <feedback>.');
      const records = kids(root, 'record');
      if (!records.length) throw new Error('The report has no <record> elements, so there is nothing to count.');
      const meta = kids(root, 'report_metadata')[0];
      const pol = kids(root, 'policy_published')[0];
      let [total, passed] = [0, 0];
      const list = records.map((r) => {
        const row = kids(r, 'row')[0];
        const c = val(row, 'count');
        const n = /^\d{1,12}$/.test(c) ? Number(c) : 0;
        const [dkim, spf] = [val(row, 'policy_evaluated', 'dkim'), val(row, 'policy_evaluated', 'spf')];
        const ok = /^pass$/i.test(dkim) || /^pass$/i.test(spf);
        total += n;
        if (ok) passed += n;
        return { n, cells: [val(row, 'source_ip') || '—', n, val(row, 'policy_evaluated', 'disposition') || '—', dkim || '—', spf || '—', val(r, 'identifiers', 'header_from') || '—'] as Cell[] };
      });
      const policy = ['p', 'sp', 'pct', 'adkim', 'aspf'].map((k) => [k, val(pol, k)]).filter(([, x]) => x).map(([k, x]) => `${k}=${x}`).join('; ');
      const mail = val(meta, 'email');
      return {
        rows: [
          ['Pass rate', total ? `${((passed / total) * 100).toFixed(1)}%` : 'No messages'],
          ['Messages', total],
          ['Passed DMARC', passed],
          ['Failed DMARC', total - passed],
          ['Sources', new Set(list.map((l) => String(l.cells[0]))).size],
          ['Reported by', `${val(meta, 'org_name') || 'Not stated'}${mail ? ` (${mail})` : ''}`],
          ['Report ID', val(meta, 'report_id') || 'Not stated'],
          ['Period', `${when(val(meta, 'date_range', 'begin'))} to ${when(val(meta, 'date_range', 'end'))}`],
          ['Domain', val(pol, 'domain') || 'Not stated'],
          ['Published policy', policy || 'Not stated'],
        ],
        table: { head: ['Source IP', 'Messages', 'Disposition', 'DKIM aligned', 'SPF aligned', 'Header From'], rows: list.sort((a, b) => b.n - a.n).map((l) => l.cells) },
        note: 'A message passes DMARC when DKIM or SPF passes and matches the domain in its From header.',
        tone: total && passed === total ? 'success' : 'info',
      };
    },
    about: {
      seo: 'DMARC Report Analyzer: Read Aggregate XML',
      intro: 'Paste a DMARC aggregate report to see who sent mail as your domain, from which addresses, and how much of it passed or failed.',
      notes: [
        'The XML is read in the format of RFC 7489 Appendix C: the reporter, the period in UTC, your published policy and one row for each record.',
        'A row counts as passing when its evaluated DKIM or SPF result is pass, which is how DMARC itself decides.',
        'The report is read in your browser and is not uploaded; unzip a .zip or .gz attachment first and paste the XML inside.',
      ],
      faq: [
        ['Where do these reports come from?', 'Mail providers send them once a day to the address in the rua tag of your DMARC record. Each one covers the mail they received that claimed to be from your domain.'],
        ['What does a failing source mean?', 'Either a service of yours sends mail without proper SPF or DKIM, or someone else is using your domain. Look up the address to tell which.'],
        ['Why does a row pass with SPF failing?', 'DMARC needs only one of the two. A forwarded message usually fails SPF but still passes through its DKIM signature.'],
      ],
    },
  },
  'email-list-cleaner': {
    fields: [
      area('a', 'Addresses', 'Asha Rao <asha@Example.org>, ben@example.com; ASHA@example.org\ncarla@gmial.com\ndan@@example.com\nno-at-sign.example.com\nerin..smith@example.com\nfay@example', { rows: 8 }),
      select('o', 'Order', [['k', 'As pasted'], ['d', 'Sorted by domain'], ['a', 'Sorted A to Z']]),
      select('f', 'Format', [['l', 'One per line'], ['c', 'Comma separated']]),
    ],
    run: ({ s }) => {
      // ponytail: a pair of addresses on one line needs a comma, semicolon or an @ in every word; quoted local parts are refused.
      const items = s.a.split(/[\n\r,;]+/).flatMap((raw) => {
        const t = raw.trim();
        const inner = /<([^<>]*)>/.exec(t)?.[1].trim();
        if (inner !== undefined) return [inner];
        const words = t.split(/\s+/).filter(Boolean);
        return words.length > 1 && words.every((w) => w.includes('@')) ? words : t ? [t] : [];
      });
      if (!items.length) throw new Error('No addresses found. Paste at least one address.');
      const why = (a: string): string => {
        const at = a.lastIndexOf('@');
        if (at < 0) return 'No @ sign';
        if (/\s/.test(a)) return 'Contains a space';
        if (a.indexOf('@') !== at) return 'More than one @ sign';
        if (a.length > 254) return 'Longer than 254 characters';
        const [local, domain] = [a.slice(0, at), a.slice(at + 1)];
        if (!local) return 'Nothing before the @ sign';
        if (local.length > 64) return 'More than 64 characters before the @ sign';
        if (local.includes('..') || local.startsWith('.') || local.endsWith('.')) return 'A dot in the wrong place before the @ sign';
        if (!/^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~.-]+$/u.test(local)) return 'A character that is not allowed before the @ sign';
        if (domain.includes('..')) return 'Two dots in a row in the domain';
        const labels = domain.split('.');
        if (labels.length < 2 || !labels.every((l) => /^[\p{L}\p{N}]([\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(l)) || /^\d+$/.test(labels[labels.length - 1])) return 'The domain is not valid';
        return '';
      };
      const TYPO = /^(gmial|gmai|gmal|gnail|hotnail|hotmial|hotmai|yaho|yahooo|outlok|outloo|iclod)\.com$|\.(con|cmo|vom|comm)$/;
      const seen = new Set<string>();
      const good: [addr: string, domain: string][] = [];
      const table: Cell[][] = [];
      let [dupes, invalid, doubt] = [0, 0, 0];
      for (const it of items) {
        const reason = why(it);
        if (reason) {
          invalid++;
          table.push([it.length > 80 ? `${it.slice(0, 77)}…` : it, 'Removed', reason]);
          continue;
        }
        const at = it.lastIndexOf('@');
        const domain = it.slice(at + 1).toLowerCase();
        const addr = `${it.slice(0, at)}@${domain}`;
        if (seen.has(addr.toLowerCase())) {
          dupes++;
          continue;
        }
        seen.add(addr.toLowerCase());
        good.push([addr, domain]);
        if (TYPO.test(domain)) {
          doubt++;
          table.push([addr, 'Kept', 'The domain looks like a typing mistake; check it']);
        }
      }
      if (s.o === 'd') good.sort((x, y) => x[1].localeCompare(y[1]) || x[0].localeCompare(y[0]));
      if (s.o === 'a') good.sort((x, y) => x[0].localeCompare(y[0]));
      return {
        rows: [['Valid addresses', good.length], ['Duplicates removed', dupes], ['Badly formed', invalid], ['To check', doubt]],
        text: good.map(([a]) => a).join(s.f === 'c' ? ', ' : '\n'),
        textLabel: 'Clean list',
        file: 'addresses.txt',
        ...(table.length ? { table: { head: ['Entry', 'What happened', 'Why'], rows: table } } : {}),
        note: 'Only the form of each address is checked. Whether the mailbox exists can be found only by sending to it.',
      };
    },
    about: {
      seo: 'Email List Cleaner: Remove Duplicates',
      intro: 'Paste a list of email addresses to remove duplicates and badly formed entries, and get a clean list sorted the way you want.',
      notes: [
        'Entries may be separated by new lines, commas or semicolons, and the address is taken out of forms such as Name <a@example.com>.',
        'The domain is put in lower case and two addresses that differ only in capitals count as one; the first spelling is kept.',
        'Addresses with a likely typing mistake in the domain, such as gmial.com, are kept but listed for you to check.',
        'The list stays in your browser, and no mail is sent, so a well formed address may still not exist.',
      ],
      faq: [
        ['Does this check that a mailbox exists?', 'No. It checks only how the address is written. The only sure test of a mailbox is to send it a message and see whether it bounces.'],
        ['Are capital letters significant?', 'The domain never is. The part before the @ can be in theory, but almost no mail service treats it so, and the tool counts such addresses as duplicates.'],
        ['Why was an address removed?', 'The table gives the reason for each one: no @ sign, a space, dots in the wrong place, a domain without a dot, or a length over the 254 characters that mail allows.'],
      ],
    },
  },

  'url-list-cleaner': {
    fields: [
      area('u', 'Links', 'HTTPS://Example.com:443/shoes/?utm_source=news&utm_medium=email&size=42#reviews\nhttps://example.com/shoes/?size=42\nhttp://blog.example.co.uk/post-1/\nexample.org/about\nhttps://shop.example.com/cart?gclid=abc123\nnot a link\nftp://files.example.com/a.zip', { rows: 8 }),
      select('m', 'Output', [['u', 'Clean links'], ['h', 'Hostnames with counts'], ['d', 'Domains with counts']]),
      check('t', 'Remove tracking parameters (utm_…, gclid, fbclid)', true),
      check('f', 'Remove fragments (#…)', true),
      select('s', 'Trailing slash', [['k', 'Keep as written'], ['r', 'Remove']]),
      check('o', 'Sort A to Z', true),
    ],
    run: ({ s, b }) => {
      const lines = s.u.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean);
      const badLines: string[] = [];
      const urls: URL[] = [];
      for (const l of lines) {
        try {
          const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(l) ? l : /^[^\s/]+\.[^\s/.]{2,}(\/|$|\?|#|:)/.test(l) ? `https://${l}` : '');
          if (!/^https?:$/.test(u.protocol) || /\s/.test(l)) throw new Error('not web');
          if (b.t) {
            const drop = [...new Set(u.searchParams.keys())].filter((k) => /^(utm_\w+|gclid|fbclid|msclkid|dclid|mc_cid|mc_eid|igshid)$/i.test(k));
            drop.forEach((k) => u.searchParams.delete(k));
          }
          if (b.f) u.hash = '';
          if (s.s === 'r' && u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '') || '/';
          urls.push(u);
        } catch {
          badLines.push(l.length > 80 ? `${l.slice(0, 77)}…` : l);
        }
      }
      if (!urls.length) throw new Error('No web links found. Paste links that start with http:// or https://, one on each line.');
      // ponytail: no public suffix list; two labels, or three under a short second level such as co.uk. Use the list if exact domains matter.
      const site = (h: string) => {
        const p = h.split('.');
        if (/^[\d.]+$/.test(h) || h.includes(':') || p.length < 3) return h;
        return p.slice(p[p.length - 1].length === 2 && /^(co|com|org|net|gov|ac|edu)$/.test(p[p.length - 2]) ? -3 : -2).join('.');
      };
      const count = new Map<string, number>();
      for (const u of urls) {
        const key = s.m === 'u' ? u.href : s.m === 'h' ? u.hostname : site(u.hostname);
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const keys = [...count.keys()];
      if (b.o) keys.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
      const counted = s.m !== 'u';
      return {
        rows: [['Unique', keys.length], ['Links read', urls.length], ['Duplicates removed', urls.length - keys.length], ['Not valid', badLines.length]],
        text: keys.join('\n'),
        textLabel: 'Clean list',
        file: 'links.txt',
        ...(counted ? { table: { head: ['Name', 'Links'], rows: keys.map((k): Cell[] => [k, count.get(k) ?? 0]) } } : badLines.length ? { table: { head: ['Line left out'], rows: badLines.map((l): Cell[] => [l]) } } : {}),
        note: badLines.length ? `${plural(badLines.length, 'line')} left out because ${badLines.length === 1 ? 'it is not a web link' : 'they are not web links'}: ${badLines.slice(0, 20).join(', ')}.` : 'Every line was a web link.',
      };
    },
    about: {
      seo: 'URL List Cleaner: Dedupe and Sort Links',
      intro: 'Paste a list of links to tidy, sort and de-duplicate them, strip tracking parameters, or keep only the hostnames or domains.',
      notes: [
        'Each line is read with the URL parser browsers use: the scheme and host are put in lower case and default ports such as :443 are dropped.',
        'Tracking parameters and fragments can be removed before links are compared, so two links to the same page count as one.',
        'Domains are worked out without the public suffix list, by keeping the last two labels, or three for endings such as co.uk.',
        'Lines that are not http or https links are left out and listed.',
      ],
      faq: [
        ['Which tracking parameters are removed?', 'Any parameter that starts with utm_, and gclid, fbclid, msclkid, dclid, mc_cid, mc_eid and igshid. All other parameters stay as they are.'],
        ['Are http and https links the same?', 'No. They are kept apart, as are www and non-www hostnames, because a server may answer them differently.'],
        ['Does a trailing slash matter?', 'To a server /shoes and /shoes/ are two addresses, though most sites serve the same page for both. Choose Remove to treat them as one.'],
      ],
    },
  },

  'keyword-combiner': {
    fields: [
      area('a', 'First list', 'buy\ncheap\nbest', { rows: 4 }),
      area('b', 'Second list', 'running shoes\ntrail shoes', { rows: 4 }),
      area('c', 'Third list (optional)', 'online\nuk', { rows: 4, optional: true }),
      select('j', 'Join with', [['s', 'A space'], ['h', 'A hyphen'], ['n', 'Nothing']]),
      select('w', 'Match type', [['b', 'Broad: keyword'], ['p', 'Phrase: "keyword"'], ['e', 'Exact: [keyword]']]),
    ],
    run: ({ s }) => {
      const CAP = 10000;
      const lists = [s.a, s.b, s.c ?? ''].map((t) => [...new Set(t.split(/[\r\n]+/).map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean))]).filter((l) => l.length);
      if (lists.length < 2) throw new Error('Fill in at least two lists, with one word or phrase on each line.');
      const total = lists.reduce((n, l) => n * l.length, 1);
      if (total > 1e6) throw new Error(`That makes ${total.toLocaleString('en-GB')} combinations. Shorten the lists to stay under one million.`);
      const sep = s.j === 'h' ? '-' : s.j === 'n' ? '' : ' ';
      const wrap = (k: string) => (s.w === 'p' ? `"${k}"` : s.w === 'e' ? `[${k}]` : k);
      const out: string[] = [];
      for (const x of lists[0]) for (const y of lists[1]) for (const z of lists[2] ?? ['']) if (out.length < CAP) out.push(wrap([x, y, z].filter(Boolean).join(sep)));
      return {
        rows: [['Combinations', total], ['Shown', out.length], ['Lists used', lists.length]],
        text: out.join('\n'),
        textLabel: 'Keywords',
        file: 'keywords.txt',
        note: total > CAP ? `Only the first ${CAP.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')} combinations are shown. Shorten a list to see them all.` : 'Each keyword takes one entry from every list, in the order of the lists. Repeated lines in a list are used once.',
      };
    },
    about: {
      seo: 'Keyword Combiner: Mix Word Lists',
      intro: 'Combine two or three lists of words into every possible keyword, joined your way and wrapped for broad, phrase or exact match.',
      notes: [
        'Every entry of the first list is joined to every entry of the second, and then of the third when it is filled in.',
        'The number of keywords is the lengths of the lists multiplied together, so three lists of ten give 1,000.',
        'Phrase match puts each keyword in quotation marks and exact match in square brackets, as Google Ads expects.',
        'At most 10,000 keywords are shown, and repeated lines within a list are used once.',
      ],
      faq: [
        ['What are the match types?', 'Broad match is the bare keyword and reaches related searches. Phrase match, in quotation marks, needs the meaning of the phrase. Exact match, in square brackets, needs the same meaning as the keyword.'],
        ['Is the order of the lists kept?', 'Yes. A keyword always starts with an entry of the first list and ends with one of the last. Swap the lists to get the other order.'],
        ['Can I leave the third list empty?', 'Yes. With two lists filled in you get every pair, and the third is used only when it has at least one line.'],
      ],
    },
  },
};

export default specs;
