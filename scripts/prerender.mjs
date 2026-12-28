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
import { SITE_URL, categories, importTs, loadSeo, neighbours, root, tools } from "./registry.mjs";

const { ORG } = await importTs("src/data/site.ts");
const seoByKey = await loadSeo();
const template = readFileSync(join(root, "dist/index.html"), "utf8");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]));

// Mirrors summarise() in ToolPage.tsx.
const summarise = (body) =>
  body.trim().split(/\n\s*\n/)[0].replace(/[*_`#]/g, "").replace(/\s+/g, " ").slice(0, 160);

const head = ({ title, description, url, jsonLd, image = "/og.png" }) =>
  [
    `<title data-rh="true">${esc(title)}</title>`,
    `<meta data-rh="true" name="description" content="${esc(description)}">`,
    `<link data-rh="true" rel="canonical" href="${url}">`,
    `<meta data-rh="true" property="og:type" content="website">`,
    `<meta data-rh="true" property="og:site_name" content="XUtil">`,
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
      `<section><h2><a href="/${c.slug}">${esc(c.title)}</a></h2><ul>${tools
        .filter((t) => (few ? c.top.split(" ").includes(t.slug) : t.category === c.id))
        .map((t) => `<li><a href="/${t.slug}">${esc(t.name)}</a>: ${esc(t.blurb)}</li>`)
        .join("")}</ul></section>`
  )
  .join("") +
  (guides.length
    ? `<section><h2><a href="/guides">Guides</a></h2><ul>${guides.map((g) => `<li><a href="/guides/${g.slug}">${esc(g.title)}</a></li>`).join("")}</ul></section>`
    : "");

// Every page but the home page links to the categories only: hundreds of the same
// links on hundreds of pages would be most of each page's text.
const categoryNav = `<ul>${categories.map((c) => `<li><a href="/${c.slug}">${esc(c.title)}</a></li>`).join("")}<li><a href="/tools">All tools</a></li>${guides.length ? '<li><a href="/guides">Guides</a></li>' : ""}</ul>`;

const page = ({ title, description, path, jsonLd, body, image }) => {
  const url = `${SITE_URL}${path}`;
  const html = template
    .replace(/<title[^>]*>[^<]*<\/title>/, "")
    .replace(/<meta\s+data-rh="true"\s+name="description"[^>]*>/, "")
    // Functions, because a text with $' or $& in it would otherwise be read as a pattern.
    .replace("</head>", () => `    ${head({ title, description, url, jsonLd, image })}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      () => `<div id="root"><main class="px-4 py-5 sm:px-6 lg:px-8"><div class="prose-tool mx-auto w-full max-w-6xl">${body}<nav aria-label="Tools">${path === "/" ? toolsNav(true) + categoryNav : path === "/tools" ? toolsNav(false) : categoryNav}</nav></div></main></div>`
    );
  if (!html.includes(`<title data-rh="true">${esc(title)}</title>`)) throw new Error(`prerender: head not injected for ${path}`);
  return html;
};

// Unknown URLs: Cloudflare serves this (not_found_handling: 404-page) with a real 404
// status. It is the bare app shell, so React still renders the NotFound page.
writeFileSync(
  join(root, "dist/404.html"),
  template
    .replace(/<title[^>]*>[^<]*<\/title>/, '<title data-rh="true">Page not found | XUtil</title>')
    .replace("</head>", '    <meta data-rh="true" name="robots" content="noindex">\n  </head>')
);

// The saved tools of one browser: also the bare shell, but a page that exists.
mkdirSync(join(root, "dist/saved"), { recursive: true });
writeFileSync(
  join(root, "dist/saved/index.html"),
  template
    .replace(/<title[^>]*>[^<]*<\/title>/, '<title data-rh="true">Saved tools | XUtil</title>')
    .replace("</head>", '    <meta data-rh="true" name="robots" content="noindex">\n  </head>')
);

// Home. Mirrors the JSON-LD in Home.tsx; the copy is shared through src/data/site.ts.
const { homeTitle, homeDescription, homeHeading, homeIntro, homeJsonLd, homeAbout, homeFaq, allToolsTitle, allToolsDescription, allToolsJsonLd } = await importTs("src/data/site.ts");
writeFileSync(
  join(root, "dist/index.html"),
  page({
    title: homeTitle,
    description: homeDescription,
    path: "/",
    jsonLd: homeJsonLd,
    body: `<h1>${esc(homeHeading(tools.length))}</h1><p>${esc(homeIntro)}</p>${homeAbout}<section><h2>Frequently asked questions</h2><dl>${homeFaq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
  })
);

// Every tool by name. Mirrors AllTools.tsx.
mkdirSync(join(root, "dist/tools"), { recursive: true });
writeFileSync(
  join(root, "dist/tools/index.html"),
  page({
    title: allToolsTitle,
    description: allToolsDescription,
    path: "/tools",
    jsonLd: allToolsJsonLd(tools),
    body: `<h1>All ${tools.length.toLocaleString("en-GB")} tools</h1><p>${esc(allToolsDescription)}</p>`,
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
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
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
        ...groups[c.id].map(([title, list]) => `<h2>${esc(title)}</h2><ul>${list.split(" ").map((s) => `<li><a href="/${s}">${esc(bySlug[s].name)}</a>: ${esc(bySlug[s].blurb)}</li>`).join("")}</ul>`),
        marked.parse(rest.join("\n\n"), { async: false, gfm: true }),
        `<section><h2>Frequently asked questions</h2><dl>${content.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
      ].join(""),
    })
  );
}

