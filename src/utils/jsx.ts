/**
 * HTML and SVG trees to JSX. The walk reads only the few DOM properties in
 * `JsxNode`, so it runs on a browser's parsed nodes and, in the check script,
 * on any other parser's nodes.
 */
import { escapeString } from './stringEscape';

export interface JsxNode {
  /** 1 element, 3 text, 4 CDATA, 8 comment; anything else is skipped. */
  nodeType: number;
  nodeName: string;
  nodeValue: string | null;
  childNodes: ArrayLike<JsxNode>;
  attributes?: ArrayLike<{ name: string; value: string }>;
}

export interface JsxOptions {
  /** Keep comments as JSX comments. Off, they are dropped. */
  comments?: boolean;
  /** Put `{...props}` last on the root element, so passed props win. Needs a single root element. */
  spreadProps?: boolean;
  /** Wrap the JSX in a function component. `typescript` types the props as `SVGProps<SVGSVGElement>`. */
  component?: { name: string; typescript?: boolean };
}

export interface JsxResult {
  code: string;
  /** What was dropped or needs a second look. */
  notes: string[];
}

/* ---- Names ------------------------------------------------------------- */

const ATTRS = new Map<string, string>([
  ['class', 'className'],
  ['for', 'htmlFor'],
  ['accept-charset', 'acceptCharset'],
  ['http-equiv', 'httpEquiv'],
]);
for (const name of (
  'accessKey allowFullScreen autoCapitalize autoComplete autoCorrect autoFocus autoPlay autoSave cellPadding cellSpacing ' +
  'charSet classID colSpan contentEditable contextMenu controlsList crossOrigin dateTime disablePictureInPicture ' +
  'disableRemotePlayback encType enterKeyHint fetchPriority formAction formEncType formMethod formNoValidate formTarget ' +
  'frameBorder hrefLang imageSizes imageSrcSet inputMode itemID itemProp itemRef itemScope itemType marginHeight ' +
  'marginWidth maxLength mediaGroup minLength noModule noValidate playsInline popoverTarget popoverTargetAction ' +
  'radioGroup readOnly referrerPolicy rowSpan spellCheck srcDoc srcLang srcSet tabIndex useMap'
).split(' ')) {
  ATTRS.set(name.toLowerCase(), name);
}

const EVENTS = new Map<string, string>([['ondblclick', 'onDoubleClick']]);
for (const name of (
  'Abort AnimationEnd AnimationIteration AnimationStart AuxClick BeforeInput Blur CanPlay CanPlayThrough Change Click ' +
  'CompositionEnd CompositionStart CompositionUpdate ContextMenu Copy Cut Drag DragEnd DragEnter DragExit DragLeave ' +
  'DragOver DragStart Drop DurationChange Emptied Encrypted Ended Error Focus GotPointerCapture Input Invalid KeyDown ' +
  'KeyPress KeyUp Load LoadedData LoadedMetadata LoadStart LostPointerCapture MouseDown MouseEnter MouseLeave MouseMove ' +
  'MouseOut MouseOver MouseUp Paste Pause Play Playing PointerCancel PointerDown PointerEnter PointerLeave PointerMove ' +
  'PointerOut PointerOver PointerUp Progress RateChange Reset Resize Scroll Seeked Seeking Select Stalled Submit Suspend ' +
  'TimeUpdate Toggle TouchCancel TouchEnd TouchMove TouchStart TransitionEnd VolumeChange Waiting Wheel'
).split(' ')) {
  EVENTS.set(`on${name.toLowerCase()}`, `on${name}`);
}

const BOOLEAN = new Set(
  'allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected'.split(' ')
);

/** Props React types as numbers; a whole-number value goes in as `{3}` so TypeScript accepts it. */
const NUMERIC = new Set(['tabIndex', 'colSpan', 'rowSpan', 'maxLength', 'minLength', 'rows', 'cols', 'size', 'span', 'start']);

