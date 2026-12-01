/**
 * `docker run` ⇄ Compose for the Docker Run to Compose converter. Pure
 * functions: words come from the shared bash tokenizer, YAML is read with
 * js-yaml and written by a small emitter below, so ports can always be
 * quoted and command lists stay on one line.
 */
import * as yaml from 'js-yaml';
import { tokenizeBash, type Word } from './shellWords';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

/* ---- YAML out ---------------------------------------------------------- */

/** Lists written inline, as Docker's own docs write them. */
const FLOW = new Set(['command', 'entrypoint', 'test', 'capabilities', 'device_ids']);
/** `8080:80` reads as a base-60 number to a YAML 1.1 parser, so ports are always quoted. */
const ALWAYS_QUOTED = new Set(['ports', 'expose']);

function scalar(v: Json): string {
  if (typeof v !== 'string') return String(v);
  // js-yaml quotes anything another reader could take for a number, bool or null.
  const out = yaml.dump(v, { lineWidth: -1, quotingType: '"' }).trimEnd();
  return out.includes('\n') ? JSON.stringify(v) : out;
}

const item = (v: Json, parent: string) => (ALWAYS_QUOTED.has(parent) ? JSON.stringify(String(v)) : scalar(v));

function emit(obj: Obj, indent = 0): string[] {
  const pad = ' '.repeat(indent);
  const lines: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = `${pad}${scalar(k)}:`;
    if (v === null) lines.push(key);
    else if (Array.isArray(v)) {
      if (FLOW.has(k)) {
        lines.push(`${key} [${v.map((x) => JSON.stringify(x)).join(', ')}]`);
        continue;
      }
      lines.push(key);
      for (const x of v) {
        if (x && typeof x === 'object' && !Array.isArray(x)) {
          const sub = emit(x, indent + 4);
          sub[0] = `${pad}  - ${sub[0].trimStart()}`;
          lines.push(...sub);
        } else lines.push(`${pad}  - ${item(x, k)}`);
      }
    } else if (typeof v === 'object') {
      if (!Object.keys(v).length) lines.push(`${key} {}`);
      else lines.push(key, ...emit(v, indent + 2));
    } else lines.push(`${key} ${item(v, k)}`);
  }
  return lines;
}

/* ---- Shared ------------------------------------------------------------ */

type Kind = 'str' | 'list' | 'map' | 'bool';

/** Options that map one-to-one onto a service key. Specials are handled by name. */
const SIMPLE: [flag: string, key: string, kind: Kind][] = [
  ['--name', 'container_name', 'str'],
  ['--hostname', 'hostname', 'str'],
  ['--domainname', 'domainname', 'str'],
  ['--platform', 'platform', 'str'],
  ['--pull', 'pull_policy', 'str'],
  ['--restart', 'restart', 'str'],
  ['--user', 'user', 'str'],
  ['--workdir', 'working_dir', 'str'],
  ['--privileged', 'privileged', 'bool'],
  ['--init', 'init', 'bool'],
  ['--read-only', 'read_only', 'bool'],
  ['--interactive', 'stdin_open', 'bool'],
  ['--tty', 'tty', 'bool'],
  ['--env', 'environment', 'map'],
  ['--env-file', 'env_file', 'list'],
  ['--publish', 'ports', 'list'],
  ['--expose', 'expose', 'list'],
  ['--tmpfs', 'tmpfs', 'list'],
  ['--add-host', 'extra_hosts', 'list'],
  ['--dns', 'dns', 'list'],
  ['--dns-search', 'dns_search', 'list'],
  ['--cap-add', 'cap_add', 'list'],
  ['--cap-drop', 'cap_drop', 'list'],
  ['--device', 'devices', 'list'],
  ['--group-add', 'group_add', 'list'],
  ['--security-opt', 'security_opt', 'list'],
  ['--sysctl', 'sysctls', 'map'],
  ['--shm-size', 'shm_size', 'str'],
  ['--ipc', 'ipc', 'str'],
  ['--pid', 'pid', 'str'],
  ['--userns', 'userns_mode', 'str'],
  ['--runtime', 'runtime', 'str'],
  ['--stop-signal', 'stop_signal', 'str'],
  ['--link', 'links', 'list'],
  ['--volumes-from', 'volumes_from', 'list'],
  ['--label', 'labels', 'map'],
];
const BY_FLAG = new Map(SIMPLE.map((s) => [s[0], s]));
const BY_KEY = new Map(SIMPLE.map((s) => [s[1], s]));

