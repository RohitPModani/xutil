import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, Field, IconButton, Input, Output, Panel, TextArea, TwoPane } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

interface RobotsGroup {
  /** User-agent tokens, one per line or separated by commas. */
  agents: string;
  /** Paths, one per line. */
  allow: string;
  disallow: string;
  /** Seconds between requests; blank leaves the line out. */
  crawlDelay: string;
}

// User-agent tokens that AI companies publish for crawlers that collect training data or
// fetch pages for AI answers. Blocking them does not affect ordinary search indexing.
const AI_CRAWLERS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'anthropic-ai',
  'CCBot',
  'Google-Extended',
  'PerplexityBot',
  'Bytespider',
  'Amazonbot',
  'Applebot-Extended',
  'meta-externalagent',
  'cohere-ai',
];

const BLANK_GROUP: RobotsGroup = { agents: '*', allow: '', disallow: '', crawlDelay: '' };

const ROBOTS_PRESETS: { name: string; groups: RobotsGroup[] }[] = [
  { name: 'Allow everything', groups: [BLANK_GROUP] },
  { name: 'Block everything', groups: [{ ...BLANK_GROUP, disallow: '/' }] },
  { name: 'Block AI crawlers', groups: [{ ...BLANK_GROUP, agents: AI_CRAWLERS.join('\n'), disallow: '/' }, BLANK_GROUP] },
];

const splitLines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * A rule path as crawlers expect it: starts with "/" (or the "*" wildcard), no
 * domain, and spaces or non-ASCII characters percent-encoded. Existing %XX
 * escapes and the * and $ pattern characters are left alone.
 */
function robotsPath(raw: string): string {
  let path = raw.trim();
  const full = path.match(/^https?:\/\/[^/?#]+(.*)$/i);
  if (full) path = full[1];
  if (!path.startsWith('/') && !path.startsWith('*')) path = `/${path}`;
  return path.replace(/[^\x21-\x7e]+/g, (run) => {
    try {
      return encodeURIComponent(run);
    } catch {
      return '';
    }
  });
}

/** The file text, plus a note for every line that had to be left out. */
function buildRobotsTxt(groups: RobotsGroup[], sitemaps: string): { text: string; problems: string[] } {
  const problems: string[] = [];
  const blocks = groups.map((g, i) => {
    const agents = g.agents.split(/[\n,]/).map((a) => a.trim()).filter(Boolean);
    const lines = (agents.length ? agents : ['*']).map((a) => `User-agent: ${a}`);
    const allow = splitLines(g.allow).map((p) => `Allow: ${robotsPath(p)}`);
    const disallow = splitLines(g.disallow).map((p) => `Disallow: ${robotsPath(p)}`);
    // A group needs at least one rule. An empty Disallow is the original way to say "nothing is off limits".
    lines.push(...allow, ...(allow.length || disallow.length ? disallow : ['Disallow:']));
    const delay = g.crawlDelay.trim();
    if (delay) {
      if (/^\d+(\.\d+)?$/.test(delay)) lines.push(`Crawl-delay: ${delay}`);
      else problems.push(`Group ${i + 1}: the crawl delay must be a number of seconds, so it was left out.`);
    }
    return lines.join('\n');
  });

  const maps: string[] = [];
  for (const line of splitLines(sitemaps)) {
    let href = '';
    try {
      const url = new URL(line);
      if (url.protocol === 'https:' || url.protocol === 'http:') href = url.href;
    } catch {
      // Reported below.
    }
    if (href) maps.push(`Sitemap: ${href}`);
    else problems.push(`Sitemap "${line}" is not an absolute URL (https://…), so it was left out.`);
  }
  if (maps.length) blocks.push(maps.join('\n'));

  return { text: blocks.length ? `${blocks.join('\n\n')}\n` : '', problems };
}

/* ---- Page -------------------------------------------------------------- */

export default function RobotsTxtGenerator() {
  const [groups, setGroups] = useState<RobotsGroup[]>([BLANK_GROUP]);
  const [sitemaps, setSitemaps] = useState('');

  const update = (index: number, key: keyof RobotsGroup, value: string) => setGroups((gs) => gs.map((g, i) => (i === index ? { ...g, [key]: value } : g)));
  const { text, problems } = buildRobotsTxt(groups, sitemaps);

  return (
    <ToolPage id="robots_txt">
      <Panel title="Rules">
        <TwoPane>
          <div className="space-y-4">
            <Field label="Presets" hint="A preset replaces every group. Sitemaps are kept.">
              <div className="flex flex-wrap gap-2">
                {ROBOTS_PRESETS.map((p) => (
                  <Button key={p.name} size="sm" aria-pressed={JSON.stringify(p.groups) === JSON.stringify(groups)} onClick={() => setGroups(p.groups)}>
                    {p.name}
                  </Button>
                ))}
              </div>
            </Field>

            {groups.map((g, i) => (
              <fieldset key={i} className="min-w-0 space-y-3 rounded-md border border-line p-3">
                <legend className="sr-only">Group {i + 1}</legend>
                <Field
                  label={`Group ${i + 1} · user-agents`}
                  htmlFor={`robots-agents-${i}`}
                  hint="One per line or comma-separated. * means every crawler."
                  actions={
                    <IconButton label={`Remove group ${i + 1}`} size="sm" onClick={() => setGroups((gs) => gs.filter((_, j) => j !== i))} disabled={groups.length <= 1}>
                      <X className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  }
                >
                  <TextArea id={`robots-agents-${i}`} rows={1} value={g.agents} onChange={(e) => update(i, 'agents', e.target.value)} placeholder="*" />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Disallow" htmlFor={`robots-disallow-${i}`} hint="One path per line. / blocks the whole site.">
                    <TextArea id={`robots-disallow-${i}`} rows={3} value={g.disallow} onChange={(e) => update(i, 'disallow', e.target.value)} placeholder={'/admin/\n/cart'} />
                  </Field>
                  <Field label="Allow" htmlFor={`robots-allow-${i}`} hint="Exceptions inside a disallowed path.">
                    <TextArea id={`robots-allow-${i}`} rows={3} value={g.allow} onChange={(e) => update(i, 'allow', e.target.value)} placeholder="/admin/help/" />
                  </Field>
                </div>
                <Field label="Crawl-delay (seconds, optional)" htmlFor={`robots-delay-${i}`} hint="Googlebot ignores this line; some other crawlers follow it.">
                  <Input id={`robots-delay-${i}`} inputMode="decimal" value={g.crawlDelay} onChange={(e) => update(i, 'crawlDelay', e.target.value)} placeholder="10" maxLength={8} autoComplete="off" />
                </Field>
              </fieldset>
            ))}

            <Button size="sm" onClick={() => setGroups((gs) => [...gs, BLANK_GROUP])} icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}>
              Add group
            </Button>

            <Field label="Sitemap URLs" htmlFor="robots-sitemaps" hint="One absolute URL per line.">
              <TextArea id="robots-sitemaps" rows={2} value={sitemaps} onChange={(e) => setSitemaps(e.target.value)} placeholder="https://example.com/sitemap.xml" />
            </Field>
          </div>

          <div className="space-y-3">
            <Output label="robots.txt" value={text} rows={16} wrap={false} fileName="robots.txt" />
            {problems.length > 0 && (
              <Callout tone="error">
                <ul className="space-y-1">
                  {problems.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </Callout>
            )}
            <p className="text-xs text-muted">Save the file as robots.txt at the root of the site, for example https://example.com/robots.txt. Crawlers follow it by choice; it is not access control.</p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
