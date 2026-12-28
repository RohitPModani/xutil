// Writes the searches people type for each tool to src/data/asks/<lang>.json, by
// asking the Claude CLI (`claude auth login` first). The search box reads them
// phrase by phrase (src/data/search.ts): "who goes first" finds the Coin Flipper,
// which has neither word. Each language is written in that language, not
// translated. A tool that has its phrases is left alone, so it is safe to stop
// and run again, and a phrase can be corrected or removed by hand.
//
//   npm run asks              every language
//   npm run asks -- de ja     only these
//   npm run asks -- --dry     count what is missing
//   npm run asks -- en --only=coin-flipper,dice-roller    write these again
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { askClaude, halted, pool, stopOn, usage } from "./claude.mjs";
import { LOCALES } from "./i18n.mjs";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");

// The registry is read in one language a process.
if (!process.env.ASKS_LANG) {
  const wanted = args.filter((a) => !a.startsWith("--"));
  for (const l of LOCALES.filter((l) => !wanted.length || wanted.includes(l.code))) {
    const r = spawnSync(process.execPath, [import.meta.filename, ...args], { stdio: "inherit", env: { ...process.env, XUTIL_LANG: l.code, ASKS_LANG: l.code } });
    if (r.status) process.exit(r.status);
  }
  process.exit(0);
}

const { LANG, bundleTs, root, tools } = await import("./registry.mjs");
const { terms } = await bundleTs("src/data/search.ts");
const language = LOCALES.find((l) => l.code === LANG);
const file = join(root, "src/data/asks", `${LANG}.json`);
const have = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const todo = tools.filter((t) => (only ? only.includes(t.slug) : !have[t.slug]));
if (dry || !todo.length) {
  console.log(`${LANG}: ${todo.length} of ${tools.length} tools to write for`);
  process.exit(0);
}

// One tool a line, sorted, so a change to one tool is a one-line diff.
const save = () => {
  writeFileSync(`${file}.tmp`, `{\n${Object.keys(have).filter((s) => tools.some((t) => t.slug === s)).sort().map((s) => `${JSON.stringify(s)}: ${JSON.stringify(have[s])}`).join(",\n")}\n}\n`);
  renameSync(`${file}.tmp`, file);
};

const system = `You write the searches people type into the search box of XUtil, a site of small tools that run in the browser: converters, calculators, generators, file, image, text and developer tools.

For each tool you are given its name, what it does, and the search words it already has. Write the searches that should find it and that those words would miss.

Rules:
- Write in ${language.name}${LANG === "en" ? ", with British and American words where they differ" : `, as people who speak it type into a search box. These are not translations from English: use the words and turns of phrase that are usual in ${language.name}`}.
- About 15 searches a tool, fewer for a narrow tool. Never pad: a search nobody would type is worse than none.
- Each is short: 1 to 4 words, lower case, no punctuation, the way people type and not the way they write.
- Each says it in other words than the tool's own: the job somebody wants done ("who goes first" for a coin flipper), the heart of a question ("how long to charge ev"), another name for the thing, the occasion that calls for it ("split the dinner bill"), an everyday abbreviation, the verb where the name has the noun.
- Each must hold at least one word that is in neither the name nor the search words given.
- Only what this tool really does, going by what is said of it, and nothing it only half does.
- Every tool of the site is named at the end. Leave to each what is its own: no search here for a job that another tool is named for.
- No filler (online, free, tool, app, best, website, simple), no brand or product names, no misspellings, and no two searches that differ only in the order of their words.

Answer with JSON only: an object from each tool's slug to the array of its searches.

Every tool of the site: ${tools.map((t) => t.name).join("; ")}.`;

/** A phrase is kept when it brings a word the tool does not already have, once. */
const keep = (t, list) => {
  const own = new Set(terms(`${t.name} ${t.slug.replace(/-/g, " ")} ${t.keywords ?? ""} ${t.in ?? ""} ${t.out} ${t.blurb}`));
  const seen = new Set();
  return list.filter((p) => typeof p === "string").map((p) => p.trim().toLowerCase().replace(/\s+/g, " ")).filter((p) => {
    const all = [...new Set(terms(p))].sort();
    if (!all.length || all.length > 7 || p.length > 60 || seen.has(all.join(" ")) || all.every((w) => own.has(w))) return false;
    return seen.add(all.join(" "));
  }).slice(0, 30);
};

const run = async (list) => {
  let r;
  try {
    r = await askClaude(system, JSON.stringify(list.map((t) => ({ slug: t.slug, name: t.name, does: t.blurb, has: t.keywords ?? "" }))));
  } catch (e) {
    stopOn(e);
    if (halted()) return;
    // Cut off or malformed: halves are more likely to fit.
    if (list.length > 1) { const mid = list.length >> 1; await run(list.slice(0, mid)); return run(list.slice(mid)); }
    return console.error(`${LANG} ${list[0].slug}: ${e.message}`);
  }
  for (const t of list) if (Array.isArray(r[t.slug])) have[t.slug] = keep(t, r[t.slug]);
  save();
};

const parts = Array.from({ length: Math.ceil(todo.length / 30) }, (_, i) => todo.slice(i * 30, i * 30 + 30));
let done = 0;
await pool(parts.map((list) => async () => {
  await run(list);
  if (++done % 5 === 0 || done === parts.length) console.log(`${new Date().toTimeString().slice(0, 8)} ${LANG}: ${done}/${parts.length} batches, ${usage.output.toLocaleString("en-GB")} output tokens so far`);
}));
const left = tools.filter((t) => !have[t.slug]).length;
console.log(`${LANG}: ${tools.length - left} of ${tools.length} tools have their searches${left ? `; run again for the other ${left}` : ""}. ${usage.calls} calls, ${usage.input.toLocaleString("en-GB")} input and ${usage.output.toLocaleString("en-GB")} output tokens`);