/** Service keys in the order they are written. */
const ORDER = [
  'image', 'container_name', 'hostname', 'domainname', 'platform', 'pull_policy', 'restart', 'user', 'working_dir', 'entrypoint', 'command',
  'privileged', 'init', 'read_only', 'stdin_open', 'tty', 'environment', 'env_file', 'ports', 'expose', 'volumes', 'tmpfs', 'network_mode', 'networks',
  'extra_hosts', 'dns', 'dns_search', 'cap_add', 'cap_drop', 'devices', 'group_add', 'security_opt', 'sysctls', 'ulimits', 'shm_size', 'ipc', 'pid',
  'userns_mode', 'runtime', 'stop_signal', 'links', 'volumes_from', 'labels', 'logging', 'healthcheck', 'deploy',
];
const HEALTH = ['test', 'interval', 'timeout', 'retries', 'start_period', 'start_interval', 'disable'];

const rank = (order: string[], k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
const sortKeys = (o: Obj, order: string[]): Obj => Object.fromEntries(Object.entries(o).sort(([a], [b]) => rank(order, a) - rank(order, b)));

/** Docker's own rule for a volume name; anything else on the left of `:` is a host path. */
const VOLUME_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const NETWORK_MODES = /^(host|none|bridge|default)$|^(container|service):/;

/* ---- docker run → Compose --------------------------------------------- */

const BOOL_SHORT = new Set(['d', 'i', 't', 'P', 'q']);
const BOOL_LONG = new Set([
  '--detach', '--interactive', '--tty', '--rm', '--privileged', '--publish-all', '--init', '--read-only', '--no-healthcheck',
  '--oom-kill-disable', '--sig-proxy', '--quiet', '--disable-content-trust', '--help',
]);
const SHORT: Record<string, string> = {
  d: '--detach', i: '--interactive', t: '--tty', P: '--publish-all', q: '--quiet', e: '--env', p: '--publish', v: '--volume',
  u: '--user', w: '--workdir', h: '--hostname', l: '--label', m: '--memory', c: '--cpu-shares', a: '--attach',
};
const ALIAS: Record<string, string> = { '--net': '--network', '--health-command': '--health-cmd' };

interface Flag {
  name: string;
  value: string | null;
  /** The word the value came from: its `expands` flag says whether `$` is a variable. */
  word: Word;
  /** The option as it was typed, for the list of what was not converted. */
  typed: string;
}

/** Splits pasted text into the words of each `docker run`, dropping prompts, `sudo` and `&&`. */
function splitCommands(input: string): Word[][] {
  const words = tokenizeBash(input);
  const commands: Word[][] = [];
  let cur: Word[] | null = null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const v = w.value;
    if (!w.quoted && (v === 'docker' || v === 'podman')) {
      const sub = words[i + 1]?.value === 'container' ? 2 : 1;
      if (words[i + sub]?.value === 'run') {
        cur = [];
        commands.push(cur);
        i += sub;
        continue;
      }
    }
    if (!w.quoted && /^(&&|\|\||;|\||&)$/.test(v)) {
      cur = null;
      continue;
    }
    if (!cur) continue;
    if (!w.quoted && v.endsWith(';')) {
      if (v.length > 1) cur.push({ ...w, value: v.slice(0, -1) });
      cur = null;
    } else cur.push(w);
  }
  return commands;
}

