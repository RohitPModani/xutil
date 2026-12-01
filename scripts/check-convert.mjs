// Checks for the cURL converter, String Escape, SVG Optimizer and the HTML/SVG
// to JSX converters: `node scripts/check-convert.mjs`.
//
// The pure modules in src/utils are transpiled and imported as they are. The
// JSX walker is fed real parsed trees from domino (the HTML parser turndown
// already ships for Node), which follows the same parsing spec as a browser's
// <template>. Escapers are also checked against independent judges: V8 for
// JavaScript and JSON, /bin/sh for shell quoting, python3 when it is installed.
import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { optimize } from 'svgo/browser';

const require = createRequire(import.meta.url);
const domino = require('@mixmark-io/domino');

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 };
const dir = mkdtempSync(join(tmpdir(), 'check-convert-'));
const names = ['shellWords', 'stringEscape', 'curl', 'jsx'];
for (const name of names) {
  const js = ts.transpileModule(readFileSync(`src/utils/${name}.ts`, 'utf8'), { compilerOptions }).outputText;
  writeFileSync(join(dir, `${name}.mjs`), js.replace(/from '\.\/(\w+)'/g, "from './$1.mjs'"));
}
const [shellWords, stringEscape, curl, jsx] = await Promise.all(names.map((name) => import(pathToFileURL(join(dir, `${name}.mjs`)).href)));
rmSync(dir, { recursive: true });

