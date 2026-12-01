// Runs the pure functions behind the Zod, Java, Swift and PHP generators, the
// TOML and .env converters and the JSON Schema generator and validator in
// node: `node scripts/check-datagen.mjs`. Page files are sliced before their
// `export default` so no React is needed (same loader as check-codegen.mjs).
import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Validator } from '@cfworker/json-schema';

const OUT = resolve('node_modules/.cache/check-datagen');
const built = new Map();

/** Transpiles `src/<rel>` (and the project files it imports) to OUT and returns the output path. */
function build(rel, exports = []) {
  const file = resolve('src', rel);
  if (built.has(file)) return built.get(file);
  const out = resolve(OUT, rel.replace(/\.tsx?$/, '.js'));
  built.set(file, out);
  let src = readFileSync(file, 'utf8');
  if (rel.endsWith('.tsx')) {
    src = src.slice(0, src.indexOf('export default function')).replace(/^import .*(?:'react'|\/ui'|\/components\/|\/hooks\/).*\n/gm, '');
    src += `\nexport { ${exports.join(', ')} };\n`;
  }
  src = src.replace(/from '(\.[^']+)'/g, (_, spec) => {
    const target = resolve(dirname(file), spec);
    const relTarget = target.slice(resolve('src').length + 1);
    const ext = ['.ts', '.tsx'].find((e) => {
      try {
        readFileSync(target + e);
        return true;
      } catch {
        return false;
      }
    });
    return `from '${pathToFileURL(build(relTarget + ext)).href}'`;
  });
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.Preserve } }).outputText;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, js);
  return out;
}

const load = (rel, exports) => import(pathToFileURL(build(rel, exports)).href);

let bad = 0;
let count = 0;
/** Strings must match exactly; anything else is compared by value, ignoring key order. */
const check = (name, got, want) => {
  count++;
  if (typeof want === 'string' ? got === want : isDeepStrictEqual(got, want)) return;
  bad++;
  const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  console.log(`FAIL ${name}\n  got\n${show(got)}\n  want\n${show(want)}`);
};
/** The message of the error `fn` throws, or a marker when it does not throw. */
const thrown = (fn) => {
  try {
    fn();
    return '(no error)';
  } catch (e) {
    return e.message;
  }
};

const { inferSchema, parseJsonSample } = await load('utils/jsonSchema.ts');
const { emitZod } = await load('pages/Converters/JsonZodConverter.tsx', ['emitZod']);
const { emitJava } = await load('pages/Converters/JsonJavaConverter.tsx', ['emitJava']);
const { emitSwift } = await load('pages/Converters/JsonSwiftConverter.tsx', ['emitSwift']);
const { emitPhp } = await load('pages/Converters/JsonPhpConverter.tsx', ['emitPhp']);
const { tomlToJson, jsonToToml } = await load('pages/Converters/TomlJsonConverter.tsx', ['tomlToJson', 'jsonToToml']);
const { parseEnv, envToJson, jsonToEnv } = await load('pages/Converters/EnvJsonConverter.tsx', ['parseEnv', 'envToJson', 'jsonToEnv']);
const { generateSchema } = await load('pages/Converters/JsonSchemaGenerator.tsx', ['generateSchema']);
const { validateDocument, draftOf } = await load('pages/Converters/JsonSchemaValidator.tsx', ['validateDocument', 'draftOf']);

const schema = (json) => inferSchema(parseJsonSample(json), 'Root');
const ZOD = "import { z } from 'zod';\n\n";
const PHP = '<?php\n\ndeclare(strict_types=1);\n\n';
/** The Swift structs alone; `helper` says whether the JSONValue enum followed them. */
const swift = (s) => {
  const [structs, helper] = emitSwift(s).split('\n\nenum JSONValue: Codable {\n');
  return { structs, helper: helper !== undefined && helper.includes('case object([String: JSONValue])') && helper.endsWith('}\n}') };
};

/* ==== JSON → types ========================================================= */

/* ---- 1. flat object: string, int, float, bool, and a key that is only null */
const flat = schema('{"id": 1, "name": "Ada", "score": 9.5, "active": true, "note": null}');