function readFlags(words: Word[]): { flags: Flag[]; rest: Word[] } {
  const flags: Flag[] = [];
  let i = 0;
  const next = (name: string) => {
    const w = words[++i];
    if (!w) throw new Error(`${name} needs a value.`);
    return w;
  };
  for (; i < words.length; i++) {
    const w = words[i];
    const s = w.value;
    if (s === '--') {
      i++;
      break;
    }
    if (!s.startsWith('-') || s === '-') break;
    if (s.startsWith('--')) {
      const eq = s.indexOf('=');
      const typed = eq < 0 ? s : s.slice(0, eq);
      const name = ALIAS[typed] ?? typed;
      if (eq >= 0) flags.push({ name, value: s.slice(eq + 1), word: w, typed });
      else if (BOOL_LONG.has(name)) flags.push({ name, value: null, word: w, typed });
      else {
        const v = next(typed);
        flags.push({ name, value: v.value, word: v, typed });
      }
      continue;
    }
    // Short options cluster (`-dit`); the first one that takes a value eats the rest (`-p80:80`).
    for (let j = 1; j < s.length; j++) {
      const typed = `-${s[j]}`;
      const name = SHORT[s[j]] ?? typed;
      if (BOOL_SHORT.has(s[j])) {
        flags.push({ name, value: null, word: w, typed });
        continue;
      }
      const attached = s.slice(j + 1).replace(/^=/, '');
      if (attached) flags.push({ name, value: attached, word: w, typed });
      else {
        const v = next(typed);
        flags.push({ name, value: v.value, word: v, typed });
      }
      break;
    }
  }
  return { flags, rest: words.slice(i) };
}

/** A `$` the shell would not have expanded is a literal, which Compose spells `$$`. */
const fromWord = (value: string, word: Word) => (word.expands ? value : value.replace(/\$/g, () => '$$'));
/** `$(pwd)`, `$PWD` and `${PWD}` at the start of a path become `.`, which Compose reads relative to the file. */
const fromPwd = (value: string) => value.replace(/^(?:\$\(pwd\)|\$\{PWD\}|\$PWD)(?=[/:]|$)/, '.');

const baseName = (image: string) =>
  image
    .replace(/@.*$/, '')
    .split('/')
    .pop()!
    .replace(/:.*$/, '');

const splitKv = (s: string): [string, string | null] => {
  const eq = s.indexOf('=');
  return eq < 0 ? [s, null] : [s.slice(0, eq), s.slice(eq + 1)];
};

const num = (s: string): number | string => (/^-?\d+$/.test(s) ? Number(s) : s);

interface Top {
  volumes: Obj;
  networks: Obj;
}

function parseMount(value: string, top: Top, skipped: string[]): Obj {
  const m: Obj = {};
  const extra: Obj = {};
  for (const part of value.split(',')) {
    const [k, v] = splitKv(part.trim());
    if (k === 'type') m.type = v;
    else if (k === 'source' || k === 'src') m.source = fromPwd(v ?? '');
    else if (k === 'target' || k === 'destination' || k === 'dst') m.target = v;
    else if (k === 'readonly' || k === 'ro') {
      if (v === null || v === 'true' || v === '1') m.read_only = true;
    } else if (k === 'bind-propagation') extra.bind = { propagation: v };
    else if (k === 'volume-nocopy') extra.volume = { nocopy: v === null || v === 'true' || v === '1' };
    else if (k === 'tmpfs-size') extra.tmpfs = { size: num(v ?? '') };
    else skipped.push(`--mount ${part}`);
  }
  m.type ??= 'volume';
  if (m.type === 'volume' && typeof m.source === 'string' && m.source) top.volumes[m.source] = null;
  return sortKeys({ ...m, ...extra }, ['type', 'source', 'target', 'read_only']);
}

function parseGpus(value: string): Obj | null {
  const v = value.replace(/^"(.*)"$/, '$1');
  const dev: Obj = { driver: 'nvidia' };
  if (v === 'all') dev.count = 'all';
  else if (/^\d+$/.test(v)) dev.count = Number(v);
  else if (/^device=/.test(v)) dev.device_ids = v.slice(7).split(',');
  else return null;
  dev.capabilities = ['gpu'];
  return dev;
}

interface Converted {
  name: string;
  service: Obj;
  skipped: string[];
  detached: boolean;
  removed: boolean;
  substitution: boolean;
}

