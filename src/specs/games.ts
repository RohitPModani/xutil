import { area, check, escapeXml, fix, linesOf, num, percent, randomInt, select, showNumber, shuffle, text, type Cell, type Out, type Specs } from './engine';

const names = (s: string, min: number, what = 'names') => {
  const v = s.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean);
  if (v.length < min) throw new Error(`Enter at least ${min} ${what}, one per line.`);
  if (v.length > 5000) throw new Error('Enter at most 5,000 lines.');
  return v;
};
const pick = <T>(a: T[]) => a[randomInt(a.length)];
const letters = (s: string) => s.toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '');

/* ---- Sudoku --------------------------------------------------------------- */

const BOX = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
/** Bitmask search that always takes the cell with the fewest choices. Counts up to `limit` solutions. */
export function solveSudoku(cells: number[], limit = 2, random = false): { count: number; first: number[] | null } {
  const g = [...cells];
  const [row, col, box] = [Array<number>(9).fill(0), Array<number>(9).fill(0), Array<number>(9).fill(0)];
  for (let i = 0; i < 81; i++) if (g[i]) {
    const b = 1 << g[i];
    const [r, c, x] = [Math.floor(i / 9), i % 9, BOX(i)];
    if ((row[r] | col[c] | box[x]) & b) return { count: 0, first: null };
    row[r] |= b;
    col[c] |= b;
    box[x] |= b;
  }
  let first: number[] | null = null;
  let count = 0;
  let steps = 0;
  const go = (): void => {
    if (++steps > 2_000_000) throw new Error('This puzzle has too few clues to finish the search.');
    let at = -1;
    let few = 10;
    let mask = 0;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = 1022 & ~(row[Math.floor(i / 9)] | col[i % 9] | box[BOX(i)]);
      let k = 0;
      for (let t = m; t; t &= t - 1) k++;
      if (k < few) {
        [at, few, mask] = [i, k, m];
        if (k < 2) break;
      }
    }
    if (at < 0) {
      count++;
      first ??= [...g];
      return;
    }
    let order = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & (1 << d));
    if (random) order = shuffle(order);
    const [r, c, x] = [Math.floor(at / 9), at % 9, BOX(at)];
    for (const d of order) {
      const b = 1 << d;
      g[at] = d;
      row[r] |= b;
      col[c] |= b;
      box[x] |= b;
      go();
      g[at] = 0;
      row[r] ^= b;
      col[c] ^= b;
      box[x] ^= b;
      if (count >= limit) return;
    }
  };
  go();
  return { count, first };
}
const sudokuSvg = (g: number[], given: number[] = g) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 364 364" width="364" height="364" font-family="sans-serif" font-size="22" text-anchor="middle"><rect width="364" height="364" fill="#fff"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${2 + i * 40} 2v360M2 ${2 + i * 40}h360" stroke="#12242b" stroke-width="${i % 3 ? 0.7 : 2.5}"/>`).join('')}${g.map((d, i) => (d ? `<text x="${22 + (i % 9) * 40}" y="${30 + Math.floor(i / 9) * 40}" fill="${given[i] ? '#12242b' : '#1f6f54'}"${given[i] ? ' font-weight="700"' : ''}>${d}</text>` : '')).join('')}</svg>`;
const sudokuText = (g: number[]) => Array.from({ length: 9 }, (_, r) => g.slice(r * 9, r * 9 + 9).map((d) => d || '.').join(' ')).join('\n');

const values = (groups: [string, number][]): Record<string, number> => Object.fromEntries(groups.flatMap(([l, p]) => [...l].map((c) => [c, p])));
const POINTS: Record<string, Record<string, number>> = {
  s: values([['AEIOULNSTR', 1], ['DG', 2], ['BCMP', 3], ['FHVWY', 4], ['K', 5], ['JX', 8], ['QZ', 10]]),
  w: values([['AEIORST', 1], ['DLNU', 2], ['GHY', 3], ['BCFMPW', 4], ['KV', 5], ['X', 8], ['JQZ', 10]]),
};
const SUITS = ['♠', '♥', '♦', '♣'];
const JOKER = 'Joker';
const FREE = 'FREE';

