/**
 * Finds characters that take up no ink: zero-width and formatting characters,
 * unusual spaces, bidirectional controls, tag characters, variation selectors
 * and control codes. Pure, and exercised by scripts/check-textops.mjs.
 */

export type Kind = 'zero-width' | 'space' | 'bidi' | 'tag' | 'variation' | 'control' | 'whitespace';

export interface CharInfo {
  /** Short marker text: `ZWSP`. */
  label: string;
  /** Unicode name. */
  name: string;
  kind: Kind;
}

const T = (label: string, name: string, kind: Kind): CharInfo => ({ label, name, kind });

const SINGLES: Record<number, CharInfo> = {
  0x00a0: T('NBSP', 'NO-BREAK SPACE', 'space'),
  0x00ad: T('SHY', 'SOFT HYPHEN', 'zero-width'),
  0x034f: T('CGJ', 'COMBINING GRAPHEME JOINER', 'zero-width'),
  0x061c: T('ALM', 'ARABIC LETTER MARK', 'bidi'),
  0x115f: T('HCF', 'HANGUL CHOSEONG FILLER', 'space'),
  0x1160: T('HJF', 'HANGUL JUNGSEONG FILLER', 'space'),
  0x1680: T('OGSP', 'OGHAM SPACE MARK', 'space'),
  0x180b: T('FVS1', 'MONGOLIAN FREE VARIATION SELECTOR ONE', 'variation'),
  0x180c: T('FVS2', 'MONGOLIAN FREE VARIATION SELECTOR TWO', 'variation'),
  0x180d: T('FVS3', 'MONGOLIAN FREE VARIATION SELECTOR THREE', 'variation'),
  0x180e: T('MVS', 'MONGOLIAN VOWEL SEPARATOR', 'zero-width'),
  0x180f: T('FVS4', 'MONGOLIAN FREE VARIATION SELECTOR FOUR', 'variation'),
  0x2000: T('NQSP', 'EN QUAD', 'space'),
  0x2001: T('MQSP', 'EM QUAD', 'space'),
  0x2002: T('ENSP', 'EN SPACE', 'space'),
  0x2003: T('EMSP', 'EM SPACE', 'space'),
  0x2004: T('3/MSP', 'THREE-PER-EM SPACE', 'space'),
  0x2005: T('4/MSP', 'FOUR-PER-EM SPACE', 'space'),
  0x2006: T('6/MSP', 'SIX-PER-EM SPACE', 'space'),
  0x2007: T('FSP', 'FIGURE SPACE', 'space'),
  0x2008: T('PSP', 'PUNCTUATION SPACE', 'space'),
  0x2009: T('THSP', 'THIN SPACE', 'space'),
  0x200a: T('HSP', 'HAIR SPACE', 'space'),
  0x200b: T('ZWSP', 'ZERO WIDTH SPACE', 'zero-width'),
  0x200c: T('ZWNJ', 'ZERO WIDTH NON-JOINER', 'zero-width'),
  0x200d: T('ZWJ', 'ZERO WIDTH JOINER', 'zero-width'),
  0x200e: T('LRM', 'LEFT-TO-RIGHT MARK', 'bidi'),
  0x200f: T('RLM', 'RIGHT-TO-LEFT MARK', 'bidi'),
  0x2028: T('LS', 'LINE SEPARATOR', 'space'),
  0x2029: T('PS', 'PARAGRAPH SEPARATOR', 'space'),
  0x202a: T('LRE', 'LEFT-TO-RIGHT EMBEDDING', 'bidi'),
  0x202b: T('RLE', 'RIGHT-TO-LEFT EMBEDDING', 'bidi'),
  0x202c: T('PDF', 'POP DIRECTIONAL FORMATTING', 'bidi'),
  0x202d: T('LRO', 'LEFT-TO-RIGHT OVERRIDE', 'bidi'),
  0x202e: T('RLO', 'RIGHT-TO-LEFT OVERRIDE', 'bidi'),
  0x202f: T('NNBSP', 'NARROW NO-BREAK SPACE', 'space'),
  0x205f: T('MMSP', 'MEDIUM MATHEMATICAL SPACE', 'space'),
  0x2060: T('WJ', 'WORD JOINER', 'zero-width'),
  0x2061: T('FA', 'FUNCTION APPLICATION', 'zero-width'),
  0x2062: T('IT', 'INVISIBLE TIMES', 'zero-width'),
  0x2063: T('IS', 'INVISIBLE SEPARATOR', 'zero-width'),
  0x2064: T('IP', 'INVISIBLE PLUS', 'zero-width'),
  0x2066: T('LRI', 'LEFT-TO-RIGHT ISOLATE', 'bidi'),
  0x2067: T('RLI', 'RIGHT-TO-LEFT ISOLATE', 'bidi'),
  0x2068: T('FSI', 'FIRST STRONG ISOLATE', 'bidi'),
  0x2069: T('PDI', 'POP DIRECTIONAL ISOLATE', 'bidi'),
  0x206a: T('ISS', 'INHIBIT SYMMETRIC SWAPPING', 'bidi'),
  0x206b: T('ASS', 'ACTIVATE SYMMETRIC SWAPPING', 'bidi'),
  0x206c: T('IAFS', 'INHIBIT ARABIC FORM SHAPING', 'zero-width'),
  0x206d: T('AAFS', 'ACTIVATE ARABIC FORM SHAPING', 'zero-width'),
  0x206e: T('NADS', 'NATIONAL DIGIT SHAPES', 'zero-width'),
  0x206f: T('NODS', 'NOMINAL DIGIT SHAPES', 'zero-width'),
  0x2800: T('BLANK', 'BRAILLE PATTERN BLANK', 'space'),
  0x3000: T('IDSP', 'IDEOGRAPHIC SPACE', 'space'),
  0x3164: T('HF', 'HANGUL FILLER', 'space'),
  0xfeff: T('BOM', 'ZERO WIDTH NO-BREAK SPACE (BYTE ORDER MARK)', 'zero-width'),
  0xffa0: T('HWHF', 'HALFWIDTH HANGUL FILLER', 'space'),
  0xfff9: T('IAA', 'INTERLINEAR ANNOTATION ANCHOR', 'zero-width'),
  0xfffa: T('IAS', 'INTERLINEAR ANNOTATION SEPARATOR', 'zero-width'),
  0xfffb: T('IAT', 'INTERLINEAR ANNOTATION TERMINATOR', 'zero-width'),
};