check(
  'zod flat',
  emitZod(flat),
  ZOD + 'export const RootSchema = z.object({\n  id: z.number().int(),\n  name: z.string(),\n  score: z.number(),\n  active: z.boolean(),\n  note: z.unknown(),\n});\nexport type Root = z.infer<typeof RootSchema>;'
);
check('java flat', emitJava(flat, 'Root'), 'public record Root(\n    long id,\n    String name,\n    double score,\n    boolean active,\n    Object note\n) {}');
check('swift flat', swift(flat), {
  structs: 'struct Root: Codable {\n    let id: Int\n    let name: String\n    let score: Double\n    let active: Bool\n    let note: JSONValue?\n}',
  helper: true,
});
check(
  'php flat',
  emitPhp(flat),
  PHP + 'class Root\n{\n    public function __construct(\n        public int $id,\n        public string $name,\n        public float $score,\n        public bool $active,\n        public mixed $note,\n    ) {\n    }\n}\n'
);

/* ---- 2. array of objects: a key missing from one item, a null in another -- */
const nested = schema('{"userId": 7, "items": [{"id": 1, "label": "a", "price": 2.5, "qty": 1}, {"id": 2, "price": 3, "qty": null}]}');

check(
  'zod nested',
  emitZod(nested),
  ZOD +
    'export const RootItemSchema = z.object({\n  id: z.number().int(),\n  label: z.string().optional(),\n  price: z.number(),\n  qty: z.number().int().nullable(),\n});\nexport type RootItem = z.infer<typeof RootItemSchema>;\n\n' +
    'export const RootSchema = z.object({\n  userId: z.number().int(),\n  items: z.array(RootItemSchema),\n});\nexport type Root = z.infer<typeof RootSchema>;'
);
check(
  'java nested',
  emitJava(nested, 'Root'),
  ['import java.util.List;', 'record RootItem(\n    long id,\n    String label,\n    double price,\n    Long qty\n) {}', 'public record Root(\n    long userId,\n    List<RootItem> items\n) {}'].join('\n\n')
);
check('swift nested', emitSwift(nested), 'struct RootItem: Codable {\n    let id: Int\n    let label: String?\n    let price: Double\n    let qty: Int?\n}\n\nstruct Root: Codable {\n    let userId: Int\n    let items: [RootItem]\n}');
check(
  'php nested (optional parameter moved last)',
  emitPhp(nested),
  PHP +
    'class RootItem\n{\n    public function __construct(\n        public int $id,\n        public float $price,\n        public ?int $qty,\n        public ?string $label = null,\n    ) {\n    }\n}\n\n' +
    'class Root\n{\n    /**\n     * @param list<RootItem> $items\n     */\n    public function __construct(\n        public int $userId,\n        public array $items,\n    ) {\n    }\n}\n'
);

/* ---- 3. mixed array, empty array, nested arrays, nullable items ----------- */
const mixed = schema('{"values": [1, "two", 3], "empty": [], "grid": [[1, 2], [3.5]], "maybe": ["x", null]}');

check(
  'zod mixed',
  emitZod(mixed),
  ZOD +
    'export const RootSchema = z.object({\n  values: z.array(z.union([z.number().int(), z.string()])),\n  empty: z.array(z.unknown()),\n  grid: z.array(z.array(z.number())),\n  maybe: z.array(z.string().nullable()),\n});\nexport type Root = z.infer<typeof RootSchema>;'
);
check('java mixed', emitJava(mixed, 'Root'), 'import java.util.List;\n\npublic record Root(\n    List<Object> values,\n    List<Object> empty,\n    List<List<Double>> grid,\n    List<String> maybe\n) {}');
check('swift mixed', swift(mixed), { structs: 'struct Root: Codable {\n    let values: [JSONValue]\n    let empty: [JSONValue]\n    let grid: [[Double]]\n    let maybe: [String?]\n}', helper: true });
check(
  'php mixed',
  emitPhp(mixed),
  PHP +
    'class Root\n{\n    /**\n     * @param list<int|string> $values\n     * @param list<mixed> $empty\n     * @param list<list<float>> $grid\n     * @param list<?string> $maybe\n     */\n' +
    '    public function __construct(\n        public array $values,\n        public array $empty,\n        public array $grid,\n        public array $maybe,\n    ) {\n    }\n}\n'
);

/* ---- 4. non-identifier keys, a digit first, reserved words, two keys that
        camelCase to the same name, and an empty object ---------------------- */
