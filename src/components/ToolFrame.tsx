import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { categoryById, categoryPath, pick, toolById, toolPath, type Tool } from '../data/tools';
import { anchor, groupOf } from '../data/groups';
import { crossRelated } from '../data/related';
import { guides } from '../data/guides';
import type { SEODescriptionContent } from '../data/seo/types';
import { takeCarried } from '../utils/carry';
import { recordToolUse } from '../utils/shelf';
import { LANG } from '../utils/text';
import { renderMarkdown } from '../utils/markdown';
import { HOME_URL, PAGES_URL, PageSEO } from './PageSEO';
import { ORG } from '../data/site';
import type { Asked } from './Ask';
import { Share2 } from 'lucide-react';
import { Button, CopyButton } from '../ui';
import { CategoryIcon, SaveButton, ToolLink } from './ToolLinks';

interface ToolFrameProps {
  /** Registry id, e.g. "jwt". Name and blurb come from it. */
  id: string;
  /** The explainer, FAQ and page title. */
  seo?: SEODescriptionContent;
  /** What the form holds, to go after the `#` of a copied link: whoever opens it sees the same result. */
  share?: string;
  children: ReactNode;
}

/** First paragraph of the explainer, for the meta description. */
const summarise = (body: string) =>
  body
    .trim()
    .split(/\n\s*\n/)[0]
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 160);

const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

/** Tools under one heading: a column beside the tool, wrapped buttons below it. */
function ToolList({ heading, to, items, current }: { heading: string; to?: string; items: Tool[]; current?: Tool }) {
  return (
    <section>
      <h2 className="font-semibold text-ink">{to ? <Link to={to} className="hover:text-link">{heading}</Link> : heading}</h2>
      <ul>
        {items.map((t) => (
          <li key={t.id}>
            <ToolLink tool={t} aria-current={t === current ? 'page' : undefined}>
              {t.name}
            </ToolLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The frame every tool shares: its name above, the tools listed with it beside
 * it (under it where there is no room), the explainer and FAQ below. Pages only
 * supply the tool.
 */
export function ToolFrame({ id, seo, share, children }: ToolFrameProps) {
  const tool = toolById.get(id);
  if (!tool) throw new Error(`Unknown tool id "${id}"`);
  const category = categoryById.get(tool.category);
  const group = groupOf(tool.category, tool.slug);
  const siblings = pick(group?.[1] ?? '');
  const seeAlso = crossRelated(tool.id, (id) => toolById.get(id)?.category).map((id) => toolById.get(id)!);
  const description = seo ? summarise(seo.body) : tool.blurb;
  const url = `${PAGES_URL}${toolPath(tool)}`;
  const link = share ? `${url}#${share}` : url;
  const report = `https://github.com/RohitPModani/xutil/issues/new?template=bug_report.yml&tool=${encodeURIComponent(url)}`;

  useEffect(() => recordToolUse(tool.id), [tool.id]);

  // Something pasted into the search box goes straight into the tool it opened,
  // and so does the text of a file dropped on the home page if no file box took it.
  // ponytail: types into the first text box, which is the source on every tool
  // the box recognises text for; a tool with another layout would need a prop.
  const work = useRef<HTMLDivElement>(null);
  const paste = (useLocation().state as Asked | null)?.paste;
  useEffect(() => {
    const type = (text: string) => {
      const el = work.current?.querySelector<HTMLTextAreaElement | HTMLInputElement>('textarea:not([readonly]), input[type="text"], input:not([type])');
      if (!el) return;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    // Effects run from the inside out: the tool's own file boxes have had their turn.
    const [file] = takeCarried(true);
    if (file) void file.text().then(type, () => {});
    else if (paste) type(paste);
  }, [paste]);

  const jsonLd: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: tool.name,
      url,
      description,
      applicationCategory: category?.app,
      operatingSystem: 'Any (browser)',
      isAccessibleForFree: true,
      inLanguage: LANG,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      browserRequirements: 'Runs entirely in the browser; no data is uploaded.',
      publisher: ORG,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: HOME_URL },
        { '@type': 'ListItem', position: 2, name: category?.title, item: `${PAGES_URL}${category ? categoryPath(category) : '/'}` },
        { '@type': 'ListItem', position: 3, name: tool.name, item: url },
      ],
    },
  ];
  if (seo?.faq?.length) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: seo.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }

  return (
    <>
      <PageSEO title={seo?.seo ?? `${tool.name} | XUtil`} description={description} jsonLd={jsonLd} image={`/og/${tool.slug}.jpg`} />

      <div className="tool-layout">
        <div className="min-w-0">
          <header className="mb-5">
            <nav aria-label="Breadcrumb" className="mb-1 flex min-h-9 items-center gap-2 text-sm">
              <Link to="/" className="py-1 text-muted hover:text-ink max-sm:hidden">
                Home
              </Link>
              <span className="text-muted max-sm:hidden" aria-hidden="true">/</span>
              {category && (
                <Link to={categoryPath(category)} className="flex min-w-0 items-center gap-1.5 py-1 text-ink hover:text-link">
                  <CategoryIcon of={category.id} className="h-4 w-4" />
                  {category.title}
                </Link>
              )}
              <span className="ml-auto flex shrink-0 items-center gap-1">
                <SaveButton tool={tool} />
                {/* A phone has its own sheet for this; without one it copies as a desktop does. */}
                <CopyButton text={link} label="Copy link" className={canShare ? 'max-sm:hidden' : undefined} />
                {canShare && (
                  <Button variant="ghost" size="sm" className="sm:hidden" icon={<Share2 className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => void navigator.share({ title: tool.name, url: link }).catch(() => {})}>
                    Share
                  </Button>
                )}
              </span>
            </nav>
            <h1 className="text-balance text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{tool.name}</h1>
            <p className="mt-1 max-w-3xl text-pretty text-muted">{tool.blurb}</p>
          </header>

          <div ref={work} className="space-y-5">{children}</div>
        </div>

        <nav aria-label="Related tools" className="tool-rail thin-scroll">
          {group && category && siblings.length > 1 && <ToolList heading={group[0]} to={`${categoryPath(category)}#${anchor(group[0])}`} items={siblings} current={tool} />}
          {category && siblings.length < 2 && <ToolList heading={category.title} items={pick(category.top).filter((t) => t !== tool)} />}
          {seeAlso.length > 0 && <ToolList heading="Often used with" items={seeAlso} />}
          {category && (
            <Link to={categoryPath(category)} className="inline-block py-1 text-sm font-medium text-link hover:underline">
              All of {category.title}
            </Link>
          )}
        </nav>

        {seo && (
          <section className="prose-tool min-w-0 max-w-3xl">
            <h2>About {tool.name}</h2>
            <div dangerouslySetInnerHTML={{ __html: renderMarkdown(seo.body) }} />
            {guides
              .filter((g) => g.tool === tool.id)
              .map((g) => (
                <p key={g.slug}>
                  Guide: <Link to={`/guides/${g.slug}`}>{g.title}</Link>
                </p>
              ))}
            {seo.faq && seo.faq.length > 0 && (
              <>
                <h2>Frequently asked questions</h2>
                <dl>
                  {seo.faq.map((f) => (
                    <div key={f.q}>
                      <dt className="font-semibold text-ink">{f.q}</dt>
                      <dd className="mb-3 ml-0">{f.a}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            <p className="text-sm">
              A wrong result, or something that does not work? <a href={report} target="_blank" rel="noopener noreferrer">Report a problem with this tool</a>.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
