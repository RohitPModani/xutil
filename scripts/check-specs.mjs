// Runs every tool in src/specs in Node:
//  1. its opening state gives a result;
//  2. known answers in scripts/spec-cases/*.mjs come out right (at least one per tool);
//  3. awkward input (blank, zero, negative, huge, emoji, markup, very long) never gives
//     NaN, undefined or Infinity, never throws anything but a readable sentence, and never stalls.
//
//   node scripts/check-specs.mjs [slug, part of one, or group such as math]
//
// Without an argument the tools are shared out over a few processes.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { bundleTs, loadSpecs, tools } from './registry.mjs';

const only = process.argv[2];
const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number);
if (!only && !process.env.PART) {
  const n = Math.max(1, Math.min(6, availableParallelism() - 2));
  const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done) => spawn(process.execPath, [process.argv[1]], { stdio: 'inherit', env: { ...process.env, PART: `${i}/${n}` } }).on('close', done))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const { readFields, defaults, cellText, cellCopy } = await bundleTs('src/specs/engine.ts');
const specs = await loadSpecs();
const cases = {};
for (const f of readdirSync('scripts/spec-cases')) {
  const mod = (await import(`./spec-cases/${f}`)).default;
  for (const [slug, list] of Object.entries(mod)) (cases[slug] ??= []).push(...list);
}

let bad = 0;
let total = 0;
const fail = (slug, msg) => {
  bad++;
  console.log(`FAIL ${slug}: ${msg}`);
};
const short = (v) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 400 ? `${s.slice(0, 400)}…` : s;
};

/** Opening values, with an area's example filled in, then the overrides. */
const inputs = (spec, over = {}) => {
  const raw = defaults(spec);
  for (const f of spec.fields) if (f.type === 'area' && f.sample) raw[f.k] = f.sample;
  for (const [k, v] of Object.entries(over)) {
    if (!spec.fields.some((f) => f.k === k)) throw new Error(`no field "${k}"`);
    raw[k] = v === true ? '1' : v === false ? '' : String(v);
  }
  return raw;
};
const run = async (spec, raw) => {
  const { errors, vals } = readFields(spec, raw);
  const fieldErrors = Object.values(errors).join(' ');
  if (!vals) return { error: fieldErrors, blank: !fieldErrors };
  const t = performance.now();
  try {
    const out = await spec.run(vals);
    return { out, ms: performance.now() - t };
  } catch (e) {
    return { error: e.message, thrown: e, ms: performance.now() - t };
  }
};

/** Everything a visitor would read. */
const textOf = (out) =>
  [
    ...(out.rows ?? []).flatMap(([l, v]) => [l, cellText(v), cellCopy(v)]),
    ...(out.table ? [...out.table.head, ...out.table.rows.slice(0, 300).flat().map(cellText)] : []),
    out.text ?? '', out.note ?? '', out.svg ?? '',
    ...Object.values(out.css ?? {}),
    ...(out.swatches ?? []).map((s) => s.hex),
  ].join('\n');
const BROKEN = /\bNaN\b|\bundefined\b|∞|\bInfinity\b|\[object /;

const close = (a, b) => a === b || Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-6);
const matches = (got, want) => {
  if (want instanceof RegExp) return want.test(String(got));
  if (typeof want === 'number') return close(Number(got), want);
  return String(got) === want;
};

const FUZZ = {
  num: ['', '0', '-1', '1', '0.5', '3', '-0.000001', '1e-9', '999', '1e6', '1e15', '-1e15', '1e300', 'abc'],
  text: ['', ' ', '0', '-1', 'a', 'héllo wörld', '👩‍👩‍👧 🇮🇳', '<script>alert(1)</script>', '__proto__', '%', '\\', '"', "'", '1,2,3', '1/0', 'constructor'],
  area: ['', ' ', '\n\n', '0', '-1 -1', 'a', '1', '0 0 0', '1 2 3', 'héllo wörld\r\nsecond', '👩‍👩‍👧 🇮🇳', '<script>alert(1)</script>', '{"__proto__":1}', '[]', '{}', '[1,null,"a"]', 'null', '%E0%A4%A', '\\u', '"', 'a,b\n1,"2', 'constructor\ntoString', 'x'.repeat(20000), 'lorem ipsum dolor\n'.repeat(2000), '\u0000\ud800'],
  date: ['', '1900-01-01', '2024-02-29', '9999-12-31', '0001-01-01'],
  time: ['', '00:00', '23:59'],
  'datetime-local': ['', '1970-01-01T00:00', '2024-02-29T23:59', '9999-12-31T23:59'],
  color: ['#000000', '#ffffff', '#ff0000', '#fff', ''],
  check: ['', '1'],
};

const listed = tools.filter((t) => t.spec);
for (const t of listed) if (!specs[t.slug]) fail(t.slug, `is in the registry but not in ${t.file}`);
for (const slug of Object.keys(specs)) if (!listed.some((t) => t.slug === slug)) fail(slug, 'has a spec but no registry line');
for (const slug of Object.keys(cases)) if (!specs[slug]) fail(slug, 'has cases but no spec');

// These make files with libraries that load in the browser; scripts/browser-cases.mjs has their known answers.
const BROWSER = new Set(['text-to-pdf', 'printable-paper-generator', 'invoice-generator', 'address-label-maker', 'base64-to-file', 'dummy-file-generator']);