const names = schema('{"first-name": "A", "first_name": "B", "2fa": true, "class": "x", "this": 1, "init": 2, "meta": {}}');

check(
  'zod names',
  emitZod(names),
  ZOD +
    'export const RootMetaSchema = z.object({});\nexport type RootMeta = z.infer<typeof RootMetaSchema>;\n\n' +
    'export const RootSchema = z.object({\n  "first-name": z.string(),\n  first_name: z.string(),\n  "2fa": z.boolean(),\n  class: z.string(),\n  this: z.number().int(),\n  init: z.number().int(),\n  meta: RootMetaSchema,\n});\nexport type Root = z.infer<typeof RootSchema>;'
);
check(
  'java names',
  emitJava(names, 'Root'),
  [
    'import com.fasterxml.jackson.annotation.JsonProperty;',
    'record RootMeta() {}',
    'public record Root(\n    @JsonProperty("first-name") String firstName,\n    @JsonProperty("first_name") String firstName2,\n    @JsonProperty("2fa") boolean _2fa,\n    @JsonProperty("class") String class_,\n    @JsonProperty("this") long this_,\n    long init,\n    RootMeta meta\n) {}',
  ].join('\n\n')
);
check(
  'swift names',
  emitSwift(names),
  'struct RootMeta: Codable {}\n\n' +
    'struct Root: Codable {\n    let firstName: String\n    let firstName2: String\n    let _2fa: Bool\n    let `class`: String\n    let this: Int\n    let `init`: Int\n    let meta: RootMeta\n\n' +
    '    enum CodingKeys: String, CodingKey {\n        case firstName = "first-name"\n        case firstName2 = "first_name"\n        case _2fa = "2fa"\n        case `class`\n        case this\n        case `init`\n        case meta\n    }\n}'
);
check(
  'php names',
  emitPhp(names),
  PHP +
    'class RootMeta\n{\n}\n\n' +
    'class Root\n{\n    /**\n     * @param string $firstName JSON key "first-name"\n     * @param bool $_2fa JSON key "2fa"\n     * @param int $this_ JSON key "this"\n     */\n' +
    '    public function __construct(\n        public string $firstName,\n        public string $first_name,\n        public bool $_2fa,\n        public string $class,\n        public int $this_,\n        public int $init,\n        public RootMeta $meta,\n    ) {\n    }\n}\n'
);

/* ---- 5. two `address` objects under different parents keep their own shape */
const collide = schema('{"user": {"address": {"city": "X"}}, "company": {"address": {"zip": 1}}}');

check(
  'zod nested name collision',
  emitZod(collide),
  ZOD +
    [
      ['RootUserAddress', '  city: z.string(),'],
      ['RootUser', '  address: RootUserAddressSchema,'],
      ['RootCompanyAddress', '  zip: z.number().int(),'],
      ['RootCompany', '  address: RootCompanyAddressSchema,'],
      ['Root', '  user: RootUserSchema,\n  company: RootCompanySchema,'],
    ]
      .map(([n, body]) => `export const ${n}Schema = z.object({\n${body}\n});\nexport type ${n} = z.infer<typeof ${n}Schema>;`)
      .join('\n\n')
);
check(
  'java nested name collision',
  emitJava(collide, 'Root'),
  ['record RootUserAddress(\n    String city\n) {}', 'record RootUser(\n    RootUserAddress address\n) {}', 'record RootCompanyAddress(\n    long zip\n) {}', 'record RootCompany(\n    RootCompanyAddress address\n) {}', 'public record Root(\n    RootUser user,\n    RootCompany company\n) {}'].join('\n\n')
);
check(
  'swift nested name collision',
  emitSwift(collide),
  ['struct RootUserAddress: Codable {\n    let city: String\n}', 'struct RootUser: Codable {\n    let address: RootUserAddress\n}', 'struct RootCompanyAddress: Codable {\n    let zip: Int\n}', 'struct RootCompany: Codable {\n    let address: RootCompanyAddress\n}', 'struct Root: Codable {\n    let user: RootUser\n    let company: RootCompany\n}'].join('\n\n')
);
const phpClass = (name, ...params) => `class ${name}\n{\n    public function __construct(\n${params.map((p) => `        public ${p},\n`).join('')}    ) {\n    }\n}`;
check(
  'php nested name collision',
  emitPhp(collide),
  PHP + [phpClass('RootUserAddress', 'string $city'), phpClass('RootUser', 'RootUserAddress $address'), phpClass('RootCompanyAddress', 'int $zip'), phpClass('RootCompany', 'RootCompanyAddress $address'), phpClass('Root', 'RootUser $user', 'RootCompany $company')].join('\n\n') + '\n'
);

