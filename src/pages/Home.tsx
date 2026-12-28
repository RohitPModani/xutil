import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, FileUp } from 'lucide-react';
import { Link, useNavigationType, useOutletContext } from 'react-router-dom';
import { toolsFor } from '../data/fileTools';
import { pick, toolById, tools, type Tool } from '../data/tools';
import { guides } from '../data/guides';
import { homeAbout, homeDescription, homeFaq, homeHeading, homeIntro, homeJsonLd, homeTitle } from '../data/site';
import { carry } from '../utils/carry';
import { clearRecent, useRecent, useStarred } from '../utils/shelf';
import { plural } from '../utils/text';
import { FileDrop } from '../ui';
import { Ask } from '../components/Ask';
import { CategoryTiles } from '../components/CategoryTiles';
import { PageSEO } from '../components/PageSEO';
import { CategoryIcon, ToolChips, ToolLink } from '../components/ToolLinks';
import type { ShellContext } from '../components/Layout';

/** Each one shows a different thing the box can do. */
const TRY = ['merge PDF', '5 miles in km', '20% off 85', 'days until christmas', 'photo smaller', '3pm london to tokyo'];
const POPULAR = 'percentage-calculator merge-pdf image-compressor qr-code-generator age-calculator word-counter bmi-calculator mortgage-calculator password-generator images-to-pdf json-formatter typing-speed-test';

/** What was dropped last, for whoever comes back to try another tool on it. */
let dropped: File[] = [];

