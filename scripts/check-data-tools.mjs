// Checks for JSON Sort Keys, JSON Flatten / Unflatten, JSON Viewer, JSON to
// SQL, CSV to SQL, CSV to TSV and CSV Viewer: `node scripts/check-data-tools.mjs`.
// The shared modules in src/utils and each page's pure helpers (the code
// between "/* ---- Logic" and "/* ---- Page") are transpiled into
// node_modules/.cache so that papaparse resolves as it does in the app
// (relative imports get the .mjs extension Node needs).
// Expected values are written out by hand, not produced by the code under test.
import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = resolve('node_modules/.cache/check-data-tools');
mkdirSync(OUT, { recursive: true });
const transpile = (src) =>
  ts
    .transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } })
    .outputText.replace(/from '(\.\/[^']+)'/g, "from '$1.mjs'");
const write = (name, js) => {
  writeFileSync(resolve(OUT, name), js);
  return import(`${pathToFileURL(resolve(OUT, name)).href}?${Date.now()}`);
};
const util = (name) => write(`${name}.mjs`, transpile(readFileSync(`src/utils/${name}.ts`, 'utf8')));
async function loadPage(file, names, head = '') {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('/* ---- Logic');
  const end = src.indexOf('/* ---- Page');
  if (start < 0 || end < 0) throw new Error(`${file}: marker not found`);
  return write(file.split('/').pop().replace('.tsx', '.mjs'), transpile(`${head}\n${src.slice(start, end)}\nexport { ${names.join(', ')} };`));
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
const throws = (name, fn, re) => {
  total++;
  try {
    fn();
    bad++;
    console.log('FAIL', name, '\n  expected an error matching', String(re));
  } catch (e) {
    if (!re.test(e.message)) {
      bad++;
      console.log('FAIL', name, '\n  got error', JSON.stringify(e.message), '\n  want match', String(re));
    }
  }
};

await util('json');
const T = await util('csvTable');
const F = await util('jsonFlatten');
const Q = await util('sqlInsert');

/* ---- JSON Sort Keys ------------------------------------------------------ */

const S = await loadPage('src/pages/Converters/JsonSortKeys.tsx', ['sortJsonKeys'], "import { describeJsonError } from './json';");
const sort = (input, o = {}) => S.sortJsonKeys(input, { descending: false, ignoreCase: false, indent: '', ...o });

eq('sort: two keys', sort('{"b":1,"a":2}'), '{"a":2,"b":1}');
eq('sort: nested objects, also inside arrays; arrays keep their order', sort('{"z":[{"b":1,"a":2},3,1],"a":{"d":1,"c":2}}'), '{"a":{"c":2,"d":1},"z":[{"a":2,"b":1},3,1]}');
eq('sort: descending', sort('{"a":1,"c":3,"b":2}', { descending: true }), '{"c":3,"b":2,"a":1}');
eq('sort: capitals come first by default', sort('{"b":1,"B":2,"a":3,"A":4}'), '{"A":4,"B":2,"a":3,"b":1}');
eq('sort: ignore case', sort('{"b":1,"B":2,"a":3,"A":4}', { ignoreCase: true }), '{"A":4,"a":3,"B":2,"b":1}');
eq('sort: ignore case, descending', sort('{"b":1,"B":2,"a":3,"A":4}', { ignoreCase: true, descending: true }), '{"b":1,"B":2,"a":3,"A":4}');
// A JavaScript object would list "9" before "10" and both before "b", whatever the request.
eq('sort: number-like keys are sorted as text', sort('{"b":1,"10":2,"9":3}'), '{"10":2,"9":3,"b":1}');
eq('sort: number-like keys, descending', sort('{"b":1,"10":2,"9":3}', { descending: true }), '{"b":1,"9":3,"10":2}');
eq('sort: a "__proto__" key is kept as data', sort('{"b":1,"__proto__":{"y":1,"x":2}}'), '{"__proto__":{"x":2,"y":1},"b":1}');
eq('sort: 2-space indent', sort('{"b":[],"a":[1,{}]}', { indent: '  ' }), '{\n  "a": [\n    1,\n    {}\n  ],\n  "b": []\n}');
eq('sort: tab indent', sort('{"b":{"d":1,"c":2}}', { indent: '\t' }), '{\n\t"b": {\n\t\t"c": 2,\n\t\t"d": 1\n\t}\n}');
eq('sort: empty object', sort('{}'), '{}');
eq('sort: empty array', sort(' [ ] '), '[]');
eq('sort: a bare value passes through', sort('"x"'), '"x"');
eq('sort: escapes in keys and values survive', sort('{"a\\"b":"\\u00e9\\n","A":null}'), '{"A":null,"a\\"b":"é\\n"}');
eq('sort: duplicate keys keep the last value, as JSON.parse does', sort('{"a":1,"a":2}'), '{"a":2}');
throws('sort: invalid JSON is an error', () => sort('{"a":1,}'), /./);

/* ---- JSON Flatten / Unflatten ------------------------------------------- */

const DOT = { delimiter: '.', brackets: true };
const DOTS = { delimiter: '.', brackets: false };
const flat = (json, o = DOT) => F.flattenJson(JSON.parse(json), o).entries;
const unflat = (json, o = DOT) => JSON.stringify(F.unflattenJson(JSON.parse(json), o));

eq('flatten: objects and arrays', flat('{"a":{"b":[1,{"c":2}]},"d":null}'), [['a.b[0]', 1], ['a.b[1].c', 2], ['d', null]]);
eq('flatten: dot notation for indexes', flat('{"a":{"b":[1,{"c":2}]}}', DOTS), [['a.b.0', 1], ['a.b.1.c', 2]]);
eq('flatten: slash delimiter', flat('{"a":{"b":[true]}}', { delimiter: '/', brackets: true }), [['a/b[0]', true]]);
eq('flatten: nested arrays', flat('[[1,2],[3]]'), [['[0][0]', 1], ['[0][1]', 2], ['[1][0]', 3]]);
eq('flatten: nested arrays, dot notation', flat('[[1,2],[3]]', DOTS), [['0.0', 1], ['0.1', 2], ['1.0', 3]]);
eq('flatten: top-level array of objects', flat('[{"id":1},{"id":2}]'), [['[0].id', 1], ['[1].id', 2]]);
eq('flatten: empty object and array are kept as values', flat('{"a":{},"b":[],"c":{"d":[]}}'), [['a', {}], ['b', []], ['c.d', []]]);
eq('flatten: empty document', flat('{}'), []);
eq('flatten: empty array document', flat('[]'), []);
eq('flatten: an empty key', flat('{"":{"a":1},"b":{"":2}}'), [['.a', 1], ['b.', 2]]);
eq('flatten: a key containing the delimiter is counted', F.flattenJson({ 'a.b': 1, c: { d: 2 } }, DOT).ambiguous, 1);
eq('flatten: a key that reads as an index is counted (dot notation)', F.flattenJson({ a: { 0: 'x' } }, DOTS).ambiguous, 1);
eq('flatten: a key ending in [n] is counted (brackets)', F.flattenJson({ 'a[0]': 'x' }, DOT).ambiguous, 1);
eq('flatten: ordinary keys are not ambiguous', F.flattenJson({ a: { b: [1] }, 'c-d': 2 }, DOT).ambiguous, 0);
eq('flatten: two paths with the same flat key keep the last value', flat('{"a.b":1,"a":{"b":2}}'), [['a.b', 2]]);
eq('flatten: a "__proto__" key is data', flat('{"__proto__":{"x":1}}'), [['__proto__.x', 1]]);
throws('flatten: a bare value is refused', () => F.flattenJson(5, DOT), /object or an array/);
eq('formatFlat: one key per line', F.formatFlat([['a.b[0]', 'x'], ['c', {}], ['d', null]]), '{\n  "a.b[0]": "x",\n  "c": {},\n  "d": null\n}');
eq('formatFlat: nothing to list', F.formatFlat([]), '{}');

eq('unflatten: objects', unflat('{"a.b":1,"a.c":2,"d":null}'), '{"a":{"b":1,"c":2},"d":null}');
eq('unflatten: arrays and objects in arrays', unflat('{"a.b[0]":1,"a.b[1].c":2}'), '{"a":{"b":[1,{"c":2}]}}');
eq('unflatten: nested arrays at the top', unflat('{"[0][0]":1,"[0][1]":2,"[1][0]":3}'), '[[1,2],[3]]');
eq('unflatten: top-level array of objects', unflat('{"[0].id":1,"[1].id":2}'), '[{"id":1},{"id":2}]');
eq('unflatten: a skipped index is null', unflat('{"a[1]":"x"}'), '{"a":[null,"x"]}');
eq('unflatten: dot notation makes arrays from numbers', unflat('{"a.0":1,"a.1":2}', DOTS), '{"a":[1,2]}');
eq('unflatten: with brackets, numbers between dots are object keys', unflat('{"a.0":1,"a.1":2}'), '{"a":{"0":1,"1":2}}');
eq('unflatten: without brackets, "a[0]" is one plain key', unflat('{"a[0]":1}', DOTS), '{"a[0]":1}');
eq('unflatten: another delimiter', unflat('{"a__b":1,"a__c[0]":2}', { delimiter: '__', brackets: true }), '{"a":{"b":1,"c":[2]}}');
eq('unflatten: empty segments are empty keys', unflat('{"a..b":1}'), '{"a":{"":{"b":1}}}');
eq('unflatten: values that are already nested are kept', unflat('{"a.b":{"c":[1]}}'), '{"a":{"b":{"c":[1]}}}');
eq('unflatten: empty object', unflat('{}'), '{}');
for (const doc of ['{"a":{"b":[1,{"c":2}]},"d":null,"e":{},"f":[]}', '[[1,[2,3]],{"x":[{"y":"z"}]}]', '{"":{"a":1},"b":{"":2}}']) {
  eq(`round trip, brackets: ${doc}`, unflat(F.formatFlat(flat(doc))), doc);
  eq(`round trip, dot notation: ${doc}`, unflat(F.formatFlat(flat(doc, DOTS)), DOTS), doc);
}
throws('unflatten: "__proto__" as the first name is refused', () => unflat('{"__proto__.polluted":true}'), /__proto__/);
throws('unflatten: "__proto__" deeper in a path is refused', () => unflat('{"a.__proto__.polluted":true}'), /__proto__/);
throws('unflatten: "__proto__" before an index is refused', () => unflat('{"__proto__[0]":true}'), /__proto__/);
eq('unflatten: "constructor.prototype" is plain nested data', unflat('{"constructor.prototype.polluted":true}'), '{"constructor":{"prototype":{"polluted":true}}}');
eq('unflatten: nothing reached Object.prototype', [{}.polluted, Object.prototype.polluted, [].polluted], [undefined, undefined, undefined]);
throws('unflatten: a pasted nested value is not descended into', () => unflat('{"a":{"x":1},"a.constructor.prototype.polluted":true}'), /clashes/);
eq('unflatten: still nothing on Object.prototype', {}.polluted, undefined);
throws('unflatten: a value and then a parent', () => unflat('{"a":1,"a.b":2}'), /clashes/);
throws('unflatten: a parent and then a value', () => unflat('{"a.b":2,"a":1}'), /clashes/);
throws('unflatten: array and object under one path', () => unflat('{"a[0]":1,"a.b":2}'), /both an array and an object/);
throws('unflatten: array and object at the top', () => unflat('{"[0]":1,"b":2}'), /both an array and an object/);
throws('unflatten: a huge index is refused instead of filling memory', () => unflat('{"a[5000000]":1}'), /empty slots/);
throws('unflatten: an index too long for a number is refused', () => unflat('{"a[99999999999999999999]":1}'), /empty slots/);
throws('unflatten: an array is refused', () => unflat('[1]'), /flat object/);
throws('unflatten: a bare value is refused', () => unflat('"x"'), /flat object/);

/* ---- SQL: quoting -------------------------------------------------------- */

eq('identifier: PostgreSQL', Q.quoteIdentifier('we"ird name', 'postgres'), '"we""ird name"');
eq('identifier: SQLite', Q.quoteIdentifier('order', 'sqlite'), '"order"');
eq('identifier: MySQL', Q.quoteIdentifier('a`b', 'mysql'), '`a``b`');
eq('identifier: SQL Server', Q.quoteIdentifier('a]b', 'mssql'), '[a]]b]');
eq("string: PostgreSQL doubles the quote", Q.quoteString("O'Brien", 'postgres'), "'O''Brien'");
eq('string: SQLite, several quotes', Q.quoteString("''a'", 'sqlite'), "'''''a'''");
eq('string: SQL Server uses N', Q.quoteString("O'Brien é", 'mssql'), "N'O''Brien é'");
eq('string: MySQL doubles backslashes', Q.quoteString("C:\\dir\\'x'", 'mysql'), "'C:\\\\dir\\\\''x'''");
eq('string: PostgreSQL leaves backslashes', Q.quoteString('C:\\dir', 'postgres'), "'C:\\dir'");
eq('string: an injection attempt stays inside the literal', Q.quoteString("x'); DROP TABLE users; --", 'postgres'), "'x''); DROP TABLE users; --'");

/* ---- JSON to SQL --------------------------------------------------------- */

const USERS = '[{"id":1,"name":"O\'Brien","active":true,"score":1.5,"tags":["a","b"],"note":null},{"id":2,"name":"Ada","active":false,"score":2,"tags":[],"note":null}]';
const jsonSql = (json, o = {}) => Q.toSql(Q.tableFromJson(json), { table: 'users', dialect: 'postgres', createTable: true, multiRow: true, ...o });

eq(
  'json to sql: PostgreSQL, CREATE TABLE and one INSERT',
  jsonSql(USERS),
  [
    'CREATE TABLE "users" (',
    '  "id" INTEGER,',
    '  "name" TEXT,',
    '  "active" BOOLEAN,',
    '  "score" DOUBLE PRECISION,',
    '  "tags" JSONB,',
    '  "note" TEXT',
    ');',
    '',
    'INSERT INTO "users" ("id", "name", "active", "score", "tags", "note") VALUES',
    "  (1, 'O''Brien', TRUE, 1.5, '[\"a\",\"b\"]', NULL),",
    "  (2, 'Ada', FALSE, 2, '[]', NULL);",
  ].join('\n')
);
eq(
  'json to sql: MySQL types and quoting',
  jsonSql(USERS, { dialect: 'mysql' }),
  [
    'CREATE TABLE `users` (',
    '  `id` INT,',
    '  `name` TEXT,',
    '  `active` BOOLEAN,',
    '  `score` DOUBLE,',
    '  `tags` JSON,',
    '  `note` TEXT',
    ');',
    '',
    'INSERT INTO `users` (`id`, `name`, `active`, `score`, `tags`, `note`) VALUES',
    "  (1, 'O''Brien', TRUE, 1.5, '[\"a\",\"b\"]', NULL),",
    "  (2, 'Ada', FALSE, 2, '[]', NULL);",
  ].join('\n')
);
eq(
  'json to sql: SQLite, one INSERT per row',
  jsonSql(USERS, { dialect: 'sqlite', multiRow: false }),
  [
    'CREATE TABLE "users" (',
    '  "id" INTEGER,',
    '  "name" TEXT,',
    '  "active" INTEGER,',
    '  "score" REAL,',
    '  "tags" TEXT,',
    '  "note" TEXT',
    ');',
    '',
    'INSERT INTO "users" ("id", "name", "active", "score", "tags", "note") VALUES (1, \'O\'\'Brien\', 1, 1.5, \'["a","b"]\', NULL);',
    'INSERT INTO "users" ("id", "name", "active", "score", "tags", "note") VALUES (2, \'Ada\', 0, 2, \'[]\', NULL);',
  ].join('\n')
);
eq(
  'json to sql: SQL Server, schema-qualified name, no CREATE TABLE',
  jsonSql(USERS, { dialect: 'mssql', table: 'dbo.users', createTable: false, multiRow: false }),
  [
    "INSERT INTO [dbo].[users] ([id], [name], [active], [score], [tags], [note]) VALUES (1, N'O''Brien', 1, 1.5, N'[\"a\",\"b\"]', NULL);",
    "INSERT INTO [dbo].[users] ([id], [name], [active], [score], [tags], [note]) VALUES (2, N'Ada', 0, 2, N'[]', NULL);",
  ].join('\n')
);
eq('json to sql: SQL Server types', jsonSql(USERS, { dialect: 'mssql' }).split('\n').slice(1, 7), ['  [id] INT,', '  [name] NVARCHAR(MAX),', '  [active] BIT,', '  [score] FLOAT,', '  [tags] NVARCHAR(MAX),', '  [note] NVARCHAR(MAX)']);
eq(
  'json to sql: a missing key is NULL and columns are in first-seen order',
  jsonSql('[{"a":1},{"b":"x","a":2}]', { createTable: false }),
  'INSERT INTO "users" ("a", "b") VALUES\n  (1, NULL),\n  (2, \'x\');'
);
eq(
  'json to sql: a column of mixed types is text, numbers quoted',
  jsonSql('[{"v":1},{"v":"x"},{"v":true},{"v":{"k":1}}]'),
  'CREATE TABLE "users" (\n  "v" TEXT\n);\n\nINSERT INTO "users" ("v") VALUES\n  (\'1\'),\n  (\'x\'),\n  (\'true\'),\n  (\'{"k":1}\');'
);
eq('json to sql: integers beyond 32 bits are BIGINT', jsonSql('[{"n":1},{"n":3000000000}]').split('\n')[1], '  "n" BIGINT');
eq('json to sql: the 32-bit edge is still INTEGER', jsonSql('[{"n":2147483647},{"n":-2147483648}]').split('\n')[1], '  "n" INTEGER');
eq('json to sql: integers and decimals together are floating point', jsonSql('[{"n":1},{"n":0.25}]').split('\n')[1], '  "n" DOUBLE PRECISION');
eq('json to sql: a quote inside a nested value is doubled', jsonSql('[{"o":{"k":"it\'s"}}]', { createTable: false }), 'INSERT INTO "users" ("o") VALUES\n  (\'{"k":"it\'\'s"}\');');
eq('json to sql: a quote in a column name', jsonSql('[{"a\\"b":1}]', { createTable: false }), 'INSERT INTO "users" ("a""b") VALUES\n  (1);');
eq('json to sql: one object is one row', jsonSql('{"id":7}', { createTable: false }), 'INSERT INTO "users" ("id") VALUES\n  (7);');
eq('json to sql: a "__proto__" key is an ordinary column', jsonSql('[{"__proto__":5,"constructor":"c"},{}]', { createTable: false }), 'INSERT INTO "users" ("__proto__", "constructor") VALUES\n  (5, \'c\'),\n  (NULL, NULL);');
{
  const many = JSON.stringify(Array.from({ length: 2500 }, (_, i) => ({ i })));
  const statements = jsonSql(many, { createTable: false }).split('\n\n');
  eq('json to sql: 2,500 rows are written in batches of 1,000', statements.map((s) => s.split('\n').length - 1), [1000, 1000, 500]);
  eq('json to sql: every batch ends with a semicolon', statements.every((s) => s.startsWith('INSERT INTO "users" ("i") VALUES\n') && s.endsWith(');')), true);
}
throws('json to sql: an array of numbers is refused', () => jsonSql('[1]'), /Item 1 is a number/);
throws('json to sql: a nested array item is refused', () => jsonSql('[{"a":1},[2]]'), /Item 2 is an array/);
throws('json to sql: null item', () => jsonSql('[null]'), /Item 1 is null/);
throws('json to sql: an empty array has no columns', () => jsonSql('[]'), /no keys/);
throws('json to sql: objects without keys have no columns', () => jsonSql('[{},{}]'), /no keys/);
throws('json to sql: invalid JSON', () => jsonSql('[{"a":1},]'), /./);
throws('json to sql: empty table name', () => jsonSql(USERS, { table: '  ' }), /table name/);
throws('json to sql: empty part in a table name', () => jsonSql(USERS, { table: 'a..b' }), /table name/);

/* ---- CSV to SQL ---------------------------------------------------------- */

const csvSql = (csv, o = {}, infer = true) => Q.toSql(Q.tableFromCsv(csv, infer), { table: 't', dialect: 'postgres', createTable: true, multiRow: true, ...o });
const PEOPLE = 'id,name,price,active,zip\n1,"Smith, John",9.50,true,01234\n2,O\'Brien,12,FALSE,90210\n3,,,,\n';

eq(
  'csv to sql: types are inferred per column; empty cells are NULL',
  csvSql(PEOPLE),
  [
    'CREATE TABLE "t" (',
    '  "id" INTEGER,',
    '  "name" TEXT,',
    '  "price" DOUBLE PRECISION,',
    '  "active" BOOLEAN,',
    '  "zip" TEXT',
    ');',
    '',
    'INSERT INTO "t" ("id", "name", "price", "active", "zip") VALUES',
    "  (1, 'Smith, John', 9.5, TRUE, '01234'),",
    "  (2, 'O''Brien', 12, FALSE, '90210'),",
    '  (3, NULL, NULL, NULL, NULL);',
  ].join('\n')
);
eq(
  'csv to sql: without inference every column is text and cells are written as they are',
  csvSql(PEOPLE, { createTable: false, multiRow: false }, false).split('\n')[0],
  "INSERT INTO \"t\" (\"id\", \"name\", \"price\", \"active\", \"zip\") VALUES ('1', 'Smith, John', '9.50', 'true', '01234');"
);
eq('csv to sql: without inference the types are all TEXT', csvSql(PEOPLE, {}, false).split('\n').slice(1, 6), ['  "id" TEXT,', '  "name" TEXT,', '  "price" TEXT,', '  "active" TEXT,', '  "zip" TEXT']);
eq('csv to sql: semicolons are detected', Q.tableFromCsv('a;b\n1;x'), { columns: ['a', 'b'], rows: [[1, 'x']] });
eq('csv to sql: tabs are detected', Q.tableFromCsv('a\tb\n1\tx'), { columns: ['a', 'b'], rows: [[1, 'x']] });
eq('csv to sql: quoted fields with a line break and doubled quotes', Q.tableFromCsv('a,b\n"line1\nline2","say ""hi"""'), { columns: ['a', 'b'], rows: [['line1\nline2', 'say "hi"']] });
eq('csv to sql: blank and repeated headers get names', Q.tableFromCsv('id,,id, id \n1,2,3,4').columns, ['id', 'column_2', 'id_2', 'id_3']);
eq('csv to sql: a short row is padded with NULL', Q.tableFromCsv('a,b,c\n1,2').rows, [[1, 2, null]]);
eq('csv to sql: a 20-digit number stays text so no digit changes', Q.tableFromCsv('n\n12345678901234567890').rows, [['12345678901234567890']]);
eq('csv to sql: one text cell keeps the whole column text', Q.tableFromCsv('n\n1\nn/a\n3').rows, [['1'], ['n/a'], ['3']]);
eq('csv to sql: negative numbers and decimals', Q.tableFromCsv('n\n-1\n0.5\n10').rows, [[-1], [0.5], [10]]);
eq('csv to sql: exponents and plus signs are not treated as numbers', Q.tableFromCsv('n\n1e5\n+2').rows, [['1e5'], ['+2']]);
eq('csv to sql: spaces around numbers are ignored', Q.tableFromCsv('a, b\n1, 2\n3, 4'), { columns: ['a', 'b'], rows: [[1, 2], [3, 4]] });
eq('csv to sql: CRLF line ends and a BOM', Q.tableFromCsv('\ufeffa,b\r\n1,x\r\n'), { columns: ['a', 'b'], rows: [[1, 'x']] });
eq('csv to sql: header only gives CREATE TABLE alone', csvSql('a,b\n'), 'CREATE TABLE "t" (\n  "a" TEXT,\n  "b" TEXT\n);');
throws('csv to sql: header only and no CREATE TABLE', () => csvSql('a,b\n', { createTable: false }), /no rows/);
throws('csv to sql: an unclosed quote names the row', () => Q.tableFromCsv('a,b\n1,"x'), /Row 2 .*never closed/);

/* ---- CSV to TSV ---------------------------------------------------------- */

const C = await loadPage('src/pages/Converters/CsvToTsv.tsx', ['redelimit', 'detect'], "import Papa from 'papaparse';\nimport { parseDelimited } from './csvTable';");
const toTsv = (csv, from = '') => C.redelimit(csv, from, '\t');
const toCsvText = (tsv, to = ',') => C.redelimit(tsv, '\t', to);

eq('csv to tsv: plain fields', toTsv('a,b,c\n1,2,3'), 'a\tb\tc\n1\t2\t3');
eq('csv to tsv: a comma no longer needs quotes', toTsv('a,"b,c",d'), 'a\tb,c\td');
eq('csv to tsv: a doubled quote stays quoted', toTsv('"say ""hi""",x'), '"say ""hi"""\tx');
eq('csv to tsv: a tab inside a field is quoted', toTsv('"a\tb",c', ','), '"a\tb"\tc');
eq('csv to tsv: a line break inside a field is quoted', toTsv('"l1\nl2",x\ny,z'), '"l1\nl2"\tx\ny\tz');
eq('csv to tsv: CRLF and a final newline', toTsv('a,b\r\n1,2\r\n'), 'a\tb\n1\t2');
eq('csv to tsv: a blank line is kept', toTsv('a,b\n\n1,2'), 'a\tb\n\n1\t2');
eq('csv to tsv: empty fields', toTsv('a,,c\n,,'), 'a\t\tc\n\t\t');
eq('csv to tsv: semicolons, detected', toTsv('a;b\n1;2'), 'a\tb\n1\t2');
eq('csv to tsv: semicolons, chosen; commas are then data', toTsv('a;b,c', ';'), 'a\tb,c');
eq('csv to tsv: nothing in, nothing out', toTsv(''), '');
eq('tsv to csv: plain fields', toCsvText('a\tb\n1\t2'), 'a,b\n1,2');
eq('tsv to csv: a comma now needs quotes', toCsvText('a\tb,c'), 'a,"b,c"');
eq('tsv to csv: a quote in a field is doubled and wrapped', toCsvText('a\td "q" e'), 'a,"d ""q"" e"');
eq('tsv to csv: a quoted tab is unwrapped', toCsvText('"a\tb"\tc'), 'a\tb,c');
eq('tsv to csv: semicolon output quotes semicolons, not commas', toCsvText('a;b\tc,d', ';'), '"a;b";c,d');
eq('round trip: csv to tsv to csv', toCsvText(toTsv('id,note\n1,"a, ""b""\tc\nd"')), 'id,note\n1,"a, ""b""\tc\nd"');
throws('csv to tsv: an unclosed quote is an error', () => toTsv('a,"b'), /never closed/);
eq('detect: a tab in the first line is TSV', C.detect('a\tb\n1,2'), 1);
eq('detect: otherwise CSV', C.detect('a,b\n1\t2'), 0);

/* ---- CSV Viewer ---------------------------------------------------------- */

const V = await loadPage('src/pages/Converters/CsvViewer.tsx', ['compareCells', 'sortRows', 'filterRows', 'toCsv'], "import Papa from 'papaparse';");
const sign = (n) => Math.sign(n);

eq('compare: numbers by value, not as text', sign(V.compareCells('2', '10')), -1);
eq('compare: decimals', sign(V.compareCells('10', '9.5')), 1);
eq('compare: negatives', sign(V.compareCells('-5', '3')), -1);
eq('compare: equal numbers written differently', V.compareCells('1.0', '1'), 0);
eq('compare: text in natural order', sign(V.compareCells('file2', 'file10')), -1);
eq('compare: case is ignored', sign(V.compareCells('apple', 'Banana')), -1);
eq('compare: numbers before text', [sign(V.compareCells('5', 'abc')), sign(V.compareCells('abc', '5'))], [-1, 1]);
const SCORES = [['b', '10'], ['a', '9'], ['c', ''], ['d', '-1'], ['e', '9']];
eq('sort: ascending, empty last, ties in file order', V.sortRows(SCORES, 1, false).map((r) => r[0]), ['d', 'a', 'e', 'b', 'c']);
eq('sort: descending, empty still last, ties in file order', V.sortRows(SCORES, 1, true).map((r) => r[0]), ['b', 'a', 'e', 'd', 'c']);
eq('sort: by a text column', V.sortRows(SCORES, 0, true).map((r) => r[0]), ['e', 'd', 'c', 'b', 'a']);
eq('sort: the input is not reordered', SCORES.map((r) => r[0]), ['b', 'a', 'c', 'd', 'e']);
const PETS = [['Ada', 'cat'], ['Grace', 'Dog'], ['Linus', 'catfish']];
eq('filter: any column, case ignored', V.filterRows(PETS, ' CAT ').map((r) => r[0]), ['Ada', 'Linus']);
eq('filter: second example', V.filterRows(PETS, 'gra').map((r) => r[0]), ['Grace']);
eq('filter: no match', V.filterRows(PETS, 'zebra'), []);
eq('filter: empty text keeps every row', V.filterRows(PETS, '  ').length, 3);
eq('export: fields are quoted where needed', V.toCsv(['name', 'note'], [['Ada', 'a, b'], ['Grace', 'say "hi"'], ['Linus', 'l1\nl2']]), 'name,note\nAda,"a, b"\nGrace,"say ""hi"""\nLinus,"l1\nl2"');
eq('export: without a header row', V.toCsv(null, [['1', '2']]), '1,2');
eq('table: header row and ragged rows', T.toTable([['a', 'b', 'c'], ['1'], ['1', '2', '3']]), { columns: ['a', 'b', 'c'], rows: [['1', '', ''], ['1', '2', '3']] });
eq('table: a data row wider than the header adds a named column', T.toTable([['a'], ['1', '2']]), { columns: ['a', 'column_2'], rows: [['1', '2']] });
eq('table: no header row', T.toTable([['1', '2'], ['3', '4']], false), { columns: ['column_1', 'column_2'], rows: [['1', '2'], ['3', '4']] });
eq('table: nothing at all', T.toTable([]), { columns: [], rows: [] });
eq('parse: delimiter is reported', T.parseDelimited('a|b\n1|2').delimiter, '|');
eq('parse: blank lines are skipped by default', T.parseDelimited('a,b\n\n1,2\n').rows, [['a', 'b'], ['1', '2']]);
throws('parse: a stray quote names the row', () => T.parseDelimited('a,b\n"x"y,2'), /Row 2 .*stray double quote/);

/* ---- JSON Viewer --------------------------------------------------------- */

const J = await loadPage('src/pages/Converters/JsonViewer.tsx', ['childPath', 'visibleRows']);
eq('path: plain name', J.childPath('$', 'name'), '$.name');
eq('path: index', J.childPath('$.a', 0), '$.a[0]');
eq('path: a name with a space is bracketed', J.childPath('$', 'first name'), "$['first name']");
eq('path: a name with a dot is bracketed', J.childPath('$', 'a.b'), "$['a.b']");
eq('path: a quote and a backslash are escaped', J.childPath('$', "it's a\\b"), "$['it\\'s a\\\\b']");
eq('path: a number-like key is not an index', J.childPath('$', '0'), "$['0']");
eq('path: an empty key', J.childPath('$', ''), "$['']");
eq('path: $ and _ are allowed in plain names', J.childPath('$', '$ref_1'), '$.$ref_1');

const DOC = { a: { b: { c: 1 } }, d: [1, 'Two'], 'e f': null };
const view = (o = {}, doc = DOC) => J.visibleRows(doc, { query: '', mode: 'auto', overrides: new Map(), limit: 1000, ...o });
const paths = (r) => r.rows.map((row) => row.path);
eq('tree: the top two levels open at first', paths(view()), ['$', '$.a', '$.a.b', '$.d', '$.d[0]', '$.d[1]', "$['e f']"]);
eq('tree: open flags (null for values)', view().rows.map((r) => r.open), [true, true, false, true, null, null, null]);
eq('tree: depths', view().rows.map((r) => r.depth), [0, 1, 2, 1, 2, 2, 1]);
eq('tree: labels are keys and indexes', view().rows.map((r) => r.label), ['$', 'a', 'b', 'd', 0, 1, 'e f']);
eq('tree: expand all', paths(view({ mode: 'all' })), ['$', '$.a', '$.a.b', '$.a.b.c', '$.d', '$.d[0]', '$.d[1]', "$['e f']"]);
eq('tree: collapse all', paths(view({ mode: 'none' })), ['$']);
eq('tree: one node closed by hand', paths(view({ overrides: new Map([['$.a', false]]) })), ['$', '$.a', '$.d', '$.d[0]', '$.d[1]', "$['e f']"]);
eq('tree: one node opened by hand', paths(view({ overrides: new Map([['$.a.b', true]]) })), ['$', '$.a', '$.a.b', '$.a.b.c', '$.d', '$.d[0]', '$.d[1]', "$['e f']"]);
eq('tree: opened by hand after collapse all', paths(view({ mode: 'none', overrides: new Map([['$', true]]) })), ['$', '$.a', '$.d', "$['e f']"]);
eq('tree: a bare value is one row', paths(view({}, 42)), ['$']);
{
  const big = view({ limit: 100 }, Array.from({ length: 5000 }, (_, i) => i));
  eq('tree: the row limit is kept and more is reported', [big.rows.length, big.more], [100, true]);
  eq('tree: under the limit, nothing more', view().more, false);
  const huge = Array.from({ length: 300000 }, (_, i) => ({ id: i, tags: ['x', 'y'] }));
  const started = Date.now();
  const first = J.visibleRows(huge, { query: '', mode: 'all', overrides: new Map(), limit: 1000 });
  eq('tree: expand all on 300,000 objects lists only the limit', [first.rows.length, first.more], [1000, true]);
  eq('tree: and does it without walking the document (under 200 ms)', Date.now() - started < 200, true);
  const found = J.visibleRows(huge, { query: '299999', mode: 'auto', overrides: new Map(), limit: 1000 });
  eq('tree: search reaches the last item of a large document', [paths(found), found.matches], [['$', '$[299999]', '$[299999].id'], 1]);
}
eq('search: a key deep in the tree, with its ancestors', [paths(view({ query: 'c' })), view({ query: 'c' }).matches], [['$', '$.a', '$.a.b', '$.a.b.c'], 1]);
eq('search: a value, case ignored', paths(view({ query: 'TWO' })), ['$', '$.d', '$.d[1]']);
eq('search: a number value', paths(view({ query: '1' })), ['$', '$.a', '$.a.b', '$.a.b.c', '$.d', '$.d[0]']);
eq('search: null is searchable as text', paths(view({ query: 'null' })), ['$', "$['e f']"]);
eq('search: array indexes are not searched', view({ query: '0' }).matches, 0);
eq('search: a matching parent key is listed closed', [paths(view({ query: 'a' })), view({ query: 'a' }).rows[1].open], [['$', '$.a'], false]);
eq('search: and can be opened by hand to list everything under it', paths(view({ query: 'a', overrides: new Map([['$.a', true]]) })), ['$', '$.a', '$.a.b']);
eq('search: closing a node by hand hides its matches but still counts them', [paths(view({ query: 'c', overrides: new Map([['$.a', false]]) })), view({ query: 'c', overrides: new Map([['$.a', false]]) }).matches], [['$', '$.a'], 1]);
eq('search: no match lists nothing', [view({ query: 'zebra' }).rows, view({ query: 'zebra' }).matches], [[], 0]);
eq('search: matches beyond the limit are still counted', (() => { const r = view({ query: 'x', limit: 3 }, { list: ['x1', 'x2', 'x3', 'x4', 'x5'] }); return [r.rows.length, r.more, r.matches]; })(), [3, true, 5]);

console.log(bad ? `${bad} of ${total} FAILED` : `all ${total} data tool checks pass`);
process.exit(bad ? 1 : 0);
