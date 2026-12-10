import ts from 'typescript';
import { readFileSync } from 'node:fs';

/** Pure helpers from a page: the code between `from` and `export default`, transpiled and imported. */
async function load(file, from, names) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf(from);
  const end = src.indexOf('export default function');
  const js = ts.transpileModule(src.slice(start, end) + `\nexport { ${names.join(', ')} };`, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(js));
}
async function loadModule(file) {
  const js = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(js));
}

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};

// Case conversion
const { cases } = await load('src/pages/Text-Utilities/TextCaseConverter.tsx', 'const cap', ['cases']);
const byLabel = (text) => Object.fromEntries(cases(text).map((c) => [c.label, c.value]));
let c = byLabel('helloWorld');
eq('camel → snake', c.snake_case, 'hello_world');
eq('camel → kebab', c['kebab-case'], 'hello-world');
eq('camel → CONSTANT', c.CONSTANT_CASE, 'HELLO_WORLD');
c = byLabel('XMLParser.user/name');
eq('acronym + dot + slash split', c['kebab-case'], 'xml-parser-user-name');
eq('PascalCase from acronym', c.PascalCase, 'XmlParserUserName');
c = byLabel("it's a DOG's life. really? yes! ok");
eq('Title lowercases the rest, no capital after apostrophe', c['Title Case'], "It's A Dog's Life. Really? Yes! Ok");
eq('Sentence case per sentence', c['Sentence case'], "It's a dog's life. Really? Yes! Ok");
eq('Sentence case after newline', byLabel('one\ntwo')['Sentence case'], 'One\nTwo');
eq('camelCase basic', byLabel('hello world from xutil').camelCase, 'helloWorldFromXutil');

// Slug transliteration
const { slugify } = await load('src/pages/Text-Utilities/SlugGenerator.tsx', 'const TRANSLIT', ['slugify']);
eq('København', slugify('København', '-', 'lower'), 'kobenhavn');
eq('Straße Łódź œuvre Æsir Đorđe Þór', slugify('Straße Łódź œuvre Æsir Đorđe Þór', '-', 'lower'), 'strasse-lodz-oeuvre-aesir-dorde-thor');
eq('underscore is a break', slugify('hello_world foo', '-', 'lower'), 'hello-world-foo');
eq('accents stripped', slugify('Crème Brûlée!', '-', 'lower'), 'creme-brulee');
eq('non-Latin yields empty', slugify('日本語', '-', 'lower'), '');
eq('keep case', slugify('Hello World', '_', 'preserve'), 'Hello_World');

// Duplicate lines
const { dedupe } = await load('src/pages/Text-Utilities/DuplicateLineRemover.tsx', 'interface Options', ['dedupe']);
const opts = { ignoreCase: false, trim: true, keepBlank: false };
let d = dedupe('a\n\nb\n\na\n', opts);
eq('blanks dropped', d.out, 'a\nb');
eq('duplicate count', d.duplicates, 1);
eq('blank count', d.blanks, 3);
d = dedupe('a\n\nb\n\na', { ...opts, keepBlank: true });
eq('blanks kept, all of them', d.out, 'a\n\nb\n\na'.replace('\na', ''));
eq('blanks kept, blank count zero', d.blanks, 0);
eq('ignore case', dedupe('A\na', { ...opts, ignoreCase: true }).out, 'A');
eq('trim off keeps both', dedupe('a\n a', { ...opts, trim: false }).out, 'a\n a');

// JSON error describer
const { describeJsonError, jsonErrorIndex } = await loadModule('src/utils/json.ts');
const describe = (src) => {
  try {
    JSON.parse(src);
    return 'parsed';
  } catch (e) {
    return describeJsonError(e, src);
  }
};
const m1 = describe('{"b": line 7}');
eq('line is not read from the echoed input', /^Line 7/.test(m1), false);
eq('echoed input stripped', m1.includes('line 7}'), false);
const m2 = describe('{\n"a": 1,\n"b": }');
eq('no raw newlines in the message', m2.includes('\n'), false);
// Engine formats that this Node version does not produce.
const src = '{\n"a": 1,\n"b": }';
eq('V8 position → line', describeJsonError(new SyntaxError('Unexpected token } in JSON at position 15'), src), 'Line 3, column 6: Unexpected token } in JSON');
eq(
  'V8 line/column',
  describeJsonError(new SyntaxError('Expected double-quoted property name in JSON at position 15 (line 3 column 6)'), src),
  'Line 3, column 6: Expected double-quoted property name in JSON'
);
eq(
  'Firefox line/column',
  describeJsonError(new SyntaxError('JSON.parse: unexpected character at line 3 column 6 of the JSON data'), src),
  'Line 3, column 6: JSON.parse: unexpected character'
);