const specs: Specs = {
  'dice-roller': {
    fields: [text('d', 'Dice', '2d6', { hint: 'Such as 3d6+2, d20, 4d6kh3 (keep highest 3) or 2d20kl1.' }), num('n', 'Rolls', 1, { min: 1, max: 1000, int: true })],
    action: 'Roll',
    run: ({ n, s }) => {
      const parts = s.d.toLowerCase().replace(/\s+/g, '').replace(/−/g, '-').replace(/(?!^)-/g, '+-').split('+').filter(Boolean);
      if (!parts.length || parts.length > 20) throw new Error('Write the dice like 2d6 or 3d6+2.');
      const terms = parts.map((p) => {
        const m = /^(-?)(\d*)d(\d+|%)(?:k([hl]?)(\d+))?$/.exec(p);
        if (!m) {
          if (/^-?\d{1,6}$/.test(p)) return { sign: 1, count: 0, sides: 0, keep: 0, low: false, add: Number(p) };
          throw new Error(`“${p.slice(0, 15)}” is not a die. Write 2d6, d20 or 3d6+2.`);
        }
        const [count, sides] = [Number(m[2] || 1), m[3] === '%' ? 100 : Number(m[3])];
        const keep = m[5] ? Number(m[5]) : count;
        if (count < 1 || count > 1000 || sides < 1 || sides > 1e6) throw new Error('Use up to 1,000 dice with up to 1,000,000 sides.');
        if (keep < 1 || keep > count) throw new Error('You cannot keep more dice than you roll.');
        return { sign: m[1] ? -1 : 1, count, sides, keep, low: m[4] === 'l', add: 0 };
      });
      if (terms.reduce((a, t) => a + t.count, 0) * n.n > 200_000) throw new Error('That is too many dice at once. Lower the number of rolls.');
      const roll = () => {
        const shown: string[] = [];
        const total = terms.reduce((a, t) => {
          if (!t.count) return a + t.add;
          const v = Array.from({ length: t.count }, () => randomInt(t.sides) + 1);
          const kept = [...v].sort((x, y) => (t.low ? x - y : y - x)).slice(0, t.keep);
          shown.push(v.slice(0, 50).join(', ') + (v.length > 50 ? ', …' : ''));
          return a + t.sign * kept.reduce((x, y) => x + y, 0);
        }, 0);
        return { total, shown: shown.join(' | ') || '–' };
      };
      const all = Array.from({ length: n.n }, roll);
      const plain = terms.every((t) => t.keep === t.count);
      const [lo, hi] = [terms.reduce((a, t) => a + (t.count ? (t.sign > 0 ? t.keep : -t.keep * t.sides) : t.add), 0), terms.reduce((a, t) => a + (t.count ? (t.sign > 0 ? t.keep * t.sides : -t.keep) : t.add), 0)];
      const range: [string, Cell][] = [['Possible', `${showNumber(lo)} to ${showNumber(hi)}`], ...((plain ? [['Average in the long run', fix(terms.reduce((a, t) => a + (t.count ? (t.sign * t.count * (t.sides + 1)) / 2 : t.add), 0), 2)]] : []) as [string, Cell][])];
      if (n.n === 1) return { rows: [['Total', all[0].total], ['Dice', all[0].shown], ...range] };
      return { rows: [['Sum of all rolls', all.reduce((a, r) => a + r.total, 0)], ['Average', fix(all.reduce((a, r) => a + r.total, 0) / n.n, 2)], ['Lowest', Math.min(...all.map((r) => r.total))], ['Highest', Math.max(...all.map((r) => r.total))], ...range], table: { caption: 'Rolls', head: ['Roll', 'Total', 'Dice'], rows: all.map((r, i) => [i + 1, r.total, r.shown]) } };
    },
    about: {
      seo: 'Dice Roller: d6, d20, 3d6+2 and More',
      intro: 'A dice roller for board games and role play that rolls any dice, from a single d6 to 4d6 keep the highest three, fairly and as often as you like.',
      notes: ['2d6 means two dice with six sides. Add or subtract numbers and other dice, as in 1d8+2d6-1.', '`kh1` keeps the highest die and `kl1` the lowest: 2d20kh1 is a roll with advantage.', 'The numbers come from the browser’s cryptographic generator, so every side has the same chance.'],
      example: '3d6+2\n5 to 20, average 12.5',
      faq: [['Is it really random?', 'Yes, more evenly than most real dice, which are never perfectly balanced.'], ['What does d% mean?', 'A die with 100 sides, usually rolled with two ten-sided ones.'], ['How likely is a sum of 7 with two dice?', '6 in 36, or 16.7%. It is the most likely sum.']],
    },
  },
  'coin-flipper': {
    fields: [num('n', 'Flips', 1, { min: 1, max: 100000, int: true }), text('a', 'Side 1', 'Heads'), text('b', 'Side 2', 'Tails')],
    action: 'Flip',
    run: ({ n, s }) => {
      const v = Array.from({ length: n.n }, () => randomInt(2));
      const heads = v.filter((x) => !x).length;
      if (n.n === 1) return { rows: [['Result', v[0] ? s.b : s.a]] };
      let [run, best, at] = [0, 0, 0];
      v.forEach((x, i) => { run = i && x === v[i - 1] ? run + 1 : 1; if (run > best) [best, at] = [run, x]; });
      return { rows: [[s.a, `${showNumber(heads)} (${fix((heads / n.n) * 100, 2)}%)`], [s.b, `${showNumber(n.n - heads)} (${fix((1 - heads / n.n) * 100, 2)}%)`], ['Longest row', `${best} × ${at ? s.b : s.a}`]], ...(n.n <= 2000 ? { text: v.map((x) => (x ? s.b : s.a)).join(n.n <= 100 ? '\n' : ' '), textLabel: 'In order' } : {}) };
    },
    about: {
      seo: 'Coin Flipper: Heads or Tails, Once or 1000×',
      intro: 'A coin flipper that decides between heads and tails with a fair random generator, once or up to 100,000 times, with counts and the longest streak.',
      notes: ['Both sides have exactly the same chance, and the flips do not influence each other.', 'Rename the sides to decide between any two things.', 'In 100 flips a row of six or more is quite normal.'],
      example: '10 flips\nHeads 6 (60%), Tails 4 (40%)',
      faq: [['Is a real coin fair?', 'Nearly. Tests show that it lands on the side that faced up at the start about 51% of the time.'], ['Is tails due after five heads?', 'No. The coin has no memory, so it is still one half.'], ['Can I use it for a draw?', 'Yes, but agree on the sides first and flip only once.']],
    },
  },
  'random-team-generator': {
    lead: false,
    fields: [area('p', 'Names', 'Asha\nBen\nChloe\nDev\nEmma\nFaisal\nGrace\nHiro', { rows: 8 }), select('m', 'Make', [['t', 'A number of teams'], ['s', 'Teams of a size']]), num('n', 'Number', 2, { min: 1, max: 1000, int: true }), text('w', 'Team name', 'Team', { optional: true })],
    action: 'Mix again',
    run: ({ n, s }) => {
      const p = shuffle(names(s.p, 2));
      const k = s.m === 't' ? n.n : Math.max(1, Math.round(p.length / n.n));
      if (k > p.length) throw new Error(`There are only ${p.length} names for ${k} teams.`);
      const teams = Array.from({ length: k }, (_, t) => p.filter((_, i) => i % k === t));
      const nm = s.w.trim() || 'Team';
      return { rows: [['Teams', k], ['People', p.length], ['Size', teams[0].length === teams[k - 1].length ? String(teams[0].length) : `${teams[k - 1].length} to ${teams[0].length}`]], text: teams.map((t, i) => `${nm} ${i + 1}\n${t.map((x) => `- ${x}`).join('\n')}`).join('\n\n'), textLabel: 'Teams', file: 'teams.txt' };
    },
    about: {
      seo: 'Random Team Generator: Split Names into Groups',
      intro: 'A random team generator that splits a list of names into fair groups, by the number of teams or their size, for sport, school and workshops.',
      notes: ['Names are shuffled first and then dealt out like cards, so team sizes differ by one at most.', 'Paste a column from a spreadsheet, one name per line, or names with commas.', 'The names stay in your browser.'],
      example: '8 names, 2 teams\nTwo teams of 4',
      faq: [['Can I keep two people apart?', 'Not directly. Mix again until it fits, or swap two names.'], ['How do I choose captains?', 'Take the first name of each team, since the order is random too.'], ['How do I pick a single winner?', 'Use the random name picker.']],
    },
  },
  'random-name-picker': {
    fields: [area('p', 'Names', 'Asha\nBen\nChloe\nDev\nEmma\nFaisal', { rows: 8 }), num('n', 'Winners', 1, { min: 1, max: 5000, int: true }), check('d', 'Count repeated names once', false)],
    action: 'Pick again',
    run: ({ n, s, b }) => {
      const all = names(s.p, 1);
      const p = b.d ? [...new Set(all)] : all;
      if (n.n > p.length) throw new Error(`There are only ${p.length} names to pick from.`);
      const w = shuffle(p).slice(0, n.n);
      return { rows: [...((n.n === 1 ? [['Winner', w[0]]] : [['Winners', n.n]]) as [string, Cell][]), ['Entries', p.length], ['Chance of each entry', percent((n.n / p.length) * 100, 2)]], ...(n.n > 1 ? { text: w.map((x, i) => `${i + 1}. ${x}`).join('\n'), textLabel: 'In order of the draw' } : {}) };
    },
    about: {
      seo: 'Random Name Picker for Draws and Giveaways',
      intro: 'A random name picker that draws one or more winners from a list, for giveaways, raffles and classrooms, with a fair generator and no upload.',
      notes: ['Nobody can win twice in one draw unless the name is on the list more than once.', 'List a name several times to give it more tickets.', 'Winners are in order of the draw, so the first gets the first prize.'],
      example: '6 names, 1 winner\nEach has a chance of 16.67%',
      faq: [['Is the draw fair?', 'Yes. It uses the browser’s cryptographic generator, without favourites.'], ['How do I prove it to others?', 'Record your screen or draw in a live stream. The page itself keeps no log.'], ['Can I import from Excel?', 'Copy the column and paste it. Each cell becomes a line.']],
    },
  },
  'secret-santa-generator': {
    fields: [area('p', 'People', 'Asha\nBen\nChloe\nDev\nEmma', { rows: 6 }), area('x', 'Who must not draw whom', '', { rows: 3, optional: true, hint: 'One pair per line, such as Asha, Ben. It counts both ways.' })],
    action: 'Draw again',
    run: ({ s }) => {
      const p = [...new Set(names(s.p, 2))];
      if (p.length > 500) throw new Error('Enter at most 500 people.');
      const no = new Set<string>();
      for (const l of linesOf(s.x).filter((x) => x.trim())) {
        const q = l.split(/\s*[,;/&]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
        const bad = q.find((x) => !p.includes(x));
        if (q.length < 2 || bad) throw new Error(bad ? `“${bad.slice(0, 30)}” is not on the list of people.` : `Write “${l.trim().slice(0, 30)}” as two names with a comma.`);
        q.forEach((a) => q.forEach((c) => a !== c && no.add(`${a}\n${c}`)));
      }
      const givers = shuffle(p);
      // Augmenting paths on a shuffled list: finds a draw whenever one exists.
      const to = new Map<string, string>();
      const wants = new Map(givers.map((g) => [g, shuffle(p.filter((r) => r !== g && !no.has(`${g}\n${r}`)))]));
      const assign = (g: string, seen: Set<string>): boolean => {
        for (const r of wants.get(g)!) {
          if (seen.has(r)) continue;
          seen.add(r);
          if (!to.has(r) || assign(to.get(r)!, seen)) { to.set(r, g); return true; }
        }
        return false;
      };
      for (const g of givers) if (!assign(g, new Set())) throw new Error('No draw is possible with these rules. Remove one of them or add people.');
      const pairs = p.map((g) => [g, [...to].find(([, x]) => x === g)![0]]);
      return { rows: [['People', p.length]], text: pairs.map(([a, c]) => `${a} → ${c}`).join('\n'), textLabel: 'Who gives to whom', file: 'secret-santa.txt', table: { caption: 'Messages to send', head: ['To', 'Text'], rows: pairs.map(([a, c]) => [a, `Hi ${a}, you are the Secret Santa of ${c}.`]) } };
    },
    about: {
      seo: 'Secret Santa Generator with Exclusions',
      intro: 'A Secret Santa generator that draws who gives to whom, so that nobody gets their own name, with rules for couples and messages ready to send.',
      notes: ['Nobody draws themselves, and everyone gets exactly one gift.', 'Keep partners apart with one pair per line in the second box.', 'Whoever runs the draw sees the result. Let someone who does not take part do it, or copy the messages without looking.'],
      example: 'Asha, Ben, Chloe\nAsha → Chloe, Chloe → Ben, Ben → Asha',
      faq: [['Are names or emails stored?', 'No. Nothing leaves this page, which is also why it cannot send emails.'], ['What if no draw is possible?', 'You are told so. This happens when the rules leave someone without a partner.'], ['Can two people draw each other?', 'Yes, that can happen by chance.']],
    },
  },
  'round-robin-generator': {
    lead: false,
    fields: [area('p', 'Teams or players', 'Lions\nTigers\nBears\nWolves', { rows: 6 }), check('two', 'Home and away', false), check('mix', 'Shuffle the order', false)],
    action: 'Make schedule',
    run: ({ s, b }) => {
      let p = [...new Set(names(s.p, 2, 'teams'))];
      if (p.length > 100) throw new Error('Enter at most 100 teams.');
      if (b.mix) p = shuffle(p);
      const count = p.length;
      const t: (string | null)[] = p.length % 2 ? [...p, null] : p;
      const n = t.length;
      const rounds: [string, string][][] = [];
      const rests: string[] = [];
      for (let r = 0; r < n - 1; r++) {
        // Circle method: the last team stays, the others rotate.
        const at = (i: number) => (i === n - 1 ? t[n - 1] : t[(i + r) % (n - 1)]);
        const g: [string, string][] = [];
        for (let i = 0; i < n / 2; i++) {
          const [x, y] = [at(i), at(n - 1 - i)];
          if (x === null || y === null) { rests.push((x ?? y)!); continue; }
          g.push((i === 0 ? r % 2 : i % 2) ? [y, x] : [x, y]);
        }
        rounds.push(g);
      }
      const all = b.two ? [...rounds, ...rounds.map((g) => g.map(([x, y]): [string, string] => [y, x]))] : rounds;
      return { rows: [['Teams', count], ['Rounds', all.length], ['Matches', all.reduce((a, g) => a + g.length, 0)], ['Matches per team', (count - 1) * (b.two ? 2 : 1)]], text: all.map((g, i) => `Round ${i + 1}\n${g.map(([x, y]) => `${x} – ${y}`).join('\n')}${rests.length ? `\n(${rests[i % rests.length]} rests)` : ''}`).join('\n\n'), textLabel: 'Schedule', file: 'schedule.txt' };
    },
    about: {
      seo: 'Round Robin Generator: Tournament Schedule',
      intro: 'A round robin generator that makes a schedule in which every team plays every other once, or home and away, with a rest when the number is odd.',
      notes: ['It uses the circle method: one team stays in place and the others rotate.', 'With an odd number of teams, one rests in each round.', 'In each pair the first team is at home. Home games are spread as evenly as the method allows.'],
      example: '4 teams\n3 rounds, 6 matches',
      faq: [['How many matches are there?', 'n × (n − 1) ÷ 2, so 28 for eight teams. Home and away doubles it.'], ['How do I fit it into one day?', 'Multiply the rounds by the length of a match plus the change-over. All matches of a round can run at the same time.'], ['What if I need a knockout?', 'Use the tournament bracket generator.']],
    },
  },
  'tournament-bracket-generator': {
    lead: false,
    fields: [area('p', 'Teams or players, best first', 'Ana\nBo\nCy\nDi\nEd\nFi', { rows: 7 }), select('m', 'Order', [['s', 'Seeded: the best meet last'], ['r', 'Random draw']])],
    action: 'Draw again',
    run: ({ s }) => {
      let p = [...new Set(names(s.p, 2, 'teams'))];
      if (p.length > 64) throw new Error('Enter at most 64 teams.');
      if (s.m === 'r') p = shuffle(p);
      const size = 2 ** Math.ceil(Math.log2(p.length));
      let seeds = [1];
      while (seeds.length < size) seeds = seeds.flatMap((x) => [x, seeds.length * 2 + 1 - x]);
      const rounds = Math.log2(size);
      const [W, G, H] = [130, 26, 30];
      const label = (k: number) => (k === 0 ? 'Final' : k === 1 ? 'Semi-finals' : k === 2 ? 'Quarter-finals' : `Round of ${2 ** (k + 1)}`);
      let y = seeds.map((_, i) => 40 + i * H);
      const slot = (x: number, yy: number, t: string) => `<rect x="${x}" y="${yy - 12}" width="${W}" height="24" rx="4" fill="#f3f7f6" stroke="#8a979d"/>${t ? `<text x="${x + 8}" y="${yy + 4}">${escapeXml(t.length > 17 ? `${t.slice(0, 16)}…` : t)}</text>` : ''}`;
      let body = '';
      const first: [string, string | null][] = [];
      let now: (string | null)[] = seeds.map((x) => p[x - 1] ?? null);
      for (let r = 0; r <= rounds; r++) {
        const x = 10 + r * (W + G);
        body += r < rounds ? `<text x="${x}" y="16" font-weight="700">${label(rounds - 1 - r)}</text>` : `<text x="${x}" y="16" font-weight="700">Winner</text>`;
        now.forEach((t, i) => { if (r > 0 || t !== null) body += slot(x, y[i], t ?? ''); });
        if (r === rounds) break;
        const ny: number[] = [];
        const next: (string | null)[] = [];
        for (let i = 0; i < now.length; i += 2) {
          const mid = (y[i] + y[i + 1]) / 2;
          const [a, c] = [now[i], now[i + 1]];
          if (r === 0) first.push([(a ?? c)!, a && c ? c : null]);
          if (r > 0 || (a && c)) body += `<path d="M${x + W} ${y[i]}h${G / 2}V${y[i + 1]}h-${G / 2}M${x + W + G / 2} ${mid}h${G / 2}" fill="none" stroke="#8a979d"/>`;
          else body += `<path d="M${x + W} ${a ? y[i] : y[i + 1]}h${G / 2}V${mid}h${G / 2}" fill="none" stroke="#8a979d"/>`;
          ny.push(mid);
          next.push(r === 0 && !(a && c) ? (a ?? c) : null);
        }
        [y, now] = [ny, next];
      }
      const [w, h] = [20 + (rounds + 1) * W + rounds * G, 50 + size * H];
      return { rows: [['Teams', p.length], ['Rounds', rounds], ['Matches', p.length - 1], ['Free passes in round 1', size - p.length]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif" font-size="12" fill="#12242b"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`, text: first.map(([a, c]) => (c ? `${a} – ${c}` : `${a} goes through`)).join('\n'), textLabel: 'First round' };
    },
    about: {
      seo: 'Tournament Bracket Generator (Printable SVG)',
      intro: 'A tournament bracket generator for 2 to 64 teams that seeds or draws them, gives free passes where needed and draws the knockout tree to print.',
      notes: ['With seeding, the first and second on your list can only meet in the final.', 'If the number is not 2, 4, 8, 16 and so on, the best teams get a free pass in the first round.', 'Download the SVG and print it at any size.'],
      example: '6 teams\n3 rounds, 5 matches, 2 free passes',
      faq: [['How many matches does a knockout need?', 'One fewer than teams, since each match sends one home.'], ['Can I enter results?', 'Write them on the print, or change the list and draw the next round.'], ['Is there a losers’ bracket?', 'No, only single elimination.']],
    },
  },
  'bingo-card-generator': {
    fields: [select('m', 'Kind', [['75', '75 balls (B-I-N-G-O, 5 × 5)'], ['90', '90 balls (3 × 9)'], ['w', 'Your own words']]), num('n', 'Cards', 4, { min: 1, max: 60, int: true }), area('w', 'Words', '', { optional: true, rows: 5, hint: 'At least 24 for a card with a free centre.', when: (r) => r.m === 'w' }), text('t', 'Title', 'Bingo', { optional: true }), check('f', 'Free centre', true, { when: (r) => r.m !== '90' })],
    action: 'New cards',
    run: ({ n, s, b }) => {
      const words = s.m === 'w' ? [...new Set((s.w.trim() || 'Someone is late,You are on mute,Can you see my screen?,Dog barks,Echo,Next slide,Let us take this offline,Child walks in,Doorbell,Sorry I was on mute,Can everyone hear me?,Frozen face,Circle back,Quick question,Synergy,Low battery,Wrong link,Any other business,Camera off,Coffee sip,Typing noise,Hard stop,Deep dive,Going forward,Bad connection').split(/[\n,;]/).map((x) => x.trim()).filter(Boolean))] : [];
      const need = b.f ? 24 : 25;
      if (s.m === 'w' && words.length < need) throw new Error(`Enter at least ${need} different words. There are ${words.length}.`);
      const cards = Array.from({ length: n.n }, (): (string | number)[][] => {
        if (s.m === '90') {
          for (;;) {
            // Five numbers in each row, one to three in each column.
            const rows = [0, 1, 2].map(() => new Set(shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 5)));
            if (![0, 1, 2, 3, 4, 5, 6, 7, 8].every((c) => rows.some((r) => r.has(c)))) continue;
            const g: (string | number)[][] = [0, 1, 2].map(() => Array<string>(9).fill(''));
            for (let c = 0; c < 9; c++) {
              const [lo, hi] = [c ? c * 10 : 1, c === 8 ? 90 : c * 10 + 9];
              const at = [0, 1, 2].filter((r) => rows[r].has(c));
              const v = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, at.length).sort((x, y) => x - y);
              at.forEach((r, i) => (g[r][c] = v[i]));
            }
            return g;
          }
        }
        const cols = s.m === 'w' ? null : [0, 1, 2, 3, 4].map((c) => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5));
        const w = shuffle(words);
        let k = 0;
        return Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => (b.f && r === 2 && c === 2 ? FREE : cols ? cols[c][r] : w[k++])));
      });
      const [C, H] = [s.m === '90' ? 40 : 64, s.m === '90' ? 40 : 56];
      const nine = s.m === '90';
      const [cw, ch] = [cards[0][0].length * C, cards[0].length * H];
      const title = s.t.trim();
      const top = title ? 30 : 8;
      const head = nine || s.m === 'w' ? 0 : 26;
      const [per, bw, bh] = [2, cw + 24, ch + top + head + 14];
      const cell = (v: string | number) => {
        const t = String(v);
        if (typeof v === 'number') return [t];
        const lines: string[] = [];
        for (const w of t.split(/\s+/)) {
          if (lines.length && (lines[lines.length - 1] + w).length < 10) lines[lines.length - 1] += ` ${w}`;
          else lines.push(w.length > 11 ? `${w.slice(0, 10)}…` : w);
        }
        return lines.length > 4 ? [...lines.slice(0, 3), '…'] : lines;
      };
      const draw = (g: (string | number)[][], i: number) => {
        const [x0, y0] = [(i % per) * bw + 12, Math.floor(i / per) * bh];
        return `<g transform="translate(${x0} ${y0})">${title ? `<text x="${cw / 2}" y="22" font-size="18" font-weight="700">${escapeXml(title.slice(0, 30))}</text>` : ''}${head ? [...'BINGO'].map((l, c) => `<text x="${c * C + C / 2}" y="${top + 19}" font-size="20" font-weight="700">${l}</text>`).join('') : ''}${g.map((r, y) => r.map((v, x) => { const l = cell(v); const fs = typeof v === 'number' ? 20 : v === FREE ? 14 : 10; return `<rect x="${x * C}" y="${top + head + y * H}" width="${C}" height="${H}" fill="${v === '' ? '#dfe7e5' : '#fff'}" stroke="#12242b"/>${l.map((t, k) => (t ? `<text x="${x * C + C / 2}" y="${top + head + y * H + H / 2 + fs * 0.35 + (k - (l.length - 1) / 2) * (fs + 2)}" font-size="${fs}">${escapeXml(t)}</text>` : '')).join('')}`; }).join('')).join('')}</g>`;
      };
      const [w, h] = [Math.min(per, n.n) * bw, Math.ceil(n.n / per) * bh];
      return { rows: [['Cards', n.n]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif" fill="#12242b" text-anchor="middle"><rect width="${w}" height="${h}" fill="#fff"/>${cards.map(draw).join('')}</svg>`, text: cards.map((g, i) => `Card ${i + 1}\n${g.map((r) => r.map((v) => (v === '' ? '--' : v)).join('\t')).join('\n')}`).join('\n\n'), textLabel: 'As text' };
    },
    about: {
      seo: 'Bingo Card Generator: Numbers or Own Words',
      intro: 'A bingo card generator for 75 and 90-ball bingo or with your own words, for parties, classrooms and meetings, ready to print as SVG.',
      notes: ['With 75 balls, column B holds 1 to 15, I 16 to 30, and so on. With 90 balls each row has five numbers.', 'Every card is drawn at random, so two equal ones are practically impossible.', 'To call the numbers, use the random number generator without repeats.'],
      example: 'Four cards for 75-ball bingo',
      faq: [['How do I print the cards?', 'Download the SVG, open it in the browser and print it. Two cards fit side by side.'], ['How many words do I need?', 'At least 24 with a free centre. With 30 or more the cards differ better.'], ['How many players can join?', 'Up to 60 cards at once, and you can make more as often as you like.']],
    },
  },
  'sudoku-solver': {
    fields: [area('g', 'Puzzle', '53..7....\n6..195...\n.98....6.\n8...6...3\n4..8.3..1\n7...2...6\n.6....28.\n...419..5\n....8..79', { rows: 9, hint: 'Nine lines, with a dot or 0 for empty cells.' })],
    run: ({ s }) => {
      const c = [...s.g.replace(/[|+\-\s]/g, '')].map((x) => (/[.0_*xX?]/.test(x) ? 0 : /[1-9]/.test(x) ? Number(x) : NaN));
      if (c.some(Number.isNaN)) throw new Error('Use the digits 1 to 9, and a dot or 0 for empty cells.');
      if (c.length !== 81) throw new Error(`A Sudoku has 81 cells. There are ${c.length}.`);
      const clash = c.findIndex((d, i) => d && c.some((e, j) => j < i && e === d && (Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 || BOX(i) === BOX(j))));
      if (clash >= 0) throw new Error(`The ${c[clash]} in row ${Math.floor(clash / 9) + 1}, column ${(clash % 9) + 1} appears twice.`);
      const { count, first } = solveSudoku(c);
      if (!first) throw new Error('This puzzle has no solution. Check the digits you entered.');
      const clues = c.filter(Boolean).length;
      return { rows: [['Clues', clues], ['Solutions', count > 1 ? 'More than one' : 'Exactly one']], text: sudokuText(first), textLabel: 'Solution', svg: sudokuSvg(first, c), note: count > 1 ? 'A proper Sudoku has only one solution. This is one of several.' : undefined };
    },
    about: {
      seo: 'Sudoku Solver: Solve and Check Any Puzzle',
      intro: 'A Sudoku solver that fills in any 9 by 9 puzzle at once, tells whether the solution is the only one, and finds digits that contradict each other.',
      notes: ['Type nine lines of nine signs. Dots, zeros and underscores stand for empty cells, and spaces are ignored.', 'It tries the cell with the fewest choices first, so even the hardest puzzles take a fraction of a second.', 'Your clues are bold in the picture, and the added digits green.'],
      example: '53..7.... and eight more lines\n534678912 …',
      faq: [['How many clues does a Sudoku need?', 'At least 17 for a single solution, as was proved in 2012 by checking all cases.'], ['Can it give me just a hint?', 'Look at one cell of the solution and go on yourself.'], ['Where can I get new puzzles?', 'From the Sudoku generator.']],
    },
  },
  'sudoku-generator': {
    fields: [select('d', 'Difficulty', [['e', 'Easy (about 42 clues)'], ['m', 'Medium (about 34)'], ['h', 'Hard (about 28)'], ['x', 'Very hard (as few as possible)']]), check('a', 'Show the solution', false)],
    action: 'New puzzle',
    run: ({ s, b }) => {
      const full = solveSudoku(Array<number>(81).fill(0), 1, true).first!;
      const goal = { e: 42, m: 34, h: 28, x: 0 }[s.d]!;
      const g = [...full];
      let left = 81;
      for (const i of shuffle(Array.from({ length: 81 }, (_, k) => k))) {
        if (left <= goal) break;
        const keep = g[i];
        g[i] = 0;
        if (solveSudoku(g).count === 1) left--;
        else g[i] = keep;
      }
      return { rows: [['Clues', left], ['Solutions', 'Exactly one']], svg: sudokuSvg(b.a ? full : g, g), text: `${sudokuText(g)}${b.a ? `\n\nSolution\n${sudokuText(full)}` : ''}`, textLabel: 'As text', file: 'sudoku.txt' };
    },
    about: {
      seo: 'Sudoku Generator: Printable Puzzles by Level',
      intro: 'A Sudoku generator that makes new puzzles in four levels, each with exactly one solution, to print, download or copy, with the solution on request.',
      notes: ['A full grid is filled at random. Then digits are taken away as long as only one solution remains.', 'The level goes by the number of clues, which is a good but not perfect measure of difficulty.', 'Tick the box to see the solution. Changing a setting makes a new puzzle.'],
      example: 'Hard\nA new puzzle with 28 clues',
      faq: [['Will I ever get the same puzzle twice?', 'Practically never. There are 6.67 × 10²¹ full grids.'], ['How do I print several?', 'Download each SVG and place them on a page.'], ['How do I check my solution later?', 'Keep the text of the puzzle and paste it into the Sudoku solver.']],
    },
  },
  'word-search-generator': {
    fields: [area('w', 'Words', 'planet\ncomet\ngalaxy\norbit\nrocket\nmoon\nstar\neclipse', { rows: 8 }), num('n', 'Size', 14, { min: 5, max: 40, int: true }), select('d', 'Directions', [['2', 'Across and down'], ['3', 'Also diagonal'], ['8', 'All eight, backwards too']], '3'), check('a', 'Show the solution', false)],
    action: 'New puzzle',
    run: ({ n: { n }, s, b }) => {
      const words = [...new Set(names(s.w, 1, 'words').map(letters))].filter((w) => w.length > 1);
      if (!words.length) throw new Error('Enter words with at least two letters from A to Z.');
      if (words.length > 100) throw new Error('Enter at most 100 words.');
      const long = words.find((w) => w.length > n);
      if (long) throw new Error(`“${long}” has ${long.length} letters. Raise the size to at least that.`);
      const D = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]].slice(0, s.d === '2' ? 2 : s.d === '3' ? 4 : 8);
      const attempt = () => {
        const g = Array<string>(n * n).fill('');
        const at: [number, number, number, number, number][] = [];
        for (const w of [...words].sort((a, c) => c.length - a.length)) {
          const spots: [number, number, number, number, number][] = [];
          for (const [dx, dy] of D) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const [ex, ey] = [x + dx * (w.length - 1), y + dy * (w.length - 1)];
            if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
            if ([...w].every((c, i) => { const v = g[(y + dy * i) * n + x + dx * i]; return !v || v === c; })) spots.push([x, y, dx, dy, w.length]);
          }
          if (!spots.length) return null;
          const p = pick(spots);
          [...w].forEach((c, i) => (g[(p[1] + p[3] * i) * n + p[0] + p[2] * i] = c));
          at.push(p);
        }
        return { g, at };
      };
      let r = null;
      for (let i = 0; i < 20 && !r; i++) r = attempt();
      if (!r) throw new Error('The words do not fit. Raise the size or use fewer words.');
      const pool = words.join('') + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const g = r.g.map((c) => c || pool[randomInt(pool.length)]);
      const C = 26;
      const W = n * C + 20;
      const list = [...words].sort();
      const cols = Math.max(1, Math.floor(W / 130));
      const H = W + Math.ceil(list.length / cols) * 18 + 6;
      const marks = b.a ? r.at.map(([x, y, dx, dy, l]) => `<path d="M${10 + x * C + C / 2} ${10 + y * C + C / 2}l${dx * (l - 1) * C} ${dy * (l - 1) * C}" stroke="#5fc7a0" stroke-opacity=".5" stroke-width="20" stroke-linecap="round"/>`).join('') : '';
      return { rows: [['Words', words.length]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="monospace" font-size="16" fill="#12242b"><rect width="${W}" height="${H}" fill="#fff"/><rect x="10" y="10" width="${n * C}" height="${n * C}" fill="none" stroke="#12242b"/>${marks}<g text-anchor="middle">${g.map((c, i) => `<text x="${10 + (i % n) * C + C / 2}" y="${10 + Math.floor(i / n) * C + 19}">${c}</text>`).join('')}</g><g font-size="12" font-family="sans-serif">${list.map((w, i) => `<text x="${10 + (i % cols) * 130}" y="${W + 10 + Math.floor(i / cols) * 18}">${w.length > 16 ? `${w.slice(0, 15)}…` : w}</text>`).join('')}</g></svg>`, text: Array.from({ length: n }, (_, y) => g.slice(y * n, y * n + n).join(' ')).join('\n') + `\n\n${list.join(', ')}`, textLabel: 'As text', file: 'word-search.txt' };
    },
    about: {
      seo: 'Word Search Generator: Printable, Own Words',
      intro: 'A word search generator that hides your own words in a grid of letters, across, down, diagonal or backwards, to print for class or parties.',
      notes: ['Letters are filled up partly with letters from your words, so that the hidden ones do not stand out.', 'Accents are removed, and spaces and hyphens in words are left out.', 'If the words do not fit, a larger grid helps.'],
      example: '8 words about space\nA grid of 14 by 14 letters',
      faq: [['Which size suits children?', 'About 10 by 10 with short words, only across and down.'], ['Could unwanted words appear?', 'By chance, yes, as in any grid. Have a look before you print it for a class.'], ['How do I get the solution?', 'Tick the box. It makes a new puzzle with marks, so download both the marked one and a copy of its text.']],
    },
  },
  'maze-generator': {
    fields: [num('w', 'Width', 20, { min: 2, max: 100, int: true }), num('h', 'Height', 20, { min: 2, max: 100, int: true }), select('k', 'Style', [['d', 'Long winding paths'], ['p', 'Many short dead ends']]), check('a', 'Show the way out', false)],
    action: 'New maze',
    run: ({ n: { w, h }, s, b }) => {
      // Bits: 1 right open, 2 bottom open.
      const g = new Uint8Array(w * h);
      const seen = new Uint8Array(w * h);
      const from = new Int32Array(w * h).fill(-1);
      const list = [randomInt(w * h)];
      seen[list[0]] = 1;
      const links: number[][] = Array.from({ length: w * h }, () => []);
      while (list.length) {
        const at = s.k === 'd' ? list.length - 1 : randomInt(list.length);
        const i = list[at];
        const [x, y] = [i % w, Math.floor(i / w)];
        const free = [x + 1 < w ? i + 1 : -1, x ? i - 1 : -1, y + 1 < h ? i + w : -1, y ? i - w : -1].filter((j) => j >= 0 && !seen[j]);
        if (!free.length) { list.splice(at, 1); continue; }
        const j = pick(free);
        seen[j] = 1;
        links[i].push(j);
        links[j].push(i);
        g[Math.min(i, j)] |= Math.abs(i - j) === 1 && Math.floor(i / w) === Math.floor(j / w) ? 1 : 2;
        list.push(j);
      }
      const queue = [0];
      from[0] = 0;
      for (const i of queue) for (const j of links[i]) if (from[j] < 0) { from[j] = i; queue.push(j); }
      const way = [w * h - 1];
      while (way[0] !== 0) way.unshift(from[way[0]]);
      const C = Math.max(6, Math.min(24, Math.floor(600 / Math.max(w, h))));
      let d = `M${5 + C} 5H${5 + w * C}V${5 + (h - 1) * C}M${5 + (w - 1) * C} ${5 + h * C}H5V5`;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = g[y * w + x];
        if (!(v & 1) && x < w - 1) d += `M${5 + (x + 1) * C} ${5 + y * C}v${C}`;
        if (!(v & 2) && y < h - 1) d += `M${5 + x * C} ${5 + (y + 1) * C}h${C}`;
      }
      const [W, H] = [w * C + 10, h * C + 10];
      const path = b.a ? `<path d="M${way.map((i) => `${5 + (i % w) * C + C / 2} ${5 + Math.floor(i / w) * C + C / 2}`).join('L')}" fill="none" stroke="#1f9d73" stroke-width="${C / 4}" stroke-linejoin="round"/>` : '';
      return { rows: [['Cells', w * h], ['Steps on the way out', way.length - 1], ['Dead ends', links.filter((l, i) => l.length === 1 && i !== 0 && i !== w * h - 1).length]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${path}<path d="${d}" fill="none" stroke="#12242b" stroke-width="2" stroke-linecap="square"/></svg>` };
    },
    about: {
      seo: 'Maze Generator: Printable Mazes with Solution',
      intro: 'A maze generator that draws a new maze of any size with exactly one way from the top left to the bottom right, to print or download as SVG.',
      notes: ['Every cell can be reached, and between any two there is only one path.', 'Long winding paths are harder to see through, many short dead ends are quicker to rule out.', 'Changing a setting, such as showing the way out, draws a new maze.'],
      example: '20 by 20\n400 cells with one way out',
      faq: [['Which size suits children?', '8 by 8 for small ones, 15 by 15 from about seven years.'], ['How do I find the way out of a real maze?', 'Keep one hand on the wall. That works in any maze of this kind.'], ['Can I use the mazes in a book?', 'Yes. They are made at random, and nobody else owns them.']],
    },
  },
  'elo-rating-calculator': {
    fields: [num('a', 'Your rating', 1500, { min: 0, max: 5000 }), num('b', 'Rating of the opponent', 1600, { min: 0, max: 5000 }), select('r', 'Result', [['1', 'You won'], ['0.5', 'Draw'], ['0', 'You lost']]), num('k', 'K-factor', 20, { gt: 0, max: 200, hint: 'FIDE: 40 for new players, 20 below 2400, 10 above.' }), num('g', 'Games', 1, { min: 1, max: 1000, int: true })],
    run: ({ n, s }) => {
      const e = 1 / (1 + 10 ** ((n.b - n.a) / 400));
      const d = n.k * (Number(s.r) - e);
      const at = (r: number) => n.k * (r - e);
      const plus = (x: number) => `${x >= 0 ? '+' : ''}${fix(x, 1)}`;
      return { rows: [['Your new rating', fix(n.a + d * n.g, 1)], ['Change', plus(d * n.g)], ['Opponent’s new rating', fix(n.b - d * n.g, 1)], ['Your expected score', percent(e * 100, 2)], ['For a win', plus(at(1))], ['For a draw', plus(at(0.5))], ['For a loss', plus(at(0))]], note: n.g > 1 ? 'All games are counted with the ratings before the first one, as in a tournament.' : undefined };
    },
    about: {
      seo: 'Elo Rating Calculator for Chess and Games',
      intro: 'An Elo rating calculator that gives your new rating after a win, draw or loss, the expected score against any opponent, and the points at stake.',
      notes: ['Expected score = 1 ÷ (1 + 10^((opponent − you) ÷ 400)).', 'Change = K × (result − expected score). What one player gains the other loses.', 'Chess sites use the similar Glicko system, so their numbers move differently.'],
      example: '1500 beats 1600, K = 20\n1512.8',
      faq: [['What does a difference of 200 points mean?', 'The stronger player is expected to score 76%.'], ['Is the expected score the chance to win?', 'Not quite. It is wins plus half of the draws.'], ['Can I use it for table tennis or video games?', 'Yes, for any contest of two sides. K = 32 is a common choice for small groups.']],
    },
  },
  'word-game-score-calculator': {
    fields: [area('w', 'Words, one per line', 'quartz\njukebox', { rows: 4 }), select('g', 'Game', [['s', 'Scrabble (English)'], ['w', 'Words With Friends']]), select('m', 'Word bonus', [['1', 'None'], ['2', 'Double word'], ['3', 'Triple word']]), check('b', 'All seven tiles used', false)],
    run: ({ s, b }) => {
      const P = POINTS[s.g];
      const rows = linesOf(s.w).filter((x) => x.trim()).map((l): [string, number, number] => {
        const w = l.trim();
        if (w.length > 50) throw new Error('Enter one word per line.');
        // Lower-case letters after a ? are blanks: “?” itself counts 0.
        const base = [...w.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reduce((a, c) => a + (P[c] ?? 0), 0);
        if (!/[a-z?]/i.test(w)) throw new Error(`“${w.slice(0, 20)}” has no letters.`);
        return [w, base, base * Number(s.m) + (b.b ? (s.g === 's' ? 50 : 35) : 0)];
      });
      if (!rows.length) throw new Error('Enter at least one word.');
      const best = rows.reduce((a, r) => (r[2] > a[2] ? r : a));
      return { rows: [...((rows.length === 1 ? [['Score', best[2]], ['Letters alone', best[1]]] : [['Best word', `${best[0]} (${best[2]})`], ['Together', rows.reduce((a, r) => a + r[2], 0)]]) as [string, Cell][])], table: { caption: 'Scores', head: ['Word', 'Letters', 'With bonus'], rows } } as Out;
    },
    about: {
      seo: 'Word Game Score Calculator (Scrabble Points)',
      intro: 'A word game score calculator with the letter values of Scrabble and Words With Friends, word bonuses and the extra points for using all your tiles.',
      notes: ['Write a question mark for a blank tile, which counts nothing.', 'Letter bonuses are not included. Add them by hand: one more time the letter for double, twice more for triple.', 'It does not check whether a word is allowed.'],
      example: 'quartz\n24 points',
      faq: [['How many points does Q have?', '10 in both games, like Z.'], ['What is a bingo?', 'Using all seven tiles in one turn. It adds 50 points in Scrabble and 35 in Words With Friends.'], ['Is this an official Scrabble tool?', 'No. Scrabble is a trademark of Hasbro and Mattel, who have nothing to do with this page.']],
    },
  },
  'playing-card-drawer': {
    fields: [num('n', 'Cards to draw', 5, { min: 1, max: 832, int: true }), num('d', 'Decks', 1, { min: 1, max: 16, int: true }), check('j', 'With two jokers per deck', false), num('p', 'Players', 1, { min: 1, max: 20, int: true })],
    action: 'Draw',
    run: ({ n, b }) => {
      const one = [...SUITS.flatMap((s) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((r) => r + s)), ...(b.j ? [JOKER, JOKER] : [])];
      const deck = shuffle(Array.from({ length: n.d }, () => one).flat());
      const need = n.n * n.p;
      if (need > deck.length) throw new Error(`That needs ${need} cards, but there are only ${deck.length}. Add a deck.`);
      const hands = Array.from({ length: n.p }, (_, p) => deck.slice(0, need).filter((_, i) => i % n.p === p));
      const value = (h: string[]) => {
        if (n.n !== 5 || h.includes(JOKER)) return '';
        const r = h.map((c) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(c.slice(0, -1))).sort((x, y) => x - y);
        const by = Object.values(r.reduce<Record<number, number>>((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {})).sort((x, y) => y - x);
        const flush = h.every((c) => c.slice(-1) === h[0].slice(-1));
        const run = by.length === 5 && (r[4] - r[0] === 4 || r.join() === '0,9,10,11,12');
        return by[0] === 5 ? 'Five of a kind' : flush && run ? (r.join() === '0,9,10,11,12' ? 'Royal flush' : 'Straight flush') : by[0] === 4 ? 'Four of a kind' : by[0] === 3 && by[1] === 2 ? 'Full house' : flush ? 'Flush' : run ? 'Straight' : by[0] === 3 ? 'Three of a kind' : by[1] === 2 ? 'Two pairs' : by[0] === 2 ? 'One pair' : 'High card';
      };
      return { rows: [...((n.p === 1 ? [['Cards', hands[0].join(' ')], ...(value(hands[0]) ? [['Poker hand', value(hands[0])]] : [])] : []) as [string, Cell][]), ['Left in the pile', deck.length - need]], ...(n.p > 1 ? { table: { caption: 'Hands', head: ['Player', 'Cards', ...(value(hands[0]) ? ['Poker hand'] : [])], rows: hands.map((h, i) => [i + 1, h.join(' '), ...(value(h) ? [value(h)] : [])]) } } : {}) };
    },
    about: {
      seo: 'Playing Card Drawer: Draw Random Cards',
      intro: 'A playing card drawer that shuffles one or more decks and deals cards to up to 20 players, and names the poker hand when you draw five.',
      notes: ['Cards are drawn without putting them back, as from a real pile.', 'Each draw starts with a freshly shuffled deck.', 'Cards are dealt one by one around the table.'],
      example: '5 cards\nA♠ 7♥ 7♦ 2♣ K♠, one pair',
      faq: [['Is the shuffle fair?', 'Yes. It uses the Fisher–Yates method with the browser’s cryptographic generator.'], ['How likely is a full house?', '0.14% with five cards, about once in 694 hands.'], ['Can I draw more cards later?', 'Not from the same pile. Enter the full number at once.']],
    },
  },
  'decision-maker': {
    fields: [area('o', 'Options', 'Pizza\nCurry*2\nSushi\nSalad', { rows: 5, hint: 'Write *2 behind an option to double its chance.' })],
    action: 'Decide',
    run: ({ s }) => {
      const o = names(s.o, 2, 'options').map((x): [string, number] => {
        const m = /^(.*?)\s*[*×]\s*(\d{1,4}(?:\.\d+)?)$/.exec(x);
        return m && m[1] && Number(m[2]) > 0 ? [m[1], Number(m[2])] : [x, 1];
      });
      const total = o.reduce((a, [, w]) => a + w, 0);
      let r = ((randomInt(2 ** 32) + 0.5) / 2 ** 32) * total;
      const win = o.find(([, w]) => (r -= w) < 0) ?? o[o.length - 1];
      return { rows: [['Decision', win[0]]], table: { caption: 'Chances', head: ['Option', 'Chance'], rows: o.map(([l, w]) => [l, percent((w / total) * 100, 2)]) } };
    },
    about: {
      seo: 'Decision Maker: Let Chance Choose for You',
      intro: 'A decision maker that picks one of your options at random, with weights if you lean towards some, for dinner, films, chores and who goes first.',
      notes: ['Every option has the same chance unless you give it a weight, such as `Curry*2`.', 'Options stand on lines of their own or between commas.', 'If the answer disappoints you, you know what you really want.'],
      example: 'Pizza, Curry*2, Sushi, Salad\nCurry has a chance of 40%',
      faq: [['Should I decide twice?', 'One draw is enough. Asking again only shows that you had a favourite.'], ['How do I make a yes or no choice?', 'Enter Yes and No, or use the coin flipper.'], ['Are my options saved?', 'No, they are gone when you close the page.']],
    },
  },
  'word-scrambler': {
    fields: [area('t', 'Words or text', 'According to research it does not matter in what order the letters are', { rows: 4 }), select('m', 'Mix', [['a', 'All letters'], ['i', 'Only the inside'], ['w', 'The order of the words']])],
    action: 'Scramble again',
    run: ({ s }) => {
      if (s.t.length > 100_000) throw new Error('Enter at most 100,000 characters.');
      const mix = (w: string) => {
        const c = [...w];
        if (new Set(c).size < 2) return w;
        for (let i = 0; i < 20; i++) { const x = shuffle(c).join(''); if (x !== w) return x; }
        return w;
      };
      const t = s.m === 'w' ? s.t.split('\n').map((l) => { const w = l.split(/(\s+)/); const only = shuffle(w.filter((x) => x.trim())); return w.map((x) => (x.trim() ? only.pop()! : x)).join(''); }).join('\n') : s.t.replace(/\p{L}+/gu, (w) => { const c = [...w]; return s.m === 'a' ? mix(w) : c.length < 4 ? w : c[0] + mix(c.slice(1, -1).join('')) + c[c.length - 1]; });
      return { text: t, textLabel: 'Scrambled' };
    },
    about: {
      seo: 'Word Scrambler: Mix Letters or Words',
      intro: 'A word scrambler that mixes the letters of each word, only those inside, or the order of the words, for puzzles, lessons and games.',
      notes: ['Words with different letters always change, so no puzzle gives itself away.', 'With “only the inside” the first and last letter stay, and most people can still read the text.', 'Punctuation and line breaks stay where they are.'],
      example: 'planet\nlnapte',
      faq: [['Can people really read scrambled words?', 'Fairly well, if the first and last letters stay and the text is simple. The study often named for it does not exist, though.'], ['How do I make a worksheet?', 'Enter one word per line, scramble them and copy the result next to empty lines.'], ['Does it solve anagrams?', 'No, it only makes them.']],
    },
  },
};

export default specs;
