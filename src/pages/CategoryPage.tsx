import { Link } from 'react-router-dom';
import { categories, categoryById, categoryPath, toolPath, toolsInCategory, type CategoryId } from '../data/tools';
import { categorySeo } from '../data/seo/categories';
import { renderMarkdown } from '../utils/markdown';
import { PageSEO, SITE_URL } from '../components/PageSEO';
import { ToolCard } from './Home';

/** A landing page per category: `/unit-converters` lists every unit converter. */
export default function CategoryPage({ id }: { id: CategoryId }) {
  const category = categoryById.get(id)!;
  const content = categorySeo[category.slug];
  const items = toolsInCategory(id);
  const url = `${SITE_URL}${categoryPath(category)}`;
  // The first paragraph is the intro and the meta description; the rest
  // renders under the tool grid.
  const [intro, ...rest] = content.body.trim().split(/\n\s*\n/);

  // Mirrored in scripts/prerender.mjs.
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: content.title,
      url,
      description: intro,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: items.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE_URL}${toolPath(t)}` })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'All tools', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: category.title, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: (content.faq ?? []).map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];

  return (
    <>
      <PageSEO title={content.seo} description={intro} jsonLd={jsonLd} />

      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{content.title}</h1>
        <p className="mt-2 max-w-3xl text-muted">{intro}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>

      <section className="prose-tool mt-10 max-w-3xl">
        <div dangerouslySetInnerHTML={{ __html: renderMarkdown(rest.join('\n\n')) }} />
        <h2>Frequently asked questions</h2>
        <dl>
          {(content.faq ?? []).map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-ink">{f.q}</dt>
              <dd className="mb-3 ml-0">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label="Other categories" className="mt-10 flex flex-wrap gap-1.5">
        <Link to="/" className="rounded-md border border-line bg-panel px-2.5 py-1 text-xs text-muted transition-colors duration-150 hover:border-control hover:text-ink">
          All tools
        </Link>
        {categories
          .filter((c) => c.id !== id)
          .map((c) => (
            <Link
              key={c.id}
              to={categoryPath(c)}
              className="rounded-md border border-line bg-panel px-2.5 py-1 text-xs text-muted transition-colors duration-150 hover:border-control hover:text-ink"
            >
              {c.title}
            </Link>
          ))}
      </nav>
    </>
  );
}