/** Pure helpers from a page: the code between `from` and `export default`, transpiled and imported. */
async function loadFromPage(file, from, exported) {
  const src = readFileSync(file, 'utf8');
  const body = src.slice(src.indexOf(from), src.indexOf('export default function'));
  const js = ts.transpileModule(`${body}\nexport { ${exported.join(', ')} };`, { compilerOptions }).outputText;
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
const throws = (name, fn, pattern) => {
  total++;
  try {
    fn();
  } catch (e) {
    if (pattern.test(e.message)) return;
    bad++;
    console.log('FAIL', name, '\n  threw', JSON.stringify(e.message), '\n  want ', String(pattern));
    return;
  }
  bad++;
  console.log('FAIL', name, '\n  did not throw');
};
const lines = (...l) => l.join('\n');
// Spelled out so no tool between the keyboard and this file can decode it early.
const BS = String.fromCharCode(92);
const U = (hex) => `${BS}u${hex}`;

/* ---- Shell words ------------------------------------------------------- */

const { tokenizeBash, tokenizeCmd, detectShell } = shellWords;
const values = (words) => words.map((w) => w.value);

eq('bash: quotes join into one word', values(tokenizeBash(String.raw`a 'b c'"d e"\ f ''`)), ['a', 'b cd e f', '']);
eq('bash: double quotes keep unknown backslashes', values(tokenizeBash(String.raw`"a\"b\\c\nd\$e"`)), [String.raw`a"b\c\nd$e`]);
eq('bash: single quotes are literal', values(tokenizeBash(String.raw`'a\nb "c" $d'`)), [String.raw`a\nb "c" $d`]);
eq('bash: the close-escape-reopen idiom', values(tokenizeBash(String.raw`'it'\''s'`)), ["it's"]);
eq("bash: $'…' escapes", values(tokenizeBash(String.raw`$'a\tb\nc\'d\\e\x41\101` + U('00e9') + String.raw`\U0001F600\z'`)), ['a\tb\nc\'d\\eAA' + String.fromCharCode(0xe9) + String.fromCodePoint(0x1f600) + '\\z']);
eq("bash: $'…' bytes decode as UTF-8", values(tokenizeBash(String.raw`$'caf\xc3\xa9 \342\202\254'`)), ['caf' + String.fromCharCode(0xe9) + ' ' + String.fromCharCode(0x20ac)]);
eq('bash: line continuations', values(tokenizeBash('curl \\\n  -s \\\r\n  -L \\  \n  x')), ['curl', '-s', '-L', 'x']);
eq('bash: comment to end of line, # inside a word kept', values(tokenizeBash('a # note\nb#c')), ['a', 'b#c']);
eq('bash: expansion is flagged, not performed', tokenizeBash(`"$HOME" '$HOME' $(id) plain`).map((w) => w.expands), [true, false, true, false]);
throws('bash: unclosed single quote', () => tokenizeBash("curl 'abc"), /single quote/);
throws('bash: unclosed double quote', () => tokenizeBash('curl "abc'), /double quote/);

eq('cmd: carets, continuation and backslash-quote', values(tokenizeCmd('curl ^"https://x.test/?a=1^&b=2^" ^\r\n  -H ^"a: ^\\^"q^\\^"^"')), ['curl', 'https://x.test/?a=1&b=2', '-H', 'a: "q"']);
eq('cmd: caret, newline, newline is a literal newline', values(tokenizeCmd('curl --data-raw ^"line1^\n\nline2^"')), ['curl', '--data-raw', 'line1\nline2']);
eq('cmd: carets inside cmd quotes are literal; backslash pairs', values(tokenizeCmd(String.raw`curl "a^b" "c:\dir\\" "say \"hi\""`)), ['curl', 'a^b', 'c:\\dir\\', 'say "hi"']);
eq('cmd: %^ is how Chrome protects a percent sign', values(tokenizeCmd('curl ^"50^%^25 off^"')), ['curl', '50%25 off']);
eq('detect: bash', detectShell("curl 'https://x.test' \\\n  -H 'a: b'"), 'bash');
eq('detect: cmd by ^"', detectShell('curl ^"https://x.test^"'), 'cmd');
eq('detect: cmd by trailing caret', detectShell('curl "https://x.test" ^\r\n -H "a: b"'), 'cmd');

/* ---- cURL: parsing ----------------------------------------------------- */

const { parseCurl, toFetch, toAxios, toPython } = curl;

// Chrome → Network → Copy as cURL (bash). Cookies arrive as -b, awkward bodies as $'…' with ! written as a \u escape.
const chromeBash = [
  String.raw`curl 'https://api.example.com/v1/users?page=2&sort=name'`,
  String.raw`  -H 'accept: application/json, text/plain, */*'`,
  String.raw`  -H 'accept-language: en-GB,en;q=0.9'`,
  String.raw`  -H 'content-type: application/json'`,
  String.raw`  -b 'sid=abc123; theme=dark'`,
  String.raw`  -H 'origin: https://app.example.com'`,
  String.raw`  -H 'sec-ch-ua: "Chromium";v="130", "Not?A_Brand";v="99"'`,
  String.raw`  -H 'user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'`,
  String.raw`  --data-raw $'{"name":"Ada O\'Neil","bio":"Hi` + U('0021') + String.raw` \\"quoted\\"\\nline 2","admin":true}'`,
].join(` ${BS}\n`);
const bash = parseCurl(chromeBash);
eq('chrome bash: request', bash.request, {
  method: 'POST',
  url: 'https://api.example.com/v1/users?page=2&sort=name',
  headers: [
    ['accept', 'application/json, text/plain, */*'],
    ['accept-language', 'en-GB,en;q=0.9'],
    ['content-type', 'application/json'],
    ['origin', 'https://app.example.com'],
    ['sec-ch-ua', '"Chromium";v="130", "Not?A_Brand";v="99"'],
    ['user-agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'],
    ['Cookie', 'sid=abc123; theme=dark'],
  ],
  data: [{ kind: 'text', value: '{"name":"Ada O\'Neil","bio":"Hi! \\"quoted\\"\\nline 2","admin":true}' }],
  form: [],
  insecure: false,
  followRedirects: false,
});
eq('chrome bash: detected shell, nothing ignored', [bash.shell, bash.ignored], ['bash', []]);
eq('chrome bash: body is the JSON the page sent', JSON.parse(bash.request.data[0].value), { name: "Ada O'Neil", bio: 'Hi! "quoted"\nline 2', admin: true });

// Chrome → Network → Copy as cURL (cmd): every quote is ^", specials carry a caret, % becomes %^.
const chromeCmd = [
  'curl ^"https://api.example.com/v1/users?page=2^&sort=name^" ^',
  '  -H ^"accept: application/json^" ^',
  '  -H ^"content-type: application/json^" ^',
  '  -b ^"sid=abc123; theme=dark^" ^',
  '  -H ^"sec-ch-ua: ^\\^"Chromium^\\^";v=^\\^"130^\\^"^" ^',
  '  --data-raw ^"^{^\\^"name^\\^":^\\^"Ada O\'Neil^\\^",^\\^"rate^\\^":^\\^"50^%^25^\\^",^\\^"note^\\^":^\\^"say ^\\^\\^\\^"hi^\\^\\^\\^"^\\^"^}^" ^',
  '  --compressed',
].join('\r\n');
const cmd = parseCurl(chromeCmd);
eq('chrome cmd: detected', cmd.shell, 'cmd');
eq('chrome cmd: url and headers', [cmd.request.url, cmd.request.headers], [
  'https://api.example.com/v1/users?page=2&sort=name',
  [
    ['accept', 'application/json'],
    ['content-type', 'application/json'],
    ['sec-ch-ua', '"Chromium";v="130"'],
    ['Cookie', 'sid=abc123; theme=dark'],
  ],
]);
eq('chrome cmd: body', cmd.request.data, [{ kind: 'text', value: '{"name":"Ada O\'Neil","rate":"50%25","note":"say \\"hi\\""}' }]);
eq('chrome cmd: --compressed is listed, not dropped', cmd.ignored, ['--compressed: fetch, axios and requests ask for compressed responses and decompress them on their own']);
eq('cmd command forced through bash rules is a different parse', parseCurl('curl "https://x.test/a^b"', 'cmd').request.url === parseCurl('curl "https://x.test/a^b"', 'bash').request.url, true);

// Method inference, as curl does it.
const method = (c) => parseCurl(c).request.method;
eq('GET by default', method('curl https://x.test'), 'GET');
eq('POST with -d', method('curl https://x.test -d a=1'), 'POST');
eq('POST with --json', method(`curl https://x.test --json '{}'`), 'POST');
eq('POST with -F', method('curl https://x.test -F a=1'), 'POST');
eq('HEAD with -I', method('curl -I https://x.test'), 'HEAD');
eq('GET with -G and data', method('curl -G https://x.test -d a=1'), 'GET');
eq('-X wins', method('curl -X DELETE https://x.test -d a=1'), 'DELETE');
eq('-XPUT in one word', method('curl -XPUT https://x.test'), 'PUT');
eq('--request as written', method('curl --request PATCH https://x.test'), 'PATCH');

// Data options.
const req = (c) => parseCurl(c).request;
eq('-d pieces join with &, default content type', [req('curl x.test -d a=1 -d b=2').data, req('curl x.test -d a=1 -d b=2').headers], [
  [{ kind: 'text', value: 'a=1&b=2' }],
  [['Content-Type', 'application/x-www-form-urlencoded']],
]);
eq('scheme defaults to http', req('curl x.test').url, 'http://x.test');
eq('explicit content type is not duplicated', req(`curl x.test -H 'content-type: text/plain' -d hi`).headers, [['content-type', 'text/plain']]);
eq('--data-urlencode forms', req(`curl x.test --data-urlencode 'q=a b&c' --data-urlencode '=x/y' --data-urlencode "it's (1)*"`).data, [{ kind: 'text', value: 'q=a%20b%26c&x%2Fy&it%27s%20%281%29%2A' }]);
eq('-d @file strips newlines, --data-binary keeps bytes, --data-raw keeps the @', [req('curl x.test -d @a.json').data, req('curl x.test --data-binary @a.bin').data, req('curl x.test --data-raw @home').data], [
  [{ kind: 'file', path: 'a.json', binary: false }],
  [{ kind: 'file', path: 'a.bin', binary: true }],
  [{ kind: 'text', value: '@home' }],
]);
eq('--json sets both headers and concatenates', req(`curl x.test --json '{"a":' --json '1}'`), {
  method: 'POST',
  url: 'http://x.test',
  headers: [['Content-Type', 'application/json'], ['Accept', 'application/json']],
  data: [{ kind: 'text', value: '{"a":1}' }],
  form: [],
  insecure: false,
  followRedirects: false,
});
eq('-G moves data to the query string', req(`curl -G 'https://x.test/s?lang=en' -d q=1 --data-urlencode 'w=a b'`), {
  method: 'GET',
  url: 'https://x.test/s?lang=en&q=1&w=a%20b',
  headers: [],
  data: [],
  form: [],
  insecure: false,
  followRedirects: false,
});
eq('-u, -A, -e, -b, -k, -L', req(`curl -u 'ada:p:ss' -A 'Bot/1.0' -e https://ref.test/ -b 'a=1' -b 'b=2;' -kL https://x.test`), {
  method: 'GET',
  url: 'https://x.test',
  headers: [['User-Agent', 'Bot/1.0'], ['Referer', 'https://ref.test/'], ['Cookie', 'a=1; b=2']],
  data: [],
  form: [],
  auth: { user: 'ada', password: 'p:ss' },
  insecure: true,
  followRedirects: true,
});
eq('-H beats -A; header spellings', req(`curl x.test -A one -H 'User-Agent: two' -H 'X-Empty;' -H 'X-Trim:   padded  '`).headers, [['User-Agent', 'two'], ['X-Empty', ''], ['X-Trim', 'padded']]);
eq('-F fields', req(`curl x.test -F 'name=Ada Lovelace' -F 'avatar=@/tmp/me.png;type=image/png;filename=a.png' -F 'doc=@"my file.pdf"' -F 'notes=<notes.txt' --form-string 'handle=@ada'`).form, [
  { name: 'name', value: 'Ada Lovelace' },
  { name: 'avatar', value: '/tmp/me.png', source: 'upload', type: 'image/png', filename: 'a.png' },
  { name: 'doc', value: 'my file.pdf', source: 'upload' },
  { name: 'notes', value: 'notes.txt', source: 'contents' },
  { name: 'handle', value: '@ada' },
]);
eq('multipart sets no content type itself', req('curl x.test -F a=1').headers, []);

// Nothing is dropped silently.
eq(
  'ignored options are listed with their values',
  parseCurl(`curl -sS -o out.json --max-time 10 -x http://proxy:8080 --http2 -L -H 'Accept:' -H 'a: 1' -H 'A: 2' -u ada -b jar.txt https://x.test https://y.test -d "t=$TOKEN" | jq .`).ignored,
  [
    'Everything from the unquoted | on: only the curl command is converted',
    'Shell variables and command substitutions ($NAME, $(…), `…`): left as plain text, not expanded',
    '-s: only changes what curl prints or saves',
    '-S: only changes what curl prints or saves',
    '-o out.json: only changes what curl prints or saves',
    '--max-time 10: not converted',
    '-x http://proxy:8080: not converted',
    '--http2: not converted',
    '-L: fetch, axios and requests already follow redirects',
    "-H 'Accept:': in curl this removes a default header, which has no equivalent here",
    '-u ada: no password given (curl would prompt for one), so it is left empty',
    '-b jar.txt: a cookie file is not read',
    '1 more URL (https://y.test): only the first is converted',
    'Repeated headers: values with the same name are merged into one comma-separated header',
  ]
);
eq('repeated headers merge', req(`curl x.test -H 'a: 1' -H 'A: 2'`).headers, [['a', '1, 2']]);
eq('a value that looks like a flag is still a value', req(`curl x.test -H '-X: y' -d '-d'`).data, [{ kind: 'text', value: '-d' }]);
eq('prompt and curl.exe', req('$ curl.exe https://x.test').url, 'https://x.test');
throws('not curl', () => parseCurl('wget https://x.test'), /should start with curl/);
throws('no url', () => parseCurl('curl -s -H "a: b"'), /no URL/);
throws('missing value', () => parseCurl('curl https://x.test -H'), /-H needs a value/);
throws('-d with -F', () => parseCurl('curl x.test -d a=1 -F b=2'), /-d or -F/);
throws('unclosed quote', () => parseCurl(`curl 'https://x.test`), /never closed/);

/* ---- cURL: generated code ---------------------------------------------- */

eq(
  'fetch: chrome bash copy',
  toFetch(bash.request),
  lines(
    '// A browser sets these headers itself and ignores them here: origin, sec-ch-ua, Cookie. Node sends them as written.',
    "const response = await fetch('https://api.example.com/v1/users?page=2&sort=name', {",
    "  method: 'POST',",
    '  headers: {',
    "    'accept': 'application/json, text/plain, */*',",
    "    'accept-language': 'en-GB,en;q=0.9',",
    "    'content-type': 'application/json',",
    "    'origin': 'https://app.example.com',",
    `    'sec-ch-ua': '"Chromium";v="130", "Not?A_Brand";v="99"',`,
    "    'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',",
    "    'Cookie': 'sid=abc123; theme=dark',",
    '  },',
    '  body: JSON.stringify({',
    `    "name": "Ada O'Neil",`,
    '    "bio": "Hi! \\"quoted\\"\\nline 2",',
    '    "admin": true',
    '  }),',
    '});'
  )
);
eq(
  'axios: chrome cmd copy',
  toAxios(cmd.request),
  lines(
    "import axios from 'axios';",
    '',
    'const response = await axios({',
    "  method: 'post',",
    "  url: 'https://api.example.com/v1/users?page=2&sort=name',",
    '  headers: {',
    "    'accept': 'application/json',",
    "    'content-type': 'application/json',",
    `    'sec-ch-ua': '"Chromium";v="130"',`,
    "    'Cookie': 'sid=abc123; theme=dark',",
    '  },',
    '  data: {',
    `    "name": "Ada O'Neil",`,
    '    "rate": "50%25",',
    '    "note": "say \\"hi\\""',
    '  },',
    '});'
  )
);
eq(
  'python: chrome bash copy',
  toPython(bash.request),
  lines(
    'import requests',
    '',
    'headers = {',
    "    'accept': 'application/json, text/plain, */*',",
    "    'accept-language': 'en-GB,en;q=0.9',",
    "    'content-type': 'application/json',",
    "    'origin': 'https://app.example.com',",
    `    'sec-ch-ua': '"Chromium";v="130", "Not?A_Brand";v="99"',`,
    "    'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',",
    "    'Cookie': 'sid=abc123; theme=dark',",
    '}',
    '',
    'json_data = {',
    "    'name': 'Ada O\\'Neil',",
    `    'bio': 'Hi! "quoted"\\nline 2',`,
    "    'admin': True,",
    '}',
    '',
    'response = requests.post(',
    "    'https://api.example.com/v1/users?page=2&sort=name',",
    '    headers=headers,',
    '    json=json_data,',
    ')'
  )
);

// A hand-written command: JSON in double quotes, with escaped quotes inside the JSON itself.
const quoted = req(String.raw`curl -X PUT https://api.example.com/items/7 -H "Content-Type: application/json" -d "{\"title\": \"The \\\"Analytical\\\" Engine\", \"tags\": [\"a\", \"b\"], \"meta\": {\"n\": 1.5, \"none\": null}}"`);
eq('json body with quotes: parsed text', quoted.data[0].value, '{"title": "The \\"Analytical\\" Engine", "tags": ["a", "b"], "meta": {"n": 1.5, "none": null}}');
eq(
  'json body with quotes: python literal',
  toPython(quoted),
  lines(
    'import requests',
    '',
    'headers = {',
    "    'Content-Type': 'application/json',",
    '}',
    '',
    'json_data = {',
    `    'title': 'The "Analytical" Engine',`,
    "    'tags': [",
    "        'a',",
    "        'b',",
    '    ],',
    "    'meta': {",
    "        'n': 1.5,",
    "        'none': None,",
    '    },',
    '}',
    '',
    'response = requests.put(',
    "    'https://api.example.com/items/7',",
    '    headers=headers,',
    '    json=json_data,',
    ')'
  )
);

// JSON that would not survive a parse and re-serialise stays a string, byte for byte.
const big = req(`curl https://x.test --json '{"id": 12345678901234567890}'`);
eq(
  'json with an integer past 2^53 is not rewritten',
  toFetch(big),
  lines(
    "const response = await fetch('https://x.test', {",
    "  method: 'POST',",
    '  headers: {',
    "    'Content-Type': 'application/json',",
    "    'Accept': 'application/json',",
    '  },',
    `  body: '{"id": 12345678901234567890}',`,
    '});'
  )
);
eq('json scalar body goes to axios as text', toAxios(req(`curl https://x.test --json '"hi"'`)).includes(`  data: '"hi"',`), true);
eq('plain GET is one line', [toFetch(req('curl https://x.test/a')), toPython(req('curl https://x.test/a'))], ["const response = await fetch('https://x.test/a');", "import requests\n\nresponse = requests.get('https://x.test/a')"]);

const upload = req(`curl https://x.test/upload -u 'ada:s3cret' -k -F 'name=Ada Lovelace' -F 'avatar=@/tmp/me.png;type=image/png' -F 'notes=<notes.txt'`);
eq(
  'fetch: multipart, basic auth, -k',
  toFetch(upload),
  lines(
    'const form = new FormData();',
    "form.append('name', 'Ada Lovelace');",
    "form.append('avatar', new Blob([/* contents of /tmp/me.png */], { type: 'image/png' }), 'me.png');",
    "form.append('notes', '' /* contents of notes.txt */);",
    '',
    '// -k (skip certificate checks) has no fetch equivalent. In Node, set NODE_TLS_REJECT_UNAUTHORIZED=0 for the process.',
    "const response = await fetch('https://x.test/upload', {",
    "  method: 'POST',",
    '  headers: {',
    "    'Authorization': 'Basic ' + btoa('ada:s3cret'),",
    '  },',
    '  body: form,',
    '});'
  )
);
eq(
  'axios: multipart, basic auth, -k',
  toAxios(upload),
  lines(
    "import axios from 'axios';",
    "import https from 'node:https';",
    '',
    'const form = new FormData();',
    "form.append('name', 'Ada Lovelace');",
    "form.append('avatar', new Blob([/* contents of /tmp/me.png */], { type: 'image/png' }), 'me.png');",
    "form.append('notes', '' /* contents of notes.txt */);",
    '',
    'const response = await axios({',
    "  method: 'post',",
    "  url: 'https://x.test/upload',",
    '  auth: {',
    "    username: 'ada',",
    "    password: 's3cret',",
    '  },',
    '  data: form,',
    '  httpsAgent: new https.Agent({ rejectUnauthorized: false }),',
    '});'
  )
);
eq(
  'python: multipart, basic auth, -k',
  toPython(upload),
  lines(
    'import requests',
    '',
    'files = [',
    "    ('name', (None, 'Ada Lovelace')),",
    "    ('avatar', ('me.png', open('/tmp/me.png', 'rb'), 'image/png')),",
    "    ('notes', (None, open('notes.txt').read())),",
    ']',
    '',
    'response = requests.post(',
    "    'https://x.test/upload',",
    '    files=files,',
    "    auth=('ada', 's3cret'),",
    '    verify=False,',
    ')'
  )
);

const eacute = String.fromCharCode(0xe9);
eq('python: a non-ASCII form body is sent as UTF-8 bytes', toPython(req(`curl https://x.test -d 'name=Jos${eacute}'`)).includes(`data = 'name=Jos${eacute}'.encode('utf-8')`), true);
eq('python: file bodies', [toPython(req('curl x.test --data-binary @a.bin')).split('\n')[6], toPython(req('curl x.test -d a=1 -d @b.txt')).split('\n')[6]], [
  "data = open('a.bin', 'rb')",
  "data = ('a=1&' + open('b.txt').read().replace('\\r', '').replace('\\n', '')).encode('utf-8')",
]);
eq('fetch: file bodies read with node:fs', toFetch(req('curl x.test -d a=1 -d @b.txt')).split('\n').filter((l) => /readFileSync/.test(l)), [
  "import { readFileSync } from 'node:fs';",
  "  body: 'a=1&' + readFileSync('b.txt', 'utf8').replace(/[\\r\\n]/g, ''),",
]);
eq('python: odd methods and HEAD with -L', [toPython(req('curl -X PROPFIND https://x.test')).split('\n').slice(2), toPython(req('curl -IL https://x.test')).split('\n').slice(2)], [
  ["response = requests.request(", "    'PROPFIND',", "    'https://x.test',", ')'],
  ['response = requests.head(', "    'https://x.test',", '    allow_redirects=True,', ')'],
]);
// The generated JavaScript must at least be JavaScript.
for (const [name, r] of Object.entries({ bash: bash.request, cmd: cmd.request, quoted, big, upload })) {
  for (const print of [toFetch, toAxios]) {
    const diagnostics = ts.transpileModule(print(r), { compilerOptions, reportDiagnostics: true }).diagnostics;
    eq(`${print.name} output parses (${name})`, diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')), []);
  }
}

/* ---- String escape ----------------------------------------------------- */

const { escapeString, unescapeString } = stringEscape;
const chr = String.fromCharCode;
const awkward = [
  '',
  'plain',
  `He said "hi" & it's 100% \\ fine`,
  'line1\nline2\r\n\ttabbed',
  'trailing backslash \\',
  '\\n is not a newline, \\\\ is two',
  `quotes: ' '' " "" \` \${x}`,
  'controls: ' + chr(0, 1, 7, 8, 11, 12, 27, 31, 127, 133, 160),
  'unicode: ' + chr(0xe9, 0x4e2d, 0x2028, 0x2029, 0xfeff) + String.fromCodePoint(0x1f600, 0x1f468, 0x200d, 0x1f469, 0x10ffff),
  'lone surrogates: ' + chr(0xd83d) + 'x' + chr(0xde00),
  ' leading and trailing space ',
  'a,b;c|d',
  '$HOME `id` $(id) !history *glob? ~ #not-a-comment',
  '-n',
  '^regex$ (a|b)[c-d]{2,3}.*+?/\\',
];

for (const s of awkward) {
  const tag = JSON.stringify(s).slice(0, 48);
  // JSON: identical to the engine's own serialiser.
  eq(`json escape = JSON.stringify ${tag}`, escapeString(s, 'json', { quotes: true }), JSON.stringify(s));
  eq(`json escape without quotes ${tag}`, escapeString(s, 'json'), JSON.stringify(s).slice(1, -1));
  eq(`json ascii output parses back ${tag}`, JSON.parse(escapeString(s, 'json', { quotes: true, ascii: true })), s);
  eq(`json ascii output is ASCII ${tag}`, /^[\x20-\x7e]*$/.test(escapeString(s, 'json', { ascii: true })), true);
  // JavaScript: the engine evaluates the literal back to the original.
  for (const ascii of [false, true]) {
    eq(`js literal evaluates back (ascii ${ascii}) ${tag}`, (0, eval)(escapeString(s, 'js', { quotes: true, ascii })), s);
    eq(`js unquoted form is safe in double quotes (ascii ${ascii}) ${tag}`, (0, eval)(`"${escapeString(s, 'js', { ascii })}"`), s);
    eq(`python escape is printable ASCII apart from text (ascii ${ascii}) ${tag}`, /[\x00-\x1f\x7f-\x9f]/.test(escapeString(s, 'python', { ascii })), false);
  }
  eq(`js ascii output is ASCII ${tag}`, /^[\x20-\x7e]*$/.test(escapeString(s, 'js', { ascii: true })), true);
  // Round trips through our own unescapers, with and without quotes and \u escapes.
  for (const format of ['json', 'js', 'python']) {
    for (const quotes of [false, true]) {
      for (const ascii of [false, true]) {
        eq(`${format} round trip (quotes ${quotes}, ascii ${ascii}) ${tag}`, unescapeString(escapeString(s, format, { quotes, ascii }), format), s);
      }
    }
  }
  eq(`sql round trip, quoted ${tag}`, unescapeString(escapeString(s, 'sql', { quotes: true }), 'sql'), s);
  eq(`csv round trip ${tag}`, unescapeString(escapeString(s, 'csv'), 'csv'), s);
  eq(`shell round trip ${tag}`, unescapeString(escapeString(s, 'shell'), 'shell'), s);
  // The regex must match the original text and nothing else, in a literal and with the u flag.
  if (!/[\ud800-\udfff]/.test(s) || s.isWellFormed()) {
    const source = escapeString(s, 'regex');
    // U+2028 and U+2029 end a line, so a regex literal cannot hold them raw; those go through new RegExp() only.
    const literal = s.includes(chr(0x2028)) || (0, eval)(`/^${source}$/`).test(s);
    eq(`regex matches its own text ${tag}`, [new RegExp(`^${source}$`).test(s), new RegExp(`^${source}$`, 'u').test(s), literal], [true, true, true]);
  }
}

// /bin/sh is the judge of shell quoting: printf must receive the original bytes.
if (process.platform !== 'win32') {
  for (const s of awkward.filter((s) => !s.includes(chr(0)) && s.isWellFormed())) {
    const out = execFileSync('/bin/sh', ['-c', `printf '%s' ${escapeString(s, 'shell')}`], { encoding: 'utf8' });
    eq(`sh receives the original ${JSON.stringify(s).slice(0, 48)}`, out, s);
  }
}

// python3, when present, is the judge of Python literals.
let python = true;
try {
  execFileSync('python3', ['-c', 'pass']);
} catch {
  python = false;
  console.log('note: python3 not found, Python literals checked by round trip and exact strings only');
}
if (python) {
  const samples = awkward.filter((s) => s.isWellFormed());
  const program = `import sys, json\nvalues = [${samples.flatMap((s) => [false, true].map((ascii) => escapeString(s, 'python', { quotes: true, ascii }))).join(', ')}]\nsys.stdout.write(json.dumps(values))`;
  const file = join(tmpdir(), `check-convert-${process.pid}.py`);
  writeFileSync(file, program);
  const got = JSON.parse(execFileSync('python3', [file], { encoding: 'utf8' }));
  rmSync(file);
  eq('python3 evaluates every literal back to the original', got, samples.flatMap((s) => [s, s]));
}

// Exact spellings.
eq('json: exact', escapeString('a"b\\c\n\t' + chr(1) + String.fromCodePoint(0x1f600), 'json'), 'a\\"b\\\\c\\n\\t' + U('0001') + String.fromCodePoint(0x1f600));
eq('json ascii: astral as a surrogate pair', escapeString(chr(0xe9) + String.fromCodePoint(0x1f600), 'json', { ascii: true }), U('00e9') + U('d83d') + U('de00'));
eq('js: exact', escapeString(`it's "x"\n` + chr(0, 0x2028), 'js'), `it\\'s \\"x\\"\\n\\x00` + U('2028'));
eq('js quoted: only the single quote is escaped', escapeString(`it's "x"`, 'js', { quotes: true }), `'it\\'s "x"'`);
eq('python ascii: \\x, \\u and \\U by size', escapeString(chr(0xe9, 0x4e2d) + String.fromCodePoint(0x1f600), 'python', { ascii: true }), '\\xe9' + U('4e2d') + '\\U0001f600');
eq('sql: exact', [escapeString("O'Brien''s", 'sql'), escapeString("O'Brien", 'sql', { quotes: true }), escapeString('back\\slash', 'sql')], ["O''Brien''''s", "'O''Brien'", 'back\\slash']);
eq('csv: quoted only when needed', ['plain', 'a,b', 'say "hi"', 'two\nlines', ' pad'].map((s) => escapeString(s, 'csv')), ['plain', '"a,b"', '"say ""hi"""', '"two\nlines"', '" pad"']);
eq('shell: exact', [escapeString("it's", 'shell'), escapeString('', 'shell'), escapeString('a b', 'shell')], [`'it'\\''s'`, "''", "'a b'"]);
eq('regex: exact', escapeString('price (USD): $4.99? [a|b] {1} ^* + \\ / \n', 'regex'), 'price \\(USD\\): \\$4\\.99\\? \\[a\\|b\\] \\{1\\} \\^\\* \\+ \\\\ \\/ \\n');

eq('json unescape: every escape', unescapeString('\\"\\\\\\/\\b\\f\\n\\r\\t' + U('00e9') + U('D83D') + U('DE00'), 'json'), '"\\/\b\f\n\r\t' + chr(0xe9) + String.fromCodePoint(0x1f600));
eq('json unescape: quotes are optional', [unescapeString('"a\\nb"', 'json'), unescapeString('  "a\\nb"\n', 'json'), unescapeString('a\\nb', 'json')], ['a\nb', 'a\nb', 'a\nb']);
eq('js unescape: every escape', unescapeString(`'\\x41` + U('0042') + `${BS}u{1F600}\\0\\v\\'\\q\\\nz'`, 'js'), 'AB' + String.fromCodePoint(0x1f600) + '\0\v\'qz');
eq('python unescape: every escape', unescapeString('"\\x41\\101\\7' + U('0042') + '\\U0001F600\\a\\q\\\nz"', 'python'), 'AA' + chr(7) + 'B' + String.fromCodePoint(0x1f600) + chr(7) + '\\qz');
eq('python unescape: triple quotes', unescapeString('"""a\\tb"""', 'python'), 'a\tb');
eq('sql unescape', [unescapeString("'O''Brien'", 'sql'), unescapeString("O''Brien", 'sql')], ["O'Brien", "O'Brien"]);
eq('csv unescape', [unescapeString('"say ""hi"", ok"', 'csv'), unescapeString('plain', 'csv'), unescapeString('"x"\r\n', 'csv')], ['say "hi", ok', 'plain', 'x']);
eq('shell unescape: mixed quoting', unescapeString(String.raw`'it'\''s'" a \"b\" "$'\t'\!`, 'shell'), `it's a "b" \t!`);
throws('json unescape: \\x is not JSON', () => unescapeString('a\\x41', 'json'), /Invalid escape \\x41 at position 2: JSON allows only/);
throws('json unescape: short \\u', () => unescapeString(`a${U('12')}`, 'json'), /four hex digits/);
throws('json unescape: lone backslash', () => unescapeString('abc\\', 'json'), /position 4 has nothing after it/);
throws('js unescape: octal', () => unescapeString('\\101', 'js'), /octal/);
throws('js unescape: code point too large', () => unescapeString(`${BS}u{110000}`, 'js'), /10FFFF/);
throws('python unescape: \\N{…}', () => unescapeString('\\N{BULLET}', 'python'), /not supported/);
throws('python unescape: short \\x', () => unescapeString('\\x4', 'python'), /two hex digits/);
throws('csv unescape: stray quote', () => unescapeString('"a"b"', 'csv'), /doubled/);
throws('csv unescape: unclosed', () => unescapeString('"abc', 'csv'), /does not end/);
throws('shell unescape: two words', () => unescapeString('a b', 'shell'), /2 shell words/);

/* ---- JSX --------------------------------------------------------------- */

const { toJsx, jsxAttrName, styleToObject, componentName } = jsx;
const parse = (html) => {
  const template = domino.createDocument('').createElement('template');
  template.innerHTML = html;
  return template.content;
};
const html = (markup, options = { comments: true }) => toJsx(parse(markup).childNodes, options);
const svg = (markup, options = {}) => toJsx([parse(markup).querySelector('svg')], options);

eq(
  'html attribute names',
  ['class', 'for', 'tabindex', 'readonly', 'maxlength', 'colspan', 'http-equiv', 'accept-charset', 'crossorigin', 'srcset', 'contenteditable', 'data-user-id', 'aria-label', 'onclick', 'ondblclick', 'onkeydown', 'onmouseenter', 'hx-get', 'title'].map((n) => jsxAttrName(n, false)),
  ['className', 'htmlFor', 'tabIndex', 'readOnly', 'maxLength', 'colSpan', 'httpEquiv', 'acceptCharset', 'crossOrigin', 'srcSet', 'contentEditable', 'data-user-id', 'aria-label', 'onClick', 'onDoubleClick', 'onKeyDown', 'onMouseEnter', 'hx-get', 'title']
);
eq(
  'svg attribute names',
  ['stroke-width', 'stroke-linecap', 'fill-rule', 'clip-path', 'stop-color', 'font-family', 'text-anchor', 'color-interpolation-filters', 'viewBox', 'gradientUnits', 'class', 'xlink:href', 'xml:space', 'xml:lang', 'xmlns:xlink', 'xmlns', 'data-name', 'aria-hidden'].map((n) => jsxAttrName(n, true)),
  ['strokeWidth', 'strokeLinecap', 'fillRule', 'clipPath', 'stopColor', 'fontFamily', 'textAnchor', 'colorInterpolationFilters', 'viewBox', 'gradientUnits', 'className', 'xlinkHref', 'xmlSpace', 'xmlLang', 'xmlnsXlink', 'xmlns', 'data-name', 'aria-hidden']
);
eq('names JSX cannot carry', ['@click', ':class', 'v-on:click', '[value]', 'inkscape:label', 'sodipodi:docname', 'xmlns:inkscape'].map((n) => jsxAttrName(n, true)), [null, null, null, null, null, null, null]);

eq('style: kebab to camel, strings quoted', styleToObject('color: red; font-size:12px ;background-color:#fff'), "{ color: 'red', fontSize: '12px', backgroundColor: '#fff' }");
eq('style: numbers only where React adds no px', styleToObject('opacity:.5; z-index: 10; line-height: 1.5; margin: 0; width: 100; stroke-width:2'), "{ opacity: 0.5, zIndex: 10, lineHeight: 1.5, margin: 0, width: '100', strokeWidth: 2 }");
eq('style: vendor prefixes and custom properties', styleToObject('-webkit-line-clamp: 2; -ms-transform: none; -moz-appearance:none; --Brand-Color: #0af'), "{ WebkitLineClamp: '2', msTransform: 'none', MozAppearance: 'none', '--Brand-Color': '#0af' }");
eq('style: semicolons and colons inside url() and strings', styleToObject(`background: url(data:image/png;base64,AA==) no-repeat; content: "a;b:c"; font-family: 'Helvetica Neue', sans-serif`), `{ background: 'url(data:image/png;base64,AA==) no-repeat', content: '"a;b:c"', fontFamily: '\\'Helvetica Neue\\', sans-serif' }`);
eq('style: later declaration wins, comments and empties dropped', styleToObject('color: red; /* note */ ; color: blue; margin:'), "{ color: 'blue' }");
eq('style: nothing declared', styleToObject('  ;  '), '');

eq('component names', ['arrow-left', 'my icon 2', '24-hours', 'x', '', '$$$'].map(componentName), ['ArrowLeft', 'MyIcon2', 'Hours', 'X', 'Icon', 'Icon']);

eq(
  'html: form markup',
  html('<label for="email" class="field">Email</label>\n<input id="email" type="email" tabindex="1" maxlength="80" value="a@b.c" required disabled="disabled" autofocus>\n<input type="checkbox" value="yes" checked>\n<button onclick="send(); return false" style="margin-top: 8px">Send</button>'),
  {
    code: lines(
      '<>',
      '  <label htmlFor="email" className="field">Email</label>',
      '  <input',
      '    id="email"',
      '    type="email"',
      '    tabIndex={1}',
      '    maxLength={80}',
      '    defaultValue="a@b.c"',
      '    required',
      '    disabled',
      '    autoFocus',
      '  />',
      '  <input type="checkbox" value="yes" defaultChecked />',
      "  <button onClick={() => { send(); return false }} style={{ marginTop: '8px' }}>Send</button>",
      '</>'
    ),
    notes: ['Inline event handlers are wrapped in arrow functions; `this`, `event` and `return false` do not behave as they did in HTML.'],
  }
);
eq('html: a single root needs no fragment', html('<div class="a"><br><hr><img src="a.png" alt=""></div>').code, lines('<div className="a">', '  <br />', '  <hr />', '  <img src="a.png" alt="" />', '</div>'));
eq('html: text that JSX would misread', html('<p>if (a &lt; b) { return a &amp;&amp; b; } &amp;copy; &copy; x&nbsp;y</p>').code, `<p>if (a &lt; b) {'{'} return a && b; {'}'} &amp;copy; ${chr(0xa9)} x&nbsp;y</p>`);
eq('html: comments', [html('<div><!-- one --><!--\n  two\n  lines */ here\n--></div>').code, html('<div><!-- one --><p>x</p></div>', { comments: false }).code], [
  lines('<div>', '  {/* one */}', '  {/*', '    two', '    lines * / here', '  */}', '</div>'),
  lines('<div>', '  <p>x</p>', '</div>'),
]);
eq(
  'html: whitespace that renders is kept, formatting is not',
  html('<p>\n  Read the <a href="/docs">docs</a>\n  <em>first</em>, then <b>go</b> <i>on</i>.\n</p>').code,
  '<p>Read the <a href="/docs">docs</a> <em>first</em>, then <b>go</b> <i>on</i>.</p>'
);
eq(
  'html: a space between two elements survives a line break in the JSX',
  html('<div><span>a</span> <span>b</span>\n<span>c</span></div>').code,
  lines('<div>', "  <span>a</span>{' '}", '  <span>b</span>', '  <span>c</span>', '</div>')
);
eq('html: edge spaces inside inline elements', html('<p>one<b> two </b>three</p>').code, '<p>one<b> two </b>three</p>');
eq(
  'html: attribute values that need care',
  html(`<a title='He said "hi"' data-x="it's &quot;q&quot;" href="?a=1&amp;b=2" data-e="&amp;amp;" data-n="a\nb">x</a>`).code,
  lines('<a', `  title='He said "hi"'`, `  data-x={'it\\'s "q"'}`, '  href="?a=1&b=2"', `  data-e={'&amp;'}`, `  data-n={'a\\nb'}`, '>', '  x', '</a>')
);
eq(
  'html: pre, textarea, select',
  html('<pre>line 1\n  line {2}\n<b>bold</b></pre><textarea rows="3">\nfirst\nsecond</textarea><select multiple><option value="a" selected>A</option></select>').code,
  lines('<>', `  <pre>{'line 1\\n  line {2}\\n'}<b>bold</b></pre>`, `  <textarea rows={3} defaultValue={'first\\nsecond'} />`, '  <select multiple>', '    <option value="a" selected>A</option>', '  </select>', '</>')
);
eq(
  'html: style and script go into template literals',
  html('<style>\n  .a > b { color: red; }\n  .c::after { content: "\\201C`"; }\n</style><script>const s = `${1}`;</script>'),
  {
    code: lines('<>', '  <style>', '    {`', '      .a > b { color: red; }', '      .c::after { content: "\\\\201C\\`"; }', '    `}', '  </style>', '  <script>{`const s = \\`\\${1}\\`;`}</script>', '</>'),
    notes: ['React does not run a <script> element it renders in the browser.'],
  }
);
eq(
  'html: custom elements, boolean and media attributes, names JSX cannot express',
  html('<my-widget class="x" some-attr="1" disabled></my-widget><video autoplay muted playsinline controls="controls" poster="p.jpg"></video><button @click="go" :class="c" hidden>Go</button><p style="color: red !important">!</p>'),
  {
    code: lines('<>', '  <my-widget class="x" some-attr="1" disabled="" />', '  <video autoPlay muted playsInline controls poster="p.jpg" />', '  <button hidden>Go</button>', "  <p style={{ color: 'red !important' }}>!</p>", '</>'),
    notes: ['React ignores !important in inline styles; those declarations will not apply.', 'Left out, because JSX cannot express them: @click, :class.'],
  }
);
eq('html: table fragment and text-only input', [html('<tr><td colspan="2">x</td></tr>').code, html('just text').code, html('  \n ').code], [lines('<tr>', '  <td colSpan={2}>x</td>', '</tr>'), '<>just text</>', '']);
eq('html: inline svg switches to svg rules and back in foreignObject', html('<svg viewbox="0 0 1 1"><lineargradient id="g"/><foreignobject><DIV CLASS="x" tabindex="0">hi</DIV></foreignobject></svg>').code, lines('<svg viewBox="0 0 1 1">', '  <linearGradient id="g" />', '  <foreignObject>', '    <div className="x" tabIndex={0}>hi</div>', '  </foreignObject>', '</svg>'));

const icon = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Example 1.0 -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="icon" inkscape:version="1.2">
  <!-- shapes -->
  <defs>
    <linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" style="stop-opacity:1;stop-color:#ff0000"/></linearGradient>
    <clipPath id="c"><rect width="24" height="24"/></clipPath>
  </defs>
  <path d="M12 2L2 7l10 5 10-5-10-5z" fill-rule="evenodd" clip-path="url(#c)"/>
  <use xlink:href="#g" xml:space="preserve"/>
  <text x="1" y="2" font-family="Arial" text-anchor="middle">Hi there</text>
</svg>`;
const iconBody = [
  '  <defs>',
  '    <linearGradient id="g" gradientUnits="userSpaceOnUse">',
  // 84 columns on one line at this depth, so the attributes break.
  '      <stop',
  '        offset="0"',
  '        stopColor="#fff"',
  "        style={{ stopOpacity: 1, stopColor: '#ff0000' }}",
  '      />',
  '    </linearGradient>',
  '    <clipPath id="c">',
  '      <rect width="24" height="24" />',
  '    </clipPath>',
  '  </defs>',
  '  <path d="M12 2L2 7l10 5 10-5-10-5z" fillRule="evenodd" clipPath="url(#c)" />',
  '  <use xlinkHref="#g" xmlSpace="preserve" />',
  '  <text x="1" y="2" fontFamily="Arial" textAnchor="middle">Hi there</text>',
];
const iconAttrs = ['xmlns="http://www.w3.org/2000/svg"', 'xmlnsXlink="http://www.w3.org/1999/xlink"', 'width="24"', 'height="24"', 'viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'strokeWidth="2"', 'strokeLinecap="round"', 'className="icon"'];
const indentBy = (n) => (l) => ' '.repeat(n) + l;
eq('svg: bare JSX, comments kept', svg(icon, { comments: true }), {
  code: lines('<svg', ...iconAttrs.map(indentBy(2)), '>', '  {/* shapes */}', ...iconBody, '</svg>'),
  notes: ['Left out, because JSX cannot express them: inkscape:version.'],
});
eq(
  'svg: TypeScript component with spread props',
  svg(icon, { spreadProps: true, component: { name: 'arrow-left', typescript: true } }).code,
  lines(
    "import type { SVGProps } from 'react';",
    '',
    'export default function ArrowLeft(props: SVGProps<SVGSVGElement>) {',
    '  return (',
    '    <svg',
    ...iconAttrs.map(indentBy(6)),
    '      {...props}',
    '    >',
    ...iconBody.map(indentBy(4)),
    '    </svg>',
    '  );',
    '}'
  )
);
eq('svg: JavaScript component, with and without props', [svg('<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>', { spreadProps: true, component: { name: 'Dot' } }).code, svg('<svg viewBox="0 0 1 1"/>', { component: { name: 'Dot', typescript: true } }).code], [
  lines('export default function Dot(props) {', '  return (', '    <svg viewBox="0 0 1 1" {...props}>', '      <path d="M0 0" />', '    </svg>', '  );', '}'),
  lines('export default function Dot() {', '  return (', '    <svg viewBox="0 0 1 1" />', '  );', '}'),
]);
eq('svg: style element and CDATA', svg('<svg><style><![CDATA[ .a{fill:red} ]]></style><text>a &lt; b</text></svg>').code, lines('<svg>', '  <style>{`.a{fill:red}`}</style>', '  <text>a &lt; b</text>', '</svg>'));
// Every conversion above must be accepted by a JSX parser.
for (const [name, code] of Object.entries({
  form: html('<label for="e" class="f">E</label><input id="e" value="a" required><button onclick="send()" style="margin: 0">Send</button>').code,
  text: html('<p>if (a &lt; b) { return a &amp;&amp; b; } &amp;copy;</p><pre>a\n {b}</pre><!-- c -->').code,
  care: html(`<a title='He said "hi"' data-x="it's &quot;q&quot;" data-n="a\nb">x</a><style>.a{b:"\`\${c}"}</style>`).code,
  component: svg(icon, { spreadProps: true, component: { name: 'Icon', typescript: true } }).code,
})) {
  const source = name === 'component' ? code : `const x = (\n${code}\n);`;
  const diagnostics = ts.transpileModule(source, { compilerOptions: { ...compilerOptions, jsx: ts.JsxEmit.Preserve }, fileName: 'x.tsx', reportDiagnostics: true }).diagnostics;
  eq(`jsx output parses (${name})`, diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')), []);
}

/* ---- SVG optimizer ----------------------------------------------------- */

const { svgoConfig } = await loadFromPage('src/pages/Text-Utilities/SvgOptimizer.tsx', 'interface Options', ['svgoConfig']);
const defaults = { multipass: true, precision: 3, keepViewBox: true, removeDimensions: false, pretty: false };
eq('svgo config: defaults', svgoConfig(defaults), { multipass: true, floatPrecision: 3, plugins: ['preset-default'], js2svg: { pretty: false, indent: 2 } });
eq('svgo config: plugins per option', [svgoConfig({ ...defaults, keepViewBox: false }).plugins, svgoConfig({ ...defaults, removeDimensions: true }).plugins, svgoConfig({ ...defaults, keepViewBox: false, removeDimensions: true }).plugins], [
  ['preset-default', 'removeViewBox'],
  ['preset-default', 'removeDimensions'],
  ['preset-default', 'removeDimensions'],
]);
const drawing = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Example -->
<svg xmlns="http://www.w3.org/2000/svg" width="24px" height="24px" viewBox="0 0 24 24" version="1.1">
  <title>icon</title>
  <g id="Page-1" stroke="none" fill="none">
    <path d="M 12.000000,2.123456 L 2.000000,7.000000 L 12.000000,12.000000 L 22.000000,7.000000 Z" fill="#FF0000"></path>
  </g>
</svg>`;
const run = (o) => optimize(drawing, svgoConfig({ ...defaults, ...o })).data;
eq('svgo: defaults keep the viewBox', run({}), '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><title>icon</title><path fill="red" d="M12 2.123 2 7l10 5 10-5Z"/></svg>');
eq('svgo: precision 1, viewBox removed', run({ precision: 1, keepViewBox: false }), '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><title>icon</title><path fill="red" d="M12 2.1 2 7l10 5 10-5Z"/></svg>');
eq('svgo: remove dimensions, prettify', run({ removeDimensions: true, pretty: true }), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  <title>icon</title>\n  <path fill="red" d="M12 2.123 2 7l10 5 10-5Z"/>\n</svg>\n');
throws('svgo: broken markup is an error with a position', () => optimize('<svg><g></svg>', svgoConfig(defaults)), /1:14: Unexpected close tag/);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