/** Cards with a tool's name, and with `more` what it does. */
function ToolGrid({ tools, more, onPick }: { tools: Tool[]; more?: boolean; onPick?: (tool: Tool) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
      {tools.map((t) => (
        <li key={t.id}>
          <ToolLink tool={t} onClick={() => onPick?.(t)} className={`flex h-full min-h-12 gap-2.5 rounded-lg border border-line bg-panel px-3 py-2 text-ink transition-colors duration-150 hover:border-primary max-sm:text-sm sm:px-4 ${more ? 'max-sm:items-center sm:py-4' : 'items-center'}`}>
            <CategoryIcon of={t.category} className="h-5 w-5" />
            <span className="min-w-0">
              <span className="block font-medium leading-snug">{t.name}</span>
              {more && <span className="mt-1 text-pretty text-sm leading-snug text-muted max-sm:hidden">{t.blurb}</span>}
            </span>
          </ToolLink>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  const [query, setQuery] = useState('');
  const back = useNavigationType() === 'POP';
  const [files, setFiles] = useState(() => (back ? dropped : (dropped = [])));
  const hold = (list: File[]) => {
    setFiles((dropped = list));
    setQuery('');
    window.scrollTo({ top: 0 });
  };
  const fit = useMemo(() => toolsFor(files), [files]);
  const open = (tool: Tool) => carry(tool.slug, files);
  const { request } = useOutletContext<ShellContext>();
  const inputRef = useRef<HTMLInputElement>(null);
  const of = (ids: string[]) => ids.map((id) => toolById.get(id)).filter((t): t is Tool => Boolean(t));
  const starred = of(useStarred());
  const recent = of(useRecent()).filter((t) => !starred.includes(t));

  useEffect(() => {
    // Only where there is a keyboard: on a phone this would cover half the page.
    if (window.matchMedia('(hover: hover)').matches) inputRef.current?.focus({ preventScroll: true });
  }, []);

  const heading = 'text-xl font-semibold tracking-tight text-ink';
  return (
    <>
      <PageSEO title={homeTitle} description={homeDescription} jsonLd={homeJsonLd} />

      <div className="mx-auto max-w-3xl pt-1 sm:pt-6">
        <header className="pb-5 text-center sm:pb-7">
          {/* A line breaks between the sentences first. */}
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-ink sm:text-[2.5rem] sm:leading-tight">
            {homeHeading(tools.length).split(/(?<=[.。])\s*(?=\D)/).map((part) => (
              <Fragment key={part}><span className="inline-block">{part}</span> </Fragment>
            ))}
          </h1>
          <p className="mt-2 text-balance text-muted">{homeIntro}</p>
        </header>

        <div className="rounded-lg border-2 border-primary bg-panel ring-primary/20 focus-within:ring-4">
          <Ask
            query={query}
            onQuery={setQuery}
            onGo={(t) => files.length > 0 && [...fit.made, ...fit.any].includes(t) && open(t)}
            inputRef={inputRef}
            onRequest={request}
            idle={
              <p className="flex flex-wrap items-center gap-2 px-3 pb-3 text-sm text-muted sm:px-5">
                Try
                {TRY.map((q, i) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setQuery(q);
                      inputRef.current?.focus({ preventScroll: true });
                    }}
                    className={`h-8 rounded-md bg-surface px-2.5 text-ink transition-colors duration-150 hover:bg-line [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:px-3 ${i > 1 ? 'max-sm:hidden' : ''} ${i > 4 ? 'hidden' : ''}`}
                  >
                    {q}
                  </button>
                ))}
              </p>
            }
          />
        </div>
        {/* Hidden, not gone, during a search: a file dropped then would otherwise open in place of the page. */}
        <FileDrop
          anywhere
          accept=""
          maxSizeMB={Infinity}
          label="Choose files"
          file={files}
          onFile={(f) => hold([f])}
          onFiles={(more) => hold([...files, ...more])}
          onClear={() => hold([])}
          className={query.trim() && !files.length ? 'hidden' : 'mt-3'}
        >
          <span className="flex flex-col items-center gap-2 px-4 py-5 text-center sm:py-7">
            <FileUp className="h-8 w-8 text-link max-sm:hidden" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-lg font-semibold leading-snug text-ink">Have a file? See every tool for it.</span>
            <span className="my-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-base">Choose files</span>
              <span className="text-muted [@media(pointer:coarse)]:hidden">or drop them anywhere on this page</span>
            </span>
            <span className="text-pretty text-sm text-muted">PDF, photos, video, audio, Word, Excel, CSV, JSON and more. Nothing is uploaded.</span>
          </span>
        </FileDrop>
        <p className="sr-only" role="status">{files.length ? plural(fit.made.length + fit.any.length, 'tool', 'tools') : ''}</p>
      </div>

      {!query.trim() && files.length > 0 && (
        <div className="mt-8 space-y-10">
          <section aria-labelledby="fitting">
            <h2 id="fitting" className={`mb-3 [overflow-wrap:anywhere] ${heading}`}>{files.length > 1 ? `Tools for these ${files.length} files` : `Tools for ${files[0].name}`}</h2>
            {fit.made.length ? (
              <div className="space-y-2 sm:space-y-3">
                <ToolGrid tools={fit.made.slice(0, 8)} more onPick={open} />
                <ToolGrid tools={fit.made.slice(8)} onPick={open} />
              </div>
            ) : (
              <p className="text-muted">{files.length > 1 ? 'No tool is made for these files together, but the ones below take any file.' : 'No tool is made for this type of file, but the ones below take any file.'}</p>
            )}
          </section>
          <section aria-labelledby="anyfile">
            <h2 id="anyfile" className={`mb-3 ${heading}`}>For any file</h2>
            <ToolGrid tools={fit.any} onPick={open} />
          </section>
        </div>
      )}

      {!query.trim() && !files.length && (
        <div className="mt-8 space-y-10 sm:mt-12">
          {starred.length > 0 && (
            <section aria-labelledby="starred">
              <h2 id="starred" className={`mb-3 ${heading}`}>Saved</h2>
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
            <h2 id="popular" className={`mb-3 ${heading}`}>Popular</h2>
            <ToolGrid tools={pick(POPULAR)} more />
          </section>

          <section aria-labelledby="browse">
            <h2 id="browse" className={`mb-4 ${heading}`}>Browse by subject</h2>
            <CategoryTiles />
          </section>

          <section aria-labelledby="guides">
            <h2 id="guides" className={`mb-3 ${heading}`}><Link to="/guides" className="hover:text-link">Guides</Link></h2>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {guides.slice(0, 8).map((g) => (
                <li key={g.slug}><Link to={`/guides/${g.slug}`} className="block py-1.5 text-link hover:underline [@media(pointer:coarse)]:py-2.5">{g.title}</Link></li>
              ))}
            </ul>
          </section>

          <div className="grid gap-10 lg:grid-cols-2">
            <section className="prose-tool [&>div>:first-child]:mt-0">
              <div dangerouslySetInnerHTML={{ __html: homeAbout }} />
            </section>
            <section aria-labelledby="faq">
              <h2 id="faq" className={`mb-2 ${heading}`}>Frequently asked questions</h2>
              <div className="divide-y divide-line border-y border-line">
                {homeFaq.map((f) => (
                  <details key={f.q} className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 font-medium text-ink hover:text-link [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <p className="pb-4 text-pretty text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