/* ---- 6. integers above 2^53: Zod 4's .int() would reject them; the 64-bit
        integer types of the other three hold them --------------------------- */
const big = schema('{"id": 9007199254740993, "ids": [1, 12345678901234567890], "small": 9007199254740991}');

check('zod big integers', emitZod(big), ZOD + 'export const RootSchema = z.object({\n  id: z.number(),\n  ids: z.array(z.number()),\n  small: z.number().int(),\n});\nexport type Root = z.infer<typeof RootSchema>;');
check('java big integers', emitJava(big, 'Root'), 'import java.util.List;\n\npublic record Root(\n    long id,\n    List<Long> ids,\n    long small\n) {}');
check('swift big integers', emitSwift(big), 'struct Root: Codable {\n    let id: Int\n    let ids: [Int]\n    let small: Int\n}');
check('php big integers', emitPhp(big), PHP + 'class Root\n{\n    /**\n     * @param list<int> $ids\n     */\n    public function __construct(\n        public int $id,\n        public array $ids,\n        public int $small,\n    ) {\n    }\n}\n');

/* ---- 7. dates: only forms Zod's validators accept are refined ------------- */
const dates = schema(
  '{"d": "2024-01-31", "t": "2024-01-31T10:00:00Z", "o": "2024-01-31T10:00:00.5+05:30", "loose": "2024-01-31 10:00", "some": ["2024-01-31T10:00:00Z", "2024-01-31 10:00:00"], "when": ["2024-01-31T10:00:00Z", null]}'
);

check(
  'zod dates',
  emitZod(dates),
  ZOD +
    'export const RootSchema = z.object({\n  d: z.string().date(),\n  t: z.string().datetime({ offset: true }),\n  o: z.string().datetime({ offset: true }),\n  loose: z.string(),\n  some: z.array(z.string()),\n  when: z.array(z.string().datetime({ offset: true }).nullable()),\n});\nexport type Root = z.infer<typeof RootSchema>;'
);
check('java dates stay strings', emitJava(dates, 'Root'), 'import java.util.List;\n\npublic record Root(\n    String d,\n    String t,\n    String o,\n    String loose,\n    List<String> some,\n    List<String> when\n) {}');

/* ---- 8. root array; a key both missing and null; a renamed root ----------- */
const rootArray = schema('[{"a": 1, "b": null}, {"a": 2}]');

check('zod root array', emitZod(rootArray), ZOD + 'export const RootSchema = z.object({\n  a: z.number().int(),\n  b: z.unknown().optional(),\n});\nexport type Root = z.infer<typeof RootSchema>;');
check('java root array', emitJava(rootArray, 'Root'), 'public record Root(\n    long a,\n    Object b\n) {}');
check('swift root array', swift(rootArray), { structs: 'struct Root: Codable {\n    let a: Int\n    let b: JSONValue?\n}', helper: true });
check('php root array', emitPhp(rootArray), PHP + 'class Root\n{\n    public function __construct(\n        public int $a,\n        public mixed $b = null,\n    ) {\n    }\n}\n');

const nullish = schema('[{"a": "x"}, {"a": null}, {}]');
check('zod nullish', emitZod(nullish), ZOD + 'export const RootSchema = z.object({\n  a: z.string().nullish(),\n});\nexport type Root = z.infer<typeof RootSchema>;');
check('php nullable and optional', emitPhp(nullish), PHP + 'class Root\n{\n    public function __construct(\n        public ?string $a = null,\n    ) {\n    }\n}\n');

const renamed = inferSchema(parseJsonSample('{"owner": {"id": 1}}'), 'Account');
check('java public root follows the root name', emitJava(renamed, 'Account'), 'record AccountOwner(\n    long id\n) {}\n\npublic record Account(\n    AccountOwner owner\n) {}');

/* ==== TOML ⇄ JSON ========================================================== */