// [abbreviation, name] for U+0000 to U+001F.
const C0 =
  'NUL:NULL|SOH:START OF HEADING|STX:START OF TEXT|ETX:END OF TEXT|EOT:END OF TRANSMISSION|ENQ:ENQUIRY|ACK:ACKNOWLEDGE|BEL:BELL|BS:BACKSPACE|TAB:CHARACTER TABULATION|LF:LINE FEED|VT:LINE TABULATION|FF:FORM FEED|CR:CARRIAGE RETURN|SO:SHIFT OUT|SI:SHIFT IN|DLE:DATA LINK ESCAPE|DC1:DEVICE CONTROL ONE|DC2:DEVICE CONTROL TWO|DC3:DEVICE CONTROL THREE|DC4:DEVICE CONTROL FOUR|NAK:NEGATIVE ACKNOWLEDGE|SYN:SYNCHRONOUS IDLE|ETB:END OF TRANSMISSION BLOCK|CAN:CANCEL|EM:END OF MEDIUM|SUB:SUBSTITUTE|ESC:ESCAPE|FS:INFORMATION SEPARATOR FOUR|GS:INFORMATION SEPARATOR THREE|RS:INFORMATION SEPARATOR TWO|US:INFORMATION SEPARATOR ONE'
    .split('|')
    .map((entry) => entry.split(':'));

const TAB = 0x09;
const LF = 0x0a;
const CR = 0x0d;
const ZWSP = 0x200b;
const ZWNJ = 0x200c;
const ZWJ = 0x200d;
const VS15 = 0xfe0e;
const VS16 = 0xfe0f;
const BLACK_FLAG = 0x1f3f4;
const CANCEL_TAG = 0xe007f;

export const codeOf = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

