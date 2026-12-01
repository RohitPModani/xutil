// Reads the tool registry and the explainers without a bundler, for the build
// scripts that emit sitemap.xml, llms.txt and the prerendered pages.
import ts from "typescript";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SITE_URL = "https://xutil.in";

/** Imports a src/ TypeScript module that has only type imports. */
export const importTs = async (file) => {
  const src = readFileSync(join(root, file), "utf8").replace(/^import type.*\n/gm, "");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
};

const loadModule = async (file) => {
  const src = readFileSync(file, "utf8").replace(/^import type.*\n/m, "");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return Object.values(await import("data:text/javascript," + encodeURIComponent(js)))[0];
};

// tools.ts only has type imports, and `load` is never called here, so it
// evaluates as plain data. New registry fields need no change in this file.
const registry = await import(
  "data:text/javascript," +
    encodeURIComponent(
      ts.transpileModule(readFileSync(join(root, "src/data/tools.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
    )
);

export const categories = registry.categories;
export const tools = registry.tools.map((t) => ({
  ...t,
  file: join("src/data", t.load.toString().match(/import\(['"]([^'"]+)/)[1] + ".tsx"),
}));

// A slug that equals another tool's old id would shadow that id's redirect.
const paths = [...tools.map((t) => t.slug), ...categories.map((c) => c.slug)];
const clash = paths.find((p, i) => paths.indexOf(p) !== i || tools.some((t) => t.id === p && t.slug !== p));
if (clash) throw new Error(`registry: "${clash}" is used by more than one route`);

/** `{ [seoKey]: { seo, body, faq } }` across every file in src/data/seo. */
export const loadSeo = async () => {
  const dir = join(root, "src/data/seo");
  const all = {};
  for (const f of readdirSync(dir).filter((f) => f !== "types.ts")) Object.assign(all, await loadModule(join(dir, f)));
  return all;
};
