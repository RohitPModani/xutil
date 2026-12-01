// Checks for the Docker Run to Compose converter, the Htpasswd Generator and
// the Argon2 Hash Generator: `node scripts/check-requested2.mjs`.
//
// The pure modules in src/utils are transpiled and imported as they are, with
// their package imports pointed at node_modules. Known answers come from
// outside this code: Docker's and the images' own docs for the commands,
// Apache's htpasswd for $apr1$, $2y$ and {SHA} lines, and the Argon2
// reference implementation's test vectors.
import ts from 'typescript';
import bcrypt from 'bcryptjs';
import * as yaml from 'js-yaml';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 };
// hash-wasm has no "exports" map; its ES build sits next to the UMD main.
const packages = {
  'js-yaml': import.meta.resolve('js-yaml'),
  bcryptjs: import.meta.resolve('bcryptjs'),
  'hash-wasm': pathToFileURL(join(process.cwd(), 'node_modules/hash-wasm/dist/index.esm.js')).href,
};
const dir = mkdtempSync(join(tmpdir(), 'check-requested2-'));
const names = ['shellWords', 'dockerCompose', 'htpasswd', 'argon2'];
for (const name of names) {
  const js = ts.transpileModule(readFileSync(`src/utils/${name}.ts`, 'utf8'), { compilerOptions }).outputText;
  writeFileSync(
    join(dir, `${name}.mjs`),
    js.replace(/from '\.\/(\w+)'/g, "from './$1.mjs'").replace(/from '([\w-]+)'/g, (m, p) => (packages[p] ? `from '${packages[p]}'` : m))
  );
}
const [, docker, htpasswd, argon2] = await Promise.all(names.map((name) => import(pathToFileURL(join(dir, `${name}.mjs`)).href)));
const hashWasm = await import(packages['hash-wasm']);
rmSync(dir, { recursive: true });

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
const throws = async (name, fn, pattern) => {
  total++;
  try {
    await fn();
  } catch (e) {
    if (pattern.test(e.message)) return;
    bad++;
    console.log('FAIL', name, '\n  threw', JSON.stringify(e.message), '\n  want ', String(pattern));
    return;
  }
  bad++;
  console.log('FAIL', name, '\n  did not throw');
};
const lines = (...l) => l.join('\n') + '\n';

/* ---- docker run ⇄ Compose ---------------------------------------------- */

const { runToCompose, composeToRun, detectDocker, sh } = docker;

/** run → compose must give `yaml`; compose → run must give `run`; and that run must give the same compose. */
function roundTrip(name, input, wantYaml, wantRun) {
  const forward = runToCompose(input);
  eq(`${name}: compose`, forward.yaml, wantYaml);
  // The YAML must also mean what it says to an independent parser.
  yaml.load(forward.yaml);
  const back = composeToRun(forward.yaml);
  if (wantRun) eq(`${name}: back to docker run`, back.commands, wantRun);
  eq(`${name}: round trip`, runToCompose(back.commands).yaml, wantYaml);
  return { forward, back };
}

// Postgres, as the image's docs run it, plus a health check.
const pg = roundTrip(
  'postgres',
  `docker run -d --name db --restart unless-stopped -e POSTGRES_PASSWORD=example -p 5432:5432 -v pgdata:/var/lib/postgresql/data \\
     --health-cmd "pg_isready -U postgres" --health-interval 10s --health-timeout 5s --health-retries 5 postgres:16`,
  lines(
    'services:',
    '  db:',
    '    image: postgres:16',
    '    container_name: db',
    '    restart: unless-stopped',
    '    environment:',
    '      POSTGRES_PASSWORD: example',
    '    ports:',
    '      - "5432:5432"',
    '    volumes:',
    '      - pgdata:/var/lib/postgresql/data',
    '    healthcheck:',
    '      test: ["CMD-SHELL", "pg_isready -U postgres"]',
    '      interval: 10s',
    '      timeout: 5s',
    '      retries: 5',
    'volumes:',
    '  pgdata:'
  ),
  lines(
    'docker run -d \\',
    '  --name db \\',
    '  --restart unless-stopped \\',
    '  -e POSTGRES_PASSWORD=example \\',
    '  -p 5432:5432 \\',
    '  -v pgdata:/var/lib/postgresql/data \\',
    "  --health-cmd 'pg_isready -U postgres' \\",
    '  --health-interval 10s \\',
    '  --health-timeout 5s \\',
    '  --health-retries 5 \\',
    '  postgres:16'
  )
);
eq('postgres: -d noted', pg.forward.notes[0], '-d has no Compose key: docker compose up -d starts the services in the background.');
eq('postgres: no version key, and says so', pg.forward.notes.at(-1), 'Written for the Compose Specification, so there is no version: key.');
eq('postgres: volume prefix noted', /myproject_pgdata/.test(pg.back.notes.join(' ')), true);
eq('postgres: retries is a number', yaml.load(pg.forward.yaml).services.db.healthcheck.retries, 5);

