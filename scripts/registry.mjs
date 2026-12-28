// Reads the tool registry and the explainers without a bundler, for the build
// scripts that emit sitemap.xml, llms.txt and the prerendered pages.
import { build } from "esbuild";
import ts from "typescript";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { esbuildPlugin, localeOf, localize } from "./i18n.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SITE_URL = "https://xutil.in";
/** The language everything below is read in; scripts/build.mjs sets it. */
export const LANG = process.env.XUTIL_LANG ?? "en";
export const { tag: TAG, prefix: PREFIX } = localeOf(LANG);

/** Imports a src/ TypeScript module that has only type imports. */
export const importTs = async (file) => {
  const src = localize(readFileSync(join(root, file), "utf8"), join(root, file), LANG).replace(/^import type.*\n/gm, "");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
};

const loadModule = async (file) => {
  const src = localize(readFileSync(file, "utf8"), file, LANG).replace(/^import type.*\n/m, "");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return Object.values(await import("data:text/javascript," + encodeURIComponent(js)))[0];
};

// Bundled with esbuild, so these modules may import each other. Dynamic imports
// (each tool's `load`) stay unresolved: they are only read for their path.
export const bundleTs = async (file) => {
  const out = join(root, "node_modules/.cache/xutil", file.replace(/[\\/]/g, "_").replace(/\.tsx?$/, `.${process.pid}.mjs`));
  await build({
    entryPoints: [join(root, file)],
    outfile: out,
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "external",
    jsx: "automatic",
    logLevel: "error",
    plugins: [esbuildPlugin(LANG), { name: "lazy", setup: (b) => b.onResolve({ filter: /.*/ }, (a) => (a.kind === "dynamic-import" ? { path: a.path, external: true } : undefined)) }],
  });
  try {
    return await import(`${pathToFileURL(out)}?v=${Date.now()}`);
  } finally {
    // Named after the process, so checks can run side by side.
    rmSync(out, { force: true });
  }
};

const registry = await bundleTs("src/data/tools.ts");

export const categories = registry.categories;
export const tools = registry.tools.map((t) => ({
  ...t,
  spec: Boolean(t.file),
  file: t.file ?? join("src/data", t.load.toString().match(/import\(['"]([^'"]+)/)[1] + ".tsx"),
}));
export const neighbours = (tool) => registry.neighbours(registry.toolById.get(tool.id));

/** Every tool in src/specs, by slug. */
export const loadSpecs = async () => {
  const files = [...new Set(tools.filter((t) => t.spec).map((t) => t.file))];
  return Object.assign({}, ...(await Promise.all(files.map(async (f) => (await bundleTs(f)).default))));
};

// A slug that equals another tool's old id would shadow that id's redirect.
const paths = [...tools.map((t) => t.slug), ...categories.map((c) => c.slug)];
const clash = paths.find((p, i) => paths.indexOf(p) !== i || tools.some((t) => t.id === p && t.slug !== p));
if (clash) throw new Error(`registry: "${clash}" is used by more than one route`);

/** `{ [seoKey]: { seo, body, faq } }` across every file in src/data/seo. */
export const loadSeo = async () => {
  const dir = join(root, "src/data/seo");
  const all = {};
  for (const f of readdirSync(dir).filter((f) => f !== "types.ts")) Object.assign(all, await loadModule(join(dir, f)));
  const { explain } = await bundleTs("src/specs/engine.ts");
  const specs = await loadSpecs();
  for (const t of tools) if (t.spec && specs[t.slug]) all[t.slug] = explain(t.name, specs[t.slug]);
  return all;
};