/** What this code point is, or null when it is an ordinary visible character or a plain space. */
export function describe(cp: number): CharInfo | null {
  if (cp < 0x20) return T(C0[cp][0], C0[cp][1], cp === TAB || cp === LF || cp === CR ? 'whitespace' : 'control');
  if (cp < 0x7f) return null;
  if (cp === 0x7f) return T('DEL', 'DELETE', 'control');
  if (cp === 0x85) return T('NEL', 'NEXT LINE', 'control');
  if (cp < 0xa0) return T(codeOf(cp), 'C1 CONTROL', 'control');
  const single = SINGLES[cp];
  if (single) return single;
  if (cp >= 0xfe00 && cp <= 0xfe0f) return T(`VS${cp - 0xfe00 + 1}`, `VARIATION SELECTOR-${cp - 0xfe00 + 1}`, 'variation');
  if (cp >= 0xe0100 && cp <= 0xe01ef) return T(`VS${cp - 0xe0100 + 17}`, `VARIATION SELECTOR-${cp - 0xe0100 + 17}`, 'variation');
  if (cp >= 0xe0000 && cp <= 0xe007f) {
    if (cp === 0xe0001) return T('TAG', 'LANGUAGE TAG', 'tag');
    if (cp === CANCEL_TAG) return T('TAG END', 'CANCEL TAG', 'tag');
    if (cp === 0xe0020) return T('TAG SP', 'TAG SPACE', 'tag');
    // Tag characters mirror ASCII, which is how they hide readable text.
    if (cp > 0xe0020) return T(`TAG ${String.fromCodePoint(cp - 0xe0000)}`, `TAG CHARACTER "${String.fromCodePoint(cp - 0xe0000)}"`, 'tag');
    return T('TAG', 'TAG (UNASSIGNED)', 'tag');
  }
  return null;
}

/** Embeddings, overrides and isolates reorder the text around them; the marks (LRM, RLM, ALM) do not. */
export const reordersText = (cp: number) => (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);

/* ---- Ordinary uses, which are not problems --------------------------------- */

const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const KEYCAP_BASE = /[0-9#*]/;
const JOINING_SCRIPT =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]/u;
const UNSPACED_SCRIPT = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const HAN = /\p{Script=Han}/u;
const MONGOLIAN = /\p{Script=Mongolian}/u;

const is = (re: RegExp, cp: number | undefined) => cp !== undefined && re.test(String.fromCodePoint(cp));

/**
 * Why this character belongs where it is, or '' when nothing around it explains it.
 * `base` is the previous code point ignoring VS16 and skin-tone modifiers.
 */
function ordinaryUse(cp: number, prev: number | undefined, base: number | undefined, next: number | undefined): string {
  if (cp === ZWJ && is(PICTOGRAPH, base) && is(PICTOGRAPH, next)) return 'emoji sequence';
  if ((cp === ZWJ || cp === ZWNJ) && is(JOINING_SCRIPT, prev) && is(JOINING_SCRIPT, next)) return 'letter shaping';
  if (cp === ZWSP && is(UNSPACED_SCRIPT, prev) && is(UNSPACED_SCRIPT, next)) return 'word break';
  if ((cp === VS15 || cp === VS16) && (is(PICTOGRAPH, prev) || is(KEYCAP_BASE, prev))) return 'emoji style';
  if (((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)) && is(HAN, prev)) return 'ideograph variant';
  if (((cp >= 0x180b && cp <= 0x180d) || cp === 0x180f) && is(MONGOLIAN, prev)) return 'letter variant';
  return '';
}

/** Length of a subdivision-flag tag sequence starting at `i` (tag letters, then CANCEL TAG), or 0. */
function flagTagRun(text: string, i: number): number {
  for (let n = 0; n <= 7; n++) {
    const cp = text.codePointAt(i + n * 2);
    if (cp === CANCEL_TAG) return n > 0 ? n + 1 : 0;
    if (cp === undefined || cp < 0xe0020 || cp > 0xe007e) return 0;
  }
  return 0;
}

/* ---- Scan ------------------------------------------------------------------ */

export interface ScanOptions {
  /** Report tabs. */
  tabs: boolean;
  /** Report carriage returns and line feeds. */
  lineEndings: boolean;
}

export interface Hit {
  /** UTF-16 offset into the text. */
  index: number;
  cp: number;
  /** 1-based; a line ends at LF, CRLF or a lone CR. */
  line: number;
  /** 1-based, counted in code points, so an emoji is one column. */
  col: number;
  /** Why it is an ordinary use ("emoji sequence"), or ''. */
  ordinary: string;
}

export interface Finding extends CharInfo {
  cp: number;
  code: string;
  count: number;
  /** How many of `count` are ordinary uses, and the reason for the first of them. */
  ordinary: number;
  reason: string;
  /** First occurrence. */
  line: number;
  col: number;
}

export interface Scan {
  hits: Hit[];
  /** One per code point, in order of first appearance. */
  findings: Finding[];
  total: number;
  ordinary: number;
  /** The first embedding, override or isolate, if any. */
  reorder: Hit | null;
}