const TOML = `title = "TOML"
when = 1979-05-27T07:32:00-08:00
day = 1979-05-27
at = 07:32:00
local = 1979-05-27T07:32:00
point = { x = 1, y = 2.5 }
ports = [8001, 8002]

[owner]
name = "Tom"

[[fruit]]
name = "apple"

[fruit.physical]
color = "red"

[[fruit.variety]]
name = "red delicious"

[[fruit]]
name = "banana"
`;
const tomlDoc = {
  title: 'TOML',
  when: '1979-05-27T07:32:00.000-08:00',
  day: '1979-05-27',
  at: '07:32:00.000',
  local: '1979-05-27T07:32:00.000',
  point: { x: 1, y: 2.5 },
  ports: [8001, 8002],
  owner: { name: 'Tom' },
  fruit: [{ name: 'apple', physical: { color: 'red' }, variety: [{ name: 'red delicious' }] }, { name: 'banana' }],
};
const tomlJson = tomlToJson(TOML);
check('toml → json: dates, inline table, arrays of tables', JSON.parse(tomlJson), tomlDoc);
check('toml → json is indented by two spaces', tomlJson.split('\n').slice(0, 2).join('\n'), '{\n  "title": "TOML",');

const TABLES = '\n[point]\nx = 1\ny = 2.5\n\n[owner]\nname = "Tom"\n\n[[fruit]]\nname = "apple"\n\n[fruit.physical]\ncolor = "red"\n\n[[fruit.variety]]\nname = "red delicious"\n\n[[fruit]]\nname = "banana"\n';
check(
  'json → toml: date strings stay strings by default',
  jsonToToml(tomlJson, false),
  'title = "TOML"\nwhen = "1979-05-27T07:32:00.000-08:00"\nday = "1979-05-27"\nat = "07:32:00.000"\nlocal = "1979-05-27T07:32:00.000"\nports = [ 8001, 8002 ]\n' + TABLES
);
const tomlAgain = jsonToToml(tomlJson, true);
check('json → toml: date strings as TOML dates', tomlAgain, 'title = "TOML"\nwhen = 1979-05-27T07:32:00.000-08:00\nday = 1979-05-27\nat = 07:32:00.000\nlocal = 1979-05-27T07:32:00.000\nports = [ 8001, 8002 ]\n' + TABLES);
check('toml → json → toml → json round trip', JSON.parse(tomlToJson(tomlAgain)), tomlDoc);
check('json → toml → json round trip (dates as strings)', JSON.parse(tomlToJson(jsonToToml(tomlJson, false))), tomlDoc);
check(
  'json → toml: only real dates are revived',
  jsonToToml('{"d": "2023-02-29", "t": "25:00:00", "leap": "2024-02-29", "spaced": "2024-02-29 10:00:00", "version": "1.2.3"}', true),
  'd = "2023-02-29"\nt = "25:00:00"\nleap = 2024-02-29\nspaced = 2024-02-29T10:00:00.000\nversion = "1.2.3"\n'
);
check('json → toml: mixed array stays inline', jsonToToml('{"a": [1, "x", {"b": true}], "e": [], "o": {}}', false), 'a = [ 1, "x", { b = true } ]\ne = []\n\n[o]\n');
check('json → toml: null is reported with its path', thrown(() => jsonToToml('{"a": null, "b": {"c": [1, null]}, "d": [{"e": null}], "f": null, "g": null}', false)), 'TOML has no null value. Found at a, b.c[1], d[0].e and 2 more. Remove the key or give it a value.');
check('json → toml: root must be an object', thrown(() => jsonToToml('[1, 2]', false)), 'A TOML document is a table, so the JSON root must be an object.');
check('toml → json: syntax error has a position', thrown(() => tomlToJson('a = 1\nb = [1, 2\n')), 'Line 3, column 1: expected comma or end of structure');
check('toml → json: inf and nan are reported', thrown(() => tomlToJson('x = inf\n[t]\ny = [1.0, nan]')), 'JSON has no inf or nan value. Found at x, t.y[1].');
check('toml → json: integer above 2^53 is refused, not rounded', thrown(() => tomlToJson('big = 9007199254740993')), 'Line 1, column 7: integer value cannot be represented losslessly');

/* ==== .env ⇄ JSON ========================================================== */

