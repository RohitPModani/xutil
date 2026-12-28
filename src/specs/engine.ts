/**
 * Declarative tools. A spec is a list of fields, a pure `run` and the
 * explainer; components/SpecPage.tsx draws the page. Nothing here touches the
 * DOM, so scripts/check-specs.mjs can run every tool in Node.
 */
import type { ComponentType } from 'react';
import type { SEODescriptionContent } from '../data/seo/types';
import { pointedList, readNumber, tidy } from '../utils/numberInput';

/* ---- Fields ------------------------------------------------------------- */

export type FieldType = 'num' | 'text' | 'area' | 'select' | 'check' | 'date' | 'time' | 'datetime-local' | 'color';

export interface FieldDef {
  k: string;
  label: string;
  type: FieldType;
  /** What the field starts with. */
  value?: string;
  /** Text offered by "Try an example" while an area is empty. */
  sample?: string;
  options?: [value: string, label: string][];
  hint?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  /** The number must be greater than this (min allows equality). */
  gt?: number;
  int?: boolean;
  /** May be left blank: numbers arrive as NaN, text as ''. */
  optional?: boolean;
  rows?: number;
  /** Only shown, and only validated, while this holds. */
  when?: (raw: Raw) => boolean;
}

export type Raw = Record<string, string>;
type Opts = Partial<Omit<FieldDef, 'k' | 'label' | 'type' | 'value'>>;

export const num = (k: string, label: string, value: number | '' = '', opts: Opts = {}): FieldDef => ({ k, label, type: 'num', value: String(value), ...opts });
/** A number above zero. */
export const pos = (k: string, label: string, value: number | '' = '', opts: Opts = {}): FieldDef => num(k, label, value, { gt: 0, ...opts });
export const text = (k: string, label: string, value = '', opts: Opts = {}): FieldDef => ({ k, label, type: 'text', value, ...opts });
export const area = (k: string, label: string, sample = '', opts: Opts = {}): FieldDef => ({ k, label, type: 'area', value: '', sample, ...opts });
export const check = (k: string, label: string, on = false, opts: Opts = {}): FieldDef => ({ k, label, type: 'check', value: on ? '1' : '', ...opts });
export const date = (k: string, label: string, value = '', opts: Opts = {}): FieldDef => ({ k, label, type: 'date', value, ...opts });
export const color = (k: string, label: string, value: string, opts: Opts = {}): FieldDef => ({ k, label, type: 'color', value, ...opts });
/** Options are `value` or `[value, label]`; the first is the default unless `value` says otherwise. */
/** Options whose label is their value. Translations change the label only. */
export const pairs = (list: (string | [string, string])[]) => list.map((o): [string, string] => (typeof o === 'string' ? [o, o] : o));
export const select = (k: string, label: string, options: (string | [string, string])[], value?: string, opts: Opts = {}): FieldDef => {
  const list = pairs(options);
  return { k, label, type: 'select', options: list, value: value ?? list[0][0], ...opts };
};

/* ---- Results ------------------------------------------------------------ */

/** Numbers are formatted for the reader; `{ show, copy }` when the two differ. */
export type Cell = string | number | { show: string; copy: string };

export interface Out {
  rows?: [label: string, value: Cell][];
  text?: string;
  textLabel?: string;
  /** Download name for `text`; its extension picks the syntax colours. */
  file?: string;
  table?: { caption?: string; head: string[]; rows: Cell[][] };
  /** Drawn through an <img>, so nothing in it can run. */
  svg?: string;
  /** Inline styles for the preview box. */
  css?: Record<string, string>;
  /** What the preview box contains; defaults to an empty 160px square. */
  cssText?: string;
  swatches?: { hex: string; label?: string }[];
  /** Finished files, each with a preview where the browser has one and a download button. */
  files?: { name: string; blob: Blob }[];
  note?: string;
  tone?: 'info' | 'success' | 'error';
}

export interface Vals {
  /** Numbers, by field key. */
  n: Record<string, number>;
  /** Text, selects, dates and colours, by field key. */
  s: Record<string, string>;
  /** Checkboxes, by field key. */
  b: Record<string, boolean>;
  /** What the visitor chose, for specs with `files`. */
  files: File[];
}

export interface About {
  /** The <title>, without " | XUtil". Defaults to the tool's name. */
  seo?: string;
  /** One sentence of 100 to 160 characters: the meta description. */
  intro: string;
  /** Steps, when the default ones do not describe the page. */
  how?: string[];
  /** What it does, how it is worked out and what it leaves out. */
  notes: string[];
  example?: string;
  faq: [q: string, a: string][];
}

export interface Spec {
  fields: FieldDef[];
  /** Throw an Error whose message says what to change. */
  run: (v: Vals) => Out | Promise<Out>;
  /** The tool reads files. `run` is called once at least `min` (1) are chosen. */
  files?: { accept: string; multiple?: boolean; min?: number; label?: string; hint?: string; maxMB?: number; sample: () => Promise<File[]> };
  /** A live page (a timer, the microphone, a game) in place of fields and result. */
  view?: ComponentType;
  /** The row shown large above the others: its label where that is not the first, or false where no one row is the answer. */
  lead?: string | false;
  /** Label of the button that draws a new random result. Its presence marks a generator. */
  action?: string;
  about: About;
}

