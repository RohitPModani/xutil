// The tools the home page offers for a dropped file (src/data/fileTools.ts):
// each one really takes every type it is listed under, takes several files where
// that is claimed, and no tool with a file box is left out.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bundleTs, importTs, loadSpecs, root, tools } from "./registry.mjs";

const { ANY, SEVERAL, TWO, TYPED, kinds, toolsFor } = await bundleTs("src/data/fileTools.ts");
const { matchesAccept } = await importTs("src/ui/accept.ts");
const specs = await loadSpecs();
/** Has a file box, but not one that is there when the page opens. */
const LEFT_OUT = new Set(["base64-to-image"]);
/** What browsers give for these; the others have no type or a text one, and are matched by name. */
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon", gif: "image/gif", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm", ts: "video/mp2t", mjs: "text/javascript", md: "text/markdown", markdown: "text/markdown", htm: "text/html", html: "text/html" };

let bad = 0;
const fail = (m) => { bad++; console.log(`FAIL ${m}`); };
const words = (s) => s.split(" ").filter(Boolean);
const file = (rule) => (rule.startsWith(".") ? { name: `x${rule}`, type: MIME[rule.slice(1)] ?? "", size: 9 } : { name: "x", type: rule.replace("*", "x-python"), size: 9 });

/** slug → { accept: one per file box, several, area } */
const takes = new Map(tools.map((t) => {
  const spec = specs[t.slug];
  if (t.spec) return [t.slug, { accept: spec.files ? [spec.files.accept] : [], several: Boolean(spec.files?.multiple), area: spec.fields?.[0]?.type === "area" }];
  const src = readFileSync(join(root, existsSync(join(root, t.file)) ? t.file : t.file.replace(/\.tsx$/, ".ts")), "utf8");
  // The shared page layouts bring their own box.
  const shared = /JsonTypePage/.test(src) ? [".json"] : /PdfToolFrame/.test(src) ? [".pdf,application/pdf"] : [];
  const boxes = [...src.matchAll(/<(?:FileDrop|TwoWayConverter)\b[\s\S]*?\baccept=(?:"([^"]*)"|\{(\w+)\})/g)].map(([, text, name]) => text ?? (name === "accept" ? [...src.matchAll(/accept: '([^']*)'/g)][/^csv/.test(t.slug) ? 1 : 0][1] : src.match(new RegExp(`${name} =\\s*'([^']*)'`))[1]));
  return [t.slug, { accept: [...shared, ...boxes], several: /onFiles=/.test(src), area: /<TextArea/.test(src) }];
}));
const typed = new Set(words(TYPED));
const listed = new Set([...words(ANY), ...kinds.flatMap(([, s]) => words(s))]);

for (const s of [...listed, ...words(SEVERAL), ...words(TWO), ...typed]) if (!takes.has(s)) fail(`${s} is not a tool`);
for (const s of [...words(SEVERAL), ...words(TWO), ...typed]) if (!listed.has(s)) fail(`${s} is under no type`);
for (const [slug, t] of takes) {
  if (t.accept.length && !listed.has(slug) && !LEFT_OUT.has(slug)) fail(`${slug} takes files (${t.accept[0]}) but is under no type`);
  if (!listed.has(slug)) continue;
  if (typed.has(slug) ? t.accept.length || !t.area : !t.accept.length) fail(`${slug} ${t.accept.length ? "has a file box, so is not TYPED" : "has no file box"}`);
  if (t.several !== words(SEVERAL).includes(slug)) fail(`${slug} takes ${t.several ? "several files" : "one file"}`);
  if ((t.accept.length === 2) !== (words(TWO).includes(slug) || slug === "json-schema-validator")) fail(`${slug} has ${t.accept.length} file box(es)`);
}
const fits = (slug, f, where) => { if (!typed.has(slug) && takes.get(slug)?.accept.length && !matchesAccept(f, takes.get(slug).accept[0])) fail(`${slug} is under ${where} but takes ${takes.get(slug).accept[0]}`); };
for (const slug of words(ANY)) fits(slug, { name: "x.zzz", type: "", size: 9 }, "any file");
for (const [accept, slugs] of kinds) {
  if (new Set(words(slugs)).size !== words(slugs).length) fail(`${accept} repeats a tool`);
  for (const rule of accept.split(",")) {
    const f = file(rule);
    for (const slug of words(slugs)) fits(slug, f, rule);
    if (kinds.find(([a]) => matchesAccept(f, a))[0] !== accept) fail(`${rule} is taken by an earlier kind`);
  }
}

const got = (...names) => { const { made, any } = toolsFor(names.map((n) => file(n))); return { made: made.map((t) => t.slug), any: any.map((t) => t.slug) }; };
const is = (what, a, b) => { if (String(a) !== String(b)) fail(`${what}: ${a}, want ${b}`); };
is("two PDFs", got(".pdf", ".pdf").made, ["merge-pdf", "add-image-to-pdf", "pdf-info", "pdf-form-data-extractor", "interleave-pdf", "pdf-overlay"]);
is("a PDF and a PNG", got(".pdf", ".png").made, ["add-image-to-pdf"]);
is("two JSON files", got(".json", ".json").made, ["json-diff", "text-compare"]);
is("three JSON files", got(".json", ".json", ".json").made, []);
is("an unknown type", got(".zzz").made, []);
is("any type", got(".zzz").any, words(ANY));
is("no hash of two files", got(".zzz", ".zzz").any.includes("hash-generator"), false);
is("a long text is not typed", toolsFor([{ name: "a.txt", type: "text/plain", size: 9e6 }]).made.some((t) => t.slug === "word-counter"), false);

console.log(bad ? `${bad} problem(s)` : `${listed.size} tools for ${kinds.length} kinds of file OK`);
process.exit(bad ? 1 : 0);
