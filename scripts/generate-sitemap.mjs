// Generates public/sitemap.xml and public/llms.txt from the tool registry, so
// neither can drift out of sync with the actual routes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { SITE_URL, categories, importTs, loadSeo, root, tools } from "./registry.mjs";

const { guides } = await importTs("src/data/guides.ts");

const today = new Date().toISOString().split("T")[0];

// Last commit that touched a file, so lastmod means something to crawlers
// instead of being the build date on every URL.
const lastmod = (...files) => {
  try {
    return execSync(`git log -1 --format=%cs -- ${files.map((f) => JSON.stringify(f)).join(" ")}`, { cwd: root, encoding: "utf8" }).trim() || today;
  } catch {
    return today;
  }
};

const entry = (loc, date, priority) =>
  `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${date}</lastmod>\n    <priority>${priority}</priority>\n  </url>`;

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  entry(`${SITE_URL}/`, lastmod("src/data/tools.ts", "src/pages/Home.tsx"), "1.0"),
  ...categories.map((c) => entry(`${SITE_URL}/${c.slug}`, lastmod("src/data/tools.ts", "src/data/seo/categories.ts"), "0.9")),
  ...(guides.length ? [entry(`${SITE_URL}/guides`, lastmod("src/data/guides.ts"), "0.7")] : []),
  ...guides.map((g) => entry(`${SITE_URL}/guides/${g.slug}`, g.updated, "0.7")),
  ...tools.map((t) => entry(`${SITE_URL}/${t.slug}`, lastmod(t.file, "src/data/seo"), "0.8")),
  "</urlset>",
].join("\n");

writeFileSync(join(root, "public/sitemap.xml"), xml + "\n");
console.log(`sitemap.xml: ${tools.length + categories.length + 1 + (guides.length ? guides.length + 1 : 0)} URLs written`);

// vercel.json: 308 every pre-slug URL (/jwt) to its slug (/jwt-decoder), so
// old links and rankings carry over. Only the `redirects` key is rewritten.
// ponytail: derived from `id`, so renaming a slug again drops the redirect
// from the previous slug; add a `was: []` list per tool if that ever happens.
const vercelPath = join(root, "vercel.json");
const vercel = JSON.parse(readFileSync(vercelPath, "utf8"));
vercel.redirects = tools
  .filter((t) => t.id !== t.slug)
  .map((t) => ({ source: `/${t.id}`, destination: `/${t.slug}`, permanent: true }));
// One redirect per line, so the file stays readable and diffs stay small.
writeFileSync(vercelPath, JSON.stringify(vercel, null, 2).replace(/\{\s+("source": [^}]+?)\s+\}/g, (_, r) => `{ ${r.replace(/\s+/g, " ")} }`) + "\n");

// llms.txt (https://llmstxt.org): a plain index AI crawlers can read in one
// request, one line per tool with what it does.
const llms = [
  "# XUtil",
  "",
  `> ${tools.length} free developer tools that run entirely in the browser: encoders, decoders, converters, generators, formatters and image utilities. No ads, no accounts, no data leaves the page.`,
  "",
  "Every tool is a single page. Paste or type on the left, the result appears on the right as you type, and every result has a Copy button. Each page ends with an explainer and FAQ about the format or conversion it handles.",
  "",
  `XUtil fits when someone needs to decode, convert, format or generate something once without installing anything, and in particular when the input is sensitive (tokens, passwords, keys, production data): processing happens client-side, the source is public, and the site works offline once loaded. Each tool has its own URL, listed below, that can be linked directly.`,
  "",
  `- [Full documentation](${SITE_URL}/llms-full.txt): every tool's explainer and FAQ in one Markdown file.`,
  "",
  ...categories.flatMap((c) => [
    `## ${c.title}`,
    "",
    ...tools.filter((t) => t.category === c.id).map((t) => `- [${t.name}](${SITE_URL}/${t.slug}): ${t.blurb}`),
    "",
  ]),
  ...(guides.length
    ? ["## Guides", "", ...guides.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.description}`), ""]
    : []),
  "## Optional",
  "",
  `- [Source on GitHub](https://github.com/RohitPModani/xutil): the full source code (React + TypeScript).`,
  "",
].join("\n");

writeFileSync(join(root, "public/llms.txt"), llms);
console.log(`llms.txt: ${tools.length} tools listed`);

// llms-full.txt: the explainer and FAQ of every tool, so an assistant can
// answer "what does X do / is it safe to paste Y" from one fetch.
const seo = await loadSeo();
const full = [
  "# XUtil: full tool documentation",
  "",
  `> ${tools.length} free developer tools that run entirely in the browser. Index: ${SITE_URL}/llms.txt`,
  "",
  ...tools.flatMap((t) => {
    const e = seo[t.seo];
    return [
      `# ${t.name}`,
      "",
      `URL: ${SITE_URL}/${t.slug}`,
      "",
      e ? e.body.trim() : t.blurb,
      "",
      ...(e?.faq?.length ? ["## FAQ", "", ...e.faq.flatMap((f) => [`**${f.q}**`, "", f.a, ""])] : []),
    ];
  }),
].join("\n");

writeFileSync(join(root, "public/llms-full.txt"), full);

// README: the tool list between the markers, so GitHub always shows every
// tool with a link to its page.
const readmePath = join(root, "README.md");
const readme = readFileSync(readmePath, "utf8");
const toolList = [
  `${tools.length} tools in ${categories.length} categories. Each links to its page on [xutil.in](${SITE_URL}).`,
  "",
  ...categories.flatMap((c) => [
    `### [${c.title}](${SITE_URL}/${c.slug})`,
    "",
    ...tools.filter((t) => t.category === c.id).map((t) => `- [${t.name}](${SITE_URL}/${t.slug}): ${t.blurb}`),
    "",
  ]),
].join("\n");
const marked = readme.replace(/(<!-- tools:start -->\n)[\s\S]*?(<!-- tools:end -->)/, `$1${toolList}$2`);
if (marked === readme && !readme.includes(toolList)) throw new Error("README.md is missing the <!-- tools:start --> / <!-- tools:end --> markers.");
writeFileSync(readmePath, marked);
console.log(`README.md: ${tools.length} tools listed`);
console.log(`llms-full.txt: ${(full.length / 1024).toFixed(0)} KB written`);
