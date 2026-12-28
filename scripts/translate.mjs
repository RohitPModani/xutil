// Fills locales/<lang>.json with the strings that have no translation yet, by
// asking the Claude CLI (`claude auth login` first). Safe to stop and run again:
// finished batches are kept. Hand-corrected translations are never overwritten.
//
//   npm run translate              every language
//   npm run translate -- de ja     only these
//   npm run translate -- --dry     count what is missing
//   npm run translate -- de --only=specs/finance    files whose path matches
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOCALES, byRule, extract, faultOf, formsIn, hash } from "./i18n.mjs";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const wanted = args.filter((a) => !a.startsWith("--"));
const langs = LOCALES.filter((l) => l.code !== "en" && (!wanted.length || wanted.includes(l.code)));
const MODEL = process.env.I18N_MODEL ?? "claude-sonnet-5-6";
const JOBS = Number(process.env.I18N_JOBS ?? 9);
const BATCH = 11_000;

/* ---- Which strings -------------------------------------------------------- */

const walk = (d) => readdirSync(join(root, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(root, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !f.endsWith(".d.ts") ? [p] : []; });

const read = (name, fallback) => { const f = join(root, "locales", name); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : fallback; };
const save = (name, data) => {
  const f = join(root, "locales", name);
  // One entry a line, sorted by file, so a change to one string is a one-line diff.
  const body = Object.keys(data).sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(data[k], null, 1).replace(/\n\s*/g, "\n  ").replace(/\n {2}([}\]])$/, "\n$1")}`).join(",\n");
  writeFileSync(`${f}.tmp`, `{\n${body}\n}\n`);
  renameSync(`${f}.tmp`, f);
};

/* ---- The CLI --------------------------------------------------------------- */

const usage = { calls: 0, input: 0, output: 0 };
const askClaude = (system, prompt) =>
  new Promise((done, fail) => {
    // Run outside the repository, with no tools, settings or plugins: only the text goes in.
    const p = spawn("claude", ["-p", "--model", MODEL, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--effort", "low", "--system-prompt", system, "--output-format", "json"], { cwd: tmpdir(), env: { ...process.env, MAX_THINKING_TOKENS: "0" } });
    let out = "";
    let err = "";
    const timer = setTimeout(() => p.kill(), 8 * 60_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        if (r.is_error) throw new Error(String(r.result).slice(0, 300));
        usage.calls++;
        for (const m of Object.values(r.modelUsage ?? {})) { usage.input += m.inputTokens + m.cacheReadInputTokens + m.cacheCreationInputTokens; usage.output += m.outputTokens; }
        const s = r.result;
        done(JSON.parse(s.slice(s.search(/[{[]/), Math.max(s.lastIndexOf("}"), s.lastIndexOf("]")) + 1)));
      } catch (e) {
        fail(new Error(`${e.message} ${err.slice(0, 200)}`));
      }
    });
    p.stdin.end(prompt);
  });

/** Runs the jobs `JOBS` at a time. A usage limit or a sign-out stops the rest. */
let halted = "";
async function pool(jobs) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    while (queue.length && !halted) await queue.shift()();
  }));
  if (halted) { console.error(`Stopped: ${halted}\nRun the command again to go on from here.`); process.exit(2); }
}
const stopOn = (e) => { if (/usage limit|limit reached|hit your limit|authenticate|not logged in|Invalid model|credit/i.test(e.message)) halted = e.message; };

const batches = (items, size = BATCH) => {
  const out = [];
  let left = 0;
  for (const it of items) {
    const n = it.en.length + 12;
    if (left < n || out.at(-1)?.[0].file.split("/")[1] !== it.file.split("/")[1]) { out.push([]); left = size; }
    out.at(-1).push(it);
    left -= n;
  }
  return out;
};

/* ---- 1. Text or code? ------------------------------------------------------- */

const all = walk("src").flatMap((file) => extract(readFileSync(join(root, file), "utf8"), file).map((x) => ({ ...x, file, id: hash(x.en) })));
/** Strings that stay English in every language: { file: [hash] }. `text` holds the ones read and found translatable. */
const kept = read("keep.json", {});
const seen = { keep: new Set(Object.entries(kept.keep ?? {}).flatMap(([f, l]) => l.map((h) => f + h))), text: new Set(Object.entries(kept.text ?? {}).flatMap(([f, l]) => l.map((h) => f + h))) };
const unsure = all.filter((x) => { x.rule = byRule(x.file, x.sink, x.en); return x.unsure && !seen.keep.has(x.file + x.id) && !seen.text.has(x.file + x.id); });

const SORT = `You help localize a website of 1,000 small browser tools (calculators, converters, text and developer tools). You get string literals from its TypeScript source, each with a number, its position in the code and its text. Decide which ones a visitor reads as interface text or prose, and so should be translated.