const ENV = `# comment
export API_URL=https://example.com/api?x=1#frag
  SPACED = padded value   # trailing comment
EMPTY=
EMPTY_COMMENT= # nothing
HASH=#notcomment
SINGLE='raw \\n $HOME # kept'
DOUBLE="line1\\nline2\\t\\"q\\" \\\\ \\$x # kept" # comment
MULTI="first
second"
MULTI_SINGLE='a
b'
DUP=1
DUP=2
a.b-c=1
`;
const envValues = {
  API_URL: 'https://example.com/api?x=1#frag',
  SPACED: 'padded value',
  EMPTY: '',
  EMPTY_COMMENT: '',
  HASH: '#notcomment',
  SINGLE: 'raw \\n $HOME # kept',
  DOUBLE: 'line1\nline2\t"q" \\ \\$x # kept',
  MULTI: 'first\nsecond',
  MULTI_SINGLE: 'a\nb',
  DUP: '2',
  'a.b-c': '1',
};
check('env: comments, export, quotes, escapes, multi-line, inline comments, empty, duplicates', parseEnv(ENV), { values: envValues, duplicates: ['DUP'] });
check('env: key order is first appearance', Object.keys(parseEnv(ENV).values).join(' '), Object.keys(envValues).join(' '));
check('env → json says which name repeated', envToJson(ENV).note, 'DUP is set more than once; the last value is used.');
check('env → json has no note without duplicates', envToJson('A=1\n'), { out: '{\n  "A": "1"\n}', note: undefined });
check('env: CRLF line endings', parseEnv('A=1\r\nB="x\r\ny"\r\n').values, { A: '1', B: 'x\ny' });
check('env: no trailing newline, __proto__ is an ordinary name', JSON.stringify(parseEnv('__proto__=1\nZ=last').values), '{"__proto__":"1","Z":"last"}');
check('env: line without =', thrown(() => parseEnv('A=1\nnot a line\n')), 'Line 2: expected NAME=value.');
check('env: unclosed quote names its line', thrown(() => parseEnv('A=1\n\nB="open\nC=2\n')), 'Line 3: the double quote opened here is never closed.');
check('env: text after a closing quote', thrown(() => parseEnv("A='x' y\n")), 'Line 1: unexpected text after the closing quote.');

const envBack = jsonToEnv(envToJson(ENV).out);
check(
  'json → env quotes only when needed',
  envBack.out,
  "API_URL='https://example.com/api?x=1#frag'\nSPACED='padded value'\nEMPTY=\nEMPTY_COMMENT=\nHASH='#notcomment'\nSINGLE='raw \\n $HOME # kept'\nDOUBLE=\"line1\\nline2\\t\\\"q\\\" \\\\ \\\\$x # kept\"\nMULTI=\"first\\nsecond\"\nMULTI_SINGLE=\"a\\nb\"\nDUP=2\na.b-c=1\n"
);
check('env → json → env → json round trip', parseEnv(envBack.out).values, envValues);
check('json → env flattens with _ and says so', jsonToEnv('{"db": {"host": "h", "ports": [1, 2], "opts": {}}, "debug": true, "none": null, "n": 1.5, "msg": "it\'s", "e": []}'), {
  out: "db_host=h\ndb_ports_0=1\ndb_ports_1=2\ndb_opts='{}'\ndebug=true\nnone=\nn=1.5\nmsg=\"it's\"\ne='[]'\n",
  note: 'Nested keys were joined with "_", and array items numbered from 0.',
});
check('json → env: flat object has no note', jsonToEnv('{"A": "1"}'), { out: 'A=1\n', note: undefined });
check('json → env: flattened names must not collide', thrown(() => jsonToEnv('{"a_b": 1, "a": {"b": 2}}')), 'Two values flatten to the same name, a_b.');
check('json → env: unusable name', thrown(() => jsonToEnv('{"my key": 1}')), '"my key" cannot be a variable name. Use letters, digits, "_", "." and "-" only.');
check('json → env: root must be an object', thrown(() => jsonToEnv('[1]')), 'The JSON root must be an object of names and values.');

/* ==== JSON Schema generator ================================================ */

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';
const gen = (json, required = 'common', closed = false) => JSON.parse(generateSchema(json, { required, closed }));
const valid = (schemaObject, json) => new Validator(schemaObject, '2020-12', false).validate(JSON.parse(json)).valid;