// nginx, from the image's docs, with a second port bound to one address.
roundTrip(
  'nginx',
  'docker run --name some-nginx -v /some/content:/usr/share/nginx/html:ro -d -p 8080:80 -p 127.0.0.1:8443:443/tcp -p 5000-5010:5000-5010 nginx',
  lines(
    'services:',
    '  some-nginx:',
    '    image: nginx',
    '    container_name: some-nginx',
    '    ports:',
    '      - "8080:80"',
    '      - "127.0.0.1:8443:443/tcp"',
    '      - "5000-5010:5000-5010"',
    '    volumes:',
    '      - /some/content:/usr/share/nginx/html:ro'
  ),
  lines(
    'docker run -d \\',
    '  --name some-nginx \\',
    '  -p 8080:80 \\',
    '  -p 127.0.0.1:8443:443/tcp \\',
    '  -p 5000-5010:5000-5010 \\',
    '  -v /some/content:/usr/share/nginx/html:ro \\',
    '  nginx'
  )
);
eq('nginx: quoted ports stay strings', yaml.load(runToCompose('docker run -p 22:22 alpine').yaml).services.alpine.ports, ['22:22']);

// GPU, from Docker's GPU docs.
const gpu = runToCompose('docker run -it --rm --gpus all ubuntu nvidia-smi');
eq(
  'gpu: compose',
  gpu.yaml,
  lines(
    'services:',
    '  ubuntu:',
    '    image: ubuntu',
    '    command: ["nvidia-smi"]',
    '    stdin_open: true',
    '    tty: true',
    '    deploy:',
    '      resources:',
    '        reservations:',
    '          devices:',
    '            - driver: nvidia',
    '              count: all',
    '              capabilities: ["gpu"]'
  )
);
eq('gpu: --rm noted', gpu.notes.includes('--rm has no Compose key: docker compose down removes the containers.'), true);
eq('gpu: back to docker run', composeToRun(gpu.yaml).commands, lines('docker run -d -it \\', '  --name ubuntu \\', '  --gpus all \\', '  ubuntu nvidia-smi'));
roundTrip(
  'gpu ids and limits',
  `docker run -d --name trainer --gpus '"device=0,1"' -m 8g --cpus 4 --shm-size 2g nvidia/cuda:12.4.1-base-ubuntu22.04 python train.py`,
  lines(
    'services:',
    '  trainer:',
    '    image: nvidia/cuda:12.4.1-base-ubuntu22.04',
    '    container_name: trainer',
    '    command: ["python", "train.py"]',
    '    shm_size: 2g',
    '    deploy:',
    '      resources:',
    '        limits:',
    '          memory: 8g',
    '          cpus: "4"',
    '        reservations:',
    '          devices:',
    '            - driver: nvidia',
    '              device_ids: ["0", "1"]',
    '              capabilities: ["gpu"]'
  ),
  lines(
    'docker run -d \\',
    '  --name trainer \\',
    '  --shm-size 2g \\',
    '  --memory 8g \\',
    '  --cpus 4 \\',
    `  --gpus '"device=0,1"' \\`,
    '  nvidia/cuda:12.4.1-base-ubuntu22.04 python train.py'
  )
);
eq('gpu count', yaml.load(runToCompose('docker run --gpus 2 x').yaml).services.x.deploy.resources.reservations.devices[0].count, 2);

