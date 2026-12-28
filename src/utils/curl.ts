/** Parses a curl command line into a request and prints it as fetch, axios or Python requests code. */
import { detectShell, tokenizeBash, tokenizeCmd, type Shell } from './shellWords';
import { escapeString } from './stringEscape';

export type DataPart = { kind: 'text'; value: string } | { kind: 'file'; path: string; binary: boolean };

export interface FormField {
  name: string;
  /** Text content, or a file path when `source` is set. */
  value: string;
  /** `@path` uploads the file; `<path` sends its contents as a text field. */
  source?: 'upload' | 'contents';
  type?: string;
  filename?: string;
}

export interface CurlRequest {
  method: string;
  url: string;
  headers: [name: string, value: string][];
  /** The body from -d and friends; text parts are already joined. Empty when there is none. */
  data: DataPart[];
  form: FormField[];
  auth?: { user: string; password: string };
  insecure: boolean;
  followRedirects: boolean;
}

export interface ParsedCurl {
  request: CurlRequest;
  shell: Shell;
  /** One line per option, argument or behaviour that did not make it into the request. */
  ignored: string[];
}

/* ---- Options ----------------------------------------------------------- */

const SHORT: Record<string, string> = {
  X: 'request', H: 'header', d: 'data', F: 'form', u: 'user', b: 'cookie', A: 'user-agent', e: 'referer',
  L: 'location', k: 'insecure', G: 'get', I: 'head',
  // Not converted, but they take a value that must not be mistaken for the URL.
  o: 'output', m: 'max-time', x: 'proxy', w: 'write-out', T: 'upload-file', c: 'cookie-jar', D: 'dump-header',
  E: 'cert', K: 'config', r: 'range', U: 'proxy-user', y: 'speed-time', Y: 'speed-limit', z: 'time-cond',
  C: 'continue-at', Q: 'quote', t: 'telnet-option', P: 'ftp-port',
  s: 'silent', S: 'show-error', v: 'verbose', i: 'include', f: 'fail', O: 'remote-name', '#': 'progress-bar',
};

const HANDLED_WITH_VALUE = new Set([
  'request', 'header', 'data', 'data-ascii', 'data-raw', 'data-binary', 'data-urlencode', 'json', 'form',
  'form-string', 'user', 'cookie', 'user-agent', 'referer', 'url', 'oauth2-bearer',
]);

const IGNORED_WITH_VALUE = new Set(
  ('output max-time connect-timeout proxy write-out upload-file cookie-jar dump-header cert key cacert capath config range ' +
    'proxy-user speed-time speed-limit time-cond continue-at quote telnet-option ftp-port retry retry-delay retry-max-time ' +
    'limit-rate resolve interface max-redirs ciphers cert-type key-type pass proxy-header noproxy connect-to dns-servers ' +
    'unix-socket abstract-unix-socket aws-sigv4 max-filesize keepalive-time expect100-timeout happy-eyeballs-timeout-ms ' +
    'local-port tls-max proto proto-default proto-redir stderr trace trace-ascii output-dir rate url-query variable ' +
    'request-target login-options service-name socks4 socks4a socks5 socks5-hostname preproxy pinnedpubkey crlfile ' +
    'tls13-ciphers curves engine hostpubmd5 hostpubsha256 krb delegation doh-url alt-svc hsts create-file-mode ' +
    'ip-tos vlan-priority netrc-file parallel-max retry-all-errors-delay etag-save etag-compare').split(' ')
);

/** Why an option produced no code, where there is something more useful to say than "not converted". */
const OUTPUT_ONLY = new Set(['silent', 'show-error', 'verbose', 'include', 'fail', 'remote-name', 'progress-bar', 'output', 'write-out', 'dump-header', 'no-progress-meter', 'stderr', 'trace', 'trace-ascii', 'output-dir', 'fail-with-body', 'no-buffer']);
const reason = (name: string) =>
  name === 'compressed'
    ? 'fetch, axios and requests ask for compressed responses and decompress them on their own'
    : name === 'location'
      ? 'fetch, axios and requests already follow redirects'
      : OUTPUT_ONLY.has(name)
        ? 'only changes what curl prints or saves'
        : 'not converted';

