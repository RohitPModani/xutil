/** Find and replace as a pure function, shared by the worker and scripts/check-textops.mjs. */

export interface FindRequest {
  text: string;
  find: string;
  replacement: string;
  /** `find` is a regular expression; otherwise both it and the replacement are literal. */
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
  /** ^ and $ match at line breaks. Only meaningful in regex mode. */
  multiline: boolean;
  /** . matches line breaks. Only meaningful in regex mode. */
  dotAll: boolean;
}

export interface FindResponse {
  /** [start, end) UTF-16 offsets of the first MAX_SPANS non-empty matches, for highlighting. */
  spans: [number, number][];
  /** Every match, empty ones included: the number of replacements made. */
  total: number;
  /** How many of `total` matched the empty string. */
  empty: number;
  replaced: string;
  error: string;
}

export const MAX_SPANS = 5000;

/** Only the syntax characters: under the `u` flag, escaping anything else (`\-`) is itself an error. */
export const escapeRegExp = (s: string) => s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

// \b only knows ASCII, so "café" would never match as a whole word.
const WORD = '[\\p{L}\\p{M}\\p{N}_]';

type PatternOptions = Pick<FindRequest, 'find' | 'regex' | 'caseSensitive' | 'wholeWord' | 'multiline' | 'dotAll'>;

/**
 * Always global and Unicode-aware: with `u` an empty match advances by a
 * whole code point, so a pattern such as `x*` cannot split an emoji in two.
 * Throws a SyntaxError for an invalid pattern.
 */
export function buildRegExp({ find, regex, caseSensitive, wholeWord, multiline, dotAll }: PatternOptions): RegExp {
  const flags = `gu${caseSensitive ? '' : 'i'}${multiline ? 'm' : ''}${dotAll ? 's' : ''}`;
  const source = regex ? find : escapeRegExp(find);
  // Checked on its own first: wrapping `a)(b` in a group would make an invalid pattern valid.
  new RegExp(source, flags);
  return wholeWord ? new RegExp(`(?<!${WORD})(?:${source})(?!${WORD})`, flags) : new RegExp(source, flags);
}

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', '\\': '\\' };

/** The string to hand to String.replace: `$` stays literal in plain mode; \n, \r, \t and \\ are read in regex mode. */
export const replacementFor = (replacement: string, regex: boolean) =>
  regex ? replacement.replace(/\\([nrt\\])/g, (_, c: string) => ESCAPES[c]) : replacement.replace(/\$/g, '$$$$');

export function findReplace(req: FindRequest): FindResponse {
  const res: FindResponse = { spans: [], total: 0, empty: 0, replaced: req.text, error: '' };
  if (!req.find) return res;
  try {
    const re = buildRegExp(req);
    for (const m of req.text.matchAll(re)) {
      res.total++;
      const start = m.index ?? 0;
      if (m[0] === '') res.empty++;
      else if (res.spans.length < MAX_SPANS) res.spans.push([start, start + m[0].length]);
    }
    res.replaced = req.text.replace(re, replacementFor(req.replacement, req.regex));
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
  }
  return res;
}
