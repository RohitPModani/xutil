import { useEffect, useMemo, useState } from 'react';
import { searchTools } from '../data/search';
import { categoryById, categoryPath, pick, toolPath, tools, toolsInCategory, type CategoryId, type Tool } from '../data/tools';
import { anchor, groups } from '../data/groups';
import { categorySeo } from '../data/seo/categories';
import { renderMarkdown } from '../utils/markdown';
import { HOME_URL, PAGES_URL, PageSEO } from '../components/PageSEO';
import { CategoryIcon, ToolCard } from '../components/ToolLinks';

/** A landing page per category: `/unit-converters` lists every unit converter under its headings. */
export default function CategoryPage({ id }: { id: CategoryId }) {
  const category = categoryById.get(id)!;
  const content = categorySeo[category.slug];
  const items = toolsInCategory(id);
  const [filter, setFilter] = useState('');
  const found = useMemo(() => (filter.trim() ? searchTools(filter, tools.length).filter((t) => t.category === id) : null), [filter, id]);
  const url = `${PAGES_URL}${categoryPath(category)}`;
  // The first paragraph is the intro and the meta description; the rest
  // renders under the tools.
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
        itemListElement: items.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${PAGES_URL}${toolPath(t)}` })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: HOME_URL },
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
  const cards = (list: Tool[]) => <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map((t) => <ToolCard key={t.id} tool={t} />)}</div>;
  // The browser looked for the heading before this page was there.
  useEffect(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView(), []);

  return (
    <>
      <PageSEO title={content.seo} description={intro} jsonLd={jsonLd} />

      <header className="mb-4 lg:mb-6">
        <h1 className="flex items-center gap-3 text-balance text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          <CategoryIcon of={id} className="h-8 w-8" />
          {content.title}
        </h1>
        <p className="mt-2 max-w-3xl text-pretty text-muted max-sm:hidden">{intro}</p>
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter these ${items.length} tools`} aria-label={`Filter ${content.title}`} className="control mt-4 h-12 max-w-xl text-base" />
      </header>

      {found ? (
        <>
          <p className="mb-2 text-sm text-muted" role="status">
            {found.length ? `${found.length} ${found.length === 1 ? 'tool' : 'tools'}` : `Nothing in ${category.title} matches. The search at the top looks through every tool.`}
          </p>
          {cards(found)}
        </>
      ) : (
        <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
          <nav aria-label="On this page" className="group-nav">
            {groups[id].map(([title, slugs]) => (
              <a key={title} href={`#${anchor(title)}`}>
                {title} <span className="text-muted max-lg:hidden">{slugs.split(' ').length}</span>
              </a>
            ))}
          </nav>
          <div className="space-y-8">
            {groups[id].map(([title, slugs]) => (
              <section key={title} id={anchor(title)} aria-labelledby={`${anchor(title)}-h`} className="scroll-mt-14 lg:scroll-mt-4">
                <h2 id={`${anchor(title)}-h`} className="mb-2 text-lg font-semibold text-ink">{title}</h2>
                {cards(pick(slugs))}
              </section>
            ))}
          </div>
        </div>
      )}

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
    </>
  );
}