const headerIndex = (headers: [string, string][], name: string) => headers.findIndex(([n]) => n.toLowerCase() === name.toLowerCase());

/** curl_easy_escape: everything but unreserved characters is percent-encoded, a space as %20. */
const curlEscape = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function parseFormField(arg: string, literal: boolean): FormField | null {
  const eq = arg.indexOf('=');
  if (eq < 1) return null;
  const name = arg.slice(0, eq);
  const content = arg.slice(eq + 1);
  if (literal || !/^[@<]/.test(content)) return { name, value: content };
  // @path or <path, optionally "quoted", then ;type=… and ;filename=…
  const m = /^[@<](?:"([^"]*)"|([^;]*))(.*)$/s.exec(content)!;
  const field: FormField = { name, value: m[1] ?? m[2], source: content[0] === '@' ? 'upload' : 'contents' };
  for (const opt of m[3].split(';')) {
    const [key, ...rest] = opt.split('=');
    const value = rest.join('=').replace(/^"(.*)"$/, '$1');
    if (key.trim() === 'type') field.type = value;
    else if (key.trim() === 'filename') field.filename = value;
  }
  return field;
}

/** Throws an Error with a message for the user when the text is not a usable curl command. */
export function parseCurl(input: string, shellChoice: Shell | 'auto' = 'auto'): ParsedCurl {
  const shell = shellChoice === 'auto' ? detectShell(input) : shellChoice;
  let words = shell === 'cmd' ? tokenizeCmd(input) : tokenizeBash(input);
  const ignored: string[] = [];

  if (words[0] && !words[0].quoted && (words[0].value === '$' || words[0].value === '>')) words = words.slice(1);
  if (!words.length) throw new Error('Paste a curl command to convert.');
  if (!/^curl(\.exe)?$/i.test(words[0].value)) throw new Error(`The command should start with curl, not "${words[0].value.slice(0, 40)}".`);
  const pipe = words.findIndex((w) => !w.quoted && (w.value === '|' || w.value === ';' || w.value === '&&'));
  if (pipe >= 0) {
    ignored.push(`Everything from the unquoted ${words[pipe].value} on: only the curl command is converted`);
    words = words.slice(0, pipe);
  }
  if (words.some((w) => w.expands)) ignored.push('Shell variables and command substitutions ($NAME, $(…), `…`): left as plain text, not expanded');

  const urls: string[] = [];
  const headers: [string, string][] = [];
  /** Headers curl adds for an option; an explicit -H of the same name wins. */
  const implied: [string, string][] = [];
  const parts: { part: DataPart; joiner: string }[] = [];
  const form: FormField[] = [];
  const cookies: string[] = [];
  let method = '';
  let auth: CurlRequest['auth'];
  let insecure = false;
  let followRedirects = false;
  let get = false;
  let head = false;
  let json = false;
  let merged = false;

  const text = (value: string, joiner = '&') => parts.push({ part: { kind: 'text', value }, joiner });
  const file = (path: string, binary: boolean, joiner = '&') => parts.push({ part: { kind: 'file', path, binary }, joiner });

  const apply = (name: string, flag: string, arg = '') => {
    switch (name) {
      case 'request':
        method = arg;
        break;
      case 'header': {
        if (arg.startsWith('@')) {
          ignored.push(`${flag} ${arg}: headers kept in a file are not read`);
          break;
        }
        const colon = arg.indexOf(':');
        const key = (colon < 0 ? arg.replace(/;\s*$/, '') : arg.slice(0, colon)).trim();
        const value = colon < 0 ? '' : arg.slice(colon + 1).trim();
        if (!key || (colon < 0 && !/;\s*$/.test(arg))) ignored.push(`${flag} '${arg}': not a "Name: value" header`);
        else if (colon >= 0 && !value) ignored.push(`${flag} '${arg}': in curl this removes a default header, which has no equivalent here`);
        else {
          const at = headerIndex(headers, key);
          if (at < 0) headers.push([key, value]);
          else {
            // One object key per header name: repeat values join as HTTP itself joins them.
            headers[at][1] += (key.toLowerCase() === 'cookie' ? '; ' : ', ') + value;
            merged = true;
          }
        }
        break;
      }
      case 'data':
      case 'data-ascii':
        if (arg.startsWith('@')) file(arg.slice(1), false);
        else text(arg);
        break;
      case 'data-raw':
        text(arg);
        break;
      case 'data-binary':
        if (arg.startsWith('@')) file(arg.slice(1), true);
        else text(arg);
        break;
      case 'data-urlencode': {
        // content | =content | name=content | @file | name@file
        const m = /^([^=@]*)([=@])?(.*)$/s.exec(arg)!;
        if (m[2] === '@') ignored.push(`${flag} ${arg}: URL-encoding the contents of a file is not converted`);
        else if (!m[2]) text(curlEscape(arg));
        else text((m[1] ? `${m[1]}=` : '') + curlEscape(m[3]));
        break;
      }
      case 'json':
        json = true;
        if (arg.startsWith('@')) file(arg.slice(1), true, '');
        else text(arg, '');
        break;
      case 'form':
      case 'form-string': {
        const field = parseFormField(arg, name === 'form-string');
        if (!field) ignored.push(`${flag} '${arg}': not a name=value form field`);
        else {
          form.push(field);
          if (!field.source && name === 'form' && /;(type|filename|headers)=/.test(field.value)) {
            ignored.push(`${flag} ${field.name}: ;type= and similar on a text field are kept as part of the value`);
          }
        }
        break;
      }
      case 'user': {
        const colon = arg.indexOf(':');
        auth = colon < 0 ? { user: arg, password: '' } : { user: arg.slice(0, colon), password: arg.slice(colon + 1) };
        if (colon < 0) ignored.push(`${flag} ${arg}: no password given (curl would prompt for one), so it is left empty`);
        break;
      }
      case 'cookie':
        if (arg.includes('=')) cookies.push(arg.trim().replace(/;$/, ''));
        else ignored.push(`${flag} ${arg}: a cookie file is not read`);
        break;
      case 'user-agent':
        implied.push(['User-Agent', arg]);
        break;
      case 'referer':
        implied.push(['Referer', arg.replace(/;auto$/, '')]);
        break;
      case 'oauth2-bearer':
        implied.push(['Authorization', `Bearer ${arg}`]);
        break;
      case 'url':
        urls.push(arg);
        break;
      case 'location':
        followRedirects = true;
        ignored.push(`${flag}: ${reason(name)}`);
        break;
      case 'insecure':
        insecure = true;
        break;
      case 'get':
        get = true;
        break;
      case 'head':
        head = true;
        break;
      default:
        ignored.push(`${flag}${arg ? ` ${arg}` : ''}: ${reason(name)}`);
    }
  };

  const takesValue = (name: string) => HANDLED_WITH_VALUE.has(name) || IGNORED_WITH_VALUE.has(name);
  for (let i = 1; i < words.length; i++) {
    const w = words[i].value;
    const next = (flag: string) => {
      if (i + 1 >= words.length) throw new Error(`${flag} needs a value after it.`);
      return words[++i].value;
    };
    if (w.startsWith('--') && w.length > 2) {
      const name = w.slice(2);
      apply(name, w, takesValue(name) ? next(w) : '');
    } else if (w.startsWith('-') && w.length > 1 && w !== '--') {
      // -sSL is three flags; -XPOST and -d'x' carry their value in the same word.
      for (let j = 1; j < w.length; j++) {
        const flag = `-${w[j]}`;
        const name = SHORT[w[j]] ?? flag;
        if (takesValue(name)) {
          apply(name, flag, j + 1 < w.length ? w.slice(j + 1) : next(flag));
          break;
        }
        apply(name, flag);
      }
    } else if (w !== '--') urls.push(w);
  }

  if (!urls.length) throw new Error('There is no URL in this command.');
  if (urls.length > 1) ignored.push(`${urls.length - 1} more ${urls.length > 2 ? 'URLs' : 'URL'} (${urls.slice(1).join(', ')}): only the first is converted`);
  if (parts.length && form.length) throw new Error('curl accepts -d or -F in one command, not both.');
  let url = /^[a-z][a-z0-9+.-]*:\/\//i.test(urls[0]) ? urls[0] : `http://${urls[0]}`;

  // Join the body: -d pieces with "&", --json pieces with nothing.
  let data: DataPart[] = [];
  parts.forEach(({ part, joiner }, i) => {
    const pieces: DataPart[] = i && joiner ? [{ kind: 'text', value: joiner }, part] : [part];
    for (const p of pieces) {
      const last = data[data.length - 1];
      if (p.kind === 'text' && last?.kind === 'text') last.value += p.value;
      else data.push({ ...p });
    }
  });

  if (get && data.length) {
    if (data.length === 1 && data[0].kind === 'text') url += (url.includes('?') ? '&' : '?') + data[0].value;
    else ignored.push('-G with data from a file: the file is not read, so its contents are missing from the query string');
    data = [];
  }

  if (cookies.length) implied.push(['Cookie', cookies.join('; ')]);
  if (json) implied.push(['Content-Type', 'application/json'], ['Accept', 'application/json']);
  else if (data.length) implied.push(['Content-Type', 'application/x-www-form-urlencoded']);
  for (const h of implied) if (headerIndex(headers, h[0]) < 0) headers.push(h);
  if (merged) ignored.push('Repeated headers: values with the same name are merged into one comma-separated header');

  if (!method) method = head ? 'HEAD' : get ? 'GET' : data.length || form.length ? 'POST' : 'GET';
  return { request: { method, url, headers, data, form, auth, insecure, followRedirects }, shell, ignored };
}

