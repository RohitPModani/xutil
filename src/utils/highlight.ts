/**
 * A small syntax highlighter for tool output. One regex pass per language
 * family is enough to tell keys, strings, numbers, keywords and comments
 * apart; it does not parse.
 * ponytail: regex literals and nested template strings are coloured loosely; swap in a real lexer if that matters.
 */
export type TokenKind = 'key' | 'string' | 'number' | 'keyword' | 'comment';
export interface Token {
  text: string;
  kind?: TokenKind;
}

const KEYWORDS =
  'abstract and any as async await bool boolean break by case catch char class const create data def default delete double elif else enum export extends false final float float64 fn for from func function go if impl implements import in insert int interface into join let limit long match namespace new nil none None not null number on or order override package private protected pub public readonly record return select self sealed set static string struct super switch table this throw true True False try type undefined union unknown update use using val values var void where while with yield';

const DQ = String.raw`"(?:[^"\\\n]|\\.)*"`;
const SQ = String.raw`(?<!\w)'(?:[^'\\\n]|\\.)*'`;
const NUMBER = String.raw`(?<![\w.#-])-?\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b`;
const WORD = String.raw`\b(?:${KEYWORDS.split(' ').join('|')})\b`;

/** Group names are the token kinds. */
const code = (comment: string, strings = `${DQ}|${SQ}|\`(?:[^\`\\\\]|\\\\[^])*\``, flags = 'g') =>
  new RegExp(`(?<comment>${comment})|(?<string>${strings})|(?<number>${NUMBER})|(?<keyword>${WORD})`, flags);

const C_LIKE = code(String.raw`\/\/[^\n]*|\/\*[^]*?\*\/`);
const HASH = code(String.raw`(?<![^\s])#[^\n]*`, `"""[^]*?"""|${DQ}|${SQ}`);
const SQL = code(String.raw`--[^\n]*|\/\*[^]*?\*\/`, `${DQ}|'(?:[^']|'')*'`, 'gi');
const JSON_RE = new RegExp(`(?<key>${DQ}(?=\\s*:))|(?<string>${DQ})|(?<number>${NUMBER})|(?<keyword>\\b(?:true|false|null)\\b)`, 'g');
const YAML = new RegExp(
  `(?<comment>(?<![^\\s])#[^\\n]*)|(?<key>(?<=^[ \\t]{0,80}(?:- +){0,4})[\\w."'$/-][^:#\\n"']*["']?(?=\\s*[:=](?:\\s|$)))|(?<string>${DQ}|${SQ})|(?<number>${NUMBER})|(?<keyword>\\b(?:true|false|null)\\b)`,
  'gm'
);
const MARKUP = new RegExp(`(?<comment><!--[^]*?-->)|(?<keyword><[/!?]?[A-Za-z][\\w:.-]*|[/?]?>)|(?<key>(?<=\\s)[\\w:@.-]+(?==))|(?<string>(?<==)${DQ}|(?<==)'[^'\\n]*')`, 'g');
// The bounds here and in YAML keep long unbroken input (a minified data URL) from going quadratic.
const CSS = new RegExp(`(?<comment>\\/\\*[^]*?\\*\\/)|(?<string>${DQ}|${SQ})|(?<key>(?<![\\w-])[\\w-]+(?=\\s*:[^{}]{0,200}[;}]))|(?<keyword>@[\\w-]+)|(?<number>#[0-9a-fA-F]{3,8}\\b|-?\\d*\\.?\\d+(?:[a-z]+|%)?)`, 'g');

const LANGUAGES: Record<string, RegExp> = {
  json: JSON_RE,
  yaml: YAML, yml: YAML, toml: YAML, env: YAML,
  js: C_LIKE, jsx: C_LIKE, ts: C_LIKE, tsx: C_LIKE, go: C_LIKE, java: C_LIKE, rs: C_LIKE, kt: C_LIKE, cs: C_LIKE, swift: C_LIKE, php: C_LIKE,
  py: HASH, sh: HASH,
  sql: SQL,
  xml: MARKUP, html: MARKUP, svg: MARKUP,
  css: CSS,
};

/** The language for a file name such as `models.py`, or '' when there is nothing to colour. */
export const languageOf = (fileName = ''): string => {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return fileName.includes('.') && Object.hasOwn(LANGUAGES, ext) ? ext : '';
};

/** `source` as lines of tokens. Joining the texts with newlines gives `source` back. */
export function highlightLines(source: string, language: string): Token[][] {
  const lines: Token[][] = [[]];
  const push = (text: string, kind?: TokenKind) =>
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, kind });
    });
  let at = 0;
  for (const m of source.matchAll(LANGUAGES[language])) {
    const kind = Object.entries(m.groups ?? {}).find(([, v]) => v !== undefined)?.[0] as TokenKind | undefined;
    push(source.slice(at, m.index));
    push(m[0], kind);
    at = (m.index ?? 0) + m[0].length;
  }
  push(source.slice(at));
  return lines;
}