// Portainer's install command: a named volume and the Docker socket.
roundTrip(
  'portainer',
  'docker run -d -p 8000:8000 -p 9443:9443 --name portainer --restart=always -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts',
  lines(
    'services:',
    '  portainer:',
    '    image: portainer/portainer-ce:lts',
    '    container_name: portainer',
    '    restart: always',
    '    ports:',
    '      - "8000:8000"',
    '      - "9443:9443"',
    '    volumes:',
    '      - /var/run/docker.sock:/var/run/docker.sock',
    '      - portainer_data:/data',
    'volumes:',
    '  portainer_data:'
  )
);

// Home Assistant's install command: host networking and --privileged.
roundTrip(
  'home assistant',
  `docker run -d \\
  --name homeassistant \\
  --privileged \\
  --restart=unless-stopped \\
  -e TZ=MY_TIME_ZONE \\
  -v /PATH_TO_YOUR_CONFIG:/config \\
  -v /run/dbus:/run/dbus:ro \\
  --network=host \\
  ghcr.io/home-assistant/home-assistant:stable`,
  lines(
    'services:',
    '  homeassistant:',
    '    image: ghcr.io/home-assistant/home-assistant:stable',
    '    container_name: homeassistant',
    '    restart: unless-stopped',
    '    privileged: true',
    '    environment:',
    '      TZ: MY_TIME_ZONE',
    '    volumes:',
    '      - /PATH_TO_YOUR_CONFIG:/config',
    '      - /run/dbus:/run/dbus:ro',
    '    network_mode: host'
  )
);

// Behind Traefik on an existing network (it-tools issue #639), with labels that need quoting.
roundTrip(
  'traefik labels and external network',
  "docker run -d --name it-tools --restart unless-stopped --network proxy -l traefik.enable=true -l 'traefik.http.routers.it-tools.rule=Host(`tools.example.com`)' corentinth/it-tools:latest",
  lines(
    'services:',
    '  it-tools:',
    '    image: corentinth/it-tools:latest',
    '    container_name: it-tools',
    '    restart: unless-stopped',
    '    networks:',
    '      - proxy',
    '    labels:',
    '      traefik.enable: "true"',
    '      traefik.http.routers.it-tools.rule: Host(`tools.example.com`)',
    'networks:',
    '  proxy:',
    '    external: true'
  ),
  lines(
    'docker run -d \\',
    '  --name it-tools \\',
    '  --restart unless-stopped \\',
    '  --network proxy \\',
    '  --label traefik.enable=true \\',
    "  --label 'traefik.http.routers.it-tools.rule=Host(`tools.example.com`)' \\",
    '  corentinth/it-tools:latest'
  )
);

