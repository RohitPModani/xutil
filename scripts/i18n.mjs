// Localization at build time. The source stays plain English; for every other
// language this rewrites each module before it is compiled, putting the
// translation where the English literal was. No lookup happens in the browser
// and the English build is untouched.
//
// A string is a candidate by where it stands in the syntax tree (`sinkOf`):
// text inside JSX, a label prop, a thrown Error, a result row. Anything that is
// compared, used as a key or passed to a parser is never one. Translations are
// in locales/<lang>.json as { file: { hash of the English: translation } }, so
// an edited English string falls back to English until it is translated again.
import ts from "typescript";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** English first; it has no prefix. `tag` is for Intl, lang and hreflang. */
export const LOCALES = JSON.parse(readFileSync(join(root, "src/data/locales.json"), "utf8"));

export const hash = (s) => createHash("sha1").update(s).digest("base64url").slice(0, 8);

const K = ts.SyntaxKind;
const letters = /\p{L}{2}/u;

/** Methods whose string arguments are read by code, not by people. */
const CODE_CALLS = new Set(
  "split join includes startsWith endsWith indexOf lastIndexOf replace replaceAll match matchAll test exec search localeCompare get set has delete add getItem setItem removeItem getContext addEventListener removeEventListener querySelector querySelectorAll getElementById closest createElement createElementNS setAttribute getAttribute removeAttribute setProperty matchMedia cn RegExp URL URLSearchParams Worker importKey exportKey generateKey deriveKey deriveBits encrypt decrypt sign verify digest hash toDataURL toBlob convertToBlob normalize padStart padEnd repeat charAt charCodeAt codePointAt concat supportedValuesOf createObjectStore Intl DateTimeFormat NumberFormat DisplayNames RelativeTimeFormat Segmenter Collator toLocaleString toLocaleDateString toLocaleTimeString setZone fromFormat toFormat fromISO TextDecoder TextEncoder Function require import getExtension measureText fillText keys anchor pick toolBySlug toolById useStoredState".split(" ")
);
/** Props and object keys that hold code. */
const CODE_KEYS = new Set(
  "className class id key k type value values name_ href src srcSet to path d viewBox fill stroke transform style as rel target role method lang dir mime accept slug icon file fileName filename ext font fontFamily color background display position category section app top seoKey code regex pattern example_ sample samples format variant size tone kind align mode autoComplete inputMode enterKeyHint autoCapitalize htmlFor aria-controls aria-labelledby aria-describedby aria-live aria-current aria-keyshortcuts aria-autocomplete aria-haspopup aria-activedescendant data-rh @type @context @id applicationCategory cssText css svg unit symbol zone tz abbr".split(" ")
);

/** Keys that hold code in one place and words in another: `value: 'none'`, `value: 'Not a leap year'`. */
const EITHER = new Set(["value", "category", "kind"]);
const wordy = (n) => /[A-Za-z][a-z]+ [a-z]|^[A-Z][a-z]{2,}$|\} [a-z]{2,}/.test(ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((s) => `{}${s.literal.text}`).join("") : (n.text ?? ""));

