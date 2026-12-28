// Runs after `vite build`. Writes dist/<tool>/index.html for every route with
// the title, description, canonical, Open Graph, JSON-LD, the explainer and a
// nav already in the HTML, so crawlers that do not run
// JavaScript (Bing, DuckDuckGo, AI bots, link unfurlers) index the same page
// a visitor sees. React clears #root on mount, so the static copy is replaced
// by the live tool. Head tags carry data-rh so react-helmet-async takes them
// over instead of duplicating them.
import { marked } from "marked";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOCALES, hash, loadLocale } from "./i18n.mjs";
import { LANG, PREFIX, SITE_URL, TAG, categories, importTs, loadSeo, neighbours, root, tools } from "./registry.mjs";

// One language per run (scripts/build.mjs): dist/ for English, dist/es/ for Spanish.
const dist = join(root, "dist", PREFIX.slice(1));
/** Where this language's pages live. A home page has no slash after its prefix. */
const ROOT = `${SITE_URL}${PREFIX}`;
const HOME = PREFIX ? ROOT : `${SITE_URL}/`;
const HERE = LOCALES.find((l) => l.code === LANG);
const pathIn = (code, path) => (code === "en" ? path : `/${code}${path === "/" ? "" : path}`);

// The words around the copy are the ones the live page uses, so they are looked
// up in the translations of the files this one mirrors.
const dict = loadLocale(LANG);
const T = (en, ...parts) => {
  const h = hash(en);
  const text = LANG === "en" ? en : (dict["src/components/ToolFrame.tsx"]?.[h] ?? Object.values(dict).find((o) => o[h])?.[h]);
  if (!text) console.warn(`prerender ${LANG}: no translation of "${en}"`);
  return (text ?? en).replace(/\{(\d+)\}/g, (_, i) => parts[i]);
};

const { ORG } = await importTs("src/data/site.ts");
const seoByKey = await loadSeo();
const template = readFileSync(join(dist, "index.html"), "utf8");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]));