const SAMPLE =
  '{"id": 1, "name": "Ada", "score": 9.5, "joined": "2024-01-31", "seen": "2024-01-31T10:00:00Z", "note": null, "tags": ["a", "b"], "items": [{"sku": "x", "qty": 1, "at": "2024-01-31"}, {"sku": "y", "qty": 1.5, "note": null, "at": "soon"}, {"sku": null}], "mixed": [1, "a", null, {"k": true}], "empty": [], "meta": {}, "big": 9007199254740993}';
const generated = gen(SAMPLE);
check('schema: types, required, merged items, formats, null unions', generated, {
  $schema: DRAFT,
  type: 'object',
  properties: {
    id: { type: 'integer' },
    name: { type: 'string' },
    score: { type: 'number' },
    joined: { type: 'string', format: 'date' },
    seen: { type: 'string', format: 'date-time' },
    note: { type: 'null' },
    tags: { type: 'array', items: { type: 'string' } },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { sku: { type: ['string', 'null'] }, qty: { type: 'number' }, at: { type: 'string' }, note: { type: 'null' } },
        required: ['sku'],
      },
    },
    mixed: { type: 'array', items: { type: ['object', 'string', 'integer', 'null'], properties: { k: { type: 'boolean' } }, required: ['k'] } },
    empty: { type: 'array' },
    meta: { type: 'object', properties: {} },
    big: { type: 'integer' },
  },
  required: ['id', 'name', 'score', 'joined', 'seen', 'note', 'tags', 'items', 'mixed', 'empty', 'meta', 'big'],
});
check('schema: exact text for a small sample', generateSchema('{"a": [1, null]}', { required: 'common', closed: true }), `{
  "$schema": "${DRAFT}",
  "type": "object",
  "properties": {
    "a": {
      "type": "array",
      "items": {
        "type": [
          "integer",
          "null"
        ]
      }
    }
  },
  "required": [
    "a"
  ],
  "additionalProperties": false
}`);
check('schema: the sample satisfies its own schema', valid(generated, SAMPLE), true);
check('schema: closed schema still accepts the sample', valid(gen(SAMPLE, 'common', true), SAMPLE), true);
check('schema: closed schema rejects an extra key', valid(gen('{"a": 1}', 'common', true), '{"a": 1, "b": 2}'), false);
check('schema: open schema accepts an extra key', valid(gen('{"a": 1}'), '{"a": 1, "b": 2}'), true);
check('schema: a missing required key is rejected', valid(generated, '{"id": 1}'), false);

const RAGGED = '[{"a": 1}, {"a": 2, "b": "x"}]';
check('schema: required in every object', gen(RAGGED).items.required, ['a']);
check('schema: all keys required, closed', gen(RAGGED, 'all', true), {
  $schema: DRAFT,
  type: 'array',
  items: { type: 'object', properties: { a: { type: 'integer' }, b: { type: 'string' } }, required: ['a', 'b'], additionalProperties: false },
});
check('schema: ragged sample satisfies "in every object"', valid(gen(RAGGED), RAGGED), true);
check('schema: ragged sample fails "all", as asked', valid(gen(RAGGED, 'all'), RAGGED), false);
check('schema: scalar root', gen('"2024-01-31"'), { $schema: DRAFT, type: 'string', format: 'date' });
check('schema: an impossible date gets no format', gen('["2024-02-30", "2024-13-01T00:00:00Z"]'), { $schema: DRAFT, type: 'array', items: { type: 'string' } });
check('schema: format survives null, not a second format', gen('{"a": ["2024-01-31", null], "b": ["2024-01-31", "2024-01-31T10:00:00Z"]}').properties, {
  a: { type: 'array', items: { type: ['string', 'null'], format: 'date' } },
  b: { type: 'array', items: { type: 'string' } },
});
for (const json of ['{"first-name": "A", "2fa": true, "class": "x", "meta": {}}', '{"user": {"address": {"city": "X"}}, "company": {"address": {"zip": 1}}}', '[]', 'null', '[[1, 2], [3.5], []]', '{"__proto__": {"a": 1}}']) {
  check(`schema: accepts its sample ${json}`, valid(gen(json, 'common', true), json), true);
}
check('schema: bad JSON throws a SyntaxError for the page to describe', thrown(() => generateSchema('{"a": ', { required: 'common', closed: false })) !== '(no error)', true);

/* ==== JSON Schema validator ================================================ */