// Everything else people pass, in one command: it must survive the round trip.
const sink = roundTrip(
  'many options',
  `docker run -d --name=app -h app.local -w /srv -u 1000:1000 --entrypoint /bin/sh --env-file ./app.env -e TZ=Europe/London -e DEBUG \\
   -v "$(pwd)"/data:/data -v $PWD:/src:ro --mount type=bind,source=/etc/localtime,target=/etc/localtime,readonly \\
   --mount type=volume,src=cache,dst=/cache,volume-nocopy --mount type=tmpfs,target=/tmp,tmpfs-size=64m --tmpfs /run \\
   --cap-add NET_ADMIN --cap-drop ALL --device /dev/fuse:/dev/fuse --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \\
   --add-host host.docker.internal:host-gateway --dns 1.1.1.1 --ulimit nofile=1024:65535 --ulimit nproc=512 --init \\
   --health-cmd 'curl -f http://localhost/ || exit 1' --health-start-period 30s ghcr.io/acme/app:1.2 -c "echo hi && sleep 1"`,
  lines(
    'services:',
    '  app:',
    '    image: ghcr.io/acme/app:1.2',
    '    container_name: app',
    '    hostname: app.local',
    '    user: "1000:1000"',
    '    working_dir: /srv',
    '    entrypoint: ["/bin/sh"]',
    '    command: ["-c", "echo hi && sleep 1"]',
    '    init: true',
    '    environment:',
    '      TZ: Europe/London',
    '      DEBUG:',
    '    env_file:',
    '      - ./app.env',
    '    volumes:',
    '      - ./data:/data',
    '      - .:/src:ro',
    '      - type: bind',
    '        source: /etc/localtime',
    '        target: /etc/localtime',
    '        read_only: true',
    '      - type: volume',
    '        source: cache',
    '        target: /cache',
    '        volume:',
    '          nocopy: true',
    '      - type: tmpfs',
    '        target: /tmp',
    '        tmpfs:',
    '          size: 64m',
    '    tmpfs:',
    '      - /run',
    '    extra_hosts:',
    '      - host.docker.internal:host-gateway',
    '    dns:',
    '      - 1.1.1.1',
    '    cap_add:',
    '      - NET_ADMIN',
    '    cap_drop:',
    '      - ALL',
    '    devices:',
    '      - /dev/fuse:/dev/fuse',
    '    ulimits:',
    '      nofile:',
    '        soft: 1024',
    '        hard: 65535',
    '      nproc: 512',
    '    logging:',
    '      driver: json-file',
    '      options:',
    '        max-size: 10m',
    '        max-file: "3"',
    '    healthcheck:',
    '      test: ["CMD-SHELL", "curl -f http://localhost/ || exit 1"]',
    '      start_period: 30s',
    'volumes:',
    '  cache:'
  )
);
eq('many options: relative paths become $PWD', sink.back.commands.includes('-v "$PWD/data:/data"') && sink.back.commands.includes('-v "$PWD:/src:ro"'), true);
eq('many options: entrypoint and command', sink.back.commands.endsWith("--entrypoint /bin/sh \\\n  ghcr.io/acme/app:1.2 -c 'echo hi && sleep 1'\n"), true);

// Several commands, a prompt, sudo and && between them; same image twice gets distinct names.
const multi = runToCompose('$ sudo docker run -d nginx && docker container run --rm -p 81:80 nginx:alpine; podman run redis');
eq('multi: service names', Object.keys(yaml.load(multi.yaml).services), ['nginx', 'nginx-2', 'redis']);

// Options with no Compose key are listed, as typed, not dropped.
eq(
  'unconverted options listed',
  runToCompose('docker run -P --stop-timeout 30 --network-alias web -dit nginx').notes[0],
  'Not converted for nginx: -P, --stop-timeout 30, --network-alias web.'
);

// $: variables the shell expands stay variables, literal dollars become $$.
const dollars = runToCompose(`docker run -e 'PASS=a$b' -e "HOME_DIR=$HOME" -e PLAIN=\\$x alpine`);
eq('dollars: compose', yaml.load(dollars.yaml).services.alpine.environment, { PASS: 'a$$b', HOME_DIR: '$HOME', PLAIN: '$$x' });
eq('dollars: back', composeToRun(dollars.yaml).commands, lines('docker run -d \\', '  --name alpine \\', '  -e "PASS=a\\$b" \\', '  -e "HOME_DIR=$HOME" \\', '  -e "PLAIN=\\$x" \\', '  alpine'));
eq('command substitution flagged', runToCompose('docker run -e T=$(date) alpine').notes.some((n) => n.includes('$(…)')), true);

eq('sh: safe word', sh('a/b:c=d,e@f'), 'a/b:c=d,e@f');
eq('sh: single quotes', sh("it's"), `'it'\\''s'`);
eq('sh: empty', sh(''), "''");
eq('sh: variable kept for the shell', sh('${A:-x} `y` "z"'), '"${A:-x} \\`y\\` \\"z\\""');

