import { Link } from 'react-router-dom';
import { guides, type Guide } from '../data/guides';
import { toolById, toolPath } from '../data/tools';
import { renderMarkdown } from '../utils/markdown';
import { HOME_URL, PAGES_URL, PageSEO, SITE_URL } from '../components/PageSEO';
import { ORG } from '../data/site';
import { ToolCard } from '../components/ToolLinks';

const crumb = 'inline-flex h-6 items-center rounded border border-line bg-surface px-2 text-xs font-medium text-muted transition-colors duration-150 hover:border-primary/60 hover:text-ink';

/** A how-to guide at `/guides/<slug>`, ending at the tool that does the job. Mirrored in scripts/prerender.mjs. */
export function GuidePage({ guide }: { guide: Guide }) {
  const tool = toolById.get(guide.tool)!;
  const related = (guide.related ?? []).map((id) => toolById.get(id)).filter((t) => t !== undefined);
  const url = `${PAGES_URL}/guides/${guide.slug}`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.title,
      description: guide.description,
      url,
      mainEntityOfPage: url,
      datePublished: guide.published,
      dateModified: guide.updated,
      image: `${SITE_URL}/og/${tool.slug}.jpg`,
      author: ORG,
      publisher: ORG,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: HOME_URL },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: `${PAGES_URL}/guides` },
        { '@type': 'ListItem', position: 3, name: guide.title, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: guide.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];

  return (
    <article className="mx-auto max-w-3xl">
      <PageSEO title={guide.seo} description={guide.description} jsonLd={jsonLd} image={`/og/${tool.slug}.jpg`} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Link to="/" className={crumb}>Home</Link>
        <Link to="/guides" className={crumb}>Guides</Link>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{guide.title}</h1>
      <p className="mt-2 text-muted">{guide.description}</p>
      <p className="mt-1 text-xs text-muted">
        Updated <time dateTime={guide.updated}>{guide.updated}</time> · Tool:{' '}
        <Link to={toolPath(tool)} className="text-link hover:underline">{tool.name}</Link>
      </p>

      <div className="prose-tool mt-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(guide.body) }} />

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <ToolCard tool={tool} />
        {related.map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>

      <section className="prose-tool mt-8">
        <h2>Frequently asked questions</h2>
        <dl>
          {guide.faq.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-ink">{f.q}</dt>
              <dd className="mb-3 ml-0">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  );
}

const INDEX_DESCRIPTION = 'Short how-to guides for everyday tasks, from merging PDFs to checking a certificate, each with a browser tool that does it without an upload.';

// Mirrored in scripts/prerender.mjs.
const INDEX_JSON_LD = [
  {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Guides',
    url: `${PAGES_URL}/guides`,
    description: INDEX_DESCRIPTION,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: g.title, url: `${PAGES_URL}/guides/${g.slug}` })),
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: HOME_URL },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: `${PAGES_URL}/guides` },
    ],
  },
];

/** `/guides`: every guide with its tool. Mirrored in scripts/prerender.mjs. */
export function GuidesIndex() {
  return (
    <>
      <PageSEO title="How-To Guides for PDFs, Photos, Data and Code | XUtil" description={INDEX_DESCRIPTION} jsonLd={INDEX_JSON_LD} />
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Guides</h1>
        <p className="mt-2 max-w-3xl text-muted">{INDEX_DESCRIPTION}</p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link
              to={`/guides/${g.slug}`}
              className="flex h-full flex-col gap-1 rounded-md border border-line bg-panel px-4 py-3 transition-colors duration-150 hover:border-primary/60 hover:bg-surface/60"
            >
              <span className="text-[15px] font-semibold leading-snug text-ink">{g.title}</span>
              <span className="text-sm leading-snug text-muted">{g.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