function toService(words: Word[], top: Top): Converted {
  const { flags, rest } = readFlags(words);
  if (!rest.length) throw new Error('No image found after the options.');
  const svc: Obj = { image: rest[0].value };
  const skipped: string[] = [];
  let detached = false;
  let removed = false;
  const obj = (key: string) => (svc[key] ??= {}) as Obj;
  const list = (key: string) => (svc[key] ??= []) as Json[];
  const resources = () => ((obj('deploy').resources ??= {}) as Obj);

  for (const { name, value: raw, word, typed } of flags) {
    const value = raw === null ? null : fromWord(raw, word);
    const simple = BY_FLAG.get(name);
    if (simple) {
      const [, key, kind] = simple;
      if (kind === 'bool') {
        if (value === null || value === 'true') svc[key] = true;
      } else if (kind === 'str') svc[key] = value;
      else if (kind === 'list') list(key).push(value);
      else {
        const [k, v] = splitKv(value ?? '');
        obj(key)[k] = key === 'environment' ? v : (v ?? '');
      }
      continue;
    }
    const v = value ?? '';
    switch (name) {
      case '--detach':
        detached = true;
        break;
      case '--rm':
        removed = true;
        break;
      case '--volume': {
        const path = fromPwd(v);
        list('volumes').push(path);
        const source = path.split(':')[0];
        if (path.includes(':') && VOLUME_NAME.test(source)) top.volumes[source] = null;
        break;
      }
      case '--mount':
        list('volumes').push(parseMount(v, top, skipped));
        break;
      case '--network':
        if (NETWORK_MODES.test(v)) svc.network_mode = v;
        else {
          list('networks').push(v);
          top.networks[v] = { external: true };
        }
        break;
      case '--entrypoint':
        svc.entrypoint = [v];
        break;
      case '--ulimit': {
        const [k, limit] = splitKv(v);
        const [soft, hard] = (limit ?? '').split(':');
        obj('ulimits')[k] = hard === undefined ? num(soft) : { soft: num(soft), hard: num(hard) };
        break;
      }
      case '--log-driver':
        obj('logging').driver = v;
        break;
      case '--log-opt': {
        const [k, opt] = splitKv(v);
        ((obj('logging').options ??= {}) as Obj)[k] = opt ?? '';
        break;
      }
      case '--health-cmd':
        obj('healthcheck').test = ['CMD-SHELL', v];
        break;
      case '--health-interval':
      case '--health-timeout':
      case '--health-start-period':
      case '--health-start-interval':
        obj('healthcheck')[name.slice(9).replace('-', '_')] = v;
        break;
      case '--health-retries':
        obj('healthcheck').retries = num(v);
        break;
      case '--no-healthcheck':
        obj('healthcheck').disable = true;
        break;
      case '--gpus': {
        const dev = parseGpus(v);
        if (dev) ((resources().reservations ??= {}) as Obj).devices = [dev];
        else skipped.push(`--gpus ${v}`);
        break;
      }
      case '--memory':
        ((resources().limits ??= {}) as Obj).memory = v;
        break;
      case '--cpus':
        ((resources().limits ??= {}) as Obj).cpus = v;
        break;
      default:
        skipped.push(raw === null ? typed : `${typed} ${raw}`);
    }
  }

  if (rest.length > 1) svc.command = rest.slice(1).map((w) => fromWord(w.value, w));
  if (svc.healthcheck) svc.healthcheck = sortKeys(svc.healthcheck as Obj, HEALTH);
  if (svc.deploy) (svc.deploy as Obj).resources = sortKeys(resources(), ['limits', 'reservations']);
  const substitution = /(^|[^$])\$\(/.test(JSON.stringify(svc));
  const name = String(svc.container_name ?? baseName(rest[0].value)).replace(/[^A-Za-z0-9._-]/g, '-') || 'app';
  return { name, service: sortKeys(svc, ORDER), skipped, detached, removed, substitution };
}

export function runToCompose(input: string): { yaml: string; notes: string[] } {
  const commands = splitCommands(input);
  if (!commands.length) throw new Error('No docker run command found. Paste one or more commands that start with docker run.');
  const top: Top = { volumes: {}, networks: {} };
  const services: Obj = {};
  const notes: string[] = [];
  let detached = false;
  let removed = false;
  for (const words of commands) {
    const c = toService(words, top);
    let name = c.name;
    for (let n = 2; name in services; n++) name = `${c.name}-${n}`;
    services[name] = c.service;
    detached ||= c.detached;
    removed ||= c.removed;
    if (c.skipped.length) notes.push(`Not converted for ${name}: ${c.skipped.join(', ')}.`);
    if (c.substitution) notes.push(`${name} contains $(…), which Compose does not run: replace it with a value.`);
  }
  if (detached) notes.push('-d has no Compose key: docker compose up -d starts the services in the background.');
  if (removed) notes.push('--rm has no Compose key: docker compose down removes the containers.');
  notes.push('Written for the Compose Specification, so there is no version: key.');
  const doc: Obj = { services };
  if (Object.keys(top.volumes).length) doc.volumes = top.volumes;
  if (Object.keys(top.networks).length) doc.networks = top.networks;
  return { yaml: emit(doc).join('\n') + '\n', notes };
}

/* ---- Compose → docker run --------------------------------------------- */

const SAFE = /^[\w@%+=:,./~-]+$/;

/**
 * Quotes a word for bash. A value with `$` goes in double quotes so the shell
 * expands `${VAR}` as Compose would have; Compose's `$$` becomes a literal `\$`.
 */
export function sh(s: string): string {
  if (SAFE.test(s)) return s;
  if (s.includes('$')) return `"${s.replace(/\$\$|["\\`]/g, (m) => (m === '$$' ? '\\$' : `\\${m}`))}"`;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Compose reads `./data` relative to the file; docker run wants an absolute path. */
