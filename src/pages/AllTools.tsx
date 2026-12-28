import { useEffect, useMemo, useState } from 'react';
import { allToolsDescription, allToolsJsonLd, allToolsTitle } from '../data/site';
import { searchTools } from '../data/search';
import { categoryById, tools, type Tool } from '../data/tools';
import { PageSEO } from '../components/PageSEO';
import { CategoryTiles } from '../components/CategoryTiles';
import { ToolLink } from '../components/ToolLinks';
import { LANG } from '../utils/text';

/** First letters of the pinyin index: the first character each one starts with, in Chinese dictionary order. */
const PINYIN = '阿A八B嚓C哒D妸E发F旮G哈H讥J咔K垃L痳M拏N噢O妑P七Q呥R扨S它T穵W夕X丫Y帀Z';
/** The heading a name goes under. Kanji names have no reading here, so they share one. */
const initial = (name: string) => {
  const c = name.normalize('NFD')[0].toUpperCase();
  if (/\p{Script=Han}/u.test(c)) {
    if (!LANG.startsWith('zh')) return '漢字';
    let k = 'A';
    for (let i = 0; i < PINYIN.length; i += 2) if (c.localeCompare(PINYIN[i], 'zh') >= 0) k = PINYIN[i + 1];
    return k;
  }
  return /\p{L}/u.test(c) ? c : '0–9';
};
const sorted = [...tools].sort((a, b) => a.name.localeCompare(b.name, LANG));
const letters = [...sorted.reduce((m, t) => {
  const k = initial(t.name);
  return m.set(k, [...(m.get(k) ?? []), t]);
}, new Map<string, Tool[]>())];

function Names({ items }: { items: Tool[] }) {
  return (
    <ul className="gap-x-6 sm:columns-2 xl:columns-3">
      {items.map((t) => (
        <li key={t.id} className="break-inside-avoid">
          <ToolLink tool={t} title={t.blurb} className="flex items-baseline gap-2 border-b border-line py-1.5 text-sm text-ink hover:text-link [@media(pointer:coarse)]:py-2.5">
            <span className="min-w-0 flex-1">{t.name}</span>
            <span className="shrink-0 text-xs text-muted">{categoryById.get(t.category)!.title}</span>
          </ToolLink>
        </li>
      ))}
    </ul>
  );
}

/** `/tools`: every tool by name. Mirrored in scripts/prerender.mjs. */
export default function AllTools() {
  const [filter, setFilter] = useState('');
  // The browser looked for the place before this page was there.
  useEffect(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView(), []);
  const found = useMemo(() => (filter.trim() ? searchTools(filter, tools.length) : null), [filter]);
  return (
    <>
      <PageSEO title={allToolsTitle} description={allToolsDescription} jsonLd={allToolsJsonLd(tools)} />
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">All {tools.length.toLocaleString('en-GB')} tools</h1>
        <p className="mt-2 max-w-3xl text-muted">{allToolsDescription}</p>
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name or task" aria-label="Filter tools" className="control mt-4 h-12 max-w-xl text-base" />
      </header>
      {found ? (
        <>
          <p className="mb-2 text-sm text-muted" role="status">{found.length} {found.length === 1 ? 'tool' : 'tools'}</p>
          <Names items={found} />
        </>
      ) : (
        <>
          <h2 className="mb-3 text-xl font-semibold tracking-tight text-ink">By subject</h2>
          <CategoryTiles />
          <h2 className="mb-3 mt-12 text-xl font-semibold tracking-tight text-ink">A to Z</h2>
          <nav aria-label="Letters" className="mb-6 flex flex-wrap gap-1">
            {letters.map(([l]) => (
              <a key={l} href={`#${l === '0–9' ? 'num' : l}`} className="flex h-8 min-w-8 items-center justify-center rounded border border-line bg-panel px-1.5 text-sm text-ink hover:border-control [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:min-w-10">{l}</a>
            ))}
          </nav>
          <div className="space-y-7">
            {letters.map(([l, items], i) => (
              <section key={l} id={l === '0–9' ? 'num' : l} aria-label={l} className={i > 2 ? 'off-screen scroll-mt-20' : 'scroll-mt-20'} style={{ '--rows': items.length } as React.CSSProperties}>
                <h3 className="mb-1 text-lg font-semibold text-ink">{l}</h3>
                <Names items={items} />
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
