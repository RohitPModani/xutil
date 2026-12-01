import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, ClearButton, EmptyState, Field, IconButton, Input, KeyValueList, Output, Panel, TwoPane } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'] as const;
type UtmKey = (typeof UTM_KEYS)[number];
type UtmValues = Record<UtmKey, string>;

interface UtmPair {
  key: string;
  value: string;
}

const NO_UTM: UtmValues = { source: '', medium: '', campaign: '', term: '', content: '' };

/** Query strings may use + for a space as well as %20. */
const decodeQueryPart = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

/** One raw `key=value` pair from a query string, decoded. A bare `key` has an empty value. */
function readPair(pair: string): UtmPair {
  const eq = pair.indexOf('=');
  return { key: decodeQueryPart(eq < 0 ? pair : pair.slice(0, eq)), value: eq < 0 ? '' : decodeQueryPart(pair.slice(eq + 1)) };
}

/**
 * The URL in three pieces: everything before the query, the raw `key=value`
 * pairs exactly as written, and the fragment. A missing scheme becomes https.
 */
function splitUrl(text: string): { head: string; pairs: string[]; hash: string } {
  const raw = text.trim();
  if (!raw) throw new Error('Enter the page URL.');
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw);
  // "mailto:…" or "javascript:…": a scheme without //. A colon followed by a digit is a port, as in localhost:3000.
  if (!hasScheme && /^[a-z][a-z\d+.-]*:(?!\d)/i.test(raw)) throw new Error('Use an http or https URL.');
  let url: URL;
  try {
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    throw new Error('Not a valid URL, for example https://example.com/page.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Use an http or https URL.');
  const pairs = url.search.slice(1).split('&').filter(Boolean);
  const hash = url.hash;
  url.search = '';
  url.hash = '';
  return { head: url.href, pairs, hash };
}

/**
 * Adds the UTM and custom parameters to the URL. Existing parameters keep their
 * place and their encoding, except ones with a name being set here, which are
 * replaced. The fragment stays at the very end, after the query.
 */
function buildUtmUrl(base: string, utm: UtmValues, custom: UtmPair[] = []): string {
  const { head, pairs, hash } = splitUrl(base);
  const added = [...UTM_KEYS.map((k) => ({ key: `utm_${k}`, value: utm[k] })), ...custom]
    .map((p) => ({ key: p.key.trim(), value: p.value.trim() }))
    .filter((p) => p.key && p.value);
  const names = new Set(added.map((p) => p.key));
  const kept = pairs.filter((pair) => !names.has(readPair(pair).key));
  const all = [...kept, ...added.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)];
  return head + (all.length ? `?${all.join('&')}` : '') + hash;
}

/**
 * The reverse: takes utm_* parameters out of a tagged URL. The five standard
 * ones become fields, other utm_* names (utm_id and so on) come back as custom
 * pairs, and everything else stays on the base URL.
 */
function parseUtmUrl(text: string): { base: string; utm: UtmValues; custom: UtmPair[] } {
  const { head, pairs, hash } = splitUrl(text);
  const utm = { ...NO_UTM };
  const custom: UtmPair[] = [];
  const kept: string[] = [];
  for (const pair of pairs) {
    const { key, value } = readPair(pair);
    const short = key.startsWith('utm_') ? key.slice(4) : '';
    if ((UTM_KEYS as readonly string[]).includes(short)) utm[short as UtmKey] = value;
    else if (short) custom.push({ key, value });
    else kept.push(pair);
  }
  return { base: head + (kept.length ? `?${kept.join('&')}` : '') + hash, utm, custom };
}

/* ---- Page -------------------------------------------------------------- */

const FIELDS: { key: UtmKey; label: string; placeholder: string; hint: string }[] = [
  { key: 'source', label: 'Source (utm_source)', placeholder: 'newsletter', hint: 'Where the visit comes from: google, newsletter, linkedin.' },
  { key: 'medium', label: 'Medium (utm_medium)', placeholder: 'email', hint: 'The kind of channel: cpc, email, social.' },
  { key: 'campaign', label: 'Campaign (utm_campaign)', placeholder: 'spring_sale', hint: 'The promotion this link belongs to.' },
  { key: 'term', label: 'Term (utm_term)', placeholder: 'running shoes', hint: 'Optional. The paid search keyword.' },
  { key: 'content', label: 'Content (utm_content)', placeholder: 'header_button', hint: 'Optional. Tells apart two links in the same campaign.' },
];