/** Where a literal ends up: `jsx`, `attr:label`, `prop:hint`, `call:num:1`, `new:Error:0`, `array`, `var`… or null when code reads it. */
export function sinkOf(node) {
  let n = node;
  let inArray = "";
  // A list of lists under any key is a table: `code: [['Format', 'html-formatter …']]`.
  const isCode = (name) => CODE_KEYS.has(name) && !(EITHER.has(name) && wordy(node)) && !/\]\[/.test(inArray);
  for (let p = n.parent; p; n = p, p = p.parent) {
    switch (p.kind) {
      case K.ParenthesizedExpression: case K.AsExpression: case K.SatisfiesExpression: case K.NonNullExpression: case K.SpreadElement:
        continue;
      case K.TemplateSpan: case K.TemplateExpression:
        continue;
      case K.ConditionalExpression:
        if (p.condition === n) return null;
        continue;
      case K.BinaryExpression: {
        const op = p.operatorToken.kind;
        if (op === K.PlusToken || op === K.QuestionQuestionToken || op === K.BarBarToken || (op === K.AmpersandAmpersandToken && p.right === n)) continue;
        if ((op === K.EqualsToken || op === K.PlusEqualsToken || op === K.QuestionQuestionEqualsToken) && p.right === n) return `set:${p.left.getText().split(".").pop()}`;
        return null;
      }
      case K.JsxExpression:
        if (ts.isJsxAttribute(p.parent)) { n = p; p = p.parent; const name = p.name.getText(); return isCode(name) ? null : `attr:${name}${inArray}`; }
        return `jsx${inArray}`;
      case K.JsxAttribute: { const name = p.name.getText(); return isCode(name) ? null : `attr:${name}${inArray}`; }
      case K.ArrayLiteralExpression:
        inArray = `[${p.elements.indexOf(n)}]${inArray}`;
        continue;
      case K.PropertyAssignment: { const name = p.name.text ?? p.name.getText(); return p.initializer === n && !isCode(name) ? `prop:${name}${inArray}` : null; }
      case K.CallExpression: case K.NewExpression: {
        const i = p.arguments?.indexOf(n) ?? -1;
        if (i < 0) return null; // 'a b'.split(' ')
        const name = (p.expression.name ?? p.expression).getText?.() ?? "";
        const local = name === "add" && (!p.expression.expression || p.expression.expression.text === "notes"); // not Set.add
        return CODE_CALLS.has(name) && !local ? null : `${p.kind === K.NewExpression ? "new" : "call"}:${name}:${i}${inArray}`;
      }
      case K.VariableDeclaration: case K.BindingElement: case K.Parameter: case K.PropertyDeclaration: return `var:${p.name.getText().slice(0, 30)}${inArray}`;
      case K.ReturnStatement: case K.ArrowFunction: return `return${inArray}`;
      // ['Hours', 'Minutes'].map((label) => …)
      case K.PropertyAccessExpression:
        // 'SIGINT|2|End|SIGQUIT|3|Core dump'.split('|')
        if (p.name.text === "split" && node.parent === p && /[|,]/.test(node.text ?? "") && wordy(node)) return "split";
        return inArray && /^(map|flatMap|filter|find|join|slice|concat|forEach|flat|sort)$/.test(p.name.text) && wordy(node) ? `map${inArray}` : null;
      case K.ForOfStatement: return p.expression === n && inArray && wordy(node) ? `of${inArray}` : null;
      // ['Even', 'Odd'][n % 2]
      case K.ElementAccessExpression: if (p.expression === n && inArray && wordy(node)) continue; return null;
      default: return null;
    }
  }
  return null;
}

/* ---- Text or code --------------------------------------------------------- */

