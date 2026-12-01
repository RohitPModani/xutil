import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, Field, Input, Output, Panel, Select, TextArea, TwoPane } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

interface MetaFields {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  image: string;
  siteName: string;
  twitter: string;
}

const ROBOTS_OPTIONS = ['index, follow', 'noindex, follow', 'index, nofollow', 'noindex, nofollow'];

const TITLE_LIMIT = 60;
const DESCRIPTION_LIMIT = 160;

/** For text between tags: `<title>…</title>`. */
const escapeHtmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** For a double-quoted attribute value. */
const escapeHtmlAttr = (s: string) => escapeHtmlText(s).replace(/"/g, '&quot;');

/** Tags are single-line: runs of whitespace, line breaks included, become one space. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** An absolute http(s) URL in normalised form, or '' for blank input. Throws for anything else. */
function absoluteUrl(text: string): string {
  const raw = text.trim();
  if (!raw) return '';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Use an absolute URL that starts with https://.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Use an absolute URL that starts with https://.');
  return url.href;
}

/** "@name" from "name", "@name" or a profile link; '' for blank input. */
function twitterHandle(text: string): string {
  const raw = text.trim();
  if (!raw) return '';
  const name = raw.replace(/^(https?:\/\/)?(www\.)?(twitter|x)\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  if (!/^\w{1,15}$/.test(name)) throw new Error('A handle is 1 to 15 letters, digits or underscores, for example @xutil.');
  return `@${name}`;
}

const orEmpty = (read: (s: string) => string, text: string) => {
  try {
    return read(text);
  } catch {
    return '';
  }
};

/** The `<head>` snippet. Blank fields, and URLs or handles that do not validate, leave their tags out. */
function buildMetaTags(f: MetaFields): string {
  const title = oneLine(f.title);
  const description = oneLine(f.description);
  const canonical = orEmpty(absoluteUrl, f.canonical);
  const image = orEmpty(absoluteUrl, f.image);
  const siteName = oneLine(f.siteName);
  const handle = orEmpty(twitterHandle, f.twitter);
  const meta = (attr: 'name' | 'property', key: string, value: string) => (value ? `<meta ${attr}="${key}" content="${escapeHtmlAttr(value)}">` : '');

  const basic = [
    title && `<title>${escapeHtmlText(title)}</title>`,
    meta('name', 'description', description),
    canonical && `<link rel="canonical" href="${escapeHtmlAttr(canonical)}">`,
    meta('name', 'robots', f.robots),
  ];
  const openGraph = [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', canonical),
    meta('property', 'og:image', image),
    meta('property', 'og:site_name', siteName),
  ];
  const twitter = [
    meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary'),
    meta('name', 'twitter:title', title),
    meta('name', 'twitter:description', description),
    meta('name', 'twitter:image', image),
    meta('name', 'twitter:site', handle),
  ];
  return [basic, openGraph, twitter].map((group) => group.filter(Boolean).join('\n')).join('\n\n');
}

/** Cuts at a word boundary and adds an ellipsis, the way a results page shortens long text. */
function truncateAt(text: string, max: number): string {
  const chars = [...oneLine(text)];
  if (chars.length <= max) return chars.join('');
  const cut = chars.slice(0, max).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/* ---- Page -------------------------------------------------------------- */

const EMPTY: MetaFields = { title: '', description: '', canonical: '', robots: ROBOTS_OPTIONS[0], image: '', siteName: '', twitter: '' };

const errorOf = (read: (s: string) => string, text: string) => {
  try {
    read(text);
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
};

const decodeURIComponentSafe = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

const Counter = ({ count, limit }: { count: number; limit: number }) => (
  <span className="font-mono text-[11px] tabular-nums text-muted">
    {count} / {limit}
  </span>
);

export default function MetaTagGenerator() {
  const [f, setF] = useState<MetaFields>(EMPTY);
  const set = (key: keyof MetaFields) => (e: { target: { value: string } }) => setF((prev) => ({ ...prev, [key]: e.target.value }));

  const titleLength = [...oneLine(f.title)].length;
  const descriptionLength = [...oneLine(f.description)].length;
  const canonical = orEmpty(absoluteUrl, f.canonical);
  const image = orEmpty(absoluteUrl, f.image);
  const html = f.title.trim() || f.description.trim() || canonical || image || f.siteName.trim() ? buildMetaTags(f) : '';

  const host = canonical ? new URL(canonical).host : 'example.com';
  const path = canonical ? new URL(canonical).pathname.split('/').filter(Boolean).join(' › ') : '';
  const previewTitle = truncateAt(f.title, TITLE_LIMIT) || 'Page title';
  const previewDescription = truncateAt(f.description, DESCRIPTION_LIMIT) || 'The description appears here once you have written one.';
  const imageName = image ? decodeURIComponentSafe(new URL(image).pathname.split('/').pop() || new URL(image).host) : '';

  return (
    <ToolPage id="meta_tags">
      <Panel title="Page details" actions={<ClearButton onClick={() => setF(EMPTY)} disabled={JSON.stringify(f) === JSON.stringify(EMPTY)} />}>
        <TwoPane>
          <div className="space-y-4">
            <Field
              label="Title"
              htmlFor="meta-title"
              actions={<Counter count={titleLength} limit={TITLE_LIMIT} />}
              hint={titleLength > TITLE_LIMIT ? 'Longer than about 60 characters, so search results are likely to cut it short.' : 'Aim for about 60 characters or fewer.'}
            >
              <Input id="meta-title" mono={false} value={f.title} onChange={set('title')} placeholder="Blue Widgets for Small Workshops | Acme" autoComplete="off" autoFocus />
            </Field>
            <Field
              label="Description"
              htmlFor="meta-description"
              actions={<Counter count={descriptionLength} limit={DESCRIPTION_LIMIT} />}
              hint={
                descriptionLength > DESCRIPTION_LIMIT
                  ? 'Longer than about 160 characters, so search results are likely to cut it short.'
                  : 'Aim for about 160 characters or fewer.'
              }
            >
              <TextArea id="meta-description" mono={false} rows={3} value={f.description} onChange={set('description')} placeholder="One or two sentences that say what the page offers." />
            </Field>
            <Field label="Canonical URL" htmlFor="meta-canonical" error={errorOf(absoluteUrl, f.canonical)}>
              <Input id="meta-canonical" type="url" value={f.canonical} onChange={set('canonical')} placeholder="https://example.com/widgets" autoComplete="off" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Robots" htmlFor="meta-robots">
                <Select id="meta-robots" value={f.robots} onChange={set('robots')}>
                  {ROBOTS_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Site name" htmlFor="meta-site">
                <Input id="meta-site" mono={false} value={f.siteName} onChange={set('siteName')} placeholder="Acme" autoComplete="off" />
              </Field>
            </div>
            <Field label="Image URL" htmlFor="meta-image" error={errorOf(absoluteUrl, f.image)} hint="1200 × 630 suits most social cards. The image is not fetched.">
              <Input id="meta-image" type="url" value={f.image} onChange={set('image')} placeholder="https://example.com/social-card.png" autoComplete="off" />
            </Field>
            <Field label="Twitter / X handle" htmlFor="meta-twitter" error={errorOf(twitterHandle, f.twitter)}>
              <Input id="meta-twitter" value={f.twitter} onChange={set('twitter')} placeholder="@acme" autoComplete="off" />
            </Field>
          </div>

          <div className="space-y-4">
            <Output label="HTML for <head>" value={html} rows={14} wrap={false} placeholder="Fill in a title or description to see the tags" fileName="meta-tags.html" mime="text/html" />

            <div>
              <div className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Search result preview</div>
              <div className="rounded-md border border-line bg-panel p-3">
                <div className="truncate text-xs text-muted">
                  {host}
                  {path && ` › ${path}`}
                </div>
                <div className="mt-0.5 truncate text-base text-link">{previewTitle}</div>
                <p className="mt-0.5 break-words text-[13px] leading-snug text-muted">{previewDescription}</p>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Social card preview</div>
              <div className="max-w-sm overflow-hidden rounded-md border border-line bg-panel">
                <div className="flex aspect-[1.91/1] items-center justify-center bg-surface px-3 text-center text-xs text-muted">
                  <span className="break-all">{image ? `${imageName} (not loaded)` : 'No image'}</span>
                </div>
                <div className="border-t border-line p-3">
                  <div className="truncate text-[11px] uppercase tracking-wide text-muted">{f.siteName.trim() || host}</div>
                  <div className="mt-0.5 truncate text-sm font-semibold text-ink">{previewTitle}</div>
                  <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{previewDescription}</p>
                </div>
              </div>
              <p className="mt-1.5 text-xs text-muted">Both previews are approximations. Each search engine and network decides its own layout and where to cut.</p>
            </div>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
