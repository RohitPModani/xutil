import type { FAQ } from './seo/types';

// Site-wide SEO data read by both the app and the build scripts
// (scripts/registry.mjs, scripts/prerender.mjs), so the static HTML and the
// live page cannot drift apart. Type imports only: the scripts load this file
// without a bundler.

const SITE_URL = 'https://xutil.in';
const LANG = typeof __LANG__ === 'undefined' ? 'en' : __LANG__;
/** Where this language's pages live. Its home page has no slash after the prefix. */
const PAGES_URL = LANG === 'en' ? SITE_URL : `${SITE_URL}/${LANG.slice(0, 2)}`;
const HOME_URL = LANG === 'en' ? `${SITE_URL}/` : PAGES_URL;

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

export const homeTitle = 'XUtil: 1,000+ Free Online Tools and Calculators';

export const homeDescription =
  'Over 1,000 free tools and calculators for PDFs, photos, money, maths, science, text and code. They run in your browser: no upload, no sign-up, no ads.';

export const homeHeading = (count: number) => `${count.toLocaleString('en-GB')} free tools. Say what you need.`;
export const homeIntro = 'Calculators, converters, PDF and photo tools, timers, games and more. Everything runs in your browser, so your files and numbers stay on your device.';

// Mirrored into the static HTML by scripts/prerender.mjs.
export const homeJsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${HOME_URL}#website`,
    name: 'XUtil',
    url: HOME_URL,
    description: homeDescription,
    inLanguage: LANG,
    publisher: ORG,
  },
  { '@context': 'https://schema.org', ...ORG },
];

export const allToolsTitle = 'All Tools A to Z: Calculators, Converters, PDF | XUtil';
export const allToolsDescription =
  'Every tool on XUtil by name: calculators, unit converters, PDF, image, audio and file tools, text tools, games and tools for the web.';
export const allToolsJsonLd = (tools: { name: string; slug: string }[]) => [
  {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'All tools',
    url: `${PAGES_URL}/tools`,
    description: allToolsDescription,
    mainEntity: { '@type': 'ItemList', numberOfItems: tools.length, itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${PAGES_URL}/${t.slug}` })) },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: HOME_URL },
      { '@type': 'ListItem', position: 2, name: 'All tools', item: `${PAGES_URL}/tools` },
    ],
  },
];

/** Trusted static HTML. Links use tool and category slugs. */
export const homeAbout = `<h2>What XUtil is</h2>
<p>XUtil (xutil.in) is a free, open-source collection of small tools that run entirely in your browser. Work out a mortgage, merge two PDFs, shrink a photo, balance a chemical equation or format some JSON: the work is done on your own device. Nothing you type or open is uploaded, and the tools keep working offline once the site has loaded.</p>
<h2>What you can do here</h2>
<ul>
<li><strong>Money and everyday life</strong>: plan a <a href="/mortgage-calculator">mortgage</a>, see <a href="/compound-interest-calculator">compound interest</a>, <a href="/split-bill-calculator">split a bill</a>, <a href="/recipe-scaler">scale a recipe</a>, work out your <a href="/bmi-calculator">BMI</a> or <a href="/unit-converters">convert any unit</a>.</li>
<li><strong>Study and science</strong>: <a href="/equation-solver">solve an equation</a>, <a href="/function-grapher">graph a function</a>, look up the <a href="/periodic-table-lookup">periodic table</a>, find a <a href="/molar-mass-calculator">molar mass</a> or follow a <a href="/projectile-motion-calculator">projectile</a>.</li>
<li><strong>PDFs, photos and audio</strong>: <a href="/merge-pdf">merge</a> and <a href="/split-pdf">split PDFs</a>, <a href="/image-compressor">compress</a> and <a href="/image-resizer">resize photos</a>, <a href="/audio-trimmer">trim audio</a>, <a href="/screen-recorder">record your screen</a> and <a href="/zip-extractor">open a zip</a>.</li>
<li><strong>Words and play</strong>: <a href="/word-counter">count words</a>, <a href="/citation-generator">write a citation</a>, test your <a href="/typing-speed-test">typing speed</a> or <a href="/wheel-spinner">spin a wheel</a>.</li>
<li><strong>Web and code</strong>: <a href="/json-formatter">format JSON</a>, <a href="/jwt-decoder">decode a JWT</a>, <a href="/regex-tester">test a regular expression</a>, <a href="/cidr-calculator">plan a subnet</a> or write <a href="/meta-tag-generator">meta tags</a>.</li>
</ul>
<p>The search box also answers small questions on the spot: sums and percentages, unit conversions, dates, the time in another city, colours and number bases. Every tool has its own page that explains how it works, and there is a list of <a href="/tools">all tools from A to Z</a>.</p>`;

export const homeFaq: FAQ[] = [
  {
    q: 'Is XUtil free to use?',
    a: 'Yes. Every tool is free, with no account, no ads and no limit on how often you use it.',
  },
  {
    q: 'Are my files uploaded anywhere?',
    a: 'No. PDFs, photos, recordings and text are processed by your own browser and are not sent to a server. The source code is public, so the claim can be checked.',
  },
  {
    q: 'What can I type in the search box?',
    a: 'The name of a tool, the job you want done, such as “photo smaller”, or a question with an answer, such as “15% of 240”, “5 miles in km” or “days until christmas”. It runs on your device and needs no connection.',
  },
  {
    q: 'Does XUtil work offline and on a phone?',
    a: 'Yes. XUtil is a progressive web app that works on phones, tablets and computers. Once the site has loaded, the tools keep working without a connection.',
  },
  {
    q: 'Is XUtil open source?',
    a: 'Yes. The code is on GitHub at github.com/RohitPModani/xutil under the MIT license.',
  },
];
