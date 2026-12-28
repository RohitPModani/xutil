// Builds the site once per language and lays the results over each other:
// English in dist/, Spanish in dist/es/ and so on, with one shared dist/assets/.
// File names in assets/ are content hashes, so a chunk without any text (a PDF
// or diagram library) is stored once for all languages.
//
//   npm run build              every language
//   XUTIL_LANGS=en,de npm run build
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { availableParallelism, totalmem } from "node:os";
import { join } from "node:path";
import { LOCALES } from "./i18n.mjs";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const only = process.env.XUTIL_LANGS?.split(",");
const langs = LOCALES.map((l) => l.code).filter((c) => c === "en" || !only || only.includes(c));
// Each Vite build takes about two cores and up to 2 GB.
const jobs = Math.max(1, Math.min(5, Math.floor(availableParallelism() / 2), Math.floor(totalmem() / 3e9)));

const run = (cmd, args, lang) =>
  new Promise((done, fail) =>
    execFile(process.execPath, [cmd, ...args], { cwd: root, env: { ...process.env, XUTIL_LANG: lang }, maxBuffer: 1e8 }, (e, out, err) => (e ? fail(new Error(`${lang}: ${cmd}\n${out}${err}`)) : done(out)))
  );
const each = async (list, job) => {
  const queue = [...list];
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await job(queue.shift()); }));
};

const parts = join(root, "node_modules/.cache/xutil/dist");
rmSync(parts, { recursive: true, force: true });
rmSync(dist, { recursive: true, force: true });
await each(langs, async (lang) => {
  const out = join(parts, lang);
  await run("node_modules/vite/bin/vite.js", ["build", "--outDir", out, "--emptyOutDir", "--logLevel", "warn"], lang);
  console.log(`built ${lang}`);
});
renameSync(join(parts, "en"), dist);
for (const lang of langs.slice(1)) {
  const from = join(parts, lang);
  cpSync(join(from, "assets"), join(dist, "assets"), { recursive: true });
  mkdirSync(join(dist, lang), { recursive: true });
  // The service worker and the manifest, which Vite already put under their language.
  if (existsSync(join(from, lang))) cpSync(join(from, lang), join(dist, lang), { recursive: true });
  cpSync(join(from, "index.html"), join(dist, lang, "index.html"));
}
rmSync(parts, { recursive: true, force: true });
await each(langs, async (lang) => process.stdout.write(await run("scripts/prerender.mjs", [], lang)));