// Mirrors summarise() in ToolPage.tsx.
const summarise = (body) =>
  body.trim().split(/\n\s*\n/)[0].replace(/[*_`#]/g, "").replace(/\s+/g, " ").slice(0, 160);

const head = ({ title, description, url, path, jsonLd, image = "/og.png" }) =>
  [
    `<title data-rh="true">${esc(title)}</title>`,
    `<meta data-rh="true" name="description" content="${esc(description)}">`,
    `<link data-rh="true" rel="canonical" href="${url}">`,
    ...LOCALES.map((l) => `<link data-rh="true" rel="alternate" hreflang="${l.tag}" href="${SITE_URL}${pathIn(l.code, path)}">`),
    `<link data-rh="true" rel="alternate" hreflang="x-default" href="${SITE_URL}${path}">`,
    `<meta data-rh="true" property="og:type" content="website">`,
    `<meta data-rh="true" property="og:site_name" content="XUtil">`,
    `<meta data-rh="true" property="og:locale" content="${HERE.og}">`,
    `<meta data-rh="true" property="og:url" content="${url}">`,
    `<meta data-rh="true" property="og:title" content="${esc(title)}">`,
    `<meta data-rh="true" property="og:description" content="${esc(description)}">`,
    `<meta data-rh="true" property="og:image" content="${SITE_URL}${image}">`,
    `<meta data-rh="true" property="og:image:width" content="1200">`,
    `<meta data-rh="true" property="og:image:height" content="630">`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image">`,
    `<meta data-rh="true" name="twitter:image" content="${SITE_URL}${image}">`,
    `<meta data-rh="true" name="twitter:title" content="${esc(title)}">`,
    `<meta data-rh="true" name="twitter:description" content="${esc(description)}">`,
    ...jsonLd.map((o) => `<script data-rh="true" type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`),
  ].join("\n    ");

const { guides } = await importTs("src/data/guides.ts");

// The full list, on /tools. The home page shows the few most used in each category.
const toolsNav = (few) => categories
  .map(
    (c) =>
      `<section><h2><a href="${PREFIX}/${c.slug}">${esc(c.title)}</a></h2><ul>${tools
        .filter((t) => (few ? c.top.split(" ").includes(t.slug) : t.category === c.id))
        .map((t) => `<li><a href="${PREFIX}/${t.slug}">${esc(t.name)}</a>: ${esc(t.blurb)}</li>`)
        .join("")}</ul></section>`
  )
  .join("") +
  (guides.length
    ? `<section><h2><a href="${PREFIX}/guides">${esc(T("Guides"))}</a></h2><ul>${guides.map((g) => `<li><a href="${PREFIX}/guides/${g.slug}">${esc(g.title)}</a></li>`).join("")}</ul></section>`
    : "");

// Every page but the home page links to the categories only: hundreds of the same
// links on hundreds of pages would be most of each page's text.
const categoryNav = `<ul>${categories.map((c) => `<li><a href="${PREFIX}/${c.slug}">${esc(c.title)}</a></li>`).join("")}<li><a href="${PREFIX}/tools">${esc(T("All tools"))}</a></li>${guides.length ? `<li><a href="${PREFIX}/guides">${esc(T("Guides"))}</a></li>` : ""}</ul>`;

const page = ({ title, description, path, jsonLd, body, image }) => {
  const url = path === "/" ? HOME : `${ROOT}${path}`;
  const html = template
    .replace(/<title[^>]*>[^<]*<\/title>/, "")
    .replace(/<meta\s+data-rh="true"\s+name="description"[^>]*>/, "")
    // Functions, because a text with $' or $& in it would otherwise be read as a pattern.
    .replace("</head>", () => `    ${head({ title, description, url, path, jsonLd, image })}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      () => `<div id="root"><main class="px-4 py-5 sm:px-6 lg:px-8"><div class="prose-tool mx-auto w-full max-w-6xl">${body}<nav aria-label="${esc(T("Tools"))}">${path === "/" ? toolsNav(true) + categoryNav : path === "/tools" ? toolsNav(false) : categoryNav}</nav><nav aria-label="${esc(T("Language"))}"><ul>${LOCALES.map((l) => `<li><a href="${pathIn(l.code, path)}" hreflang="${l.tag}" lang="${l.tag}">${l.name}</a></li>`).join("")}</ul></nav></div></main></div>`
    );
  if (!html.includes(`<title data-rh="true">${esc(title)}</title>`)) throw new Error(`prerender: head not injected for ${path}`);
  return html;
};

// Unknown URLs: Cloudflare serves this (not_found_handling: 404-page) with a real 404
// status. It is the bare app shell, so React still renders the NotFound page.
writeFileSync(
  join(dist, "404.html"),
  template
    .replace(/<title[^>]*>[^<]*<\/title>/, `<title data-rh="true">${esc(T("Page not found | XUtil"))}</title>`)
    .replace("</head>", '    <meta data-rh="true" name="robots" content="noindex">\n  </head>')
);

// The saved tools of one browser: also the bare shell, but a page that exists.
mkdirSync(join(dist, "saved"), { recursive: true });
writeFileSync(
  join(dist, "saved/index.html"),
  template
    .replace(/<title[^>]*>[^<]*<\/title>/, `<title data-rh="true">${esc(T("Saved tools | XUtil"))}</title>`)
    .replace("</head>", '    <meta data-rh="true" name="robots" content="noindex">\n  </head>')
);

// Home. Mirrors the JSON-LD in Home.tsx; the copy is shared through src/data/site.ts.
const { homeTitle, homeDescription, homeHeading, homeIntro, homeJsonLd, homeAbout, homeFaq, allToolsTitle, allToolsDescription, allToolsJsonLd } = await importTs("src/data/site.ts");
writeFileSync(
  join(dist, "index.html"),
  page({
    title: homeTitle,
    description: homeDescription,
    path: "/",
    jsonLd: homeJsonLd,
    body: `<h1>${esc(homeHeading(tools.length))}</h1><p>${esc(homeIntro)}</p>${homeAbout}<section><h2>${esc(T("Frequently asked questions"))}</h2><dl>${homeFaq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
  })
);

// Every tool by name. Mirrors AllTools.tsx.
mkdirSync(join(dist, "tools"), { recursive: true });
writeFileSync(
  join(dist, "tools/index.html"),
  page({
    title: allToolsTitle,
    description: allToolsDescription,
    path: "/tools",
    jsonLd: allToolsJsonLd(tools),
    body: `<h1>${esc(T("All {0} tools", tools.length.toLocaleString(PREFIX ? TAG : "en-GB")))}</h1><p>${esc(allToolsDescription)}</p>`,
  })
);

// One page per category. Mirrors CategoryPage.tsx.
const { groups } = await importTs("src/data/groups.ts");
const bySlug = Object.fromEntries(tools.map((t) => [t.slug, t]));
const slugs = new Set([...tools.map((t) => t.slug), ...categories.map((c) => c.slug)]);
for (const c of categories) {
  const content = seoByKey[c.slug];
  if (!content) throw new Error(`prerender: no entry for "${c.slug}" in src/data/seo/categories.ts`);
  // The copy links to tools by slug; a renamed slug must not leave a dead link.
  for (const [, link] of content.body.replaceAll(`](${PREFIX}/`, "](/").matchAll(/\]\(\/([^)]*)\)/g)) {
    if (!slugs.has(link)) throw new Error(`prerender: ${c.slug} links to unknown page /${link}`);
  }
  const items = tools.filter((t) => t.category === c.id);
  const [intro, ...rest] = content.body.trim().split(/\n\s*\n/);
  const path = `/${c.slug}`;
  const url = `${ROOT}${path}`;
  mkdirSync(join(dist, c.slug), { recursive: true });
  writeFileSync(
    join(dist, c.slug, "index.html"),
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
            itemListElement: items.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${ROOT}/${t.slug}` })),
          },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: T("Home"), item: HOME },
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
        ...groups[c.id].map(([title, list]) => `<h2>${esc(title)}</h2><ul>${list.split(" ").map((s) => `<li><a href="${PREFIX}/${s}">${esc(bySlug[s].name)}</a>: ${esc(bySlug[s].blurb)}</li>`).join("")}</ul>`),
        marked.parse(rest.join("\n\n"), { async: false, gfm: true }),
        `<section><h2>${esc(T("Frequently asked questions"))}</h2><dl>${content.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
      ].join(""),
    })
  );
}

