import { JOBS, NATIVE, STOPS, isUnit } from '../utils/native';
import { categoryById, tools, type Tool } from './tools';

/**
 * Search over the registry: an inverted index built once, on the first query.
 * Words are matched exactly, by their beginning, by meaning (SYNONYMS), and
 * only when all of that fails by spelling. scripts/check-search.mjs holds the
 * phrases it must get right and the time it may take.
 */
/** Lower case without accents. */
const latin = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f’']/g, '').toLowerCase();
const STOP = new Set('a an the of for to in into on at by with from and or is are was be my me i you your it its this that how do does did what which when where can could should would want need get find out up please help tool tools online free app website using use some any between per as best am if many much whats im ive these those will have has had'.split(' ').concat(STOPS.map(latin)));

/** Chinese and Japanese have no spaces: 計算機 is looked up as 計算 and 算機, without the particles between words. */
const pairs = (w: string) => (w.length < 3 || !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(w) ? [w] : Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2)).filter((p) => !/^\p{Script=Hiragana}+$|[をはがのにでと]/u.test(p)));
/** "l'âge" and "dell'età" are the word after the apostrophe. A short one keeps its article, or "or" in "nombre d'or" would begin every word that starts so. */
export const ELIDED = /(?<![\p{L}\p{N}])(?:l|d|j|n|s|c|m|t|qu|un|dell|all|nell|sull|dall)['’](?=\p{L}{3})/giu;
const words = (s: string) =>
  NATIVE
    ? latin(s.replace(ELIDED, ' ')).normalize('NFKC').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+)/gu, ' $1 ').split(/[^\p{L}\p{N}#+ー]+/u).filter(Boolean).flatMap(pairs).filter((w) => !/^[をはがのにでとへも]$/u.test(w))
    : latin(s).split(/[^a-z0-9#+]+/).filter(Boolean);

/**
 * The searches people type for each tool, by slug, in words its name and keywords lack: "who goes first" for the Coin Flipper.
 * `npm run asks` writes them to src/data/asks, one file a language. They are fetched after the page, so a first search may run without them.
 */
let asks: Record<string, string[]> = {};
export const learn = (a: Record<string, string[]>) => { asks = a; index = undefined; };
let fetched: Promise<void> | undefined;
export const ready = () => (fetched ??= import('./asks/en.json').then((m) => learn(m.default)));
/** The words of a phrase that are looked for, as the index holds them. */
export const terms = (s: string) => words(s).filter((w) => !STOP.has(w)).map(fold);

/** Words that mean the same job, folded to one before anything is compared. Without a prototype, or "constructor" would be folded to a function. */
const FOLD: Record<string, string> = Object.assign(Object.create(null), Object.fromEntries(
  Object.entries({
    convert: 'converter converting converted conversion conversions change turn transform',
    calculate: 'calculator calculators calculating calculation calculations calc compute work',
    make: 'maker makers making generator generators generate generating generated create creator creating build builder produce',
    check: 'checker checking validator validate validating validation verify verifier tester test testing',
    decode: 'decoder decoding',
    encode: 'encoder encoding',
    encrypt: 'encrypting encrypted encryption',
    decrypt: 'decrypting decrypted decryption',
    format: 'formatter formatting formatted beautify beautifier prettify pretty tidy',
    compress: 'compressor compressing compression shrink shrinking smaller reduce',
    minify: 'minifier minifying minified uglify',
    merge: 'merger merging combine combining combiner join joining joiner stitch unite',
    split: 'splitter splitting separate divide',
    image: 'images picture pictures photo photos pic pics photograph img',
    audio: 'sound song songs music',
    color: 'colour colours colors',
    math: 'maths mathematics',
    remove: 'remover removing delete deleting erase strip clean',
    edit: 'editor editing',
    view: 'viewer viewing open opener read reader',
    compare: 'comparer comparison comparing difference differences diff versus vs compre',
    resize: 'resizer resizing',
    rotate: 'rotating rotation flip',
    translate: 'translator translation translating',
    extract: 'extractor extracting',
    count: 'counter counting counts',
    pick: 'picker picking choose chooser select',
    simulate: 'simulator simulation',
    random: 'randomly randomise randomize',
    page: 'pages', word: 'words', letter: 'letters', number: 'numbers', date: 'dates', line: 'lines', file: 'files', day: 'days', year: 'years', hour: 'hours', minute: 'minutes mins min',
    metre: 'meter meters metres', litre: 'liter liters litres', kilogram: 'kg kilo kilos kilograms', centimetre: 'cm centimeter centimeters centimetres', inch: 'inches',
    foot: 'feet ft', pound: 'pounds lb lbs', mile: 'miles', kilometre: 'km kilometer kilometers kilometres', gram: 'grams', ounce: 'ounces oz', celsius: 'centigrade', gallon: 'gallons',
  }).concat(Object.entries(JOBS)).flatMap(([to, from]) => from.split(' ').flatMap((f) => (NATIVE ? words(f) : [f]).map((w) => [w, to])))
));
/** "rechner" ends "altersrechner": the index holds both parts of such a word. */
const TAILS = NATIVE ? Object.keys(FOLD).filter((w) => w.length > 4 && /^\p{Script=Latin}+$/u.test(w)) : [];
const parts = (w: string) => { const tail = TAILS.find((t) => w.length > t.length + 2 && w.endsWith(t)); return tail ? [fold(w), FOLD[tail], fold(w.slice(0, -tail.length))] : [fold(w)]; };

/** Words people type for something a tool calls by another name. */
const SYNONYMS: Record<string, string> = Object.assign(Object.create(null), {
  kilogram: 'weight mass', gram: 'weight mass', ounce: 'weight mass', pound: 'weight mass', stone: 'weight', tonne: 'weight', centimetre: 'length', inch: 'length', foot: 'length feet', mile: 'length distance', kilometre: 'length distance', metre: 'length', yard: 'length', litre: 'volume', gallon: 'volume', cup: 'cooking volume', tablespoon: 'cooking', teaspoon: 'cooking', fahrenheit: 'temperature', celsius: 'temperature', kelvin: 'temperature', acre: 'area', hectare: 'area', mph: 'speed', kmh: 'speed', knot: 'speed', psi: 'pressure', bar: 'pressure', joule: 'energy', calorie: 'calories', kwh: 'energy electricity', watt: 'power', horsepower: 'power', megabyte: 'data bytes', gigabyte: 'data bytes', mb: 'data bytes', gb: 'data bytes',
  tall: 'height', fast: 'speed pace', far: 'distance', heavy: 'weight', jsn: 'json', tst: 'test', retire: 'retirement', pallete: 'palette', nap: 'sleep timer',
  house: 'mortgage home', home: 'mortgage house', car: 'loan fuel', borrow: 'loan', debt: 'loan credit', wage: 'salary', pay: 'salary', paycheck: 'salary', income: 'salary budget', invest: 'investment sip compound interest', stocks: 'stock', shares: 'stock', restaurant: 'tip', waiter: 'tip', shop: 'discount price', sale: 'discount', coupon: 'discount', off: 'discount',
  birthday: 'age', born: 'age', old: 'age', pregnant: 'due pregnancy ovulation', baby: 'due pregnancy', fat: 'body bmi', lose: 'calories', diet: 'calories macro tdee', drunk: 'alcohol', drink: 'alcohol water', gym: 'rep max plate', run: 'running pace', marathon: 'race pace',
  compress: 'minify', minify: 'compress', decrypt: 'encrypt', string: 'text', scale: 'resize',
  password: 'passphrase', secret: 'encode password aes', hide: 'steganography encode', lock: 'encode password', safe: 'password',
  background: 'background', transparent: 'background', passport: 'passport', selfie: 'image', heic: 'image', heif: 'heic image', mp3: 'audio', wav: 'audio', m4a: 'audio', flac: 'audio', mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', avi: 'video', youtube: 'video', doc: 'docx word', xls: 'xlsx', ppt: 'pptx', powerpoint: 'pptx', jpg: 'jpeg image', jpeg: 'jpg image', png: 'image', webp: 'image', gif: 'gif', logo: 'favicon image', drawing: 'draw drawing board', sketch: 'drawing board', sign: 'signature', signature: 'signature',
  cut: 'trim split crop trimmer', trim: 'trimmer cut', loud: 'volume decibel', louder: 'volume booster', guitar: 'tuner chord', piano: 'piano', microphone: 'mic', mic: 'microphone', camera: 'webcam', monitor: 'screen', display: 'screen', phone: 'device', laptop: 'device keyboard', computer: 'device',
  time: 'clock', clock: 'time', timer: 'countdown stopwatch', alarm: 'alarm', sleep: 'sleep', holiday: 'date', weekday: 'day week', deadline: 'days date countdown',
  essay: 'word counter citation', homework: 'math', exam: 'grade', school: 'grade', student: 'grade gpa', university: 'gpa', reference: 'citation', bibliography: 'citation', spelling: 'word', capital: 'case', uppercase: 'case', lowercase: 'case', dictionary: 'word', sum: 'scientific average', average: 'mean', mean: 'average', graph: 'chart plot grapher', chart: 'graph plot', plot: 'chart graph', equation: 'solver', solve: 'solver equation', probability: 'chance odds', chance: 'probability', odds: 'probability',
  bake: 'baking pan recipe', baking: 'recipe pan', cook: 'cooking recipe', recipe: 'scaler', wall: 'paint wallpaper', paint: 'paint', garden: 'plant mulch fertilizer', petrol: 'fuel', gas: 'fuel', electricity: 'energy cost', electric: 'electricity', dog: 'dog', trip: 'fuel cost',
  website: 'web html', seo: 'meta', link: 'url', address: 'ip url', wifi: 'qr network', network: 'subnet ip', server: 'nginx http', code: 'code', program: 'code', database: 'sql', spreadsheet: 'csv xlsx', excel: 'xlsx csv', word: 'docx', document: 'pdf docx', ebook: 'epub', scan: 'barcode qr reader', zip: 'zip', unzip: 'zip', backup: 'zip',
  game: 'game play', bored: 'game', play: 'game', dice: 'dice', coin: 'coin', lottery: 'lottery', raffle: 'random name', winner: 'random name wheel', teams: 'team', gift: 'santa', space: 'planet orbital', star: 'telescope magnitude', planet: 'orbital weight', chemistry: 'molar', element: 'periodic', atom: 'electron atomic', circuit: 'resistor ohms voltage', battery: 'battery', solar: 'solar',
});

/** File types. A tool that reads or writes one says so in its name or in what it takes and gives. */
const FORMATS = new Set('pdf png jpg jpeg gif svg webp ico bmp heic mp3 mp4 wav webm mov mkv avi ogg flac m4a docx xlsx pptx epub zip'.split(' '));
const AMOUNT = new Set('years year months month weeks week days day hours hour hr hrs minutes minute min mins seconds second sec secs kg lb lbs cm km miles people percent lakh crore million thousand'.split(' '));

const fold = (w: string) => FOLD[w] ?? (w.length > 3 && /[^su]s$/.test(w) && !/(ss|us|is)$/.test(w) ? (FOLD[w.slice(0, -1)] ?? w.slice(0, -1)) : w);

interface Index {
  /** Word to [tool number, weight], best weight only. */
  post: Map<string, Map<number, number>>;
  /** Word to the tools somebody's search for them holds it in, each with one bit a phrase (`asks`). */
  said: Map<string, Map<number, number>>;
  /** How many words each of a tool's phrases has, not counting those that name no job (PLAIN). */
  sizes: number[][];
  vocab: string[];
  /** Words from names and keywords: the only ones a misspelt word is taken for. */
  key: Set<string>;
  names: string[][];
  /** How many words each name has. */
  spans: number[];
  /** What each tool takes and what it gives, so that "pdf to word" is not "word to pdf". */
  ends: [Set<string>, Set<string>][];
}
let index: Index | undefined;
/** What a match on this word is worth: rare words say more. */
const DENSE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{2}$/u;
let shuffled: Map<string, number> | undefined;
/** The one tool whose name is these two words in either order, or -1. With three words the order may be a direction: "speech to text" is not Text to Speech. */
function anyOrder(typed: string[]): number {
  shuffled ??= tools.reduce((m, t, i) => { const k = words(t.name).sort().join(' '); return m.set(k, m.has(k) ? -1 : i); }, new Map<string, number>());
  return typed.length === 2 ? shuffled.get([...typed].sort().join(' ')) ?? -1 : -1;
}
/** What any tool does, so no part of a tool's name that sets it apart. */
const PLAIN = new Set(['make', 'calculate', 'convert']);
const FEW = new Set(['two', 'three', 'both', 'several', 'multiple']);
const idf = (ix: Index, w: string) => Math.log(1 + tools.length / (ix.post.get(w)?.size ?? ix.said.get(w)?.size ?? 1));
/** What a word is worth where only a phrase holds it: more than in a description, less than in what a tool takes and gives. */
const ASKED = 3;
/** And where the phrase says more than the search does: less than in a description. */
const PARTLY = 2 / 3;

function build(): Index {
  const post: Index['post'] = new Map();
  const key = new Set<string>();
  const put = (w: string, t: number, weight: number) => {
    if (weight >= 6) key.add(w);
    const m = post.get(w) ?? new Map<number, number>();
    if (!post.has(w)) post.set(w, m);
    if ((m.get(t) ?? 0) < weight) m.set(t, weight);
  };
  // How many words a name has. "and" is none, and Chinese and Japanese are cut into overlapping pairs, about two to a word.
  const spans = tools.map((t) => { const all = words(t.name); const cut = all.filter((w) => DENSE.test(w)).length; return all.filter((w) => w !== 'and').length - cut + Math.ceil((cut + 1) / 2) - (cut ? 0 : 1); });
  const names = tools.map((t, i) => {
    const name = words(t.name).map(fold);
    const slug = words(t.slug).map(fold);
    for (const w of [...words(t.name).flatMap(parts), ...slug]) put(w, i, 10);
    // "wordcounter" and "base 64" find Word Counter and Base64.
    for (let k = 1; k < slug.length; k++) put(words(t.slug)[k - 1] + words(t.slug)[k], i, 9);
    for (const w of words(t.keywords ?? '')) put(fold(w), i, 6);
    for (const w of words(`${t.in ?? ''} ${t.out}`)) put(fold(w), i, 4);
    for (const w of words(t.blurb)) if (!STOP.has(w)) put(fold(w), i, 2.5);
    for (const w of words(categoryById.get(t.category)!.title)) put(fold(w), i, 1.5);
    return name;
  });
  const ends = tools.map((t): [Set<string>, Set<string>] => {
    const name = words(t.name);
    const k = name.indexOf('to');
    const takes = [...words(t.in ?? ''), ...(k > 0 ? name.slice(0, k) : [])].map(fold);
    const gives = [...words(t.out), ...(k > 0 ? name.slice(k + 1) : [])].map(fold);
    // A two-way tool takes what it gives: "roman to number" suits the Roman Numeral Converter as well as "number to roman".
    const both = t.dir === 'both' ? new Set([...takes, ...gives, ...words(t.keywords ?? '').map(fold)]) : null;
    return [both ?? new Set(takes), both ?? new Set(gives)];
  });
  const said: Index['said'] = new Map();
  // 30 phrases to a tool: one bit each.
  const sizes = tools.map((t, i) => (asks[t.slug] ?? []).slice(0, 30).map((p, k) => {
    const all = new Set(terms(p));
    for (const w of all) { const m = said.get(w) ?? new Map<number, number>(); if (!said.has(w)) said.set(w, m); m.set(i, (m.get(i) ?? 0) | (1 << k)); }
    return [...all].filter((w) => !PLAIN.has(w)).length;
  }));
  return { post, said, sizes, vocab: [...new Set([...post.keys(), ...said.keys()])].sort(), key, names, spans, ends };
}

/** Whether two words are at most `max` slips apart; a swap of neighbours is one slip. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let [two, one] = [[] as number[], Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    [two, one] = [one, row];
  }
  return one[b.length];
}

/** Index words a typed word stands for, each with how sure that is, and whether they are only guessed from its spelling. */
function readings(ix: Index, typed: string, last: boolean): [[string, number][], boolean] {
  const w = fold(typed);
  const out: [string, number][] = [];
  const known = ix.post.has(w) || ix.said.has(w);
  if (known) out.push([w, 1]);
  for (const s of (SYNONYMS[w] ?? '').split(' ')) if (s && ix.post.has(fold(s))) out.push([fold(s), known ? 0.55 : 0.75]);
  // The beginning of a word; mostly the one still being typed.
  if (typed.length > 1 || last) {
    let [lo, hi] = [0, ix.vocab.length];
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ix.vocab[mid] < typed) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < ix.vocab.length && ix.vocab[i].startsWith(typed); i++) if (ix.vocab[i] !== w) out.push([ix.vocab[i], (known ? 0.35 : last ? 0.9 : 0.7) * (0.6 + (0.4 * typed.length) / ix.vocab[i].length)]);
    // "generat" is on its way to a word that is folded into another.
    if (last && typed.length > 2) for (const from of Object.keys(FOLD)) if (from.startsWith(typed) && FOLD[from] !== w && ix.post.has(FOLD[from])) out.push([FOLD[from], 0.7]);
  }
  // "rechner" is the end of "kreditrechner", and "рецепта" begins like "рецепт".
  if (NATIVE && typed.length > 3 && !/^[a-z]{1,3}$/.test(typed)) {
    const stem = typed.slice(0, Math.max(4, Math.ceil(typed.length * 0.7)));
    for (const v of ix.vocab) if (v !== w && (v.startsWith(stem) || (typed.length > 4 && v.endsWith(typed)))) out.push([v, (known ? 0.3 : 0.6) * (v.startsWith(typed) ? 0 : 1) || 0.01]);
  }
  // One slip is a slip of the hand. Two, or a word found inside another, may be a word this site has nothing for: "timecode" is not "timezone".
  let guess = false;
  if (!out.length && typed.length > 2) {
    const max = typed.length > 7 ? 2 : 1;
    // A short word is one slip from too many others, "ping" from "png", "pig" and "ring". Up to four letters, only two swapped
    // letters count ("pfd", "jsno"), or one left out of a word of five ("imge").
    const letters = (w: string) => [...w].sort().join('');
    const fits = (v: string) => typed.length > 4 || (v.length === typed.length ? letters(v) === letters(typed) : typed.length === 4 && v.length === 5);
    const close: [string, number, number][] = [];
    for (const v of ix.key) if (v.length > 2 && fits(v)) { const d = slips(typed, v, max); if (d <= max) close.push([v, 0.65 - 0.15 * d, d]); }
    for (const from of [...Object.keys(FOLD), ...Object.keys(SYNONYMS)]) if (fits(from)) { const d = slips(typed, from, max); if (d <= max) for (const t of [FOLD[from] ?? from, ...(SYNONYMS[from] ?? '').split(' ')]) if (ix.post.has(fold(t))) close.push([fold(t), t === (FOLD[from] ?? from) ? 0.45 : 0.25, d]); }
    // "calender" is one slip from "calendar" and two from "cylinder": the nearer word is the one meant.
    const least = Math.min(...close.map(([, , d]) => d));
    for (const [v, sure, d] of close) if (d === least) out.push([v, sure]);
    guess = least > 1 && out.length > 0;
  }
  // "sheet" is in "spreadsheet". Shorter pieces turn up everywhere: "ping" in "typing".
  if (!out.length && typed.length > 4) for (const v of ix.key) if (v.includes(typed)) { out.push([v, 0.4]); guess = true; }
  return [out, guess];
}

/** Ranked matches for a query; the whole registry when the query is blank. `boost` lifts tools this person uses. */
export const searchTools = (query: string, limit = 60, boost?: (id: string) => number): Tool[] => rank(query, limit, boost).tools;

/**
 * The same, with `loose` set when even the best match leaves out a word of a
 * short query or does the job the wrong way round: "unlock pdf" where no tool
 * unlocks, "pdf to pptx" where one only goes from PPTX. The box says so
 * instead of presenting the nearest tools as the answer. `turned` is the second of
 * those where both ends are file types, which is certain; `guessed` is set when a word of a short query was read by
 * its spelling alone, and `said` when a phrase of the best tool says the whole query. `vague` is set when
 * the query holds nothing but numbers and words like "what" and "of", and
 * `exact` when it is a tool's whole name.
 */
export function rank(query: string, limit = 60, boost?: (id: string) => number): { tools: Tool[]; loose: boolean; turned?: boolean; guessed?: boolean; said?: boolean; vague?: boolean; exact?: boolean } {
  const typed = words(query.slice(0, 200)).slice(0, 14);
  if (!typed.length) return { tools: query.trim() ? [] : tools, loose: false };
  const ix = (index ??= build());
  // "base 64" is written as one word in most names.
  for (let i = typed.length - 1; i > 0; i--) if (ix.post.has(typed[i - 1] + typed[i]) && typed[i].length < 5 && /\d/.test(typed[i])) typed.splice(i - 1, 2, typed[i - 1] + typed[i]);
  const said = typed.join(' ');
  // Other languages say "to" in a word of their own or not at all: "PNG转JPG", "png в jpg", "PNG JPG 変換". Two file formats, side by side
  // or a short word apart, run from the first to the second where some tool does, and the word between them is no word to look for.
  const pair = NATIVE ? typed.findIndex((w, i) => FORMATS.has(w) && (FORMATS.has(typed[i + 1]) || (typed[i + 1]?.length <= 2 && FORMATS.has(typed[i + 2])))) : -1;
  const link = pair >= 0 && !FORMATS.has(typed[pair + 1]) ? pair + 1 : -1;
  // In "loan 250k at 5% for 20 years" the amounts belong to the form, not to the search, and "15 times 12" is a sum.
  // Nor does the verb that closes a question: "what does this jwt contain", "how does a cron work".
  const closes = (w: string, i: number) => i > 2 && i === typed.length - 1 && /^(what|how)$/.test(typed[0]) && /^(does|do|did)$/.test(typed[1]) && /^(mean|means|contain|contains|say|says|do|work|works)$/.test(w);
  const strong = typed.filter((w, i) => i !== link && !STOP.has(w) && !closes(w, i) && !/^\d+[a-z]{0,2}$/.test(w) && !(/^\d+$/.test(typed[i - 1] ?? '') && (AMOUNT.has(w) || isUnit(w) || /^(times|plus|minus|multiplied|divided|x)$/.test(w))));
  const list = strong.length ? strong : typed;
  const score = new Float64Array(tools.length);
  const met = new Float64Array(tools.length);
  const hit = new Uint8Array(tools.length);
  /** Where a tool holds a word of the query: 3 in its name, 2 in its keywords, 1 in what it takes and gives, 0 in its description. */
  const tier = new Uint8Array(tools.length);
  // Chinese and Japanese are cut into pairs of characters, and the pair that straddles two words (缩图 in 压缩图片) means nothing: it is not a word the best tool has failed to meet.
  const runs = query.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{3,}/gu) ?? [];
  const seams = new Set<number>();
  /** For each word, the tools that hold it plainly. */
  const held: Set<number>[] = [];
  /** Words that are no word of the index and were taken for one spelt something like them. */
  let guessed = 0;
  /** For each word, the tools with a phrase that holds it and which of their phrases, what that is worth, and what the tool's own words scored. */
  const masks: Map<number, number>[] = [];
  const worths: Map<number, number>[] = [];
  const bests: Map<number, number>[] = [];
  /** What each word is worth: by the tools that hold it themselves, and where none does, by the phrases that hold it. */
  const rares: number[] = [];
  const heard: number[] = [];
  /** What each word was taken for: itself, or for a misspelt one the likeliest reading, so that "cvs to jsno" still has a direction. */
  const meant = new Map<string, string>();
  list.forEach((w, at) => {
    const best = new Map<number, number>();
    /** Tools that hold the word plainly, and not just a likeness of it somewhere in their description. */
    const plainly = new Set<number>();
    held.push(plainly);
    const mask = new Map<number, number>();
    const worth = new Map<number, number>();
    masks.push(mask);
    worths.push(worth);
    bests.push(best);
    let rare = 0;
    let unowned = 0;
    const [read, guess] = readings(ix, w, at === list.length - 1);
    if (guess) guessed++;
    if (!read.length && runs.some((r) => r.includes(w))) seams.add(at);
    meant.set(w, ix.post.has(fold(w)) ? fold(w) : read.reduce((a, b) => (b[1] > a[1] ? b : a), [fold(w), 0])[0]);
    for (const [term, sure] of read) {
      const value = idf(ix, term);
      if (ix.post.has(term)) rare = Math.max(rare, value * sure);
      else unowned = Math.max(unowned, value * sure);
      for (const [t, weight] of ix.post.get(term) ?? []) { const s = weight * sure * value; if (s > (best.get(t) ?? 0)) best.set(t, s); if (weight * sure >= 2) plainly.add(t); tier[t] = Math.max(tier[t], weight >= 9 ? 3 : weight >= 6 ? 2 : weight >= 4 ? 1 : 0); }
      if (sure >= 0.55) for (const [t, bits] of ix.said.get(term) ?? []) { mask.set(t, (mask.get(t) ?? 0) | bits); worth.set(t, Math.max(worth.get(t) ?? 0, ASKED * sure * value)); }
    }
    rares.push(rare);
    heard.push(unowned);
    for (const [t, s] of best) { score[t] += s; met[t] += rare; if (plainly.has(t)) hit[t]++; }
  });
  // A phrase speaks for its tool when the search holds every word of it: "who goes first" is the Coin Flipper. One that says more than
  // the search, and with the tool's name holds all of it, makes the tool a candidate and no more: "schema markup" lists the FAQ Schema
  // Generator for its "schema markup for faqs", and "slow down audio to transcribe" is no promise to "transcribe audio".
  // Words gathered from several phrases say nothing.
  /** Tool to the phrases of its that the search holds whole. */
  const fit = new Map<number, number>();
  /** And to those that say more than the search. */
  const more = new Map<number, number>();
  const counted = new Set<number>();
  for (const t of new Set(masks.flatMap((m) => [...m.keys()]))) {
    const whole = ix.sizes[t].reduce((b, n, k) => (n > 0 && list.reduce((c, w, i) => c + (PLAIN.has(meant.get(w)!) ? 0 : ((masks[i].get(t) ?? 0) >> k) & 1), 0) >= n ? b | (1 << k) : b), 0);
    const wider = list.reduce((m, w, i) => (FEW.has(w) || ix.names[t].includes(meant.get(w)!) ? m : m & (masks[i].get(t) ?? 0)), -1);
    if (!whole && (!wider || wider === -1)) continue;
    if (whole) fit.set(t, whole);
    if (wider && wider !== -1) more.set(t, wider);
    list.forEach((_, i) => {
      const m = masks[i].get(t) ?? 0;
      const s = m & whole ? worths[i].get(t)! : wider !== -1 && m & wider ? worths[i].get(t)! * PARTLY : 0;
      const had = bests[i].get(t) ?? 0;
      if (s > had) { score[t] += s - had; if (!had) met[t] += rares[i] || heard[i]; if (!held[i].has(t)) hit[t]++; counted.add(i); }
    });
  }
  // A word nobody knows should not sink what the others found, and nor should one that only a phrase of no use here knows: "password manager" still lists the password tools.
  const total = rares.reduce((sum, rare, i) => sum + (rare || (counted.has(i) ? heard[i] : 0) || 1), 0);
  const order = list.map((w) => meant.get(w)!);
  const flat = order.join(' ');
  // "pdf to word": what stands before "to" goes in, what stands after comes out.
  // The "to" of "how to convert png to jpg" is not that one: nothing stands before it.
  const turn = typed.findIndex((w, i) => i > 0 && i < typed.length - 1 && /^(to|into|2)$/.test(w) && typed.slice(0, i).some((p) => !STOP.has(p)));
  const cut = turn >= 0 ? [turn, turn + 1] : pair >= 0 ? [pair + 1, link >= 0 ? link + 1 : pair + 1] : null;
  const has = (side: string[], set: Set<string>) => side.some((w) => set.has(w));
  const split = cut && [typed.slice(0, cut[0]), typed.slice(cut[1])].map((side) => side.flatMap((w) => [...new Set([fold(w), meant.get(w) ?? fold(w)])].flatMap((m) => [m, ...(SYNONYMS[m] ?? '').split(' ').filter(Boolean).map(fold)])));
  const sides = split && (turn >= 0 || ix.ends.some(([takes, gives]) => has(split[0], takes) && has(split[1], gives))) ? split : null;
  // A tool that holds every word itself is the plain answer: "pdf page numbers" adds page numbers, though somebody asks PDF Info for the "number of pages".
  const owned = [...(held[0] ?? [])].some((t) => held.every((h, i) => h.has(t) || FEW.has(list[i])));
  const out: [number, number][] = [];
  const forward = new Set<number>();
  const backward = new Set<number>();
  score.forEach((s, t) => {
    if (!s) return;
    const share = met[t] / total;
    if (share < 0.34) return;
    const name = ix.names[t];
    // "Word and Character Counter" is no longer a name than "Word Frequency Counter".
    const span = ix.spans[t];
    let v = s * share * share;
    // "csv to json" is not "json to csv".
    let from = -1;
    let inOrder = 0;
    for (const w of order) { const k = name.indexOf(w, from + 1); if (k > from) { from = k; inOrder++; } }
    v *= 1 + 0.12 * Math.max(0, inOrder - 1);
    if (name.join(' ') === flat) v *= 1.6;
    else if (inOrder === order.length && span - order.length <= 1) v *= 1.25;
    v *= 1 - 0.015 * Math.min(8, span);
    if (sides) {
      const [takes, gives] = ix.ends[t];
      if (has(sides[0], takes) && has(sides[1], gives)) { v *= 1.6; forward.add(t); }
      else if (has(sides[0], gives) && has(sides[1], takes)) { v *= 0.55; backward.add(t); }
    }
    // A tool somebody asks for in these very words comes before one that only shares them, unless it goes the wrong way.
    if (!owned && fit.has(t) && (!sides || forward.has(t))) v *= 1.5;
    if (boost) v *= 1 + Math.min(0.3, 0.06 * boost(tools[t].id));
    out.push([v, t]);
  });
  // Somebody who types a tool's whole name wants that tool.
  const whole1 = tools.findIndex((t) => words(t.name).join(' ') === said);
  // Two words in either order too, where only one tool has them: "pdf split", "PDF拆分".
  const own = whole1 >= 0 ? whole1 : anyOrder(typed);
  if (own >= 0) out.push([Infinity, own]);
  out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const [best, top] = out[0] ?? [Infinity, -1];
  // The tail of weak matches only gets in the way. A tool stays when it scores near the best one and meets as many of the
  // words as the best one does (or, meeting two or more of them, scores half as much). One that holds the words in a lesser place than the best one does,
  // in its keywords where the best has them in its name, has to score higher, and two places down it goes.
  // Where the best one goes from X to Y as asked, the others must do so too and say both in their names.
  const lead = out.find(([v]) => v < Infinity)?.[0] ?? 0;
  const directed = sides !== null && forward.has(top);
  const both = (t: number) => ix.names[t].some((a) => sides![0].includes(a) && ix.names[t].some((b) => b !== a && sides![1].includes(b)));
  const near = ([v, t]: [number, number]) =>
    t === top || (tier[t] >= tier[top] - 1 && v >= lead * (tier[t] >= tier[top] ? 0.4 : 0.55) && (directed ? forward.has(t) && both(t) : hit[t] >= hit[top] || v >= lead * (hit[t] > 1 ? 0.5 : 0.7)));
  // "png to svg" where the only tool for the pair goes from SVG to PNG, and "webm to mp4" where nothing gives an MP4.
  const lacks = (side: string[], set: Set<string>) => side.some((w) => FORMATS.has(w)) && !has(side, set);
  // Not while the last word is still a letter or two: "pdf to wo" is on its way to "word".
  const turned = sides !== null && top >= 0 && typed[typed.length - 1].length > 2 && !forward.has(top) && (out.slice(0, 5).some(([, t]) => backward.has(t)) || lacks(sides[0], ix.ends[top][0]) || lacks(sides[1], ix.ends[top][1]));
  // The line is for a job the best tool does not do, not for a sentence with a word to spare. "Two" and "several" name no
  // job ("choose between two options"), and a tool whose own name the query spells out is the one
  // meant: "make a barcode for my product" means the Barcode Generator. One word is a name only in a sentence ("loan approval"
  // does not mean the Loan Calculator), and a common word never is: "image upscaler"
  // does not mean the Image Converter. Nor does "add subtitles to video" mean the Subtitle Converter, which gives no video.
  // So is a pair that some other tool knows, when the best tool meets the pairs on either side of it: 税计 in 增值税计算.
  const seam = (i: number) => seams.has(i) || (i > 0 && i < list.length - 1 && DENSE.test(list[i]) && list[i - 1].endsWith(list[i][0]) && list[i + 1].startsWith(list[i][1]) && held[i - 1].has(top) && held[i + 1].has(top));
  const missed = top >= 0 && !list.every((w, i) => held[i].has(top) || FEW.has(w) || seam(i) || (masks[i].get(top) ?? 0) & (fit.get(top) ?? 0));
  const named = top < 0 ? [] : ix.names[top].filter((w) => !STOP.has(w) && !PLAIN.has(w));
  const spelt = named.length > 0 && named.every((w) => order.includes(w)) && (named.length > 1 || (idf(ix, named[0]) >= 5 && typed.length - list.length > 1)) && (sides === null || forward.has(top));
  // Nor for a word that a phrase of the tool the query names holds: "create a strong passphrase" means the Passphrase Generator, which somebody asks for a "strong memorable password".
  const backed = named.length > 0 && named.every((w) => order.includes(w)) && list.every((w, i) => held[i].has(top) || FEW.has(w) || seam(i) || (masks[i].get(top) ?? 0) & ((fit.get(top) ?? 0) | (more.get(top) ?? 0)));
  const loose = best < Infinity && strong.length > 0 && list.length <= 4 && ((missed && !spelt && !backed) || turned);
  return { tools: [...new Set(out.filter(near).map(([, t]) => tools[t]))].slice(0, limit), loose, turned: loose && turned && sides!.every((side) => side.some((w) => FORMATS.has(w))), guessed: guessed > 0 && own < 0 && strong.length > 0 && list.length <= 4, said: own < 0 && !owned && !turned && strong.length > 1 && fit.has(top) && !missed, vague: !strong.length, exact: own >= 0 };
}
