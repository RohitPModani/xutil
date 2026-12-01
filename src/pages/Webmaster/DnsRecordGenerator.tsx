import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, Checkbox, Field, Input, KeyValueList, Output, Panel, Select, TextArea, TwoPane } from '../../ui';
import { parseIpv4, parseIpv6 } from '../../utils/ipAddress';
import { plural } from '../../utils/text';

/* ---- Logic (pure; exercised by scripts/check-requested1.mjs) ----------- */

// Only include values taken from each provider's own SPF instructions.
const SPF_PROVIDERS = [
  { name: 'Google Workspace', include: '_spf.google.com' },
  { name: 'Microsoft 365', include: 'spf.protection.outlook.com' },
  { name: 'Amazon SES', include: 'amazonses.com' },
  { name: 'SendGrid', include: 'sendgrid.net' },
  { name: 'Mailgun', include: 'mailgun.org' },
  { name: 'Fastmail', include: 'spf.messagingengine.com' },
  { name: 'Proton Mail', include: '_spf.protonmail.ch' },
];

type AllQualifier = '-all' | '~all' | '?all' | '+all';

interface SpfFields {
  a: boolean;
  mx: boolean;
  /** Lists: one entry per line, or separated by spaces or commas. */
  ip4: string;
  ip6: string;
  include: string;
  /** Terms kept as written: redirect=, exists:, a:host, qualified mechanisms. */
  other: string;
  all: AllQualifier;
}

type SpfErrors = Partial<Record<'ip4' | 'ip6' | 'include' | 'other', string>>;

const splitList = (s: string) => s.split(/[\s,]+/).filter(Boolean);
const DOMAIN = /^(?=.{1,253}$)(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,62}$/;

function checkRange(entry: string, v6: boolean): void {
  const [ip, prefix, extra] = entry.split('/');
  if (v6) parseIpv6(ip);
  else parseIpv4(ip);
  const max = v6 ? 128 : 32;
  if (extra !== undefined || (prefix !== undefined && (!/^\d{1,3}$/.test(prefix) || Number(prefix) > max))) throw new Error(`"${entry}": the prefix length is a number from 0 to ${max}.`);
}

/** DNS-querying terms, which RFC 7208 §4.6.4 limits to 10 per check: include, a, mx, ptr, exists and redirect=. */
const countLookups = (terms: string[]) => terms.filter((t) => /^[+\-~?]?(include|a|mx|ptr|exists)(?=$|[:/])/i.test(t) || /^redirect=/i.test(t)).length;

/** A TXT value as quoted strings of at most 255 characters each (RFC 1035 §3.3). DNS joins them with nothing between. */
const splitTxt = (value: string, size = 255) => (value.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? ['']).map((c) => `"${c.replace(/(["\\])/g, '\\$1')}"`).join(' ');

function buildSpf(f: SpfFields): { value: string; errors: SpfErrors; lookups: number } {
  const errors: SpfErrors = {};
  const check = (key: keyof SpfErrors, items: string[], fn: (item: string) => void) => {
    try {
      items.forEach(fn);
    } catch (e) {
      errors[key] = (e as Error).message;
    }
  };
  const ip4 = splitList(f.ip4);
  const ip6 = splitList(f.ip6);
  const include = splitList(f.include).map((d) => d.replace(/^include:/i, ''));
  const other = splitList(f.other);
  check('ip4', ip4, (e) => checkRange(e, false));
  check('ip6', ip6, (e) => checkRange(e, true));
  check('include', include, (d) => {
    if (!DOMAIN.test(d)) throw new Error(`"${d}" is not a domain name.`);
  });
  check('other', other, (t) => {
    if (/^v=spf1$/i.test(t) || /^[+\-~?]?all$/i.test(t)) throw new Error(`"${t}" is already part of the record.`);
  });

  const terms = [
    ...(f.a ? ['a'] : []),
    ...(f.mx ? ['mx'] : []),
    ...ip4.map((e) => `ip4:${e}`),
    ...ip6.map((e) => `ip6:${e}`),
    ...include.map((d) => `include:${d}`),
    ...other,
  ];
  return { value: ['v=spf1', ...terms, f.all].join(' '), errors, lookups: countLookups(terms) };
}

