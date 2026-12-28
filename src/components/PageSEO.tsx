import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { LOCALE, LOCALES, PREFIX, pathIn } from '../i18n';

export const SITE_URL = 'https://xutil.in';
/** Where this language's pages live; images and the logo stay under SITE_URL. */
export const PAGES_URL = `${SITE_URL}${PREFIX}`;
/** This language's home page, as it is served: no slash after a prefix. */
export const HOME_URL = PREFIX ? PAGES_URL : `${SITE_URL}/`;

interface PageSEOProps {
  title: string;
  description: string;
  /** One or more schema.org objects, emitted as JSON-LD. */
  jsonLd?: Record<string, unknown>[];
  /** 1200x630 link-preview image path, e.g. `/og/jwt-decoder.jpg`. Defaults to the site card. */
  image?: string;
  /** Keep the page out of search results (the SPA 404 answers with 200). */
  noindex?: boolean;
}

/**
 * Title, description, canonical URL, Open Graph and structured data for a
 * page. Search engines and AI crawlers read the same tags, so one set does.
 */
export const PageSEO = ({ title, description, jsonLd, noindex, image = '/og.png' }: PageSEOProps) => {
  const { pathname } = useLocation();
  const path = pathname === '/' ? '/' : pathname.replace(/\/$/, '');
  const url = path === '/' ? HOME_URL : `${PAGES_URL}${path}`;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      {noindex ? <meta name="robots" content="noindex" /> : <link rel="canonical" href={url} />}
      {!noindex && LOCALES.map((l) => <link key={l.code} rel="alternate" hrefLang={l.tag} href={`${SITE_URL}${pathIn(l.code, path)}`} />)}
      {!noindex && <link rel="alternate" hrefLang="x-default" href={`${SITE_URL}${path}`} />}

      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="XUtil" />
      <meta property="og:locale" content={LOCALE.og} />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={`${SITE_URL}${image}`} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={`${SITE_URL}${image}`} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />

      {jsonLd?.map((obj, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(obj)}
        </script>
      ))}
    </Helmet>
  );
};
