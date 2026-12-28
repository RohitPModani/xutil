// The translated site against the English one:
//  1. every translation keeps its placeholders, plural forms and table shape;
//  2. no word is translated in a file that also compares it with ===;
//  3. every tool in src/specs has the same fields, option values and defaults in
//     each language, and gives the same figures for the same input;
//  4. the search box understands questions and finds tools in each language.
// Strings without a translation stay English and are only counted.
//
//   node scripts/check-i18n.mjs [language codes]
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { LOCALES, byRule, extract, faultOf, hash, loadLocale } from "./i18n.mjs";

const root = join(import.meta.dirname, "..");
const codes = LOCALES.map((l) => l.code);
const OUT = process.env.I18N_OUT;

/* ---- One language: run every tool and write down what came out ------------------- */

if (OUT) {
  // The same moment and the same luck for every language.
  const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);
  const RealDate = Date;
  globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647);
  Math.random = () => next() / 2147483647;
  crypto.getRandomValues = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = next() >> 8; return a; };
  crypto.randomUUID = () => "00000000-0000-4000-8000-000000000000";

  const { bundleTs, loadSpecs, tools, LANG } = await import("./registry.mjs");
  const { readFields, defaults, cellCopy } = await bundleTs("src/specs/engine.ts");
  const specs = await loadSpecs();
  const cases = {};
  for (const f of readdirSync(join(root, "scripts/spec-cases"))) for (const [slug, list] of Object.entries((await import(`./spec-cases/${f}`)).default)) (cases[slug] ??= []).push(...list.map(([over]) => over));
  const figures = (s) => (String(s ?? "").replace(/(?<=\d)[.,\s](?=\d{3}(?!\d))/g, "").match(/\d+/g) ?? []).join(" ");
  const first = LANG === "en" ? {} : JSON.parse(readFileSync(join(OUT, "en.json"), "utf8")).done;
  const done = {};
  for (const t of tools) {
    const spec = specs[t.slug];
    if (!spec) continue;
    const options = Object.fromEntries((spec.fields ?? []).filter((f) => f.options).map((f) => [f.k, f.options.map(([v]) => v)]));
    // A bare option is its own value and is translated, so the default is compared by its place in the list.
    const fields = (spec.fields ?? []).map((f) => [f.k, f.type, options[f.k] ? `option ${f.value === undefined ? 0 : options[f.k].indexOf(f.value)} of ${f.options.length}` : f.type === "text" ? figures(f.value) : (f.value ?? "")].join(" · "));
    const runs = [];
    if (!spec.view && !spec.files) for (const [over, nth] of [...[{}, ...(cases[t.slug] ?? [])].slice(0, 12).map((o) => [o]), ...Object.entries(options).flatMap(([k, list]) => list.slice(0, 40).map((_, i) => [{}, [k, i]]))]) {
      seed = 1;
      const raw = defaults(spec);
      // Translated examples differ from the English ones, so both get plain input.
      for (const f of spec.fields) if (f.type === "area" && f.sample) raw[f.k] = f.sample;
      for (const [k, v] of Object.entries(over)) raw[k] = v === true ? "1" : v === false ? "" : (options[k]?.[first[t.slug]?.options[k]?.indexOf(String(v))] ?? String(v));
      // Every choice of every list once: its code may be looked up in a table of translated names.
      if (nth) raw[nth[0]] = options[nth[0]][nth[1]];
      const { vals } = readFields(spec, raw);
      if (!vals) { runs.push(["blank"]); continue; }
      try {
        const out = await spec.run(vals);
        const rows = (out.rows ?? []).map(([, v]) => figures(cellCopy(v)));
        if (spec.lead && !out.rows?.some(([l]) => l === spec.lead)) runs.push(["no lead row"]);
        runs.push(["ok", ...rows, `table ${out.table ? `${out.table.head.length} × ${out.table.rows.length}` : "none"}`, ...(out.table?.rows ?? []).slice(0, 60).map((r) => r.map((c) => figures(cellCopy(c))).join(",")), `text ${figures(out.text).slice(0, 4000)}`]);
      } catch (e) { runs.push([e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError ? `crash: ${e.message}` : "refused"]); }
    }
    done[t.slug] = { fields, options, runs };
  }

  const box = {};
  if (LANG !== "en") {
    const { ask, learn } = await bundleTs("src/data/ask.ts");
    learn(JSON.parse(readFileSync(join(root, "src/data/asks", `${LANG}.json`), "utf8")));
    const { answer } = await bundleTs("src/utils/answer.ts");
    const cases = JSON.parse(readFileSync(join(root, "scripts/i18n-cases.json"), "utf8"))[LANG];
    box.say = Object.entries(cases.say).flatMap(([q, want]) => { const got = answer(q, new Date(2026, 11, 28, 12, 0)); return got && figures(got.copy ?? got.value).replaceAll(" ", "").startsWith(want) ? [] : [`“${q}” gives ${got ? `${got.label} = ${got.value}` : "nothing"}, want ${want}`]; });
    box.find = Object.entries(cases.find).flatMap(([q, slug]) => { const at = ask(q).tools.findIndex((t) => t.slug === slug) + 1; return ask(q).loose || ask(q).unsure ? [`“${q}” finds ${slug}, yet the box says no tool does this`] : at && at < 4 ? [] : [`“${q}” does not find ${slug}: first are ${ask(q).tools.slice(0, 3).map((t) => t.slug).join(", ")}`]; });
    const { readNumber } = await bundleTs("src/utils/numberInput.ts");
    const comma = !["zh", "ja"].includes(LANG);
    box.numbers = Object.entries({ "1.5": 1.5, "6.125": 6.125, "0.250": 0.25, ...(comma ? { "1,5": 1.5, "1.234,5": 1234.5, "1 234,5": 1234.5, "250.000": 250000, "1.234.567": 1234567, "250 000": 250000, "-1 000": -1000 } : { "250.000": 250 }) }).flatMap(([s, n]) => (readNumber(s).n === n ? [] : [`“${s}” is read as ${readNumber(s).n}, want ${n}`]));
    const bmi = specs["bmi-calculator"].run(readFields(specs["bmi-calculator"], defaults(specs["bmi-calculator"])).vals).rows[2][1].show;
    box.commas = (comma ? /\d,\d \p{L}+ \d+,\d kg/u : /\d\.\d.*\d\.\d/).test(bmi) ? [] : [`the healthy weight reads “${bmi}”`];
    const { prefill } = await bundleTs("src/specs/prefill.ts");
    box.fill = Object.entries(cases.fill).flatMap(([q, [slug, want]]) => { const got = prefill(specs[slug], q); const values = specs[slug].fields.slice(0, want.split(" ").length).map((f) => got?.[f.k]).join(" "); return values === want ? [] : [`“${q}” fills ${slug} with ${got ? values : "nothing"}, want ${want}`]; });
    box.names = tools.filter((t) => { const got = ask(t.name).tools.slice(0, 5); return !got.some((g) => g.slug === t.slug); }).map((t) => `“${t.name}” does not find ${t.slug}`);
  }
  writeFileSync(join(OUT, `${LANG}.json`), JSON.stringify({ done, box }));
  process.exit(0);
}