TRANSLATE: labels, headings, result names, units written as words ("days", "litres"), sentences, messages, names of things in everyday or scientific language (planets, chemical elements, foods, colours shown as labels, chart titles), category names, statuses such as "Overweight".
KEEP: anything a program reads or that is the same everywhere: code, identifiers, keys, enum values, CSS, class names, file names, MIME types, regular expressions, URLs, HTML or SVG markup, format patterns, unit symbols (kg, km/h), abbreviations and acronyms, brand and product names, programming keywords, protocol names, sample input, generated output in a formal syntax, test data, English word lists that a tool works on (number words, stop words, dictionary words, names of English months used for parsing), option values that look like identifiers.
If a word could be either, use the position: "var:rows", "prop:rows", "push" with a capitalised phrase is a label; a lowercase single word in "useState", "set", "return" is usually a code value.

Answer only with JSON: {"translate":[numbers]}.`;

if (unsure.length) {
  console.log(`${unsure.length} strings to sort into text and code`);
  if (!dry) {
    const answer = (list, yes) => { for (const x of list) (yes.has(x) ? seen.text : seen.keep).add(x.file + x.id); };
    await pool(batches(unsure.map((x) => ({ ...x, en: x.en.slice(0, 240) })), 9000).map((list) => async () => {
      for (let go = 0; go < 3; go++) {
        try {
          let file = "";
          const text = list.map((x, i) => `${x.file !== file ? `\n# ${(file = x.file)}\n` : ""}${i + 1} | ${x.unsure} | ${JSON.stringify(x.en)}`).join("\n");
          const r = await askClaude(SORT, text);
          answer(list, new Set(r.translate.map((n) => list[n - 1])));
          return;
        } catch (e) { stopOn(e); if (halted) return; console.error(`sort: ${e.message}`); }
      }
    }));
    const group = (set) => { const o = {}; for (const x of all) if (x.unsure && set.has(x.file + x.id)) (o[x.file] ??= new Set()).add(x.id); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]])); };
    save("keep.json", { keep: group(seen.keep), text: group(seen.text) });
  }
}
const only = new RegExp(args.find((a) => a.startsWith("--only="))?.slice(7) ?? "");
const items = all.filter((x) => x.rule ?? seen.text.has(x.file + x.id));
if (args.includes("--list")) { writeFileSync(join(tmpdir(), "xutil-i18n-items.json"), JSON.stringify(items)); }
console.log(`${items.length} strings to translate, ${items.reduce((n, x) => n + x.en.length, 0).toLocaleString("en-GB")} characters`);
if (args.includes("--sort")) process.exit();

/* ---- 2. Translate ------------------------------------------------------------ */

const STYLE = {
  zh: "Simplified Chinese as used in mainland China. Address the reader as 你, sparingly. Full-width punctuation (，。：；？！“”) in prose, half-width digits and Latin letters, a space between Chinese and Latin text or digits.",
  es: "Neutral international Spanish. Address the reader as tú. Decimal comma and a dot for thousands in prose.",
  fr: "French. Address the reader as vous. A no-break space before : ; ? ! and %. Decimal comma, a narrow no-break space for thousands. Labels in the infinitive or as nouns.",
  ru: "Russian. Address the reader as вы (lower case). Decimal comma, a no-break space for thousands. Buttons as infinitives or nouns. Where a number placeholder stands before a noun, choose wording that is right for every number, such as «Файлов: {0}» or an abbreviation («дн.», «шт.»).",
  ja: "Japanese in です・ます style for sentences, noun phrases for labels and headings. Full-width 、。, half-width digits and Latin letters.",
  de: "German. Address the reader as Sie. Decimal comma, a dot for thousands. Compound nouns written correctly (Kreditrechner, PDF-Dateien).",
  it: "Italian. Address the reader as tu. Decimal comma, a dot for thousands.",
  nl: "Dutch. Address the reader as je. Decimal comma, a dot for thousands.",
  pl: "Polish. Address the reader as ty without the pronoun, or use impersonal forms. Decimal comma, a no-break space for thousands. Where a number placeholder stands before a noun, choose wording that is right for every number, such as „Pliki: {0}” or an abbreviation.",
};

const system = (l) => `You are a professional software translator. Translate the interface and help texts of XUtil (xutil.in), a site of 1,000 free tools that run in the browser, from English into ${l.name}.

