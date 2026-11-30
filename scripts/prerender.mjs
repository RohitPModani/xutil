// Runs after `vite build`. Writes dist/<tool>/index.html for every route with
// the title, description, canonical, Open Graph, JSON-LD, the explainer and a
// nav of every tool already in the HTML, so crawlers that do not run
// JavaScript (Bing, DuckDuckGo, AI bots, link unfurlers) index the same page
// a visitor sees. React clears #root on mount, so the static copy is replaced
// by the live tool. Head tags carry data-rh so react-helmet-async takes them
// over instead of duplicating them.
import { marked } from "marked";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SITE_URL, categories, loadSeo, root, tools } from "./registry.mjs";

const seoByKey = await loadSeo();
const template = readFileSync(join(root, "dist/index.html"), "utf8");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]));

// Mirrors summarise() in ToolPage.tsx.
const summarise = (body) =>
  body.trim().split(/\n\s*\n/)[0].replace(/[*_`#]/g, "").replace(/\s+/g, " ").slice(0, 160);

const head = ({ title, description, url, jsonLd }) =>
  [
    `<title data-rh="true">${esc(title)}</title>`,
    `<meta data-rh="true" name="description" content="${esc(description)}">`,
    `<link data-rh="true" rel="canonical" href="${url}">`,
    `<meta data-rh="true" property="og:type" content="website">`,
    `<meta data-rh="true" property="og:site_name" content="XUtil">`,
    `<meta data-rh="true" property="og:url" content="${url}">`,
    `<meta data-rh="true" property="og:title" content="${esc(title)}">`,
    `<meta data-rh="true" property="og:description" content="${esc(description)}">`,
    `<meta data-rh="true" property="og:image" content="${SITE_URL}/og.png">`,
    `<meta data-rh="true" property="og:image:width" content="1200">`,
    `<meta data-rh="true" property="og:image:height" content="630">`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image">`,
    `<meta data-rh="true" name="twitter:image" content="${SITE_URL}/og.png">`,
    `<meta data-rh="true" name="twitter:title" content="${esc(title)}">`,
    `<meta data-rh="true" name="twitter:description" content="${esc(description)}">`,
    ...jsonLd.map((o) => `<script data-rh="true" type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`),
  ].join("\n    ");

const allToolsNav = categories
  .map(
    (c) =>
      `<section><h2><a href="/${c.slug}">${esc(c.title)}</a></h2><ul>${tools
        .filter((t) => t.category === c.id)
        .map((t) => `<li><a href="/${t.slug}">${esc(t.name)}</a>: ${esc(t.blurb)}</li>`)
        .join("")}</ul></section>`
  )
  .join("");

const page = ({ title, description, path, jsonLd, body }) => {
  const url = `${SITE_URL}${path}`;
  const html = template
    .replace(/<title[^>]*>[^<]*<\/title>/, "")
    .replace(/<meta\s+data-rh="true"\s+name="description"[^>]*>/, "")
    .replace("</head>", `    ${head({ title, description, url, jsonLd })}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      `<div id="root"><main class="px-4 py-5 sm:px-6 lg:px-8"><div class="prose-tool mx-auto w-full max-w-6xl">${body}<nav aria-label="All tools">${allToolsNav}</nav></div></main></div>`
    );
  if (!html.includes(`<title data-rh="true">${esc(title)}</title>`)) throw new Error(`prerender: head not injected for ${path}`);
  return html;
};

// Unknown URLs: with no catch-all rewrite, Vercel serves this with a real 404
// status. It is the bare app shell, so React still renders the NotFound page.
writeFileSync(
  join(root, "dist/404.html"),
  template
    .replace(/<title[^>]*>[^<]*<\/title>/, '<title data-rh="true">Page not found | XUtil</title>')
    .replace("</head>", '    <meta data-rh="true" name="robots" content="noindex">\n  </head>')
);

// Home. Mirrors the title, description and JSON-LD in Home.tsx.
const homeTitle = "Free Online Developer Tools: JSON, JWT, Base64 | XUtil";
const homeDescription =
  "Free developer tools that run in your browser: JWT decoder, JSON formatter, converters, generators. No ads, no tracking, no signup.";
writeFileSync(
  join(root, "dist/index.html"),
  page({
    title: homeTitle,
    description: homeDescription,
    path: "/",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "XUtil",
        url: `${SITE_URL}/`,
        description: homeDescription,
        publisher: { "@type": "Organization", name: "XUtil", url: SITE_URL, sameAs: ["https://github.com/RohitPModani/xutil"] },
      },
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Developer tools",
        itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${SITE_URL}/${t.slug}` })),
      },
    ],
    body: `<h1>${tools.length} developer tools, all in your browser</h1><p>Nothing you paste leaves this tab.</p>`,
  })
);

