import { area, check, fix, linesOf, num, randomInt, select, shuffle, text, unit, type Cell, type Specs } from './engine';
import { graphemes } from '../utils/unicodeInspect';
import { escapeRegExp } from '../utils/findReplace';

const unescape = (s: string) => s.replace(/\\([nt\\])/g, (_, c: string) => ({ n: '\n', t: '\t', '\\': '\\' })[c]!);
const wordsOf = (s: string) => s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
const sentencesOf = (s: string) => s.split(/(?<=[.!?…])["'”’)]*\s+|\n{2,}/).filter((x) => /[\p{L}\p{N}]/u.test(x));
const cap = (s: string, max = 200_000) => {
  if (s.length > max) throw new Error(`That text is too long. Use at most ${max.toLocaleString('en-US')} characters.`);
  return s;
};

/** English syllables by vowel groups, with the usual exceptions. */
export function syllables(word: string): number {
  const w = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  if (!w) return /\d/.test(word) ? 1 : 0;
  if (w.length <= 3) return 1;
  // Silent endings: houses keeps its es, baked and smiled lose theirs, table and little keep le.
  const t = w.replace(/([aeiou]g|q)ue(?=s?$)/, '$1').replace(/([^aeiou]|[aeiou][^aeiou])e(?=(?:ly|ful|less|ment|times?|thing|where|body)$)/, '$1').replace(/(?:([^szxcg]|[^cs]h)(?<![cs]h)es|([^td])ed|([^l]|[aeiou]l)e)$/, '$1$2$3').replace(/^y/, '');
  const groups = t.match(/[aeiouy]+/g)?.length ?? 0;
  // Two vowels that are spoken apart.
  const split = (t.match(/[^cstg]ia(?!l$|n$|r)|[^cstgnl]io(?!n)|[^cstgx]iou|eo(?!u|p)|iu|ua(?!r|g|d|l$)|uie|[aeiouy]ing$|rial|(?<!f)rie(?=n)|^lio|^gia|rea$|[^aeiou][aeiou]?[aeiou]ism$|[bcdfghlmnprstv]sm$|creat|idea|rea(?=ct|li)|cie(?=n)(?<=sci.*)|coop|eum$|poe[mt]|chao|quiet|iet|fluen|cruel/g) ?? []).length;
  return Math.max(1, groups + split);
}

/** Edit distance with a single row, or with neighbouring swaps counted as one step. */
export function editDistance(a: string[], b: string[], swaps = false): number {
  let [before, prev] = [[] as number[], Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (swaps && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    [before, prev] = [prev, row];
  }
  return prev[b.length];
}

/** Mathematical alphabets: start of A, of a and of 0, plus the letters Unicode had already placed elsewhere. */
const STYLES: [name: string, A: number, a: number, zero?: number, odd?: Record<string, string>][] = [
  ['Bold', 0x1d400, 0x1d41a, 0x1d7ce], ['Italic', 0x1d434, 0x1d44e, undefined, { h: 'ℎ' }], ['Bold italic', 0x1d468, 0x1d482],
  ['Script', 0x1d49c, 0x1d4b6, undefined, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }], ['Bold script', 0x1d4d0, 0x1d4ea],
  ['Fraktur', 0x1d504, 0x1d51e, undefined, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }], ['Bold Fraktur', 0x1d56c, 0x1d586],
  ['Double-struck', 0x1d538, 0x1d552, 0x1d7d8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }],
  ['Sans-serif', 0x1d5a0, 0x1d5ba, 0x1d7e2], ['Sans-serif bold', 0x1d5d4, 0x1d5ee, 0x1d7ec], ['Sans-serif italic', 0x1d608, 0x1d622], ['Monospace', 0x1d670, 0x1d68a, 0x1d7f6],
  ['Full width', 0xff21, 0xff41, 0xff10], ['Circled', 0x24b6, 0x24d0], ['Squared', 0x1f130, 0x1f130], ['Filled squares', 0x1f170, 0x1f170],
];
const styled = (s: string, [, A, a, zero, odd]: (typeof STYLES)[number]) =>
  [...s].map((c) => (odd?.[c] ? odd[c] : /[A-Z]/.test(c) ? String.fromCodePoint(A + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(a + c.charCodeAt(0) - 97) : zero && /\d/.test(c) ? String.fromCodePoint(zero + Number(c)) : c)).join('');
const SMALL: Record<string, string> = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((c, i) => [c, [...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'][i]]));
const SUPER: Record<string, string> = Object.fromEntries([...'abcdefghijklmnoprstuvwxyz0123456789+-=()'].map((c, i) => [c, [...'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾'][i]]));
const FLIP: Record<string, string> = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'"()[]{}<>&_;'].map((c, i) => [c, [...'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ᗺƆᗡƎℲ⅁HIſʞ˥WNOԀQᴚS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙\'¡¿,„)(][}{><⅋‾؛'][i]]));

const specs: Specs = {
  'add-line-numbers': {
    fields: [area('t', 'Text', 'First line\nSecond line\nThird line'), num('a', 'Start at', 1, { int: true, min: -1e9, max: 1e9 }), num('k', 'Step', 1, { int: true, min: -1e6, max: 1e6 }), text('sep', 'After the number', '. ', { optional: true, hint: 'Use \\t for a tab.' }), select('pad', 'Align', [['no', 'No padding'], ['sp', 'With spaces'], ['0', 'With zeros']]), check('skip', 'Leave blank lines alone', true)],
    run: ({ n, s, b }) => {
      const lines = linesOf(s.t);
      let v = n.a - n.k;
      const nums = lines.map((l) => (b.skip && !l.trim() ? null : (v += n.k)));
      const w = nums.reduce<number>((m, x) => Math.max(m, x === null ? 0 : String(Math.abs(x)).length + (x < 0 ? 1 : 0)), 0);
      const pad = (x: number) => (s.pad === 'sp' ? String(x).padStart(w) : s.pad === '0' ? (x < 0 ? '-' : '') + String(Math.abs(x)).padStart(x < 0 ? w - 1 : w, '0') : String(x));
      return { text: lines.map((l, i) => (nums[i] === null ? l : pad(nums[i]) + unescape(s.sep) + l)).join('\n'), textLabel: 'Numbered text', file: 'numbered.txt' };
    },
    about: {
      seo: 'Add Line Numbers to Text Online',
      intro: 'Add line numbers to any text, with your own start, step and separator, aligned with spaces or zeros, and with blank lines left alone if you like.',
      notes: ['Use `\\t` as the separator to get a column that pastes into a spreadsheet.', 'Padding lines the text up: 01, 02 … 10.', 'A negative step counts down.'],
      example: 'First line\nSecond line\n\n1. First line\n2. Second line',
      faq: [['How do I remove line numbers again?', 'Use find and replace with the regular expression `^\\s*\\d+[.):]?\\s*` and an empty replacement.'], ['Is there a limit?', 'No fixed one. Hundreds of thousands of lines work, depending on your device.'], ['Is my text uploaded?', 'No. It is processed in your browser.']],
    },
  },
  'add-prefix-suffix': {
    fields: [area('t', 'Lines', 'apple\nbanana\ncherry'), text('a', 'Before each line', '"', { optional: true }), text('z', 'After each line', '",', { optional: true, hint: 'Use \\t for a tab, \\n for a new line, {n} for the line number.' }), check('trim', 'Trim spaces first', true), check('skip', 'Leave out blank lines', true), check('last', 'No suffix on the last line', false)],
    run: ({ s, b }) => {
      let l = linesOf(s.t).map((x) => (b.trim ? x.trim() : x));
      if (b.skip) l = l.filter((x) => x.trim());
      const fill = (p: string, i: number) => unescape(p).replaceAll('{n}', String(i + 1));
      return { text: l.map((x, i) => fill(s.a, i) + x + (b.last && i === l.length - 1 ? '' : fill(s.z, i))).join('\n'), textLabel: `${l.length.toLocaleString('en-US')} lines`, file: 'lines.txt' };
    },
    about: {
      seo: 'Add Prefix and Suffix to Every Line',
      intro: 'Add a prefix or suffix to every line of a text at once: quotes and commas for code, bullets for lists, tags for HTML, or numbers with {n}.',
      notes: ['To build a list for SQL or JavaScript use `\'` before and `\',` after, and tick no suffix on the last line.', '`{n}` is replaced by the number of the line, for example `item-{n}: `.', 'Order and content of the lines are not changed.'],
      example: 'apple\nbanana\n\n"apple",\n"banana",',
      faq: [['How do I wrap each line in an HTML tag?', 'Put `<li>` before and `</li>` after.'], ['How do I put all lines on one line?', 'Use the join and split tool, which also adds quotes.'], ['Can I add text only to some lines?', 'Filter the lines first, or use find and replace with a regular expression.']],
    },
  },
  'join-split-text': {
    fields: [select('m', 'What to do', [['j', 'Join lines into one'], ['s', 'Split text into lines']]), area('t', 'Text', 'red\ngreen\nblue'), text('d', 'Separator', ', ', { optional: true, hint: 'Use \\t for a tab and \\n for a new line. Empty splits into single characters.' }), select('q', 'Quotes', [['none', 'None'], ['"', '"double"'], ["'", "'single'"], ['`', '`backtick`']]), check('trim', 'Trim each item', true), check('skip', 'Leave out empty items', true), check('uniq', 'Remove duplicates', false)],
    run: ({ s, b }) => {
      const d = unescape(s.d);
      let l = s.m === 'j' ? linesOf(s.t) : s.t.replace(/\r\n?/g, '\n').split(b.trim && d.trim() ? d.trim() : d || /(?:)/u);
      if (b.trim) l = l.map((x) => x.trim());
      if (b.skip) l = l.filter((x) => x !== '');
      if (b.uniq) l = [...new Set(l)];
      if (l.length > 1_000_000) throw new Error('That makes over a million items. Use a longer separator.');
      const q = s.q === 'none' ? '' : s.q;
      return { rows: [['Items', l.length]], text: l.map((x) => (q ? q + x.replaceAll('\\', '\\\\').replaceAll(q, `\\${q}`) + q : x)).join(s.m === 'j' ? d : '\n'), file: 'text.txt' };
    },
    about: {
      seo: 'Join Lines or Split Text by a Separator',
      intro: 'Join lines into one with commas or any separator, or split a long line into many, with quotes, trimming and duplicate removal on the way.',
      notes: ['Joining a column from a spreadsheet with `, ` gives a list for SQL, code or an email.', 'With quotes on, quotes and backslashes inside an item are escaped with a backslash.', 'For CSV files with quoted commas use the CSV tools instead, since this one cuts at every separator.'],
      example: 'red\ngreen\nblue\n\nred, green, blue',
      faq: [['How do I turn a column into a comma-separated list?', 'Copy the column, paste it here, choose join, and copy the result.'], ['How do I split at every space?', 'Choose split, untick trim, and enter one space as the separator.'], ['Can I sort the items?', 'Use sort lines first, or after splitting.']],
    },
  },
  'accent-remover': {
    fields: [area('t', 'Text', 'Crème brûlée, naïve façade, Straße, Øresund, Łódź'), check('l', 'Also replace letters such as ß, ø and æ', true), check('a', 'Remove everything that is not ASCII', false)],
    run: ({ s, b }) => {
      const M: Record<string, string> = { ß: 'ss', ẞ: 'SS', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', ł: 'l', Ł: 'L', ı: 'i', ħ: 'h', Ħ: 'H', ŋ: 'ng', Ŋ: 'NG', ĸ: 'k' };
      let t = s.t.normalize('NFD').replace(/(\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic})\p{Mn}+/gu, '$1').normalize('NFC');
      if (b.l) t = t.replace(/[ßẞæÆœŒøØđĐðÐþÞłŁıħĦŋŊĸ]/g, (c) => M[c]);
      // eslint-disable-next-line no-control-regex
      if (b.a) t = t.replace(/[‘’]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x00-\x7f]/g, '');
      const [x, y] = [[...s.t.normalize('NFC')], [...t]];
      return { rows: [['Characters before', x.length], ['Characters after', y.length]], text: t, file: 'text.txt' };
    },
    about: {
      seo: 'Remove Accents from Text (é to e)',
      intro: 'An accent remover that turns é into e, ü into u and ß into ss, for file names, usernames, search indexes and systems that only accept ASCII.',
      notes: ['Works for Latin, Greek and Cyrillic letters. Marks in scripts such as Hindi and Arabic are part of the word and are kept.', 'German ä, ö and ü become a, o and u, not ae, oe and ue.', 'The ASCII option also straightens curly quotes and dashes, and then drops whatever is left, including emoji.'],
      example: 'Crème brûlée, Straße, Łódź\nCreme brulee, Strasse, Lodz',
      faq: [['Is removing accents safe for names?', 'Only for technical fields. Keep the original spelling for display, since the accent is part of the name.'], ['How do I do it in JavaScript?', '`text.normalize("NFD").replace(/\\p{Mn}/gu, "")` handles everything except letters such as ø and ß.'], ['Why are ø and ß treated separately?', 'Unicode has them as letters of their own and not as a base letter with a mark.']],
    },
  },
  'ngram-generator': {
    lead: false,
    fields: [area('t', 'Text', 'To be, or not to be, that is the question. To be is to do.'), num('n', 'Length', 2, { min: 1, max: 10, int: true }), select('u', 'Made of', [['w', 'Words'], ['c', 'Characters']]), check('low', 'Ignore case', true), num('min', 'Seen at least', 1, { min: 1, max: 1e6, int: true })],
    run: ({ n, s, b }) => {
      const src = b.low ? s.t.toLowerCase() : s.t;
      const parts = s.u === 'w' ? wordsOf(src) : [...src.replace(/\s+/g, ' ').trim()];
      if (parts.length < n.n) throw new Error(`Enter at least ${n.n} ${s.u === 'w' ? 'words' : 'characters'}.`);
      const m = new Map<string, number>();
      for (let i = 0; i + n.n <= parts.length; i++) {
        const k = parts.slice(i, i + n.n).join(s.u === 'w' ? ' ' : '');
        m.set(k, (m.get(k) ?? 0) + 1);
      }
      const total = parts.length - n.n + 1;
      const rows = [...m].filter(([, c]) => c >= n.min).sort((x, y) => y[1] - x[1]);
      return { rows: [['Total', total], ['Different', m.size]], table: { caption: 'Most frequent first', head: ['N-gram', 'Count', 'Share'], rows: rows.map(([k, c]) => [k, c, `${fix((c / total) * 100, 2)}%`]) }, note: rows.length ? undefined : 'Nothing appears that often. Lower the minimum.' };
    },
    about: {
      seo: 'N-gram Generator: Bigrams, Trigrams, Counts',
      intro: 'An n-gram generator that lists every run of two, three or more words or characters in a text, counted and sorted by how often it appears.',
      notes: ['Two words make a bigram, three a trigram.', 'Punctuation is ignored for words, so a phrase can run across the end of a sentence.', 'Download the table as CSV to work with it further.'],
      example: 'To be, or not to be\n“to be” 2, “be or” 1, “or not” 1 …',
      faq: [['What are n-grams used for?', 'Finding key phrases, studying style, autocomplete, detecting languages and plagiarism.'], ['Can I leave out common words?', 'Not here. Longer n-grams usually bring out the meaningful phrases on their own.'], ['Does it work for languages without spaces?', 'Use characters for Chinese and Japanese, where words cannot be split at spaces.']],
    },
  },
  'readability-checker': {
    fields: [area('t', 'English text', 'The quick brown fox jumps over the lazy dog. It was not amused, and it said so at length. Readers prefer short sentences and familiar words.', { rows: 9 })],
    run: ({ s }) => {
      const words = wordsOf(cap(s.t, 1_000_000));
      const sent = Math.max(1, sentencesOf(s.t).length);
      if (words.length < 3) throw new Error('Enter at least a sentence of text.');
      const syl = words.map(syllables);
      const total = syl.reduce((a, b) => a + b, 0);
      const chars = words.reduce((a, w) => a + w.replace(/[^\p{L}\p{N}]/gu, '').length, 0);
      const hard = syl.filter((x) => x >= 3).length;
      const [w, asl, asw] = [words.length, words.length / sent, total / words.length];
      const ease = 206.835 - 1.015 * asl - 84.6 * asw;
      const level = ease >= 90 ? 'Very easy' : ease >= 80 ? 'Easy' : ease >= 70 ? 'Fairly easy' : ease >= 60 ? 'Plain English' : ease >= 50 ? 'Fairly difficult' : ease >= 30 ? 'Difficult' : 'Very difficult';
      const grades = [0.39 * asl + 11.8 * asw - 15.59, 0.4 * (asl + (100 * hard) / w), 1.043 * Math.sqrt((hard * 30) / sent) + 3.1291, 0.0588 * ((chars / w) * 100) - 0.296 * ((sent / w) * 100) - 15.8, 4.71 * (chars / w) + 0.5 * asl - 21.43];
      return { rows: [['Flesch reading ease', fix(ease, 1)], ['That is', level], ['Flesch–Kincaid grade', fix(grades[0], 1)], ['Gunning fog', fix(grades[1], 1)], ['SMOG', fix(grades[2], 1)], ['Coleman–Liau', fix(grades[3], 1)], ['Automated readability index', fix(grades[4], 1)], ['Average grade', fix(grades.reduce((a, b) => a + b, 0) / 5, 1)], ['Words per sentence', fix(asl, 1)], ['Syllables per word', fix(asw, 2)], ['Words of three or more syllables', unit((hard / w) * 100, '%', 1)], ['Words', w], ['Sentences', sent], ['Reading time', unit(Math.max(1, Math.round((w / 238) * 60)), 'seconds')]], note: w < 100 ? 'These scores were made for passages of 100 words or more. Short texts give unsteady results.' : undefined };
    },
    about: {
      seo: 'Readability Checker: Flesch, Fog, SMOG Scores',
      intro: 'A readability checker that scores English text by Flesch reading ease, Flesch–Kincaid, Gunning fog, SMOG, Coleman–Liau and ARI in one go.',
      notes: ['Flesch reading ease runs from about 0 to 100. Aim for 60 or more for the general public.', 'The other scores are US school grades: 8 means an average 13-year-old can follow.', 'Syllables are counted by rule and are right for most words, so expect small differences from other tools.', 'The formulas only fit English.'],
      example: 'Average newspaper article\nFlesch 50 to 60, grade 9 to 11',
      faq: [['How do I improve my score?', 'Shorten sentences, use everyday words, and cut what the reader does not need.'], ['Which score should I trust?', 'Look at the average. Each formula reacts to something different.'], ['Does Google rank by readability?', 'No, but people stay longer on pages they can read easily.']],
    },
  },
  'syllable-counter': {
    fields: [area('t', 'English text', 'An old silent pond\nA frog jumps into the pond\nSplash! Silence again', { rows: 7 })],
    run: ({ s }) => {
      const lines = linesOf(cap(s.t)).filter((l) => l.trim());
      const rows = lines.map((l) => [l.trim().slice(0, 80), wordsOf(l).reduce((a, w) => a + syllables(w), 0), wordsOf(l).map((w) => `${w} ${syllables(w)}`).join(', ').slice(0, 300)]);
      const total = rows.reduce((a, r) => a + (r[1] as number), 0);
      const words = wordsOf(s.t).length;
      const haiku = rows.length === 3 && rows[0][1] === 5 && rows[1][1] === 7 && rows[2][1] === 5;
      return { rows: [['Syllables', total], ['Words', words], ['Per word', words ? fix(total / words, 2) : 0], ['Haiku (5-7-5)', haiku ? 'Yes' : 'No']], table: { caption: 'By line', head: ['Line', 'Syllables', 'Words'], rows } };
    },
    about: {
      seo: 'Syllable Counter for Poems and Haiku',
      intro: 'A syllable counter for English words, lines and whole poems that shows the count for each word and checks whether three lines form a haiku.',
      notes: ['Counts vowel sounds by rule: silent e, -es and -ed endings and split vowels are handled.', 'English is irregular, so check words such as “poem”, “fire” or “every”, which people also say differently.', 'A number counts as one syllable. Write it out for the right count.'],
      example: 'An old silent pond\n5 syllables',
      faq: [['How do I count syllables by hand?', 'Put your hand under your chin and say the word slowly. Your jaw drops once per syllable.'], ['What is a haiku?', 'A short poem in three lines of 5, 7 and 5 syllables, after a Japanese form that counts sounds.'], ['Does it work for other languages?', 'No, the rules are made for English spelling.']],
    },
  },
  'truncate-text': {
    fields: [area('t', 'Text', 'The committee met on Tuesday to discuss the new timetable and agreed on nothing.'), num('n', 'Keep', 40, { min: 1, max: 1e6, int: true }), select('u', 'Counted in', [['c', 'Characters'], ['w', 'Words'], ['s', 'Sentences'], ['b', 'Bytes (UTF-8)']]), text('e', 'Ending', '…', { optional: true }), check('word', 'Do not cut words', true), check('each', 'Treat each line on its own', false)],
    run: ({ n, s, b }) => {
      const size = (x: string) => new TextEncoder().encode(x).length;
      const one = (t: string): string => {
        if (s.u === 'w' || s.u === 's') {
          const parts = s.u === 'w' ? [...t.matchAll(/\S+/g)] : [...t.matchAll(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)/g)];
          if (parts.length <= n.n) return t;
          const last = parts[n.n - 1];
          return t.slice(0, last.index! + last[0].length).trimEnd() + (s.u === 'w' ? s.e : '');
        }
        const len = s.u === 'c' ? (x: string) => graphemes(x).length : size;
        if (len(t) <= n.n) return t;
        const room = n.n - len(s.e);
        if (room < 1) throw new Error('The ending is as long as the limit. Shorten it or keep more.');
        let used = 0;
        let cut = '';
        for (const g of graphemes(t)) {
          used += s.u === 'c' ? 1 : size(g);
          if (used > room) break;
          cut += g;
        }
        if (b.word && /\S/.test(t[cut.length] ?? '') && /\s/.test(cut.trim())) cut = cut.replace(/\S+$/, '');
        return cut.trimEnd() + s.e;
      };
      const out = b.each ? linesOf(s.t).map(one).join('\n') : one(s.t);
      return { rows: [['Characters', graphemes(out).length], ['Bytes', size(out)]], text: out };
    },
    about: {
      seo: 'Truncate Text by Characters, Words or Bytes',
      intro: 'Truncate text to a number of characters, words, sentences or bytes without cutting a word or an emoji in half, and add an ellipsis if you like.',
      notes: ['The ending counts towards the limit for characters and bytes.', 'An emoji or accented letter counts as one character, even if it is stored as several.', 'Bytes matter for database columns and SMS gateways: é takes 2 bytes and most emoji 4.'],
      example: 'Keep 40 characters\nThe committee met on Tuesday to discuss…',
      faq: [['How long should a meta description be?', 'About 150 to 160 characters. Google cuts longer ones by width.'], ['Can I shorten many titles at once?', 'Yes. Put one on each line and tick the last box.'], ['How do I truncate with CSS?', '`overflow: hidden; text-overflow: ellipsis; white-space: nowrap` for one line, and `line-clamp` for several.']],
    },
  },
  'list-comparer': {
    fields: [area('a', 'List A', 'apple\nbanana\ncherry\ndate', { rows: 7 }), area('b', 'List B', 'banana\ndate\nelderberry', { rows: 7 }), select('m', 'Show', [['both', 'In both'], ['a', 'Only in A'], ['b', 'Only in B'], ['any', 'In either, without duplicates'], ['one', 'In exactly one']]), check('low', 'Ignore case', true), check('sort', 'Sort the result', false)],
    run: ({ s, b }) => {
      const read = (t: string) => {
        const m = new Map<string, string>();
        for (const l of linesOf(t).map((x) => x.trim()).filter(Boolean)) if (!m.has(b.low ? l.toLowerCase() : l)) m.set(b.low ? l.toLowerCase() : l, l);
        return m;
      };
      const [A, B] = [read(s.a), read(s.b)];
      const pick = (x: Map<string, string>, y: Map<string, string>, inside: boolean) => [...x].filter(([k]) => y.has(k) === inside).map(([, v]) => v);
      const [both, a, c] = [pick(A, B, true), pick(A, B, false), pick(B, A, false)];
      const out = { both, a, b: c, any: [...A.values(), ...c], one: [...a, ...c] }[s.m]!;
      if (b.sort) out.sort((x, y) => x.localeCompare(y));
      return { rows: [['In both', both.length], ['Only in A', a.length], ['Only in B', c.length], ['In A, without duplicates', A.size], ['In B, without duplicates', B.size]], text: out.join('\n'), textLabel: `${out.length.toLocaleString('en-US')} lines`, file: 'list.txt' };
    },
    about: {
      seo: 'Compare Two Lists: Common and Missing Items',
      intro: 'Compare two lists and see what is in both, only in the first or only in the second, whatever the order, for emails, names, IDs or file names.',
      how: ['Paste one list on each side, one item per line.', 'Choose what to show: common items, missing ones, or all without duplicates.', 'Copy or download the result. The counts for every option are shown above it.'],
      notes: ['Order does not matter and duplicates inside a list count once.', 'Spaces at the start and end of a line are ignored.', 'To see changes line by line in order, use text compare.'],
      example: 'A: apple, banana, cherry, date\nB: banana, date, elderberry\nIn both: banana, date',
      faq: [['How do I compare two columns in Excel?', 'Copy each column into one side. In Excel itself `=COUNTIF(B:B,A1)` is above zero for items that are in both.'], ['How large can the lists be?', 'Hundreds of thousands of lines work on most computers.'], ['Are my lists uploaded?', 'No, so customer data stays on your device.']],
    },
  },
  'line-filter': {
    fields: [area('t', 'Text', '10:01 INFO started\n10:02 ERROR disk full\n10:03 INFO retry\n10:04 ERROR gave up'), text('q', 'Find', 'error', { hint: 'Several words with | between them: error|warn.' }), select('m', 'Do this', [['keep', 'Keep matching lines'], ['drop', 'Remove matching lines']]), check('re', 'Regular expression', false), check('cs', 'Match case', false), num('c', 'Lines around each match', 0, { min: 0, max: 100, int: true, when: (r) => r.m === 'keep' })],
    run: ({ n, s, b }) => {
      let re: RegExp;
      try {
        re = new RegExp(b.re ? s.q : s.q.split('|').filter(Boolean).map(escapeRegExp).join('|') || escapeRegExp(s.q), b.cs ? 'u' : 'iu');
      } catch {
        throw new Error('That regular expression is not valid. Check the brackets and backslashes.');
      }
      const l = linesOf(cap(s.t, 20_000_000));
      const hit = l.map((x) => re.test(x));
      const near = n.c || 0;
      const keep = s.m === 'drop' ? hit.map((x) => !x) : near ? hit.map((_, i) => hit.slice(Math.max(0, i - near), i + near + 1).some(Boolean)) : hit;
      const out = l.filter((_, i) => keep[i]);
      return { rows: [['Matching lines', hit.filter(Boolean).length], ['Lines in total', l.length], ['Lines in the result', out.length]], text: out.join('\n'), file: 'filtered.txt', note: out.length ? undefined : 'No line is left.' };
    },
    about: {
      seo: 'Filter Lines: Keep or Remove by Text or Regex',
      intro: 'Filter lines of a text or log: keep or remove those that contain a word, one of several words or a regular expression, like grep in the browser.',
      notes: ['Lines around a match work like `grep -C`, to see what happened before and after an error.', 'Without the regular expression option only `|` is special and means “or”.', 'Nothing is uploaded, so logs with private data are safe here.'],
      example: 'Find: error\n10:02 ERROR disk full\n10:04 ERROR gave up',
      faq: [['How do I keep lines that start with a number?', 'Tick regular expression and search for `^\\d`.'], ['How do I remove empty lines?', 'Tick regular expression, search for `^\\s*$`, and choose remove.'], ['How do I match lines with two words in any order?', 'With the regular expression `(?=.*first)(?=.*second)`.']],
    },
  },
  'text-repeater': {
    fields: [area('t', 'Text', 'Hello', { rows: 3 }), num('n', 'Times', 5, { min: 1, max: 100000, int: true }), text('sep', 'Between', '\\n', { optional: true, hint: 'Use \\n for a new line and \\t for a tab.' }), check('num', 'Number each copy', false)],
    run: ({ n, s, b }) => {
      if (n.n * (s.t.length + s.sep.length + 8) > 10_000_000) throw new Error('That would be more than 10 million characters. Repeat it fewer times.');
      const out = Array.from({ length: n.n }, (_, i) => (b.num ? `${i + 1}. ` : '') + s.t).join(unescape(s.sep));
      return { rows: [['Characters', out.length]], text: out, file: 'repeated.txt' };
    },
    about: {
      seo: 'Text Repeater: Repeat Text Many Times',
      intro: 'A text repeater that copies a word, sentence or emoji up to 100,000 times with any separator, for test data, patterns and long messages.',
      notes: ['Leave the separator empty to put the copies directly after one another.', 'Handy to test how a form or a database column copes with long input.', 'Messaging apps have limits: 65,536 characters on WhatsApp and 4,096 on Telegram.'],
      example: 'Hello, 3 times\nHello\nHello\nHello',
      faq: [['Can I repeat several lines?', 'Yes, the whole text is repeated as one block.'], ['How do I repeat text in Excel?', 'With `=REPT("ab", 10)`.'], ['How do I get exactly 1,000 characters?', 'Repeat a 10-character text 100 times with no separator.']],
    },
  },
  'word-wrap': {
    fields: [area('t', 'Text', 'The committee met on Tuesday to discuss the new timetable and, after two hours of polite disagreement, agreed to meet again.'), num('w', 'Line length', 40, { min: 1, max: 1000, int: true }), select('m', 'Do this', [['wrap', 'Wrap long lines'], ['un', 'Unwrap into paragraphs']]), text('p', 'In front of each line', '', { optional: true, hint: 'Such as > or // for quotes and comments.' }), check('hard', 'Break words that are too long', false)],
    run: ({ n, s, b }) => {
      const paras = s.t.replace(/\r\n?/g, '\n');
      if (s.m === 'un') return { text: paras.split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).join('\n\n'), file: 'text.txt' };
      const room = n.w - s.p.length;
      if (room < 1) throw new Error('The text in front is as long as the line. Make the line longer.');
      const out = linesOf(paras).flatMap((line) => {
        const lead = /^\s*/.exec(line)![0].slice(0, Math.max(0, room - 1));
        const rows: string[] = [];
        let cur = lead;
        for (let w of line.trim().split(/\s+/).filter(Boolean)) {
          while (b.hard && w.length > room - lead.length) {
            if (cur.trim()) rows.push(cur);
            rows.push(lead + w.slice(0, room - lead.length));
            w = w.slice(room - lead.length);
            cur = lead;
          }
          if (!w) continue;
          if (cur.trim() && cur.length + 1 + w.length > room) {
            rows.push(cur);
            cur = lead + w;
          } else cur += (cur.trim() ? ' ' : '') + w;
        }
        if (cur.trim() || !rows.length) rows.push(cur.trim() ? cur : '');
        return rows;
      });
      return { rows: [['Lines', out.length]], text: out.map((l) => (s.p + l).trimEnd()).join('\n'), file: 'wrapped.txt' };
    },
    about: {
      seo: 'Word Wrap Text at 72, 80 or Any Column',
      intro: 'Word wrap text at any column without cutting words, add a quote or comment mark to each line, or unwrap text with hard line breaks again.',
      notes: ['Common widths: 72 for Git commit messages, 80 for code and plain email, 100 for wide code.', 'Indentation at the start of a line is kept for the lines that follow from it.', 'Unwrap joins lines and keeps blank lines as paragraph breaks. Use it for text copied from a PDF.'],
      example: 'Width 40\nThe committee met on Tuesday to discuss\nthe new timetable and, after two hours\nof polite disagreement, agreed to meet\nagain.',
      faq: [['Why 72 characters for Git?', 'So that the message still fits an 80-column terminal after Git indents it by four.'], ['How do I remove line breaks from a PDF?', 'Choose unwrap. Words split by a hyphen at the end of a line need fixing by hand.'], ['Can I wrap a code comment?', 'Yes. Put `// ` or `# ` in front of each line. It counts towards the width.']],
    },
  },
  'smart-quotes-converter': {
    fields: [area('t', 'Text', '"It\'s a \'fair\' point," she said -- and then left...'), select('m', 'Convert to', [['s', 'Curly quotes'], ['p', 'Straight quotes']]), select('l', 'Style', [['en', '“English” ‘single’'], ['de', '„German“ ‚single‘'], ['fr', '« French » ‹ single ›'], ['pl', '„Polish” ‚single’']], 'en', { when: (r) => r.m === 's' }), check('d', 'Dashes and dots as well', true)],
    run: ({ s, b }) => {
      let t = s.t;
      if (s.m === 'p') {
        t = t.replace(/«\s?|\s?»|[“”„‟]/g, '"').replace(/[‘’‚‛‹›′]/g, "'");
        if (b.d) t = t.replace(/—/g, '--').replace(/–/g, '-').replace(/…/g, '...').replace(/\u00a0/g, ' ');
      } else {
        const [o, c, i, j] = { en: ['“', '”', '‘', '’'], de: ['„', '“', '‚', '‘'], fr: ['«\u00a0', '\u00a0»', '‹\u00a0', '\u00a0›'], pl: ['„', '”', '‚', '’'] }[s.l]!;
        const open = String.raw`(^|[\s([{\-–—/“„«‘‚‹])`;
        t = t.replace(/(\d)"/g, '$1″').replace(/(\p{L})'(?=\p{L})/gu, '$1’').replace(/'(?=\d\ds?\b)/g, '’');
        t = t.replace(new RegExp(`${open}"`, 'gmu'), `$1${o}`).replace(/"/g, c);
        t = t.replace(new RegExp(`${open}'(?=\\S)`, 'gmu'), `$1${i}`).replace(/'/g, j);
        if (b.d) t = t.replace(/(\S) -- (?=\S)/g, '$1 – ').replace(/--/g, '—').replace(/\.{3}/g, '…');
      }
      return { text: t, file: 'text.txt' };
    },
    about: {
      seo: 'Smart Quotes Converter: Curly to Straight',
      intro: 'A smart quotes converter that turns straight quotes into proper curly ones in four national styles, or curly quotes back into straight ones for code.',
      notes: ['Apostrophes inside words, as in it’s, and before years, as in ’90s, always get the right form.', 'Straight quotes are needed in code, JSON, CSV and on the command line. Word processors often swap them for curly ones.', 'An inch mark after a number, as in 27", becomes ″.'],
      example: '"It\'s fine," she said...\n“It’s fine,” she said…',
      faq: [['Why does my code fail after copying from Word?', 'Word replaced the straight quotes with curly ones. Convert them back here.'], ['Which quotes are right for my language?', 'English uses “ ”, German „ “, French « » with narrow spaces, and Polish „ ”.'], ['Does it handle nested quotes?', 'Yes, single quotes inside double ones, as long as spaces or punctuation separate them.']],
    },
  },
  'text-similarity': {
    fields: [area('a', 'First text', 'kitten', { rows: 4 }), area('b', 'Second text', 'sitting', { rows: 4 }), select('u', 'Compare', [['c', 'Characters'], ['w', 'Words']]), check('low', 'Ignore case', false)],
    run: ({ s, b }) => {
      const read = (t: string) => {
        const x = b.low ? t.toLowerCase() : t;
        return s.u === 'c' ? graphemes(cap(x, 5000)) : wordsOf(cap(x, 50_000));
      };
      const [A, B] = [read(s.a), read(s.b)];
      const max = Math.max(A.length, B.length);
      if (!max) throw new Error('Enter some words to compare.');
      const d = editDistance(A, B);
      // Jaro similarity.
      const range = Math.max(0, Math.floor(max / 2) - 1);
      const [ma, mb] = [A.map(() => false), B.map(() => false)];
      let hits = 0;
      A.forEach((x, i) => {
        for (let j = Math.max(0, i - range); j <= Math.min(B.length - 1, i + range); j++)
          if (!mb[j] && B[j] === x) {
            ma[i] = mb[j] = true;
            hits++;
            break;
          }
      });
      const [ha, hb] = [A.filter((_, i) => ma[i]), B.filter((_, i) => mb[i])];
      const moved = ha.filter((x, i) => x !== hb[i]).length / 2;
      const jaro = hits ? (hits / A.length + hits / B.length + (hits - moved) / hits) / 3 : 0;
      let pre = 0;
      while (pre < 4 && pre < A.length && A[pre] === B[pre]) pre++;
      const [sa, sb] = [new Set(A), new Set(B)];
      const both = [...sa].filter((x) => sb.has(x)).length;
      return { rows: [['Similarity', unit((1 - d / max) * 100, '%', 2)], ['Levenshtein distance', d], ['With swaps of neighbours', editDistance(A, B, true)], ['Jaro', fix(jaro, 4)], ['Jaro–Winkler', fix(jaro + pre * 0.1 * (1 - jaro), 4)], ['Jaccard (shared items)', fix(both / (sa.size + sb.size - both), 4)], ['Hamming distance', A.length === B.length ? A.filter((x, i) => x !== B[i]).length : 'Needs equal lengths'], ['Lengths', `${A.length} and ${B.length}`]] };
    },
    about: {
      seo: 'Text Similarity: Levenshtein, Jaro–Winkler',
      intro: 'A text similarity checker that compares two strings or texts by Levenshtein, Damerau, Jaro–Winkler, Jaccard and Hamming, as distance and percent.',
      notes: ['The Levenshtein distance is the smallest number of insertions, deletions and replacements that turn one text into the other.', 'Jaro–Winkler favours strings with the same beginning and is popular for names.', 'Comparing words suits longer texts. Characters are limited to 5,000 a side, words to 50,000 characters.'],
      example: 'kitten and sitting\nDistance 3, similarity 57.14%',
      faq: [['What counts as similar?', 'For names above about 85% is usually a typing error. Test the threshold on your own data.'], ['Can this detect plagiarism?', 'Only between two texts you have. It does not search the web.'], ['Why is the swap distance smaller?', 'It counts two swapped neighbours, as in “teh”, as one mistake instead of two.']],
    },
  },
  'extract-numbers': {
    fields: [area('t', 'Text', 'Invoice 1042: 3 chairs at 49.90, 1 desk at 1,299.00, discount -50'), select('d', 'Decimal sign', [['.', 'Point: 1,299.50'], [',', 'Comma: 1.299,50']]), select('sep', 'Output', [['line', 'One per line'], ['comma', 'With commas'], ['space', 'With spaces']]), check('neg', 'Read minus signs', true), check('int', 'Whole numbers only', false)],
    run: ({ s, b }) => {
      const [dec, group] = s.d === '.' ? ['\\.', ','] : [',', '\\.'];
      const re = new RegExp(`${b.neg ? '(?<![\\d\\p{L}])[-−]?' : ''}(?:\\d{1,3}(?:${group}\\d{3})+(?!\\d)|\\d+)(?:${dec}\\d+)?`, 'gu');
      let v = [...cap(s.t, 5_000_000).matchAll(re)].map((m) => m[0].replace('−', '-').replace(new RegExp(group, 'g'), '').replace(',', '.'));
      if (b.int) v = v.filter((x) => !x.includes('.'));
      if (!v.length) throw new Error('There are no numbers in this text.');
      const n = v.map(Number);
      const sum = n.reduce((x, y) => x + y, 0);
      const min = n.reduce((x, y) => Math.min(x, y));
      const max = n.reduce((x, y) => Math.max(x, y));
      const num = (x: number): Cell => (Number.isFinite(x) ? Number(x.toPrecision(14)) : 'Too large');
      return { rows: [['Numbers found', v.length], ['Sum', num(sum)], ['Average', num(sum / v.length)], ['Smallest', num(min)], ['Largest', num(max)]], text: v.join({ line: '\n', comma: ', ', space: ' ' }[s.sep]), textLabel: 'Numbers', file: 'numbers.txt' };
    },
    about: {
      seo: 'Extract Numbers from Text and Add Them Up',
      intro: 'Extract all numbers from a text, with decimals, thousands separators and minus signs, as a clean list with their sum, average, smallest and largest.',
      notes: ['1,299.00 is read as one number. Choose the comma as decimal sign for texts such as 1.299,00.', 'The output always uses a point and no thousands separators, ready for a spreadsheet.', 'Dates and phone numbers are split into their parts: 2026-03-09 gives 2026, 03 and 09.'],
      example: '3 chairs at 49.90, 1 desk at 1,299.00\n3, 49.90, 1, 1299.00',
      faq: [['How do I add up prices from an email?', 'Paste the text and read the sum. Delete other numbers, such as quantities, first.'], ['Are percentages and currencies recognised?', 'The number is taken and the sign is dropped.'], ['Why is a minus missing?', 'A dash directly after a letter or digit is read as a hyphen, as in A-12 or 10-20.']],
    },
  },
  'random-line-picker': {
    fields: [area('t', 'Lines', 'Ada\nBlaise\nGrace\nLinus\nMargaret', { rows: 8 }), select('m', 'Do this', [['p', 'Pick lines'], ['s', 'Shuffle all lines']]), num('n', 'How many', 2, { min: 1, max: 100000, int: true, when: (r) => r.m === 'p' }), check('rep', 'Allow the same line twice', false, { when: (r) => r.m === 'p' }), check('num', 'Number the result', false)],
    action: 'Draw again',
    run: ({ n, s, b }) => {
      const l = linesOf(s.t).map((x) => x.trim()).filter(Boolean);
      if (!l.length) throw new Error('Enter at least one line.');
      if (s.m === 'p' && !b.rep && n.n > l.length) throw new Error(`There are only ${l.length} lines. Pick fewer, or allow repeats.`);
      const out = s.m === 's' ? shuffle(l) : b.rep ? Array.from({ length: n.n }, () => shuffleOne(l)) : shuffle(l).slice(0, n.n);
      return { rows: [['Lines entered', l.length], ...(s.m === 'p' && !b.rep ? ([['Chance for each line', unit((n.n / l.length) * 100, '%', 2)]] as [string, Cell][]) : [])], text: out.map((x, i) => (b.num ? `${i + 1}. ${x}` : x)).join('\n'), textLabel: 'Drawn', file: 'drawn.txt' };
    },
    about: {
      seo: 'Random Line Picker and List Shuffler',
      intro: 'A random line picker that draws winners, names or tasks from a list, or shuffles all lines, with fair randomness from your browser’s crypto API.',
      how: ['Paste the list, one entry per line.', 'Choose how many to draw, or shuffle everything.', 'Press **Draw again** for a new result.'],
      notes: ['Every line has the same chance. A name that appears twice has two chances.', 'Randomness comes from `crypto.getRandomValues`, without the bias of simpler methods.', 'Nothing is uploaded or recorded, so take a screenshot if you need proof of a draw.'],
      example: 'Ada, Blaise, Grace, Linus, Margaret\nPicked: Grace, Ada',
      faq: [['Is it suitable for a giveaway?', 'Yes. Record your screen during the draw so that others can see it was not repeated.'], ['How do I remove duplicates first?', 'With the duplicate line remover.'], ['Can I give someone a higher chance?', 'Enter their line several times.']],
    },
  },
  'fancy-text-generator': {
    fields: [text('t', 'Your text', 'Hello World 123')],
    run: ({ s }) => {
      const t = cap(s.t, 5000);
      const mark = (c: string) => graphemes(t).map((g) => (/\s/.test(g) ? g : g + c)).join('');
      const map = (M: Record<string, string>, x = t.toLowerCase()) => [...x].map((c) => (Object.hasOwn(M, c) ? M[c] : c)).join('');
      return { rows: [...STYLES.map((x): [string, Cell] => [x[0], styled(['Squared', 'Filled squares'].includes(x[0]) ? t.toUpperCase() : t, x)]), ['Small capitals', map(SMALL)], ['Superscript', map(SUPER)], ['Upside down', [...t].reverse().map((c) => (Object.hasOwn(FLIP, c) ? FLIP[c] : c)).join('')], ['Struck through', mark('\u0336')], ['Underlined', mark('\u0332')], ['Spaced', graphemes(t).join(' ')]] };
    },
    about: {
      seo: 'Fancy Text Generator: Bold, Script, Gothic',
      intro: 'A fancy text generator that writes your words in bold, italic, script, Gothic, circled and other Unicode letters for bios, posts and usernames.',
      how: ['Type your text.', 'Pick a style and press copy beside it.', 'Paste it into a profile, post or message.'],
      notes: ['These are special Unicode characters, not fonts, so they keep their look wherever they are pasted.', 'Screen readers spell them out or skip them, and search does not find them. Use them for decoration, never for whole posts.', 'Letters with accents stay as they are.'],
      example: 'Hello\n𝐇𝐞𝐥𝐥𝐨  𝓗𝓮𝓵𝓵𝓸  Ⓗⓔⓛⓛⓞ',
      faq: [['Why do I see empty boxes?', 'The device has no font for these characters. Bold and italic are supported most widely.'], ['Does it work on Instagram and X?', 'Yes, in bios, captions and posts. Usernames often allow only plain letters.'], ['Can I turn fancy text back?', 'Yes, `text.normalize("NFKC")` in JavaScript restores most of the styles.']],
    },
  },
  'zalgo-text-generator': {
    fields: [area('t', 'Text', 'He comes', { rows: 3 }), num('n', 'Strength', 5, { min: 1, max: 30, int: true }), check('up', 'Above', true), check('mid', 'Through the middle', true), check('down', 'Below', true)],
    action: 'Generate again',
    run: ({ n, s, b }) => {
      const range = (a: number, z: number) => Array.from({ length: z - a + 1 }, (_, i) => String.fromCodePoint(a + i));
      const sets = [...(b.up ? [range(0x300, 0x315), range(0x33d, 0x344)].map((x) => x) : []), ...(b.mid ? [range(0x334, 0x338)] : []), ...(b.down ? [range(0x316, 0x319), range(0x323, 0x326), range(0x32d, 0x333)] : [])];
      if (!sets.length) throw new Error('Tick at least one position.');
      if (s.t.length * n.n * 3 > 2_000_000) throw new Error('That text is too long for this strength.');
      const kinds = [b.up && sets.slice(0, 2).flat(), b.mid && range(0x334, 0x338), b.down && sets.slice(-3).flat()].filter((x): x is string[] => Boolean(x));
      const out = graphemes(s.t).map((g) => (/\s/.test(g) ? g : g + kinds.map((k) => Array.from({ length: k.length === 5 ? Math.ceil(n.n / 5) : n.n }, () => shuffleOne(k)).join('')).join(''))).join('');
      return { rows: [['Characters', out.length]], text: out };
    },
    about: {
      seo: 'Zalgo Text Generator: Glitch and Cursed Text',
      intro: 'A Zalgo text generator that piles random marks above, through and below your letters for a glitchy, cursed look, at a strength you choose.',
      notes: ['The effect uses combining accents, which Unicode allows to be stacked without limit.', 'High strengths cover the lines around the text. Many sites cut the marks or reject such posts.', 'Screen readers cannot read it. Keep it for jokes.'],
      example: 'He comes\nH̸̢e̷͝ ̴c̵o̶m̸e̷s̴',
      faq: [['Where does the name come from?', 'From an internet horror meme of 2004 in which a being called Zalgo corrupts comic strips.'], ['How do I clean Zalgo text?', 'Use the accent remover, which strips the marks.'], ['Can it crash an app?', 'Normal strengths do not. Very long stacks have slowed down some apps in the past.']],
    },
  },
};

function shuffleOne<T>(list: readonly T[]): T {
  return list[randomInt(list.length)];
}

export default specs;
