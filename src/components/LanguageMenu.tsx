import { useEffect, useState } from 'react';
import { Check, Languages, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { LOCALE, LOCALES, pathIn } from '../i18n';
import { cn } from '../ui/cn';

const canPop = 'popover' in HTMLElement.prototype;
const look = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-surface hover:text-ink';

const CHOSEN = 'xutil-language';
/** A language was picked, or the offer of one turned down: it is not made again. */
const settle = () => {
  try {
    localStorage.setItem(CHOSEN, LOCALE.code);
  } catch {
    // Asked again next visit.
  }
};

/**
 * Offers this page in the reader's own language when it is open in another.
 * Only an offer: a link someone was sent opens as it was sent. It floats, so
 * nothing on the page moves when it appears.
 */
export function LanguageHint() {
  const { pathname, hash } = useLocation();
  const [to, setTo] = useState<(typeof LOCALES)[number]>();
  useEffect(() => {
    try {
      if (localStorage.getItem(CHOSEN)) return;
    } catch {
      return;
    }
    // ponytail: the first language of the browser that the site has; Traditional Chinese is not offered Simplified.
    const want = navigator.languages
      .filter((l) => !/^zh-(tw|hk|mo|hant)/i.test(l))
      .map((l) => LOCALES.find((x) => x.code === l.toLowerCase().split('-')[0]))
      .find(Boolean);
    if (want && want !== LOCALE) setTo(want);
  }, []);
  if (!to) return null;
  return (
    <div className="language-hint" role="region" aria-label="Language">
      <Languages className="h-[18px] w-[18px] shrink-0 text-primary" aria-hidden="true" />
      <a href={pathIn(to.code, pathname) + hash} hrefLang={to.tag} lang={to.tag} onClick={settle} className="min-w-0 flex-1 py-2 font-medium text-link hover:underline">
        {to.offer}
      </a>
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          settle();
          setTo(undefined);
        }}
        className={cn(look, 'h-9 w-9')}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** This page in every language. Plain links: each language is a site of its own, and crawlers follow them. */
export function LanguageLinks({ className, linkClass, mark }: { className?: string; linkClass: string; mark?: boolean }) {
  const { pathname } = useLocation();
  return (
    <ul className={className}>
      {LOCALES.map((l) => (
        <li key={l.code}>
          <a href={pathIn(l.code, pathname)} hrefLang={l.tag} lang={l.tag} aria-current={l === LOCALE ? 'true' : undefined} onClick={settle} className={linkClass}>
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