// One page per category. Mirrors CategoryPage.tsx.
const slugs = new Set([...tools.map((t) => t.slug), ...categories.map((c) => c.slug)]);
for (const c of categories) {
  const content = seoByKey[c.slug];
  if (!content) throw new Error(`prerender: no entry for "${c.slug}" in src/data/seo/categories.ts`);
  // The copy links to tools by slug; a renamed slug must not leave a dead link.
  for (const [, link] of content.body.matchAll(/\]\(\/([^)]*)\)/g)) {
    if (!slugs.has(link)) throw new Error(`prerender: ${c.slug} links to unknown page /${link}`);
  }
  const items = tools.filter((t) => t.category === c.id);
  const [intro, ...rest] = content.body.trim().split(/\n\s*\n/);
  const path = `/${c.slug}`;
  const url = `${SITE_URL}${path}`;
  mkdirSync(join(root, "dist", c.slug), { recursive: true });
  writeFileSync(
    join(root, "dist", c.slug, "index.html"),
    page({
      title: content.seo,
      description: intro,
      path,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: content.title,
          url,
          description: intro,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: items.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${SITE_URL}/${t.slug}` })),
          },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "All tools", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: c.title, item: url },
          ],
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: content.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        },
      ],
      body: [
        `<h1>${esc(content.title)}</h1><p>${esc(intro)}</p>`,
        `<ul>${items.map((t) => `<li><a href="/${t.slug}">${esc(t.name)}</a>: ${esc(t.blurb)}</li>`).join("")}</ul>`,
        marked.parse(rest.join("\n\n"), { async: false, gfm: true }),
        `<section><h2>Frequently asked questions</h2><dl>${content.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
      ].join(""),
    })
  );
}

// One page per tool. Mirrors the title, description and JSON-LD in ToolPage.tsx.
for (const tool of tools) {
  const seo = seoByKey[tool.seo];
  const description = seo ? summarise(seo.body) : tool.blurb;
  const title = seo?.seo ?? `${tool.name} | XUtil`;
  const path = `/${tool.slug}`;
  const url = `${SITE_URL}${path}`;
  const category = categoryById[tool.category];
  const related = tools.filter((t) => t.category === tool.category && t.id !== tool.id);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.name,
      url,
      description,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Any (browser)",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      browserRequirements: "Runs entirely in the browser; no data is uploaded.",
      publisher: { "@type": "Organization", name: "XUtil", url: SITE_URL },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "All tools", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: category?.title, item: `${SITE_URL}/${category?.slug ?? ""}` },
        { "@type": "ListItem", position: 3, name: tool.name, item: url },
      ],
    },
  ];
  if (seo?.faq?.length) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: seo.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }

  const body = [
    `<h1>${esc(tool.name)}</h1>`,
    `<p>${esc(tool.blurb)}</p>`,
    related.length
      ? `<nav aria-label="More in ${esc(category?.title ?? "")}"><h2>More in ${esc(category?.title ?? "")}</h2><ul>${related
          .map((t) => `<li><a href="/${t.slug}">${esc(t.name)}</a></li>`)
          .join("")}</ul></nav>`
      : "",
    seo ? `<section><h2>About ${esc(tool.name)}</h2>${marked.parse(seo.body, { async: false, gfm: true })}</section>` : "",
    seo?.faq?.length
      ? `<section><h2>Frequently asked questions</h2><dl>${seo.faq
          .map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`)
          .join("")}</dl></section>`
      : "",
  ].join("");

  mkdirSync(join(root, "dist", tool.slug), { recursive: true });
  writeFileSync(join(root, "dist", tool.slug, "index.html"), page({ title, description, path, jsonLd, body }));
}

console.log(`prerender: ${tools.length + categories.length + 1} pages written`);
