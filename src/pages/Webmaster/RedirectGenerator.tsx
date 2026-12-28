import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, Field, IconButton, Input, Output, Panel, Segmented, Select, TextArea, TwoPane } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

const REDIRECT_STATUSES = [301, 302, 307, 308];

/** A rule as typed. `line` is its row or line number, for error messages. */
interface RawRule {
  from: string;
  to: string;
  status: string | number;
  line?: number;
}

/**
 * A checked rule. `from` is the path as typed, so "/my page" and "/my%20page"
 * are both possible: Apache and Nginx match the decoded path and read it through
 * decodeSafe, Vercel and Netlify see the encoded one and read it through
 * encodeUrl. `to` is already a percent-encoded path or URL.
 */
interface RedirectRule {
  from: string;
  to: string;
  status: number;
}

const decodeSafe = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * Percent-encodes what cannot appear raw in a URL (spaces, quotes, backslashes,
 * braces, non-ASCII) and a stray "%". Existing %XX escapes and the reserved
 * characters / ? # & = stay as they are.
 */
function encodeUrl(s: string): string {
  return s
    .replace(/%(?![0-9a-f]{2})/gi, '%25')
    .replace(/[^\x21-\x7e]+|["<>\\^`{|}]/g, (run) => {
      try {
        return encodeURIComponent(run);
      } catch {
        return '';
      }
    });
}

/**
 * Reads pasted rules, one per line: `/old /new 301`. The status is optional
 * (301). Use `->`, `=>`, `→` or a tab between the two when a path has spaces.
 * Blank lines and lines starting with # are skipped. A line that does not
 * split into from, to and status is kept whole as a source with no
 * destination, so cleanRedirects reports it and nothing typed is lost.
 */
function parseRedirectLines(text: string): RawRule[] {
  const rules: RawRule[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const words = line.split(/\s+/);
    const arrow = line.match(/^(.+?)\s*(?:->|=>|→|\t)\s*(.+)$/);
    const [from, rest] = arrow ? [arrow[1], arrow[2]] : words.length === 2 || words.length === 3 ? [words[0], words.slice(1).join(' ')] : [line, ''];
    const tail = rest.match(/^(.*\S)\s+(\d{3})$/);
    rules.push({ from, to: tail ? tail[1] : rest, status: tail ? Number(tail[2]) : 301, line: i + 1 });
  });
  return rules;
}

/** Validates and normalises. Rules that cannot be written safely are left out and reported. */
const LINE = 'Line';

