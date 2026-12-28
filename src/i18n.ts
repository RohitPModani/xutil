import locales from './data/locales.json';
import { LANG } from './utils/text';

/**
 * The languages of the site. Each is a build of its own under its own path
 * (`/es/loan-calculator`), made by scripts/i18n.mjs from the same English
 * source; English has no prefix. `tag` is for lang, hreflang and Intl.
 */
export const LOCALES = locales;
export const LOCALE = locales.find((l) => l.tag === LANG)!;
export const PREFIX = LOCALE.code === 'en' ? '' : `/${LOCALE.code}`;

/** The same page in another language: `/loan-calculator` → `/es/loan-calculator`. */
export const pathIn = (code: string, path: string) => (code === 'en' ? path : `/${code}${path === '/' ? '' : path}`);
