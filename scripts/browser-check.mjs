// Opens every page in headless Chrome and reports what only a browser shows:
// exceptions, console errors, a missing heading, sideways scrolling on a phone,
// and file tools whose sample gives no result. With --cases it runs the known
// answers and awkward values of the tools that work on files (scripts/browser-cases.mjs)
// inside the page, with --live those of the live pages (scripts/live-cases.mjs), with --shell the search box, saved tools and menus (scripts/shell-case.mjs). PDFs are read back with poppler (brew install poppler). Needs a dev server, so it is not part of `npm run check`:
//
//   npm run dev
//   node scripts/browser-check.mjs [--cases | --live | --shell] [part of a slug ...] [--base http://localhost:5173]
//   XUTIL_LANG=de node scripts/browser-check.mjs --base http://localhost:4173/de   (every page of one language, from `npm run preview`)
// With XUTIL_LANG set for the dev server too, --cases tries only the awkward values of the file tools, in that language.
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash, loadLocale } from './i18n.mjs';
import { LANG, categories, tools } from './registry.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--base');
const base = at >= 0 ? args.splice(at, 2)[1] : 'http://localhost:5173';
const prefix = new URL(base).pathname.replace(/\/$/, '');
const sampleLabel = LANG === 'en' ? 'Try a sample' : Object.values(loadLocale(LANG)).map((f) => f[hash('Try a sample')]).find(Boolean);
const cases = args.includes('--cases');
const live = args.includes('--live');
const shell = args.includes('--shell');
const only = args.filter((a) => !a.startsWith('--'));
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dir = mkdtempSync(join(tmpdir(), 'xutil-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
for (const s of ['SIGINT', 'SIGTERM', 'SIGPIPE']) process.on(s, () => { chrome.kill(); process.exit(1); });
const port = await new Promise((ok, no) => {
  let log = '';
  chrome.stderr.on('data', (d) => {
    log += d;
    const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(log);
    if (m) ok(m[1]);
  });
  chrome.on('exit', () => no(new Error(`Chrome did not start: ${log}`)));
});

const poppler = (cmd, ...a) => new Promise((ok, no) => execFile(cmd, a, { maxBuffer: 1e9 }, (e, out, err) => (e ? no(new Error(`${cmd}: ${err || e.message}`)) : ok(out))));
/** What another PDF reader makes of a file: facts, words with their places, and a picture of each page at 72 dpi. */
async function readPdf(b64) {
  const at = mkdtempSync(join(dir, 'pdf-'));
  const file = join(at, 'in.pdf');
  writeFileSync(file, Buffer.from(b64, 'base64'));
  const [info, words] = await Promise.all([poppler('pdfinfo', file), poppler('pdftotext', '-bbox', file, '-'), poppler('pdftoppm', '-r', '72', '-png', file, join(at, 'p'))]);
  const un = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const pages = [...words.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((m) => ({ w: Number(m[1]), h: Number(m[2]), words: [...m[3].matchAll(/<word xMin="(\S+)" yMin="(\S+)" xMax="(\S+)" yMax="(\S+)">(.*?)<\/word>/g)].map((w) => ({ t: un(w[5]), x: Number(w[1]), y: Number(w[2]), x1: Number(w[3]), y1: Number(w[4]) })) }));
  const png = readdirSync(at).filter((f) => f.endsWith('.png')).sort().map((f) => readFileSync(join(at, f)).toString('base64'));
  return { info, pages, png };
}

const boss = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
await new Promise((r) => (boss.onopen = r));
const born = [];
boss.onmessage = ({ data }) => { const m = JSON.parse(data); born[m.id]?.(m.result.targetId); };

async function tab() {
  // Each in a window of its own: a tab in the background draws no frames.
  const target = await new Promise((r) => { boss.send(JSON.stringify({ id: born.push(r) - 1, method: 'Target.createTarget', params: { url: 'about:blank', newWindow: true } })); });
  const ws = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${target}`);
  await new Promise((r) => (ws.onopen = r));
  const waiting = new Map();
  const problems = [];
  let id = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) return void (waiting.get(m.id)?.(m), waiting.delete(m.id));
    if (m.method === 'Runtime.bindingCalled') {
      const { id: call, b64 } = JSON.parse(m.params.payload);
      const back = (o) => send('Runtime.evaluate', { expression: `__back(${call}, ${JSON.stringify(o)})` });
      return void readPdf(b64).then((ok) => back({ ok }), (e) => back({ error: e.message }));
    }
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/cloudflareinsights/.test(m.params.entry.url)) problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await Promise.all([send('Runtime.enable'), send('Log.enable'), send('Page.enable'), send('Network.enable'), send('Runtime.addBinding', { name: 'toNode' })]);
  // Visits of this check are not to be counted.
  await send('Network.setBlockedURLs', { urls: ['*cloudflareinsights.com*'] });
  const width = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  await width(Number(process.env.WIDTH) || 375, 800);
  await send('Page.navigate', { url: base });
  await run(`new Promise(r => { const f = () => document.querySelector('h1') ? r() : setTimeout(f, 50); f(); })`);
  return { run, width, problems };
}

let bad = 0;
const fail = (where, what) => { bad++; console.log(`FAIL ${where}: ${what}`); };
const wanted = (slug) => !only.length || only.some((o) => slug.includes(o));

try {
  if (cases) {
    // The big file, and one small file for each newer group of tools.
    const more = readdirSync(new URL('./browser-cases/', import.meta.url)).filter((f) => f.endsWith('.mjs'));
    const list = Object.assign({}, (await import('./browser-cases.mjs')).default, ...(await Promise.all(more.map((f) => import(`./browser-cases/${f}`)))).map((m) => m.default));
    const t = await tab();
    const engine = `const E = await import('/src/specs/engine.ts');
      const specs = Object.assign({}, ...(await Promise.all(${JSON.stringify([...new Set(tools.filter((x) => x.spec && list[x.slug]).map((x) => x.file))])}.map(f => import('/' + f).then(m => m.default, () => ({}))))));`;
    const slugs = (await t.run(`(async () => { ${engine} return Object.keys(specs); })()`)).filter(wanted);
    let runs = 0;
    const queue = [...slugs];
    // Four tabs at a time.
    const tabs = [t, ...(await Promise.all(Array.from({ length: Math.min(3, slugs.length - 1) }, tab)))];
    await Promise.all(tabs.map(async (t) => { while (queue.length) {
      const slug = queue.shift();
      if (!list[slug]) { fail(slug, 'has no case in scripts/browser-cases.mjs'); continue; }
      const r = await t.run(`(async () => {
        ${engine}
        const spec = specs[${JSON.stringify(slug)}];
        const out = [];
        let runs = 0;
        const run = (over = {}, files) => { runs++; const { errors, vals } = E.readFields(spec, { ...E.defaults(spec), ...Object.fromEntries(spec.fields.filter(f => f.sample).map(f => [f.k, f.sample])), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) }); if (!vals) throw new Error('field: ' + Object.values(errors).join(' ')); return Promise.resolve(files ?? spec.files?.sample() ?? []).then(files => spec.run({ ...vals, files })); };
        const pixels = async (f) => { const b = await createImageBitmap(f.blob ?? f); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return c.getImageData(0, 0, b.width, b.height); };
        const at = (p, x, y) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
        const image = async (w, h, f, type = 'image/png') => { const c = new OffscreenCanvas(w, h); const g = c.getContext('2d'); f(g); return new File([await c.convertToBlob({ type })], 'test.png', { type }); };
        const eq = (got, want, what = '') => { const [a, b] = [JSON.stringify(got), JSON.stringify(want)]; if (a !== b) out.push(what + ' got ' + a + ', want ' + b); };
        const near = (got, want, by, what = '') => { if (!(Math.abs(got - want) <= by)) out.push(what + ' got ' + got + ', want ' + want); };
        const hear = async (f) => { const b = await (f.blob ?? f).arrayBuffer(); const v = new DataView(b); const a = await new OfflineAudioContext(1, 1, v.getUint32(24, true)).decodeAudioData(b); return { rate: a.sampleRate, n: a.length, ch: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)) }; };
        const S = await import('/src/utils/sound.ts');
        const sound = (secs, f, rate = 44100, k = 1) => new File([S.toWav({ rate, channels: Array.from({ length: k }, (_, c) => Float32Array.from({ length: Math.round(secs * rate) }, (_, i) => f(i / rate, c))) })], 'test.wav', { type: 'audio/wav' });
        const sine = (hz, a = 0.5) => (t) => a * Math.sin(2 * Math.PI * hz * t);
        const tone = (x, rate) => { let [n, first, last] = [0, -1, 0]; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) { const at = i - x[i] / (x[i] - x[i - 1]); if (first < 0) first = at; else n++; last = at; } return (n / (last - first)) * rate; };
        const raw = async (f) => new Uint8Array(await (f.blob ?? f).arrayBuffer());
        const text = (f) => (f.blob ?? f).text();
        const pack = async (o, name) => { const z = await (await import('/src/utils/zip.ts')).loadZip(); return new File([z.zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new TextEncoder().encode(v)])))], name); };
        const P = await import('/src/utils/pdf.ts');
        const make = (await import('/src/specs/pdfFiles.ts')).samplePdf;
        const calls = window.__calls ??= [];
        window.__back = (id, o) => o.error ? calls[id][1](new Error(o.error)) : calls[id][0](o.ok);
        const read = async (f) => {
          const b = new Uint8Array(await (f.blob ?? f).arrayBuffer());
          let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
          const r = await new Promise((ok, no) => { calls.push([ok, no]); toNode(JSON.stringify({ id: calls.length - 1, b64: btoa(s) })); });
          const pages = await Promise.all(r.pages.map(async (p, i) => { const q = await pixels(new Blob([Uint8Array.from(atob(r.png[i]), c => c.charCodeAt(0))])); const [w, h] = (p.w > p.h) === (q.width > q.height) ? [p.w, p.h] : [p.h, p.w]; return { ...p, w, h, text: p.words.map(w => w.t).join(' '), px: (x, y) => { const [a, b] = [Math.floor(x), Math.floor(y)]; return a < 0 || b < 0 || a >= q.width || b >= q.height ? null : [...q.data.subarray((b * q.width + a) * 4, (b * q.width + a) * 4 + 3)]; } }; }));
          pages.info = r.info;
          return pages;
        };
        // Is what page a shows at (x, y) found on page b at (X + kx, Y + ky)? Only points in even areas count; box limits them on b.
        const same = (a, b, k, X, Y, what, box = [0, 0, 1e9, 1e9]) => {
          const n = { white: [0, 0], color: [0, 0] };
          const close = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 12);
          for (let y = 4; y < a.h - 4; y += 3) for (let x = 4; x < a.w - 4; x += 3) {
            const p = a.px(x, y);
            if (![[-3, 0], [3, 0], [0, -3], [0, 3]].every(([i, j]) => close(p, a.px(x + i, y + j)))) continue;
            const [u, v] = [X + (x + 0.5) * k, Y + (y + 0.5) * k];
            const q = u < box[0] || v < box[1] || u >= box[2] || v >= box[3] ? null : b.px(u, v);
            if (!q) continue;
            const t = n[p.every(c => c > 245) ? 'white' : 'color'];
            t[0]++; if (close(p, q)) t[1]++;
          }
          if (n.white[0] < 100 || n.white[1] / n.white[0] < 0.96 || n.color[1] < n.color[0] * 0.96) out.push((what ?? '') + ' pages differ: ' + JSON.stringify(n));
          return n;
        };
        const turned = async (f, by) => new File([await P.rotatePdf(new Uint8Array(await f.arrayBuffer()), [1], by)], f.name, { type: 'application/pdf' });
        const fails = async (p, re) => { try { await p; out.push('should have failed with ' + re); } catch (e) { if (!re.test(e.message)) out.push('failed with ' + e.message + ', want ' + re); } };
        if (${LANG === 'en'}) try { await (${list[slug].toString()})({ run, pixels, at, image, eq, near, fails, specs, E, hear, sound, sine, tone, S, P, make, read, same, turned, raw, text, pack }); } catch (e) { out.push('threw ' + (e.stack ?? e)); }
        // Awkward values, one field at a time.
        const files = await spec.files?.sample() ?? [];
        for (const f of spec.fields) {
          const values = f.type === 'select' ? f.options.map(o => o[0]) : f.type === 'check' ? ['', '1'] : f.type === 'color' ? ['#000000', '#ffffff'] : f.type === 'num' ? ['0', '-1', '1', '0.5', '7', '100', '1e6', '1e300', f.min, f.max].filter(x => x !== undefined).map(String) : ['', ' ', '👩‍👩‍👧', '<b>', 'x'.repeat(3000)];
          for (const v of values) {
            const raw = { ...E.defaults(spec), ...Object.fromEntries(spec.fields.filter(g => g.sample).map(g => [g.k, g.sample])), [f.k]: v };
            // Fields that only show for one choice need that choice made.
            if (f.when && !f.when(raw)) for (const g of spec.fields) if (g.type === 'select') for (const [o] of g.options) if (!f.when(raw) && f.when({ ...raw, [g.k]: o })) raw[g.k] = o;
            const { vals } = E.readFields(spec, raw);
            if (!vals) continue;
            runs++;
            const t0 = performance.now();
            try {
              const o = await spec.run({ ...vals, files });
              const text = JSON.stringify([o.rows, o.note, o.table]);
              if (/NaN|undefined|Infinity|∞/.test(text)) out.push(f.k + '=' + v + ' shows ' + text.slice(0, 200));
              if (!o.files?.length && !o.text && !o.rows?.length && !o.svg) out.push(f.k + '=' + v + ' gives nothing');
              if (o.files?.some(x => !x.blob.size)) out.push(f.k + '=' + v + ' gives an empty file');
            } catch (e) { if (e.constructor !== Error || !/[.?)。？）]$/.test(e.message)) out.push(f.k + '=' + v + ' threw ' + e.constructor.name + ': ' + e.message); }
            const ms = performance.now() - t0;
            if (ms > 6000) out.push(f.k + '=' + v + ' took ' + Math.round(ms) + ' ms');
          }
        }
        return { out, runs };
      })()`);
      runs += r.runs;
      r.out.slice(0, 6).forEach((m) => fail(slug, m.slice(0, 400)));
      if (r.out.length > 6) fail(slug, `and ${r.out.length - 6} more`);
    } }));
    console.log(bad ? `${bad} problem(s)` : `${slugs.length} file tools OK, ${runs} runs`);
  } else if (live) {
    const list = (await import('./live-cases.mjs')).default;
    const queue = tools.filter((t) => /src\/specs\/live/.test(t.file) && wanted(t.slug));
    const n = queue.length;
    await Promise.all(Array.from({ length: Math.min(4, n) }, async () => {
      const t = await tab();
      await t.width(1100, 900);
      while (queue.length) {
        const { slug, name } = queue.shift();
        if (!list[slug]) { fail(slug, 'has no case in scripts/live-cases.mjs'); continue; }
        t.problems.length = 0;
        const out = await t.run(`(async () => {
          const out = [];
          const wait = (ms) => new Promise(r => setTimeout(r, ms));
          const until = async (ok, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (ok()) return true; await wait(20); } return Boolean(ok()); };
          Object.keys(localStorage).filter(k => k.startsWith('xutil:live:')).forEach(k => localStorage.removeItem(k));
          history.pushState(null, '', '/${slug}'); dispatchEvent(new PopStateEvent('popstate'));
          if (!await until(() => document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(name)} && !document.querySelector('main [aria-busy=true]'), 15000)) return ['did not open: ' + (document.querySelector('main') ?? document.body).innerText.slice(0, 300)];
          await wait(80);
          const $$ = (q) => [...document.querySelectorAll(q)];
          // The tool alone: its explainer below may well say what a case waits for.
          const body = () => document.querySelector('.tool-layout > div').innerText;
          const big = () => document.querySelector('main p.font-mono').textContent.trim();
          const eq = (...x) => { const [got, want, what = ''] = x.length > 1 ? x : [x[0], true]; const [a, b] = [JSON.stringify(got), JSON.stringify(want)]; if (a !== b) out.push(what + ' got ' + a + ', want ' + b); };
          const near = (got, want, by, what = '') => { if (!(Math.abs(got - want) <= by)) out.push(what + ' got ' + got + ', want ' + want); };
          const click = (label) => { const b = $$('main button').find(b => b.textContent.trim() === label && !b.disabled) ; if (!b) throw new Error('no button ' + label); b.click(); };
          const field = (label) => { const l = $$('main label').find(l => l.textContent.trim().startsWith(label)); return (l && (l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'))) || $$('main [aria-label="' + label + '"]')[0]; };
          const type = (label, v) => { const e = field(label); if (!e) throw new Error('no field ' + label); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
          const check = (label) => $$('main label').find(l => l.textContent.trim() === label).querySelector('input').click();
          const key = (k) => { document.activeElement?.blur?.(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
          const down = (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
          const drag = async (el, pts) => { const b = el.getBoundingClientRect(); const at = (t, [x, y]) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, clientX: b.left + x, clientY: b.top + y, buttons: 1, bubbles: true })); at('pointerdown', pts[0]); for (const p of pts.slice(1)) { at('pointermove', p); await wait(20); } at('pointerup', pts[pts.length - 1]); await wait(30); };
          const make = (p) => import(p);
          const undo = [];
          const swap = (o, k, v) => { const old = o[k]; o[k] = v; undo.push(() => { o[k] = old; }); return old; };
          // Files the page hands out, instead of downloads.
          const saved = () => { const list = []; const urls = new Map(); const mk = swap(URL, 'createObjectURL', (b) => { const u = mk.call(URL, b); urls.set(u, b); return u; }); swap(HTMLAnchorElement.prototype, 'click', function () { list.push({ name: this.download, blob: urls.get(this.href) }); }); return list; };
          // Oscillators that start: their pitch and moment.
          const heard = () => { const h = { hz: [], starts: [], nodes: [] }; const st = swap(OscillatorNode.prototype, 'start', function (t = 0) { h.hz.push(this.frequency.value); h.starts.push(t); h.nodes.push(this); return st.call(this, t); }); return h; };
          const tones = (f) => { const c = new AudioContext(); swap(navigator.mediaDevices, 'getUserMedia', async () => { await c.resume(); const d = new MediaStreamAudioDestinationNode(c, { channelCount: 1 }); f(c, d); return d.stream; }); };
          const fakeScreen = () => { const c = document.createElement('canvas'); [c.width, c.height] = [320, 200]; const g = c.getContext('2d'); let n = 0; const id = setInterval(() => { g.fillStyle = 'hsl(' + n++ * 9 + ' 80% 50%)'; g.fillRect(0, 0, 320, 200); }, 33); undo.push(() => clearInterval(id)); for (const k of ['getDisplayMedia', 'getUserMedia']) swap(navigator.mediaDevices, k, async () => c.captureStream(30)); };
          const L = await import('/src/live/logic.ts');
          try { await (${list[slug].toString()})({ $$, body, big, eq, near, click, set: type, type, check, key, down, drag, wait, until, make, saved, heard, tones, fakeScreen, L }); } catch (e) { out.push('threw ' + String(e.message ?? e)); }
          if (out.length) out.push('  page: ' + body().slice(0, 260).split('\\n').join(' '));
          undo.reverse().forEach(f => f());
          return out;
        })()`);
        [...out, ...t.problems].slice(0, 6).forEach((m) => fail(slug, m.slice(0, 500)));
      }
    }));
    console.log(bad ? `${bad} problem(s)` : `${n} live pages OK`);
  } else if (shell) {
    const { default: test } = await import('./shell-case.mjs');
    const t = await tab();
    for (const w of [1280, 375]) {
      await t.width(w, 850);
      t.problems.length = 0;
      const out = await t.run(`(${test.toString()})(${w})`);
      [...out, ...t.problems].forEach((m) => fail(`${w} px`, m));
    }
    console.log(bad ? `${bad} problem(s)` : 'search box, saved tools and menus OK');
  } else {
    const pages = ['', 'tools', 'saved', 'guides', ...categories.map((c) => c.slug), ...tools.map((t) => t.slug)].filter((s) => wanted(s));
    const queue = [...pages];
    let done = 0;
    await Promise.all(Array.from({ length: Math.min(4, pages.length) }, async () => {
      const t = await tab();
      while (queue.length) {
        const slug = queue.shift();
        t.problems.length = 0;
        const file = tools.find((x) => x.slug === slug)?.name;
        const r = await t.run(`(async () => {
          const wait = (ok, ms) => new Promise(r => { const t0 = performance.now(); const f = () => ok() ? r(true) : performance.now() - t0 > ms ? r(false) : setTimeout(f, 25); f(); });
          const out = [];
          const was = document.title;
          history.pushState(null, '', ${JSON.stringify(`${prefix}/${slug}`)});
          dispatchEvent(new PopStateEvent('popstate'));
          const name = ${JSON.stringify(file ?? '')};
          if (!await wait(() => { const h = document.querySelector('main h1, h1'); return h && (name ? h.textContent.trim() === name : ${slug ? 'document.title !== was' : 'true'}); }, 15000)) return ['no heading "' + name + '", but "' + document.querySelector('h1')?.textContent + '"'];
          await wait(() => !document.querySelector('[aria-busy=true]'), 3000);
          await new Promise(r => setTimeout(r, 60));
          const sample = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(sampleLabel)});
          if (sample) {
            const before = document.querySelectorAll('main button').length;
            sample.click();
            if (!await wait(() => ${LANG !== 'en'} && document.querySelectorAll('main button').length > before || [...document.querySelectorAll('main button, main dl, main table, main textarea[readonly]')].some(b => b.tagName !== 'BUTTON' || /^Download/.test(b.textContent.trim())), 20000)) out.push('the sample gives no result: ' + document.querySelector('main')?.innerText.slice(0, 300));
            await new Promise(r => setTimeout(r, 100));
          }
          const wide = () => { const d = document.documentElement; return d.scrollWidth > d.clientWidth + 1 ? d.scrollWidth + ' px wide on a screen of ' + d.clientWidth + ' (' + [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > d.clientWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto, .overflow-hidden')).slice(0, 2).map(e => e.tagName + '.' + String(e.className).slice(0, 60)).join(' ') + ')' : ''; };
          if (wide()) out.push(wide());
          if (/\\bNaN\\b|\\bundefined\\b|\\[object Object\\]/.test(document.querySelector('main')?.innerText.split('About ')[0] ?? '') && !/JavaScript|TypeScript|JSON/i.test(name)) out.push('shows NaN, undefined or [object Object]');
          for (const e of document.querySelectorAll('main input:not([type=hidden]), main select, main textarea')) if (!e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.closest('[aria-hidden=true]') && e.offsetParent) { out.push('an unlabelled ' + e.tagName.toLowerCase()); break; }
          return out;
        })()`).catch((e) => [String(e.message)]);
        for (const p of [...r, ...new Set(t.problems)]) fail(`/${slug}`, p);
        if (++done % 100 === 0) console.log(`… ${done} of ${pages.length}`);
      }
    }));
    console.log(bad ? `${bad} problem(s) on ${pages.length} pages` : `${pages.length} pages OK`);
  }
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(bad ? 1 : 0);
