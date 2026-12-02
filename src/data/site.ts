import type { FAQ } from './seo/types';

// Site-wide SEO data read by both the app and the build scripts
// (scripts/registry.mjs, scripts/prerender.mjs), so the static HTML and the
// live page cannot drift apart. Type imports only: the scripts load this file
// without a bundler.

const SITE_URL = 'https://xutil.in';

/** The publisher node in every page's JSON-LD, identical everywhere so crawlers resolve one entity. */
export const ORG = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'XUtil',
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  sameAs: ['https://github.com/RohitPModani/xutil'],
};

// Home page copy. Kept as HTML, not Markdown, so the home page does not pull
// the Markdown renderer into the entry bundle.

export const homeTitle = 'Free Online Developer Tools: JSON, JWT, Base64 | XUtil';

export const homeDescription =
  'Free developer tools that run in your browser: JWT decoder, JSON formatter, converters, generators. No ads, no tracking, no signup.';

/** Trusted static HTML. Links use tool and category slugs. */
export const homeAbout = `<h2>What XUtil is</h2>
<p>XUtil (xutil.in) is a free, open-source set of developer tools that run entirely in your browser. Paste a token or a JSON document, or drop in an image or a PDF, and the result is worked out on your own device. Nothing you paste is uploaded, and the tools keep working offline once the site has loaded.</p>
<h2>What you can do here</h2>
<ul>
<li><strong>JSON and data</strong>: <a href="/json-formatter">format and validate JSON</a>, <a href="/json-diff">compare two documents</a>, convert <a href="/yaml-to-json">YAML</a>, <a href="/xml-to-json">XML</a> and <a href="/csv-to-json">CSV</a>, and generate <a href="/json-to-typescript">TypeScript types</a> or <a href="/json-to-go">Go structs</a> from a sample.</li>
<li><strong>Encoding and security</strong>: <a href="/jwt-decoder">decode a JWT</a>, encode or decode <a href="/base64">Base64</a>, <a href="/hash-generator">hash text</a>, <a href="/password-generator">generate passwords</a> and <a href="/certificate-decoder">read a certificate</a>.</li>
<li><strong>Code and text</strong>: <a href="/sql-formatter">format SQL</a>, <a href="/regex-tester">test a regular expression</a>, <a href="/curl-converter">convert a curl command</a> and <a href="/text-compare">compare two texts</a>.</li>
<li><strong>Dates, networks and units</strong>: <a href="/unix-timestamp-converter">convert Unix timestamps</a>, <a href="/cron-expression-generator">write cron expressions</a>, <a href="/cidr-calculator">work out subnets</a> and <a href="/unit-converters">convert units</a>.</li>
<li><strong>Images and PDF</strong>: <a href="/image-compressor">compress</a>, <a href="/image-resizer">resize</a> and <a href="/image-converter">convert images</a>, <a href="/qr-code-generator">make QR codes</a>, and <a href="/merge-pdf">merge</a> or <a href="/split-pdf">split PDFs</a>.</li>
</ul>
<p>Every tool has its own page with an explainer and answers to common questions, and the <a href="/guides">guides</a> walk through whole tasks step by step.</p>`;

export const homeFaq: FAQ[] = [
  {
    q: 'Is XUtil free to use?',
    a: 'Yes. Every tool is free, with no account and no ads.',
  },
  {
    q: 'Is it safe to paste tokens, passwords or production data?',
    a: 'The tools process what you paste in your browser and do not send it to a server. The source code is public, so the claim can be checked.',
  },
  {
    q: 'Does XUtil work offline?',
    a: 'Yes. XUtil is a progressive web app: once the site has loaded, the tools keep working without a connection.',
  },
  {
    q: 'Is XUtil open source?',
    a: 'Yes. The code is on GitHub at github.com/RohitPModani/xutil under the MIT license.',
  },
];
