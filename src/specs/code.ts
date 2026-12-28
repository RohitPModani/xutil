import { area, check, fix, linesOf, num, select, text, type Cell, type Specs } from './engine';
import { escapeRegExp } from '../utils/findReplace';

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const bytes = (s: string) => new TextEncoder().encode(s).length;
const saved = (a: string, b: string): [string, Cell][] => [['Before', `${bytes(a).toLocaleString('en')} bytes`], ['After', `${bytes(b).toLocaleString('en')} bytes`], ['Saved', `${fix((1 - bytes(b) / bytes(a)) * 100, 1)}%`]];

/** .gitignore-like globs: * and ? stay within a folder, ** crosses folders, {a,b} and [abc] choose. */
export function globRegex(glob: string): RegExp {
  let r = '';
  let depth = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        while (glob[i + 1] === '*') i++;
        const start = i < 2 || glob.slice(0, i).replace(/\*+$/, '').endsWith('/') || /^\*+$/.test(glob.slice(0, i + 1));
        if (start && glob[i + 1] === '/') { i++; r += '(?:[^/]+/)*'; } else r += start && i === glob.length - 1 ? '.*' : '[^/]*';
      } else r += '[^/]*';
    } else if (c === '?') r += '[^/]';
    else if (c === '{' && glob.indexOf('}', i) > 0) { depth++; r += '(?:'; }
    else if (c === '}' && depth) { depth--; r += ')'; }
    else if (c === ',' && depth) r += '|';
    else if (c === '[') {
      const e = glob.indexOf(']', i + 2);
      if (e < 0) { r += '\\['; continue; }
      const set = glob.slice(i + 1, e).replace(/^!/, '^').replace(/[\\[\]]/g, '\\$&');
      r += `(?!/)[${set}]`;
      i = e;
    } else if (c === '\\' && i + 1 < glob.length) r += escapeRegExp(glob[++i]);
    else r += escapeRegExp(c);
  }
  if (depth) throw new Error('A { in the pattern is never closed.');
  try { return new RegExp(`^${r}$`, 'u'); } catch { throw new Error('The range in square brackets is the wrong way round, or not complete.'); }
}