/** Joins quoted TXT strings back into one value, also from a zone file line: `"v=spf1 a" " -all"` → `v=spf1 a -all`. */
const unquoteTxt = (text: string) => {
  const t = text.trim();
  if (!t.includes('"')) return t;
  return [...t.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).join('');
};

function parseSpf(record: string): SpfFields {
  const terms = unquoteTxt(record).split(/\s+/).filter(Boolean);
  if (!terms.length || terms[0].toLowerCase() !== 'v=spf1') throw new Error('An SPF record starts with v=spf1.');
  const f: SpfFields = { a: false, mx: false, ip4: '', ip6: '', include: '', other: '', all: '?all' };
  const lists = { ip4: [] as string[], ip6: [] as string[], include: [] as string[], other: [] as string[] };
  let all: AllQualifier | null = null;
  for (const raw of terms.slice(1)) {
    const t = raw.replace(/^\+(?=[a-z])/i, '');
    const lower = t.toLowerCase();
    const allMatch = /^([+\-~?]?)all$/i.exec(raw);
    if (allMatch && !all) all = `${allMatch[1] || '+'}all` as AllQualifier;
    else if (lower === 'a') f.a = true;
    else if (lower === 'mx') f.mx = true;
    else if (/^(ip4|ip6|include):/i.test(t)) lists[lower.slice(0, lower.indexOf(':')) as 'ip4' | 'ip6' | 'include'].push(t.slice(t.indexOf(':') + 1));
    else lists.other.push(raw);
  }
  // No "all" means neutral (RFC 7208 §4.7), which ?all says outright.
  return { ...f, ip4: lists.ip4.join('\n'), ip6: lists.ip6.join('\n'), include: lists.include.join('\n'), other: lists.other.join(' '), all: all ?? '?all' };
}

type Policy = 'none' | 'quarantine' | 'reject';
type Alignment = 'r' | 's';
const FO_OPTIONS = ['0', '1', 'd', 's'] as const;

interface DmarcFields {
  p: Policy;
  /** Blank: subdomains follow p. */
  sp: '' | Policy;
  pct: string;
  rua: string;
  ruf: string;
  adkim: Alignment;
  aspf: Alignment;
  fo: string[];
}

type DmarcErrors = Partial<Record<'pct' | 'rua' | 'ruf', string>>;

const EMAIL = /^[^\s@,;!]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

/** "a@x.com, mailto:b@y.com!10m" → "mailto:a@x.com,mailto:b@y.com!10m". */
function reportUris(text: string): string {
  return splitList(text)
    .map((entry) => {
      const m = /^(?:mailto:)?(.+?)(!\d+[kmgt]?)?$/i.exec(entry)!;
      if (!EMAIL.test(m[1])) throw new Error(`"${entry}" is not an email address.`);
      return `mailto:${m[1]}${m[2] ?? ''}`;
    })
    .join(',');
}

function buildDmarc(f: DmarcFields): { value: string; errors: DmarcErrors } {
  const errors: DmarcErrors = {};
  const tags = ['v=DMARC1', `p=${f.p}`];
  if (f.sp) tags.push(`sp=${f.sp}`);
  const pct = f.pct.trim();
  if (pct && (!/^\d{1,3}$/.test(pct) || Number(pct) > 100)) errors.pct = 'The percentage is a whole number from 0 to 100.';
  else if (pct && Number(pct) !== 100) tags.push(`pct=${Number(pct)}`);
  for (const key of ['rua', 'ruf'] as const) {
    try {
      const uris = reportUris(f[key]);
      if (uris) tags.push(`${key}=${uris}`);
    } catch (e) {
      errors[key] = (e as Error).message;
    }
  }
  if (f.adkim === 's') tags.push('adkim=s');
  if (f.aspf === 's') tags.push('aspf=s');
  const fo = FO_OPTIONS.filter((o) => f.fo.includes(o));
  if (fo.length && fo.join(':') !== '0') tags.push(`fo=${fo.join(':')}`);
  return { value: tags.join('; '), errors };
}

const DMARC_DEFAULTS: DmarcFields = { p: 'none', sp: '', pct: '', rua: '', ruf: '', adkim: 'r', aspf: 'r', fo: [] };

