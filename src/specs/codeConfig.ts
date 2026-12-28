import yaml from 'js-yaml';
import { valid, validRange } from 'semver';
import { area, check, linesOf, num, select, text, type Specs } from './engine';

const bytes = (s: string) => new TextEncoder().encode(s).length;
const dump = (o: unknown) => yaml.dump(o, { lineWidth: -1, noRefs: true });
const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);

/* ---- .env --------------------------------------------------------------- */

const SAFE = /^(true|false|yes|no|on|off|-?\d{1,6}(\.\d{1,6})?|localhost|127\.0\.0\.1|0\.0\.0\.0|development|production|staging|test|debug|info|warn|error)$/i;
const SECRET = /secret|token|pass|pwd|key|auth|credential|private|salt|signature/i;
/** Where the quote that opens `s` closes, looking from `from`, or -1. */
const closing = (s: string, from: number) => {
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === s[0]) return j;
  }
  return -1;
};

/* ---- PHP serialize ------------------------------------------------------ */

function unserialize(src: string): unknown {
  const B = new TextEncoder().encode(src);
  const dec = new TextDecoder();
  let i = 0;
  const until = (c: string) => {
    const j = B.indexOf(c.charCodeAt(0), i);
    if (j < 0) throw new Error(`A “${c}” is missing after position ${i}.`);
    const t = dec.decode(B.subarray(i, j));
    i = j + 1;
    return t;
  };
  const expect = (c: string) => {
    if (B[i] !== c.charCodeAt(0)) throw new Error(`There should be a “${c}” at position ${i}.`);
    i++;
  };
  const int = (end: string) => {
    const at = i;
    const t = until(end);
    if (!/^[+-]?\d+$/.test(t)) throw new Error(`There should be a whole number at position ${at}.`);
    return Number(t);
  };
  const str = () => {
    const at = i;
    const n = int(':');
    expect('"');
    if (B[i + n] !== 34) throw new Error(`The text at position ${at} is not ${n} bytes long. Its length was counted wrongly or the data was edited by hand.`);
    const t = dec.decode(B.subarray(i, i + n));
    i += n + 1;
    return t;
  };
  const body = (n: number, depth: number) => {
    expect('{');
    const list: [string | number, unknown][] = [];
    for (let k = 0; k < n; k++) {
      const at = i;
      const key = value(depth);
      if (typeof key !== 'string' && typeof key !== 'number') throw new Error(`The key at position ${at} must be text or a whole number.`);
      list.push([key, value(depth)]);
    }
    expect('}');
    return list;
  };
  const value = (depth: number): unknown => {
    if (depth > 200) throw new Error('The data is nested more than 200 levels deep.');
    const at = i;
    if (i >= B.length) throw new Error(`The data ends too early, at position ${i}.`);
    const t = String.fromCharCode(B[i++]);
    if (t === 'N') { expect(';'); return null; }
    expect(':');
    if (t === 'b') return int(';') !== 0;
    if (t === 'i') return int(';');
    if (t === 'd') {
      const raw = until(';');
      if (/^-?INF$|^NAN$/.test(raw)) return raw;
      if (!raw.trim() || !Number.isFinite(Number(raw))) throw new Error(`There should be a number at position ${at + 2}.`);
      return Number(raw);
    }
    if (t === 's') { const v = str(); expect(';'); return v; }
    if (t === 'a') {
      const list = body(int(':'), depth + 1);
      return list.every(([k], j) => k === j) ? list.map(([, v]) => v) : Object.fromEntries(list);
    }
    if (t === 'O') {
      const cls = str();
      expect(':');
      // Private and protected properties carry a prefix between two zero bytes.
      return Object.fromEntries([['__class', cls], ...body(int(':'), depth + 1).map(([k, v]) => [String(k).replace(/^\0[^\0]*\0/, ''), v])]);
    }
    throw new Error(`The type “${t}” at position ${at} is not supported. Only s, i, d, b, N, a and O are read.`);
  };
  const v = value(0);
  if (i !== B.length) throw new Error(`The value is complete at position ${i}, but more text follows.`);
  return v;
}

function serialize(v: unknown): string {
  if (v === null) return 'N;';
  if (typeof v === 'boolean') return `b:${v ? 1 : 0};`;
  // ponytail: whole numbers past 2^53 lose digits in JSON.parse; read them as text if that ever matters.
  if (typeof v === 'number') return Number.isSafeInteger(v) ? `i:${v};` : `d:${v};`;
  if (typeof v === 'string') return `s:${bytes(v)}:"${v}";`;
  if (Array.isArray(v)) return `a:${v.length}:{${v.map((x, i) => `i:${i};${serialize(x)}`).join('')}}`;
  const o = v as Record<string, unknown>;
  const cls = typeof o.__class === 'string' ? o.__class : null;
  const list = Object.entries(o).filter(([k]) => cls === null || k !== '__class');
  // PHP turns array keys that look like whole numbers into integers; property names stay text.
  const inner = list.map(([k, x]) => `${cls === null && /^(0|-?[1-9]\d{0,14})$/.test(k) ? `i:${k}` : `s:${bytes(k)}:"${k}"`};${serialize(x)}`).join('');
  return cls === null ? `a:${list.length}:{${inner}}` : `O:${bytes(cls)}:"${cls}":${list.length}:{${inner}}`;
}

/* ---- GitHub Actions ----------------------------------------------------- */