/* ---- Code generation --------------------------------------------------- */

const quote = (s: string) => escapeString(s, 'js', { quotes: true });
const pyQuote = (s: string) => escapeString(s, 'python', { quotes: true });
const indent = (text: string, pad: string) => text.replace(/\n/g, `\n${pad}`);
const baseName = (path: string) => path.split(/[\\/]/).pop() || path;

/** Whitespace outside strings removed, to compare JSON texts token for token. */
function compactJson(s: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      out += c;
      if (c === '\\') out += s[++i] ?? '';
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c !== ' ' && c !== '\n' && c !== '\r' && c !== '\t') out += c;
  }
  return out;
}

/**
 * The body as a parsed value, when it is JSON sent as JSON and re-serialising
 * it loses nothing. Large integers, duplicate keys and odd number spellings
 * fail the comparison and stay a string.
 */
function jsonBody(r: CurlRequest): { value: unknown } | null {
  const contentType = r.headers[headerIndex(r.headers, 'Content-Type')]?.[1] ?? '';
  if (!/\bjson\b/i.test(contentType) || r.data.length !== 1 || r.data[0].kind !== 'text') return null;
  try {
    const value: unknown = JSON.parse(r.data[0].value);
    return JSON.stringify(value) === compactJson(r.data[0].value) ? { value } : null;
  } catch {
    return null;
  }
}