/** A published DMARC record back into fields, plus notes on anything this form does not keep. */
function parseDmarc(record: string): { fields: DmarcFields; notes: string[] } {
  const tags = unquoteTxt(record)
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const i = t.indexOf('=');
      return i < 0 ? [t.toLowerCase(), ''] : [t.slice(0, i).trim().toLowerCase(), t.slice(i + 1).trim()];
    });
  if (!tags.length || tags[0][0] !== 'v' || tags[0][1] !== 'DMARC1') throw new Error('A DMARC record starts with v=DMARC1.');
  const fields: DmarcFields = { ...DMARC_DEFAULTS, fo: [] };
  const notes: string[] = [];
  const policy = (key: string, v: string): Policy => {
    if (v === 'none' || v === 'quarantine' || v === 'reject') return v;
    throw new Error(`${key}=${v}: the policy is none, quarantine or reject.`);
  };
  const alignment = (key: string, v: string): Alignment => {
    if (v === 'r' || v === 's') return v;
    throw new Error(`${key}=${v}: alignment is r (relaxed) or s (strict).`);
  };
  let sawP = false;
  for (const [key, v] of tags.slice(1)) {
    if (key === 'p') [fields.p, sawP] = [policy(key, v), true];
    else if (key === 'sp') fields.sp = policy(key, v);
    else if (key === 'pct') fields.pct = v;
    else if (key === 'rua' || key === 'ruf') fields[key] = v.split(',').map((u) => u.trim()).join('\n');
    else if (key === 'adkim' || key === 'aspf') fields[key] = alignment(key, v);
    else if (key === 'fo') fields.fo = v.split(':').map((o) => o.trim());
    else notes.push(`${key}=${v} is not one of this form's fields, so it was left out.`);
  }
  if (!sawP) throw new Error('The record has no p= tag, which DMARC requires.');
  const unknownFo = fields.fo.filter((o) => !(FO_OPTIONS as readonly string[]).includes(o));
  if (unknownFo.length) throw new Error(`fo=${unknownFo.join(':')}: failure options are 0, 1, d and s.`);
  return { fields, notes };
}

/* ---- Page -------------------------------------------------------------- */

const SPF_DEFAULTS: SpfFields = { a: false, mx: true, ip4: '', ip6: '', include: '', other: '', all: '~all' };

function RecordOutput({ name, value, label }: { name: string; value: string; label: string }) {
  const zone = value ? `${name}\tIN\tTXT\t${splitTxt(value)}` : '';
  return (
    <div className="space-y-3">
      <Output label={label} copyText={value}>
        <KeyValueList
          items={[
            { label: 'Name', value: name },
            { label: 'Type', value: 'TXT' },
            { label: 'Value', value },
          ]}
        />
      </Output>
      <Output label="Zone file line" value={zone} rows={3} />
    </div>
  );
}

function ReadExisting({ id, placeholder, onRead }: { id: string; placeholder: string; onRead: (text: string) => string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const read = () => setError(onRead(text));
  return (
    <Field label="Read an existing record (optional)" htmlFor={id} error={error || undefined}>
      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && read()}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
        />
        <Button onClick={read} disabled={!text.trim()} className="shrink-0">
          Read into fields
        </Button>
      </div>
    </Field>
  );
}

