import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronDown, Cog, LayoutGrid, Home, Search, Star } from 'lucide-react';
import { anchor, groups } from '../data/groups';
import { categories, categoryPath, pick, sections, toolBySlug, toolsInCategory } from '../data/tools';
import { modKey } from '../utils/platform';
import { cn } from '../ui/cn';
import { CategoryIcon, ToolLink } from './ToolLinks';
import { LanguageMenu } from './LanguageMenu';
import ThemeToggle from './ThemeToggle';

type Section = (typeof sections)[number];
const inSection = (s: Section) => categories.filter((c) => c.section === s.id);

/** Opened and closed by the browser itself: click outside, Escape and focus need no code here. */
const canPop = 'popover' in HTMLElement.prototype;
const menuId = (s: Section) => `menu-${s.id}`;
const close = (s: Section) => document.getElementById(menuId(s))?.hidePopover();

/** Everything in one section: its categories, the tools people want most and, where there is room, the headings. */
function SectionMenu({ section }: { section: Section }) {
  const list = inSection(section);
  const roomy = list.length <= 2;
  const link = 'block rounded-md px-2 py-1.5 text-sm text-muted transition-colors duration-150 hover:bg-surface hover:text-ink';
  return (
    <div
      id={menuId(section)}
      {...({ popover: 'auto' } as object)}
      className="section-menu thin-scroll"
      onClick={(e) => (e.target as HTMLElement).closest('a') && close(section)}
      // Tab past the last link: the sheet would cover what has the focus.
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && close(section)}
    >
      <div className={cn('mx-auto grid max-w-[88rem] gap-x-6 gap-y-5 px-6 py-5 lg:px-8', roomy ? 'grid-cols-2' : 'grid-cols-3 xl:grid-cols-4', list.length === 6 && 'xl:grid-cols-6')}>
        {list.map((c) => (
          <div key={c.id} className="min-w-0">
            <Link to={categoryPath(c)} className="flex items-center gap-2 rounded-md px-2 py-1.5 font-semibold text-ink hover:bg-surface">
              <CategoryIcon of={c.id} className="h-[18px] w-[18px]" />
              {c.title}
            </Link>
            <div className={roomy ? 'grid grid-cols-3' : undefined}>
              <ul>
                {pick(c.top).map((t) => (
                  <li key={t.id}>
                    <ToolLink tool={t} className={link}>{t.name}</ToolLink>
                  </li>
                ))}
              </ul>
              {roomy && (
                <ul className="col-span-2 grid grid-cols-2 content-start border-l border-line pl-3">
                  {groups[c.id].map(([title]) => (
                    <li key={title}>
                      <Link to={`${categoryPath(c)}#${anchor(title)}`} className={link}>{title}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link to={categoryPath(c)} className="mt-0.5 inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm font-medium text-link hover:underline">
              All {toolsInCategory(c.id).length}
              <span className="sr-only">in {c.title}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Logo, the five sections, search. The sections move to the bottom bar's Browse page where they do not fit. */
export function Header({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation();
  const slug = pathname.slice(1);
  const here = categories.find((c) => c.slug === slug || c.id === toolBySlug.get(slug)?.category)?.section;
  const item = (on: boolean) =>
    cn('relative inline-flex h-14 items-center gap-1 whitespace-nowrap px-2.5 text-sm font-medium transition-colors duration-150 hover:text-ink xl:px-3', on ? 'text-ink after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary' : 'text-muted');

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 max-w-[88rem] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="mr-2 flex h-11 items-center gap-2 text-lg font-semibold tracking-tight text-ink">
          <Cog className="h-6 w-6 text-primary" aria-hidden="true" />
          XUtil
        </Link>

        <nav aria-label="Tools" className="hidden lg:flex">
          {sections.map((s) =>
            canPop ? (
              <div key={s.id}>
                <button type="button" {...({ popovertarget: menuId(s) } as object)} aria-current={here === s.id || undefined} className={item(here === s.id)}>
                  {s.title}
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <SectionMenu section={s} />
              </div>
            ) : (
              <Link key={s.id} to={`/tools#${s.id}`} className={item(here === s.id)}>{s.title}</Link>
            )
          )}
        </nav>

        {/* The home page has the same box, larger, as the first thing on it. */}
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1">
          {pathname !== '/' && (
            <button
              type="button"
              onClick={onSearch}
              aria-keyshortcuts="Meta+K Control+K /"
              className="flex h-10 min-w-0 max-w-80 flex-1 items-center gap-2 rounded-md border border-control bg-panel px-3 text-sm text-muted transition-colors duration-150 hover:border-primary hover:text-ink"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Find a tool</span>
              <kbd className="ml-auto hidden xl:inline-flex" aria-hidden="true">{modKey} K</kbd>
            </button>
          )}
          <Link to="/saved" aria-label="Saved tools" title="Saved tools" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-surface hover:text-ink lg:inline-flex">
            <Star className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>
          <LanguageMenu />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** The phone's and tablet's way around, within reach of a thumb. */
export function TabBar({ onSearch }: { onSearch: () => void }) {
  const tab = 'flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs font-medium';
  const to = (path: string, icon: ReactNode, label: string) => (
    <li className="flex-1">
      <NavLink to={path} end className={({ isActive }) => cn(tab, isActive ? 'text-link' : 'text-muted')}>
        {icon}
        {label}
      </NavLink>
    </li>
  );
  const size = 'h-[22px] w-[22px]';
  return (
    <nav aria-label="Main" className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas lg:hidden">
      <ul className="mx-auto flex h-14 max-w-lg">
        {to('/', <Home className={size} aria-hidden="true" />, 'Home')}
        {to('/tools', <LayoutGrid className={size} aria-hidden="true" />, 'Browse')}
        <li className="flex-1">
          <button type="button" onClick={onSearch} className={cn(tab, 'text-muted')}>
            <Search className={size} aria-hidden="true" />
            Search
          </button>
        </li>
        {to('/saved', <Star className={size} aria-hidden="true" />, 'Saved')}
      </ul>
    </nav>
  );
}