/** [ids, classes, elements] of one selector, by Selectors Level 4. */
export function specificity(sel: string): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  const add = (x: [number, number, number]) => x.forEach((v, i) => (n[i] += v));
  let s = sel;
  const max = (list: string) => splitTop(list).map(specificity).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
  for (;;) {
    const m = /::?(is|where|not|has|matches|-moz-any|-webkit-any|nth-child|nth-last-child|host|host-context|slotted|cue)\(/i.exec(s);
    if (!m) break;
    let [i, d] = [m.index + m[0].length, 1];
    while (i < s.length && d) { if (s[i] === '(') d++; else if (s[i] === ')') d--; i++; }
    if (d) throw new Error('A bracket in the selector is never closed.');
    const arg = s.slice(m.index + m[0].length, i - 1);
    const f = m[1].toLowerCase();
    if (f.startsWith('nth')) { n[1]++; const of = /\sof\s+(.+)$/is.exec(arg); if (of) add(max(of[1])); }
    else if (f.startsWith('host')) { n[1]++; if (arg.trim()) add(max(arg)); }
    else if (f === 'slotted' || f === 'cue') { n[2]++; add(max(arg)); }
    else if (f !== 'where') { if (!arg.trim()) throw new Error(`:${f}() is empty.`); add(max(arg)); }
    // A comment-like gap keeps "a:is(b)c" from turning into one name.
    s = `${s.slice(0, m.index)}${/[\w-]/.test(s[i] ?? '') ? ' ' : ''}${s.slice(i)}`;
  }
  const take = (re: RegExp, at: 0 | 1 | 2) => { s = s.replace(re, () => { n[at]++; return ' '; }); };
  const NAME = '(?:\\\\.|[\\w-]|[^\\x00-\\x7f])+';
  take(/\[(?:"[^"]*"|'[^']*'|[^\]"'])*\]/g, 1);
  take(new RegExp(`#${NAME}`, 'gu'), 0);
  take(new RegExp(`\\.${NAME}`, 'gu'), 1);
  take(new RegExp(`::${NAME}(?:\\([^)]*\\))?|:(?:before|after|first-line|first-letter)(?![\\w-])`, 'giu'), 2);
  take(new RegExp(`:${NAME}(?:\\([^)]*\\))?`, 'gu'), 1);
  s = s.replace(/\*|\||[>+~&]/g, ' ');
  take(new RegExp(NAME, 'gu'), 2);
  if (s.trim()) throw new Error(`“${s.trim().slice(0, 20)}” does not belong in a selector.`);
  return n;
}
function splitTop(s: string): string[] {
  const out = [''];
  let d = 0;
  let q = '';
  for (const c of s) {
    if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    if (c === ',' && !d && !q) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim());
}

/** Drops comments and leaves strings alone. `kinds` are the comment forms of the language. */
const LANGS: Record<string, { line: string[]; block: [string, string][]; quotes: string; regex?: boolean; triple?: boolean }> = {
  js: { line: ['//'], block: [['/*', '*/']], quotes: `"'\``, regex: true },
  c: { line: ['//'], block: [['/*', '*/']], quotes: `"'` },
  css: { line: [], block: [['/*', '*/']], quotes: `"'` },
  html: { line: [], block: [['<!--', '-->']], quotes: '' },
  sql: { line: ['--'], block: [['/*', '*/']], quotes: `'"` },
  py: { line: ['#'], block: [], quotes: `"'`, triple: true },
};
export function dropComments(src: string, lang: string): { out: string; count: number } {
  const L = LANGS[lang];
  let [out, count, i] = ['', 0, 0];
  while (i < src.length) {
    const c = src[i];
    if (L.quotes.includes(c)) {
      const three = L.triple && src.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
      let j = i + three.length;
      while (j < src.length && !src.startsWith(three, j)) { if (src[j] === '\\' && lang !== 'sql') j++; else if (three.length === 1 && c !== '`' && src[j] === '\n' && lang !== 'sql') break; j++; }
      j = Math.min(src.length, j + (src.startsWith(three, j) ? three.length : 0));
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (L.regex && c === '/' && src[i + 1] !== '/' && src[i + 1] !== '*' && /(^|[=(,:[!&|?{};+\-*%~^<>\n]|\b(return|typeof|case|in|of|do|else|void|delete))\s*$/.test(out.slice(-40))) {
      const m = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/.exec(src.slice(i, i + 5000));
      if (m) { out += m[0]; i += m[0].length; continue; }
    }
    const b = L.block.find(([o]) => src.startsWith(o, i));
    if (b) {
      const e = src.indexOf(b[1], i + b[0].length);
      if (e < 0) throw new Error(`The comment ${b[0]} in line ${src.slice(0, i).split('\n').length} is never closed.`);
      const t = src.slice(i, e + b[1].length);
      if (/^(\/\*!|<!--\[if)/.test(t)) out += t; else { count++; if (/\w$/.test(out) && /\w/.test(src[e + b[1].length] ?? '')) out += ' '; }
      i = e + b[1].length;
      continue;
    }
    const l = L.line.find((x) => src.startsWith(x, i));
    if (l && !(l === '#' && src.startsWith('#!', i) && i === 0) && !(l === '#' && i > 0 && !/\s|[)\]},:;]/.test(src[i - 1]))) {
      count++;
      const e = src.indexOf('\n', i);
      i = e < 0 ? src.length : e;
      continue;
    }
    out += c;
    i++;
  }
  return { out, count };
}

const MIT = (y: string, n: string) => `MIT License\n\nCopyright (c) ${y} ${n}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.`;
const ISC = (y: string, n: string) => `ISC License\n\nCopyright (c) ${y} ${n}\n\nPermission to use, copy, modify, and/or distribute this software for any\npurpose with or without fee is hereby granted, provided that the above\ncopyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH\nREGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY\nAND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,\nINDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM\nLOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR\nOTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR\nPERFORMANCE OF THIS SOFTWARE.`;
const BSD = (y: string, n: string, three: boolean) => `BSD ${three ? 3 : 2}-Clause License\n\nCopyright (c) ${y}, ${n}\n\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are met:\n\n1. Redistributions of source code must retain the above copyright notice, this\n   list of conditions and the following disclaimer.\n\n2. Redistributions in binary form must reproduce the above copyright notice,\n   this list of conditions and the following disclaimer in the documentation\n   and/or other materials provided with the distribution.\n${three ? '\n3. Neither the name of the copyright holder nor the names of its\n   contributors may be used to endorse or promote products derived from\n   this software without specific prior written permission.\n' : ''}\nTHIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\nAND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\nIMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE\nDISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE\nFOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL\nDAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR\nSERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER\nCAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,\nOR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE\nOF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;
const UNLICENSE = `This is free and unencumbered software released into the public domain.\n\nAnyone is free to copy, modify, publish, use, compile, sell, or\ndistribute this software, either in source code form or as a compiled\nbinary, for any purpose, commercial or non-commercial, and by any\nmeans.\n\nIn jurisdictions that recognize copyright laws, the author or authors\nof this software dedicate any and all copyright interest in the\nsoftware to the public domain. We make this dedication for the benefit\nof the public at large and to the detriment of our heirs and\nsuccessors. We intend this dedication to be an overt act of\nrelinquishment in perpetuity of all present and future rights to this\nsoftware under copyright law.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.\nIN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR\nOTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,\nARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR\nOTHER DEALINGS IN THE SOFTWARE.\n\nFor more information, please refer to <https://unlicense.org>`;

const specs: Specs = {
  'glob-tester': {
    fields: [area('g', 'Patterns, one per line', 'src/**/*.{ts,tsx}\n!**/*.test.ts', { rows: 4, hint: 'A ! at the start takes files out again.' }), area('p', 'Paths, one per line', 'src/app.ts\nsrc/ui/Button.tsx\nsrc/ui/Button.test.ts\nREADME.md', { rows: 7 })],
    run: ({ s }) => {
      const g = linesOf(s.g).map((l) => l.trim()).filter(Boolean).map((l) => ({ l, not: l.startsWith('!'), re: globRegex(l.replace(/^!/, '').replace(/^\.?\//, '')) }));
      if (!g.length) throw new Error('Enter at least one pattern.');
      const p = linesOf(s.p).map((l) => l.trim()).filter(Boolean);
      const yes = 'Yes';
      const rows = p.map((x): Cell[] => { let last: (typeof g)[number] | null = null; for (const y of g) if (y.re.test(x.replace(/^\.?\//, ''))) last = y; return [x, last && !last.not ? yes : 'No', last ? last.l : '–']; });
      const hit = rows.filter((r) => r[1] === yes).map((r) => String(r[0]));
      return { rows: [['Matches', `${hit.length} of ${p.length}`]], text: hit.join('\n') || undefined, textLabel: 'Matching paths', table: { caption: 'All paths', head: ['Path', 'Matches', 'Decided by'], rows } };
    },
    about: {
      seo: 'Glob Tester: Test File Patterns Online',
      intro: 'A glob tester that shows which paths match patterns such as src/**/*.ts, with braces, ranges and exclusions, and which pattern decided each one.',
      notes: ['* stands for anything within one folder, ** for any number of folders, ? for one sign.', '{ts,tsx} offers a choice, [abc] one of the letters, [!a] anything but a.', 'The last pattern that matches decides, so put exclusions at the end.'],
      example: 'src/**/*.ts\nsrc/app.ts and src/ui/a.ts',
      faq: [['Does src/**/*.ts match src/app.ts?', 'Yes, ** can also stand for no folder at all.'], ['Is this the same as .gitignore?', 'Close, but there a name without a slash matches in every folder. Write **/name here.'], ['Do hidden files match?', 'Here yes. Many shells and tools leave out names starting with a dot unless told otherwise.']],
    },
  },
  'css-specificity-calculator': {
    fields: [area('c', 'Selectors, one per line', '#nav .item a:hover\nul li.active\n:is(#main, .box) p\na', { rows: 7 })],
    run: ({ s }) => {
      const list = linesOf(s.c).flatMap((l) => splitTop(l.replace(/\{.*$/, ''))).filter(Boolean);
      if (!list.length || list.length > 2000) throw new Error('Enter between 1 and 2,000 selectors.');
      const r = list.map((x) => ({ x, n: specificity(x) })).map((v, i) => ({ ...v, i })).sort((a, b) => b.n[0] - a.n[0] || b.n[1] - a.n[1] || b.n[2] - a.n[2] || b.i - a.i);
      return { rows: [['Strongest', { show: `${r[0].x}`, copy: r[0].x }], ['Its weight', r[0].n.join('-')]], table: { caption: 'Strongest first', head: ['Selector', 'Weight', 'Ids', 'Classes', 'Elements'], rows: r.map((v) => [v.x, v.n.join('-'), ...v.n]) } };
    },
    about: {
      seo: 'CSS Specificity Calculator: Which Rule Wins?',
      intro: 'A CSS specificity calculator that weighs selectors by ids, classes and elements, sorts them by strength and understands :is(), :where(), :not() and :has().',
      notes: ['Compare from left to right: one id beats any number of classes.', ':where() counts nothing. :is(), :not() and :has() count as their strongest part.', 'If two are equally strong, the later one wins.'],
      example: '#nav .item a:hover\n1-2-1',
      faq: [['What beats an id?', 'An inline style, and !important. Cascade layers are weighed before specificity too.'], ['Why does my rule not work?', 'Mostly a stronger selector is set elsewhere. Compare both here, or look at the crossed-out lines in the browser tools.'], ['How do I keep specificity low?', 'Use single classes, or wrap ids and long parts in :where().']],
    },
  },
  'html-minifier': {
    fields: [area('h', 'HTML', '<!DOCTYPE html>\n<html>\n  <head>\n    <title>Hello</title>\n    <!-- note -->\n  </head>\n  <body>\n    <p class="a">\n      Hello   <b>world</b>\n    </p>\n    <pre>  keep\n  this</pre>\n  </body>\n</html>', { rows: 10 }), check('c', 'Remove comments', true), check('q', 'Leave out quotes where allowed', false)],
    run: ({ s, b }) => {
      const keep: string[] = [];
      const hold = (t: string) => `\u0000${keep.push(t) - 1}\u0000`;
      let h = s.h.replace(/\u0000/g, '').replace(/<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (m, t: string) => hold(/^style$/i.test(t) ? m.replace(/(>)([\s\S]*)(<\/style\s*>)$/i, (_, x: string, css: string, y: string) => x + dropComments(css, 'css').out.replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/;}/g, '}').trim() + y) : m));
      h = h.replace(/<!--[\s\S]*?-->/g, (m) => (b.c && !/^<!--\[if|^<!--#/.test(m) ? '' : hold(m)));
      h = h.replace(/<[a-z/!][^<>"']*(?:(?:"[^"]*"|'[^']*')[^<>"']*)*>/gi, (t) => hold(t.replace(/"[^"]*"|'[^']*'|\s+/g, (m) => (/^\s/.test(m) ? ' ' : m)).replace(/ ?= ?(?=["'])/g, '=').replace(/ (\/?>)$/, '$1').replace(/="([^"\s=<>`']+)"(?=[ >])/g, (m, v: string) => (b.q && !v.endsWith('/') ? `=${v}` : m))));
      h = h.replace(/[\t\n\f\r ]+/g, ' ');
      const BLOCK = '(?:!doctype|pre|html|head|body|title|meta|link|base|div|p|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|section|article|header|footer|main|nav|aside|h[1-6]|form|fieldset|legend|blockquote|figure|figcaption|hr|address|details|summary|option|select|template|script|style|noscript|br)';
      const isBlock = (i: string) => new RegExp(`^</?${BLOCK}[\\s>/]`, 'i').test(keep[Number(i)]);
      // Two passes: one match would eat the space that belongs to the next tag.
      h = h.replace(/ \u0000(\d+)\u0000/g, (m, i: string) => (isBlock(i) ? m.slice(1) : m)).replace(/\u0000(\d+)\u0000 /g, (m, i: string) => (isBlock(i) ? m.slice(0, -1) : m)).trim();
      const out = h.replace(/\u0000(\d+)\u0000/g, (_, i: string) => keep[Number(i)]);
      return { rows: saved(s.h, out), text: out, textLabel: 'Minified', file: 'index.min.html' };
    },
    about: {
      seo: 'HTML Minifier: Compress HTML Online',
      intro: 'An HTML minifier that removes comments, indents and extra spaces, tidies style blocks, and leaves pre, textarea and scripts exactly as they are.',
      notes: ['Between words and inline tags one space is kept, so “Hello <b>world</b>” still reads right.', 'Around blocks such as div and p, spaces are dropped, because browsers do not show them.', 'Scripts stay untouched. Minify them with your build tool.'],
      example: '<p>\n  Hello\n</p>\n<p>Hello</p>',
      faq: [['Is it worth it with gzip?', 'A little. Gzip already shrinks repeated spaces, so expect 2 to 10 per cent more.'], ['Can it break my page?', 'Only if your CSS shows spaces, as white-space: pre does. Check such places.'], ['How do I make HTML readable again?', 'With the HTML formatter.']],
    },
  },
  'html-tag-remover': {
    fields: [area('h', 'HTML', '<h1>Hello</h1>\n<p>Tom &amp; <a href="https://example.com">Ann</a> say <b>hi</b>.<br>Bye.</p>\n<ul><li>One</li><li>Two</li></ul>\n<script>alert(1)</script>', { rows: 8 }), check('l', 'Keep the addresses of links', false), check('b', 'Keep line breaks', true)],
    run: ({ s, b }) => {
      const E: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', euro: '€', pound: '£', laquo: '«', raquo: '»', middot: '·', times: '×', deg: '°', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ntilde: 'ñ' };
      const tags = s.h.match(/<\/?[a-z][^>]*>/gi)?.length ?? 0;
      const t = s.h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/\s+/g, ' ')
        .replace(/<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>(.*?)<\/a>/gi, (_, a: string | undefined, c: string | undefined, x: string) => (b.l ? `${x} (${a ?? c})` : x))
        .replace(/<li\b[^>]*>/gi, '\n- ').replace(/<br\b[^>]*>/gi, '\n').replace(/<\/?(p|div|h[1-6]|ul|ol|table|section|article|header|footer|blockquote|pre|form|main|nav|aside|figure|hr)\b[^>]*>/gi, '\n\n').replace(/<\/?tr\b[^>]*>/gi, '\n').replace(/<\/t[dh]>/gi, '\t')
        .replace(/<\/?[a-z!][^>]*>/gi, '')
        .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w+);/gi, (m, e: string) => { if (e[0] !== '#') return E[e] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : m; })
        .replace(/[ \u00a0]+/g, ' ').replace(/ *(\n|\t) */g, '$1').replace(/\t+(?=\n|$)/g, '').replace(/\n(?:\n+)(?=- )/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      const out = b.b ? t : t.replace(/\s+/g, ' ');
      return { rows: [['Tags removed', tags], ['Words left', out.split(/\s+/).filter(Boolean).length]], text: out, textLabel: 'Text', file: 'text.txt', note: out ? undefined : 'Nothing is left. The HTML holds only tags, scripts or comments.' };
    },
    about: {
      seo: 'HTML Tag Remover: Strip HTML to Plain Text',
      intro: 'An HTML tag remover that turns HTML into readable plain text, with paragraphs, lists and signs such as &amp; put right, and scripts and styles left out.',
      notes: ['Paragraphs and headings are set apart by an empty line, and list items get a dash.', 'Scripts, styles and comments go with their content.', 'Signs written as codes, such as &amp;amp; and &amp;euro;, are turned back.'],
      example: '<p>Tom &amp; <b>Ann</b></p>\nTom & Ann',
      faq: [['Is this safe against harmful code?', 'It is meant for reading. To clean HTML for showing it on a page, use a sanitizer such as DOMPurify.'], ['Can I keep bold and links?', 'Use the HTML to Markdown converter.'], ['Does it load pictures or links?', 'No. The HTML is only read as text.']],
    },
  },
  'code-comment-remover': {
    fields: [area('c', 'Code', '// Greets\nconst url = "https://example.com"; // not a comment inside\n/* old\n   code */\nconst re = /\\/\\*x/;\nconsole.log(url);', { rows: 9 }), select('l', 'Language', [['js', 'JavaScript, TypeScript'], ['c', 'C, C++, Java, C#, Go, Rust, PHP'], ['css', 'CSS, SCSS'], ['html', 'HTML, XML'], ['sql', 'SQL'], ['py', 'Python, shell, YAML']]), check('e', 'Remove empty lines left behind', true)],
    run: ({ s, b }) => {
      const src = s.c.replace(/\r\n?/g, '\n');
      const { out, count } = dropComments(src, s.l);
      const text1 = b.e ? out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '') : out.replace(/[ \t]+$/gm, '');
      return { rows: [['Comments removed', count]], text: text1, textLabel: 'Code', note: count ? undefined : 'No comments were found. Is the language right?' };
    },
    about: {
      seo: 'Code Comment Remover: JS, CSS, HTML, SQL, Python',
      intro: 'A comment remover that strips comments from code in many languages and leaves text in quotes, addresses and regular expressions untouched.',
      notes: ['https:// inside a text is not mistaken for a comment.', 'Comments that begin with /*! are kept. They hold licences.', 'Text in three quotes in Python is kept, since it can be a value.'],
      example: 'let a = 1; // one\nlet a = 1;',
      faq: [['Will the code still work?', 'Yes, comments have no effect. Exceptions are notes for tools, such as eslint-disable or # type: ignore.'], ['Is my code uploaded?', 'No. It is read in your browser only.'], ['Does it handle template strings?', 'Yes, everything between backticks stays, including code in ${ }.']],
    },
  },
  'indentation-converter': {
    fields: [area('c', 'Code', 'function a() {\n\tif (true) {\n\t\treturn 1;\n\t}\n}', { rows: 9 }), select('t', 'Change to', [['2', '2 spaces'], ['4', '4 spaces'], ['8', '8 spaces'], ['tab', 'Tabs']]), num('w', 'Now, one level is (spaces)', '', { min: 1, max: 16, int: true, optional: true, hint: 'Blank to find it out.' })],
    run: ({ n, s }) => {
      const lines = s.c.replace(/\r\n?/g, '\n').split('\n');
      const lead = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0]);
      const tabs = lead.filter((l) => l.includes('\t')).length;
      const spaces = lead.filter((l) => l && !l.includes('\t')).map((l) => l.length);
      // The step most often seen between neighbouring lines.
      const steps = new Map<number, number>();
      spaces.forEach((x, i) => { const d = Math.abs(x - (spaces[i - 1] ?? 0)); if (d > 1) steps.set(d, (steps.get(d) ?? 0) + 1); });
      const w = Number.isNaN(n.w) ? ([...steps].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? spaces[0] ?? 4) : n.w;
      const unit = s.t === 'tab' ? '\t' : ' '.repeat(Number(s.t));
      const out = lines.map((l) => { const m = /^[ \t]*/.exec(l)![0]; if (!l.trim()) return ''; let col = 0; for (const c of m) col = c === '\t' ? (Math.floor(col / w) + 1) * w : col + 1; return unit.repeat(Math.floor(col / w)) + ' '.repeat(col % w) + l.slice(m.length); }).join('\n');
      return { rows: [['Found', tabs && spaces.length ? 'Tabs and spaces mixed' : tabs ? 'Tabs' : spaces.length ? `${w} spaces` : 'No indent'], ['Lines', lines.length]], text: out, textLabel: 'Code' };
    },
    about: {
      seo: 'Tabs to Spaces Converter (and Back)',
      intro: 'An indentation converter that changes tabs to spaces, spaces to tabs, or 4 spaces to 2, finds the present width by itself and leaves the code alone.',
      notes: ['Only the start of each line is changed. Tabs inside a line stay.', 'Odd spaces for lining things up are kept.', 'Spaces in lines that are otherwise empty are removed.'],
      example: 'Tab, return 1;\nTwo spaces, return 1;',
      faq: [['Tabs or spaces?', 'Follow the project. Python and most JavaScript use spaces, Go uses tabs.'], ['How do I set it for a whole project?', 'With an .editorconfig file, for which there is a generator here.'], ['Why does Python complain?', 'It does not accept tabs and spaces mixed. Convert the file to 4 spaces.']],
    },
  },
  'sql-in-clause-generator': {
    fields: [area('v', 'Values', '101\n102\n103\n102', { rows: 7, hint: 'One per line, or separated by commas or tabs.' }), text('c', 'Column', 'id', { optional: true }), select('q', 'Quotes', [['auto', 'Only if not all are numbers'], ['yes', 'Always'], ['no', 'Never']]), num('n', 'At most per list', 1000, { min: 1, max: 100000, int: true, hint: 'Oracle allows 1,000.' }), check('u', 'Remove repeats', true), check('x', 'NOT IN', false)],
    run: ({ n, s, b }) => {
      const all = (s.v.includes('\n') ? linesOf(s.v) : s.v.split(/[,;\t]/)).map((x) => x.trim().replace(/[,;]$/, '').replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean);
      if (!all.length) throw new Error('Enter at least one value.');
      const v = b.u ? [...new Set(all)] : all;
      const num1 = v.every((x) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(x));
      const quote = s.q === 'yes' || (s.q === 'auto' && !num1);
      const out = v.map((x) => (quote ? `'${x.replace(/'/g, "''")}'` : x));
      const parts: string[] = [];
      for (let i = 0; i < out.length; i += n.n) parts.push(`${s.c.trim() ? `${s.c.trim()} ` : ''}${b.x ? 'NOT ' : ''}IN (${out.slice(i, i + n.n).join(', ')})`);
      return { rows: [['Values', v.length], ...((all.length > v.length ? [['Repeats removed', all.length - v.length]] : []) as [string, Cell][])], text: parts.length > 1 ? `(${parts.join(b.x ? '\n AND ' : '\n OR ')})` : parts[0], textLabel: 'SQL', note: b.x ? 'NOT IN finds nothing if the column or the list holds NULL.' : undefined };
    },
    about: {
      seo: 'SQL IN Clause Generator from a List',
      intro: 'An SQL IN clause generator that turns a column from Excel or a list of ids into IN (…), with quotes where needed, no repeats and split into parts.',
      notes: ['Values with leading zeros count as text, so they get quotes.', 'Apostrophes are doubled: O\'Brien becomes \'O\'\'Brien\'.', 'Long lists are split and joined with OR, since Oracle allows 1,000 values per list.'],
      example: '101, 102, 103\nid IN (101, 102, 103)',
      faq: [['Is it safe to build SQL this way?', 'For your own queries, yes. In a program use parameters, so that nobody can slip in commands.'], ['How many values are fine?', 'With several thousand, a temporary table and a join is faster.'], ['Why does NOT IN return nothing?', 'There is a NULL in the list. Use NOT EXISTS instead.']],
    },
  },
  'license-generator': {
    fields: [select('l', 'Licence', [['MIT', 'MIT: do what you like, keep the notice'], ['BSD-3-Clause', 'BSD 3-Clause: like MIT, no use of your name'], ['BSD-2-Clause', 'BSD 2-Clause: like MIT'], ['ISC', 'ISC: like MIT, shorter'], ['Unlicense', 'Unlicense: no conditions at all']]), text('n', 'Holder', 'Asha Kumar'), text('y', 'Year', '2026')],
    run: ({ s }) => {
      if (!/^\d{4}(\s*[-–,]\s*(\d{4}|present))*$/.test(s.y.trim())) throw new Error('Write the year like 2026 or 2020-2026.');
      const [y, n] = [s.y.trim(), clean(s.n)];
      const t = { MIT: MIT(y, n), ISC: ISC(y, n), 'BSD-2-Clause': BSD(y, n, false), 'BSD-3-Clause': BSD(y, n, true), Unlicense: UNLICENSE }[s.l]!;
      return { text: t, textLabel: 'LICENSE', file: 'LICENSE.txt', rows: [['In package.json', `"license": "${s.l}"`], ['At the top of a file', `SPDX-License-Identifier: ${s.l}`]] };
    },
    about: {
      seo: 'License Generator: MIT, BSD, ISC, Unlicense',
      intro: 'A licence generator that fills in the MIT, BSD, ISC or Unlicense text with your name and year, ready to save as the LICENSE file of your project.',
      notes: ['Save the text as LICENSE in the main folder. GitHub then shows it beside the project.', 'Without a licence nobody may use your code, even if they can read it.', 'For Apache 2.0 and the GPL take the long texts from apache.org and gnu.org, unchanged.'],
      example: 'MIT, Asha Kumar, 2026\nCopyright (c) 2026 Asha Kumar',
      faq: [['Which licence should I take?', 'MIT, if you do not mind what others do with it. The GPL, if changes must stay open.'], ['Must I update the year?', 'No. The year of the first release is enough.'], ['Can I change the licence later?', 'For new versions yes, if you wrote everything or all authors agree. Old versions keep theirs.']],
    },
  },
  'editorconfig-generator': {
    fields: [select('i', 'Indent', [['s2', '2 spaces'], ['s4', '4 spaces'], ['tab', 'Tabs']]), select('e', 'Line ends', [['lf', 'LF (Mac, Linux)'], ['crlf', 'CRLF (Windows)']]), num('m', 'Longest line', '', { min: 40, max: 400, int: true, optional: true }), check('p', '4 spaces in Python', true), check('g', 'Tabs in Go and Makefiles', true), check('d', 'Keep spaces at line ends in Markdown', true)],
    run: ({ n, s, b }) => {
      const block = (g: string, i: string) => `[${g}]\n${i === 'tab' ? 'indent_style = tab' : `indent_style = space\nindent_size = ${i.slice(1)}`}`;
      return { text: ['root = true', `[*]\ncharset = utf-8\nend_of_line = ${s.e}\n${block('*', s.i).split('\n').slice(1).join('\n')}\ninsert_final_newline = true\ntrim_trailing_whitespace = true${Number.isNaN(n.m) ? '' : `\nmax_line_length = ${n.m}`}`, ...(b.p ? [block('*.py', 's4')] : []), ...(b.g ? [block('{*.go,go.mod,Makefile}', 'tab')] : []), ...(b.d ? ['[*.md]\ntrim_trailing_whitespace = false'] : [])].join('\n\n') + '\n', textLabel: '.editorconfig', file: 'editorconfig.txt' };
    },
    about: {
      seo: 'EditorConfig Generator (.editorconfig)',
      intro: 'An EditorConfig generator that writes the .editorconfig file for your project, so that every editor uses the same indent, line ends and encoding.',
      notes: ['Save it as .editorconfig, with the dot, in the main folder.', 'VS Code needs the extension “EditorConfig”. JetBrains, Visual Studio and many others read it as they are.', 'Two spaces at a line end mean a line break in Markdown, so they are kept there.'],
      example: '2 spaces, LF\nindent_style = space, indent_size = 2',
      faq: [['Does it change files I already have?', 'Only when you save them, and only in part. Use a formatter for the rest.'], ['Do I need Prettier as well?', 'It does more, and it reads .editorconfig.'], ['What does root = true do?', 'It stops editors from looking for more such files in the folders above.']],
    },
  },
  'conventional-commit-generator': {
    fields: [select('t', 'Kind', [['feat', 'feat: something new'], ['fix', 'fix: a bug'], ['docs', 'docs: only documentation'], ['refactor', 'refactor: same behaviour, other code'], ['perf', 'perf: faster'], ['test', 'test: tests'], ['build', 'build: build or dependencies'], ['ci', 'ci: automation'], ['style', 'style: only formatting'], ['chore', 'chore: anything else'], ['revert', 'revert: undo a commit']]), text('s', 'Part', '', { optional: true, hint: 'Such as api or login.' }), text('m', 'What it does', 'add search by phone number', { hint: 'As an order: add, not added.' }), area('b', 'Why', '', { rows: 3, optional: true }), text('x', 'What breaks for users', '', { optional: true }), text('i', 'Closes', '', { optional: true, hint: 'Such as 42, 57.' })],
    run: ({ s }) => {
      const scope = s.s.trim();
      if (scope && !/^[\w./-]+$/.test(scope)) throw new Error('The part may hold only letters, digits, hyphens, dots and slashes.');
      const m = clean(s.m).replace(/\.+$/, '');
      if (!m) throw new Error('Say what the commit does.');
      const br = clean(s.x);
      const wrap = (t: string) => t.split('\n').map((l) => { let [o, c] = ['', '']; for (const w of l.trim().split(/\s+/)) { if (c && c.length + w.length + 1 > 72) { o += `${c}\n`; c = w; } else c = c ? `${c} ${w}` : w; } return o + c; }).join('\n');
      const ids = s.i.match(/\d{1,9}/g) ?? [];
      const head = `${s.t}${scope ? `(${scope})` : ''}${br ? '!' : ''}: ${/^[A-Z][a-z]/.test(m) ? m[0].toLowerCase() + m.slice(1) : m}`;
      const t = [head, s.b.trim() && wrap(s.b.trim()), [br && `BREAKING CHANGE: ${br}`, ...ids.map((i) => `Closes #${i}`)].filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
      return { rows: [['First line', `${[...head].length} characters`], ['Next version', br ? 'Major, such as 1.4.2 to 2.0.0' : s.t === 'feat' ? 'Minor, such as 1.4.2 to 1.5.0' : s.t === 'fix' || s.t === 'perf' ? 'Patch, such as 1.4.2 to 1.4.3' : 'No new version']], text: t, textLabel: 'Commit message', note: [...head].length > 72 ? 'The first line is longer than 72 characters and will be cut in many views.' : /^(added|fixed|changed|updated|removed)\b/i.test(m) ? 'Write it as an order: add, fix, change, update or remove.' : undefined };
    },
    about: {
      seo: 'Conventional Commits Message Generator',
      intro: 'A conventional commit generator that builds messages such as feat(api): add search, with body, breaking changes and issues, and tells the next version.',
      notes: ['The first line should stay below 72 characters, better 50.', 'An exclamation mark before the colon marks a change that breaks something for users.', 'Tools such as semantic-release read these messages, set the version and write the changelog.'],
      example: 'feat, api, add search\nfeat(api): add search',
      faq: [['What is the difference between chore and build?', 'build is about how the project is put together, with dependencies. chore is the rest that changes no code for users.'], ['Is refactor a new version?', 'No, as nothing changes for users.'], ['Can I use other kinds?', 'Yes. The standard fixes only feat and fix.']],
    },
  },
  'dockerfile-generator': {
    fields: [select('k', 'Project', [['node', 'Node.js server'], ['static', 'Website built with Node.js'], ['python', 'Python'], ['go', 'Go'], ['java', 'Java (Maven)'], ['rust', 'Rust']]), num('p', 'Port', 3000, { min: 1, max: 65535, int: true }), text('s', 'Start with', 'node server.js', { when: (r) => r.k === 'node' || r.k === 'python' }), select('m', 'Package manager', ['npm', 'pnpm', 'yarn'], 'npm', { when: (r) => r.k === 'node' || r.k === 'static' }), text('o', 'Folder with the built site', 'dist', { when: (r) => r.k === 'static' })],
    run: ({ n, s }) => {
      const cmd = JSON.stringify(clean(s.s ?? 'node server.js').split(' ')).replace(/","/g, '", "');
      const out1 = (s.o ?? 'dist').trim().replace(/^\.?\/|\/$/g, '');
      if (!/^[\w./-]+$/.test(out1)) throw new Error('The folder may hold only letters, digits, hyphens, dots and slashes.');
      const lock = { npm: 'package.json package-lock.json', pnpm: 'package.json pnpm-lock.yaml', yarn: 'package.json yarn.lock' }[s.m ?? 'npm']!;
      const pre = s.m === 'npm' || !s.m ? '' : 'RUN corepack enable\n';
      const inst = (prod: boolean) => ({ npm: `npm ci${prod ? ' --omit=dev' : ''}`, pnpm: `pnpm install --frozen-lockfile${prod ? ' --prod' : ''}`, yarn: `yarn install --frozen-lockfile${prod ? ' --production' : ''}` })[s.m ?? 'npm']!;
      const run1 = { npm: 'npm run', pnpm: 'pnpm', yarn: 'yarn' }[s.m ?? 'npm']!;
      const t = {
        node: `FROM node:22-alpine\nWORKDIR /app\nENV NODE_ENV=production\n${pre}COPY ${lock} ./\nRUN ${inst(true)}\nCOPY . .\nUSER node\nEXPOSE ${n.p}\nCMD ${cmd}`,
        static: `FROM node:22-alpine AS build\nWORKDIR /app\n${pre}COPY ${lock} ./\nRUN ${inst(false)}\nCOPY . .\nRUN ${run1} build\n\nFROM nginx:alpine\nCOPY --from=build /app/${out1} /usr/share/nginx/html\nEXPOSE 80`,
        python: `FROM python:3.13-slim\nWORKDIR /app\nENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nRUN useradd --create-home app\nUSER app\nEXPOSE ${n.p}\nCMD ${cmd}`,
        go: `FROM golang:1.24-alpine AS build\nWORKDIR /src\nCOPY go.mod go.sum ./\nRUN go mod download\nCOPY . .\nRUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /app .\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /app /app\nEXPOSE ${n.p}\nENTRYPOINT ["/app"]`,
        java: `FROM maven:3-eclipse-temurin-21 AS build\nWORKDIR /src\nCOPY pom.xml .\nRUN mvn -q dependency:go-offline\nCOPY src ./src\nRUN mvn -q package -DskipTests\n\nFROM eclipse-temurin:21-jre-alpine\nRUN adduser -D app\nUSER app\nCOPY --from=build /src/target/*.jar /app.jar\nEXPOSE ${n.p}\nENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app.jar"]`,
        rust: `FROM rust:1-slim AS build\nWORKDIR /src\nCOPY . .\nRUN cargo install --path . --root /out\n\nFROM debian:stable-slim\nRUN useradd --create-home app\nUSER app\nCOPY --from=build /out/bin/ /usr/local/bin/\nEXPOSE ${n.p}\n# Put the name of your program here\nCMD ["app"]`,
      }[s.k]!;
      const port = s.k === 'static' ? 80 : n.p;
      return { text: t, textLabel: 'Dockerfile', file: 'Dockerfile.txt', table: { caption: 'Next', head: ['What', 'Command'], rows: [['Build', 'docker build -t myapp .'], ['Run', `docker run --rm -p ${n.p}:${port} myapp`], ['.dockerignore', { node: 'node_modules, .git, .env, dist', static: 'node_modules, .git, .env, dist', python: '.venv, __pycache__, .git, .env', go: '.git, .env', java: 'target, .git, .env', rust: 'target, .git, .env' }[s.k]!]] } };
    },
    about: {
      seo: 'Dockerfile Generator: Node, Python, Go, Java',
      intro: 'A Dockerfile generator for Node.js, Python, Go, Java, Rust and static sites, with small images, cached dependencies and a user without root rights.',
      notes: ['The list of packages is copied before the code. That way Docker installs them again only when the list changes.', 'Go, Java, Rust and websites use two stages, so the build tools do not end up in the image.', 'Always add a .dockerignore, or passwords in .env get copied too.'],
      example: 'Node.js, port 3000\nFROM node:22-alpine',
      faq: [['Alpine or slim?', 'Alpine is smaller, but some packages have trouble with its C library. If one does not install, take slim.'], ['Why does my app not answer?', 'It must listen on 0.0.0.0, not on localhost, or it cannot be reached from outside the container.'], ['How do I pass passwords?', 'At the start, with --env-file, and never in the Dockerfile.']],
    },
  },
  'ssh-config-generator': {
    fields: [text('h', 'Short name', 'myserver'), text('a', 'Address', '203.0.113.10'), text('u', 'User', 'deploy', { optional: true }), num('p', 'Port', 22, { min: 1, max: 65535, int: true }), text('k', 'Key file', '~/.ssh/id_ed25519', { optional: true }), text('j', 'By way of', '', { optional: true, hint: 'A server in between, such as user@gate.example.com.' }), num('l', 'Bring port here', '', { min: 1, max: 65535, int: true, optional: true, hint: 'Such as 5432 for a database.' }), check('s', 'Keep the connection alive', true)],
    run: ({ n, s, b }) => {
      if (/[\s*?!,]/.test(s.h.trim())) throw new Error('The short name may not hold spaces, commas or the signs * ? !.');
      if (/\s/.test(s.a.trim())) throw new Error('The address may not hold spaces.');
      const L = [`Host ${s.h.trim()}`, `HostName ${s.a.trim()}`, s.u.trim() && `User ${s.u.trim()}`, n.p !== 22 && `Port ${n.p}`, s.k.trim() && `IdentityFile ${/\s/.test(s.k.trim()) ? `"${s.k.trim()}"` : s.k.trim()}`, s.k.trim() && 'IdentitiesOnly yes', s.j.trim() && `ProxyJump ${s.j.trim()}`, !Number.isNaN(n.l) && `LocalForward ${n.l} localhost:${n.l}`, b.s && 'ServerAliveInterval 60'].filter(Boolean) as string[];
      return { text: `${L[0]}\n${L.slice(1).map((l) => `    ${l}`).join('\n')}`, textLabel: '~/.ssh/config', table: { caption: 'Then use', head: ['What', 'Command'], rows: [['Connect', `ssh ${s.h.trim()}`], ['Copy a file', `scp file.txt ${s.h.trim()}:`], ['Send your key once', `ssh-copy-id ${s.k.trim() ? `-i ${s.k.trim()}.pub ` : ''}${s.h.trim()}`]] } };
    },
    about: {
      seo: 'SSH Config Generator (~/.ssh/config)',
      intro: 'An SSH config generator that writes an entry for ~/.ssh/config with user, port, key and jump host, so that “ssh myserver” is all you need to type.',
      notes: ['Add the text to the file ~/.ssh/config and protect it with chmod 600 ~/.ssh/config.', 'scp, rsync, Git and VS Code use the short name as well.', 'IdentitiesOnly stops SSH from trying all your keys, which some servers answer with a ban.'],
      example: 'myserver, 203.0.113.10, deploy\nssh myserver',
      faq: [['How do I make a key?', 'ssh-keygen -t ed25519. Give only the file ending in .pub to others.'], ['What is a jump host?', 'A server you must pass through to reach another that is not open to the internet.'], ['Can I use wildcards?', 'Yes, by hand. Host *.example.com holds for all servers there.']],
    },
  },
  'systemd-service-generator': {
    fields: [text('n', 'Name', 'myapp'), text('d', 'Description', 'My app'), text('c', 'Command', '/usr/bin/node /opt/myapp/server.js'), text('w', 'Folder', '/opt/myapp', { optional: true }), text('u', 'User', 'myapp', { optional: true }), text('e', 'Variables', 'NODE_ENV=production', { optional: true, hint: 'Separated by spaces.' }), select('r', 'If it stops', [['on-failure', 'Restart after errors'], ['always', 'Always restart'], ['no', 'Leave it']]), check('h', 'Shut off from the system', true)],
    run: ({ s, b }) => {
      const n = s.n.trim().replace(/\.service$/, '');
      if (!/^[\w@.-]+$/.test(n)) throw new Error('The name may hold only letters, digits, hyphens, dots and @.');
      if (!s.c.trim().startsWith('/')) throw new Error('The command must start with a full path, such as /usr/bin/node. Find it with “which node”.');
      if (s.w.trim() && !s.w.trim().startsWith('/')) throw new Error('The folder must be a full path.');
      const env = s.e.trim() ? (s.e.match(/[A-Za-z_]\w*=(?:"[^"]*"|\S*)/g) ?? []) : [];
      if (s.e.trim() && !env.length) throw new Error('Write variables like NODE_ENV=production.');
      const t = `[Unit]\nDescription=${clean(s.d)}\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nExecStart=${clean(s.c)}\n${[s.w.trim() && `WorkingDirectory=${s.w.trim()}`, s.u.trim() && `User=${s.u.trim()}`, ...env.map((x) => `Environment=${x}`), s.r !== 'no' && `Restart=${s.r}\nRestartSec=5`, b.h && 'NoNewPrivileges=true\nPrivateTmp=true\nProtectSystem=full\nProtectHome=true'].filter(Boolean).join('\n')}\n\n[Install]\nWantedBy=multi-user.target`;
      return { text: t, textLabel: `/etc/systemd/system/${n}.service`, file: `${n}.service`, table: { caption: 'Then run', head: ['What', 'Command'], rows: [['Read the new file', 'sudo systemctl daemon-reload'], ['Start now and at every boot', `sudo systemctl enable --now ${n}`], ['How is it?', `systemctl status ${n}`], ['Follow the log', `journalctl -u ${n} -f`]] }, note: s.u.trim() ? undefined : 'Without a user the program runs as root. Give it one of its own.' };
    },
    about: {
      seo: 'Systemd Service Generator (.service File)',
      intro: 'A systemd service generator that writes a unit file to run your program in the background, start it at boot, restart it after errors and limit its rights.',
      notes: ['The command needs the full path to the program. Aliases and ~ do not work.', 'Make the user first: sudo useradd --system --shell /usr/sbin/nologin myapp.', 'If your program lies below /home, untick the box, since ProtectHome hides those folders.'],
      example: 'myapp, /usr/bin/node server.js\nmyapp.service',
      faq: [['Where does the output go?', 'Into the journal. Read it with journalctl -u myapp.'], ['Why does it fail with 203/EXEC?', 'The path is wrong, or the file may not be run.'], ['How do I run something every night?', 'With a systemd timer or with cron. There is a cron generator here.']],
    },
  },
};

export default specs;
