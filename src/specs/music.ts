import { fix, linesOf, num, pos, select, showNumber, text, unit, area, type Cell, type Specs } from './engine';

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** “F#”, “Bb”, “Dbb”, “E♯” → letter and semitone. */
const parseNote = (s: string): { letter: string; pc: number; rest: string } | null => {
  const m = /^([A-Ga-g])((?:##|bb|[#♯b♭𝄪𝄫])?)(.*)$/u.exec(s.trim());
  if (!m) return null;
  const d = { '#': 1, '♯': 1, b: -1, '♭': -1, '##': 2, bb: -2, '𝄪': 2, '𝄫': -2 }[m[2]] ?? 0;
  const letter = m[1].toUpperCase();
  return { letter, pc: mod(LETTER[letter] + d, 12), rest: m[3] };
};
/** Spells a pitch class on a given letter, so that a scale uses each letter once. */
const spell = (pc: number, letter: string) => {
  const d = mod(pc - LETTER[letter] + 6, 12) - 6;
  return letter + ({ 0: '', 1: '♯', 2: '𝄪', [-1]: '♭', [-2]: '𝄫' }[d] ?? (d > 0 ? '♯'.repeat(d) : '♭'.repeat(-d)));
};
const above = (letter: string, steps: number) => 'CDEFGAB'[mod('CDEFGAB'.indexOf(letter) + steps, 7)];
const ROOTS: [string, string][] = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'].map((r) => [r, r.replace('#', '♯').replace(/b$/, '♭')]);

/** Intervals as [semitones, letter steps]. */
const CHORDS: Record<string, [name: string, notes: [number, number][]]> = {
  '': ['Major', [[0, 0], [4, 2], [7, 4]]],
  m: ['Minor', [[0, 0], [3, 2], [7, 4]]],
  '7': ['Dominant seventh', [[0, 0], [4, 2], [7, 4], [10, 6]]],
  maj7: ['Major seventh', [[0, 0], [4, 2], [7, 4], [11, 6]]],
  m7: ['Minor seventh', [[0, 0], [3, 2], [7, 4], [10, 6]]],
  sus2: ['Suspended second', [[0, 0], [2, 1], [7, 4]]],
  sus4: ['Suspended fourth', [[0, 0], [5, 3], [7, 4]]],
  dim: ['Diminished', [[0, 0], [3, 2], [6, 4]]],
  dim7: ['Diminished seventh', [[0, 0], [3, 2], [6, 4], [9, 6]]],
  m7b5: ['Half-diminished', [[0, 0], [3, 2], [6, 4], [10, 6]]],
  aug: ['Augmented', [[0, 0], [4, 2], [8, 4]]],
  '6': ['Sixth', [[0, 0], [4, 2], [7, 4], [9, 5]]],
  m6: ['Minor sixth', [[0, 0], [3, 2], [7, 4], [9, 5]]],
  '9': ['Ninth', [[0, 0], [4, 2], [7, 4], [10, 6], [2, 1]]],
  maj9: ['Major ninth', [[0, 0], [4, 2], [7, 4], [11, 6], [2, 1]]],
  m9: ['Minor ninth', [[0, 0], [3, 2], [7, 4], [10, 6], [2, 1]]],
  add9: ['Added ninth', [[0, 0], [4, 2], [7, 4], [2, 1]]],
  mmaj7: ['Minor major seventh', [[0, 0], [3, 2], [7, 4], [11, 6]]],
  '7sus4': ['Seventh, suspended fourth', [[0, 0], [5, 3], [7, 4], [10, 6]]],
  '5': ['Power chord', [[0, 0], [7, 4]]],
};
// Objects list keys that look like numbers first, so the menu needs its own order.
const CHORD_ORDER = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'dim', 'dim7', 'm7b5', 'aug', '6', 'm6', '9', 'maj9', 'm9', 'add9', 'mmaj7', '7sus4', '5'];
const SCALES: Record<string, [name: string, steps: number[]]> = {
  major: ['Major (Ionian)', [0, 2, 4, 5, 7, 9, 11]],
  minor: ['Natural minor (Aeolian)', [0, 2, 3, 5, 7, 8, 10]],
  harmonic: ['Harmonic minor', [0, 2, 3, 5, 7, 8, 11]],
  melodic: ['Melodic minor, upwards', [0, 2, 3, 5, 7, 9, 11]],
  dorian: ['Dorian', [0, 2, 3, 5, 7, 9, 10]],
  phrygian: ['Phrygian', [0, 1, 3, 5, 7, 8, 10]],
  lydian: ['Lydian', [0, 2, 4, 6, 7, 9, 11]],
  mixolydian: ['Mixolydian', [0, 2, 4, 5, 7, 9, 10]],
  locrian: ['Locrian', [0, 1, 3, 5, 6, 8, 10]],
  phrygiandominant: ['Phrygian dominant', [0, 1, 4, 5, 7, 8, 10]],
  hungarian: ['Hungarian minor', [0, 2, 3, 6, 7, 8, 11]],
  majorpenta: ['Major pentatonic', [0, 2, 4, 7, 9]],
  minorpenta: ['Minor pentatonic', [0, 3, 5, 7, 10]],
  blues: ['Blues', [0, 3, 5, 6, 7, 10]],
  wholetone: ['Whole tone', [0, 2, 4, 6, 8, 10]],
  chromatic: ['Chromatic', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
};
const PENTA: Record<string, number[]> = { majorpenta: [0, 1, 2, 4, 5], minorpenta: [0, 2, 3, 4, 6], blues: [0, 2, 3, 4, 4, 6] };
const scaleNotes = (root: string, key: string) => {
  const r = parseNote(root)!;
  const s = SCALES[key][1];
  return s.map((x, i) => (s.length === 7 || PENTA[key] ? spell(mod(r.pc + x, 12), above(r.letter, PENTA[key]?.[i] ?? i)) : (/b|♭/.test(root) || root === 'F' ? FLAT : SHARP)[mod(r.pc + x, 12)]));
};
const keyboard = (on: Map<number, string>) => {
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
  const blacks: [number, number][] = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6], [13, 8], [15, 9], [18, 11], [20, 12], [22, 13]];
  const dot = (x: number, y: number, k: number, fill: string) => (on.has(k) ? `<circle cx="${x}" cy="${y}" r="9" fill="${fill}"/>` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 424 134" width="424" height="134"><rect width="424" height="134" fill="#fff"/>${whites.map((k, i) => `<rect x="${2 + i * 30}" y="2" width="30" height="130" fill="#fff" stroke="#8a979d"/>${dot(17 + i * 30, 112, k, '#1f6f54')}`).join('')}${blacks.map(([k, i]) => `<rect x="${2 + i * 30 - 10}" y="2" width="20" height="82" fill="#12242b"/>${dot(2 + i * 30, 68, k, '#5fc7a0')}`).join('')}</svg>`;
};
const chordOf = (s: string) => {
  const t = parseNote(s);
  if (!t) return null;
  const [body, bass] = t.rest.split('/');
  return { ...t, quality: body, bass };
};

const specs: Specs = {
  'note-frequency-calculator': {
    fields: [select('m', 'Convert', [['n', 'Note to frequency'], ['f', 'Frequency to note'], ['k', 'MIDI number to note']]), text('n', 'Note', 'A4', { hint: 'With octave: C4 is middle C.', when: (r) => r.m === 'n' }), pos('f', 'Frequency (Hz)', 261.63, { max: 1e6, when: (r) => r.m === 'f' }), num('k', 'MIDI number', 60, { min: 0, max: 127, int: true, when: (r) => r.m === 'k' }), pos('a', 'A4 (Hz)', 440, { min: 300, max: 600 })],
    run: ({ n, s }) => {
      let midi = n.k;
      if (s.m === 'n') {
        const p = parseNote(s.n);
        const o = p && /^-?\d+$/.test(p.rest.trim()) ? Number(p.rest) : NaN;
        if (!p || Number.isNaN(o) || Math.abs(o) > 12) throw new Error('Write the note with its octave, such as A4, C#5 or Bb3.');
        const d = p.pc - LETTER[p.letter];
        midi = (o + 1) * 12 + LETTER[p.letter] + (d > 6 ? d - 12 : d < -6 ? d + 12 : d);
      } else if (s.m === 'f') midi = 69 + 12 * Math.log2(n.f / n.a);
      const near = Math.round(midi);
      const f = (m: number) => n.a * 2 ** ((m - 69) / 12);
      const cents = (midi - near) * 100;
      const name = (m: number) => { const i = mod(m, 12); const o = Math.floor(m / 12) - 1; return SHARP[i] === FLAT[i] ? `${SHARP[i]}${o}` : `${SHARP[i]}${o} or ${FLAT[i]}${o}`; };
      return { rows: [['Note', name(near)], ['Frequency', unit(f(midi), 'Hz', 3)], ...((s.m === 'f' ? [['Off by', Math.abs(cents) < 0.05 ? 'Nothing' : `${cents > 0 ? '+' : ''}${fix(cents, 1)} cents`], ['Exact pitch of the note', unit(f(near), 'Hz', 3)]] : []) as [string, Cell][]), ['MIDI number', near], ['Piano key', near >= 21 && near <= 108 ? near - 20 : 'Beyond the piano'], ['Wavelength in air', unit(343.2 / f(midi), 'm', 3)]], table: { caption: 'The same note in every octave', head: ['Note', 'Frequency (Hz)', 'MIDI'], rows: Array.from({ length: 11 }, (_, i) => mod(near, 12) + 12 * i).filter((m) => m <= 127).map((m) => [name(m), fix(f(m), 3), m]) } };
    },
    about: {
      seo: 'Note Frequency Calculator: Notes, Hz, MIDI',
      intro: 'A note frequency calculator that converts notes to hertz, hertz to the nearest note with its error in cents, and MIDI numbers, for any concert pitch.',
      notes: ['In equal temperament each semitone multiplies the frequency by the twelfth root of 2.', 'Octaves are numbered as in most software: middle C is C4 and has the MIDI number 60. Some makers call it C3.', 'Change A4 to 442 Hz for many European orchestras or 415 Hz for baroque music.'],
      example: 'C4\n261.626 Hz, MIDI 60',
      faq: [['What is a cent?', 'A hundredth of a semitone. Trained ears notice differences of about 5 cents.'], ['Which frequencies does a piano have?', 'From A0 at 27.5 Hz to C8 at 4,186 Hz.'], ['Is 432 Hz better than 440 Hz?', 'There is no evidence for it. It is simply about a third of a semitone lower.']],
    },
  },
  'chord-notes-finder': {
    fields: [select('r', 'Root', ROOTS), select('q', 'Chord', Object.entries(CHORDS).sort(([a], [b]) => CHORD_ORDER.indexOf(a) - CHORD_ORDER.indexOf(b)).map(([k, [l]]): [string, string] => [k || 'major', k ? `${l} (${k.replace('b5', '♭5')})` : l])), select('i', 'Lowest note', [['0', 'Root'], ['1', 'First inversion'], ['2', 'Second inversion'], ['3', 'Third inversion']])],
    run: ({ s }) => {
      const key = s.q === 'major' ? '' : s.q;
      const [name, iv] = CHORDS[key];
      const r = parseNote(s.r)!;
      const inv = Number(s.i);
      if (inv >= iv.length) throw new Error('This chord has too few notes for that inversion.');
      const notes = iv.map(([x, st]) => spell(mod(r.pc + x, 12), above(r.letter, st)));
      const order = [...notes.slice(inv), ...notes.slice(0, inv)];
      const names = ['Root', 'Minor second', 'Second', 'Minor third', 'Third', 'Fourth', 'Diminished fifth', 'Fifth', 'Augmented fifth', 'Sixth', 'Minor seventh', 'Major seventh'];
      const on = new Map<number, string>();
      let last = -1;
      [...iv.slice(inv), ...iv.slice(0, inv)].forEach(([x], i) => {
        let k = mod(r.pc + x, 12);
        while (k <= last) k += 12;
        if (k < 24) on.set(k, order[i]);
        last = k;
      });
      return { rows: [['Notes', order.join(' ')], ['Symbol', `${s.r.replace('#', '♯').replace(/b$/, '♭')}${key.replace('b5', '♭5')}${inv ? `/${order[0]}` : ''}`], ['Name', `${s.r.replace('#', '♯').replace(/b$/, '♭')} ${name.toLowerCase()}`], ['Semitones from the root', iv.map(([x], i) => (i === 4 || (key === 'add9' && i === 3) ? x + 12 : x)).join(', ')]], svg: keyboard(on), table: { caption: 'Its notes', head: ['Note', 'Interval'], rows: iv.map(([x], i) => [notes[i], key.includes('9') && x === 2 ? 'Ninth' : key === 'dim7' && x === 9 ? 'Diminished seventh' : names[x]]) } };
    },
    about: {
      seo: 'Chord Notes Finder with Piano Keyboard',
      intro: 'A chord notes finder that shows the notes of any chord, from major and minor to ninths and half-diminished, with inversions and a piano keyboard.',
      notes: ['Notes are spelled as in theory: C minor has E♭, not D♯, and a diminished seventh may need double flats.', 'An inversion puts another note than the root at the bottom.', 'The keyboard shows two octaves from C.'],
      example: 'C minor seventh\nC E♭ G B♭',
      faq: [['What makes a chord major or minor?', 'The third: four semitones above the root for major, three for minor.'], ['How do I play it on the guitar?', 'Find these notes on neighbouring strings. Order and repeats do not matter much.'], ['What is C7 compared with Cmaj7?', 'C7 has B♭ and wants to move on. Cmaj7 has B and sounds soft and at rest.']],
    },
  },
  'musical-scale-finder': {
    fields: [select('r', 'Root', ROOTS), select('k', 'Scale', Object.entries(SCALES).map(([k, [l]]): [string, string] => [k, l]))],
    run: ({ s }) => {
      const notes = scaleNotes(s.r, s.k);
      const steps = SCALES[s.k][1];
      const pc = parseNote(s.r)!.pc;
      const gap = steps.map((x, i) => (steps[i + 1] ?? 12) - x);
      const on = new Map<number, string>();
      [...steps, 12].forEach((x, i) => pc + x < 24 && on.set(pc + x, notes[i % notes.length]));
      const rows: [string, Cell][] = [['Notes', notes.join(' ')], ['Steps in semitones', gap.join(' ')]];
      let table;
      if (steps.length === 7) {
        const chords = steps.map((x, i) => {
          const [t, f] = [mod(steps[(i + 2) % 7] - x, 12), mod(steps[(i + 4) % 7] - x, 12)];
          const q = t === 4 && f === 7 ? '' : t === 3 && f === 7 ? 'm' : t === 3 && f === 6 ? 'dim' : t === 4 && f === 8 ? 'aug' : t === 4 && f === 6 ? '(♭5)' : t === 2 ? '(sus2)' : '?';
          const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i];
          return [q === 'm' || q === 'dim' ? roman.toLowerCase() + (q === 'dim' ? '°' : '') : roman + (q === 'aug' ? '+' : ''), notes[i] + q, [notes[i], notes[(i + 2) % 7], notes[(i + 4) % 7]].join(' ')];
        });
        table = { caption: 'Chords of the scale', head: ['Degree', 'Chord', 'Notes'], rows: chords };
        if (s.k === 'major') rows.push(['Relative minor', `${notes[5]} minor`]);
        if (s.k === 'minor') rows.push(['Relative major', `${notes[2]} major`]);
        rows.push(['Sharps or flats', (() => { const a = notes.filter((n) => /[♯𝄪]/u.test(n)).length; const b = notes.filter((n) => /[♭𝄫]/u.test(n)).length; return a && b ? `${a} sharps, ${b} flats` : a ? `${a} ${a === 1 ? 'sharp' : 'sharps'}` : b ? `${b} ${b === 1 ? 'flat' : 'flats'}` : 'None'; })()]);
      }
      return { rows, svg: keyboard(on), table };
    },
    about: {
      seo: 'Musical Scale Finder: Notes and Chords',
      intro: 'A musical scale finder with the notes of 16 scales and modes in every key, the chords built on each degree, the relative key and a piano keyboard.',
      notes: ['Seven-note scales use each letter once, so G♯ major has F𝄪 rather than G.', 'Capital Roman numerals stand for major chords, small ones for minor.', 'The keyboard starts at C and shows one octave of the scale.'],
      example: 'D major\nD E F♯ G A B C♯',
      faq: [['Which scale should a beginner learn first?', 'C major, since it only has white keys, or the minor pentatonic on the guitar.'], ['What is a mode?', 'A scale that starts on another degree of the major scale. D Dorian has the same notes as C major.'], ['Which chords sound good together?', 'Those in the table. The first, fourth and fifth degree carry thousands of songs.']],
    },
  },
  'chord-transposer': {
    fields: [area('t', 'Song or chords', 'C        G/B      Am7     F\nTwinkle, twinkle, little star\n[C]How I [F]wonder [G7]what you [C]are', { rows: 7 }), num('n', 'Semitones', 2, { min: -11, max: 11, int: true, hint: 'Minus for down. A capo in fret 2 sounds 2 higher.' }), select('a', 'Write', [['auto', 'What fits the key'], ['s', 'Sharps'], ['f', 'Flats']])],
    run: ({ n, s }) => {
      const CH = /^[A-G](?:#|♯|b|♭)?(?:maj|min|dim|aug|sus|add|m|M|°|ø|\+|-|\d|#|♯|b|♭|\(|\)|,)*(?:\/[A-G](?:#|♯|b|♭)?)?$/;
      let seen = 0;
      const chords: number[] = [];
      const lines = linesOf(s.t);
      const isChords = (l: string) => { const w = l.trim().split(/[\s|]+/).filter((x) => x && !/^(N\.?C\.?|x\d+|-+|:|\d+x)$/i.test(x)); return w.length > 0 && w.every((x) => CH.test(x)); };
      let minor = false;
      const visit = (c: string) => { const p = parseNote(c)!; if (!seen) minor = /^m(?!aj)/.test(p.rest); chords.push(mod(p.pc + n.n, 12)); seen++; };
      lines.forEach((l) => (isChords(l) ? l.match(/[^\s|]+/g)!.forEach((c) => CH.test(c) && visit(c)) : l.replace(/\[([^\]\s]+)\]/g, (m, c: string) => (CH.test(c) && visit(c), m))));
      if (!seen) throw new Error('No chords were found. Put them on their own line, or in brackets such as [Am].');
      // The first chord is a fair guess for the key: F and the flat keys want flats.
      const flat = s.a === 'f' || (s.a === 'auto' && (minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 8, 10]).includes(chords[0]));
      const names = (flat ? FLAT : SHARP).map((x) => x.replace('♯', '#').replace('♭', 'b'));
      const up = (c: string) => c.replace(/(^|\/)([A-G])([#♯b♭]?)/g, (_, a: string, l: string, x = '') => a + names[mod(parseNote(l + x)!.pc + n.n, 12)]);
      const text = lines.map((l) => {
        if (!isChords(l)) return l.replace(/\[([^\]\s]+)\]/g, (m, c: string) => (CH.test(c) ? `[${up(c)}]` : m));
        let shift = 0;
        // Keep each chord above its syllable.
        return l.replace(/([^\s|]+)([ ]*)/g, (m, c: string, gap: string) => {
          if (!CH.test(c)) return m;
          const w = up(c);
          const want = gap.length + shift + c.length - w.length;
          const g = gap ? Math.max(1, want) : 0;
          shift = gap ? want - g : shift + c.length - w.length;
          return w + ' '.repeat(g);
        }).trimEnd();
      }).join('\n');
      return { rows: [['Chords changed', seen], ['Same as a capo in fret', mod(n.n, 12) || 'None']], text, textLabel: 'Transposed' };
    },
    about: {
      seo: 'Chord Transposer: Change the Key of a Song',
      intro: 'A chord transposer that moves the chords of a song up or down by semitones, keeps them above the right words and leaves the lyrics alone.',
      notes: ['Chords are found on lines that hold nothing else, or in square brackets as in ChordPro files.', 'Bass notes after a slash are moved too.', 'Flats are written when the first chord is F or a flat one. Choose for yourself if that does not suit.'],
      example: 'C G/B Am7 F, up 2\nD A/C# Bm7 G',
      faq: [['How do I make a song easier to sing?', 'Move it down by two or three semitones if it is too high, and up if it is too low.'], ['How do I get easier guitar chords?', 'Transpose down until the shapes are easy, and put a capo in the fret with that number.'], ['Does it work with German chord names?', 'No, it expects B and Bb, not H and B.']],
    },
  },
  'chord-key-finder': {
    fields: [text('c', 'Chords or notes', 'Am F C G', { hint: 'Apart by spaces, such as Em C G D.' })],
    run: ({ s }) => {
      const items = s.c.trim().split(/[\s,|]+/).filter(Boolean);
      if (items.length > 100) throw new Error('Enter at most 100 chords.');
      const parsed = items.map((x) => {
        const c = chordOf(x);
        const q = c && (/^(m|min|-)(?!aj)/.test(c.quality) ? 'm' : /^(dim|°|ø)/.test(c.quality) ? 'dim' : /^[^a-z]*$|^(maj|M|add|sus|aug|\+)/.test(c.quality) ? '' : null);
        if (!c || q === null) throw new Error(`“${x.slice(0, 15)}” is not a chord. Write C, Am, F#m7 or Bb.`);
        return { pc: c.pc, q: /^m7(b5|♭5)/.test(c.quality) ? 'dim' : q };
      });
      const degrees: [number, string][] = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [11, 'dim']];
      const keys = Array.from({ length: 12 }, (_, k) => {
        const fits = parsed.filter((p) => degrees.some(([d, q]) => mod(k + d, 12) === p.pc && q === p.q)).length;
        const weigh = (tonic: number, q: string) => parsed.filter((p) => p.pc === tonic && p.q === q).length + (parsed[0].pc === tonic && parsed[0].q === q ? 1 : 0) + (parsed[parsed.length - 1].pc === tonic && parsed[parsed.length - 1].q === q ? 1 : 0);
        const [maj, min] = [weigh(k, ''), weigh(mod(k + 9, 12), 'm')];
        // In minor keys the fifth is often a major chord.
        const five = parsed.filter((p) => p.pc === mod(k + 4, 12) && p.q === '').length;
        return { k, fits: fits + 0, major: fits + maj * 0.3, minor: fits + five * 0.9 + min * 0.3, five };
      });
      const nm = (k: number) => ([1, 3, 5, 8, 10].includes(k) ? FLAT : SHARP)[k];
      const mm = (k: number) => ([0, 2, 5, 7, 10, 3].includes(k) ? FLAT : SHARP)[k];
      const list = keys.flatMap((x) => [{ name: `${nm(x.k)} major`, score: x.major, fits: x.fits }, { name: `${mm(mod(x.k + 9, 12))} minor`, score: x.minor, fits: x.fits + x.five }]).sort((a, b) => b.score - a.score);
      return { rows: [['Most likely key', list[0].name], ['Next guess', list[1].name], ['Chords in that key', `${list[0].fits} of ${parsed.length}`]], table: { caption: 'Best matches', head: ['Key', 'Chords that belong'], rows: list.slice(0, 6).map((x) => [x.name, `${x.fits} of ${parsed.length}`]) } };
    },
    about: {
      seo: 'Key Finder: What Key Are These Chords In?',
      intro: 'A key finder that tells in which key a chord progression is, with the next best guesses and how many of the chords belong to each key.',
      notes: ['It counts how many chords belong to each key, and gives weight to the first and last chord.', 'A major key and its relative minor share all chords, so the two best guesses are often such a pair.', 'Songs may change key or borrow chords. Then no key fits all of them.'],
      example: 'Am F C G\nA minor or C major',
      faq: [['How do I tell major from relative minor?', 'Listen where the song comes to rest. If that is Am rather than C, it is A minor.'], ['Why do I need the key?', 'To improvise with the right scale, to transpose and to play along with others.'], ['Can I enter single notes?', 'Notes are read as major chords. For a melody use its chords instead.']],
    },
  },
  'bpm-delay-calculator': {
    fields: [pos('b', 'Tempo (BPM)', 120, { min: 1, max: 1000 }), num('n', 'Bars', 32, { min: 1, max: 100000, int: true }), select('t', 'Time signature', [['4', '4/4'], ['3', '3/4'], ['2', '2/4'], ['3.0', '6/8'], ['5', '5/4'], ['3.5', '7/8']])],
    run: ({ n, s }) => {
      const beat = 60000 / n.b;
      const N: [string, number][] = [['Whole', 4], ['Half', 2], ['Quarter', 1], ['Eighth', 0.5], ['Sixteenth', 0.25], ['Thirty-second', 0.125]];
      const sec = (n.n * Number(s.t) * beat) / 1000;
      return { rows: [['One beat', unit(beat, 'ms', 2)], ['One bar', unit(beat * Number(s.t), 'ms', 2)], [`${n.n} bars`, `${Math.floor(sec / 60)}:${fix(sec % 60, 2).toFixed(2).padStart(5, '0')}`], ['Beats per second', unit(1000 / beat, 'Hz', 3)], ['Reverb pre-delay (1/64)', unit(beat / 16, 'ms', 2)]], table: { caption: 'Delay times (ms)', head: ['Note', 'Straight', 'Dotted', 'Triplet', 'LFO (Hz)'], rows: N.map(([l, k]) => [l, fix(beat * k, 2), fix(beat * k * 1.5, 2), fix((beat * k * 2) / 3, 2), fix(1000 / (beat * k), 3)]) } };
    },
    about: {
      seo: 'BPM Delay Time Calculator (ms) for Music',
      intro: 'A BPM delay time calculator that turns tempo into milliseconds for delay, reverb and LFO settings, with dotted notes, triplets and song length.',
      notes: ['One beat lasts 60,000 ÷ BPM milliseconds.', 'A dotted note is one and a half times as long, and a triplet two thirds.', 'The beat is taken as a quarter note, also for 6/8 and 7/8.'],
      example: '120 BPM\nQuarter 500 ms, dotted eighth 375 ms',
      faq: [['Which delay does U2’s guitar use?', 'The famous sound is mostly a dotted eighth, 375 ms at 120 BPM.'], ['How do I find the BPM of a song?', 'Tap along with the BPM tapper.'], ['How long is a 3-minute song in bars?', 'At 120 BPM in 4/4 a bar takes two seconds, so 90 bars.']],
    },
  },
  'tempo-change-calculator': {
    fields: [pos('a', 'Original tempo (BPM)', 120, { max: 2000 }), pos('b', 'New tempo (BPM)', 128, { max: 2000 }), text('l', 'Length (m:ss)', '3:30')],
    run: ({ n, s }) => {
      const m = /^(?:(\d{1,3}):)?(\d{1,5}(?:\.\d+)?)$/.exec(s.l.trim());
      if (!m) throw new Error('Write the length like 3:30, or in seconds.');
      const sec = Number(m[1] ?? 0) * 60 + Number(m[2]);
      const r = n.b / n.a;
      const semi = 12 * Math.log2(r);
      const now = sec / r;
      const show = (x: number) => { const t = Math.round(x * 10) / 10; return `${Math.floor(t / 60)}:${(t % 60).toFixed(t % 1 ? 1 : 0).padStart(t % 1 ? 4 : 2, '0')}`; };
      return { rows: [['Change', `${r >= 1 ? '+' : ''}${fix((r - 1) * 100, 2)}%`], ['New length', show(now)], ['Difference', `${now >= sec ? '+' : ''}${fix(now - sec, 1)} s`], ['Pitch change without key lock', `${semi >= 0 ? '+' : ''}${fix(semi, 2)} semitones`], ['Playback speed', `${showNumber(fix(r, 4))} times`], ['Half and double tempo', `${fix(n.b / 2, 2)} and ${fix(n.b * 2, 2)} BPM`]] };
    },
    about: {
      seo: 'Tempo Change Calculator: BPM, Pitch, Length',
      intro: 'A tempo change calculator for DJs and producers that shows the percentage, new length and pitch shift when a track is played at another BPM.',
      notes: ['Percent = new tempo ÷ old tempo − 1.', 'Without key lock, faster playback also raises the pitch by 12 × log₂ of the ratio in semitones.', 'If two tracks do not match, try half or double the tempo of one.'],
      example: '120 to 128 BPM\n+6.67%, +1.12 semitones',
      faq: [['How far can I change the tempo?', 'About 6% goes unnoticed for most music. With key lock 10% and more are possible.'], ['What does 45 to 33 do to a record?', 'It plays 26% slower and about five semitones lower.'], ['How do I raise the pitch by one semitone?', 'Play it 5.95% faster.']],
    },
  },
};

export default specs;