const toPwd = (path: string) => (/^\.\.?(\/|$)/.test(path) ? `$PWD${path === '.' ? '' : path.slice(path.startsWith('./') ? 1 : 0).replace(/^\.\./, '/..')}` : path);

const asList = (v: Json | undefined): Json[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: Json) => (typeof v === 'string' ? v : JSON.stringify(v));

/** `environment`, `labels` and `sysctls` come as a map or as a list of `K=V`. */
const kvList = (v: Json): string[] =>
  Array.isArray(v) ? v.map(str) : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => (x === null ? k : `${k}=${typeof x === 'string' ? x : String(x)}`)) : [];

const words = (v: Json): string[] => (Array.isArray(v) ? v.map(str) : typeof v === 'string' ? tokenizeBash(v).map((w) => w.value) : []);

function portString(p: Json): string {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return str(p);
  const { target, published, host_ip, protocol } = p as Obj;
  return `${host_ip ? `${host_ip}:` : ''}${published !== undefined && published !== null ? `${published}:` : ''}${target}${protocol && protocol !== 'tcp' ? `/${protocol}` : ''}`;
}

interface Ctx {
  topVolumes: Obj;
  topNetworks: Obj;
  notes: string[];
  prefixed: Set<string>;
}

const decl = (top: Obj, name: string) => (top?.[name] && typeof top[name] === 'object' ? (top[name] as Obj) : null);

/** The name docker run should use for a Compose volume or network, and whether Compose would have prefixed it. */
function realName(top: Obj, name: string): { name: string; prefixed: boolean } {
  const d = decl(top, name);
  if (d?.name) return { name: String(d.name), prefixed: false };
  return { name, prefixed: !d?.external };
}