/** Headers a browser sets itself and silently refuses to take from script. */
const FORBIDDEN = /^(accept-charset|accept-encoding|access-control-request-(headers|method)|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|set-cookie|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;

function jsBodyExpr(data: DataPart[]): string {
  if (data.length === 1 && data[0].kind === 'file' && data[0].binary) return `readFileSync(${quote(data[0].path)})`;
  return data
    .map((p) => (p.kind === 'text' ? quote(p.value) : `readFileSync(${quote(p.path)}, 'utf8')${p.binary ? '' : `.replace(/[\\r\\n]/g, '')`}`))
    .join(' + ');
}

function jsForm(form: FormField[]): string[] {
  const lines = ['const form = new FormData();'];
  for (const f of form) {
    if (f.source === 'upload') {
      const blob = `new Blob([/* contents of ${f.value} */]${f.type ? `, { type: ${quote(f.type)} }` : ''})`;
      lines.push(`form.append(${quote(f.name)}, ${blob}, ${quote(f.filename ?? baseName(f.value))});`);
    } else if (f.source === 'contents') lines.push(`form.append(${quote(f.name)}, '' /* contents of ${f.value} */);`);
    else lines.push(`form.append(${quote(f.name)}, ${quote(f.value)});`);
  }
  return lines;
}

const objectLiteral = (entries: string[], pad: string) => `{\n${entries.map((e) => `${pad}  ${e},\n`).join('')}${pad}}`;
const usesFiles = (r: CurlRequest) => r.data.some((p) => p.kind === 'file');

export function toFetch(r: CurlRequest): string {
  const before: string[] = [];
  const options: string[] = [];
  const json = jsonBody(r);

  if (r.method !== 'GET') options.push(`method: ${quote(r.method)}`);
  const headers = r.headers.map(([k, v]) => `${quote(k)}: ${quote(v)}`);
  if (r.auth && headerIndex(r.headers, 'Authorization') < 0) headers.push(`'Authorization': 'Basic ' + btoa(${quote(`${r.auth.user}:${r.auth.password}`)})`);
  if (headers.length) options.push(`headers: ${objectLiteral(headers, '  ')}`);
  if (r.form.length) {
    before.push(...jsForm(r.form), '');
    options.push('body: form');
  } else if (json) options.push(`body: JSON.stringify(${indent(JSON.stringify(json.value, null, 2), '  ')})`);
  else if (r.data.length) options.push(`body: ${jsBodyExpr(r.data)}`);

  const blocked = r.headers.map(([k]) => k).filter((k) => FORBIDDEN.test(k));
  if (blocked.length) before.push(`// A browser sets these headers itself and ignores them here: ${blocked.join(', ')}. Node sends them as written.`);
  if (r.insecure) before.push('// -k (skip certificate checks) has no fetch equivalent. In Node, set NODE_TLS_REJECT_UNAUTHORIZED=0 for the process.');

  const call = options.length ? `fetch(${quote(r.url)}, ${objectLiteral(options, '')})` : `fetch(${quote(r.url)})`;
  return [...(usesFiles(r) ? ["import { readFileSync } from 'node:fs';", ''] : []), ...before, `const response = await ${call};`].join('\n');
}

export function toAxios(r: CurlRequest): string {
  const imports = ["import axios from 'axios';"];
  const before: string[] = [];
  const json = jsonBody(r);
  const standard = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(r.method);
  const options = [`method: ${quote(standard ? r.method.toLowerCase() : r.method)}`, `url: ${quote(r.url)}`];

  if (r.headers.length) options.push(`headers: ${objectLiteral(r.headers.map(([k, v]) => `${quote(k)}: ${quote(v)}`), '  ')}`);
  if (r.auth) options.push(`auth: ${objectLiteral([`username: ${quote(r.auth.user)}`, `password: ${quote(r.auth.password)}`], '  ')}`);
  if (r.form.length) {
    before.push(...jsForm(r.form), '');
    options.push('data: form');
  } else if (json && typeof json.value === 'object' && json.value !== null) {
    // axios serialises objects and arrays to JSON itself; other JSON values must go as text.
    options.push(`data: ${indent(JSON.stringify(json.value, null, 2), '  ')}`);
  } else if (r.data.length) options.push(`data: ${jsBodyExpr(r.data)}`);
  if (r.insecure) {
    imports.push("import https from 'node:https';");
    options.push('httpsAgent: new https.Agent({ rejectUnauthorized: false })');
  }
  if (usesFiles(r)) imports.push("import { readFileSync } from 'node:fs';");

  return [...imports, '', ...before, `const response = await axios(${objectLiteral(options, '')});`].join('\n');
}

function pyLiteral(v: unknown, pad: string): string {
  if (v === null) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'string') return pyQuote(v);
  if (typeof v !== 'object') return String(v);
  const open = Array.isArray(v) ? '[' : '{';
  const close = Array.isArray(v) ? ']' : '}';
  const items = Array.isArray(v) ? v.map((x) => pyLiteral(x, `${pad}    `)) : Object.entries(v).map(([k, x]) => `${pyQuote(k)}: ${pyLiteral(x, `${pad}    `)}`);
  return items.length ? `${open}\n${items.map((x) => `${pad}    ${x},\n`).join('')}${pad}${close}` : open + close;
}

