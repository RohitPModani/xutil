import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { isModK } from '../utils/platform';
import { categories, categoryPath, sections } from '../data/tools';
import { Header, TabBar } from './Header';
import { LanguageHint, LanguageLinks } from './LanguageMenu';
import { CommandPalette } from './CommandPalette';
import { RequestToolDialog } from './RequestToolDialog';

/**
 * Mirrors a tool page's shape while its chunk loads, so nothing jumps. A full
 * viewport tall, so the footer stays below the fold instead of showing under
 * the skeleton and then being pushed down by the page (a layout shift).
 */
function RouteSkeleton() {
  return (
    <div className="min-h-dvh animate-pulse space-y-5" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-6 w-56 rounded bg-surface" />
        <div className="h-4 w-80 max-w-full rounded bg-surface" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-48 rounded-md border border-line bg-panel" />
        <div className="h-48 rounded-md border border-line bg-panel" />
      </div>
    </div>
  );
}

/** What pages inside the shell can reach. */
export interface ShellContext {
  /** Opens the "Request a tool" dialog. */
  request: () => void;
}

const footLink = 'inline-block py-1 text-muted hover:text-ink hover:underline [@media(pointer:coarse)]:py-3';

export default function Layout() {
  const { pathname } = useLocation();
  // null while the search box is shut; otherwise what it opens with.
  const [asking, setAsking] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      const typing = at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName);
      const slash = e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector('dialog[open]');
      if (!isModK(e) && !slash) return;
      e.preventDefault();
      setAsking((v) => (v === null ? '' : null));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openRequest = () => setRequestOpen(true);
  const openSearch = () => setAsking('');

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        onClick={(e) => {
          // Focus without a hash in the address, which would restart the open tool.
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-line focus:bg-panel focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      <Header onSearch={openSearch} />

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-5 outline-none sm:px-6 lg:px-8 lg:py-8">
        <div key={pathname} className="page-enter">
          <Suspense fallback={<RouteSkeleton />}>
            <Outlet context={{ request: openRequest } satisfies ShellContext} />
          </Suspense>
        </div>
      </main>

      <footer className="border-t border-line bg-surface pb-14 text-sm lg:pb-0">
        <div className="mx-auto max-w-[88rem] px-4 py-8 sm:px-6 lg:px-8">
          <nav aria-label="All categories" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {sections.map((s) => (
              <div key={s.id}>
                <h2 className="mb-1 font-semibold text-ink">{s.title}</h2>
                <ul>
                  {categories
                    .filter((c) => c.section === s.id)
                    .map((c) => (
                      <li key={c.id}>
                        <Link to={categoryPath(c)} className={footLink}>{c.title}</Link>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </nav>
          <nav id="languages" aria-label="Language" className="mt-8 border-t border-line pt-4">
            <LanguageLinks className="flex flex-wrap gap-x-5 gap-y-1" linkClass={footLink} />
          </nav>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-4">
            <p className="w-full text-muted xl:mr-auto xl:w-auto">Everything runs in your browser. What you type and the files you open stay on your device.</p>
            <Link to="/tools" className={footLink}>All tools</Link>
            <Link to="/guides" className={footLink}>Guides</Link>
            <button type="button" onClick={() => setAsking('help')} className={footLink}>Help</button>
            <button type="button" onClick={openRequest} className={footLink}>Request a tool</button>
            <a href="https://github.com/RohitPModani/xutil" target="_blank" rel="noopener noreferrer" className={footLink}>GitHub</a>
            <a href="https://buymeacoffee.com/rohitmodani" target="_blank" rel="noopener noreferrer" className={footLink}>Buy me a coffee</a>
          </div>
        </div>
      </footer>

      <TabBar onSearch={openSearch} />
      <ScrollRestoration />
      <CommandPalette open={asking !== null} initial={asking ?? ''} onClose={() => setAsking(null)} onRequest={openRequest} />
      <LanguageHint />
      <RequestToolDialog open={requestOpen} onClose={() => setRequestOpen(false)} />
    </div>
  );
}