const USER = {
  type: 'object',
  properties: {
    id: { type: 'integer', minimum: 1 },
    email: { type: 'string', format: 'email' },
    tags: { type: 'array', items: { type: 'string' }, uniqueItems: true },
    'first name': { type: 'string' },
    'a/b': { enum: ['x', 'y'] },
  },
  required: ['id', 'email'],
  additionalProperties: false,
};
check('validate: a passing document', validateDocument(USER, { id: 1, email: 'ada@example.com', tags: ['a', 'b'], 'first name': 'Ada', 'a/b': 'x' }), { draft: '2020-12', issues: [] });
check('validate: missing required property', validateDocument(USER, { id: 1 }).issues, [{ path: '(root)', keyword: 'required', message: 'Instance does not have required property "email".' }]);
check('validate: wrong type, with the parent error the validator also reports', validateDocument(USER, { id: 'one', email: 'ada@example.com' }).issues, [
  { path: '(root)', keyword: 'properties', message: 'Property "id" does not match schema.' },
  { path: '/id', keyword: 'type', message: 'Instance type "string" is invalid. Expected "integer".' },
]);
check('validate: format and minimum', validateDocument(USER, { id: 0, email: 'nope' }).issues, [
  { path: '(root)', keyword: 'properties', message: 'Property "id" does not match schema.' },
  { path: '/id', keyword: 'minimum', message: '0 is less than 1.' },
  { path: '(root)', keyword: 'properties', message: 'Property "email" does not match schema.' },
  { path: '/email', keyword: 'format', message: 'String does not match format "email".' },
]);
check(
  'validate: array item path, additional property, pointer escapes',
  validateDocument(USER, { id: 1, email: 'ada@example.com', tags: ['a', 2], 'first name': 1, 'a/b': 'z', extra: true }).issues.map((e) => `${e.path} ${e.keyword}`),
  ['(root) properties', '/tags items', '/tags/1 type', '(root) properties', '/first name type', '(root) properties', '/a~1b enum', '(root) additionalProperties', '/extra false']
);
check('validate: boolean schemas', [validateDocument(true, 1).issues.length, validateDocument(false, 1).issues], [0, [{ path: '(root)', keyword: 'false', message: 'False boolean schema.' }]]);
check('validate: local $ref is followed', validateDocument({ $defs: { n: { type: 'number' } }, items: { $ref: '#/$defs/n' } }, [1, 'x']).issues.map((e) => `${e.path} ${e.keyword}`), ['(root) items', '/1 $ref', '/1 type']);

check('validate: draft from $schema', ['http://json-schema.org/draft-04/schema#', 'http://json-schema.org/draft-06/schema#', 'http://json-schema.org/draft-07/schema#', 'https://json-schema.org/draft/2019-09/schema', DRAFT, 'https://example.com/other', undefined].map(($schema) => draftOf({ $schema })), ['4', '7', '7', '2019-09', '2020-12', '2020-12', '2020-12']);
const draft4 = { $schema: 'http://json-schema.org/draft-04/schema#', minimum: 5, exclusiveMinimum: true };
check('validate: draft 4 boolean exclusiveMinimum is honoured', [validateDocument(draft4, 5).draft, validateDocument(draft4, 5).issues.length, validateDocument(draft4, 6).issues.length], ['4', 1, 0]);
const draft7 = { $schema: 'http://json-schema.org/draft-07/schema#', items: [{ type: 'string' }], additionalItems: false };
check('validate: draft 7 tuple items', [validateDocument(draft7, ['a']).issues.length, validateDocument(draft7, ['a', 1]).issues.map((e) => e.keyword)], [0, ['additionalItems', 'false']]);

check('validate: schema must be an object or boolean', [thrown(() => validateDocument([1], 1)), thrown(() => validateDocument(null, 1)), thrown(() => validateDocument('x', 1))], Array(3).fill('A schema must be a JSON object, or true or false.'));
check('validate: remote $ref is not fetched', thrown(() => validateDocument({ $ref: 'https://example.com/x.json' }, 1)), 'Unresolved $ref "https://example.com/x.json". References to other files or URLs are not fetched; put the definition under $defs.');
check('validate: invalid pattern is a schema error', thrown(() => validateDocument({ pattern: '(' }, 'a')).startsWith('Invalid regular expression'), true);

console.log(bad ? `${bad} of ${count} checks failed` : `all ${count} checks pass`);
process.exit(bad ? 1 : 0);
