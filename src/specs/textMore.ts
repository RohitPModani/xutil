import { marked, type Token, type Tokens } from 'marked';
import { luhn } from './crypto';
import { area, check, fix, linesOf, num, percent, pos, select, type Cell, type Specs } from './engine';

/* ---- Redactor ----------------------------------------------------------- */

type Hit = [start: number, end: number];
/** Cuts trailing groups off a match until the rest passes, as “4111 1111 1111 1111 20” holds a card. */
const trimTo = (m: string, ok: (compact: string) => boolean): string => {
  let t = m;
  for (;;) {
    if (ok(t.replace(/[ -]/g, ''))) return t;
    const i = Math.max(t.lastIndexOf(' '), t.lastIndexOf('-'));
    if (i < 0) return '';
    t = t.slice(0, i);
  }
};
const cardOk = (c: string) => /^\d{13,19}$/.test(c) && luhn(c);
/** ISO 13616: the check digits make the whole number 1 modulo 97. */
const ibanOk = (c: string) => {
  if (c.length < 15 || c.length > 34) return false;
  let r = 0;
  for (const ch of (c.slice(4) + c.slice(0, 4)).toUpperCase()) {
    const v = parseInt(ch, 36);
    r = (v > 9 ? r * 100 + v : r * 10 + v) % 97;
  }
  return r === 1;
};
// ponytail: no IPv6 with an IPv4 tail (::ffff:192.0.2.1); the IPv4 part is still caught by itself.
const v6Ok = (s: string) => {
  const halves = s.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((h) => (h ? h.split(':') : []));
  if (!groups.length || !groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return false;
  return halves.length === 2 ? groups.length <= 7 : groups.length === 8;
};
const ssnOk = (s: string) => !/^(?:000|666|9)/.test(s) && s.slice(4, 6) !== '00' && s.slice(7) !== '0000';
const phoneOk = (m: string) => {
  if (/^(?:19|20)\d{2}[-.]\d{1,2}[-.]\d{1,2}(?!\d)/.test(m) || /^\d{1,2}[-.]\d{1,2}[-.](?:19|20)\d{2}(?!\d)/.test(m)) return false; // dates
  return !/^\d+\.\d+$/.test(m) && !/^\d{1,3}(?:\.\d{1,4}){3}$/.test(m); // a decimal number, or a dotted version or address
};
/** Walks out from each @, so a long run of letters costs nothing. ponytail: ASCII addresses only. */
const emails = (t: string): Hit[] => {
  const out: Hit[] = [];
  for (let at = t.indexOf('@'); at >= 0; at = t.indexOf('@', at + 1)) {
    let a = at;
    while (a > 0 && at - a < 64 && /[\w.%+-]/.test(t[a - 1])) a--;
    let b = at + 1;
    while (b < t.length && b - at < 254 && /[A-Za-z0-9.-]/.test(t[b])) b++;
    while (a < at && t[a] === '.') a++;
    while (b > at + 1 && /[.-]/.test(t[b - 1])) b--;
    if (a < at && /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(t.slice(at + 1, b))) out.push([a, b]);
  }
  return out;
};
const find = (t: string, re: RegExp, keep: (m: string) => string): Hit[] =>
  [...t.matchAll(re)].flatMap((m): Hit[] => {
    const kept = keep(m[0]);
    return kept ? [[m.index, m.index + kept.length]] : [];
  });
const same = (ok: (m: string) => boolean) => (m: string) => (ok(m) ? m : '');

/** In order of claim: a link keeps the email inside it, a card is not read as a phone number. */
const KINDS: [k: string, tag: string, row: string, hits: (t: string) => Hit[]][] = [
  ['u', 'URL', 'Links', (t) => find(t, /(?<!\w)(?:https?:\/\/|www\.)[^\s<>"]+/gi, (m) => m.replace(/[.,;:!?)\]'’]+$/, ''))],
  ['e', 'EMAIL', 'Email addresses', emails],
  ['b', 'IBAN', 'IBANs', (t) => find(t, /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![A-Za-z0-9])/gi, (m) => trimTo(m, ibanOk))],
  ['c', 'CARD', 'Card numbers', (t) => find(t, /(?<![\d.])\d(?:[ -]?\d){12,18}(?!\d)/g, (m) => trimTo(m, cardOk))],
  ['s', 'SSN', 'Social security numbers', (t) => find(t, /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g, same(ssnOk))],
  ['i', 'IP', 'IP addresses', (t) => [...find(t, /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/g, same((m) => m.split('.').every((p) => Number(p) <= 255))), ...find(t, /(?<![\w:.])[0-9a-f:]{2,45}(?![\w:])/gi, same(v6Ok))]],
  ['p', 'PHONE', 'Phone numbers', (t) => find(t, /(?<![\w+.]|\d[ .-])\+?\(?\d(?:[ .()-]{0,2}\d){6,14}(?![ .-]?\d|\w)/g, same(phoneOk))],
];

const REDACT = `Hi Priya,

Please refund Tomasz Novak. His email is tomasz.novak@example.com and his mobile is +44 7700 900123.
He paid with card 4111 1111 1111 1111 from IP 203.0.113.42 (or 2001:db8::8a2e:370:7334).
Bank: GB82 WEST 1234 5698 7654 32. US SSN on file: 078-05-1120.
Order page: https://shop.example.com/orders/58213?ref=mail`;

/* ---- Markdown ----------------------------------------------------------- */

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', mdash: '—', ndash: '–', hellip: '…' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, e: string) => {
    if (e[0] !== '#') return Object.hasOwn(NAMED, e.toLowerCase()) ? NAMED[e.toLowerCase()] : all;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : all;
  });
const untag = (s: string) => s.replace(/<!--[^]*?-->|<\/?[A-Za-z!][^<>]*>/g, '');
const kids = (t: Token) => ('tokens' in t ? (t.tokens as Token[] | undefined) : undefined);
const words = (t: Token) => ('text' in t ? String(t.text) : '');

const inline = (ts: Token[] | undefined, link: boolean): string =>
  (ts ?? [])
    .map((t) => {
      if (t.type === 'br') return '\n';
      if (t.type === 'html') return untag(words(t));
      if (t.type === 'codespan' || t.type === 'escape') return words(t);
      if (t.type === 'image') return decode(words(t));
      if (t.type === 'link') {
        const label = inline(kids(t), link);
        const href = String((t as Tokens.Link).href);
        return link && href && href.replace(/^mailto:/, '') !== label ? `${label} (${href})` : label;
      }
      return kids(t) ? inline(kids(t), link) : decode(words(t));
    })
    .join('');

const blocks = (ts: Token[], link: boolean, gap = '\n\n'): string => ts.map((t) => block(t, link)).filter(Boolean).join(gap);
const block = (t: Token, link: boolean): string => {
  if (t.type === 'space' || t.type === 'hr' || t.type === 'def') return '';
  if (t.type === 'code') return words(t);
  if (t.type === 'html') return decode(untag(words(t))).trim();
  if (t.type === 'blockquote') return blocks(kids(t) ?? [], link);
  if (t.type === 'list') {
    const l = t as Tokens.List;
    return l.items
      .map((it, i) => {
        const mark = `${l.ordered ? `${Number(l.start || 1) + i}.` : '-'} ${it.task ? (it.checked ? '[x] ' : '[ ] ') : ''}`;
        return mark + blocks(it.tokens, link, l.loose ? '\n\n' : '\n').replace(/\n/g, `\n${' '.repeat(l.ordered ? 3 : 2)}`);
      })
      .join(l.loose ? '\n\n' : '\n');
  }
  if (t.type === 'table') {
    const tb = t as Tokens.Table;
    return [tb.header, ...tb.rows].map((r) => r.map((c) => inline(c.tokens, link).replace(/\s+/g, ' ')).join('\t')).join('\n');
  }
  return kids(t) ? inline(kids(t), link) : decode(words(t));
};

const MD = `# Trip notes

We leave on **Friday** and come back _late_ on Sunday. See the [route](https://example.com/route) and ![a map of the coast](map.png).

## To pack

- Tent & poles
- [x] Stove
1. Check \\*tyres\\*
2. Fill \`water\` bottles

> Bring cash.

| Item | Cost |
|------|-----:|
| Fuel | 40 |
| Food | 65 |

\`\`\`sh
npm run pack
\`\`\`

<p>Call <b>Asha</b> on arrival.</p>`;

/* ---- Tokens ------------------------------------------------------------- */

/** Tokens per character, as [low, likely, high]. Rules of thumb, not a tokeniser. */
const RATE = {
  prose: [1 / 4.5, 1 / 4, 1 / 3.5], // Latin letters and the spaces between them
  digit: [1 / 3, 1 / 2.5, 1 / 2],
  mark: [0.5, 0.75, 1], // punctuation and symbols, which is what makes code cost more
  cjk: [1, 1.2, 1.5],
  other: [1 / 3, 1 / 2, 1 / 1.5], // Cyrillic, Greek, Arabic, Devanagari and other alphabets
  rest: [1, 2, 3], // emoji and anything else
} as const;
const classOf = (ch: string): keyof typeof RATE => {
  if (/[\sA-Za-z\u00c0-\u024f]/.test(ch)) return 'prose';
  if (/\d/.test(ch)) return 'digit';
  if (ch < '\u0080') return 'mark';
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch)) return 'cjk';
  if (/[\p{L}\p{M}\p{N}]/u.test(ch)) return 'other';
  return /\p{P}/u.test(ch) ? 'mark' : 'rest';
};