export type Specs = Record<string, Spec>;

/** A spec whose page is a component of its own. */
export const live = (view: ComponentType, about: About & { how: string[] }): Spec => ({ fields: [], run: () => ({}), view, about });

export const visible = (spec: Pick<Spec, 'fields'>, raw: Raw) => spec.fields.filter((f) => !f.when || f.when(raw));

export const defaults = (spec: Pick<Spec, 'fields'>): Raw => Object.fromEntries(spec.fields.map((f) => [f.k, f.value ?? '']));

/**
 * What a link may carry after its `#`, which a browser keeps to itself: figures, choices, dates.
 * ponytail: free text stays out, because that is where a password or a token is typed;
 * give FieldDef a flag if a text tool ever needs its text in a link.
 */
const LINKED: Partial<Record<FieldType, RegExp>> = {
  num: /^[-+\d.,eE ]{1,40}$/,
  select: /^/,
  check: /^1?$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}(:\d{2})?$/,
  'datetime-local': /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/,
  color: /^#[0-9a-fA-F]{3,8}$/,
};
/** The form as a link's fragment: only what differs from the example the tool opens with. */
export const toLink = (spec: Pick<Spec, 'fields'>, raw: Raw) =>
  new URLSearchParams(spec.fields.filter((f) => LINKED[f.type] && raw[f.k] !== (f.value ?? '')).map((f) => [f.k, raw[f.k]])).toString();
/** The form a link asks for, or null when the fragment names none of its fields. Anything a field would not accept is dropped. */
export const fromLink = (spec: Pick<Spec, 'fields'>, hash: string): Raw | null => {
  const given = new URLSearchParams(hash.replace(/^#/, ''));
  const took = spec.fields.flatMap((f) => {
    const v = given.get(f.k);
    const ok = v !== null && LINKED[f.type]?.test(v) && (f.type !== 'select' || f.options!.some(([o]) => o === v));
    return ok ? [[f.k, v]] : [];
  });
  return took.length ? { ...defaults(spec), ...Object.fromEntries(took) } : null;
};

/** Why a field's text is refused, or ''. Blank is not an error, only incomplete. */
export function fieldError(f: FieldDef, value: string): string {
  if (f.type !== 'num') return '';
  const { n, error } = readNumber(value);
  if (error) return error;
  if (n === null) return '';
  if (f.int && !Number.isInteger(n)) return `${f.label} must be a whole number.`;
  if (f.gt !== undefined && n <= f.gt) return f.gt === 0 ? `${f.label} must be greater than zero.` : `${f.label} must be greater than ${f.gt}.`;
  if (f.min !== undefined && f.max !== undefined && (n < f.min || n > f.max)) return `${f.label} must be from ${f.min.toLocaleString('en-GB')} to ${f.max.toLocaleString('en-GB')}.`;
  if (f.min !== undefined && n < f.min) return f.min === 0 ? `${f.label} cannot be negative.` : `${f.label} must be at least ${f.min.toLocaleString('en-GB')}.`;
  if (f.max !== undefined && n > f.max) return `${f.label} must be at most ${f.max.toLocaleString('en-GB')}.`;
  return '';
}

/** Validated values, or null while something is blank or wrong. */
export function readFields(spec: Pick<Spec, 'fields'>, raw: Raw): { errors: Record<string, string>; vals: Vals | null } {
  const errors: Record<string, string> = {};
  const vals: Vals = { n: {}, s: {}, b: {}, files: [] };
  let complete = true;
  for (const f of visible(spec, raw)) {
    const value = raw[f.k] ?? '';
    if (f.type === 'check') {
      vals.b[f.k] = Boolean(value);
      continue;
    }
    if (f.type === 'num') {
      const error = fieldError(f, value);
      if (error) errors[f.k] = error;
      const n = readNumber(value).n;
      vals.n[f.k] = n ?? NaN;
      if (error || (n === null && !(f.optional && !value.trim()))) complete = false;
      continue;
    }
    vals.s[f.k] = value;
    if (!f.optional && !value.trim()) complete = false;
    if (f.type === 'color' && value && !/^#[0-9a-f]{6}$/i.test(value)) complete = false;
  }
  return { errors, vals: complete ? vals : null };
}

/* ---- Helpers for `run` -------------------------------------------------- */

const moneyShow = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Two decimals with grouping for reading, plain for copying. */
export const money = (n: number): Cell => {
  if (!Number.isFinite(n) || Math.abs(n) >= 1e15) throw new Error('The result is too large to show. Use smaller numbers.');
  const r = Math.round((Math.abs(n) + Number.EPSILON) * 100 * (1 + 1e-15)) / 100;
  const v = n < 0 && r > 0 ? -r : r;
  return { show: moneyShow.format(v), copy: v.toFixed(2) };
};

/** Rounded for reading: `fix(3.14159, 2)` is 3.14. */
export const fix = (n: number, dp = 2) => {
  const f = 10 ** dp;
  return Math.abs(n) * f > 1e15 ? n : tidy(Math.sign(n) * Math.round(Math.abs(n) * f * (1 + 1e-15)) / f);
};

export const unit = (n: number, suffix: string, dp?: number): Cell => {
  const v = dp === undefined ? tidy(n) : fix(n, dp);
  if (!Number.isFinite(v)) throw new Error('The result is too large to show. Use smaller numbers.');
  return { show: `${showNumber(v)}${/^[%°″′]/.test(suffix) ? '' : ' '}${suffix}`, copy: plainNumber(v) };
};
export const percent = (n: number, dp = 2) => unit(n, '%', dp);

const display = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 });
export const showNumber = (n: number) => (n !== 0 && (Math.abs(n) < 1e-6 || Math.abs(n) >= 1e15) ? n.toExponential(6).replace(/\.?0+e/, 'e') : display.format(n));
export const plainNumber = (n: number) => (n !== 0 && (Math.abs(n) < 1e-6 || Math.abs(n) >= 1e21) ? String(n) : new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12, useGrouping: false }).format(n));
export const cellText = (c: Cell) => (typeof c === 'number' ? showNumber(tidy(c)) : typeof c === 'string' ? c : c.show);
export const cellCopy = (c: Cell) => (typeof c === 'number' ? plainNumber(tidy(c)) : typeof c === 'string' ? c : c.copy);