/* ---- All languages --------------------------------------------------------------- */

let bad = 0;
const fail = (lang, list) => { bad += list.length; for (const m of list.slice(0, 15)) console.log(`FAIL ${lang}: ${m}`); if (list.length > 15) console.log(`FAIL ${lang}: and ${list.length - 15} more`); };
const asked = process.argv.slice(2);
const langs = codes.filter((c) => c !== "en" && (!asked.length || asked.includes(c)));

const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) && !e.name.endsWith(".d.ts") ? [`${dir}/${e.name}`] : []));
const keep = loadLocale("keep");
const texts = [];
/** Values that only look like the label: names of keys, algorithms, `typeof`. */
const SAME = new Set(["Tab", "Escape", "scrypt", "JSON", "number", "cm", "None"]);
/** Read by hand: the word on screen and the state of the same name are different literals. */
const APART = { "src/live/device.tsx": ["on", "none", "no"], "src/pages/Encode-Decode/HashGenerator.tsx": ["HEX"] };
const compared = [];
for (const file of walk("src")) {
  const code = readFileSync(join(root, file), "utf8");
  const read = new Set(keep.text?.[file] ?? []);
  const own = extract(code, file).map((x) => ({ ...x, file, id: hash(x.en) })).filter((x) => byRule(file, x.sink, x.en) ?? read.has(x.id));
  texts.push(...own);
  const shown = new Set(own.filter((x) => !/^(jsx|attr:|new:Error|prop:(q|a|notes|blurb))/.test(x.sink)).map((x) => x.en));
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isStringLiteralLike(n) && shown.has(n.text) && !SAME.has(n.text) && !APART[file]?.includes(n.text) && (ts.isCaseClause(n.parent) || (ts.isBinaryExpression(n.parent) && /^[!=]==?$/.test(n.parent.operatorToken.getText())))) compared.push(`${file}:${sf.getLineAndCharacterOfPosition(n.pos).line + 1} compares “${n.text}”, which is also shown and translated`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
fail("source", compared);

for (const lang of langs) {
  const own = loadLocale(lang);
  const wrong = [];
  let missing = 0;
  for (const x of texts) {
    const to = own[x.file]?.[x.id];
    if (to === undefined) { missing++; continue; }
    const why = faultOf(x.en, to, x.sink, lang);
    if (why) wrong.push(`${x.file} “${x.en.slice(0, 50)}”: ${why}`);
  }
  fail(lang, wrong);
  if (missing) console.log(`${lang}: ${missing} of ${texts.length} strings have no translation yet and stay English`);
}

const out = mkdtempSync(join(tmpdir(), "xutil-i18n-"));
const queue = ["en"];
const work = () => Promise.all(Array.from({ length: Math.max(1, Math.min(5, availableParallelism() - 3)) }, async () => {
  while (queue.length) {
    const lang = queue.shift();
    const code = await new Promise((done) => spawn(process.execPath, [import.meta.filename], { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, XUTIL_LANG: lang, I18N_OUT: out, TZ: "Europe/London" } }).on("close", done));
    if (code) fail(lang, ["the run stopped"]);
  }
}));
await work();
queue.push(...langs);
await work();
const result = (lang) => JSON.parse(readFileSync(join(out, `${lang}.json`), "utf8"));
const en = result("en");
/** These take a word in the visitor's language, draw it on a canvas, which Node has not, or (the last) are tried with keys made afresh on each run. */
const OWN_WORDS = new Set(["periodic-table-lookup", "electron-configuration-calculator", "invoice-generator", "language-codes", "linux-command-cheat-sheet", "git-cheat-sheet", "vim-cheat-sheet", "pem-to-jwk-converter"]);
/** Chinese and Japanese order a sentence differently and write "December" and "one" with digits, and a billion as 10 億: every English figure has to be there. */
const holds = (en, to) => { const list = (s) => String(s).split(/[\s,]+/).filter(Boolean); const left = list(to); return list(en).every((w) => { const i = left.findIndex((x) => x === w || (w.length === 1 && x.startsWith(w) && /^.0+$/.test(x))); if (i < 0) return false; left.splice(i, 1); return true; }); };
let runs = 0;
for (const lang of langs) {
  const { done, box } = result(lang);
  const off = [];
  for (const [slug, a] of Object.entries(en.done)) {
    const b = done[slug];
    const f = a.fields.findIndex((x, i) => x !== b.fields[i]);
    if (f >= 0) off.push(`${slug}: field ${a.fields[f].slice(0, 90)} / ${b.fields[f]?.slice(0, 90)}`);
    a.runs.forEach((x, i) => {
      runs++;
      const at = x.findIndex((v, k) => v !== b.runs[i]?.[k] && !(/zh|ja/.test(lang) && b.runs[i]?.[k] !== undefined && holds(v, b.runs[i][k])));
      if (at >= 0 && !(OWN_WORDS.has(slug))) off.push(`${slug} run ${i}: ${String(x[at]).slice(0, 70)} / ${String(b.runs[i]?.[at]).slice(0, 70)}`);
    });
  }
  fail(lang, off);
  for (const list of Object.values(box)) fail(lang, list);
}
rmSync(out, { recursive: true, force: true });
console.log(bad ? `${bad} problem(s)` : `translations OK: ${langs.join(", ")}, ${texts.length} strings and ${runs} runs each compared with English`);
process.exit(bad ? 1 : 0);