function serviceToRun(name: string, svc: Obj, ctx: Ctx): string {
  const opts: string[] = [];
  const skipped: string[] = [];
  const add = (flag: string, value?: Json) => opts.push(value === undefined ? flag : `${flag} ${sh(str(value))}`);
  let image = '';
  let entrypoint: string[] = [];
  let command: string[] = [];
  let it = '';
  if (svc.container_name === undefined) add('--name', name);

  for (const [key, v] of Object.entries(svc)) {
    const simple = BY_KEY.get(key);
    if (key === 'stdin_open' || key === 'tty') {
      if (v === true) it += key === 'stdin_open' ? 'i' : 't';
    } else if (simple) {
      const [flag, , kind] = simple;
      const printed = ({ '--env': '-e', '--publish': '-p' } as Record<string, string>)[flag] ?? flag;
      if (kind === 'bool') {
        if (v === true) add(printed);
      } else if (kind === 'str') add(printed, v);
      else if (kind === 'map') for (const kv of kvList(v)) add(printed, kv);
      else if (key === 'env_file') for (const f of asList(v)) add(printed, f && typeof f === 'object' && !Array.isArray(f) ? (f as Obj).path : f);
      else if (key === 'ports') for (const p of asList(v)) add(printed, portString(p));
      else for (const x of asList(v)) add(printed, x);
    } else
      switch (key) {
        case 'image':
          image = str(v);
          break;
        case 'build': {
          const context = typeof v === 'string' ? v : String((v as Obj)?.context ?? '.');
          image ||= String(svc.image ?? name);
          ctx.notes.push(`${name} is built from source, which docker run cannot do: run docker build -t ${image} ${context} first.`);
          break;
        }
        case 'command':
          command = words(v);
          break;
        case 'entrypoint':
          entrypoint = words(v);
          break;
        case 'volumes':
          for (const vol of asList(v)) {
            if (typeof vol === 'string') {
              const [source, ...target] = vol.split(':');
              let path = toPwd(source);
              if (target.length && VOLUME_NAME.test(source)) {
                const real = realName(ctx.topVolumes, source);
                if (real.prefixed) ctx.prefixed.add(source);
                path = real.name;
              }
              add('-v', [path, ...target].join(':'));
            } else if (vol && typeof vol === 'object' && !Array.isArray(vol)) {
              const m = vol as Obj;
              const type = String(m.type ?? 'volume');
              let source = m.source === undefined ? '' : String(m.source);
              if (type === 'volume' && source) {
                const real = realName(ctx.topVolumes, source);
                if (real.prefixed) ctx.prefixed.add(source);
                source = real.name;
              }
              const parts = [`type=${type}`];
              if (source) parts.push(`source=${type === 'bind' ? toPwd(source) : source}`);
              parts.push(`target=${m.target}`);
              if (m.read_only === true) parts.push('readonly');
              const sub = (k: string) => (m[k] && typeof m[k] === 'object' ? (m[k] as Obj) : {});
              if (sub('bind').propagation) parts.push(`bind-propagation=${sub('bind').propagation}`);
              if (sub('volume').nocopy === true) parts.push('volume-nocopy');
              if (sub('tmpfs').size !== undefined) parts.push(`tmpfs-size=${sub('tmpfs').size}`);
              add('--mount', parts.join(','));
            }
          }
          break;
        case 'network_mode':
          add('--network', v);
          break;
        case 'networks': {
          const names = Array.isArray(v) ? v.map(str) : Object.keys((v as Obj) ?? {});
          names.forEach((n, i) => {
            const real = realName(ctx.topNetworks, n);
            if (i === 0) add('--network', real.name);
            else ctx.notes.push(`${name} also joins ${real.name}: after starting it, run docker network connect ${real.name} ${String(svc.container_name ?? name)}.`);
            if (real.prefixed) ctx.notes.push(`Compose creates the network ${n} itself; create it first with docker network create ${real.name}.`);
          });
          break;
        }
        case 'ulimits':
          for (const [k, l] of Object.entries((v as Obj) ?? {})) {
            const lim = l && typeof l === 'object' ? (l as Obj) : null;
            add('--ulimit', lim ? `${k}=${lim.soft}:${lim.hard}` : `${k}=${l}`);
          }
          break;
        case 'logging': {
          const log = (v as Obj) ?? {};
          if (log.driver) add('--log-driver', log.driver);
          for (const kv of kvList(log.options ?? null)) add('--log-opt', kv);
          break;
        }
        case 'healthcheck': {
          const hc = (v as Obj) ?? {};
          const test = hc.test;
          if (hc.disable === true || (Array.isArray(test) && test[0] === 'NONE')) {
            add('--no-healthcheck');
            break;
          }
          if (typeof test === 'string') add('--health-cmd', test);
          else if (Array.isArray(test) && test[0] === 'CMD-SHELL') add('--health-cmd', str(test[1]));
          else if (Array.isArray(test) && test[0] === 'CMD') add('--health-cmd', test.slice(1).map((x) => sh(str(x))).join(' '));
          for (const k of ['interval', 'timeout', 'retries', 'start_period', 'start_interval'])
            if (hc[k] !== undefined) add(`--health-${k.replace('_', '-')}`, hc[k]);
          break;
        }
        case 'mem_limit':
          add('--memory', v);
          break;
        case 'cpus':
          add('--cpus', v);
          break;
        case 'deploy': {
          const res = ((v as Obj)?.resources ?? {}) as Obj;
          const limits = (res.limits ?? {}) as Obj;
          if (limits.memory !== undefined) add('--memory', limits.memory);
          if (limits.cpus !== undefined) add('--cpus', limits.cpus);
          for (const d of asList(((res.reservations ?? {}) as Obj).devices)) {
            const dev = (d ?? {}) as Obj;
            if (!asList(dev.capabilities).includes('gpu')) continue;
            if (Array.isArray(dev.device_ids)) add('--gpus', `"device=${dev.device_ids.join(',')}"`);
            else add('--gpus', dev.count ?? 'all');
          }
          const other = Object.keys((v as Obj) ?? {}).filter((k) => k !== 'resources');
          if (other.length) skipped.push(...other.map((k) => `deploy.${k}`));
          break;
        }
        case 'depends_on': {
          const deps = Array.isArray(v) ? v.map(str) : Object.keys((v as Obj) ?? {});
          ctx.notes.push(`${name} depends on ${deps.join(', ')}: docker run has no start order, so start ${deps.length === 1 ? 'that container' : 'those containers'} first.`);
          break;
        }
        default:
          skipped.push(key);
      }
  }

  if (!image) throw new Error(`Service ${name} has no image.`);
  if (skipped.length) ctx.notes.push(`Not converted for ${name}: ${skipped.join(', ')}.`);
  if (entrypoint.length) {
    add('--entrypoint', entrypoint[0]);
    command = [...entrypoint.slice(1), ...command];
  }
  const tail = [image, ...command].map(sh).join(' ');
  return [`docker run -d${it ? ` -${it}` : ''}`, ...opts.map((o) => `  ${o}`), `  ${tail}`].join(' \\\n');
}