const specs: Specs = {
  'text-redactor': {
    fields: [
      area('t', 'Text', REDACT, { rows: 9 }),
      check('e', 'Email addresses', true),
      check('p', 'Phone numbers', true),
      check('c', 'Card numbers', true),
      check('i', 'IP addresses', true),
      check('u', 'Links', true),
      check('b', 'IBANs', true),
      check('s', 'US social security numbers', true),
      area('w', 'Your own words or names', 'Tomasz Novak\nPriya', { optional: true, rows: 3, hint: 'One per line. Whole words, in capitals or not.' }),
      select('m', 'Replace with', [['l', 'A label, such as [EMAIL]'], ['b', 'Blocks, █████']]),
      check('n', 'Number the labels, so the same value gets the same label'),
    ],
    lead: false,
    run: ({ s, b }) => {
      const t = s.t;
      if (t.length > 500_000) throw new Error('The text is too long. Paste at most 500,000 characters at a time.');
      const own = [...new Set(linesOf(s.w ?? '').map((l) => l.trim()).filter(Boolean))].sort((x, y) => y.length - x.length);
      if (own.length > 200 || own.some((o) => o.length > 100)) throw new Error('List at most 200 words or names, each of 100 characters or fewer.');
      const kinds = KINDS.filter(([k]) => b[k]);
      if (own.length) {
        const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${own.map((o) => o.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
        kinds.push(['w', 'REDACTED', 'Your words', (x) => find(x, re, (m) => m)]);
      }
      if (!kinds.length) throw new Error('Tick at least one kind of data, or list a word to replace.');
      const taken = new Uint8Array(t.length);
      const hits: [start: number, end: number, kind: number][] = [];
      const counts = kinds.map(() => 0);
      kinds.forEach(([, , , hitsOf], ki) => {
        for (const [a, z] of hitsOf(t)) {
          if (z <= a || taken.subarray(a, z).some(Boolean)) continue;
          taken.fill(1, a, z);
          hits.push([a, z, ki]);
          counts[ki]++;
        }
      });
      hits.sort((x, y) => x[0] - y[0]);
      const seen = kinds.map(() => new Map<string, number>());
      let out = '';
      let at = 0;
      for (const [a, z, ki] of hits) {
        const key = t.slice(a, z).toLowerCase().replace(/[\s().-]/g, '');
        if (!seen[ki].has(key)) seen[ki].set(key, seen[ki].size + 1);
        out += t.slice(at, a) + (s.m === 'b' ? '█████' : `[${kinds[ki][1]}${b.n ? ` ${seen[ki].get(key)}` : ''}]`);
        at = z;
      }
      out += t.slice(at);
      const rows: [string, Cell][] = [['Replaced in total', hits.length], ...kinds.map(([, , row], i): [string, Cell] => [row, counts[i]])];
      return { rows, text: out, textLabel: 'Redacted text', file: 'redacted.txt', note: 'Read the result before you share it. Names, street addresses and anything unusual are only found if you list them.' };
    },
    about: {
      seo: 'Text Redactor: Remove Personal Data from Text',
      intro: 'A text redactor that replaces email addresses, phone numbers, card numbers, IP addresses, links, IBANs and your own words with labels.',
      notes: [
        'It looks for patterns: an @ with a domain, 7 to 15 digits written as a phone number, 13 to 19 digits that pass the Luhn check, IPv4 and IPv6 addresses, links, IBANs with valid check digits and US social security numbers written as 000-00-0000.',
        'Pattern matching cannot find names or street addresses by itself. List those under your own words, one per line, and read the result before you share it.',
        'Numbered labels give the same value the same label each time, so a reader can still tell that two mentions are the same person.',
        'A long number written like a phone number is replaced as one. Dates and decimal numbers are left alone.',
      ],
      example: 'Write to tomasz.novak@example.com or call +44 7700 900123\n→ Write to [EMAIL] or call [PHONE]',
      faq: [
        ['Does it find every piece of personal data?', 'No. It finds data with a fixed shape, such as an email address or a card number. Names, addresses, dates of birth and job titles have no fixed shape, so list them yourself and check the result.'],
        ['Is my text sent anywhere?', 'No. The matching runs in your browser, and the text never leaves this tab.'],
        ['Why was a number replaced that is not a phone number?', 'Any 7 to 15 digits written in the usual phone groupings count as a phone number. Untick Phone numbers if your text is full of other long numbers.'],
      ],
    },
  },
  'markdown-to-text': {
    fields: [area('m', 'Markdown', MD, { rows: 12 }), check('l', 'Keep link addresses, in brackets after the text')],
    lead: false,
    run: ({ s, b }) => {
      let out: string;
      try {
        out = blocks(marked.lexer(s.m.replace(/\0/g, ''), { gfm: true }), b.l).replace(/[ \t]+$/gm, '').trim();
      } catch {
        throw new Error('This Markdown is nested too deeply to convert. Remove some levels of quotes or lists.');
      }
      if (!out) throw new Error('Nothing is left once the Markdown is removed. Paste Markdown that has words in it.');
      return { rows: [['Characters', [...out].length], ['Lines', out.split('\n').length]], text: out, textLabel: 'Plain text', file: 'text.txt' };
    },
    about: {
      seo: 'Markdown to Plain Text Converter',
      intro: 'A Markdown to plain text converter that removes heading marks, emphasis, link syntax and HTML tags and keeps the words, lists and code.',
      notes: [
        'Headings, bold, italic and strikethrough lose their marks. A link keeps its text, and its address too if you tick the box. An image leaves its alt text.',
        'Lists keep a dash or their number, and task boxes stay as [x] and [ ]. Table rows become lines with a tab between cells, ready to paste into a spreadsheet.',
        'Code blocks and inline code keep their text exactly. HTML tags and comments are removed, and escapes such as \\* and &amp; become the character they stand for.',
        'It reads GitHub-flavoured Markdown. Rules between sections and link definitions are dropped.',
      ],
      example: '## To pack\n- **Tent** & [poles](https://example.com)\n→\nTo pack\n\n- Tent & poles',
      faq: [
        ['What happens to tables?', 'Each row becomes one line and the cells are separated by tabs. Pasted into a spreadsheet, they land in separate columns.'],
        ['Are HTML tags removed too?', 'Yes. Tags and comments are taken out and the words between them are kept.'],
        ['Can I keep the link addresses?', 'Tick the box and each link becomes its text followed by the address in brackets. A link whose text is already its address is written once.'],
      ],
    },
  },
  'ai-token-estimator': {
    fields: [
      area('t', 'Text', 'Summarise the meeting notes below in five bullet points. Keep each point under 20 words, name the owner of every action and list the dates that were agreed.', { rows: 8 }),
      select('w', 'Context window', [['8000', '8k'], ['16000', '16k'], ['32000', '32k'], ['128000', '128k'], ['200000', '200k'], ['1000000', '1M'], ['x', 'Another size']], '200000'),
      pos('x', 'Window size in tokens', 400000, { int: true, when: (raw) => raw.w === 'x' }),
      num('pi', 'Input price per million tokens', 3, { min: 0, optional: true, hint: 'From your provider’s price list, in any currency.' }),
      num('po', 'Output price per million tokens', 15, { min: 0, optional: true }),
    ],
    lead: 'Estimated tokens',
    run: ({ s, n }) => {
      const chars = [...s.t];
      const sum = [0, 0, 0];
      for (const ch of chars) RATE[classOf(ch)].forEach((r, i) => (sum[i] += r));
      const [low, est, high] = [Math.max(1, Math.floor(sum[0])), Math.max(1, Math.round(sum[1])), Math.max(1, Math.ceil(sum[2]))];
      const window = s.w === 'x' ? n.x : Number(s.w);
      const rows: [string, Cell][] = [
        ['Estimated tokens', est],
        ['Likely range', `${low.toLocaleString('en-GB')} to ${high.toLocaleString('en-GB')}`],
        ['Characters', chars.length],
        ['Words', (s.t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length],
        ['Share of the window', percent((est / window) * 100, 4)],
      ];
      if (Number.isFinite(n.pi)) rows.push(['Cost as input', fix((est * n.pi) / 1e6, 6)]);
      if (Number.isFinite(n.po)) rows.push(['Cost as output', fix((est * n.po) / 1e6, 6)]);
      const over = high > window;
      return { rows, tone: over ? 'error' : 'info', note: over ? 'This text may not fit in the window. Leave room for the reply as well.' : 'An estimate. Each model has its own tokeniser, so use your provider’s tokeniser for an exact count.' };
    },
    about: {
      seo: 'AI Token Estimator: Tokens and Cost of a Text',
      intro: 'An AI token estimator that turns pasted text into a rough token count, its share of a context window and the cost at your own price.',
      notes: [
        'This is an estimate. Each model has its own tokeniser, and an exact count comes only from your provider’s tokeniser or the usage figures in its reply.',
        'English prose is counted at about 4 characters, or 0.75 words, per token. Digits, punctuation and symbols cost more, which is why code and tables come out higher.',
        'Chinese, Japanese and Korean characters are counted at about one token each or a little more. Other alphabets, such as Cyrillic or Arabic, are counted at about two characters per token, and emoji at two tokens.',
        'Cost is the estimate times the price per million tokens that you type. No prices are built in, because they change.',
      ],
      example: '“hello world” is 11 characters\n11 ÷ 4 = 2.75, so about 3 tokens (likely 2 to 4)',
      faq: [
        ['How accurate is the estimate?', 'For plain English it is usually within a tenth or two of the real count. For code, numbers and other scripts the real count can sit anywhere in the range shown.'],
        ['Why is there no list of model prices?', 'Prices change often and differ between providers. Type the input and output price per million tokens from the current price list.'],
        ['What is a context window?', 'It is the most tokens a model can read at once, counting your prompt, any files and the reply. A text that fills most of the window leaves little room for an answer.'],
      ],
    },
  },
};

export default specs;