function cleanRedirects(raw: RawRule[], noun = 'Rule'): { rules: RedirectRule[]; problems: string[] } {
  const rules: RedirectRule[] = [];
  const problems: string[] = [];
  raw.forEach((r, i) => {
    const name = `${noun} ${r.line ?? i + 1}`;
    const source = r.from.trim();
    const target = r.to.trim();
    const status = Number(r.status);
    if (!source && !target) return;
    if (!source || !target) return void problems.push(`${name} needs both a source and a destination.${noun === LINE ? ' Put -> between paths that contain spaces.' : ''}`);
    if (!source.startsWith('/')) return void problems.push(`${name}: the source must be a path that starts with "/", without the domain.`);
    if (/[?#]/.test(source)) return void problems.push(`${name}: the source cannot have a query string or fragment. These formats match on the path only.`);
    if (!/^(\/|https?:\/\/)/i.test(target)) return void problems.push(`${name}: the destination must start with "/" or with https://.`);
    if (!REDIRECT_STATUSES.includes(status)) return void problems.push(`${name}: status ${r.status} is not offered. Use 301, 302, 307 or 308.`);
    const to = encodeUrl(target);
    if (encodeUrl(source) === to) return void problems.push(`${name} redirects ${source} to itself.`);
    if (rules.some((x) => encodeUrl(x.from) === encodeUrl(source))) return void problems.push(`${name}: ${source} already has a redirect. The first one is kept.`);
    rules.push({ from: source, to, status });
  });
  return { rules, problems };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Apache (mod_alias). RedirectMatch with an anchored pattern matches the exact
 * path; plain Redirect would also catch everything underneath it. Apache
 * matches the decoded path, so the pattern keeps real spaces inside quotes.
 * Its config parser turns \\ into \ and \" into ", so both are doubled up. In
 * the target $1 is a back-reference (and & was one before 2.4), so each gets a
 * backslash, which every version reads as the plain character.
 */
function toApache(rules: RedirectRule[]): string {
  const quote = (s: string) => `"${s.replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\"')}"`;
  return rules.map((r) => `RedirectMatch ${r.status} ${quote(`^${escapeRegex(decodeSafe(r.from))}$`)} ${quote(r.to.replace(/[$&]/g, '\\$&'))}`).join('\n');
}

/**
 * Nginx. `location =` is an exact match on the decoded path. A value is quoted
 * when it holds anything the config syntax could trip on (space ; { } quotes).
 * `return` expands $variables and has no escape for a literal $, so one in the
 * target is sent percent-encoded.
 */
function toNginx(rules: RedirectRule[]): string {
  const word = (s: string) => (/^[\w/.\-~:?&=%+,@!*]+$/.test(s) ? s : `"${s.replace(/[\\"]/g, '\\$&')}"`);
  return rules.map((r) => `location = ${word(decodeSafe(r.from))} { return ${r.status} ${word(r.to.replace(/\$/g, '%24'))}; }`).join('\n');
}

/**
 * Vercel. `source` is a path-to-regexp pattern, so ( ) { } : * + ? need a
 * backslash to be literal. 308 and 307 are `permanent` true and false; other
 * codes use `statusCode`.
 */
function toVercel(rules: RedirectRule[]): string {
  const redirects = rules.map((r) => ({
    source: encodeUrl(r.from).replace(/[(){}:*+?]/g, '\\$&'),
    destination: r.to,
    ...(r.status === 308 ? { permanent: true } : r.status === 307 ? { permanent: false } : { statusCode: r.status }),
  }));
  return JSON.stringify({ redirects }, null, 2);
}

/**
 * Netlify `_redirects`: from, to and status separated by spaces, so a space in
 * a path has to be %20. * (splat) and :name (placeholder) are special in the
 * source and have no escape, so literal ones are percent-encoded too. Netlify
 * documents 301 and 302 only and says to use 302 in place of 307.
 */
function toNetlify(rules: RedirectRule[]): string {
  const sources = rules.map((r) => encodeUrl(r.from).replace(/\*/g, '%2A').replace(/\/:/g, '/%3A'));
  const width = Math.max(0, ...sources.map((s) => s.length));
  const lines = rules.map((r, i) => `${sources[i].padEnd(width)}  ${r.to}  ${r.status === 307 ? 302 : r.status === 308 ? 301 : r.status}`);
  if (rules.some((r) => r.status === 307 || r.status === 308)) lines.unshift('# Netlify documents 301 and 302 only: 307 is written as 302, 308 as 301.');
  return lines.join('\n');
}

/** One small HTML page per rule, for hosts with no redirect support. A meta refresh has no status code. */
function toHtml(rules: RedirectRule[]): string {
  return rules
    .map((r) => {
      const url = escapeAttr(r.to);
      const file = `${decodeSafe(r.from).replace(/\/$/, '')}/index.html`;
      return [
        `<!-- Save as ${file.replace(/--/g, '- -')} -->`,
        '<!doctype html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        '<title>Redirecting…</title>',
        `<link rel="canonical" href="${url}">`,
        `<meta http-equiv="refresh" content="0; url=${url}">`,
        '</head>',
        '<body>',
        `<p>This page has moved to <a href="${url}">${url}</a>.</p>`,
        '</body>',
        '</html>',
      ].join('\n');
    })
    .join('\n\n');
}

const REDIRECT_TARGETS = [
  { value: 'apache', label: 'Apache', file: '.htaccess', mime: 'text/plain', note: 'Goes in .htaccess or the virtual host. Needs mod_alias, which is on by default.', render: toApache },
  { value: 'nginx', label: 'Nginx', file: 'redirects.conf', mime: 'text/plain', note: 'Goes inside the server { } block. Reload Nginx afterwards.', render: toNginx },
  { value: 'vercel', label: 'Vercel', file: 'vercel.json', mime: 'application/json', note: 'Merge the "redirects" array into vercel.json at the project root.', render: toVercel },
  { value: 'netlify', label: 'Netlify', file: '_redirects', mime: 'text/plain', note: 'Save as _redirects in the publish directory. Netlify ignores a trailing slash when it matches a path.', render: toNetlify },
  { value: 'html', label: 'HTML', file: 'redirect.html', mime: 'text/html', note: 'A fallback for static hosts: one page per rule. A meta refresh sends no status code, so the chosen code is not used.', render: toHtml },
] as const;

type TargetId = (typeof REDIRECT_TARGETS)[number]['value'];

/* ---- Page -------------------------------------------------------------- */

interface Row {
  from: string;
  to: string;
  status: string;
}

const BLANK_ROW: Row = { from: '', to: '', status: '301' };
const toLines = (rows: Row[]) =>
  rows
    .filter((r) => r.from.trim() || r.to.trim())
    // A half-filled row goes across as it is, so the line still reads as incomplete.
    .map((r) => (!r.from.trim() || !r.to.trim() ? (r.from.trim() || r.to.trim()) : /\s/.test(r.from.trim() + r.to.trim()) ? `${r.from.trim()} -> ${r.to.trim()} ${r.status}` : `${r.from.trim()} ${r.to.trim()} ${r.status}`))
    .join('\n');

export default function RedirectGenerator() {
  const [entry, setEntry] = useState<'rows' | 'lines'>('rows');
  const [rows, setRows] = useState<Row[]>([{ from: '/old-page', to: '/new-page', status: '301' }]);
  const [text, setText] = useState('');
  const [target, setTarget] = useState<TargetId>('apache');

  // Both entry modes hold the same rules; switching carries them across.
  const switchEntry = (next: 'rows' | 'lines') => {
    if (next === entry) return;
    if (next === 'lines') setText(toLines(rows));
    else {
      const parsed = parseRedirectLines(text).map((r) => ({ from: r.from, to: r.to, status: String(r.status) }));
      setRows(parsed.length ? parsed : [BLANK_ROW]);
    }
    setEntry(next);
  };
  const update = (index: number, key: keyof Row, value: string) => setRows((rs) => rs.map((r, i) => (i === index ? { ...r, [key]: value } : r)));

  const raw: RawRule[] = entry === 'lines' ? parseRedirectLines(text) : rows;
  const cleaned = cleanRedirects(raw, entry === 'lines' ? LINE : 'Rule');
  const problems = cleaned.problems;
  const t = REDIRECT_TARGETS.find((x) => x.value === target) ?? REDIRECT_TARGETS[0];
  const output = cleaned.rules.length ? t.render(cleaned.rules) : '';

  return (
    <ToolPage id="redirect_generator">
      <Panel
        title="Rules"
        actions={
          <Segmented
            size="sm"
            label="How to enter rules"
            value={entry}
            onChange={switchEntry}
            options={[
              { value: 'rows', label: 'Rows' },
              { value: 'lines', label: 'Paste lines' },
            ]}
          />
        }
      >
        <TwoPane>
          <div className="space-y-3">
            {entry === 'rows' ? (
              <>
                <div className="hidden gap-2 text-xs font-medium text-muted sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem_2.25rem]" aria-hidden="true">
                  <span>From</span>
                  <span>To</span>
                  <span>Status</span>
                </div>
                {rows.map((r, i) => (
                  <div key={i} role="group" aria-label={`Rule ${i + 1}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem_auto]">
                    <Input className="col-span-2 sm:col-span-1" aria-label={`Rule ${i + 1} from path`} value={r.from} onChange={(e) => update(i, 'from', e.target.value)} placeholder="/old-page" autoComplete="off" />
                    <Input className="col-span-2 sm:col-span-1" aria-label={`Rule ${i + 1} to path or URL`} value={r.to} onChange={(e) => update(i, 'to', e.target.value)} placeholder="/new-page" autoComplete="off" />
                    <Select aria-label={`Rule ${i + 1} status`} value={r.status} onChange={(e) => update(i, 'status', e.target.value)}>
                      {REDIRECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                    <IconButton label={`Remove rule ${i + 1}`} onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : [BLANK_ROW]))}>
                      <X className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
                <Button size="sm" onClick={() => setRows((rs) => [...rs, BLANK_ROW])} icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}>
                  Add rule
                </Button>
                <p className="text-xs text-muted">From is a path on this site. To is a path or a full URL. 301 and 308 are permanent; 302 and 307 are temporary.</p>
              </>
            ) : (
              <Field label="One redirect per line" htmlFor="redirect-lines" hint="from, to and an optional status (301 if left out). Use -> between paths that contain spaces.">
                <TextArea id="redirect-lines" rows={8} value={text} onChange={(e) => setText(e.target.value)} sample placeholder={'/old-page /new-page 301\n/blog/2019 https://example.com/archive 308\n/my page -> /my-page 302'} />
              </Field>
            )}
          </div>

          <div className="space-y-3">
            <Segmented label="Output format" value={target} onChange={setTarget} options={REDIRECT_TARGETS.map(({ value, label }) => ({ value, label }))} />
            <Output label={t.file} value={output} rows={10} wrap={false} placeholder="Add a rule to see the output" fileName={t.file} mime={t.mime} />
            <p className="text-xs text-muted">{t.note}</p>
            {problems.length > 0 && (
              <Callout tone="error">
                <ul className="space-y-1">
                  {problems.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </Callout>
            )}
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
