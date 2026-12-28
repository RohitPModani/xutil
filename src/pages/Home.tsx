import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { pick, toolById, tools, type Tool } from '../data/tools';
import { guides } from '../data/guides';
import { homeAbout, homeDescription, homeFaq, homeHeading, homeIntro, homeJsonLd, homeTitle } from '../data/site';
import { clearRecent, useRecent, useStarred } from '../utils/shelf';
import { Ask } from '../components/Ask';
import { CategoryTiles } from '../components/CategoryTiles';
import { PageSEO } from '../components/PageSEO';
import { CategoryIcon, ToolChips, ToolLink } from '../components/ToolLinks';
import type { ShellContext } from '../components/Layout';

/** Each one shows a different thing the box can do. */
const TRY = ['merge PDF', '5 miles in km', '20% off 85', 'days until christmas', 'photo smaller', '3pm london to tokyo'];
const POPULAR = 'percentage-calculator merge-pdf image-compressor qr-code-generator age-calculator word-counter bmi-calculator mortgage-calculator password-generator images-to-pdf json-formatter typing-speed-test';

export default function Home() {
  const [query, setQuery] = useState('');
  const { request } = useOutletContext<ShellContext>();
  const inputRef = useRef<HTMLInputElement>(null);
  const of = (ids: string[]) => ids.map((id) => toolById.get(id)).filter((t): t is Tool => Boolean(t));
  const starred = of(useStarred());
  const recent = of(useRecent()).filter((t) => !starred.includes(t));

  useEffect(() => {
    // Only where there is a keyboard: on a phone this would cover half the page.
    if (window.matchMedia('(hover: hover)').matches) inputRef.current?.focus({ preventScroll: true });
  }, []);

  const heading = 'text-lg font-semibold text-ink';
  return (
    <>
      <PageSEO title={homeTitle} description={homeDescription} jsonLd={homeJsonLd} />

      <div className="mx-auto max-w-3xl pt-2 sm:pt-8">
        <header className="pb-5 sm:pb-6 sm:text-center">
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{homeHeading(tools.length)}</h1>
          <p className="mt-2 text-pretty text-muted">{homeIntro}</p>
        </header>

        <Ask
          query={query}
          onQuery={setQuery}
          inputRef={inputRef}
          onRequest={request}
          idle={
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted sm:justify-center">
              Try
              {TRY.map((q, i) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuery(q);
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                  className={`h-9 rounded-md border border-line bg-panel px-3 text-ink transition-colors duration-150 hover:border-primary [@media(pointer:coarse)]:h-11 ${i > 2 ? 'max-sm:hidden' : ''} ${i > 4 ? 'hidden' : ''}`}
                >
                  {q}
                </button>
              ))}
            </p>
          }
        />
      </div>

      {!query.trim() && (
        <div className="mt-8 space-y-10 sm:mt-12">
          {starred.length > 0 && (
            <section aria-labelledby="starred">
              <h2 id="starred" className={`mb-2 ${heading}`}>Saved</h2>
              <ToolChips tools={starred} icon />
            </section>
          )}
          {recent.length > 0 && (
            <section aria-labelledby="recent">
              <div className="mb-2 flex items-center gap-3">
                <h2 id="recent" className={heading}>Recently used</h2>
                <button type="button" onClick={clearRecent} className="tap min-h-9 px-1 text-sm text-muted hover:text-ink">Clear</button>
              </div>
              <ToolChips tools={recent.slice(0, 6)} icon />
            </section>
          )}
          <section aria-labelledby="popular">
            <h2 id="popular" className={`mb-2 ${heading}`}>Popular</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
              {pick(POPULAR).map((t) => (
                <li key={t.id}>
                  <ToolLink tool={t} className="flex h-full min-h-12 items-center gap-2.5 rounded-lg border border-line bg-panel px-3 py-2 font-medium leading-snug text-ink transition-colors duration-150 hover:border-primary max-sm:text-sm">
                    <CategoryIcon of={t.category} className="h-5 w-5" />
                    {t.name}
                  </ToolLink>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="browse">
            <h2 id="browse" className="mb-4 text-xl font-semibold tracking-tight text-ink">Browse by subject</h2>
            <CategoryTiles />
          </section>

          <section aria-labelledby="guides">
            <h2 id="guides" className={`mb-2 ${heading}`}><Link to="/guides" className="hover:text-link">Guides</Link></h2>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {guides.slice(0, 8).map((g) => (
                <li key={g.slug}><Link to={`/guides/${g.slug}`} className="block py-1.5 text-link hover:underline [@media(pointer:coarse)]:py-2.5">{g.title}</Link></li>
              ))}
            </ul>
          </section>

          <section className="prose-tool max-w-3xl">
            <div dangerouslySetInnerHTML={{ __html: homeAbout }} />
            <h2>Frequently asked questions</h2>
            <dl>
              {homeFaq.map((f) => (
                <div key={f.q}>
                  <dt className="font-semibold text-ink">{f.q}</dt>
                  <dd className="mb-3 ml-0">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </>
  );
}