const GH: Record<string, { v: string[]; key: string }> = {
  node: { v: ['22', '24'], key: 'node-version' },
  python: { v: ['3.13', '3.14'], key: 'python-version' },
  go: { v: ['oldstable', 'stable'], key: 'go-version' },
  rust: { v: ['stable'], key: 'rust' },
  java: { v: ['17', '21'], key: 'java-version' },
  php: { v: ['8.3', '8.4'], key: 'php-version' },
  ruby: { v: ['3.3', '3.4'], key: 'ruby-version' },
  // One version: without a global.json the runner builds with its newest SDK whatever the matrix says.
  dotnet: { v: ['10.0.x'], key: 'dotnet-version' },
};
type Step = Record<string, unknown>;
function ghSteps(l: string, pm: string, cache: boolean, lint: boolean, test: boolean, build: boolean): Step[] {
  const M = `\${{ matrix.${GH[l].key} }}`;
  const run = (name: string, cmd: string | false): Step[] => (cmd ? [{ name, run: cmd }] : []);
  const store = (path: string, files: string): Step[] => (cache ? [{ name: 'Cache dependencies', uses: 'actions/cache@v4', with: { path, key: `\${{ runner.os }}-${l}-${M}-\${{ hashFiles('${files}') }}` } }] : []);
  const S: Step[] = [{ uses: 'actions/checkout@v4' }];
  if (l === 'node') {
    const x = { npm: ['npm ci', 'npm run lint', 'npm test', 'npm run build'], pnpm: ['pnpm install --frozen-lockfile', 'pnpm lint', 'pnpm test', 'pnpm build'], yarn: ['yarn install --frozen-lockfile', 'yarn lint', 'yarn test', 'yarn build'] }[pm]!;
    if (pm === 'pnpm') S.push({ uses: 'pnpm/action-setup@v4', with: { version: 10 } });
    S.push({ uses: 'actions/setup-node@v4', with: { 'node-version': M, ...(cache ? { cache: pm } : {}) } }, ...run('Install', x[0]), ...run('Lint', lint && x[1]), ...run('Test', test && x[2]), ...run('Build', build && x[3]));
  } else if (l === 'python')
    S.push({ uses: 'actions/setup-python@v5', with: { 'python-version': M, ...(cache ? { cache: 'pip' } : {}) } }, ...run('Install', 'python -m pip install --upgrade pip\npip install -r requirements.txt'), ...run('Lint', lint && 'pip install ruff\nruff check .'), ...run('Test', test && 'pip install pytest\npytest'), ...run('Build', build && 'pip install build\npython -m build'));
  else if (l === 'go')
    S.push({ uses: 'actions/setup-go@v5', with: { 'go-version': M, ...(cache ? {} : { cache: false }) } }, ...run('Lint', lint && 'go vet ./...'), ...run('Test', test && 'go test ./...'), ...run('Build', build && 'go build ./...'));
  else if (l === 'rust')
    S.push(...run('Set up Rust', `rustup toolchain install ${M} --profile minimal --component clippy\nrustup default ${M}`), ...store('~/.cargo/registry\n~/.cargo/git\ntarget', '**/Cargo.lock'), ...run('Lint', lint && 'cargo clippy --all-targets -- -D warnings'), ...run('Test', test && 'cargo test'), ...run('Build', build && 'cargo build --release'));
  else if (l === 'java')
    S.push({ uses: 'actions/setup-java@v4', with: { distribution: 'temurin', 'java-version': M, ...(cache ? { cache: 'maven' } : {}) } }, ...run('Test', test && 'mvn -B test'), ...run('Build', build && 'mvn -B package -DskipTests'));
  else if (l === 'php')
    S.push({ uses: 'shivammathur/setup-php@v2', with: { 'php-version': M } }, ...store('vendor', '**/composer.lock'), ...run('Install', 'composer install --prefer-dist --no-progress'), ...run('Lint', lint && 'composer validate --strict'), ...run('Test', test && 'vendor/bin/phpunit'));
  else if (l === 'ruby')
    S.push({ uses: 'ruby/setup-ruby@v1', with: { 'ruby-version': M, ...(cache ? { 'bundler-cache': true } : {}) } }, ...run('Install', !cache && 'bundle install'), ...run('Lint', lint && 'bundle exec rubocop'), ...run('Test', test && 'bundle exec rake test'));
  else
    S.push({ uses: 'actions/setup-dotnet@v4', with: { 'dotnet-version': M } }, ...store('~/.nuget/packages', '**/*.csproj'), ...run('Install', 'dotnet restore'), ...run('Lint', lint && 'dotnet format --verify-no-changes --no-restore'), ...run('Build', build && 'dotnet build --no-restore --configuration Release'), ...run('Test', test && (build ? 'dotnet test --no-build --configuration Release' : 'dotnet test --no-restore')));
  return S;
}

/* ---- Kubernetes --------------------------------------------------------- */

const QTY: Record<string, number> = { '': 1, m: 1e-3, k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18, Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, Pi: 2 ** 50, Ei: 2 ** 60 };
const qty = (v: string) => {
  const m = /^(\d+(?:\.\d+)?)(m|k|[MGTPE]|[KMGTPE]i)?$/.exec(v);
  return m ? Number(m[1]) * QTY[m[2] ?? ''] : NaN;
};
const quantity = (v: string, error: string) => {
  const t = v.trim();
  if (t && Number.isNaN(qty(t))) throw new Error(error);
  return t;
};
const LABEL = '[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?';

/* ---- README ------------------------------------------------------------- */