// Engines that give no position: Chrome quotes a slice of the input, Safari says nothing.
const bad3 = '{"name":"x",\n"list":[1,2,],\n"ok":true}';
eq(
  'Chrome context form → found position, context stripped',
  describeJsonError(new SyntaxError(`Unexpected token ']', ..."ist":[1,2,],\n"ok":tr"... is not valid JSON`), bad3),
  "Line 2, column 13: Unexpected token ']'"
);
eq('Chrome short form, token is a quote', describeJsonError(new SyntaxError(`Unexpected token '"', "{"a" "b"}" is not valid JSON`), '{"a" "b"}'), `Line 1, column 6: Unexpected token '"'`);
eq('Safari, no position', describeJsonError(new SyntaxError('JSON Parse error: Unexpected token ]'), bad3), 'Line 2, column 13: JSON Parse error: Unexpected token ]');
eq('input that ends early', describeJsonError(new SyntaxError('Unexpected end of JSON input'), '{"a":\n[1,'), 'Line 2, column 4: Unexpected end of JSON input');
eq(
  'error index',
  ['{"a":1}', ' [1, 2.5e3, "x\\n", true, null, {}] ', '[01]', '{"a":1,}', '{a:1}', '[1 2]', '"a\tb"', '1 x', ''].map(jsonErrorIndex),
  [-1, -1, 2, 7, 1, 3, 0, 2, 0]
);

// Formatting JSON without reading it into JavaScript values
const { formatJson, relaxJson } = await loadModule('src/utils/json.ts');
eq('minify keeps every value as written', formatJson('{ "id": 12345678901234567890, "v": 1.0, "e": 1E3, "s": "a\\u00e9 , : {" }', '').out, '{"id":12345678901234567890,"v":1.0,"e":1E3,"s":"a\\u00e9 , : {"}');
const nested = { a: [1, [], {}, { b: 'x"y\\' }], c: null, d: [[true]], '': '' };
eq('indenting agrees with JSON.stringify', formatJson(JSON.stringify(nested), '  ').out, JSON.stringify(nested, null, 2));
eq('a bare value', formatJson(' "x" ', '  ').out, '"x"');
eq('repeated key, also when spelled differently', formatJson('{"a":1,"b":{"a":2},"\\u0061":3}', '').duplicates, ['a']);
eq('same key in sibling objects is fine', formatJson('[{"a":1},{"a":2}]', '').duplicates, []);
eq('comments and trailing commas go, strings stay', JSON.parse(relaxJson('\uFEFF{ // note\n "u": "http://x/*y*/,]", /* b */ "l": [1, 2, ], }')), { u: 'http://x/*y*/,]', l: [1, 2] });

// Output highlighting must never change the text
const { highlightLines, languageOf } = await loadModule('src/utils/highlight.ts');
const samples = {
  json: '{\n  "a": "x:\\"1",\n  "n": -1.5e3, "t": true\n}',
  yaml: '# c\na: 1\n- b: "x" # d\n\n  url: http://x',
  ts: 'interface A {\n  /* multi\n line */ b: string; // "q"\n}',
  py: 'class A:\n    """doc\n    """\n    x: int = 1  # n',
  sql: "SELECT 'it''s' -- c\nFROM t",
  html: '<!-- a\nb --><a href="x">1 < 2</a>',
  css: '.a { color: #fff; }\n@media print {}',
};
for (const [lang, text] of Object.entries(samples)) {
  const lines = highlightLines(text, lang);
  eq(`highlight keeps ${lang} text`, lines.map((l) => l.map((t) => t.text).join('')).join('\n'), text);
  eq(`highlight colours ${lang}`, lines.flat().some((t) => t.kind), true);
}
eq('key and value told apart', highlightLines('{"a":"b"}', 'json')[0].map((t) => t.kind ?? ''), ['', 'key', '', 'string', '']);
eq('language from a file name', [languageOf('models.py'), languageOf('a.txt'), languageOf(''), languageOf('json')], ['py', '', '', '']);

// Word counts
const wordSrc = readFileSync('src/pages/Fun-Text-Utilities/WordFrequencyCounter.tsx', 'utf8');
const wordJs = ts.transpileModule(
  `${wordSrc.match(/^const WORD = .*$/m)[0]}\n${wordSrc.slice(wordSrc.indexOf('// count:start'), wordSrc.indexOf('// count:end'))}\nexport { countWords };`,
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }
).outputText;
const { countWords } = await import('data:text/javascript,' + encodeURIComponent(wordJs));
eq('words', countWords("don't stop, don't", 1, null), { total: 3, rows: [["don't", 2], ['stop', 1]] });
eq('phrases stay inside a sentence', countWords('red car. red car', 2, null).rows, [['red car', 2]]);
eq('phrases with a common word at either end are skipped', countWords('end of the road trip', 2, new Set(['of', 'the'])).rows, [['road trip', 1]]);

// Repeated and single lines
eq('repeated lines, once each', dedupe('a\nb\na\na\nc', opts).repeated, 'a');
eq('lines that occur once', dedupe('a\nb\na\na\nc', opts).once, 'b\nc');

// Query parameters as JSON
const { queryToJson } = await load('src/pages/Text-Utilities/URLParser.tsx', 'const decode', ['queryToJson']);
const query = [['a', '1'], ['b', ''], ['a', '2'], ['a', '3']].map(([label, value]) => ({ label, value }));
eq('repeated query keys', JSON.parse(queryToJson(query)), { a: ['1', '2', '3'], b: '' });

// OKLCH, against the published CSS Color 4 values for sRGB red, lime and white
const { rgbToOklch } = await loadModule('src/utils/color.ts');
eq('oklch red', rgbToOklch(255, 0, 0), { l: 62.8, c: 0.258, h: 29.2 });
eq('oklch lime', rgbToOklch(0, 255, 0), { l: 86.6, c: 0.295, h: 142.5 });
eq('oklch white', rgbToOklch(255, 255, 255), { l: 100, c: 0, h: 0 });

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