/** Text for people wherever it stands in src/. */
const TEXT = /^(prop:(faq|notes|intro|how|label|hint|head|note|description|caption|textLabel|blurb|title|q|a|meaning|example|action)(\[|$)|prop:rows\[\d+\]\[0\]$|new:(Error|SyntaxError|RangeError|TypeError):0$|jsx|attr:(label|hint|title|aria-label|error|alt|description|caption)$|call:(num|pos|text|area|check|color|date|select):1$|call:select:2\[\d+\]\[1\]$|call:pairs:0)/;
/** Field keys, sample input, option values, colours, ids. */
const CODE = /^(call:(num|pos|text|area|check|color|date|select|group|useStored|textFile|file|downloadBlob|sci|kind|effect|all|g|f|meta|converter):0|call:(text|area|color|textFile|kind):[12](\[|$)|call:select:2\[\d+\]\[0\]$|call:select:3$|call:digit:2$|new:(Set|File|Map|Blob):|attr:(bodyClassName|scope|aria-hidden|defaultUnit|stroke\w+)|call:(hasOwn|param|getOwnPropertyDescriptor):|prop:(tool|related|service|rfc|spec|abbreviation)(\[|$))/;
const SKIP_FILES = /^src\/(data\/(gitignoreTemplates|related|cityTimezones|cities|intents|mimeTypes|fileTools)\.ts|components\/icons\.ts|utils\/native\.ts)$/;

/** Whether a string in this place is text: true, false, or undefined when only reading it can tell (locales/keep.json). */
export const byRule = (file, sink, en) => {
  if (sink === "plural") return true;
  if (SKIP_FILES.test(file)) return false;
  if (/^src\/data\/(seo\/|guides\.ts)/.test(file)) return /^prop:(title|seo|body|q|a|description)$/.test(sink) || /^prop:faq/.test(sink);
  if (file === "src/data/specTools.ts") return /^call:group:3\[\d+\]\[[1-5]\]$/.test(sink) || /^call:group:\d\[\d+\]\[[1-5]\]$/.test(sink);
  if (file === "src/data/tools.ts") return /^prop:(name|in|out|blurb|keywords|title)$/.test(sink);
  if (file === "src/data/groups.ts") return /\[0\]$/.test(sink);
  if (file.startsWith("src/specs/") && sink === "prop:seo") return true;
  if (CODE.test(sink) || (sink === "prop:q" && !en.includes(" "))) return false; // a question has a space; a chord's `q` is code
  // setState('idle') is a value; setError('Choose a file.') is a message.
  if (/^call:(use|set)[A-Z]?\w*:\d/.test(sink) && /^[a-z][\w-]*$/.test(en)) return false;
  if (TEXT.test(sink)) return true;
  if (/^[a-z0-9_.:/#-]+$/.test(en) && /^(var|call|return|set|new)/.test(sink) && /[_.:/#0-9-]/.test(en)) return false;
  return undefined;
};

/* ---- Messages ------------------------------------------------------------ */

/** JSX drops line breaks and the indent around them. */
const jsxText = (s) => {
  const lines = s.split(/\r?\n/);
  return lines
    .map((l, i) => (i ? l.replace(/^[ \t]+/, "") : l))
    .map((l, i) => (i < lines.length - 1 ? l.replace(/[ \t]+$/, "") : l))
    .filter(Boolean)
    .join(" ")
    .replace(/&(nbsp|amp|lt|gt|quot|apos|rsquo|lsquo|ldquo|rdquo|hellip|mdash|ndash|middot|times|rarr|larr|#39|deg);/g, (_, e) => ({ nbsp: "\u00a0", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", mdash: "—", ndash: "–", middot: "·", times: "×", rarr: "→", larr: "←", "#39": "'", deg: "°" })[e]);
};

const isJsxBox = (n) => ts.isJsxElement(n) || ts.isJsxFragment(n);
const hasText = (n) => n.children?.some((c) => (ts.isJsxText(c) && letters.test(c.text)) || (isJsxBox(c) && !opaque(c) && hasText(c)));
/** Code samples and keys read the same in every language. */
const opaque = (n) => ts.isJsxElement(n) && /^(code|kbd|pre|style|svg)$/.test(n.openingElement.tagName.getText());

/**
 * One message for an element's whole content: `Press <0>Save</0> to keep {1}.`,
 * so a translation can put the parts in its own order.
 */
function jsxMessage(node) {
  const parts = [];
  const walk = (children) =>
    children
      .map((c) => {
        if (ts.isJsxText(c)) return jsxText(c.text);
        if (ts.isJsxExpression(c)) {
          if (!c.expression) return "";
          if (ts.isStringLiteralLike(c.expression)) return c.expression.text;
          return `{${parts.push({ node: c }) - 1}}`;
        }
        const i = parts.push({ node: c }) - 1;
        if (!isJsxBox(c) || opaque(c) || !hasText(c)) return `{${i}}`;
        parts[i].wrap = true;
        return `<${i}>${walk(c.children)}</${i}>`;
      })
      .join("");
  const text = walk(node.children);
  return { text, parts };
}

const templateText = (node) => node.head.text + node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("");
const placeholders = (s) => (s.match(/\{\d+\}|<\/?\d+>/g) ?? []).sort().join(" ");
/** How many forms a counted noun has: one, few and many in Russian and Polish, one and other, or none. */
export const formsIn = (lang) => ({ ru: 3, pl: 3, zh: 1, ja: 1 })[lang] ?? 2;
/** Why a translation cannot stand in for the English, or ''. A template may drop or repeat nothing. */
export const faultOf = (en, to, sink, lang) =>
  typeof to !== "string" || !to.trim() ? "empty"
  : placeholders(en) !== placeholders(to) ? `placeholders: ${placeholders(en)} / ${placeholders(to)}`
  : sink === "plural" && to.split("|").length !== formsIn(lang) ? `needs ${formsIn(lang)} form(s) separated by |`
  : sink === "split" && ["|", "\n"].some((c) => en.split(c).length !== to.split(c).length) ? "a table with other rows or columns"
  : "";

const quote = (s) => JSON.stringify(s).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const inTemplate = (s) => s.replace(/[\\`]|\$\{/g, "\\$&");

/** `fix(x, 1)`, `plainNumber(x)`, `x.toFixed(2)`: a number with a decimal point, about to be put into a string. */
const isDecimal = (n) => ts.isCallExpression(n) && (ts.isIdentifier(n.expression) ? /^(fix|tidy|plainNumber)$/.test(n.expression.text) : ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "toFixed");
const bare = (n) => { while (ts.isParenthesizedExpression(n)) n = n.expression; return n; };
/**
 * Whether such a number stands in a result people read: "56.7 to 76.3 kg", "87.4%". Paths, styles, durations
 * for machines ("M1.5 2", "1.5rem", "PT0.5S") and coordinates ("48.85, 2.29") keep the point.
 */
const inProse = (n) => {
  if (!isDecimal(n)) return false;
  let [at, p] = [n, n.parent];
  while (ts.isParenthesizedExpression(p) || (ts.isConditionalExpression(p) && p.condition !== at)) [at, p] = [p, p.parent];
  if (/(design|hexDump|native)\.ts$/.test(n.getSourceFile().fileName)) return false;
  if (ts.isJsxExpression(p)) return !ts.isJsxAttribute(p.parent);
  if (ts.isArrayLiteralExpression(p)) return p.elements.length === 2 && p.elements[1] === at && ts.isPropertyAccessExpression(n.expression) && /^(prop|var):rows\[/.test(sinkOf(p.elements[0]) ?? "");
  if (!ts.isTemplateSpan(p)) return false;
  const t = p.parent;
  const sink = sinkOf(t) ?? "";
  const text = templateText(t);
  if (/[<;#\n]|\w\(\{|[A-Za-z]\{\d+\}|\{\d+\}[A-Za-z]/.test(text)) return false;
  if (t.templateSpans.some((s, i) => /^, ?$/.test(s.literal.text) && isDecimal(bare(s.expression)) && t.templateSpans[i + 1] && isDecimal(bare(t.templateSpans[i + 1].expression)))) return false;
  if (/^(jsx|attr:\w+|new:Error:0|call:push:\d(\[\d+\])*|(prop|var):(rows|show|note|head|value|label|hint)(\[\d+\])*)$/.test(sink)) return true;
  return /^(return|var:t\b)/.test(sink) && (/[\p{L}%×°]/u.test(text.replace(/\{\d+\}/g, "")) || /'\+'/.test(t.getText()));
};

/**
 * Walks one module. `translate(english, sink)` returns the new text or
 * undefined to keep the English; the return value is the rewritten source.
 */
export function rewrite(code, file, translate, { tag, prefix = "" } = {}) {
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? K.TSX && ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const commas = /^(es|fr|ru|de|it|nl|pl)/.test(tag ?? "");
  const link = (s) => (prefix ? s.replace(/(\]\(|href=\\?")\/(?!\/|assets\/|og\/)/g, `$1${prefix}/`).replace(new RegExp(`(\\]\\(|href=")${prefix}/(?=[)"])`, "g"), `$1${prefix}`) : s);
  /** Spaces at either end belong to the layout, not to the message. */
  const put = (text, sink) => {
    const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    const to = translate(mid, sink);
    // Links in prose lead to pages of the same language; sample input stays as it is.
    const own = /^src\/data\//.test(file) || /^prop:(notes|intro|how|faq|a|q|body)\b/.test(sink) ? link : (s) => s;
    if (to !== undefined) return a + own(to) + b;
    const same = own(text);
    return same === text ? undefined : same;
  };

  /** `one|few|many` picked by the count, for `n === 1 ? 'line' : 'lines'`. */
  const formed = (count, forms) => `(${JSON.stringify(forms.split("|"))}[Math.min({one:0,many:2}[new Intl.PluralRules("${tag}").select(Number(${count}))]??1,${forms.split("|").length - 1})])`;

  /** Literals that a message above them already covers. */
  const done = new Set();
  const own = (n) => {
    if (done.has(n)) return;
    // Source files name their language with this global.
    if (tag && ts.isIdentifier(n) && n.text === "__LANG__") return `${code.slice(n.pos, n.getStart())}'${tag}'`;
    // plural(n, 'match', 'matches') and noun('day'): one message with every form.
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^(plural|count|noun|form)$/.test(n.expression.text)) {
      const at = n.expression.text === "noun" ? 0 : 1;
      const [one, many] = [n.arguments[at], n.arguments[at + 1]];
      if (one && ts.isStringLiteral(one) && (!many || ts.isStringLiteral(many))) {
        const to = translate(`${one.text}|${many?.text ?? `${one.text}s`}`, "plural");
        const rest = n.arguments.slice(0, at).map(tx);
        for (const a of [one, many]) if (a) done.add(a);
        return to === undefined ? undefined : `${code.slice(n.pos, n.getStart())}${n.expression.text}(${[...rest, quote(to.includes("|") ? to : `${to}|${to}`)].join(",")})`;
      }
    }
    if (ts.isConditionalExpression(n) && ts.isBinaryExpression(n.condition) && n.condition.operatorToken.kind === K.EqualsEqualsEqualsToken && /^1n?$/.test(n.condition.right.getText()) && ts.isStringLiteral(n.whenTrue) && ts.isStringLiteral(n.whenFalse) && n.whenTrue.text[0] === n.whenFalse.text[0] && !/primary/.test(n.whenTrue.text)) {
      const to = translate(`${n.whenTrue.text}|${n.whenFalse.text}`, "plural");
      const count = tx(n.condition.left);
      return to === undefined ? code.slice(n.pos, n.end) : `${code.slice(n.pos, n.getStart())}${formed(count, to)}`;
    }
    if (ts.isStringLiteral(n) || n.kind === K.NoSubstitutionTemplateLiteral) {
      if (!letters.test(n.text)) return;
      const sink = sinkOf(n);
      if (!sink) return;
      const to = put(n.text, sink);
      if (to === undefined) return;
      const q = quote(to);
      // `select('sex', 'Sex', ['Male', …])`: a bare option is its own value, which code compares.
      if (/^call:(select:2|pairs:0)\[\d+\]$/.test(sink)) return `[${n.getText()}, ${q}]`;
      return ts.isJsxAttribute(n.parent) ? `{${q}}` : q;
    }
    if (ts.isTemplateExpression(n) && !ts.isTaggedTemplateExpression(n.parent)) {
      const en = templateText(n);
      const sink = letters.test(en.replace(/\{\d+\}/g, " ")) && sinkOf(n);
      if (!sink) return;
      const to = put(en, sink);
      if (to === undefined) return;
      return `\`${to.split(/(\{\d+\})/).map((s) => (/^\{\d+\}$/.test(s) ? `\${${tx(n.templateSpans[+s.slice(1, -1)].expression)}}` : inTemplate(s))).join("")}\``;
    }
    if (isJsxBox(n) && !opaque(n) && n.children.some((c) => ts.isJsxText(c) && letters.test(c.text))) {
      const { text, parts } = jsxMessage(n);
      const to = put(text, "jsx");
      if (to === undefined) { for (const p of parts) tx(p.node); return; }
      const open = (e) => (ts.isJsxElement(e) ? tx(e.openingElement) : tx(e.openingFragment));
      const shut = (e) => (ts.isJsxElement(e) ? e.closingElement : e.closingFragment).getText();
      const body = to
        .split(/(\{\d+\}|<\/?\d+>)/)
        .map((s) => {
          const m = /^([{<])(\/?)(\d+)[}>]$/.exec(s);
          if (!m) return s && `{${quote(s)}}`;
          const e = parts[+m[3]].node;
          return m[1] === "{" ? tx(e) : m[2] ? shut(e) : open(e);
        })
        .join("");
      return `${code.slice(n.pos, n.getStart())}${open(n)}${body}${shut(n)}`;
    }
    if (commas && inProse(n)) return `${code.slice(n.pos, n.getStart())}String(${inner(n).trimStart()}).replace('.', ',')`;
    if (tag && (ts.isCallExpression(n) || ts.isNewExpression(n))) return dates(n);
  };

  /** Numbers and dates for reading follow the page's language, not the browser's. */
  const dates = (n) => {
    const name = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : "";
    const intl = /^(NumberFormat|DateTimeFormat|RelativeTimeFormat|DisplayNames)$/.test(name) && n.expression.expression.getText() === "Intl";
    if (!intl && !/^toLocale(Date|Time)?String$/.test(name)) return;
    const args = n.arguments ?? [];
    const first = args[0]?.getText();
    // useGrouping: false prints for pasting back, h23 parts are read by code.
    if (/useGrouping: false|h23/.test(args[1]?.getText() ?? "")) return;
    if (intl && !args.length) return;
    if (first !== undefined && !/^(undefined|'en(-GB|-US)?'|\['en'\])$/.test(first)) return;
    return `${code.slice(n.pos, n.getStart())}${ts.isNewExpression(n) ? "new " : ""}${tx(n.expression).trimStart()}(${[`'${tag}'`, ...args.slice(1).map(tx)].join(",")})`;
  };

  const inner = (n) => {
    let out = "";
    let at = n.pos;
    // In a JSX message the parts were visited above, but the element itself still has to come out whole.
    ts.forEachChild(n, (c) => {
      if (c.pos < at) throw new Error(`i18n: ${file} children out of order at ${c.pos}`);
      out += code.slice(at, c.pos) + tx(c);
      at = c.end;
    });
    return out + code.slice(at, n.end);
  };

  const tx = (n) => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return code.slice(n.pos, n.end);
    const r = own(n);
    if (r !== undefined) return n.getStart() > n.pos && !r.startsWith(code.slice(n.pos, n.getStart())) ? code.slice(n.pos, n.getStart()) + r : r;
    return inner(n);
  };
  return tx(sf);
}

/** Every message in a module, in order, with where it stands. */
export function extract(code, file) {
  const found = new Map();
  const unsure = new Map();
  // A string can stand in several places. The place that is surely text speaks for it.
  const sure = (sink, en) => ({ true: 2, undefined: 1, false: 0 })[byRule(file, sink, en)];
  rewrite(code, file, (en, sink) => {
    if (!letters.test(en.replace(/<\/?\d+>|\{\d+\}/g, " "))) return;
    if (!found.has(en) || sure(sink, en) > sure(found.get(en), en)) found.set(en, sink);
    if (sure(sink, en) === 1) unsure.set(en, sink);
  });
  return [...found].map(([en, sink]) => ({ en, sink, unsure: unsure.get(en) }));
}

/* ---- Build plugins -------------------------------------------------------- */

const cache = new Map();
export const loadLocale = (code) => {
  if (!cache.has(code)) {
    const file = join(root, "locales", `${code}.json`);
    cache.set(code, existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
  }
  return cache.get(code);
};

let verdicts;
/** What reading the unsure strings found, from locales/keep.json. */
const isText = (file, id) => (verdicts ??= Object.fromEntries(Object.entries(loadLocale("keep").text ?? {}).map(([f, l]) => [f, new Set(l)])))[file]?.has(id);

export const localeOf = (code) => {
  const l = LOCALES.find((x) => x.code === code);
  if (!l) throw new Error(`i18n: unknown language "${code}"`);
  return { ...l, prefix: code === "en" ? "" : `/${code}` };
};

/** The module as it is compiled for one language. */
export function localize(code, path, lang) {
  if (lang === "en") return code;
  const file = relative(root, path).replace(/\\/g, "/");
  const own = loadLocale(lang)[file] ?? {};
  const { tag, prefix } = localeOf(lang);
  // What the search box understands is its own small table per language.
  if (file === "src/utils/native.ts") code = code.replace("phrases/en.json", `phrases/${lang}.json`);
  // And the searches people type for each tool are written in each language, not translated.
  if (file === "src/data/search.ts") code = code.replace("asks/en.json", `asks/${lang}.json`);
  return rewrite(code, file, (en, sink) => ((byRule(file, sink, en) ?? isText(file, hash(en))) ? own[hash(en)] || undefined : undefined), { tag, prefix });
}

const inSrc = (id) => id.startsWith(join(root, "src")) && /\.tsx?$/.test(id) && !id.endsWith(".d.ts");

/**
 * A build has one language. `npm run dev` has them all, so the language links
 * work there too: a page under /es loads src/ as `…?lang=es`, and each module is
 * rewritten for the language its address names. English, or `lang`, is the rest.
 * ponytail: a worker started with `new URL(…)` keeps the server's language in dev.
 */
export const vitePlugin = (lang) => {
  let dev = false;
  const named = (id) => /[?&]lang=([a-z]+)/.exec(id)?.[1];
  const known = (code) => LOCALES.some((l) => l.code === code);
  return {
    name: "xutil-i18n",
    enforce: "pre",
    configResolved(config) {
      dev = config.command === "serve";
    },
    // What a module of one language imports from src/ is of that language too.
    async resolveId(source, importer, options) {
      const code = dev && importer && named(importer);
      if (!code || !known(code) || named(source)) return;
      const to = await this.resolve(source, importer, { ...options, skipSelf: true });
      return to && !to.external && inSrc(to.id.split("?")[0]) ? { ...to, id: `${to.id}${to.id.includes("?") ? "&" : "?"}lang=${code}` } : to;
    },
    transform(code, id) {
      const path = id.split("?")[0];
      const to = (dev && named(id)) || lang;
      if (to !== "en" && known(to) && inSrc(path)) return { code: localize(code, path, to), map: null };
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const at = dev && LOCALES.find((l) => l.code !== "en" && new RegExp(`^/${l.code}([/?#]|$)`).test(ctx.originalUrl ?? ctx.path))?.code;
        const to = at || lang;
        return html.replace('<html lang="en">', `<html lang="${localeOf(to).tag}">`).replace('src="/src/main.tsx"', at ? `src="/src/main.tsx?lang=${at}"` : 'src="/src/main.tsx"');
      },
    },
  };
};

export const esbuildPlugin = (lang) => ({
  name: "xutil-i18n",
  setup(b) {
    if (lang === "en") return;
    b.onLoad({ filter: /\.tsx?$/ }, ({ path }) =>
      inSrc(path) ? { contents: localize(readFileSync(path, "utf8"), path, lang), loader: path.endsWith("x") ? "tsx" : "ts" } : undefined
    );
  },
});