// Compose features with no docker run equivalent are explained.
const app = composeToRun(`name: demo
services:
  web:
    build: ./web
    ports:
      - target: 80
        published: "8080"
        host_ip: 127.0.0.1
      - target: 53
        published: 5353
        protocol: udp
      - 3000
    environment:
      - NODE_ENV=production
      - DB_URL=postgres://app:\${DB_PASS}@db/app
    depends_on:
      db:
        condition: service_healthy
    networks: [front, back]
    command: npm start -- --port "3000"
    profiles: [dev]
  db:
    image: postgres:16-alpine
    volumes:
      - db:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "postgres"]
    deploy:
      replicas: 2
volumes:
  db:
    name: shared_db
networks:
  front:
  back:
    external: true
`);
eq(
  'compose: web',
  app.commands.split('\n\n')[0],
  [
    'docker run -d \\',
    '  --name web \\',
    '  -p 127.0.0.1:8080:80 \\',
    '  -p 5353:53/udp \\',
    '  -p 3000 \\',
    '  -e NODE_ENV=production \\',
    '  -e "DB_URL=postgres://app:${DB_PASS}@db/app" \\',
    '  --network front \\',
    '  web npm start -- --port 3000',
  ].join('\n')
);
eq('compose: declared volume name used', app.commands.includes('-v shared_db:/var/lib/postgresql/data'), true);
eq('compose: CMD health check becomes a shell command', app.commands.includes("--health-cmd 'pg_isready -U postgres'"), true);
eq('compose: notes', app.notes, [
  'web is built from source, which docker run cannot do: run docker build -t web ./web first.',
  'web depends on db: docker run has no start order, so start that container first.',
  'Compose creates the network front itself; create it first with docker network create front.',
  'web also joins back: after starting it, run docker network connect back web.',
  'Not converted for web: profiles.',
  'Not converted for db: deploy.replicas.',
]);
eq('compose: YAML merge keys', composeToRun('x-env: &env\n  environment:\n    A: "1"\nservices:\n  a:\n    <<: *env\n    image: alpine\n').commands, lines('docker run -d \\', '  --name a \\', '  -e A=1 \\', '  alpine'));
eq('compose: no-healthcheck', composeToRun('services:\n  a:\n    image: x\n    healthcheck:\n      disable: true\n').commands.includes('--no-healthcheck'), true);

await throws('error: no docker run', () => runToCompose('echo hello'), /No docker run command found/);
await throws('error: no image', () => runToCompose('docker run -d --name x'), /No image found/);
await throws('error: missing value', () => runToCompose('docker run -d -p'), /-p needs a value/);
await throws('error: no services', () => composeToRun('version: "3.8"\n'), /No services found/);
await throws('error: bad YAML', () => composeToRun('services:\n  a:\n    image: [x\n'), /^Line \d+, column \d+/);
await throws('error: service without image', () => composeToRun('services:\n  a:\n    ports: ["80:80"]\n'), /Service a has no image/);

eq('detect: docker run', detectDocker('  docker run nginx'), 0);
eq('detect: prompt and sudo', detectDocker('$ sudo docker run nginx'), 0);
eq('detect: compose', detectDocker('services:\n  a:\n    image: x'), 1);
eq('detect: other YAML', detectDocker('version: "3"'), 1);
eq('detect: neither', detectDocker('hello'), null);

/* ---- htpasswd ------------------------------------------------------------ */

const { apr1, sha1Htpasswd, bcryptHtpasswd, verifyHtpasswd, detectFormat, splitLine, parsePairs, userError, randomApr1Salt } = htpasswd;

// Lines written by Apache's htpasswd 2.4 (`htpasswd -nbm alice <pw>`), salt read back from each.
const APR1 = [
  ['password', '$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0'],
  ['correct horse battery staple', '$apr1$hcHz7b98$1dr9BCyZ1zdL4Rk3FshNG/'],
  ['hëllo:wörld', '$apr1$eynByo1u$SJ5ZAD8XoX5nO5ulne1931'],
  ['', '$apr1$Rqm2hPa8$ExcGRriAxxEuxLX.0uMHp/'],
];
for (const [pw, want] of APR1) {
  eq(`apr1: ${JSON.stringify(pw)}`, await apr1(pw, want.split('$')[2]), want);
  eq(`apr1 verify: ${JSON.stringify(pw)}`, await verifyHtpasswd(want, pw), true);
  eq(`apr1 verify wrong: ${JSON.stringify(pw)}`, await verifyHtpasswd(want, pw + 'x'), false);
}
const salt = randomApr1Salt();
eq('apr1: random salt is 8 crypt characters', /^[./0-9A-Za-z]{8}$/.test(salt), true);
eq('apr1: round trip with a random salt', await verifyHtpasswd(await apr1('s3cret', salt), 's3cret'), true);