/** Every number in a pasted list, split on commas, semicolons and white space. */
export function numberList(source: string, { min = 1, max = 100_000, what = 'numbers' } = {}): number[] {
  const parts = pointedList(source).split(/[\s,;]+/).filter(Boolean);
  const list = parts.map((p) => {
    const { n, error } = readNumber(p);
    if (n === null || error) throw new Error(`“${p.slice(0, 40)}” is not a number. Separate ${what} with commas, spaces or new lines.`);
    return n;
  });
  if (list.length < min) throw new Error(`Enter at least ${min} ${what}.`);
  if (list.length > max) throw new Error(`Enter at most ${max.toLocaleString('en-GB')} ${what}.`);
  return list;
}

/** Splits text into lines without a trailing blank one. */
export const linesOf = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');

/** Unbiased integer in [0, max) from the browser's cryptographic generator. */
export function randomInt(max: number): number {
  if (max <= 1) return 0;
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}
export function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/* ---- Explainer ---------------------------------------------------------- */

const joinAnd = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

function steps(spec: Spec): string[] {
  const shown = visible(spec, defaults(spec)).filter((f) => f.type !== 'check');
  const names = joinAnd(shown.slice(0, 5).map((f) => `**${f.label}**`));
  if (spec.files)
    return [
      `Choose or drop ${spec.files.multiple ? 'your files' : 'a file'}, or press **Try a sample**. ${spec.files.multiple ? 'They are' : 'It is'} read in this tab and not uploaded.`,
      ...(names ? [`Set ${names}.`] : []),
      'The result updates by itself. Download it from the panel.',
    ];
  if (spec.action) return [...(names ? [`Set ${names}.`] : []), `Press **${spec.action}** for a new result.`, 'Copy the result, or press the button again until you like it.'];
  const areas = shown.filter((f) => f.type === 'area');
  if (areas.length) {
    const rest = shown.filter((f) => f.type !== 'area').slice(0, 4);
    return [
      `Type or paste into ${joinAnd(areas.map((f) => `**${f.label}**`))}, or press **Try an example**.`,
      ...(rest.length ? [`Adjust ${joinAnd(rest.map((f) => `**${f.label}**`))} if the defaults do not suit.`] : []),
      'The result updates as you type. Copy or download it from the panel.',
    ];
  }
  return [`Fill in ${names}. The fields open with an example, so change the ones that matter.`, 'The result updates as you type.', 'Copy any value with the button beside it, or press **Reset** to start again.'];
}

/** The explainer in the shape every other tool uses. */
export function explain(name: string, spec: Spec): SEODescriptionContent {
  const { about } = spec;
  const title = `${about.seo ?? name} | XUtil`;
  return {
    title: name,
    seo: title,
    body: [
      about.intro,
      '## How to use',
      (about.how ?? steps(spec)).map((s, i) => `${i + 1}. ${s}`).join('\n'),
      '## What it does',
      about.notes.map((n) => `- ${n}`).join('\n'),
      ...(about.example ? ['## Example', `\`\`\`\n${about.example}\n\`\`\``] : []),
      '## Privacy',
      'Everything is worked out in your browser. Nothing you enter is uploaded or stored.',
    ].join('\n\n'),
    faq: about.faq.map(([q, a]) => ({ q, a })),
  };
}