// Cross-category links. Mirrors ToolPage.tsx; a typo in a group id fails the build.
const { relatedGroups, crossRelated } = await importTs("src/data/related.ts");
const toolByIdMap = Object.fromEntries(tools.map((t) => [t.id, t]));
for (const id of relatedGroups.flat()) if (!toolByIdMap[id]) throw new Error(`prerender: src/data/related.ts names unknown tool "${id}"`);
const linkList = (label, items) =>
  items.length ? `<nav aria-label="${esc(label)}"><h2>${esc(label)}</h2><ul>${items.map((t) => `<li><a href="${PREFIX}/${t.slug}">${esc(t.name)}</a></li>`).join("")}</ul></nav>` : "";

// Guides and their index. Mirrors GuidePage.tsx.
const guideIndexDescription = T("Short how-to guides for everyday tasks, from merging PDFs to checking a certificate, each with a browser tool that does it without an upload.");
mkdirSync(join(dist, "guides"), { recursive: true });
writeFileSync(
  join(dist, "guides/index.html"),
  page({
    title: T("How-To Guides for PDFs, Photos, Data and Code | XUtil"),
    description: guideIndexDescription,
    path: "/guides",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: T("Guides"),
        url: `${ROOT}/guides`,
        description: guideIndexDescription,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: guides.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: `${ROOT}/guides/${g.slug}` })),
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: T("Home"), item: HOME },
          { "@type": "ListItem", position: 2, name: T("Guides"), item: `${ROOT}/guides` },
        ],
      },
    ],
    body: `<h1>${esc(T("Guides"))}</h1><p>${esc(guideIndexDescription)}</p><ul>${guides.map((g) => `<li><a href="${PREFIX}/guides/${g.slug}">${esc(g.title)}</a>: ${esc(g.description)}</li>`).join("")}</ul>`,
  })
);
for (const g of guides) {
  const tool = toolByIdMap[g.tool];
  if (!tool) throw new Error(`prerender: guide ${g.slug} points at unknown tool "${g.tool}"`);
  for (const [, link] of g.body.replaceAll(`](${PREFIX}/`, "](/").matchAll(/\]\(\/([^)#?]*)\)/g)) {
    if (!tools.some((t) => t.slug === link) && !categories.some((c) => c.slug === link) && !guides.some((x) => `guides/${x.slug}` === link))
      throw new Error(`prerender: guide ${g.slug} links to unknown page /${link}`);
  }
  const path = `/guides/${g.slug}`;
  const url = `${ROOT}${path}`;
  const related = (g.related ?? []).map((id) => toolByIdMap[id]).filter(Boolean);
  mkdirSync(join(dist, "guides", g.slug), { recursive: true });
  writeFileSync(
    join(dist, "guides", g.slug, "index.html"),
    page({
      title: g.seo,
      description: g.description,
      path,
      image: `/og/${tool.slug}.jpg`,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, url, mainEntityOfPage: url, datePublished: g.published, dateModified: g.updated, image: `${SITE_URL}/og/${tool.slug}.jpg`, author: ORG, publisher: ORG },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: T("Home"), item: HOME },
          { "@type": "ListItem", position: 2, name: T("Guides"), item: `${ROOT}/guides` },
          { "@type": "ListItem", position: 3, name: g.title, item: url },
        ] },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: g.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
      body: [
        `<h1>${esc(g.title)}</h1><p>${esc(g.description)}</p><p>${T("Updated {0} · Tool: {1}", g.updated, `<a href="${PREFIX}/${tool.slug}">${esc(tool.name)}</a>`)}</p>`,
        marked.parse(g.body, { async: false, gfm: true }),
        linkList(LANG === "en" ? "Tools for this" : T("Often used with"), [tool, ...related]),
        `<section><h2>${esc(T("Frequently asked questions"))}</h2><dl>${g.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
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
  const url = `${ROOT}${path}`;
  const category = categoryById[tool.category];
  const related = neighbours(tool);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.name,
      url,
      description,
      applicationCategory: category?.app,
      operatingSystem: "Any (browser)",
      isAccessibleForFree: true,
      inLanguage: HERE.tag,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      browserRequirements: T("Runs entirely in the browser; no data is uploaded."),
      publisher: ORG,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: T("Home"), item: HOME },
        { "@type": "ListItem", position: 2, name: category?.title, item: `${ROOT}/${category?.slug ?? ""}` },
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
    ...guides.filter((g) => g.tool === tool.id).map((g) => `<p>${T("Guide: {0}", `<a href="${PREFIX}/guides/${g.slug}">${esc(g.title)}</a>`)}</p>`),
    linkList(T("Often used with"), crossRelated(tool.id, (id) => toolByIdMap[id]?.category).map((id) => toolByIdMap[id])),
    linkList(`${LANG === "en" ? "More in " : ""}${category?.title ?? ""}`, related),
    seo ? `<section><h2>${esc(T("About {0}", tool.name))}</h2>${marked.parse(seo.body, { async: false, gfm: true })}</section>` : "",
    seo?.faq?.length
      ? `<section><h2>${esc(T("Frequently asked questions"))}</h2><dl>${seo.faq
          .map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`)
          .join("")}</dl></section>`
      : "",
  ].join("");

  mkdirSync(join(dist, tool.slug), { recursive: true });
  // Per-tool card from `npm run og-cards`. ToolPage.tsx always points og:image
  // at it, so a missing card is a broken link-preview image on the live page.
  const image = `/og/${tool.slug}.jpg`;
  if (!existsSync(join(root, "public", image))) throw new Error(`prerender: no social card for ${tool.slug}; run npm run og-cards and commit public${image}`);
  writeFileSync(join(dist, tool.slug, "index.html"), page({ title, description, path, jsonLd, body, image }));
}

// The sitemap of this language: the English one under this prefix. public/robots.txt lists them all.
if (PREFIX) {
  const xml = readFileSync(join(root, "public/sitemap.xml"), "utf8").replaceAll(`<loc>${SITE_URL}/</loc>`, `<loc>${ROOT}</loc>`)
    .replace(new RegExp(`<loc>${SITE_URL}/(?!${LANG}</loc>)`, "g"), `<loc>${ROOT}/`)
    // No page is older than its translation.
    .replace(/<lastmod>([^<]+)/g, (_, d) => `<lastmod>${d < "2026-12-28" ? "2026-12-28" : d}`);
  writeFileSync(join(root, `dist/sitemap-${LANG}.xml`), xml);
}

console.log(`prerender ${LANG}: ${tools.length + categories.length + guides.length + 4} pages written`);