// `htpasswd -nbs carol password`, and the well-known SHA-1 of "password".
eq('sha1', await sha1Htpasswd('password'), '{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=');
eq('sha1 verify', await verifyHtpasswd('{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=', 'password'), true);
eq('sha1 verify wrong', await verifyHtpasswd('{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=', 'Password'), false);

// `htpasswd -nbB -C 5 bob hunter2`.
const apacheBcrypt = '$2y$05$mnHPwmtvdmwCJicqtv.IpubVggYWz7I9FhufWk4TekLOKzaSfeBKq';
eq('bcrypt: Apache line verifies', await verifyHtpasswd(apacheBcrypt, 'hunter2'), true);
eq('bcrypt: Apache line, wrong password', await verifyHtpasswd(apacheBcrypt, 'hunter3'), false);
const ours = await bcryptHtpasswd('hunter2', 5);
eq('bcrypt: $2y$ prefix and cost', ours.slice(0, 7), '$2y$05$');
eq('bcrypt: bcryptjs reads our $2y$ line as it is', bcrypt.compareSync('hunter2', ours), true);
eq('bcrypt: verify', await verifyHtpasswd(ours, 'hunter2'), true);

eq('detect: formats', [apacheBcrypt, APR1[0][1], '{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=', '$6$abc$def', 'plain'].map(detectFormat), ['bcrypt', 'apr1', 'sha1', null, null]);
await throws('verify: unsupported format', () => verifyHtpasswd('$1$abc$def', 'x'), /not supported/);
eq('splitLine: user and hash', splitLine(' alice:$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0 '), { user: 'alice', hash: '$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0' });
eq('splitLine: bare hash', splitLine('$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0'), { user: '', hash: '$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0' });
eq('parsePairs: password keeps its colons', parsePairs('alice:pa:ss\r\n\nbob:hunter2\ncarol'), [
  { user: 'alice', password: 'pa:ss' },
  { user: 'bob', password: 'hunter2' },
  { user: 'carol', password: '' },
]);
eq('userError', ['alice', '', 'a:b'].map((u) => Boolean(userError(u))), [false, true, true]);

/* ---- Argon2 -------------------------------------------------------------- */

const { argon2Hash, argon2Check, toPhc, parsePhc, paramsError, fromHex, fromB64, toB64, toHex, OWASP_DEFAULTS, MAX_MEMORY } = argon2;
const text = (s) => new TextEncoder().encode(s);

// Test vectors from the Argon2 reference implementation (phc-winner-argon2, src/test.c, version 0x13).
const VECTORS = [
  ['argon2i', 65536, 2, 1, 'c1628832147d9720c5bd1cfd61367078729f6dfb6f8fea9ff98158e0d7816ed0', '$argon2i$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$wWKIMhR9lyDFvRz9YTZweHKfbftvj+qf+YFY4NeBbtA'],
  ['argon2i', 262144, 2, 1, '296dbae80b807cdceaad44ae741b506f14db0959267b183b118f9b24229bc7cb', '$argon2i$v=19$m=262144,t=2,p=1$c29tZXNhbHQ$KW266AuAfNzqrUSudBtQbxTbCVkmexg7EY+bJCKbx8s'],
  ['argon2i', 256, 2, 1, '89e9029f4637b295beb027056a7336c414fadd43f6b208645281cb214a56452f', '$argon2i$v=19$m=256,t=2,p=1$c29tZXNhbHQ$iekCn0Y3spW+sCcFanM2xBT63UP2sghkUoHLIUpWRS8'],
  ['argon2i', 256, 2, 2, '4ff5ce2769a1d7f4c8a491df09d41a9fbe90e5eb02155a13e4c01e20cd4eab61', '$argon2i$v=19$m=256,t=2,p=2$c29tZXNhbHQ$T/XOJ2mh1/TIpJHfCdQan76Q5esCFVoT5MAeIM1Oq2E'],
  ['argon2id', 65536, 2, 1, '09316115d5cf24ed5a15a31a3ba326e5cf32edc24702987c02b6566f61913cf7', '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc'],
];
for (const [variant, memory, iterations, parallelism, hex, phc] of VECTORS) {
  const name = `argon2 vector ${variant} m=${memory} p=${parallelism}`;
  eq(name, await argon2Hash({ variant, memory, iterations, parallelism, hashLength: 32 }, 'password', text('somesalt')), { phc, hex });
  eq(`${name}: verify`, await argon2Check(phc, 'password'), true);
  eq(`${name}: verify wrong`, await argon2Check(phc, 'differentpassword'), false);
}