const anchor = (h: string) => h.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
function readme(p: { name: string; desc: string; install: string; usage: string; features: string[]; licence: string; repo: string; badges: string[]; toc: boolean; contributing: boolean }): { text: string; sections: string[] } {
  const fence = (code: string, lang = '') => {
    const f = '`'.repeat(Math.max(3, ...(code.match(/`+/g) ?? []).map((x) => x.length + 1)));
    return `${f}${lang}\n${code}\n${f}`;
  };
  const parts: [string, string][] = [];
  if (p.features.length) parts.push(['Features', p.features.map((f) => `- ${f}`).join('\n')]);
  if (p.install) parts.push(['Installation', fence(p.install, 'sh')]);
  if (p.usage) parts.push(['Usage', fence(p.usage)]);
  if (p.contributing) parts.push(['Contributing', `Issues and pull requests are welcome.${p.repo ? ` Open one at https://github.com/${p.repo}/issues.` : ''} For a large change, please open an issue first to talk it through.`]);
  if (p.licence !== 'none') parts.push(['License', `Released under the ${p.licence} license. See [LICENSE](LICENSE).`]);
  const head = [`# ${p.name}`, ...(p.badges.length ? [p.badges.join(' ')] : []), ...(p.desc ? [p.desc] : [])];
  const toc = p.toc && parts.length ? [`## Contents\n\n${parts.map(([h]) => `- [${h}](#${anchor(h)})`).join('\n')}`] : [];
  return { text: `${[...head, ...toc, ...parts.map(([h, b]) => `## ${h}\n\n${b}`)].join('\n\n')}\n`, sections: parts.map(([h]) => h) };
}

/* ---- .dockerignore ------------------------------------------------------ */

// Patterns are tied to the top of the build context, so anything that can sit deeper starts with **/.
const IGNORE: [key: string, title: string, lines: string][] = [
  ['gi', 'Git', '.git\n.gitignore\n.gitattributes'],
  ['en', 'Secrets and local settings', '**/.env\n**/.env.*\n!**/.env.example\n**/*.pem\n**/*.key'],
  ['ed', 'Editors and operating systems', '.vscode\n.idea\n**/*.swp\n**/.DS_Store\n**/Thumbs.db'],
  ['ci', 'CI and Docker files', '.github\n.gitlab-ci.yml\n.circleci\n**/Dockerfile*\n**/.dockerignore\n**/docker-compose*.yml\n**/compose*.yml'],
  ['do', 'Documentation', '**/*.md\ndocs\nLICENSE'],
  ['te', 'Tests', 'test\ntests\n**/__tests__\n**/*.test.*\n**/*.spec.*\ncoverage'],
  ['no', 'Node.js', '**/node_modules\n**/npm-debug.log*\n**/yarn-error.log*\n.pnpm-store\ndist\nbuild\n.next\n.nuxt\n.cache\ncoverage'],
  ['py', 'Python', '**/__pycache__\n**/*.py[cod]\n.venv\nvenv\n.pytest_cache\n.mypy_cache\n.ruff_cache\n**/*.egg-info\n.tox\ndist\nbuild'],
  ['go', 'Go', 'bin\n**/*.exe\n**/*.test\n**/*.out'],
  ['rs', 'Rust', '**/target'],
  ['ja', 'Java', '**/target\n**/build\n.gradle\n**/*.class'],
  ['ph', 'PHP', 'vendor\n.phpunit.result.cache\n.php-cs-fixer.cache'],
  ['rb', 'Ruby', '.bundle\nvendor/bundle\nlog\ntmp\n**/*.gem'],
  ['dn', '.NET', '**/bin\n**/obj\n**/*.user\n.vs\n**/TestResults'],
];

/* ---- Dependabot --------------------------------------------------------- */

const ECOSYSTEMS = ['npm', 'pip', 'docker', 'github-actions', 'gomod', 'cargo', 'composer', 'bundler', 'maven', 'gradle', 'nuget'];

const specs: Specs = {
  'env-example-generator': {
    fields: [
      area('e', '.env file', '# Server\nPORT=3000\nNODE_ENV=development\nDEBUG=false\n\n# Database\nDATABASE_URL="postgres://app:s3cret@db.example.com:5432/app"\nexport REDIS_HOST=localhost\n\n# Payments\nSTRIPE_SECRET_KEY=sk_test_abc123 # from the dashboard\nMAIL_FOOTER="Example Bikes\n1 High Street"', { rows: 10 }),
      select('p', 'Replace values with', [['none', 'Nothing'], ['key', 'A placeholder such as your_api_key'], ['x', 'changeme']]),
      check('k', 'Keep values that are clearly not secret', true),
    ],
    run: ({ s, b }) => {
      const L = linesOf(s.e);
      const out: string[] = [];
      const seen = new Set<string>();
      const twice = new Set<string>();
      let [keys, removed, kept] = [0, 0, 0];
      for (let i = 0; i < L.length; i++) {
        const line = L[i];
        if (!line.trim() || line.trim().startsWith('#')) { out.push(line); continue; }
        const m = /^(\s*(?:export\s+)?)([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(line);
        if (!m) throw new Error(`Line ${i + 1} is not KEY=value, a comment or blank. Fix it or take it out.`);
        const [, pre, key] = m;
        let rest = m[3];
        let value: string;
        let comment: string;
        if (/^["'`]/.test(rest)) {
          const first = i + 1;
          let from = 1;
          let end = closing(rest, from);
          while (end < 0) {
            if (++i >= L.length) throw new Error(`Line ${first} opens a quote that is never closed.`);
            from = rest.length + 1;
            rest += `\n${L[i]}`;
            end = closing(rest, from);
          }
          value = rest.slice(1, end);
          comment = rest.slice(end + 1).trim();
        } else {
          const h = rest.search(/\s#/);
          value = (h < 0 ? rest : rest.slice(0, h)).trim();
          comment = h < 0 ? '' : rest.slice(h).trim();
        }
        // Anything after a closing quote that is not a comment could be part of a secret.
        if (!comment.startsWith('#')) comment = '';
        keys++;
        if (seen.has(key)) twice.add(key);
        seen.add(key);
        let put = '';
        if (value && b.k && SAFE.test(value) && !SECRET.test(key)) { put = value; kept++; }
        else if (value) { put = s.p === 'key' ? `your_${key.toLowerCase()}` : s.p === 'x' ? 'changeme' : ''; removed++; }
        out.push(`${pre}${key}=${put}${comment ? ` ${comment}` : ''}`);
      }
      if (!keys) throw new Error('There is no KEY=value line in the text.');
      return { rows: [['Keys', keys], ['Values removed', removed], ['Values kept', kept]], text: `${out.join('\n')}\n`, textLabel: '.env.example', file: 'env.example.txt', note: twice.size ? `These keys appear more than once: ${[...twice].join(', ')}. Most loaders use the last one.` : undefined };
    },
    lead: 'Values removed',
    about: {
      seo: '.env.example Generator: Strip Secrets from .env',
      intro: 'A .env.example generator that takes the values out of your .env and keeps the keys, comments and order, so the file is safe to commit.',
      notes: [
        'Comments, blank lines, the order of the keys and any export in front of a key stay as they are.',
        'Values in quotes may run over several lines, and a comment after a value is kept.',
        'With the box ticked, a value stays when it is true, false, a number of up to six digits, localhost or a name such as development, and the key does not sound secret. Keys that hold words such as key, token, secret or password always lose their value.',
        'Read the result before you commit it. A comment can hold a secret too, and comments are not changed.',
      ],
      example: 'PORT=3000\nAPI_KEY=abc123\n\nPORT=3000\nAPI_KEY=',
      faq: [
        ['What is a .env.example file for?', 'It lists every variable the project needs, without the real values. A new developer copies it to .env and fills it in.'],
        ['Is my .env sent anywhere?', 'No. The text is read in this tab only and nothing is uploaded.'],
        ['Why does it refuse a line?', 'A line that is not KEY=value, a comment or blank could be part of a secret, so it is not passed through. Fix it or remove it.'],
      ],
    },
  },
  'php-serialize-converter': {
    fields: [
      area('t', 'PHP serialized text or JSON', 'a:4:{s:4:"name";s:5:"Café";s:6:"active";b:1;s:5:"sizes";a:2:{i:0;i:150;i:1;i:300;}s:5:"owner";O:8:"stdClass":1:{s:2:"id";i:7;}}', { rows: 6 }),
      select('d', 'Direction', [['auto', 'Detect'], ['p', 'PHP to JSON'], ['j', 'JSON to PHP']]),
    ],
    run: ({ s }) => {
      const src = s.t.trim();
      const php = s.d === 'p' || (s.d === 'auto' && /^([aOsidb]:|N;)/.test(src));
      if (php) {
        const t = JSON.stringify(unserialize(src), null, 2);
        return { rows: [['Read as', 'PHP serialized'], ['Result', `${bytes(t).toLocaleString('en')} bytes`]], text: t, textLabel: 'JSON', file: 'data.json' };
      }
      let v: unknown;
      try { v = JSON.parse(src); } catch { throw new Error(s.d === 'j' ? 'The JSON is not valid. Check the quotes, commas and brackets.' : 'This is neither PHP serialized text nor valid JSON. Serialized text starts like a:2:{ or s:5:".'); }
      const t = serialize(v);
      return { rows: [['Read as', 'JSON'], ['Result', `${bytes(t).toLocaleString('en')} bytes`]], text: t, textLabel: 'PHP serialized', file: 'serialized.txt' };
    },
    lead: false,
    about: {
      seo: 'PHP Unserialize to JSON and JSON to Serialize',
      intro: 'A PHP serialize converter that turns serialized data, such as a WordPress option value, into readable JSON and turns JSON back into serialized text.',
      notes: [
        'It reads text (s), whole numbers (i), decimals (d), true and false (b), null (N), arrays (a) and objects (O), nested as deep as 200 levels.',
        'An array whose keys run 0, 1, 2 becomes a JSON list. Any other array becomes a JSON object. A PHP object becomes a JSON object with its class name under __class.',
        'Text lengths are counted in bytes of UTF-8, as PHP does. When a length is wrong, the error gives the position, which is the usual damage after a search and replace in a database.',
        'References (r, R), custom serialisation (C) and enums (E) are not read. Whole numbers above 2 to the power 53 lose digits. JSON objects list keys that are whole numbers first, so the order of a mixed array can change.',
      ],
      example: 'a:2:{i:0;s:3:"red";i:1;s:4:"blue";}\n["red", "blue"]',
      faq: [
        ['Why does unserialize() fail after I changed a web address in the database?', 'Each text carries its length in bytes. A plain search and replace changes the text but not the number. Convert to JSON here, edit, and convert back to get correct lengths.'],
        ['Is it safe to paste data from a live site?', 'Nothing leaves this tab, and no PHP runs, so objects in the data cannot start any code.'],
        ['What happens to private properties?', 'PHP marks them with a prefix between two zero bytes. The prefix is dropped, so only the property name is shown.'],
      ],
    },
  },
  'github-actions-workflow-generator': {
    fields: [
      select('l', 'Language', [['node', 'Node.js'], ['python', 'Python'], ['go', 'Go'], ['rust', 'Rust'], ['java', 'Java (Maven)'], ['php', 'PHP'], ['ruby', 'Ruby'], ['dotnet', '.NET']]),
      text('v', 'Versions', '', { optional: true, hint: 'Separated by commas. Blank uses current versions of the language.' }),
      select('m', 'Package manager', ['npm', 'pnpm', 'yarn'], 'npm', { when: (r) => r.l === 'node' }),
      text('b', 'Branches', 'main', { optional: true, hint: 'Blank runs on every branch.' }),
      check('pu', 'Run on push', true),
      check('pr', 'Run on pull requests', true),
      check('li', 'Lint', true),
      check('te', 'Test', true),
      check('bu', 'Build', true),
      check('ca', 'Cache dependencies', true),
    ],
    run: ({ s, b }) => {
      const versions = s.v.trim() ? [...new Set(words(s.v))] : GH[s.l].v;
      if (versions.length > 20 || versions.some((v) => !/^[\w.*/-]{1,20}$/.test(v))) throw new Error('Versions are up to 20 short names such as 22, 3.13 or stable, separated by commas.');
      const branches = words(s.b);
      if (branches.some((x) => !/^[\w.*/-]+$/.test(x))) throw new Error('A branch name may hold only letters, digits and the signs . / - _ *.');
      const events = [b.pu && 'push', b.pr && 'pull_request'].filter(Boolean) as string[];
      if (!events.length) throw new Error('Tick push, pull requests or both, or the workflow never runs.');
      const steps = ghSteps(s.l, s.m ?? 'npm', b.ca, b.li, b.te, b.bu);
      const doc = { name: 'CI', on: branches.length ? Object.fromEntries(events.map((e) => [e, { branches }])) : events, permissions: { contents: 'read' }, jobs: { build: { 'runs-on': 'ubuntu-latest', strategy: { 'fail-fast': false, matrix: { [GH[s.l].key]: versions } }, steps } } };
      return { rows: [['Jobs per run', versions.length], ['Steps in each', steps.length]], text: dump(doc).replace(/^'on':/m, 'on:'), textLabel: '.github/workflows/ci.yml', file: 'ci.yml' };
    },
    lead: false,
    about: {
      seo: 'GitHub Actions Workflow Generator (CI YAML)',
      intro: 'A GitHub Actions workflow generator that writes a CI file for Node, Python, Go, Rust, Java, PHP, Ruby or .NET with a version matrix and caching.',
      notes: [
        'Save the file as .github/workflows/ci.yml in your repository. It runs one job for each version in the list.',
        'It uses the official actions: checkout v4, setup-node v4, setup-python v5, setup-go v5, setup-java v4, setup-dotnet v4 and cache v4. PHP and Ruby use the setup actions their communities maintain, and pnpm uses its own.',
        'A step is left out where the language has no usual command for it: lint for Java, build for PHP and Ruby. The commands assume common tools, such as ruff and pytest for Python, so change them to match your project.',
        'With pnpm, remove the version line if package.json already names a packageManager. The job may only read the repository, which is enough for CI.',
      ],
      example: 'Node.js, 22 and 24, npm\nuses: actions/setup-node@v4',
      faq: [
        ['Why are the versions in quotes?', 'Without quotes YAML reads 3.10 as the number 3.1, and the job would install the wrong version.'],
        ['What does fail-fast: false do?', 'The other versions keep running when one fails, so you see every version that breaks.'],
        ['Does the cache need a lock file?', 'Yes. The setup actions build the cache key from package-lock.json, requirements.txt, pom.xml and the like, and stop with an error when none is found.'],
      ],
    },
  },
  'kubernetes-manifest-generator': {
    fields: [
      text('n', 'App name', 'web'),
      text('i', 'Image', 'ghcr.io/example/web:1.4.2'),
      num('r', 'Replicas', 2, { min: 0, max: 1000, int: true }),
      num('p', 'Container port', 3000, { min: 1, max: 65535, int: true }),
      area('e', 'Environment variables', 'NODE_ENV=production\nLOG_LEVEL=info', { rows: 3, optional: true, hint: 'One KEY=value on each line.' }),
      text('cr', 'CPU request', '100m', { optional: true }),
      text('cl', 'CPU limit', '500m', { optional: true }),
      text('mr', 'Memory request', '128Mi', { optional: true }),
      text('ml', 'Memory limit', '256Mi', { optional: true }),
      select('s', 'Service type', ['ClusterIP', 'NodePort', 'LoadBalancer']),
      text('h', 'Ingress host', 'web.example.com', { optional: true, hint: 'Blank leaves the Ingress out.' }),
      text('l', 'Health check path', '/healthz', { optional: true, hint: 'Blank leaves the probes out.' }),
    ],
    run: ({ n, s }) => {
      const name = s.n.trim();
      if (!new RegExp(`^(?![0-9])${LABEL}$`).test(name)) throw new Error('The app name may hold at most 63 lower-case letters, digits and hyphens. It must start with a letter and end with a letter or digit.');
      const image = s.i.trim();
      if (!/^[\w./:@-]+$/.test(image)) throw new Error('The image may hold only letters, digits and the signs . / : @ - _, as in nginx:1.27.');
      const env = linesOf(s.e).filter((l) => l.trim()).map((l, i) => {
        const m = /^\s*([A-Za-z_.-][\w.-]*)=(.*)$/.exec(l);
        if (!m) throw new Error(`Variable ${i + 1} must look like KEY=value.`);
        return { name: m[1], value: m[2].trim() };
      });
      const cr = quantity(s.cr, 'The CPU request is not a quantity. Write it like 250m or 0.5.');
      const cl = quantity(s.cl, 'The CPU limit is not a quantity. Write it like 500m or 1.');
      const mr = quantity(s.mr, 'The memory request is not a quantity. Write it like 128Mi or 1Gi.');
      const ml = quantity(s.ml, 'The memory limit is not a quantity. Write it like 256Mi or 1Gi.');
      if (cr && cl && qty(cl) < qty(cr)) throw new Error('The CPU limit is below the CPU request. Raise the limit or lower the request.');
      if (mr && ml && qty(ml) < qty(mr)) throw new Error('The memory limit is below the memory request. Raise the limit or lower the request.');
      const host = s.h.trim();
      if (host && !new RegExp(`^(?=.{1,253}$)${LABEL}(\\.${LABEL})*$`).test(host)) throw new Error('The Ingress host must be a domain in lower case, such as app.example.com, without https:// or a path.');
      const path = s.l.trim();
      if (path && !/^\/\S*$/.test(path)) throw new Error('The health check path must start with a slash and hold no spaces, as in /healthz.');
      const pick = (cpu: string, memory: string) => ({ ...(cpu ? { cpu } : {}), ...(memory ? { memory } : {}) });
      const resources = { ...(cr || mr ? { requests: pick(cr, mr) } : {}), ...(cl || ml ? { limits: pick(cl, ml) } : {}) };
      const labels = { 'app.kubernetes.io/name': name };
      const probe = { httpGet: { path, port: 'http' } };
      const container = { name, image, ports: [{ name: 'http', containerPort: n.p }], ...(env.length ? { env } : {}), ...(Object.keys(resources).length ? { resources } : {}), ...(path ? { livenessProbe: { ...probe, initialDelaySeconds: 10, periodSeconds: 10 }, readinessProbe: { ...probe, periodSeconds: 5 } } : {}) };
      const docs: { kind: string }[] = [
        { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name, labels }, spec: { replicas: n.r, selector: { matchLabels: labels }, template: { metadata: { labels }, spec: { containers: [container] } } } } as { kind: string },
        { apiVersion: 'v1', kind: 'Service', metadata: { name, labels }, spec: { type: s.s, selector: labels, ports: [{ name: 'http', port: 80, targetPort: 'http' }] } } as { kind: string },
        ...(host ? [{ apiVersion: 'networking.k8s.io/v1', kind: 'Ingress', metadata: { name, labels }, spec: { rules: [{ host, http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name, port: { name: 'http' } } } }] } }] } } as { kind: string }] : []),
      ];
      return { rows: [['Objects', docs.map((d) => d.kind).join(', ')], ['Apply with', `kubectl apply -f ${name}.yaml`]], text: docs.map(dump).join('---\n'), textLabel: 'YAML', file: `${name}.yaml` };
    },
    lead: false,
    about: {
      seo: 'Kubernetes YAML Generator: Deployment, Service',
      intro: 'A Kubernetes manifest generator that writes the Deployment, Service and Ingress YAML for one app, with matching labels, resources and health checks.',
      notes: [
        'The three objects share the label app.kubernetes.io/name, so the Service finds the pods and the Ingress finds the Service. The Service listens on port 80 and sends traffic to the container port.',
        'Names are checked against the rules Kubernetes applies: lower-case letters, digits and hyphens, at most 63 characters. Quantities such as 250m and 128Mi are checked, and a limit may not be below its request.',
        'Values of environment variables are written as text, so true and 3000 get quotes. Put passwords in a Secret, not here.',
        'It leaves out the namespace, TLS and the ingress class. Add ingressClassName if your cluster has no default class.',
      ],
      example: 'web, ghcr.io/example/web:1.4.2, 2 replicas\nkind: Deployment … kind: Service … kind: Ingress',
      faq: [
        ['What is the difference between a request and a limit?', 'The request is what the scheduler sets aside for the pod. The limit is the most it may use: above the memory limit the container is stopped, above the CPU limit it is slowed down.'],
        ['Which Service type do I need?', 'ClusterIP when an Ingress or other pods reach the app. LoadBalancer when the cloud should give it an address of its own. NodePort opens a port on every node.'],
        ['Why two probes on the same path?', 'The readiness probe decides whether the pod gets traffic. The liveness probe restarts a container that stops answering.'],
      ],
    },
  },
  'tsconfig-generator': {
    fields: [
      select('k', 'Project', [['node', 'Node.js app'], ['bundler', 'Browser app with a bundler'], ['react', 'React app with a bundler'], ['lib', 'Library that emits declarations']]),
      select('t', 'Target', ['ES2020', 'ES2022', 'ES2023', 'ESNext'], 'ES2022'),
      select('s', 'Strictness', [['strict', 'Strict'], ['stricter', 'Strict with extra checks'], ['loose', 'Loose']]),
      text('o', 'Source folder', 'src'),
      text('d', 'Output folder', 'dist', { when: (r) => r.k === 'node' || r.k === 'lib' }),
    ],
    run: ({ s }) => {
      const [src, out] = [s.o.trim().replace(/^\.\/|\/$/g, ''), (s.d ?? 'dist').trim().replace(/^\.\/|\/$/g, '')];
      if (!/^[\w./-]+$/.test(src) || !/^[\w./-]+$/.test(out)) throw new Error('A folder may hold only letters, digits, hyphens, dots and slashes.');
      const web = s.k === 'bundler' || s.k === 'react';
      if (!web && src === out) throw new Error('The output folder must differ from the source folder, or the compiler would write over your code.');
      const compilerOptions = {
        target: s.t,
        lib: web ? [s.t, 'DOM', 'DOM.Iterable'] : [s.t],
        module: web ? 'ESNext' : 'NodeNext',
        moduleResolution: web ? 'Bundler' : 'NodeNext',
        ...(s.k === 'react' ? { jsx: 'react-jsx' } : {}),
        ...(web ? { noEmit: true, useDefineForClassFields: true, resolveJsonModule: true } : { rootDir: src, outDir: out, sourceMap: true }),
        ...(s.k === 'lib' ? { declaration: true, declarationMap: true } : {}),
        strict: s.s !== 'loose',
        ...(s.s === 'stricter' ? { noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noImplicitOverride: true, noFallthroughCasesInSwitch: true, noUnusedLocals: true, noUnusedParameters: true } : {}),
        ...(s.s === 'loose' ? { allowJs: true } : {}),
        isolatedModules: true,
        esModuleInterop: true,
        forceConsistentCasingInFileNames: true,
        skipLibCheck: true,
      };
      return { rows: [['Module', compilerOptions.module], ['Module resolution', compilerOptions.moduleResolution]], text: `${JSON.stringify({ compilerOptions, include: [src] }, null, 2)}\n`, textLabel: 'tsconfig.json', file: 'tsconfig.json' };
    },
    lead: false,
    about: {
      seo: 'tsconfig.json Generator for Node, React, Libraries',
      intro: 'A tsconfig.json generator that writes TypeScript settings for a Node.js app, a browser or React app with a bundler, or a library with declarations.',
      notes: [
        'Node.js apps and libraries get module and moduleResolution NodeNext, which follow the type field of package.json. Apps with a bundler such as Vite get ESNext with Bundler and noEmit, as the bundler writes the files.',
        'Only pairs that TypeScript accepts together are written. The file holds no comments, so any tool that reads plain JSON can load it.',
        'Strict turns on the strict family of checks. The extra checks add noUncheckedIndexedAccess, exactOptionalPropertyTypes and warnings for unused names. Loose turns strict off and lets JavaScript files in.',
        'It leaves out paths, project references and the types list. With NodeNext, relative imports need the .js ending.',
      ],
      example: 'Node.js app, ES2022, strict\n"module": "NodeNext", "moduleResolution": "NodeNext"',
      faq: [
        ['Which target should I choose?', 'ES2022 runs on every Node.js version still supported and on current browsers. With a bundler the target matters little, as the bundler decides what is shipped.'],
        ['Why NodeNext and not CommonJS?', 'NodeNext reads the type field of package.json and checks imports the way Node.js resolves them. It writes CommonJS or ES modules to match.'],
        ['Why is skipLibCheck on?', 'It skips checking the declaration files of your dependencies. Builds are faster and clashes between two packages do not stop your own code.'],
      ],
    },
  },
  'readme-generator': {
    fields: [
      text('n', 'Project name', 'Bike Tracker'),
      text('d', 'Description', 'Track your rides and see your progress over time.', { optional: true }),
      text('i', 'Install command', 'npm install bike-tracker', { optional: true }),
      area('u', 'Usage', "import { track } from 'bike-tracker';\n\ntrack('ride.gpx');", { rows: 4, optional: true }),
      area('f', 'Features', 'Reads GPX and FIT files\nWorks offline\nExports to CSV', { rows: 3, optional: true, hint: 'One on each line.' }),
      select('l', 'Licence', [['MIT', 'MIT'], ['Apache-2.0', 'Apache 2.0'], ['GPL-3.0', 'GPL 3.0'], ['BSD-3-Clause', 'BSD 3-Clause'], ['ISC', 'ISC'], ['none', 'None']]),
      text('r', 'Repository', 'example/bike-tracker', { optional: true, hint: 'As owner/name on GitHub. Needed for the badges.' }),
      check('bl', 'Licence badge', false),
      check('bc', 'CI badge', false),
      check('t', 'Table of contents', false),
      check('c', 'Contributing section', true),
    ],
    run: ({ s, b }) => {
      const repo = s.r.trim().replace(/^https:\/\/github\.com\/|\.git$|\/$/g, '');
      if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Write the repository as owner/name, such as example/bike-tracker.');
      if (!repo && (b.bl || b.bc)) throw new Error('The badges need the repository as owner/name. Fill it in or untick the badges.');
      const badges = [...(b.bc ? [`![CI](https://img.shields.io/github/actions/workflow/status/${repo}/ci.yml)`] : []), ...(b.bl ? [`![License](https://img.shields.io/github/license/${repo})`] : [])];
      const r = readme({ name: s.n.trim(), desc: s.d.trim(), install: s.i.trim(), usage: s.u.trim(), features: linesOf(s.f).map((l) => l.trim().replace(/^[-*]\s+/, '')).filter(Boolean), licence: s.l, repo, badges, toc: b.t, contributing: b.c });
      return { rows: [['Sections', r.sections.length], ['Lines', r.text.split('\n').length - 1]], text: r.text, textLabel: 'README.md', file: 'README.md' };
    },
    lead: false,
    about: {
      seo: 'README Generator: README.md Template for GitHub',
      intro: 'A README generator that builds a clean README.md from your project name, description, install and usage commands, features, licence and badges.',
      notes: [
        'A section appears only when its field is filled in, so there are no empty headings to delete.',
        'Install and usage text go into code blocks. Features become a list, one line each.',
        'The badges are plain Markdown image links to shields.io for the repository you name. This page does not load them. The CI badge expects a workflow file called ci.yml.',
        'It writes the README only. The licence text itself belongs in a file called LICENSE.',
      ],
      example: 'Bike Tracker, npm install bike-tracker\n# Bike Tracker … ## Installation … ## Usage',
      faq: [
        ['What should a README hold?', 'What the project does, how to install it and how to use it, in that order. Most readers stop after the first screen.'],
        ['Do the badges work for a private repository?', 'No. shields.io can read public repositories only.'],
        ['Can I change the result?', 'Yes. It is plain Markdown. Edit the text in your editor, add sections such as a changelog or screenshots, and commit it.'],
      ],
    },
  },
  'dockerignore-generator': {
    fields: [
      check('no', 'Node.js', true), check('py', 'Python'), check('go', 'Go'), check('rs', 'Rust'), check('ja', 'Java'), check('ph', 'PHP'), check('rb', 'Ruby'), check('dn', '.NET'),
      check('gi', 'Git folder', true), check('en', 'Env files and keys', true), check('ed', 'Editor folders', true), check('ci', 'CI and Docker files', true), check('do', 'Documentation'), check('te', 'Tests'),
    ],
    run: ({ b }) => {
      const seen = new Set<string>();
      const blocks = IGNORE.filter(([k]) => b[k]).map(([, title, lines]) => {
        const fresh = lines.split('\n').filter((l) => !seen.has(l) && seen.add(l));
        return fresh.length ? `# ${title}\n${fresh.join('\n')}` : '';
      }).filter(Boolean);
      if (!blocks.length) throw new Error('Tick at least one box.');
      return { rows: [['Patterns', seen.size]], text: `${blocks.join('\n\n')}\n`, textLabel: '.dockerignore', file: 'dockerignore.txt' };
    },
    about: {
      seo: '.dockerignore Generator for Node, Python, Go',
      intro: 'A .dockerignore generator that keeps node_modules, build output, Git history, env files and editor clutter out of your Docker build context.',
      notes: [
        'Save it as .dockerignore, with the dot, next to the Dockerfile. Docker reads it before it sends the folder to the builder.',
        'Unlike .gitignore, a pattern counts from the top of the folder only. Patterns for things that can sit deeper, such as node_modules in a monorepo, start with **/.',
        'Env files are left out but .env.example is let through. Build folders such as dist and target are left out because the image should build them itself.',
        'Documentation and tests are off at first. Some builds need README.md, and a test stage needs the tests.',
      ],
      example: 'Node.js, Git folder\n**/node_modules\n.git',
      faq: [
        ['Why do I need a .dockerignore?', 'Without it COPY . . takes everything: the Git history, local packages and your .env with its passwords. Builds are slower and secrets end up in the image.'],
        ['Does it make the image smaller?', 'Yes, when the Dockerfile copies the whole folder. It also keeps the cache valid when only an ignored file changes.'],
        ['Can I ignore the Dockerfile itself?', 'Yes. Docker still reads it for the build, it only cannot be copied into the image.'],
      ],
    },
  },
  'dependabot-config-generator': {
    fields: [
      check('npm', 'npm', true), check('pip', 'pip'), check('docker', 'Docker', true), check('github-actions', 'GitHub Actions', true), check('gomod', 'Go modules'), check('cargo', 'Cargo'), check('composer', 'Composer'), check('bundler', 'Bundler'), check('maven', 'Maven'), check('gradle', 'Gradle'), check('nuget', 'NuGet'),
      text('d', 'Directory', '/', { hint: 'Where the package files are, from the top of the repository.' }),
      select('i', 'Check', [['daily', 'Every weekday'], ['weekly', 'Every week'], ['monthly', 'Every month']], 'weekly'),
      select('w', 'Day', [['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'], ['thursday', 'Thursday'], ['friday', 'Friday'], ['saturday', 'Saturday'], ['sunday', 'Sunday']], 'monday', { when: (r) => r.i === 'weekly' }),
      num('n', 'Open pull requests at most', 5, { min: 1, max: 100, int: true }),
      check('g', 'Group minor and patch updates', true),
    ],
    run: ({ n, s, b }) => {
      const dir = s.d.trim();
      if (!/^\/[\w./@-]*$/.test(dir)) throw new Error('The directory must start with a slash, such as / or /app, and hold no spaces.');
      const chosen = ECOSYSTEMS.filter((e) => b[e]);
      if (!chosen.length) throw new Error('Tick at least one ecosystem.');
      const updates = chosen.map((e) => ({
        'package-ecosystem': e,
        directory: e === 'github-actions' ? '/' : dir,
        schedule: { interval: s.i, ...(s.i === 'weekly' ? { day: s.w ?? 'monday' } : {}) },
        'open-pull-requests-limit': n.n,
        ...(b.g ? { groups: { 'minor-and-patch': { patterns: ['*'], 'update-types': ['minor', 'patch'] } } } : {}),
      }));
      return { rows: [['Ecosystems', chosen.length]], text: dump({ version: 2, updates }), textLabel: '.github/dependabot.yml', file: 'dependabot.yml' };
    },
    about: {
      seo: 'Dependabot Config Generator (dependabot.yml)',
      intro: 'A Dependabot config generator that writes .github/dependabot.yml for npm, pip, Docker, GitHub Actions and more, with schedule, limit and groups.',
      notes: [
        'Save the file as .github/dependabot.yml on the default branch. Dependabot then opens pull requests for outdated dependencies.',
        'Each ticked ecosystem gets its own entry with the same directory, schedule and limit. GitHub Actions always uses the directory /, where Dependabot looks in .github/workflows.',
        'With grouping on, minor and patch updates of one ecosystem arrive in a single pull request. Major updates still come one by one.',
        'It leaves out reviewers, labels, ignore rules and private registries. Add them to the entry that needs them.',
      ],
      example: 'npm, weekly on Monday\npackage-ecosystem: npm … interval: weekly',
      faq: [
        ['Does this also turn on security updates?', 'No. Security updates are a setting of the repository. This file controls version updates, and its groups apply to those.'],
        ['What does the limit do?', 'It caps how many version update pull requests one ecosystem may have open at once. Dependabot waits until you merge or close some.'],
        ['Which name do I use for pnpm or Yarn?', 'npm. That entry covers npm, pnpm and Yarn. In the same way pip covers Poetry and pip-compile.'],
      ],
    },
  },
  'package-json-generator': {
    fields: [
      text('n', 'Name', 'bike-tracker'),
      text('v', 'Version', '1.0.0'),
      text('d', 'Description', 'Track your rides and see your progress over time.', { optional: true }),
      text('e', 'Entry file', 'index.js', { optional: true }),
      select('t', 'Module type', [['module', 'ES modules'], ['commonjs', 'CommonJS']]),
      area('s', 'Scripts', 'test=node --test\nstart=node index.js', { rows: 3, optional: true, hint: 'One name=command on each line.' }),
      select('l', 'Licence', ['MIT', 'ISC', 'Apache-2.0', 'GPL-3.0-only', 'BSD-3-Clause', 'UNLICENSED']),
      text('a', 'Author', 'Asha Kumar', { optional: true }),
      text('r', 'Repository', 'example/bike-tracker', { optional: true, hint: 'As owner/name on GitHub, or a full https address.' }),
      text('k', 'Keywords', 'bike, gpx', { optional: true, hint: 'Separated by commas.' }),
      text('g', 'Node.js version', '>=22', { optional: true }),
      check('p', 'Private, never published', false),
    ],
    run: ({ s, b }) => {
      const name = s.n.trim();
      if (name.length > 214 || !/^(@[a-z0-9-][a-z0-9._-]*\/)?[a-z0-9-][a-z0-9._-]*$/.test(name) || name === 'node_modules' || name === 'favicon.ico') throw new Error('The name must be lower-case letters, digits, hyphens, dots and underscores, not start with a dot or underscore, and be at most 214 characters. A scope looks like @scope/name.');
      const version = valid(s.v.trim());
      if (!version) throw new Error('The version must be three numbers such as 1.0.0, with an optional tag such as 1.0.0-beta.1.');
      const engine = s.g.trim();
      if (engine && !validRange(engine)) throw new Error('The Node.js version must be a range such as >=22 or ^20.11.0.');
      const repo = s.r.trim();
      if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo) && !/^(git\+)?https:\/\/[^\s/]+\/\S+$/.test(repo)) throw new Error('Write the repository as owner/name or as a full https address.');
      const scripts = linesOf(s.s).filter((l) => l.trim()).map((l, i) => {
        const m = /^\s*([^=\s][^=]*?)\s*=\s*(.+)$/.exec(l);
        if (!m) throw new Error(`Script ${i + 1} must look like name=command.`);
        return [m[1], m[2].trim()];
      });
      const keywords = s.k.split(',').map((k) => k.trim()).filter(Boolean);
      const pkg = {
        name,
        version,
        ...(s.d.trim() ? { description: s.d.trim() } : {}),
        ...(keywords.length ? { keywords } : {}),
        license: s.l,
        ...(s.a.trim() ? { author: s.a.trim() } : {}),
        ...(repo ? { repository: { type: 'git', url: repo.includes('://') ? repo : `git+https://github.com/${repo}.git` } } : {}),
        ...(b.p ? { private: true } : {}),
        type: s.t,
        ...(s.e.trim() ? { main: s.e.trim() } : {}),
        ...(scripts.length ? { scripts: Object.fromEntries(scripts) } : {}),
        ...(engine ? { engines: { node: engine } } : {}),
      };
      return { rows: [['Fields', Object.keys(pkg).length]], text: `${JSON.stringify(pkg, null, 2)}\n`, textLabel: 'package.json', file: 'package.json' };
    },
    about: {
      seo: 'package.json Generator: Valid File for npm',
      intro: 'A package.json generator that checks the name and version against the npm rules and writes a valid file with type, scripts, licence and engines.',
      notes: [
        'The name follows the npm rules: lower case, at most 214 characters, no dot or underscore at the start, with an optional @scope/ in front.',
        'The version must be valid semantic versioning, and the Node.js version a valid range. Both are checked the way npm checks them.',
        'A repository written as owner/name becomes a GitHub address. Fields you leave blank are left out of the file.',
        'It does not look up whether the name is free on npm, and it adds no dependencies. Install those with npm install, which writes them into the file.',
      ],
      example: 'bike-tracker, 1.0.0, ES modules\n{ "name": "bike-tracker", "version": "1.0.0", "type": "module" }',
      faq: [
        ['Module or CommonJS?', 'ES modules for new code: files use import and export. Choose CommonJS when the code uses require and you do not want to change it.'],
        ['What does private do?', 'npm refuses to publish a package marked private. Use it for apps and sites that are never meant for the registry.'],
        ['Which licence name is valid?', 'An SPDX identifier such as MIT or Apache-2.0. UNLICENSED means nobody else may use the code, which is not the same as the Unlicense.'],
      ],
    },
  },
};

export default specs;
