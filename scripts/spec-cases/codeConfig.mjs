// Expected values: dotenv parsing rules, PHP serialize() output, the GitHub Actions and Kubernetes schemas.
import yaml from 'js-yaml';

const y = (f) => (o) => { const j = yaml.load(o.text); return f(j) || JSON.stringify(j); };
const docs = (f) => (o) => { const j = yaml.loadAll(o.text); return f(j) || JSON.stringify(j); };
const json = (f) => (o) => { const j = JSON.parse(o.text); return f(j) || JSON.stringify(j); };

export default {
  'env-example-generator': [
    [{}, { Keys: 7, 'Values removed': 3, 'Values kept': 4, text: '# Server\nPORT=3000\nNODE_ENV=development\nDEBUG=false\n\n# Database\nDATABASE_URL=\nexport REDIS_HOST=localhost\n\n# Payments\nSTRIPE_SECRET_KEY= # from the dashboard\nMAIL_FOOTER=\n' }],
    [{ e: 'API_KEY=123\nPORT = 8080\nNAME=\'a # b\' # c\nURL=http://x/#y', p: 'key' }, { text: 'API_KEY=your_api_key\nPORT=8080\nNAME=your_name # c\nURL=your_url\n', 'Values kept': 1 }],
    [{ e: 'A=1\nA=2\nB=', k: false, p: 'x' }, { text: 'A=changeme\nA=changeme\nB=\n', 'Values removed': 2, note: /more than once: A\./ }],
    [{ e: 'A="x\\"y"z secret' }, { text: 'A=\n' }],
    [{ e: 'CHAT_ID=1234567890\nTIMEOUT=30000\nAPI_TOKEN=1' }, { text: 'CHAT_ID=\nTIMEOUT=30000\nAPI_TOKEN=\n', 'Values removed': 2 }],
    [{ e: 'A=1\nnot a line' }, { error: /Line 2/ }],
    [{ e: 'A="open\nB=2' }, { error: /Line 1 opens a quote/ }],
  ],
  'php-serialize-converter': [
    [{}, json((j) => j.name === 'Café' && j.active === true && j.sizes.join() === '150,300' && j.owner.__class === 'stdClass' && j.owner.id === 7)],
    [{ t: '{"a":[1,2.5,null,true],"b":"héllo"}' }, { 'Read as': 'JSON', text: 'a:2:{s:1:"a";a:4:{i:0;i:1;i:1;d:2.5;i:2;N;i:3;b:1;}s:1:"b";s:6:"héllo";}' }],
    [{ t: '{"__class":"Foo","x":-1}' }, { text: 'O:3:"Foo":1:{s:1:"x";i:-1;}' }],
    [{ t: 'a:2:{i:5;s:1:"a";s:1:"k";d:0.5;}' }, json((j) => j[5] === 'a' && j.k === 0.5 && !Array.isArray(j))],
    [{ t: 's:4:"a";b";' }, { text: '"a\\";b"' }],
    [{ t: 'O:1:"A":1:{s:4:"\u0000*\u0000p";N;}' }, json((j) => j.p === null && j.__class === 'A')],
    [{ t: 's:5:"abc";' }, { error: /position 2 is not 5 bytes/ }],
    [{ t: 'a:1:{i:0;i:1;}x' }, { error: /position 14/ }],
    [{ t: 'hello', d: 'j' }, { error: /JSON is not valid/ }],
  ],
  'github-actions-workflow-generator': [
    [{}, y((j) => j.on.push.branches[0] === 'main' && j.on.pull_request.branches[0] === 'main' && j.jobs.build.strategy.matrix['node-version'].join() === '22,24' && j.jobs.build.steps[0].uses === 'actions/checkout@v4' && j.jobs.build.steps[1].uses === 'actions/setup-node@v4' && j.jobs.build.steps[1].with.cache === 'npm' && j.jobs.build.steps[1].with['node-version'] === '${{ matrix.node-version }}' && j.jobs.build.steps.map((s) => s.run).filter(Boolean).join() === 'npm ci,npm run lint,npm test,npm run build')],
    [{ l: 'python', v: '3.10, 3.12', b: '', pr: false, ca: false, bu: false }, y((j) => j.on.join() === 'push' && j.jobs.build.strategy.matrix['python-version'][0] === '3.10' && j.jobs.build.steps[1].uses === 'actions/setup-python@v5' && !('cache' in j.jobs.build.steps[1].with) && j.jobs.build.steps.length === 5)],
    [{ m: 'pnpm' }, y((j) => j.jobs.build.steps[1].uses === 'pnpm/action-setup@v4' && j.jobs.build.steps[2].with.cache === 'pnpm' && j.jobs.build.steps[3].run === 'pnpm install --frozen-lockfile')],
    [{ l: 'go' }, y((j) => j.jobs.build.steps[1].uses === 'actions/setup-go@v5' && j.jobs.build.strategy.matrix['go-version'].join() === 'oldstable,stable' && j.jobs.build.steps[3].run === 'go test ./...')],
    [{ l: 'dotnet' }, y((j) => j.jobs.build.steps.map((s) => s.name).filter(Boolean).join() === 'Cache dependencies,Install,Lint,Build,Test' && j.jobs.build.steps[2].with.key.includes("hashFiles('**/*.csproj')"))],
    [{ l: 'rust', li: false }, y((j) => j.jobs.build.steps[1].run.startsWith('rustup toolchain install ${{ matrix.rust }}') && j.jobs.build.steps[2].uses === 'actions/cache@v4' && j.permissions.contents === 'read')],
    [{ pu: false, pr: false }, { error: /never runs/ }],
    [{ v: '22; rm' }, { error: /Versions/ }],
  ],
  'kubernetes-manifest-generator': [
    [{}, docs((d) => d.length === 3 && d[0].apiVersion === 'apps/v1' && d[0].kind === 'Deployment' && d[0].spec.replicas === 2 && d[0].spec.selector.matchLabels['app.kubernetes.io/name'] === 'web' && d[0].spec.template.metadata.labels['app.kubernetes.io/name'] === 'web' && d[0].spec.template.spec.containers[0].ports[0].containerPort === 3000 && d[0].spec.template.spec.containers[0].env[0].value === 'production' && d[0].spec.template.spec.containers[0].resources.limits.memory === '256Mi' && d[0].spec.template.spec.containers[0].readinessProbe.httpGet.path === '/healthz' && d[1].apiVersion === 'v1' && d[1].spec.selector['app.kubernetes.io/name'] === 'web' && d[1].spec.ports[0].targetPort === 'http' && d[2].apiVersion === 'networking.k8s.io/v1' && d[2].spec.rules[0].host === 'web.example.com' && d[2].spec.rules[0].http.paths[0].backend.service.name === 'web')],
    [{ h: '', l: '', e: 'PORT=3000\nDEBUG=true\nEMPTY=', cr: '1', cl: '', mr: '', ml: '', s: 'LoadBalancer' }, docs((d) => d.length === 2 && d[1].spec.type === 'LoadBalancer' && d[0].spec.template.spec.containers[0].env[0].value === '3000' && d[0].spec.template.spec.containers[0].env[1].value === 'true' && d[0].spec.template.spec.containers[0].env[2].value === '' && d[0].spec.template.spec.containers[0].resources.requests.cpu === '1' && !('limits' in d[0].spec.template.spec.containers[0].resources) && !('livenessProbe' in d[0].spec.template.spec.containers[0]))],
    [{}, { Objects: 'Deployment, Service, Ingress', 'Apply with': 'kubectl apply -f web.yaml' }],
    [{ n: 'My_App' }, { error: /app name/ }],
    [{ n: '1web' }, { error: /start with a letter/ }],
    [{ mr: '1Gi', ml: '512Mi' }, { error: /memory limit is below/ }],
    [{ cl: '500mb' }, { error: /CPU limit is not a quantity/ }],
    [{ h: 'https://web.example.com' }, { error: /Ingress host/ }],
    [{ e: 'oops' }, { error: /Variable 1/ }],
  ],
  'tsconfig-generator': [
    [{}, json((j) => j.compilerOptions.module === 'NodeNext' && j.compilerOptions.moduleResolution === 'NodeNext' && j.compilerOptions.target === 'ES2022' && j.compilerOptions.strict === true && j.compilerOptions.outDir === 'dist' && j.compilerOptions.rootDir === 'src' && j.include[0] === 'src' && !('declaration' in j.compilerOptions) && !('noEmit' in j.compilerOptions))],
    [{ k: 'react', s: 'stricter', t: 'ESNext' }, json((j) => j.compilerOptions.jsx === 'react-jsx' && j.compilerOptions.module === 'ESNext' && j.compilerOptions.moduleResolution === 'Bundler' && j.compilerOptions.noEmit === true && j.compilerOptions.lib.join() === 'ESNext,DOM,DOM.Iterable' && j.compilerOptions.noUncheckedIndexedAccess === true && !('outDir' in j.compilerOptions))],
    [{ k: 'lib', s: 'loose', o: './lib/', d: 'out' }, json((j) => j.compilerOptions.declaration === true && j.compilerOptions.strict === false && j.compilerOptions.allowJs === true && j.compilerOptions.rootDir === 'lib' && j.compilerOptions.outDir === 'out')],
    [{ k: 'bundler' }, { Module: 'ESNext', 'Module resolution': 'Bundler' }],
    [{ o: 'a b' }, { error: /folder may hold/ }],
    [{ o: 'dist' }, { error: /differ/ }],
  ],
  'readme-generator': [
    [{}, { Sections: 5, text: /^# Bike Tracker\n\nTrack your rides and see your progress over time\.\n\n## Features\n\n- Reads GPX and FIT files\n- Works offline\n- Exports to CSV\n\n## Installation\n\n```sh\nnpm install bike-tracker\n```\n\n## Usage\n\n```\nimport[\s\S]*## License\n\nReleased under the MIT license\. See \[LICENSE\]\(LICENSE\)\.\n$/ }],
    [{ bl: true, bc: true, t: true, l: 'none', c: false, f: '', u: 'a ``` b' }, (o) => o.text.startsWith('# Bike Tracker\n\n![CI](https://img.shields.io/github/actions/workflow/status/example/bike-tracker/ci.yml) ![License](https://img.shields.io/github/license/example/bike-tracker)\n\n') && o.text.includes('## Contents\n\n- [Installation](#installation)\n- [Usage](#usage)\n\n') && o.text.includes('````\na ``` b\n````') && !o.text.includes('## License') && !o.text.includes('## Features')],
    [{ r: 'https://github.com/a/b.git', bl: true }, { text: /github\/license\/a\/b\)/ }],
    [{ r: '', bl: true }, { error: /badges need/ }],
    [{ r: 'a b' }, { error: /owner\/name/ }],
  ],
  'dockerignore-generator': [
    [{}, (o) => o.rows[0][1] === 30 && o.text.startsWith('# Git\n.git\n.gitignore\n.gitattributes\n\n# Secrets and local settings\n**/.env\n**/.env.*\n!**/.env.example\n') && o.text.includes('\n\n# Node.js\n**/node_modules\n') && !o.text.includes('# Python')],
    [{ rs: true, ja: true, gi: false, en: false, ed: false, ci: false, no: false }, { Patterns: 4, text: '# Rust\n**/target\n\n# Java\n**/build\n.gradle\n**/*.class\n' }],
    [{ gi: false, en: false, ed: false, ci: false, no: false }, { error: /at least one/ }],
  ],
  'dependabot-config-generator': [
    [{}, y((j) => j.version === 2 && j.updates.map((u) => u['package-ecosystem']).join() === 'npm,docker,github-actions' && j.updates[0].directory === '/' && j.updates[0].schedule.interval === 'weekly' && j.updates[0].schedule.day === 'monday' && j.updates[0]['open-pull-requests-limit'] === 5 && j.updates[0].groups['minor-and-patch']['update-types'].join() === 'minor,patch')],
    [{ d: '/app', i: 'daily', g: false, n: 10, pip: true, npm: false, docker: false }, y((j) => j.updates.length === 2 && j.updates[0]['package-ecosystem'] === 'pip' && j.updates[0].directory === '/app' && !('day' in j.updates[0].schedule) && !('groups' in j.updates[0]) && j.updates[1].directory === '/' && j.updates[1]['open-pull-requests-limit'] === 10)],
    [{ npm: false, docker: false, 'github-actions': false }, { error: /at least one/ }],
    [{ d: 'app' }, { error: /slash/ }],
  ],
  'package-json-generator': [
    [{}, json((j) => j.name === 'bike-tracker' && j.version === '1.0.0' && j.type === 'module' && j.main === 'index.js' && j.scripts.test === 'node --test' && j.scripts.start === 'node index.js' && j.license === 'MIT' && j.repository.url === 'git+https://github.com/example/bike-tracker.git' && j.keywords.join() === 'bike,gpx' && j.engines.node === '>=22' && !('private' in j))],
    [{ n: '@acme/tool', v: 'v2.0.0-beta.1', t: 'commonjs', p: true, s: 'build=tsc -p . && echo a=b', r: '', k: '', g: '', e: '', a: '', d: '' }, json((j) => j.name === '@acme/tool' && j.version === '2.0.0-beta.1' && j.private === true && j.scripts.build === 'tsc -p . && echo a=b' && Object.keys(j).join() === 'name,version,license,private,type,scripts')],
    [{ n: 'My Package' }, { error: /name must be/ }],
    [{ n: '_x' }, { error: /name must be/ }],
    [{ v: '1.0' }, { error: /version must be/ }],
    [{ g: 'latest-ish' }, { error: /range/ }],
    [{ s: 'oops' }, { error: /Script 1/ }],
  ],
};