let checked = 0;
for (const [at, t] of listed.entries()) {
  if (at % parts !== part) continue;
  const spec = specs[t.slug];
  if (!spec || (only && !t.slug.includes(only) && t.file !== `src/specs/${only}.ts`)) continue;
  // Live pages and file tools need real files or a browser: check-files.mjs and browser-check.mjs run those.
  if (spec.view || spec.files || BROWSER.has(t.slug)) continue;
  checked++;
  const keys = spec.fields.map((f) => f.k);
  if (new Set(keys).size !== keys.length) fail(t.slug, 'repeats a field key');

  // 1. Opening state.
  total++;
  const first = await run(spec, inputs(spec));
  if (!first.out) fail(t.slug, `opening state gives no result: ${first.error || 'a field is blank'}`);
  else if (BROKEN.test(textOf(first.out)) || !textOf(first.out).trim()) fail(t.slug, `opening state reads ${short(textOf(first.out))}`);
  else if (spec.lead && !first.out.rows?.some(([l]) => l === spec.lead)) fail(t.slug, `has no row "${spec.lead}" to show large`);

  // 2. Known answers.
  if (!cases[t.slug]?.length) fail(t.slug, 'has no known-answer case in scripts/spec-cases');
  for (const [over, want] of cases[t.slug] ?? []) {
    total++;
    const label = `${t.slug} ${short(over)}`;
    let got;
    try {
      got = await run(spec, inputs(spec, over));
    } catch (e) {
      fail(label, e.message);
      continue;
    }
    if (want.error) {
      if (!got.error || !want.error.test(got.error)) fail(label, `wanted an error like ${want.error}, got ${short(got.error ?? textOf(got.out))}`);
      continue;
    }
    if (!got.out) {
      fail(label, `gave ${got.error || 'nothing (a field is blank)'}`);
      continue;
    }
    if (typeof want === 'function') {
      let ok;
      try {
        ok = want(got.out);
      } catch (e) {
        ok = e.message;
      }
      if (ok !== true) fail(label, `check failed (${ok}): ${short(got.out)}`);
      continue;
    }
    for (const [k, w] of Object.entries(want)) {
      if (['text', 'note', 'svg', 'tone', 'cssText'].includes(k)) {
        if (!matches(got.out[k] ?? '', w)) fail(label, `${k}: got ${short(got.out[k])}, want ${w instanceof RegExp ? w : short(w)}`);
      } else if (k === 'table') {
        for (const [i, r] of Object.entries(w)) {
          const row = got.out.table?.rows.at(Number(i))?.map(cellCopy) ?? [];
          if (!r.every((c, j) => c === null || matches(row[j], c))) fail(label, `table row ${i}: got ${short(row)}, want ${short(r)}`);
        }
      } else if (k === 'count') {
        if (got.out.table?.rows.length !== w) fail(label, `rows: got ${got.out.table?.rows.length}, want ${w}`);
      } else {
        const row = got.out.rows?.find(([l]) => l === k);
        if (!row) fail(label, `no row "${k}" among ${short(got.out.rows?.map(([l]) => l))}`);
        else if (!matches(cellCopy(row[1]), w)) fail(label, `${k}: got ${short(cellCopy(row[1]))}, want ${w}`);
      }
    }
  }

  // 3. Awkward input, one field at a time and then all at once.
  const base = inputs(spec);
  const tries = [];
  for (const f of spec.fields) {
    const values = f.type === 'select' ? f.options.map(([v]) => v) : [...FUZZ[f.type], ...[f.min, f.max].filter((x) => x !== undefined).map(String)];
    for (const v of values) tries.push({ ...base, [f.k]: v });
  }
  for (const i of [0, 1, 3, 4, 8, 10]) tries.push(Object.fromEntries(spec.fields.map((f) => [f.k, f.type === 'select' ? f.options[i % f.options.length][0] : FUZZ[f.type][i % FUZZ[f.type].length]])));
  const seen = new Set();
  for (const raw of tries) {
    total++;
    const got = await run(spec, raw);
    const where = () => short(Object.fromEntries(Object.entries(raw).filter(([k, v]) => v !== base[k]).map(([k, v]) => [k, v.length > 60 ? `${v.slice(0, 60)}…(${v.length})` : v])));
    const once = (msg) => {
      const key = msg.slice(0, 40);
      if (!seen.has(key)) fail(t.slug, `with ${where()} ${msg}`);
      seen.add(key);
    };
    if (got.ms > 1500) once(`took ${Math.round(got.ms)} ms`);
    if (got.thrown && (got.thrown.constructor !== Error || !/^[\s\S]+[.?)]$/.test(got.error))) once(`threw ${got.thrown.constructor.name}: ${short(got.error)}`);
    if (got.out) {
      const shown = textOf(got.out);
      const typed = Object.values(raw).join('\n');
      if (BROKEN.test(shown) && !BROKEN.test(typed)) once(`shows ${shown.match(BROKEN)[0]} in ${short(shown)}`);
    }
  }
}

console.log(bad ? `${bad} problem(s) in ${checked} tools` : `${checked} spec tools OK, ${total} runs`);
process.exit(bad ? 1 : 0);