export function composeToRun(input: string): { commands: string; notes: string[] } {
  let doc: unknown;
  try {
    doc = yaml.load(input);
  } catch (e) {
    if (e instanceof yaml.YAMLException && e.mark) throw new Error(`Line ${Math.min(e.mark.line + 1, input.split('\n').length)}, column ${e.mark.column + 1}: ${e.reason}`);
    throw e;
  }
  const root = (doc && typeof doc === 'object' ? doc : {}) as Obj;
  const services = root.services;
  if (!services || typeof services !== 'object' || Array.isArray(services) || !Object.keys(services).length) {
    throw new Error('No services found. A Compose file lists its containers under a top-level services: key.');
  }
  const ctx: Ctx = { topVolumes: (root.volumes ?? {}) as Obj, topNetworks: (root.networks ?? {}) as Obj, notes: [], prefixed: new Set() };
  const commands = Object.entries(services).map(([name, svc]) => serviceToRun(name, (svc ?? {}) as Obj, ctx));
  if (ctx.prefixed.size) {
    const names = [...ctx.prefixed].join(', ');
    ctx.notes.push(`Compose prefixes volume names with the project name (myproject_${[...ctx.prefixed][0]}); these commands use ${names} as written, so they do not reuse an existing Compose volume.`);
  }
  return { commands: commands.join('\n\n') + '\n', notes: [...new Set(ctx.notes)] };
}

/** 0: docker run, 1: Compose YAML. */
export const detectDocker = (input: string): 0 | 1 | null =>
  /^\s*(?:\$\s*)?(?:sudo\s+)?(?:docker|podman)\s/m.test(input) ? 0 : /^[\w.-]+\s*:/m.test(input) ? 1 : null;