Style: ${STYLE[l.code]} Plain, precise and natural, as a native product writer would put it, not word for word. No exclamation marks, no marketing language. Use the term a native speaker would search for in tool names and titles. Keep labels as short as the English.

Rules:
- Input is a JSON object of numbered strings, in the order they appear in the source, so neighbours give context. Answer only with a JSON object with the same numbers, each translated. No comments, no code fence.
- Keep every placeholder {0}, {1} and every tag pair <0>…</0> exactly once each; put them where the grammar needs them.
- Keep Markdown structure: headings, lists, tables, bold. Keep link targets such as (/loan-calculator) unchanged and translate the link text. Never translate or change text inside \`backticks\`, URLs, code, formulas, file names, product names, standards (RFC 9110, ISO 8601) or units such as kg.
- In code blocks translate only plain words (labels, comments); keep code, data and alignment.
- Keep all figures. Write decimal and thousands separators the usual way for the language in prose, but leave numbers in code, formulas and typed input alone.
- "Search keywords" strings are lists of words people might type: give the words people would type in this language, separated by spaces, about as many, and keep technical names.
- A string that is only code, a symbol, a name or sample data is returned unchanged.
- A string that is part of a sentence (it starts in lower case or is a single word such as "days") stays a fragment that fits its neighbours.
- Escape double quotes inside the JSON strings; prefer the quotation marks of the language.`;

const digits = (s) => (s.replace(/\{\d+\}|<\/?\d+>/g, "").match(/\d/g) ?? []).sort().join("");
const bits = (s) => [...(s.match(/\]\([^)]*\)/g) ?? []), ...(s.match(/```/g) ?? []), ...(s.replace(/```[\s\S]*?```/g, "").match(/`[^`\n]+`/g) ?? [])].sort().join("\n");
/** What is wrong with a translation; `soft` faults are accepted when a second try has them too. */
const check = (x, to, lang) => {
  const hard = faultOf(x.en, to, x.sink, lang);
  if (hard) return { hard };
  if (bits(x.en) !== bits(to)) return { hard: "links, inline code and code fences must be the same as in the English" };
  // Chinese and Japanese write "two" as 2 and "one million" as 100万, so only longer figures are compared there.
  if (/^(zh|ja)$/.test(lang) ? (x.en.match(/\d{2,}/g) ?? []).some((n) => !to.includes(n)) : digits(x.en) !== digits(to)) return { soft: "the figures differ from the English" };
  const limit = limitOf(x);
  if (limit && [...to].length > limit) return { soft: `longer than ${limit} characters` };
  return {};
};
const limitOf = (x) => (/^prop:seo$/.test(x.sink) ? (x.file.startsWith("src/specs/") ? 52 : 60) : x.sink === "prop:intro" ? 160 : 0);

// The shell, the tool names and the headings come first: later batches are told how those were translated.
const FIRST = /^src\/(ui|components|data\/(tools|specTools|groups|site)\.ts|specs\/engine\.ts)/;
const nameSinks = /^(prop:(name|title)|call:group:\d\[\d+\]\[1\])$/;