// Our PHC strings match hash-wasm's own encoder, for every variant and odd sizes.
for (const variant of ['argon2id', 'argon2i', 'argon2d']) {
  const p = { variant, memory: 64, iterations: 3, parallelism: 2, hashLength: 21 };
  const salt = fromHex('000102030405060708090a0b0c0d');
  const ours = (await argon2Hash(p, 'pässwörd', salt)).phc;
  const theirs = await hashWasm[variant]({ password: 'pässwörd', salt, iterations: 3, parallelism: 2, memorySize: 64, hashLength: 21, outputType: 'encoded' });
  eq(`PHC matches hash-wasm: ${variant}`, ours, theirs);
  const back = parsePhc(ours);
  eq(`PHC round trip: ${variant}`, [back.params, toHex(back.salt), toPhc(back.params, back.salt, back.hash)], [p, toHex(salt), ours]);
  eq(`hash-wasm verifies ours: ${variant}`, await hashWasm.argon2Verify({ password: 'pässwörd', hash: ours }), true);
}

eq('OWASP defaults', OWASP_DEFAULTS, { variant: 'argon2id', memory: 19456, iterations: 2, parallelism: 1, hashLength: 32 });
eq('params: defaults are valid', paramsError(OWASP_DEFAULTS, 16), null);
eq('params: memory per lane', paramsError({ ...OWASP_DEFAULTS, memory: 31, parallelism: 4 }, 16)?.field, 'memory');
eq('params: memory cap', paramsError({ ...OWASP_DEFAULTS, memory: MAX_MEMORY + 1 }, 16)?.message, 'Memory is capped at 1,048,576 KiB (1 GiB) so the tab does not run out of memory.');
eq('params: iterations', paramsError({ ...OWASP_DEFAULTS, iterations: 0 }, 16)?.field, 'iterations');
eq('params: hash length', paramsError({ ...OWASP_DEFAULTS, hashLength: 3 }, 16)?.field, 'hashLength');
eq('params: short salt', paramsError(OWASP_DEFAULTS, 7)?.field, 'salt');
await throws('PHC: version 16', () => parsePhc('$argon2i$m=65536,t=2,p=1$c29tZXNhbHQ$wWKIMhR9lyDFvRz9YTZweHKfbftvj+qf+YFY4NeBbtA'), /only v=19/);
await throws('PHC: over the memory cap', () => parsePhc('$argon2id$v=19$m=4194304,t=1,p=4$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc'), /capped/);
await throws('PHC: not one', () => parsePhc('$2b$10$abc'), /Not an Argon2 PHC string/);

eq('hex', toHex(fromHex('00 ff 10')), '00ff10');
await throws('hex: odd length', () => fromHex('abc'), /even number/);
eq('base64: padded, unpadded and URL-safe', [fromB64('+/8='), fromB64('+/8'), fromB64('-_8')].map(toHex), ['fbff', 'fbff', 'fbff']);
eq('base64: PHC style has no padding', toB64(text('somesalt')), 'c29tZXNhbHQ');
await throws('base64: invalid', () => fromB64('a*b'), /Not valid Base64/);

console.log(bad ? `${bad} of ${total} checks failed` : `All ${total} checks passed`);
process.exit(bad ? 1 : 0);
