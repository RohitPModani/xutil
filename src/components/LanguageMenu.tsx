import { Check, Languages } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { LOCALE, LOCALES, pathIn } from '../i18n';
import { cn } from '../ui/cn';

const canPop = 'popover' in HTMLElement.prototype;
const look = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-surface hover:text-ink';

/** This page in every language. Plain links: each language is a site of its own, and crawlers follow them. */
export function LanguageLinks({ className, linkClass, mark }: { className?: string; linkClass: string; mark?: boolean }) {
  const { pathname } = useLocation();
  return (
    <ul className={className}>
      {LOCALES.map((l) => (
        <li key={l.code}>
          <a href={pathIn(l.code, pathname)} hrefLang={l.tag} lang={l.tag} aria-current={l === LOCALE ? 'true' : undefined} className={linkClass}>
            {l.name}
            {mark && l === LOCALE && <Check className="ml-auto h-4 w-4 text-primary" aria-hidden="true" />}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The globe in the top bar. Where popovers are missing it goes to the same list in the footer. */
export function LanguageMenu() {
  const icon = <Languages className="h-[18px] w-[18px]" aria-hidden="true" />;
  if (!canPop) return <a href="#languages" aria-label="Language" className={look}>{icon}</a>;
  return (
    <>
      <button type="button" {...({ popovertarget: 'language-menu' } as object)} aria-label="Language" title="Language" className={look}>
        {icon}
      </button>
      <nav id="language-menu" {...({ popover: 'auto' } as object)} aria-label="Language" className="language-menu thin-scroll">
        <LanguageLinks mark linkClass={cn('flex min-h-10 items-center gap-6 rounded-md px-3 text-sm text-ink hover:bg-surface', '[@media(pointer:coarse)]:min-h-11')} />
      </nav>
    </>
  );
}