for (const phase of [1, 2]) {
  const jobs = [];
  for (const l of langs) {
    const dict = read(`${l.code}.json`, {});
    const own = items.filter((x) => only.test(x.file) && FIRST.test(x.file) === (phase === 1) && !dict[x.file]?.[x.id]);
    console.log(`${l.code}: ${own.length} to translate in pass ${phase}`);
    if (dry || !own.length) continue;
    const names = phase === 1 ? [] : items.filter((x) => FIRST.test(x.file) && (nameSinks.test(x.sink) || (/^src\/(ui|components|specs\/engine)/.test(x.file) && x.en.length < 24)) && x.en.length > 3).map((x) => [x.en, dict[x.file]?.[x.id]]).filter(([, to]) => to);
    let dirty = 0;
    const put = (x, to) => { (dict[x.file] ??= {})[x.id] = to; if (++dirty % 400 === 0) save(`${l.code}.json`, dict); };
    const run = async (list, why = "") => {
      if (halted) return;
      const text = list.map((x) => x.en).join("\n");
      const terms = names.filter(([en]) => text.includes(en)).slice(0, 60);
      const limits = list.map((x, i) => limitOf(x) && `${i + 1}: at most ${limitOf(x)} characters`).filter(Boolean);
      const keywords = list.map((x, i) => (x.sink === "prop:keywords" || /^call:group:\d\[\d+\]\[5\]$/.test(x.sink)) && i + 1).filter(Boolean);
      const counted = list.map((x, i) => x.sink === "plural" && i + 1).filter(Boolean);
      const prompt = [
        `File: ${[...new Set(list.map((x) => x.file))].join(", ")}`,
        terms.length && `Already translated, use the same wording:\n${terms.map(([a, b]) => `${a} = ${b}`).join("\n")}`,
        limits.length && `Page titles and descriptions with a length limit:\n${limits.join("\n")}`,
        counted.length && `Counted words, English "one|other": ${counted.join(", ")}. Answer with ${{ 1: "one form, without |", 2: 'the forms "one|other"', 3: 'three forms "one|few|many" (after 1, after 2-4, after 5 and more)' }[formsIn(l.code)]}.`,
        keywords.length && `Search keywords: ${keywords.join(", ")}`,
        why && `Your last answer had faults, correct them:\n${why}`,
        JSON.stringify(Object.fromEntries(list.map((x, i) => [i + 1, x.en])), null, 0),
      ].filter(Boolean).join("\n\n");
      let r;
      try {
        r = await askClaude(system(l), prompt);
      } catch (e) {
        stopOn(e);
        if (halted) return;
        // Cut off or malformed: halves are more likely to fit.
        if (list.length > 1) { const mid = list.length >> 1; await run(list.slice(0, mid)); return run(list.slice(mid)); }
        return console.error(`${l.code} ${list[0].file}: ${e.message}`);
      }
      const again = [];
      list.forEach((x, i) => {
        const to = r[i + 1];
        const { hard, soft } = check(x, to, l.code);
        if (!hard && (!soft || why)) return put(x, to);
        if (why) return console.error(`${l.code} ${x.file}: ${hard} | ${x.en.slice(0, 80)}`);
        again.push([x, hard ?? soft]);
      });
      if (again.length) await run(again.map(([x]) => x), again.map(([, f], i) => `${i + 1}: ${f}`).join("\n"));
    };
    const parts = batches(own);
    let done = 0;
    jobs.push(...parts.map((list) => async () => {
      await run(list);
      save(`${l.code}.json`, dict);
      if (++done % 10 === 0 || done === parts.length) console.log(`${new Date().toTimeString().slice(0, 8)} ${l.code} pass ${phase}: ${done}/${parts.length} batches, ${usage.output.toLocaleString("en-GB")} output tokens so far`);
    }));
  }
  // Interleaved, so every language moves at the same pace.
  await pool(jobs.map((j, i) => [i % Math.ceil(jobs.length / langs.length), i, j]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , j]) => j));
}

/* ---- 3. Drop what the source no longer has -------------------------------------- */

if (!dry) {
  const live = new Set(items.map((x) => x.file + x.id));
  for (const l of langs) {
    const dict = read(`${l.code}.json`, {});
    const kept = Object.fromEntries(Object.entries(dict).map(([f, o]) => [f, Object.fromEntries(Object.entries(o).filter(([h]) => live.has(f + h)))]).filter(([, o]) => Object.keys(o).length));
    save(`${l.code}.json`, kept);
    console.log(`${l.code}: ${Object.values(kept).reduce((n, o) => n + Object.keys(o).length, 0)} of ${items.length} strings`);
  }
  console.log(`${usage.calls} calls, ${usage.input.toLocaleString("en-GB")} input and ${usage.output.toLocaleString("en-GB")} output tokens`);
}