export function scan(text: string, { tabs, lineEndings }: ScanOptions): Scan {
  const hits: Hit[] = [];
  const byCp = new Map<number, Finding>();
  let ordinaryTotal = 0;
  let reorder: Hit | null = null;
  let line = 1;
  let col = 1;
  let prev: number | undefined;
  let base: number | undefined;
  let flagTags = 0;

  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i) as number;
    const size = cp > 0xffff ? 2 : 1;
    const info = cp >= 0x20 && cp < 0x7f ? null : describe(cp);

    if (info && (info.kind !== 'whitespace' || (cp === TAB ? tabs : lineEndings))) {
      let ordinary: string;
      if (info.kind === 'tag') {
        if (prev === BLACK_FLAG) flagTags = flagTagRun(text, i);
        ordinary = flagTags > 0 ? 'flag emoji' : '';
        if (flagTags > 0) flagTags--;
      } else {
        ordinary = ordinaryUse(cp, prev, base, text.codePointAt(i + size));
      }
      const hit: Hit = { index: i, cp, line, col, ordinary };
      hits.push(hit);
      if (ordinary) ordinaryTotal++;
      if (!reorder && reordersText(cp)) reorder = hit;

      const found = byCp.get(cp);
      if (found) {
        found.count++;
        if (ordinary) {
          found.ordinary++;
          found.reason ||= ordinary;
        }
      } else {
        byCp.set(cp, { ...info, cp, code: codeOf(cp), count: 1, ordinary: ordinary ? 1 : 0, reason: ordinary, line, col });
      }
    }

    if (cp === LF || (cp === CR && text.charCodeAt(i + 1) !== LF)) {
      line++;
      col = 1;
    } else {
      col++;
    }
    if (cp !== VS16 && !(cp >= 0x1f3fb && cp <= 0x1f3ff)) base = cp;
    prev = cp;
    i += size;
  }

  return { hits, findings: [...byCp.values()], total: hits.length, ordinary: ordinaryTotal, reorder };
}

/* ---- Clean ----------------------------------------------------------------- */

export interface CleanOptions {
  /** Unusual spaces become a normal space (line and paragraph separators a line feed), or are deleted. */
  spaces: 'replace' | 'remove';
  /** Leave ordinary uses (emoji joiners, Persian ZWNJ) in place. */
  keepOrdinary: boolean;
}

/** The text without what `scan` found. Tabs, carriage returns and line feeds are never touched. */
export function clean(text: string, hits: Hit[], { spaces, keepOrdinary }: CleanOptions): string {
  const out: string[] = [];
  let cursor = 0;
  for (const hit of hits) {
    const kind = describe(hit.cp)?.kind;
    if (kind === 'whitespace' || (keepOrdinary && hit.ordinary)) continue;
    out.push(text.slice(cursor, hit.index));
    if (kind === 'space' && spaces === 'replace') out.push(hit.cp === 0x2028 || hit.cp === 0x2029 ? '\n' : ' ');
    cursor = hit.index + (hit.cp > 0xffff ? 2 : 1);
  }
  out.push(text.slice(cursor));
  return out.join('');
}

/* ---- Reveal ---------------------------------------------------------------- */

export interface Revealed {
  /** Plain text and the hits between it, in order. */
  parts: (string | Hit)[];
  /** True when the limits cut the view short. */
  truncated: boolean;
}

/**
 * The text split around each hit worth marking, for rendering. A marked line
 * feed keeps its line break; every other marked character is replaced.
 */
export function reveal(text: string, hits: Hit[], showOrdinary: boolean, maxChars = 100_000, maxMarks = 5000): Revealed {
  const parts: (string | Hit)[] = [];
  let cursor = 0;
  let marks = 0;
  let limit = Math.min(text.length, maxChars);
  // Do not cut a surrogate pair in half.
  if (limit < text.length && text.charCodeAt(limit - 1) >= 0xd800 && text.charCodeAt(limit - 1) <= 0xdbff) limit--;
  let truncated = limit < text.length;
  for (const hit of hits) {
    if (hit.index >= limit) break;
    if (hit.ordinary && !showOrdinary) continue;
    if (marks === maxMarks) {
      limit = hit.index;
      truncated = true;
      break;
    }
    if (hit.index > cursor) parts.push(text.slice(cursor, hit.index));
    parts.push(hit);
    marks++;
    cursor = hit.index + (hit.cp > 0xffff ? 2 : 1);
    if (hit.cp === LF) parts.push('\n');
  }
  if (cursor < limit) parts.push(text.slice(cursor, limit));
  return { parts, truncated };
}

/** The revealed view as plain text: each mark becomes `[U+200B]`. */
export const revealedText = (parts: (string | Hit)[]) => parts.map((p) => (typeof p === 'string' ? p : `[${codeOf(p.cp)}]`)).join('');