export default function DnsRecordGenerator() {
  const [spf, setSpf] = useState<SpfFields>(SPF_DEFAULTS);
  const [dmarc, setDmarc] = useState<DmarcFields>(DMARC_DEFAULTS);
  const [dmarcNotes, setDmarcNotes] = useState<string[]>([]);

  const setS = <K extends keyof SpfFields>(k: K, v: SpfFields[K]) => setSpf((p) => ({ ...p, [k]: v }));
  const setD = <K extends keyof DmarcFields>(k: K, v: DmarcFields[K]) => setDmarc((p) => ({ ...p, [k]: v }));

  const includes = splitList(spf.include);
  const toggleProvider = (domain: string, on: boolean) =>
    setS('include', on ? [...includes, domain].join('\n') : includes.filter((d) => d.replace(/^include:/i, '') !== domain).join('\n'));

  const spfOut = buildSpf(spf);
  const spfOk = Object.keys(spfOut.errors).length === 0;
  const dmarcOut = buildDmarc(dmarc);
  const dmarcOk = Object.keys(dmarcOut.errors).length === 0;

  const tryRead = (fn: () => void) => {
    try {
      fn();
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  };

  return (
    <ToolPage id="dns_records">
      <Panel title="SPF">
        <TwoPane>
          <div className="space-y-4">
            <ReadExisting id="spf-read" placeholder="v=spf1 include:_spf.google.com ~all" onRead={(t) => tryRead(() => setSpf(parseSpf(t)))} />
            <Field label="Mail providers" hint="Each adds the include: its own documentation gives.">
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SPF_PROVIDERS.map((p) => (
                  <Checkbox key={p.include} label={p.name} checked={includes.some((d) => d.replace(/^include:/i, '') === p.include)} onChange={(e) => toggleProvider(p.include, e.target.checked)} />
                ))}
              </div>
            </Field>
            <Field label="This domain's own servers">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <Checkbox label="a (the domain's A/AAAA address)" checked={spf.a} onChange={(e) => setS('a', e.target.checked)} />
                <Checkbox label="mx (its mail servers)" checked={spf.mx} onChange={(e) => setS('mx', e.target.checked)} />
              </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="ip4" htmlFor="spf-ip4" hint="Addresses or ranges, one per line." error={spfOut.errors.ip4}>
                <TextArea id="spf-ip4" rows={2} value={spf.ip4} onChange={(e) => setS('ip4', e.target.value)} placeholder="192.0.2.10" />
              </Field>
              <Field label="ip6" htmlFor="spf-ip6" hint="Addresses or ranges, one per line." error={spfOut.errors.ip6}>
                <TextArea id="spf-ip6" rows={2} value={spf.ip6} onChange={(e) => setS('ip6', e.target.value)} placeholder="2001:db8::/32" />
              </Field>
            </div>
            <Field label="include" htmlFor="spf-include" hint="Other domains whose SPF record also counts, one per line." error={spfOut.errors.include}>
              <TextArea id="spf-include" rows={2} value={spf.include} onChange={(e) => setS('include', e.target.value)} placeholder="_spf.example.net" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Other terms (as written)" htmlFor="spf-other" hint="For example exists: or redirect=." error={spfOut.errors.other}>
                <Input id="spf-other" value={spf.other} onChange={(e) => setS('other', e.target.value)} placeholder="a:mail.example.com" autoComplete="off" spellCheck={false} />
              </Field>
              <Field label="Everything else" htmlFor="spf-all">
                <Select id="spf-all" value={spf.all} onChange={(e) => setS('all', e.target.value as AllQualifier)}>
                  <option value="-all">-all: fail</option>
                  <option value="~all">~all: soft fail</option>
                  <option value="?all">?all: neutral</option>
                  <option value="+all">+all: pass (lets anyone send)</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="space-y-3">
            <RecordOutput label="SPF record" name="@" value={spfOk ? spfOut.value : ''} />
            {spfOut.lookups > 10 ? (
              <Callout tone="error">
                {plural(spfOut.lookups, 'DNS lookup')} before counting what the includes do. SPF allows at most 10, and receivers treat a record over the limit as an error (permerror).
              </Callout>
            ) : (
              <p className="text-xs text-muted">
                {plural(spfOut.lookups, 'DNS lookup')} of the 10 SPF allows. Each include: adds the lookups in its own record, which this page cannot see without querying DNS.
              </p>
            )}
            {spfOk && spfOut.value.length > 255 && (
              <Callout tone="info">
                The value is {spfOut.value.length} characters. One TXT string holds at most 255, so it must be published as several quoted strings in one record, as in the zone file line. Many DNS
                hosts split it for you.
              </Callout>
            )}
            {spf.all === '+all' && <Callout tone="error">+all lets any server send as this domain, which defeats SPF.</Callout>}
            <p className="text-xs text-muted">A domain must have only one SPF record. Add these terms to an existing one rather than publishing a second.</p>
          </div>
        </TwoPane>
      </Panel>

      <Panel title="DMARC">
        <TwoPane>
          <div className="space-y-4">
            <ReadExisting
              id="dmarc-read"
              placeholder="v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"
              onRead={(t) =>
                tryRead(() => {
                  const r = parseDmarc(t);
                  setDmarc(r.fields);
                  setDmarcNotes(r.notes);
                })
              }
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Policy (p)" htmlFor="dmarc-p" hint="What receivers do with mail that fails.">
                <Select id="dmarc-p" value={dmarc.p} onChange={(e) => setD('p', e.target.value as Policy)}>
                  <option value="none">none: report only</option>
                  <option value="quarantine">quarantine: treat as spam</option>
                  <option value="reject">reject: refuse it</option>
                </Select>
              </Field>
              <Field label="Subdomain policy (sp)" htmlFor="dmarc-sp">
                <Select id="dmarc-sp" value={dmarc.sp} onChange={(e) => setD('sp', e.target.value as DmarcFields['sp'])}>
                  <option value="">Same as p</option>
                  <option value="none">none</option>
                  <option value="quarantine">quarantine</option>
                  <option value="reject">reject</option>
                </Select>
              </Field>
            </div>
            <Field label="Aggregate reports to (rua)" htmlFor="dmarc-rua" hint="Email addresses, one per line. A daily summary from each receiver." error={dmarcOut.errors.rua}>
              <TextArea id="dmarc-rua" rows={2} value={dmarc.rua} onChange={(e) => setD('rua', e.target.value)} placeholder="dmarc@example.com" />
            </Field>
            <Field label="Failure reports to (ruf)" htmlFor="dmarc-ruf" hint="Optional. Many large mailbox providers do not send these." error={dmarcOut.errors.ruf}>
              <TextArea id="dmarc-ruf" rows={1} value={dmarc.ruf} onChange={(e) => setD('ruf', e.target.value)} placeholder="dmarc-failures@example.com" />
            </Field>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Percentage (pct)" htmlFor="dmarc-pct" error={dmarcOut.errors.pct}>
                <Input id="dmarc-pct" inputMode="numeric" value={dmarc.pct} onChange={(e) => setD('pct', e.target.value)} placeholder="100" maxLength={3} autoComplete="off" />
              </Field>
              <Field label="DKIM alignment" htmlFor="dmarc-adkim">
                <Select id="dmarc-adkim" value={dmarc.adkim} onChange={(e) => setD('adkim', e.target.value as Alignment)}>
                  <option value="r">Relaxed</option>
                  <option value="s">Strict</option>
                </Select>
              </Field>
              <Field label="SPF alignment" htmlFor="dmarc-aspf">
                <Select id="dmarc-aspf" value={dmarc.aspf} onChange={(e) => setD('aspf', e.target.value as Alignment)}>
                  <option value="r">Relaxed</option>
                  <option value="s">Strict</option>
                </Select>
              </Field>
            </div>
            <Field label="Failure report options (fo)" hint="0: all checks failed (default). 1: any check failed. d: DKIM failed. s: SPF failed.">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {FO_OPTIONS.map((o) => (
                  <Checkbox key={o} label={o} checked={dmarc.fo.includes(o)} onChange={(e) => setD('fo', e.target.checked ? [...dmarc.fo, o] : dmarc.fo.filter((x) => x !== o))} />
                ))}
              </div>
            </Field>
          </div>

          <div className="space-y-3">
            <RecordOutput label="DMARC record" name="_dmarc" value={dmarcOk ? dmarcOut.value : ''} />
            {dmarcNotes.length > 0 && (
              <Callout tone="info">
                <ul className="space-y-1">
                  {dmarcNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </Callout>
            )}
            {dmarc.p === 'none' && <p className="text-xs text-muted">p=none only collects reports. Move to quarantine and then reject once the reports show your own mail passing.</p>}
            {dmarc.pct.trim() && dmarc.p === 'none' && <p className="text-xs text-muted">pct has no effect with p=none.</p>}
            <p className="text-xs text-muted">
              Reports sent to an address at another domain only arrive if that domain publishes a TXT record authorising it, such as example.com._report._dmarc.other.net with the value
              v=DMARC1.
            </p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