// Cross-category links. Mirrors ToolPage.tsx; a typo in a group id fails the build.
const { relatedGroups, crossRelated } = await importTs("src/data/related.ts");
const toolByIdMap = Object.fromEntries(tools.map((t) => [t.id, t]));
for (const id of relatedGroups.flat()) if (!toolByIdMap[id]) throw new Error(`prerender: src/data/related.ts names unknown tool "${id}"`);
const linkList = (label, items) =>
  items.length ? `<nav aria-label="${esc(label)}"><h2>${esc(label)}</h2><ul>${items.map((t) => `<li><a href="/${t.slug}">${esc(t.name)}</a></li>`).join("")}</ul></nav>` : "";

// Guides and their index. Mirrors GuidePage.tsx.
const guideIndexDescription = "Short how-to guides for everyday tasks, from merging PDFs to checking a certificate, each with a browser tool that does it without an upload.";
mkdirSync(join(root, "dist/guides"), { recursive: true });
writeFileSync(
  join(root, "dist/guides/index.html"),
  page({
    title: "How-To Guides for PDFs, Photos, Data and Code | XUtil",
    description: guideIndexDescription,
    path: "/guides",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Guides",
        url: `${SITE_URL}/guides`,
        description: guideIndexDescription,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: guides.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: `${SITE_URL}/guides/${g.slug}` })),
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/guides` },
        ],
      },
    ],
    body: `<h1>Guides</h1><p>${esc(guideIndexDescription)}</p><ul>${guides.map((g) => `<li><a href="/guides/${g.slug}">${esc(g.title)}</a>: ${esc(g.description)}</li>`).join("")}</ul>`,
  })
);
for (const g of guides) {
  const tool = toolByIdMap[g.tool];
  if (!tool) throw new Error(`prerender: guide ${g.slug} points at unknown tool "${g.tool}"`);
  for (const [, link] of g.body.matchAll(/\]\(\/([^)#?]*)\)/g)) {
    if (!tools.some((t) => t.slug === link) && !categories.some((c) => c.slug === link) && !guides.some((x) => `guides/${x.slug}` === link))
      throw new Error(`prerender: guide ${g.slug} links to unknown page /${link}`);
  }
  const path = `/guides/${g.slug}`;
  const url = `${SITE_URL}${path}`;
  const related = (g.related ?? []).map((id) => toolByIdMap[id]).filter(Boolean);
  mkdirSync(join(root, "dist", "guides", g.slug), { recursive: true });
  writeFileSync(
    join(root, "dist", "guides", g.slug, "index.html"),
    page({
      title: g.seo,
      description: g.description,
      path,
      image: `/og/${tool.slug}.jpg`,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, url, mainEntityOfPage: url, datePublished: g.published, dateModified: g.updated, image: `${SITE_URL}/og/${tool.slug}.jpg`, author: ORG, publisher: ORG },
        { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/guides` },
          { "@type": "ListItem", position: 3, name: g.title, item: url },
        ] },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: g.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
      body: [
        `<h1>${esc(g.title)}</h1><p>${esc(g.description)}</p><p>Updated ${g.updated}. Tool: <a href="/${tool.slug}">${esc(tool.name)}</a></p>`,
        marked.parse(g.body, { async: false, gfm: true }),
        linkList("Tools for this", [tool, ...related]),
        `<section><h2>Frequently asked questions</h2><dl>${g.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl></section>`,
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
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      browserRequirements: "Runs entirely in the browser; no data is uploaded.",
      publisher: ORG,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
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
    ...guides.filter((g) => g.tool === tool.id).map((g) => `<p>Guide: <a href="/guides/${g.slug}">${esc(g.title)}</a></p>`),
    linkList("Often used with", crossRelated(tool.id, (id) => toolByIdMap[id]?.category).map((id) => toolByIdMap[id])),
    linkList(`More in ${category?.title ?? ""}`, related),
    seo ? `<section><h2>About ${esc(tool.name)}</h2>${marked.parse(seo.body, { async: false, gfm: true })}</section>` : "",
    seo?.faq?.length
      ? `<section><h2>Frequently asked questions</h2><dl>${seo.faq
          .map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`)
          .join("")}</dl></section>`
      : "",
  ].join("");

  mkdirSync(join(root, "dist", tool.slug), { recursive: true });
  // Per-tool card from `npm run og-cards`. ToolPage.tsx always points og:image
  // at it, so a missing card is a broken link-preview image on the live page.
  const image = `/og/${tool.slug}.jpg`;
  if (!existsSync(join(root, "public", image))) throw new Error(`prerender: no social card for ${tool.slug}; run npm run og-cards and commit public${image}`);
  writeFileSync(join(root, "dist", tool.slug, "index.html"), page({ title, description, path, jsonLd, body, image }));
}

console.log(`prerender: ${tools.length + categories.length + guides.length + 4} pages written`);