/** Input types whose `value` React leaves alone; on the rest a bare `value` makes the field read-only. */
const FIXED_VALUE_INPUTS = new Set(['button', 'checkbox', 'hidden', 'image', 'radio', 'reset', 'submit']);

/** Style properties React does not append "px" to, so a number is safe. */
const UNITLESS = new Set(
  ('animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup ' +
    'columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan ' +
    'gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans ' +
    'scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit ' +
    'strokeOpacity strokeWidth').split(' ')
);

const JSX_NAME = /^[A-Za-z_$][\w$-]*$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const ENTITY = /&(#\d+|#x[0-9a-f]+|\w+);/i;
const camel = (s: string) => s.replace(/-+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
const jsString = (s: string) => escapeString(s, 'js', { quotes: true });

/**
 * The React prop for a DOM attribute name, or null when JSX cannot carry it
 * (`@click`, `:class`, an editor's `inkscape:label`). `svg` says the element
 * is SVG, where hyphenated presentation attributes become camelCase.
 */
export function jsxAttrName(raw: string, svg: boolean): string | null {
  const lower = raw.toLowerCase();
  if (/^(data|aria)-/.test(lower)) return JSX_NAME.test(lower) ? lower : null;
  const known = ATTRS.get(lower) ?? EVENTS.get(lower);
  if (known) return known;
  const colon = raw.indexOf(':');
  if (colon >= 0) {
    // React knows the xlink: and xml: attributes and the xlink namespace declaration; nothing else with a prefix.
    const m = /^(?:(xlink|xml):([A-Za-z][\w-]*)|(xmlns):(xlink))$/.exec(raw);
    return m ? (m[1] ?? m[3]) + camel(`-${m[2] ?? m[4]}`) : null;
  }
  if (!JSX_NAME.test(raw)) return null;
  if (!svg) return lower;
  return raw.includes('-') ? camel(raw) : raw;
}

/** `my-icon 2` → `MyIcon2`. Falls back to `Icon` when nothing usable is left. */
export function componentName(raw: string): string {
  const words = raw.match(/[A-Za-z0-9]+/g) ?? [];
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('').replace(/^\d+/, '');
  return name ? name[0].toUpperCase() + name.slice(1) : 'Icon';
}

/* ---- style="…" → style={{…}} ------------------------------------------- */

/** Splits on `sep` outside quotes, parentheses and comments. */
function splitCss(css: string, sep: string, limit = Infinity): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = '';
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      cur += c;
      if (c === '\\') cur += css[++i] ?? '';
      else if (c === quote) quote = '';
    } else if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 1;
    } else if (c === sep && !depth && out.length < limit - 1) {
      out.push(cur);
      cur = '';
    } else {
      if (c === '"' || c === "'") quote = c;
      else if (c === '(') depth++;
      else if (c === ')') depth = Math.max(0, depth - 1);
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

/** A style attribute as the source of a JS object: `{ strokeWidth: 2, fill: '#fff' }`. Empty string when it declares nothing. */
export function styleToObject(css: string): string {
  const props = new Map<string, string>();
  for (const decl of splitCss(css, ';')) {
    const [name, value] = splitCss(decl, ':', 2).map((s) => s.trim());
    if (!name || !value) continue;
    // Custom properties are case-sensitive and stay as written; -ms- is the one lower-case vendor prefix.
    const key = name.startsWith('--') ? name : camel(name.toLowerCase()).replace(/^Ms(?=[A-Z])/, 'ms');
    const numeric = /^-?(\d+\.?\d*|\.\d+)$/.test(value) && (Number(value) === 0 || UNITLESS.has(key));
    // Later declarations win, in CSS and here.
    props.delete(key);
    props.set(key, numeric ? String(Number(value)) : jsString(value));
  }
  if (!props.size) return '';
  return `{ ${Array.from(props, ([k, v]) => `${IDENTIFIER.test(k) ? k : jsString(k)}: ${v}`).join(', ')} }`;
}

/* ---- Text -------------------------------------------------------------- */

const TEXT_ESCAPES: Record<string, string> = { '{': "{'{'}", '}': "{'}'}", '<': '&lt;', '>': '&gt;', '&': '&amp;', '\u00a0': '&nbsp;' };
/** `&` only needs escaping where JSX would read an entity. */
const jsxText = (s: string) => s.replace(/[{}<>\u00a0]|&(?=(#\d+|#x[0-9a-f]+|\w+);)/gi, (c) => TEXT_ESCAPES[c]);

const templateLiteral = (s: string) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

function attribute(name: string, value: string): string {
  // JSX strings have no backslash escapes and do decode entities, so awkward values go in as expressions.
  if (/[\n\r\t]/.test(value) || ENTITY.test(value) || (value.includes('"') && value.includes("'"))) return `${name}={${jsString(value)}}`;
  return value.includes('"') ? `${name}='${value}'` : `${name}="${value}"`;
}

/* ---- Tree -------------------------------------------------------------- */

interface Piece {
  lines: string[];
  text: boolean;
}
/** Children in order; a `' '` between pieces is whitespace that renders. */
type Sequence = (Piece | ' ')[];

interface Context {
  svg: boolean;
  /** Inside <pre>: whitespace is content. */
  pre: boolean;
  depth: number;
}

const WIDTH = 80;
const HTML_SPACE = /[ \t\n\r\f]+/g;
const pad = (lines: string[]) => lines.map((l) => (l ? `  ${l}` : l));

export function toJsx(roots: ArrayLike<JsxNode>, options: JsxOptions = {}): JsxResult {
  const notes = new Set<string>();
  const dropped = new Set<string>();

  /** Text runs merged, and the nodes that produce nothing removed. */
  const significant = (nodes: ArrayLike<JsxNode>): (string | JsxNode)[] => {
    const out: (string | JsxNode)[] = [];
    for (const node of Array.from(nodes)) {
      if (node.nodeType === 3 || node.nodeType === 4) {
        const last = out.length - 1;
        if (typeof out[last] === 'string') out[last] += node.nodeValue ?? '';
        else out.push(node.nodeValue ?? '');
      } else if (node.nodeType === 1) out.push(node);
      // "<?xml …?>" reaches an HTML parser as a comment starting with "?".
      else if (node.nodeType === 8 && options.comments && !(node.nodeValue ?? '').startsWith('?')) out.push(node);
    }
    return out;
  };

  const comment = (node: JsxNode, pre: boolean): string[] => {
    const lines = (node.nodeValue ?? '')
      .replace(/\*\//g, '* /')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (pre || lines.length <= 1) return [`{/* ${lines.join(' ')} */}`];
    return ['{/*', ...pad(lines), '*/}'];
  };

  const sequence = (nodes: ArrayLike<JsxNode>, ctx: Context): Sequence => {
    const kids = significant(nodes);
    // In running text a line break between two tags is still a space on screen; among tags only, it is indentation.
    const mixed = kids.some((k) => typeof k === 'string' && /[^ \t\n\r\f]/.test(k));
    const seq: Sequence = [];
    kids.forEach((kid, i) => {
      if (typeof kid !== 'string') {
        const lines = kid.nodeType === 8 ? comment(kid, ctx.pre) : element(kid, ctx);
        if (lines.length) seq.push({ lines, text: false });
        return;
      }
      if (ctx.pre) {
        // Line breaks and runs of spaces would not survive as JSX text.
        if (kid) seq.push({ lines: [/[\n\r\t]|^ | $| {2}/.test(kid) ? `{${jsString(kid)}}` : jsxText(kid)], text: true });
        return;
      }
      const lead = /^[ \t\n\r\f]*/.exec(kid)![0];
      const body = kid.slice(lead.length).replace(HTML_SPACE, ' ');
      const first = i === 0;
      const last = i === kids.length - 1;
      if (!body) {
        if (lead && !first && !last && (mixed || !/[\n\r]/.test(lead))) seq.push(' ');
        return;
      }
      const trail = /[ \t\n\r\f]*$/.exec(kid)![0];
      // Next to text, whitespace always renders, except where it only indents the first or last line.
      if (lead && !(first && /[\n\r]/.test(lead))) seq.push(' ');
      seq.push({ lines: [jsxText(body.replace(/ $/, ''))], text: true });
      if (trail && !(last && /[\n\r]/.test(trail))) seq.push(' ');
    });
    return seq;
  };

  /** One line when there is text and everything fits on a line; otherwise one child per line. */
  const layout = (seq: Sequence): { lines: string[]; inline: boolean } => {
    const pieces = seq.filter((p): p is Piece => p !== ' ');
    if (pieces.some((p) => p.text) && pieces.every((p) => p.lines.length === 1)) {
      return { lines: [seq.map((p) => (p === ' ' ? ' ' : p.lines[0])).join('')], inline: true };
    }
    const lines: string[] = [];
    for (const p of seq) {
      if (p !== ' ') lines.push(...p.lines);
      else if (lines.length) lines[lines.length - 1] += "{' '}";
      else lines.push("{' '}");
    }
    return { lines, inline: false };
  };

  const element = (node: JsxNode, ctx: Context, isRoot = false): string[] => {
    const svg = ctx.svg || node.nodeName.toLowerCase() === 'svg';
    const tag = svg ? node.nodeName : node.nodeName.toLowerCase();
    if (!JSX_NAME.test(tag)) {
      dropped.add(`<${tag}>`);
      return [];
    }
    const custom = !svg && tag.includes('-');
    const attrs: string[] = [];
    const all = Array.from(node.attributes ?? []);
    const inputType = tag === 'input' ? (all.find((a) => a.name.toLowerCase() === 'type')?.value.toLowerCase() ?? 'text') : '';

    for (const { name: raw, value } of all) {
      const lower = raw.toLowerCase();
      if (lower === 'style') {
        const object = styleToObject(value);
        if (/!important/i.test(value)) notes.add('React ignores !important in inline styles; those declarations will not apply.');
        if (object) attrs.push(`style={${object}}`);
        continue;
      }
      // Custom elements take attributes as written: React 18 does not translate className for them.
      let name = custom ? (JSX_NAME.test(raw) ? raw : null) : jsxAttrName(raw, svg);
      if (!name) {
        // Namespace declarations for dropped prefixes go quietly with them.
        if (!/^xmlns:/i.test(raw)) dropped.add(raw);
        continue;
      }
      if (!custom && EVENTS.has(lower)) {
        if (value.trim()) attrs.push(`${name}={() => { ${value.trim()} }}`);
        notes.add('Inline event handlers are wrapped in arrow functions; `this`, `event` and `return false` do not behave as they did in HTML.');
        continue;
      }
      if (tag === 'input' && lower === 'checked') name = 'defaultChecked';
      if (tag === 'input' && lower === 'value' && !FIXED_VALUE_INPUTS.has(inputType)) name = 'defaultValue';
      const bare = !custom && BOOLEAN.has(lower) && (value === '' || value.toLowerCase() === lower);
      if (bare) attrs.push(name);
      else if (!custom && NUMERIC.has(name) && /^-?\d+$/.test(value)) attrs.push(`${name}={${Number(value)}}`);
      else attrs.push(attribute(name, value));
    }
    if (isRoot && options.spreadProps) attrs.push('{...props}');

    const inner: Context = { svg: svg && tag !== 'foreignObject', pre: ctx.pre || tag === 'pre', depth: ctx.depth + 1 };
    let body: { lines: string[]; inline: boolean } = { lines: [], inline: true };
    const rawText = Array.from(node.childNodes, (c) => (c.nodeType === 3 || c.nodeType === 4 ? (c.nodeValue ?? '') : '')).join('');
    if (tag === 'textarea') {
      if (rawText) attrs.push(attribute('defaultValue', rawText));
    } else if (tag === 'script' || tag === 'style') {
      // Raw text: braces and angle brackets mean nothing here, so it goes in one template literal.
      if (tag === 'script' && rawText.trim()) notes.add('React does not run a <script> element it renders in the browser.');
      const lines = rawText.split('\n').map((l) => l.trimEnd());
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      const margin = Math.min(...lines.filter((l) => l).map((l) => /^[ \t]*/.exec(l)![0].length));
      const code = lines.map((l) => templateLiteral(l.slice(margin)));
      if (code.length === 1) body = { lines: [`{\`${code[0]}\`}`], inline: true };
      else if (code.length) body = { lines: ['{`', ...pad(code), '`}'], inline: false };
    } else if (inner.pre) {
      body = { lines: [sequence(node.childNodes, inner).map((p) => (p === ' ' ? '' : p.lines.join(''))).join('')], inline: true };
      if (!body.lines[0]) body.lines = [];
    } else body = layout(sequence(node.childNodes, inner));

    // Attributes go one per line when the opening tag would run past the margin.
    const flat = `<${tag}${attrs.map((a) => ` ${a}`).join('')}`;
    const wrap = !ctx.pre && attrs.length > 1 && ctx.depth * 2 + flat.length + 1 > WIDTH;
    const open = wrap ? [`<${tag}`, ...pad(attrs)] : [flat];
    if (!body.lines.length) return wrap ? [...open, '/>'] : [`${flat} />`];
    if (body.inline && !wrap) return [`${flat}>${body.lines[0]}</${tag}>`];
    const content = body.inline ? [body.lines[0].replace(/^ /, "{' '}").replace(/ $/, "{' '}")] : body.lines;
    return [...(wrap ? [...open, '>'] : [`${flat}>`]), ...pad(content), `</${tag}>`];
  };

  const base = options.component ? 2 : 0;
  const kids = significant(roots).filter((k) => typeof k !== 'string' || k.trim());
  const single = kids.length === 1 && typeof kids[0] !== 'string' && kids[0].nodeType === 1;
  let lines: string[];
  if (single) lines = element(kids[0] as JsxNode, { svg: false, pre: false, depth: base }, true);
  else {
    const body = layout(sequence(roots, { svg: false, pre: false, depth: base + 1 }));
    lines = !body.lines.length ? [] : body.inline ? [`<>${body.lines[0]}</>`] : ['<>', ...pad(body.lines), '</>'];
    if (options.spreadProps && lines.length) notes.add('{...props} needs a single root element, so it was left out.');
  }

  if (dropped.size) notes.add(`Left out, because JSX cannot express them: ${Array.from(dropped).join(', ')}.`);
  if (!lines.length) return { code: '', notes: Array.from(notes) };
  if (!options.component) return { code: lines.join('\n'), notes: Array.from(notes) };

  const { name, typescript } = options.component;
  const takesProps = options.spreadProps && single;
  const typed = takesProps && typescript;
  const code = [
    ...(typed ? ["import type { SVGProps } from 'react';", ''] : []),
    `export default function ${componentName(name)}(${takesProps ? (typed ? 'props: SVGProps<SVGSVGElement>' : 'props') : ''}) {`,
    '  return (',
    ...pad(pad(lines)),
    '  );',
    '}',
  ].join('\n');
  return { code, notes: Array.from(notes) };
}

/**
 * Parses markup with the browser's HTML parser into an inert fragment: a
 * template's content has no browsing context, so scripts do not run, images
 * do not load and handlers never fire. Browser only.
 */
export function parseFragment(markup: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content;
}