function pyBodyExpr(data: DataPart[]): string {
  if (data.length === 1 && data[0].kind === 'file' && data[0].binary) return `open(${pyQuote(data[0].path)}, 'rb')`;
  const expr = data
    .map((p) => (p.kind === 'text' ? pyQuote(p.value) : `open(${pyQuote(p.path)}).read()${p.binary ? '' : `.replace('\\r', '').replace('\\n', '')`}`))
    .join(' + ');
  // requests sends a str body as Latin-1; anything else has to be bytes.
  // eslint-disable-next-line no-control-regex
  const ascii = data.every((p) => p.kind === 'text' && /^[\x00-\x7f]*$/.test(p.value));
  return ascii ? expr : `${data.length > 1 ? `(${expr})` : expr}.encode('utf-8')`;
}

export function toPython(r: CurlRequest): string {
  const blocks: string[] = ['import requests'];
  const args = [pyQuote(r.url)];
  const json = jsonBody(r);

  if (r.headers.length) {
    blocks.push(`headers = ${pyLiteral(Object.fromEntries(r.headers), '')}`);
    args.push('headers=headers');
  }
  if (r.form.length) {
    const fields = r.form.map((f) => {
      const path = pyQuote(f.value);
      if (f.source === 'contents') return `(${pyQuote(f.name)}, (None, open(${path}).read()))`;
      if (f.source !== 'upload') return `(${pyQuote(f.name)}, (None, ${pyQuote(f.value)}))`;
      const tuple = [pyQuote(f.filename ?? baseName(f.value)), `open(${path}, 'rb')`, ...(f.type ? [pyQuote(f.type)] : [])];
      return `(${pyQuote(f.name)}, (${tuple.join(', ')}))`;
    });
    blocks.push(`files = [\n${fields.map((f) => `    ${f},\n`).join('')}]`);
    args.push('files=files');
  } else if (json) {
    blocks.push(`json_data = ${pyLiteral(json.value, '')}`);
    args.push('json=json_data');
  } else if (r.data.length) {
    blocks.push(`data = ${pyBodyExpr(r.data)}`);
    args.push('data=data');
  }
  if (r.auth) args.push(`auth=(${pyQuote(r.auth.user)}, ${pyQuote(r.auth.password)})`);
  if (r.insecure) args.push('verify=False');
  // requests follows redirects for every method except HEAD.
  if (r.followRedirects && r.method === 'HEAD') args.push('allow_redirects=True');

  const standard = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(r.method);
  const fn = standard ? `requests.${r.method.toLowerCase()}` : 'requests.request';
  if (!standard) args.unshift(pyQuote(r.method));
  const call = args.length === 1 ? `${fn}(${args[0]})` : `${fn}(\n${args.map((a) => `    ${a},\n`).join('')})`;
  blocks.push(`response = ${call}`);
  return blocks.join('\n\n');
}