export default function UtmBuilder() {
  const [base, setBase] = useState('');
  const [utm, setUtm] = useState<UtmValues>(NO_UTM);
  const [custom, setCustom] = useState<UtmPair[]>([]);

  const result = (() => {
    if (!base.trim()) return { url: '', tagged: null, error: '' };
    try {
      return { url: buildUtmUrl(base, utm, custom), tagged: parseUtmUrl(base), error: '' };
    } catch (e) {
      return { url: '', tagged: null, error: (e as Error).message };
    }
  })();
  const { url, tagged, error } = result;
  // The pasted URL already carries UTM values: offer to move them into the fields.
  const canSplit = tagged !== null && (Object.values(tagged.utm).some(Boolean) || tagged.custom.length > 0);
  // A field that is already filled keeps its value, as it did in the link before the split.
  const split = () => {
    if (!tagged) return;
    setBase(tagged.base);
    setUtm({ ...tagged.utm, ...Object.fromEntries(UTM_KEYS.filter((k) => utm[k].trim()).map((k) => [k, utm[k]])) });
    setCustom([...tagged.custom.filter((t) => !custom.some((c) => c.key.trim() === t.key && c.value.trim())), ...custom]);
  };

  const params = url ? splitUrl(url).pairs.map(readPair).map((p) => ({ label: p.key, value: p.value })) : [];
  const empty = !base && UTM_KEYS.every((k) => !utm[k]) && custom.length === 0;
  const setPair = (index: number, key: keyof UtmPair, value: string) => setCustom((cs) => cs.map((c, i) => (i === index ? { ...c, [key]: value } : c)));

  return (
    <ToolPage id="utm_builder">
      <Panel
        title="Build"
        actions={
          <ClearButton
            onClick={() => {
              setBase('');
              setUtm(NO_UTM);
              setCustom([]);
            }}
            disabled={empty}
          />
        }
      >
        <TwoPane>
          <div className="space-y-4">
            <Field
              label="Page URL"
              htmlFor="utm-base"
              error={error || undefined}
              hint={canSplit ? 'This URL already has UTM parameters. Split it to edit them as fields.' : 'An existing query string and #fragment are kept.'}
              actions={
                <Button size="sm" onClick={split} disabled={!canSplit}>
                  Split into fields
                </Button>
              }
            >
              <Input id="utm-base" type="url" value={base} onChange={(e) => setBase(e.target.value)} placeholder="https://example.com/pricing" autoComplete="off" autoFocus />
            </Field>

            {FIELDS.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`utm-${f.key}`} hint={f.hint}>
                <Input id={`utm-${f.key}`} value={utm[f.key]} onChange={(e) => setUtm({ ...utm, [f.key]: e.target.value })} placeholder={f.placeholder} autoComplete="off" />
              </Field>
            ))}

            <Field
              label="Custom parameters"
              hint="Optional extras such as utm_id or ref. A blank name or value is left out."
              actions={
                <Button size="sm" onClick={() => setCustom((cs) => [...cs, { key: '', value: '' }])} icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}>
                  Add parameter
                </Button>
              }
            >
              <div className="space-y-2">
                {custom.length === 0 && <p className="text-xs text-muted">None added.</p>}
                {custom.map((c, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                    <Input aria-label={`Custom parameter ${i + 1} name`} value={c.key} onChange={(e) => setPair(i, 'key', e.target.value)} placeholder="utm_id" autoComplete="off" />
                    <Input aria-label={`Custom parameter ${i + 1} value`} value={c.value} onChange={(e) => setPair(i, 'value', e.target.value)} placeholder="abc123" autoComplete="off" />
                    <IconButton label={`Remove custom parameter ${i + 1}`} onClick={() => setCustom((cs) => cs.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
              </div>
            </Field>
          </div>

          <div className="space-y-3">
            <Output label="Tagged URL" value={url} rows={5} placeholder="Enter a page URL to build the link" />
            <Output label={`Query parameters · ${params.length}`} copyText={params.map((p) => `${p.label}: ${p.value}`).join('\n')}>
              {params.length > 0 ? <KeyValueList items={params} /> : <EmptyState>{error ? 'Fix the URL to see its parameters' : 'No query parameters yet'}</EmptyState>}
            </Output>
            <p className="text-xs text-muted">Analytics tools treat values as case-sensitive, so Email and email are counted separately. Pick one spelling and keep to it.</p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
