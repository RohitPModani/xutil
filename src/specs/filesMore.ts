import { marked } from 'marked';
import Papa from 'papaparse';
import { loadZip } from '../utils/zip';
import { check, escapeXml, fix, num, pos, select, text, unit, type Cell, type Specs } from './engine';
import { all, attr, latin, one, unzip, words, xlsxParts, xml, XLSX, zipped } from './documents';
import { bytesOf, decode, file, HERE, readText, size, textFile, writeCsv } from './files';

const stem = (n: string) => n.replace(/(?!^)\.[^.]*$/, '');
const enc = new TextEncoder();
const bin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const countWords = (t: string) => (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
/** Text of a direct child, whatever its prefix. */
const kid = (e: Element, k: string) => [...e.children].find((c) => c.localName === k)?.textContent?.trim() ?? '';
const iso = (ms: number) => (Math.abs(ms) <= 8.64e15 ? new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z') : '');
const unUrl = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const capped = (t: string) => (t.length > 100000 ? `${t.slice(0, 100000)}\n…` : t);
/** Links under a heading for each folder. */
const mdLinks = (list: { title: string; url: string; folder: string }[]) => {
  let out = '';
  list.forEach((x, i) => {
    if (x.folder !== (list[i - 1]?.folder ?? '')) out += `${out ? '\n' : ''}## ${x.folder || '–'}\n\n`;
    out += `- [${(x.title || x.url).replace(/[[\]\\]/g, '\\$&')}](${/[\s()<>]/.test(x.url) ? `<${x.url.replace(/[<>]/g, encodeURIComponent)}>` : x.url})\n`;
  });
  return out;
};

/* ---- PowerPoint ---- */
type Zip = Record<string, Uint8Array>;
/** Where the relationships of one part point. */
const rels = (z: Zip, path: string) => {
  const dir = path.replace(/[^/]*$/, '');
  return all(xml(z[`${dir}_rels/${path.slice(dir.length)}.rels`]), 'Relationship').map((r) => ({ id: r.getAttribute('Id') ?? '', type: r.getAttribute('Type') ?? '', path: unUrl(new URL(r.getAttribute('Target') ?? '', `http://x/${dir}`).pathname.slice(1)) }));
};
interface SlideLine { t: string; lvl: number; kind: 'bullet' | 'row' | 'para' }
function slideLines(d: Document): { title: string; lines: SlideLine[] } {
  let title = '';
  const lines: SlideLine[] = [];
  const para = (p: Element) => all(p, '*').map((e) => (e.localName === 't' ? e.textContent ?? '' : e.localName === 'br' ? '\n' : '')).join('');
  for (const e of all(d, '*')) {
    if (e.localName === 'tbl') for (const r of all(e, 'tr')) lines.push({ t: all(r, 'tc').map((c) => all(c, 'p').map(para).join(' ').trim()).join('\t'), lvl: 0, kind: 'row' });
    if (e.localName !== 'sp') continue;
    const ph = all(e, 'ph')[0];
    const type = ph ? ph.getAttribute('type') ?? 'body' : '';
    if (/^(sldNum|dt|ftr|hdr|sldImg)$/.test(type)) continue;
    for (const p of all(e, 'p')) {
      const t = para(p).trim();
      if (!t) continue;
      if (/^(title|ctrTitle)$/.test(type) && !title) title = t.replace(/\s+/g, ' ');
      else lines.push({ t, lvl: Number(all(p, 'pPr')[0]?.getAttribute('lvl')) || 0, kind: type === 'body' ? 'bullet' : 'para' });
    }
  }
  return { title, lines };
}
const DML = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const shape = (type: string, paras: string) => `<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${paras}</p:txBody></p:sp>`;
const para = (t: string, lvl = 0) => `<a:p><a:pPr lvl="${lvl}"/><a:r><a:t>${t}</a:t></a:r></a:p>`;
const slide = (root: string, ...shapes: string[]) => `<p:${root} ${DML}><p:cSld><p:spTree>${shapes.join('')}</p:spTree></p:cSld></p:${root}>`;
const relsFile = (list: [type: string, target: string][]) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const PPTX: Record<string, string> = {
  'ppt/presentation.xml': `<p:presentation ${DML}><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>`,
  'ppt/_rels/presentation.xml.rels': relsFile([['slide', 'slides/slide1.xml'], ['slide', 'slides/slide2.xml']]),
  'ppt/slides/slide1.xml': slide('sld', shape('title', para('Quarterly review')), shape('body', para('Sales rose by 12%') + para('Europe led the way', 1))),
  'ppt/slides/_rels/slide1.xml.rels': relsFile([['notesSlide', '../notesSlides/notesSlide1.xml']]),
  'ppt/notesSlides/notesSlide1.xml': slide('notes', shape('sldNum', para('1')), shape('body', para('Thank the team first.'))),
  'ppt/slides/slide2.xml': slide('sld', shape('title', para('Next steps')), shape('body', para('Open two shops'))),
};

/* ---- JSON to Excel ---- */
// ponytail: the shared writer takes text only, so numbers and booleans travel behind a private-use mark and are retyped in the sheet XML. Give xlsxParts typed cells if a third caller needs them.
const [NUM, BOOL] = ['\ue002', '\ue000'];
const clean = (s: string) => s.replace(/[\ue000\ue002]/g, '').slice(0, 32767);
const cellOf = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'number' ? NUM + v : typeof v === 'boolean' ? BOOL + v : clean(typeof v === 'string' ? v : JSON.stringify(v)));
const plainObject = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
function jsonRows(v: unknown): string[][] {
  const list = Array.isArray(v) ? (v as unknown[]) : [v];
  if (!list.length) return [];
  if (list.every(Array.isArray)) return (list as unknown[][]).map((r) => r.map(cellOf));
  if (!list.every(plainObject)) return [['value'], ...list.map((x) => [cellOf(x)])];
  const keys = [...new Set(list.flatMap((x) => Object.keys(x)))];
  return [keys.map(clean), ...list.map((x) => keys.map((k) => cellOf(x[k])))];
}
const typed = (sheet: string) => sheet.replace(/ t="inlineStr"><is><t xml:space="preserve">\ue002([^<]*)<\/t><\/is><\/c>/g, '><v>$1</v></c>').replace(/ t="inlineStr"><is><t xml:space="preserve">\ue000(true|false)<\/t><\/is><\/c>/g, (_, b: string) => ` t="b"><v>${b === 'true' ? 1 : 0}</v></c>`);

/* ---- Mailboxes ---- */
const SEPARATOR = /^From \S.*\d\d:\d\d.*\b(19|20)\d\d\b/;
const MBOX = 'From MAILER-DAEMON Mon Jan  6 09:00:00 2025\nFrom: =?utf-8?Q?Anna_M=C3=BCller?= <anna@example.com>\nTo: ben@example.com\nSubject: =?utf-8?Q?Caf=C3=A9_on_Friday=3F?=\nDate: Mon, 6 Jan 2025 09:00:00 +0000\n\nShall we meet at ten?\n>From what I hear, it is busy.\n\nFrom ben@example.com Tue Jan  7 18:30:00 2025\nFrom: Ben <ben@example.com>\nTo: anna@example.com\nSubject: Re: Friday\nDate: Tue, 7 Jan 2025 19:30:00 +0100\n\nYes, ten is fine.\n\n';

/* ---- Places and tracks ---- */
interface Pt { lat: number; lon: number; ele?: number; time?: string }
interface Line { name: string; desc: string; route: boolean; segs: Pt[][] }
interface Geo { places: (Pt & { name: string; desc: string })[]; lines: Line[]; areas: number }
const float = (x: unknown) => parseFloat(String(x));
/** One point, or none when it is not on the globe. */
const pt = (lat: unknown, lon: unknown, ele?: unknown, time?: unknown): Pt[] => {
  const [a, o, e] = [float(lat), float(lon), float(ele)];
  if (!(Math.abs(a) <= 90 && Math.abs(o) <= 180)) return [];
  const t = typeof time === 'string' && Number.isFinite(Date.parse(time)) ? time.trim() : '';
  return [{ lat: a, lon: o, ...(Number.isFinite(e) ? { ele: e } : {}), ...(t ? { time: t } : {}) }];
};
const long = (segs: Pt[][]) => segs.filter((s) => s.length > 1);
function readGpx(d: Document): Geo {
  const pts = (e: Element, k: string) => all(e, k).flatMap((p) => pt(p.getAttribute('lat'), p.getAttribute('lon'), kid(p, 'ele'), kid(p, 'time')));
  return {
    places: all(d, 'wpt').flatMap((w) => pt(w.getAttribute('lat'), w.getAttribute('lon'), kid(w, 'ele'), kid(w, 'time')).map((p) => ({ ...p, name: kid(w, 'name'), desc: kid(w, 'desc') }))),
    lines: [...all(d, 'rte').map((r) => ({ name: kid(r, 'name'), desc: kid(r, 'desc'), route: true, segs: long([pts(r, 'rtept')]) })), ...all(d, 'trk').map((t) => ({ name: kid(t, 'name'), desc: kid(t, 'desc'), route: false, segs: long(all(t, 'trkseg').map((s) => pts(s, 'trkpt'))) }))].filter((l) => l.segs.length),
    areas: 0,
  };
}
function readKml(d: Document): Geo {
  const g: Geo = { places: [], lines: [], areas: 0 };
  const list = (e: Element) => (e.textContent ?? '').trim().split(/\s+/).flatMap((c) => { const [o, a, h] = c.split(','); return pt(a, o, h); });
  for (const pm of all(d, 'Placemark')) {
    const [name, desc, stamp] = [kid(pm, 'name'), kid(pm, 'description'), all(pm, 'TimeStamp')[0]];
    for (const p of all(pm, 'Point')) { const [o, a, h] = kid(p, 'coordinates').split(','); g.places.push(...pt(a, o, h, stamp && kid(stamp, 'when')).map((q) => ({ ...q, name, desc }))); }
    const segs = long([...all(pm, 'LineString').map((l) => all(l, 'coordinates').flatMap(list)), ...all(pm, 'Track').map((t) => { const when = all(t, 'when').map((w) => w.textContent ?? ''); return all(t, 'coord').flatMap((c, i) => { const [o, a, h] = (c.textContent ?? '').trim().split(/\s+/); return pt(a, o, h, when[i]); }); })]);
    if (segs.length) g.lines.push({ name, desc, route: false, segs });
    g.areas += all(pm, 'Polygon').length;
  }
  return g;
}
function readGeoJson(root: unknown): Geo {
  const g: Geo = { places: [], lines: [], areas: 0 };
  const obj = (x: unknown) => (plainObject(x) ? x : {});
  const arr = (x: unknown) => (Array.isArray(x) ? (x as unknown[]) : []);
  const word = (x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '');
  const at = (c: unknown, time?: unknown) => pt(arr(c)[1], arr(c)[0], arr(c)[2], time);
  const walk = (x: unknown, props: Record<string, unknown>, depth = 0) => {
    const v = obj(x);
    const [name, desc] = [word(props.name ?? props.title), word(props.description ?? props.desc)];
    if (depth > 20) return;
    if (v.type === 'FeatureCollection') arr(v.features).forEach((f) => walk(f, {}, depth + 1));
    else if (v.type === 'Feature') walk(v.geometry, obj(v.properties), depth + 1);
    else if (v.type === 'GeometryCollection') arr(v.geometries).forEach((f) => walk(f, props, depth + 1));
    else if (v.type === 'Point' || v.type === 'MultiPoint') (v.type === 'Point' ? [v.coordinates] : arr(v.coordinates)).forEach((c) => g.places.push(...at(c, props.time).map((q) => ({ ...q, name, desc }))));
    else if (v.type === 'LineString' || v.type === 'MultiLineString') {
      const one = v.type === 'LineString';
      const times = props.coordTimes ?? obj(props.coordinateProperties).times;
      const segs = long((one ? [v.coordinates] : arr(v.coordinates)).map((s, i) => arr(s).flatMap((c, k) => at(c, arr(one ? times : arr(times)[i])[k]))));
      if (segs.length) g.lines.push({ name, desc, route: false, segs });
    } else if (v.type === 'Polygon' || v.type === 'MultiPolygon') g.areas++;
  };
  walk(root, {});
  return g;
}
/** Decimal, since GPX and KML do not allow 1e-7. */
const dec = (n: number) => (/e/.test(String(n)) ? n.toFixed(9).replace(/\.?0+$/, '') : String(n));
const tag = (k: string, v: string | number | undefined) => (v === undefined || v === '' ? '' : `<${k}>${escapeXml(typeof v === 'number' ? dec(v) : v)}</${k}>`);
function writeGpx(g: Geo): string {
  const p = (k: string, q: Pt, more = '') => `<${k} lat="${dec(q.lat)}" lon="${dec(q.lon)}">${tag('ele', q.ele)}${tag('time', q.time)}${more}</${k}>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="XUtil" xmlns="http://www.topografix.com/GPX/1/1">\n${[
    ...g.places.map((w) => p('wpt', w, tag('name', w.name) + tag('desc', w.desc))),
    ...g.lines.filter((l) => l.route).map((l) => `<rte>${tag('name', l.name)}${tag('desc', l.desc)}${l.segs.flat().map((q) => p('rtept', q)).join('')}</rte>`),
    ...g.lines.filter((l) => !l.route).map((l) => `<trk>${tag('name', l.name)}${tag('desc', l.desc)}${l.segs.map((s) => `<trkseg>${s.map((q) => p('trkpt', q)).join('')}</trkseg>`).join('')}</trk>`),
  ].join('\n')}\n</gpx>\n`;
}
const timed = (l: Line) => l.segs.every((s) => s.every((q) => q.time));
function writeKml(g: Geo): string {
  const c = (q: Pt) => [q.lon, q.lat, ...(q.ele === undefined ? [] : [q.ele])].map(dec).join(',');
  const shape = (l: Line) => {
    const t = timed(l);
    // A gx:Track holds a time for every point; a LineString holds none.
    const parts = l.segs.map((s) => (t ? `<gx:Track>${s.map((q) => tag('when', q.time)).join('')}${s.map((q) => `<gx:coord>${dec(q.lon)} ${dec(q.lat)} ${dec(q.ele ?? 0)}</gx:coord>`).join('')}</gx:Track>` : `<LineString><tessellate>1</tessellate><coordinates>${s.map(c).join(' ')}</coordinates></LineString>`));
    return parts.length === 1 ? parts[0] : t ? `<gx:MultiTrack>${parts.join('')}</gx:MultiTrack>` : `<MultiGeometry>${parts.join('')}</MultiGeometry>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">\n<Document>\n${[
    ...g.places.map((w) => `<Placemark>${tag('name', w.name)}${tag('description', w.desc)}${w.time ? `<TimeStamp>${tag('when', w.time)}</TimeStamp>` : ''}<Point><coordinates>${c(w)}</coordinates></Point></Placemark>`),
    ...g.lines.map((l) => `<Placemark>${tag('name', l.name)}${tag('description', l.desc)}${shape(l)}</Placemark>`),
  ].join('\n')}\n</Document>\n</kml>\n`;
}
function writeGeoJson(g: Geo): string {
  const pos = (q: Pt) => [q.lon, q.lat, ...(q.ele === undefined ? [] : [q.ele])];
  const props = (name: string, desc: string, more: object) => ({ ...(name ? { name } : {}), ...(desc ? { description: desc } : {}), ...more });
  const features = [
    ...g.places.map((w) => ({ type: 'Feature', properties: props(w.name, w.desc, w.time ? { time: w.time } : {}), geometry: { type: 'Point', coordinates: pos(w) } })),
    ...g.lines.map((l) => { const many = l.segs.length > 1; const times = l.segs.map((s) => s.map((q) => q.time)); return { type: 'Feature', properties: props(l.name, l.desc, timed(l) ? { coordTimes: many ? times : times[0] } : {}), geometry: many ? { type: 'MultiLineString', coordinates: l.segs.map((s) => s.map(pos)) } : { type: 'LineString', coordinates: l.segs[0].map(pos) } }; }),
  ];
  return `{"type":"FeatureCollection","features":[\n${features.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`;
}
const GPX = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="XUtil" xmlns="http://www.topografix.com/GPX/1/1">\n<wpt lat="54.4609" lon="-3.0886"><ele>70</ele><name>Car park</name><desc>Pay at the machine</desc></wpt>\n<trk><name>Lake walk</name><trkseg><trkpt lat="54.4609" lon="-3.0886"><ele>70</ele><time>2025-05-03T09:00:00Z</time></trkpt><trkpt lat="54.4652" lon="-3.0811"><ele>112</ele><time>2025-05-03T09:12:00Z</time></trkpt><trkpt lat="54.4701" lon="-3.0764"><ele>95</ele><time>2025-05-03T09:25:00Z</time></trkpt></trkseg></trk>\n</gpx>\n';

/* ---- Torrents ---- */
type Ben = number | Uint8Array | Ben[] | Map<string, Ben>;
function bdecode(b: Uint8Array): { root: Ben; info?: [number, number] } {
  let i = 0;
  let info: [number, number] | undefined;
  const bad = () => new Error('This is not a torrent file, or it is damaged.');
  const read = (depth: number): Ben => {
    if (depth > 100 || i >= b.length) throw bad();
    const c = b[i];
    if (c === 0x69) {
      const e = b.indexOf(0x65, i);
      const s = latin(b.subarray(i + 1, Math.max(e, i + 1)));
      if (e < 0 || !/^-?\d{1,16}$/.test(s)) throw bad();
      i = e + 1;
      return Number(s);
    }
    if (c === 0x6c) {
      const out: Ben[] = [];
      for (i++; b[i] !== 0x65; ) out.push(read(depth + 1));
      i++;
      return out;
    }
    if (c === 0x64) {
      const out = new Map<string, Ben>();
      for (i++; b[i] !== 0x65; ) {
        const k = read(depth + 1);
        if (!(k instanceof Uint8Array)) throw bad();
        const from = i;
        out.set(latin(k), read(depth + 1));
        if (!depth && latin(k) === 'info') info = [from, i];
      }
      i++;
      return out;
    }
    const colon = b.indexOf(0x3a, i);
    const n = colon < 0 || colon - i > 12 ? NaN : Number(latin(b.subarray(i, colon)));
    if (c < 0x30 || c > 0x39 || !Number.isInteger(n) || colon + 1 + n > b.length) throw bad();
    i = colon + 1 + n;
    return b.subarray(colon + 1, i);
  };
  return { root: read(0), info };
}
const bstr = (s: string) => `${s.length}:${s}`;
/** Bencode as a string of bytes. */
const bencode = (v: unknown): string => (typeof v === 'number' ? `i${v}e` : typeof v === 'string' ? bstr(latin(enc.encode(v))) : v instanceof Uint8Array ? bstr(latin(v)) : Array.isArray(v) ? `l${v.map(bencode).join('')}e` : `d${Object.keys(v as object).sort().map((k) => bstr(k) + bencode((v as Record<string, unknown>)[k])).join('')}e`);
const TORRENT = { announce: 'udp://tracker.example.org:6969/announce', 'announce-list': [['udp://tracker.example.org:6969/announce'], ['https://tracker.example.net/announce']], comment: 'Photos from the lake', 'created by': 'XUtil', 'creation date': 1735689600, info: { files: [{ length: 1048576, path: ['photos', 'lake.jpg'] }, { length: 2048, path: ['readme.txt'] }], name: 'holiday', 'piece length': 262144, pieces: new Uint8Array(100) } };

/* ---- OpenDocument ---- */
const ODF = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"';
const odtCell = (t: string) => `<table:table-cell><text:p>${t}</text:p></table:table-cell>`;
const ODT: Record<string, string> = {
  mimetype: 'application/vnd.oasis.opendocument.text',
  'content.xml': `<office:document-content ${ODF}><office:body><office:text><text:h text:outline-level="1">Minutes</text:h><text:p>We met on <text:span>Monday</text:span>.<text:line-break/>Everyone came.</text:p><text:list><text:list-item><text:p>Book the room</text:p></text:list-item><text:list-item><text:p>Send the notes</text:p></text:list-item></text:list><table:table><table:table-row>${odtCell('Item')}${odtCell('Cost')}</table:table-row><table:table-row>${odtCell('Room')}${odtCell('40')}</table:table-row></table:table></office:text></office:body></office:document-content>`,
};
function odtText(root: Element): string {
  const out: string[] = [];
  const inline = (e: Node): string => [...e.childNodes].map((c) => {
    if (c.nodeType === 3) return c.nodeValue ?? '';
    if (!(c instanceof Element)) return '';
    switch (c.localName) {
      case 's': return ' '.repeat(Math.min(1000, Number(attr(c, 'c')) || 1));
      case 'tab': return '\t';
      case 'line-break': return '\n';
      case 'note': case 'annotation': case 'tracked-changes': return '';
      default: return inline(c);
    }
  }).join('');
  const walk = (e: Element, depth: number) => {
    for (const c of e.children) {
      if (c.localName === 'p' || c.localName === 'h') out.push((depth ? `${'  '.repeat(depth - 1)}- ` : '') + inline(c));
      else if (c.localName === 'list') for (const item of c.children) walk(item, depth + 1);
      else if (c.localName === 'table') for (const r of all(c, 'table-row')) out.push(all(r, 'table-cell').map((x) => all(x, 'p').map(inline).join(' ')).join('\t'));
      else if (c.localName !== 'tracked-changes') walk(c, depth);
    }
  };
  walk(root, 0);
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

const BOOKMARKS = '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n    <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>\n    <DL><p>\n        <DT><A HREF="https://example.com/" ADD_DATE="1700000000">Example</A>\n        <DT><H3 ADD_DATE="1700000100">Reading</H3>\n        <DL><p>\n            <DT><A HREF="https://example.org/news" ADD_DATE="1700086400">News &amp; views</A>\n        </DL><p>\n    </DL><p>\n    <DT><A HREF="https://example.com/" ADD_DATE="1700172800">Example again</A>\n</DL><p>\n';
const OPML = '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>Subscriptions</title></head><body>\n<outline text="News">\n<outline type="rss" text="Example News" xmlUrl="https://example.com/feed.xml" htmlUrl="https://example.com/"/>\n<outline type="rss" text="Science &amp; Nature" xmlUrl="https://example.org/science/rss" htmlUrl="https://example.org/science"/>\n</outline>\n<outline type="rss" text="A Podcast" xmlUrl="https://example.net/podcast.rss"/>\n</body></opml>\n';
/* ---- Fonts ---- */
const u16 = (...n: number[]) => n.flatMap((x) => [(x >> 8) & 255, x & 255]);
const u32 = (n: number) => u16(Math.floor(n / 65536), n % 65536);
/** The tables that describe a font, without any glyphs: enough to show what the tool reads. */
function sampleFont(): Uint8Array {
  const texts: [number, string][] = [[0, 'Copyright 2025 The Sample Authors'], [1, 'Sample Sans'], [2, 'Bold'], [4, 'Sample Sans Bold'], [5, 'Version 1.002'], [9, 'A. Designer'], [13, 'SIL Open Font License 1.1']];
  const data = texts.map(([, t]) => [...t].flatMap((c) => u16(c.charCodeAt(0))));
  let off = 0;
  const name = [...u16(0, texts.length, 6 + texts.length * 12), ...texts.flatMap(([id], i) => { const r = u16(3, 1, 0x409, id, data[i].length, off); off += data[i].length; return r; }), ...data.flat()];
  const head: number[] = Array(54).fill(0);
  head.splice(18, 2, ...u16(1000));
  const os2: number[] = Array(78).fill(0);
  os2.splice(4, 4, ...u16(700, 5));
  const fvar = [...u16(1, 0, 16, 2, 1, 20, 0, 0), ...bin('wght'), ...u32(100 * 65536), ...u32(400 * 65536), ...u32(900 * 65536), ...u16(0, 256)];
  const tabs: [string, number[]][] = [['OS/2', os2], ['fvar', fvar], ['head', head], ['maxp', [...u32(0x5000), ...u16(3)]], ['name', name]];
  let at = 12 + tabs.length * 16;
  const dir = tabs.flatMap(([t, d]) => { const r = [...bin(t), ...u32(0), ...u32(at), ...u32(d.length)]; at += Math.ceil(d.length / 4) * 4; return r; });
  return Uint8Array.from([...u32(0x10000), ...u16(tabs.length, 64, 2, 16), ...dir, ...tabs.flatMap(([, d]) => [...d, ...Array(Math.ceil(d.length / 4) * 4 - d.length).fill(0)])]);
}
const WEIGHTS = ['Thin', 'Extra light', 'Light', 'Regular', 'Medium', 'Semi-bold', 'Bold', 'Extra bold', 'Black'];
const WIDTHS = ['Ultra condensed', 'Extra condensed', 'Condensed', 'Semi-condensed', 'Normal', 'Semi-expanded', 'Expanded', 'Extra expanded', 'Ultra expanded'];
/* ---- Video ---- */
/** Two seconds of a drawn clock, red for the first second and blue after it. */
export async function sampleVideo(): Promise<File[]> {
  const c = document.createElement('canvas');
  [c.width, c.height] = [320, 180];
  const g = c.getContext('2d');
  const type = typeof MediaRecorder === 'undefined' ? undefined : ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!g || !type) throw new Error('Your browser cannot record a sample video. Choose a video file instead.');
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: type });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const t0 = performance.now();
  const draw = () => { const t = (performance.now() - t0) / 1000; g.fillStyle = t < 1 ? '#c0392b' : '#2980b9'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.font = '48px sans-serif'; g.fillText(`${t.toFixed(1)} s`, 24, 104); };
  draw();
  rec.start();
  await new Promise<void>((ok) => { const id = setInterval(() => { draw(); if (performance.now() - t0 > 2000) { clearInterval(id); ok(); } }, 33); });
  await new Promise((ok) => { rec.onstop = ok; rec.stop(); });
  return [new File(parts, `sample.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type: type.split(';')[0] })];
}
const MOST_FRAMES = 200;
const AS = (list: [string, string][]) => select('f', 'Save as', list);

/* ---- Markdown to Word ---- */
const WML = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MONO = '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>';
const MD_SAMPLE = '# Project plan\n\nThis plan has **bold**, *italic*, ~~struck~~ and `code` text, and a [link](https://example.com/docs?a=1&b=2).\n\n## Steps\n\n1. Write the draft\n2. Check it\n   - Spelling\n   - Numbers\n3. Send it\n\n> Keep it short.\n\n| Task | Days |\n| --- | ---: |\n| Draft | 3 |\n| Review | 1 |\n\n---\n\n```js\nconst total = 3 + 1;\n```\n\n![Chart of the plan](chart.png)\n';
interface Tok { type: string; raw: string; text?: string; tokens?: Tok[]; depth?: number; href?: string; ordered?: boolean; start?: number | ''; items?: Tok[]; task?: boolean; checked?: boolean; header?: Tok[]; rows?: Tok[][]; align?: (string | null)[] }
interface Fmt { b?: boolean; i?: boolean; s?: boolean; code?: boolean; link?: boolean }
/** `&amp;`, `&copy;` and `&#65;` as the characters they stand for. */
const entity = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|[a-z][a-z0-9]{1,30});/gi, (m: string, d?: string, h?: string) => {
  if (!d && !h) return new DOMParser().parseFromString(m, 'text/html').body.textContent ?? m;
  const n = parseInt(d ?? h ?? '', d ? 10 : 16);
  return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : m;
});
/** One run of text. XML has no place for control characters, so they go. */
const wRun = (t: string, f: Fmt) => {
  const pr = `${f.link ? '<w:rStyle w:val="Hyperlink"/>' : ''}${f.code ? MONO : ''}${f.b ? '<w:b/>' : ''}${f.i ? '<w:i/>' : ''}${f.s ? '<w:strike/>' : ''}`;
  const body = Array.from(t, (c) => (c.charCodeAt(0) < 32 && c !== '\t' && c !== '\n' ? '' : c)).join('').split('\n').map((l) => (l ? `<w:t xml:space="preserve">${escapeXml(l)}</w:t>` : '')).join('<w:br/>');
  return body ? `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${body}</w:r>` : '';
};
function mdToDocx(md: string, letter: boolean) {
  const links = new Map<string, string>();
  const nums: string[] = [];
  const count = { images: 0, headings: 0, tables: 0 };
  const [pageW, pageH] = letter ? [12240, 15840] : [11906, 16838];
  const absolute = (href: string) => /^[a-z][a-z0-9+.-]*:/i.test(href);
  const inline = (list: Tok[] | undefined, f: Fmt): string => (list ?? []).map((t): string => {
    if (t.type === 'strong') return inline(t.tokens, { ...f, b: true });
    if (t.type === 'em') return inline(t.tokens, { ...f, i: true });
    if (t.type === 'del') return inline(t.tokens, { ...f, s: true });
    if (t.type === 'codespan') return wRun(t.text ?? '', { ...f, code: true });
    if (t.type === 'br') return '<w:r><w:br/></w:r>';
    if (t.type === 'html') return /^<br\s*\/?>$/i.test(t.raw.trim()) ? '<w:r><w:br/></w:r>' : '';
    if (t.type === 'image') { count.images++; return wRun(entity(t.text ?? '') || 'Picture', f); }
    if (t.type === 'link') {
      const href = t.href ?? '';
      // A link to a place in the same file has nowhere to point in the document.
      if (f.link || !absolute(href)) return inline(t.tokens, f);
      if (!links.has(href)) links.set(href, `rId${links.size + 3}`);
      return `<w:hyperlink r:id="${links.get(href)}" w:history="1">${inline(t.tokens, { ...f, link: true })}</w:hyperlink>`;
    }
    if (t.tokens) return inline(t.tokens, f);
    return wRun(entity(t.text ?? t.raw).replace(/\n/g, ' '), f);
  }).join('');
  const par = (runs: string, o: { style?: string; num?: [id: number, lvl: number]; left?: number; extra?: string } = {}) => {
    const pr = `${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.num ? `<w:numPr><w:ilvl w:val="${o.num[1]}"/><w:numId w:val="${o.num[0]}"/></w:numPr>` : ''}${o.extra ?? ''}${o.left ? `<w:ind w:left="${o.left}"/>` : ''}`;
    return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${runs}</w:p>`;
  };
  /** `first` is the number or bullet of a list item, which its first paragraph carries. */
  const blocks = (list: Tok[], quote: boolean, depth: number, first?: { num: [number, number]; mark: string }): string => {
    let lead = first;
    const left = depth >= 0 ? 720 * (depth + 1) : 0;
    const style = quote ? 'Quote' : undefined;
    const take = () => { const l = lead; lead = undefined; return l; };
    const flush = () => { const l = take(); return l ? par(wRun(l.mark, {}), { style, num: l.num }) : ''; };
    const out = list.map((t): string => {
      if (t.type === 'heading') { count.headings++; return flush() + par(inline(t.tokens, {}), { style: `Heading${Math.min(6, Math.max(1, t.depth ?? 1))}` }); }
      if (t.type === 'paragraph' || t.type === 'text') { const l = take(); return par((l?.mark ? wRun(l.mark, {}) : '') + inline(t.tokens ?? [{ type: 'text', raw: t.raw, text: t.text }], {}), l ? { style, num: l.num } : { style, left }); }
      if (t.type === 'code') return flush() + par(wRun(t.text ?? '', { code: true }), { style: 'CodeBlock', left });
      if (t.type === 'hr') return flush() + par('', { extra: '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>' });
      if (t.type === 'blockquote') return flush() + blocks(t.tokens ?? [], true, depth);
      if (t.type === 'html') return t.raw.trim() ? flush() + par(wRun(t.raw.trim(), {}), { style, left }) : '';
      if (t.type === 'list') {
        const lvl = Math.min(depth + 1, 8);
        const id = nums.length + 1;
        // A list of its own each time, so that numbering starts again.
        nums.push(`<w:num w:numId="${id}"><w:abstractNumId w:val="${t.ordered ? 1 : 0}"/>${t.ordered ? `<w:lvlOverride w:ilvl="${lvl}"><w:startOverride w:val="${typeof t.start === 'number' ? t.start : 1}"/></w:lvlOverride>` : ''}</w:num>`);
        return flush() + (t.items ?? []).map((it) => blocks(it.tokens ?? [], quote, lvl, { num: [id, lvl], mark: it.task ? (it.checked ? '☑ ' : '☐ ') : '' })).join('');
      }
      if (t.type === 'table') {
        count.tables++;
        const cols = Math.max(1, t.header?.length ?? 1);
        const w = Math.floor((pageW - 2880 - left) / cols);
        const cell = (c: Tok, i: number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p>${t.align?.[i] ? `<w:pPr><w:jc w:val="${t.align[i]}"/></w:pPr>` : ''}${inline(c.tokens, { b: head })}</w:p></w:tc>`;
        const row = (r: Tok[], head: boolean) => `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${r.map((c, i) => cell(c, i, head)).join('')}</w:tr>`;
        // Word wants a paragraph after a table.
        return `${flush()}<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/>${left ? `<w:tblInd w:w="${left}" w:type="dxa"/>` : ''}<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>${row(t.header ?? [], true)}${(t.rows ?? []).map((r) => row(r, false)).join('')}</w:tbl><w:p/>`;
      }
      return '';
    }).join('');
    return out + flush();
  };
  const body = blocks(marked.lexer(md, { gfm: true }) as unknown as Tok[], false, -1);
  const lvl = (i: number, ordered: boolean) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${i + 1}.` : '•◦▪'[i % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  const abstract = (id: number) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>${Array.from({ length: 9 }, (_, i) => lvl(i, id === 1)).join('')}</w:abstractNum>`;
  const heading = (n: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${[40, 32, 28, 26, 24, 22][n - 1]}"/><w:szCs w:val="${[40, 32, 28, 26, 24, 22][n - 1]}"/></w:rPr></w:style>`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const parts: Record<string, string> = {
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOCX}.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `${XML_HEAD}<w:document ${WML}><w:body>${body}<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${XML_HEAD}<w:styles ${WML}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3, 4, 5, 6].map(heading).join('')}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="999999"/></w:pBdr><w:ind w:left="360"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:rPr>${MONO}<w:sz w:val="20"/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': `${XML_HEAD}<w:numbering ${WML}>${abstract(0)}${abstract(1)}${nums.join('')}</w:numbering>`,
    'word/_rels/document.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/numbering" Target="numbering.xml"/>${[...links].map(([href, id]) => `<Relationship Id="${id}" Type="${R}/hyperlink" Target="${escapeXml(href)}" TargetMode="External"/>`).join('')}</Relationships>`,
  };
  return { parts, count, links: links.size };
}

/* ---- Word to Markdown ---- */
interface Seg { t: string; b: boolean; i: boolean; s: boolean; code: boolean; href: string }
const child = (e: Element | undefined, k: string) => (e ? [...e.children].find((c) => c.localName === k) : undefined);
const valOf = (e: Element | undefined) => (e ? attr(e, 'val') : '');
const PICTURE = '\ue001';
function docxToMd(z: Zip) {
  if (!z['word/document.xml']) throw new Error('This is not a Word file (.docx).');
  const body = all(xml(z['word/document.xml']), 'body')[0];
  if (!body) throw new Error('This is not a Word file (.docx).');
  const targets = new Map(all(xml(z['word/_rels/document.xml.rels']), 'Relationship').map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']));
  const names = new Map(all(xml(z['word/styles.xml']), 'style').map((x) => [attr(x, 'styleId'), valOf(child(x, 'name'))]));
  const numbering = xml(z['word/numbering.xml']);
  const levels = (e: Element) => new Map(all(e, 'lvl').map((l) => [attr(l, 'ilvl'), { fmt: valOf(child(l, 'numFmt')), start: Number(valOf(child(l, 'start')) || 1) }]));
  const abstracts = new Map(all(numbering, 'abstractNum').map((a) => [attr(a, 'abstractNumId'), levels(a)]));
  const lists = new Map(all(numbering, 'num').map((n) => [attr(n, 'numId'), { levels: abstracts.get(valOf(child(n, 'abstractNumId'))), starts: new Map(all(n, 'lvlOverride').map((o) => [attr(o, 'ilvl'), valOf(child(o, 'startOverride'))])) }]));
  const count = { images: 0, headings: 0, tables: 0 };
  const on = (pr: Element | undefined, k: string) => { const e = child(pr, k); return Boolean(e) && !/^(0|false|none)$/.test(valOf(e)); };
  const walk = (e: Element, href: string, out: Seg[]) => {
    for (const c of e.children) {
      const k = c.localName;
      if (k === 'hyperlink') walk(c, targets.get(attr(c, 'id')) ?? (attr(c, 'anchor') ? `#${attr(c, 'anchor')}` : ''), out);
      else if (/^(ins|smartTag|sdt|sdtContent|fldSimple|customXml)$/.test(k)) walk(c, href, out);
      if (k !== 'r') continue;
      const pr = child(c, 'rPr');
      const style = valOf(child(pr, 'rStyle'));
      const font = child(pr, 'rFonts');
      const f = { b: on(pr, 'b') || /^strong$/i.test(style), i: on(pr, 'i') || /^emphasis$/i.test(style), s: on(pr, 'strike') || on(pr, 'dstrike'), code: /code|verbatim|source/i.test(style) || /courier|consolas|mono|menlo/i.test(font ? attr(font, 'ascii') : ''), href };
      for (const x of c.children) {
        const n = x.localName;
        const picture = /^(drawing|pict|object|AlternateContent)$/.test(n);
        if (picture) count.images++;
        const t = n === 't' ? x.textContent ?? '' : n === 'tab' ? '\t' : n === 'br' || n === 'cr' ? '\n' : n === 'noBreakHyphen' ? '-' : picture ? PICTURE : '';
        const last = out[out.length - 1];
        if (!t) continue;
        if (last && last.b === f.b && last.i === f.i && last.s === f.s && last.code === f.code && last.href === f.href) last.t += t;
        else out.push({ t, ...f });
      }
    }
  };
  const escapeMd = (t: string) => t.replace(/[\\`*_[\]<>|~]/g, '\\$&');
  // ponytail: bold text that touches italic text gives ***, which a reader may pair up wrongly. Put a zero-width space between them if it comes up.
  const render = (segs: Seg[], nl: string, plain = false): string => {
    let out = '';
    for (let i = 0; i < segs.length;) {
      let j = i;
      let inner = '';
      for (; j < segs.length && segs[j].href === segs[i].href; j++) {
        const g = segs[j];
        const [, pre, core, post] = /^(\s*)([\s\S]*?)(\s*)$/.exec(g.t) ?? ['', '', g.t, ''];
        const tick = core.includes('`') ? '``' : '`';
        let x = !core ? '' : g.code ? `${tick}${core.replace(/\n/g, ' ')}${tick}` : escapeMd(core).replace(/\n/g, nl);
        if (core && !g.code) { if (g.s) x = `~~${x}~~`; if (g.i) x = `*${x}*`; if (g.b && !plain) x = `**${x}**`; }
        inner += pre.replace(/\n/g, nl) + x + post.replace(/\n/g, nl);
      }
      const href = segs[i].href;
      out += href && inner.trim() ? `[${inner.trim()}](${/[\s()<>]/.test(href) ? `<${href.replace(/[<>]/g, encodeURIComponent)}>` : href})` : inner;
      i = j;
    }
    return out.split(PICTURE).join('![image]()');
  };
  const out: { kind: string; text: string }[] = [];
  const push = (kind: string, text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind && /^(li|code|quote)$/.test(kind)) last.text += `${kind === 'quote' ? '\n>\n' : '\n'}${text}`;
    else out.push({ kind, text });
  };
  const counters = new Map<string, number>();
  const blocksOf = (e: Element): Element[] => [...e.children].flatMap((c) => (c.localName === 'sdt' ? blocksOf(child(c, 'sdtContent') ?? c) : [c]));
  const segsOf = (p: Element) => { const s: Seg[] = []; walk(p, '', s); return s; };
  for (const e of blocksOf(body)) {
    if (e.localName === 'tbl') {
      count.tables++;
      const rows = [...e.children].filter((r) => r.localName === 'tr').map((r) => [...r.children].filter((c) => c.localName === 'tc'));
      const cols = Math.max(1, ...rows.map((r) => r.length));
      const cell = (c: Element | undefined, head: boolean) => (c ? blocksOf(c).filter((p) => p.localName === 'p').map((p) => render(segsOf(p), '<br>', head).trim()).filter(Boolean).join('<br>') : '');
      const line = (r: Element[], head: boolean) => `| ${Array.from({ length: cols }, (_, i) => cell(r[i], head)).join(' | ')} |`;
      const side = (c: Element | undefined) => { const jc = valOf(child(child(c ? child(c, 'p') : undefined, 'pPr'), 'jc')); return jc === 'right' || jc === 'end' ? '---:' : jc === 'center' ? ':---:' : '---'; };
      if (rows.length) push('table', [line(rows[0], true), `| ${Array.from({ length: cols }, (_, i) => side((rows[1] ?? rows[0])[i])).join(' | ')} |`, ...rows.slice(1).map((r) => line(r, false))].join('\n'));
      continue;
    }
    if (e.localName !== 'p') continue;
    const pPr = child(e, 'pPr');
    const id = valOf(child(pPr, 'pStyle'));
    const style = `${id} ${names.get(id) ?? ''}`;
    const segs = segsOf(e);
    if (/code|source|preformatted|verbatim/i.test(style)) { push('code', segs.map((x) => x.t).join('')); continue; }
    const text = render(segs, '  \n').trim().replace(/^([#>+-])(?=\s|#|$)/, '\\$1').replace(/^(\d+)([.)]\s)/, '$1\\$2');
    if (!text) { if (child(child(pPr, 'pBdr'), 'bottom')) push('hr', '---'); continue; }
    const level = /heading\s?([1-6])/i.exec(style)?.[1] ?? (/(^|\s)title(\s|$)/i.test(style) ? '1' : '');
    const numPr = child(pPr, 'numPr');
    const [numId, ilvl] = [valOf(child(numPr, 'numId')), valOf(child(numPr, 'ilvl')) || '0'];
    if (level) { count.headings++; push('h', `${'#'.repeat(Number(level))} ${text.replace(/\s*\n/g, ' ')}`); }
    else if (numPr && numId !== '0' && numId) {
      const list = lists.get(numId);
      const key = `${numId}:${ilvl}`;
      for (const k of [...counters.keys()]) if (Number(k.split(':')[1]) > Number(ilvl)) counters.delete(k);
      const n = counters.has(key) ? (counters.get(key) ?? 0) + 1 : Number(list?.starts.get(ilvl) || list?.levels?.get(ilvl)?.start || 1);
      counters.set(key, n);
      const bullet = (list?.levels?.get(ilvl)?.fmt ?? 'bullet') === 'bullet';
      push('li', `${'    '.repeat(Number(ilvl))}${bullet ? '-' : `${n}.`} ${text.replace(/\n/g, `\n${'    '.repeat(Number(ilvl) + 1)}`)}`);
    } else if (/quote/i.test(style)) push('quote', `> ${text.replace(/\n/g, '\n> ')}`);
    else push('p', text);
  }
  const fence = (t: string) => { const f = t.includes('```') ? '`````' : '```'; return `${f}\n${t}\n${f}`; };
  return { text: out.length ? `${out.map((x) => (x.kind === 'code' ? fence(x.text) : x.text)).join('\n\n')}\n` : '', count };
}

/* ---- CSV to calendar ---- */
const CSV_EVENTS = 'Subject,Start Date,Start Time,End Date,End Time,All Day Event,Description,Location\nTeam meeting,2025-03-10,09:00,2025-03-10,10:30,False,"Agenda: budget, hiring",Room 4\nPublic holiday,2025-04-18,,,,True,,\n';
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');
/** Lines of at most 75 octets, cut between characters. */
const icsFold = (line: string) => { let out = ''; let n = 0; for (const c of line) { const w = enc.encode(c).length; if (n + w > 75) { out += '\r\n '; n = 1; } out += c; n += w; } return out; };
const two = (n: number) => String(n).padStart(2, '0');
type Ymd = [y: number, m: number, d: number];
type Hms = [h: number, m: number, s: number];
const realDay = (y: number, m: number, d: number): Ymd | null => { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 1000 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? [y, m, d] : null; };
const dayOf = (v: string, monthFirst: boolean): Ymd | null => {
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v);
  if (m) return realDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(v);
  return m ? realDay(Number(m[3]), Number(m[monthFirst ? 1 : 2]), Number(m[monthFirst ? 2 : 1])) : null;
};
const clockOf = (v: string): Hms | null => {
  const m = /^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(?:([ap])\.?\s?m\.?)?$/i.exec(v);
  if (!m || (m[2] === undefined && !m[4])) return null;
  const [h, min, sec] = [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
  if (min > 59 || sec > 59 || (m[4] ? h < 1 || h > 12 : h > 23)) return null;
  return [m[4] ? (h % 12) + (/p/i.test(m[4]) ? 12 : 0) : h, min, sec];
};
const nextDay = ([y, m, d]: Ymd): Ymd => { const t = new Date(Date.UTC(y, m - 1, d + 1)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; };
const ymd = ([y, m, d]: Ymd) => `${String(y).padStart(4, '0')}${two(m)}${two(d)}`;
const hms = ([h, m, s]: Hms) => `${two(h)}${two(m)}${two(s)}`;
const COLUMNS: [key: string, names: RegExp][] = [['subject', /^(subject|title|summary|name|event)$/], ['sd', /^(start date|date)$/], ['st', /^start time$/], ['ed', /^end date$/], ['et', /^end time$/], ['all', /^(all day event|all day|allday)$/], ['desc', /^(description|notes)$/], ['loc', /^(location|where|place)$/], ['start', /^start$/], ['end', /^end$/]];
function csvToIcs(rows: string[][], monthFirst: boolean, utc: boolean, stamp: string) {
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/[\s_-]+/g, ' '));
  const at: Record<string, number> = {};
  for (const [key, names] of COLUMNS) at[key] = head.findIndex((h) => names.test(h));
  if (at.subject < 0 || (at.sd < 0 && at.start < 0)) throw new Error('The first row must name the columns. It needs at least “Subject” and “Start Date”.');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//XUtil//CSV to ICS//EN', 'CALSCALE:GREGORIAN'];
  let events = 0;
  let allDay = 0;
  rows.slice(1).forEach((r, i) => {
    if (r.every((c) => !c.trim())) return;
    const row = i + 2;
    const cell = (k: string) => (at[k] < 0 ? '' : (r[at[k]] ?? '').trim());
    const bad = (k: string, what: string, how: string): never => { throw new Error(`Row ${row}: the column “${(rows[0][at[k]] ?? '').trim()}” holds “${cell(k)}”, which is not a ${what}. Write it as ${how}.`); };
    const day = (k: string) => dayOf(cell(k), monthFirst) ?? bad(k, 'date', '2025-03-31');
    const clock = (k: string) => clockOf(cell(k)) ?? bad(k, 'time', '14:30 or 2:30 PM');
    /** One `Start` or `End` cell that holds date and time together. */
    const both = (k: string): { d: Ymd; t?: Hms; z: boolean } => {
      const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(cell(k));
      const d = m ? dayOf(m[1], false) : null;
      const t = m?.[2] ? clockOf(m[2]) : undefined;
      if (!m || !d || t === null) return bad(k, 'date and time', '2025-03-31T14:30');
      if (!t || !m[3]) return { d, t, z: false };
      // A time with a zone is moved to UTC.
      const u = new Date(Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1], t[2]) - (/z/i.test(m[3]) ? 0 : (m[3][0] === '-' ? -1 : 1) * (Number(m[3].slice(1, 3)) * 60 + Number(m[3].slice(-2))) * 60000));
      return { d: [u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate()], t: [u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds()], z: true };
    };
    let from: { d: Ymd; t?: Hms; z: boolean };
    let to: { d: Ymd; t?: Hms; z: boolean } | undefined;
    if (at.sd >= 0) {
      if (!cell('sd')) bad('sd', 'date', '2025-03-31');
      const whole = /^(true|yes|y|1|x)$/i.test(cell('all')) || !cell('st');
      from = { d: day('sd'), t: whole ? undefined : clock('st'), z: false };
      if (whole) to = { d: cell('ed') ? day('ed') : from.d, z: false };
      else if (cell('ed') || cell('et')) to = { d: cell('ed') ? day('ed') : from.d, t: cell('et') ? clock('et') : from.t, z: false };
    } else {
      from = both('start');
      if (cell('end')) to = both('end');
      else if (!from.t) to = { d: from.d, z: false };
      if (to && Boolean(to.t) !== Boolean(from.t)) bad('end', from.t ? 'date and time' : 'date without a time', from.t ? '2025-03-31T14:30' : '2025-03-31');
    }
    const order = (x: { d: Ymd; t?: Hms }) => ymd(x.d) + (x.t ? hms(x.t) : '');
    if (to && order(to) < order(from)) throw new Error(`Row ${row}: the event ends before it starts. Check its dates and times.`);
    const when = (name: string, x: { d: Ymd; t?: Hms; z: boolean }) => (x.t ? `${name}:${ymd(x.d)}T${hms(x.t)}${x.z || utc ? 'Z' : ''}` : `${name};VALUE=DATE:${ymd(x.d)}`);
    events++;
    if (!from.t) allDay++;
    // The same file gives the same identifiers, so a second import updates the events.
    lines.push('BEGIN:VEVENT', `UID:row${row}-${order(from)}-${cell('subject').length}@xutil-csv-to-ics`, `DTSTAMP:${stamp}`, when('DTSTART', from));
    // An all-day event ends on the morning after its last day.
    if (to) lines.push(when('DTEND', from.t ? to : { ...to, d: nextDay(to.d) }));
    lines.push(`SUMMARY:${icsText(cell('subject'))}`);
    if (cell('desc')) lines.push(`DESCRIPTION:${icsText(cell('desc'))}`);
    if (cell('loc')) lines.push(`LOCATION:${icsText(cell('loc'))}`);
    lines.push('END:VEVENT');
  });
  if (!events) throw new Error('There are no events under the first row. Add one row for each event.');
  lines.push('END:VCALENDAR');
  return { ics: `${lines.map(icsFold).join('\r\n')}\r\n`, events, allDay };
}

const specs: Specs = {
  'pptx-to-text': {
    files: one('PowerPoint file (.pptx)', '.pptx,.ppsx', async () => [await zipped(PPTX, 'review.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation')]),
    fields: [select('f', 'As', [['txt', 'Plain text'], ['md', 'Markdown']]), check('n', 'Include speaker notes', true)],
    run: async ({ files: [f], s, b }) => {
      const z = await unzip(f, 'PowerPoint file (.pptx)');
      const md = s.f === 'md';
      // The order of the show is in presentation.xml; the numbers in the file names are only the order of creation.
      const listed = rels(z, 'ppt/presentation.xml');
      const shown = all(xml(z['ppt/presentation.xml']), 'sldId').map((x) => listed.find((r) => r.id === [...x.attributes].find((a) => a.localName === 'id' && a.prefix)?.value)?.path ?? '').filter((p) => z[p]);
      const paths = shown.length ? shown : Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((x, y) => Number(/\d+/.exec(x.slice(16))) - Number(/\d+/.exec(y.slice(16))));
      if (!paths.length) throw new Error('This is not a PowerPoint file (.pptx).');
      const said: string[] = [];
      let noted = 0;
      const parts = paths.map((path, i) => {
        const { title, lines } = slideLines(xml(z[path]));
        const notePath = b.n ? rels(z, path).find((r) => /\/notesSlide$/.test(r.type))?.path : undefined;
        const notes = notePath && z[notePath] ? slideLines(xml(z[notePath])).lines.map((l) => l.t) : [];
        if (notes.length) noted++;
        said.push(title, ...lines.map((l) => l.t), ...notes);
        const head = `Slide ${i + 1}${title ? `: ${title}` : ''}`;
        if (!md) return [head, ...lines.map((l) => '  '.repeat(l.lvl) + l.t), ...(notes.length ? ['Notes:', ...notes] : [])].join('\n');
        let body = '';
        lines.forEach((l, k) => {
          const before = lines[k - 1];
          if (before) body += before.kind === l.kind && l.kind !== 'para' ? '\n' : '\n\n';
          if (l.kind === 'row') body += `| ${l.t.replace(/\n/g, ' ').split('\t').join(' | ')} |${before?.kind === 'row' ? '' : `\n|${' --- |'.repeat(l.t.split('\t').length)}`}`;
          else body += l.kind === 'bullet' ? `${'  '.repeat(l.lvl)}- ${l.t.replace(/\n/g, ' ')}` : l.t;
        });
        return [`## ${head}`, body, notes.length ? ['> **Notes**', ...notes].join('\n> ') : ''].filter(Boolean).join('\n\n');
      });
      const t = `${parts.join('\n\n')}\n`;
      return { text: capped(t), textLabel: md ? 'Markdown' : 'Text', file: `${stem(f.name)}.${s.f}`, files: t.length > 100000 ? [file(`${stem(f.name)}.${s.f}`, t, 'text/plain')] : undefined, rows: [['Slides', paths.length], ['Words', countWords(said.join('\n'))], ['Slides with notes', noted]] };
    },
    about: {
      seo: 'PPTX to Text: Slides and Speaker Notes',
      intro: 'Get the words out of a PowerPoint file in your browser: every slide in order with its title, bullet points, tables and speaker notes, as text or Markdown.',
      notes: ['Slides come in the order of the show, not the order in which they were made.', 'Bullet levels are kept as indents, and tables become rows.', 'Pictures, charts, hidden text in diagrams and slide numbers are left out.', 'The word count covers titles, text and the notes you include.'],
      faq: [['Can it open old .ppt files?', 'No. Save the file as .pptx first, in PowerPoint, Keynote or LibreOffice.'], ['Does it read Google Slides?', 'Yes, once you download the slides as a PowerPoint file.'], HERE],
    },
  },
  'json-to-xlsx': {
    files: one('JSON file', '.json,.txt,application/json', async () => [textFile('people.json', JSON.stringify([{ name: 'Anna Müller', age: 31, member: true, joined: '2024-03-01', phone: '0044123', tags: ['a', 'b'] }, { name: 'Ben', age: 28.5, member: false, joined: '2023-11-15', phone: null, tags: [] }], null, 2), 'application/json')]),
    fields: [check('h', 'First row bold and always visible', true)],
    run: async ({ files: [f], b }) => {
      let v: unknown;
      try { v = JSON.parse((await readText(f)).replace(/^\ufeff/, '')); } catch { throw new Error('This is not valid JSON. Check the file for a missing comma, quote or bracket.'); }
      const tabs = plainObject(v) && Object.keys(v).length && Object.values(v).every(Array.isArray);
      const sheets = tabs ? Object.entries(v as Record<string, unknown>).map(([name, rows]) => ({ name, rows: jsonRows(rows) })) : [{ name: stem(f.name), rows: jsonRows(v) }];
      const most = Math.max(...sheets.map((x) => x.rows.length));
      if (!most) throw new Error('The JSON holds no rows. Use a list of objects, such as [{"name": "Anna"}].');
      if (most > 1048576) throw new Error('Excel can hold at most 1,048,576 rows. Split the file first.');
      const { zipSync } = await loadZip();
      const out = zipSync(Object.fromEntries(Object.entries(xlsxParts(sheets, false, b.h)).map(([k, x]) => [k, enc.encode(k.startsWith('xl/worksheets/') ? typed(x) : x)])));
      return { files: [file(`${stem(f.name)}.xlsx`, out as BlobPart, XLSX)], rows: sheets.map((x): [string, Cell] => [x.name, `${x.rows.length} rows, ${Math.max(0, ...x.rows.map((r) => r.length))} columns`]) };
    },
    about: {
      seo: 'JSON to Excel Converter: XLSX in Your Browser',
      intro: 'Turn a JSON file into an Excel workbook in your browser: a list of objects becomes a sheet with a header row, and numbers stay numbers.',
      notes: ['The header row holds every key that appears in any object, in the order they are first seen.', 'Numbers and true or false keep their type. Text stays text, so dates and codes such as 0044 are not changed.', 'Lists and objects inside a row are written as JSON text in one cell.', 'An object whose values are all lists becomes one sheet for each key.'],
      faq: [['Why is a long number slightly different?', 'JSON numbers with more than 15 digits cannot be held exactly. Put such numbers in quotes to keep every digit.'], ['Does it open in Google Sheets and LibreOffice?', 'Yes.'], HERE],
    },
  },
  'bookmarks-file-converter': {
    files: one('Bookmarks file (.html)', '.html,.htm,text/html', async () => [textFile('bookmarks.html', BOOKMARKS, 'text/html')]),
    fields: [AS([['csv', 'CSV'], ['json', 'JSON'], ['md', 'Markdown']])],
    run: async ({ files: [f], s }) => {
      const d = xml(await bytesOf(f), 'text/html');
      const folderOf = (dl: Element) => (dl.previousElementSibling?.localName === 'h3' ? dl.previousElementSibling : dl.parentElement?.querySelector(':scope > h3') ?? dl.parentElement?.previousElementSibling?.querySelector(':scope > h3'))?.textContent?.trim() ?? '';
      const list = [...d.querySelectorAll('dl a[href]')].map((a) => {
        const path: string[] = [];
        for (let e = a.parentElement; e; e = e.parentElement) if (e.localName === 'dl') { const n = folderOf(e); if (n) path.unshift(n); }
        const secs = Number(a.getAttribute('add_date'));
        return { title: a.textContent?.trim() ?? '', url: a.getAttribute('href') ?? '', folder: path.join(' / '), added: secs > 0 ? iso(secs * 1000) : '' };
      });
      if (!list.length) throw new Error('No bookmarks were found. Choose the bookmarks.html file that your browser exported.');
      const head = ['Title', 'Address', 'Folder', 'Date added'];
      const rows = list.map((x) => [x.title, x.url, x.folder, x.added]);
      const body = s.f === 'json' ? `${JSON.stringify(list, null, 2)}\n` : s.f === 'md' ? mdLinks(list) : writeCsv([head, ...rows]);
      return { files: [file(`${stem(f.name)}.${s.f}`, body, s.f === 'json' ? 'application/json' : s.f === 'csv' ? 'text/csv' : 'text/plain')], rows: [['Bookmarks', list.length], ['Folders', d.querySelectorAll('dl h3').length], ['Duplicates', list.length - new Set(list.map((x) => x.url)).size]], table: { head, rows: rows.slice(0, 200) }, note: list.length > 200 ? 'The table shows the first 200 bookmarks. The file holds all of them.' : undefined };
    },
    about: {
      seo: 'Bookmarks HTML to CSV, JSON or Markdown',
      intro: 'Turn the bookmarks.html file from Chrome, Firefox, Edge or Safari into CSV, JSON or Markdown, with the folder and the date each bookmark was added.',
      notes: ['Folders inside folders are joined with a slash, such as Bookmarks bar / Reading.', 'Dates are in UTC, in a form that sorts correctly in a spreadsheet.', 'A duplicate is an address that appears more than once. Both entries are kept.', 'Icons stored in the file are left out.'],
      faq: [['How do I export my bookmarks?', 'In Chrome and Edge open the bookmark manager and choose “Export bookmarks”. In Firefox choose “Export Bookmarks to HTML”. In Safari choose File, Export, Bookmarks.'], ['Can I import the result into a browser?', 'No. Browsers import only the HTML file.'], HERE],
    },
  },
  'mbox-viewer': {
    files: one('Mailbox (.mbox)', '.mbox,.mbx,*', async () => [new File([MBOX], 'sample.mbox')], 500),
    fields: [num('k', 'Save message number as .eml', '', { optional: true, int: true, min: 1 })],
    run: async ({ files: [f], n }) => {
      const b = await bytesOf(f);
      // One pass over the bytes, line by line, so that a large mailbox never becomes one string.
      const found: { at: number; body: number; end: number }[] = [];
      let cur: (typeof found)[number] | undefined;
      for (let i = 0; i < b.length; ) {
        let nl = b.indexOf(10, i);
        if (nl < 0) nl = b.length;
        if (b[i] === 70 && b[i + 1] === 114 && b[i + 2] === 111 && b[i + 3] === 109 && b[i + 4] === 32 && SEPARATOR.test(latin(b.subarray(i, Math.min(nl, i + 300))))) {
          if (cur) cur.end = i;
          found.push((cur = { at: nl + 1, body: -1, end: b.length }));
        } else if (cur && cur.body < 0 && (nl === i || (nl === i + 1 && b[i] === 13))) cur.body = i;
        i = nl + 1;
      }
      if (!found.length) throw new Error('This is not an mbox file. Choose the .mbox file from Gmail Takeout or a Thunderbird folder file.');
      const list = found.map((m) => {
        const head = new Map<string, string>();
        for (const line of latin(b.subarray(m.at, Math.min(m.body < 0 ? m.end : m.body, m.at + 262144))).replace(/\r\n?/g, '\n').replace(/\n[ \t]+/g, ' ').split('\n')) {
          const h = /^([^\s:]+):\s*(.*)$/.exec(line);
          if (h && !head.has(h[1].toLowerCase())) head.set(h[1].toLowerCase(), h[2]);
        }
        const get = (k: string) => { const v = head.get(k) ?? ''; return words(/[\x80-\xff]/.test(v) ? decode(bin(v)).text : v).trim(); };
        const t = Date.parse(get('date'));
        return { t, row: [Number.isFinite(t) ? iso(t).slice(0, 16).replace('T', ' ') : get('date'), get('from'), get('to'), get('subject'), String(m.end - m.at)] };
      });
      const head = ['Date (UTC)', 'From', 'To', 'Subject', 'Bytes'];
      const dated = list.map((x) => x.t).filter(Number.isFinite);
      const span = (pick: (...x: number[]) => number): Cell => (dated.length ? iso(dated.reduce((x, y) => pick(x, y))).slice(0, 10) : '–');
      const files = [file(`${stem(f.name)}.csv`, writeCsv([head, ...list.map((x) => x.row)]), 'text/csv')];
      if (Number.isFinite(n.k)) {
        const m = found[n.k - 1];
        if (!m) throw new Error(`There are only ${found.length} messages. Enter a smaller number.`);
        // Writers put > before body lines that start with From; one > comes off again.
        files.push(file(`${stem(f.name)}-${n.k}.eml`, bin(latin(b.subarray(m.at, m.end)).replace(/^>(>*From )/gm, '$1')) as BlobPart, 'message/rfc822'));
      }
      return { files, rows: [['Messages', list.length], ['Earliest', span(Math.min)], ['Latest', span(Math.max)], ['Size', size(b.length)]], table: { head, rows: list.slice(0, 500).map((x) => x.row) }, note: list.length > 500 ? 'The table shows the first 500 messages. The CSV holds all of them.' : undefined };
    },
    about: {
      seo: 'MBOX Viewer: List a Mailbox and Save as CSV',
      intro: 'Open an mbox mailbox from Gmail Takeout or Thunderbird in your browser, see the date, sender, recipient and subject of every message, and save the list as CSV.',
      notes: ['Messages are told apart by the “From ” line that starts each one in an mbox file.', 'Encoded names and subjects, such as =?utf-8?Q?Caf=C3=A9?=, are shown as readable text.', 'Dates are converted to UTC so that the list sorts correctly.', 'Enter a message number to save that one message as an .eml file, which any mail program opens.'],
      faq: [['Where do I get an mbox file?', 'Google Takeout gives one for Gmail. In Thunderbird each folder is a file without an ending in the profile folder.'], ['How large can the mailbox be?', 'Up to 500 MB. A mailbox of 100 MB takes a few seconds.'], HERE],
    },
  },
  'gps-file-converter': {
    files: one('Map file (GPX, KML, KMZ or GeoJSON)', '.gpx,.kml,.kmz,.geojson,.json', async () => [textFile('lake.gpx', GPX, 'application/gpx+xml')]),
    fields: [select('to', 'Convert to', [['kml', 'KML'], ['gpx', 'GPX'], ['geojson', 'GeoJSON']])],
    run: async ({ files: [f], s }) => {
      let b: Uint8Array = await bytesOf(f);
      if (b[0] === 0x50 && b[1] === 0x4b) {
        const z = await unzip(f, 'KMZ file');
        const inner = Object.keys(z).find((k) => /\.kml$/i.test(k));
        if (!inner) throw new Error('This KMZ file holds no KML. Choose another file.');
        b = z[inner];
      }
      const wrong = () => new Error('This is not a GPX, KML or GeoJSON file.');
      const src = decode(b).text.replace(/^\ufeff/, '').trimStart();
      let g: Geo;
      let from: string;
      if (/^[[{]/.test(src)) {
        try { g = readGeoJson(JSON.parse(src)); } catch { throw wrong(); }
        from = 'GeoJSON';
      } else {
        let d: Document;
        try { d = xml(b); } catch { throw wrong(); }
        const root = d.documentElement.localName;
        if (root !== 'gpx' && root !== 'kml') throw wrong();
        [g, from] = root === 'gpx' ? [readGpx(d), 'GPX'] : [readKml(d), 'KML'];
      }
      if (!g.places.length && !g.lines.length) throw new Error('No places, tracks or routes were found in this file.');
      const out = s.to === 'gpx' ? writeGpx(g) : s.to === 'kml' ? writeKml(g) : writeGeoJson(g);
      return { files: [file(`${stem(f.name)}.${s.to}`, out, s.to === 'geojson' ? 'application/geo+json' : 'application/xml')], text: capped(out), textLabel: s.to === 'gpx' ? 'GPX' : s.to === 'kml' ? 'KML' : 'GeoJSON', rows: [['Read as', from], ['Places', g.places.length], ['Tracks and routes', g.lines.length], ['Points on them', g.lines.reduce((x, l) => x + l.segs.reduce((y, q) => y + q.length, 0), 0)]], note: g.areas ? 'Areas (polygons) are left out. Only places and lines are converted.' : undefined };
    },
    about: {
      seo: 'GPX, KML and GeoJSON Converter',
      intro: 'Convert places, tracks and routes between GPX, KML and GeoJSON in your browser, keeping names, descriptions, heights and times where the format has them.',
      notes: ['Waypoints, placemarks and points become each other, and so do tracks, routes and lines.', 'Heights are kept in all three formats. Times of track points are kept in GPX, in KML as a gx:Track and in GeoJSON as coordTimes.', 'KML and GeoJSON do not tell tracks from routes, so their lines become tracks in GPX.', 'Areas, styles, icons and heart rate data are left out. A KMZ file is opened and its KML is read.'],
      faq: [['Which format does my app want?', 'Garmin, Strava and most walking apps read GPX. Google Earth and Google My Maps read KML. Web maps and GIS programs read GeoJSON.'], ['Are the coordinates changed?', 'No. Every figure is written as it was read, only in the order the format asks for.'], HERE],
    },
  },
  'torrent-file-viewer': {
    files: one('Torrent file', '.torrent,application/x-bittorrent', async () => [new File([bin(bencode(TORRENT)) as BlobPart], 'holiday.torrent', { type: 'application/x-bittorrent' })], 50),
    fields: [],
    run: async ({ files: [f] }) => {
      const b = await bytesOf(f);
      const { root, info: span } = bdecode(b);
      const info = root instanceof Map ? root.get('info') : undefined;
      if (!(root instanceof Map) || !(info instanceof Map) || !span) throw new Error('This is not a torrent file, or it is damaged.');
      const str = (v: Ben | undefined) => (v instanceof Uint8Array ? decode(v).text : '');
      const int = (v: Ben | undefined) => (typeof v === 'number' ? v : 0);
      const arr = (v: Ben | undefined) => (Array.isArray(v) ? v : []);
      const name = str(info.get('name.utf-8') ?? info.get('name'));
      const tree = info.get('file tree');
      const v2 = int(info.get('meta version')) === 2 && tree instanceof Map;
      const v1 = info.get('pieces') instanceof Uint8Array;
      let list: { path: string; n: number }[] = [];
      if (v1) list = info.has('files') ? arr(info.get('files')).flatMap((x) => (x instanceof Map && !str(x.get('attr')).includes('p') ? [{ path: arr(x.get('path.utf-8') ?? x.get('path')).map(str).join('/'), n: int(x.get('length')) }] : [])) : [{ path: name, n: int(info.get('length')) }];
      else if (v2) {
        const walk = (m: Map<string, Ben>, path: string[]) => m.forEach((v, k) => { if (!(v instanceof Map)) return; if (k === '') list.push({ path: path.join('/'), n: int(v.get('length')) }); else if (path.length < 100) walk(v, [...path, decode(bin(k)).text]); });
        walk(tree, []);
      } else throw new Error('This is not a torrent file, or it is damaged.');
      const raw = b.slice(span[0], span[1]);
      const sha1 = v1 ? hex(await crypto.subtle.digest('SHA-1', raw)) : '';
      const sha256 = v2 ? hex(await crypto.subtle.digest('SHA-256', raw)) : '';
      const trackers = [...new Set([str(root.get('announce')), ...arr(root.get('announce-list')).flatMap((t) => arr(t).map(str))].filter(Boolean))];
      const total = list.reduce((x, y) => x + y.n, 0);
      const made = int(root.get('creation date'));
      const magnet = `magnet:?${[...(sha1 ? [`xt=urn:btih:${sha1}`] : []), ...(sha256 ? [`xt=urn:btmh:1220${sha256}`] : []), `dn=${encodeURIComponent(name)}`, ...trackers.map((t) => `tr=${encodeURIComponent(t)}`)].join('&')}`;
      const rows: [string, Cell][] = [['Name', name || '–'], ['Total size', size(total)], ['Files', list.length], ['Piece size', size(int(info.get('piece length')))]];
      if (v1) rows.push(['Pieces', (info.get('pieces') as Uint8Array).length / 20], ['Info hash', sha1]);
      if (v2) rows.push(['Info hash, version 2', sha256]);
      rows.push(['Format', v1 && v2 ? 'Hybrid: BitTorrent version 1 and 2' : v2 ? 'BitTorrent version 2' : 'BitTorrent version 1'], ['Trackers', trackers.join(', ') || 'None: peers are found without a tracker'], ['Private', int(info.get('private')) === 1 ? 'Yes' : 'No'], ['Created', made ? iso(made * 1000).replace('T', ' ').replace('Z', ' UTC') : '–'], ['Created by', str(root.get('created by')) || '–'], ['Comment', str(root.get('comment')) || '–']);
      return { rows, text: magnet, textLabel: 'Magnet link', table: { head: ['File', 'Size'], rows: list.slice(0, 1000).map((x) => [x.path, size(x.n)]) }, note: list.length > 1000 ? 'The table shows the first 1,000 files.' : undefined };
    },
    about: {
      seo: 'Torrent File Viewer: Info Hash and Magnet Link',
      intro: 'Open a .torrent file in your browser to see its files and sizes, trackers, piece size, creation date, info hash and the magnet link made from it.',
      notes: ['The info hash is the SHA-1 of the info part of the file, byte for byte. It is what a magnet link and a tracker use to name the torrent.', 'Version 2 and hybrid torrents also show their SHA-256 hash, and the magnet link carries both.', 'A private torrent asks programs to use its trackers only.', 'Nothing is downloaded: the file only describes the content.'],
      faq: [['Is the magnet link the same as the torrent?', 'It names the same content. A program that opens it fetches the list of files from other peers first.'], ['Why does the size differ from my download?', 'Padding entries that some programs add between files are not counted.'], HERE],
    },
  },
  'odt-to-text': {
    files: one('OpenDocument text (.odt)', '.odt,.ott,.fodt', async () => [await zipped(ODT, 'minutes.odt', 'application/vnd.oasis.opendocument.text')]),
    fields: [],
    run: async ({ files: [f] }) => {
      const what = 'OpenDocument text (.odt)';
      const b = await bytesOf(f);
      // A flat .fodt is the same XML without the zip around it.
      const z = b[0] === 0x3c ? { 'content.xml': b } : await unzip(f, what);
      if (decode(z['META-INF/manifest.xml'] ?? new Uint8Array()).text.includes('encryption-data')) throw new Error('This document is protected with a password. Save it again without one.');
      const body = all(xml(z['content.xml']), 'text').find((e) => e.parentElement?.localName === 'body');
      if (!body) throw new Error(`This is not an ${what}.`);
      const t = odtText(body);
      return { text: capped(t), textLabel: 'Text', file: `${stem(f.name)}.txt`, files: t.length > 100000 ? [file(`${stem(f.name)}.txt`, t, 'text/plain')] : undefined, rows: [['Words', countWords(t)], ['Characters', [...t.trim()].length]] };
    },
    about: {
      seo: 'ODT to Text Converter: No LibreOffice Needed',
      intro: 'Get the text out of a LibreOffice or OpenOffice document in your browser: paragraphs, headings, lists and tables, without installing an office program.',
      notes: ['List items start with a dash and are indented by their level.', 'Tables are written row by row, with a tab between cells.', 'Tabs and line breaks inside a paragraph are kept.', 'Footnotes, comments, pictures, headers and footers are left out, and so is text that was deleted with tracked changes.'],
      faq: [['Does it read spreadsheets or presentations?', 'No. It reads text documents: .odt, .ott and flat .fodt files.'], ['Can it open a document with a password?', 'No. Save the document again without the password first.'], HERE],
    },
  },
  'opml-converter': {
    files: one('OPML file', '.opml,.xml,text/xml', async () => [textFile('subscriptions.opml', OPML, 'text/xml')]),
    fields: [AS([['csv', 'CSV'], ['md', 'Markdown list'], ['txt', 'Feed addresses only']])],
    run: async ({ files: [f], s }) => {
      let d: Document;
      try { d = xml(await bytesOf(f)); } catch { throw new Error('This is not an OPML file.'); }
      const of = (e: Element, k: string) => [...e.attributes].find((x) => x.name.toLowerCase() === k)?.value.trim() ?? '';
      const label = (e: Element) => of(e, 'title') || of(e, 'text');
      const list = all(d, 'outline').filter((e) => of(e, 'xmlurl')).map((e) => {
        const path: string[] = [];
        for (let p = e.parentElement; p && p.localName === 'outline'; p = p.parentElement) path.unshift(label(p));
        return { title: label(e), url: of(e, 'xmlurl'), site: of(e, 'htmlurl'), folder: path.filter(Boolean).join(' / ') };
      });
      if (d.documentElement.localName !== 'opml') throw new Error('This is not an OPML file.');
      if (!list.length) throw new Error('No feeds were found in this file.');
      const head = ['Title', 'Feed address', 'Site', 'Folder'];
      const rows = list.map((x) => [x.title, x.url, x.site, x.folder]);
      return { text: s.f === 'csv' ? writeCsv([head, ...rows]) : s.f === 'md' ? mdLinks(list) : `${list.map((x) => x.url).join('\n')}\n`, textLabel: s.f === 'csv' ? 'CSV' : s.f === 'md' ? 'Markdown' : 'Feed addresses', file: `${stem(f.name)}.${s.f}`, rows: [['Feeds', list.length], ['Folders', all(d, 'outline').filter((e) => !of(e, 'xmlurl') && e.children.length).length], ['Duplicates', list.length - new Set(list.map((x) => x.url)).size]], table: { head, rows: rows.slice(0, 200) } };
    },
    about: {
      seo: 'OPML to CSV Converter: Feeds and Podcasts',
      intro: 'Turn an OPML export from a podcast app or feed reader into CSV, a Markdown list or a plain list of feed addresses, with titles, sites and folders.',
      notes: ['Every entry with a feed address counts as a feed. Entries without one are folders.', 'Folders inside folders are joined with a slash.', 'The plain list has one feed address on each line, ready to paste into another program.', 'A duplicate is a feed address that appears more than once.'],
      faq: [['Where do I get an OPML file?', 'Most podcast apps and feed readers have “Export subscriptions” or “Export OPML” in their settings.'], ['Can it make an OPML file from a list?', 'Not here.'], HERE],
    },
  },
  'font-file-info': {
    files: one('Font file', '.ttf,.otf,.ttc,.woff,.woff2,font/*', async () => [new File([sampleFont() as BlobPart], 'sample-sans-bold.ttf', { type: 'font/ttf' })], 50),
    fields: [],
    run: async ({ files: [f] }) => {
      const b = await bytesOf(f);
      const bad = () => new Error('This is not a font file. Choose a TTF, OTF, WOFF or WOFF2 file.');
      if (b.length < 28) throw bad();
      const view = (x: Uint8Array) => new DataView(x.buffer, x.byteOffset, x.byteLength);
      const v = view(b);
      const sig = latin(b.subarray(0, 4));
      const outlines = (flavour: string) => (flavour === 'OTTO' ? 'PostScript (CFF)' : 'TrueType');
      if (sig === 'wOF2') return { rows: [['Format', 'WOFF2'], ['Outlines', outlines(latin(b.subarray(4, 8)))], ['Tables', v.getUint16(12)], ['Size when unpacked', size(v.getUint32(16))]], note: 'WOFF2 is packed with Brotli, which cannot be unpacked here, so names and glyph counts are not shown. Choose the WOFF, TTF or OTF version of the font to see them.' };
      const woff = sig === 'wOFF';
      const at = sig === 'ttcf' ? v.getUint32(12) : 0;
      const flavour = latin(b.subarray(woff ? 4 : at, (woff ? 4 : at) + 4));
      if (!['\0\x01\0\0', 'OTTO', 'true'].includes(flavour)) throw bad();
      const tables = new Map<string, Uint8Array>();
      const names = new Map<number, string>();
      const rows: [string, Cell][] = [];
      try {
        const { unzlibSync } = await loadZip();
        const count = v.getUint16(woff ? 12 : at + 4);
        for (let i = 0; i < count; i++) {
          const e = woff ? 44 + i * 20 : at + 12 + i * 16;
          const tag = latin(b.subarray(e, e + 4));
          const [off, len, full] = woff ? [v.getUint32(e + 4), v.getUint32(e + 8), v.getUint32(e + 12)] : [v.getUint32(e + 8), v.getUint32(e + 12), 0];
          const raw = b.subarray(off, off + len);
          // Only the small tables that are read are unpacked.
          tables.set(tag, woff && len < full && /^(name|head|maxp|OS\/2|fvar)$/.test(tag) ? unzlibSync(raw) : raw);
        }
        const name = tables.get('name');
        if (name) {
          const d = view(name);
          const [n, start] = [d.getUint16(2), d.getUint16(4)];
          // Windows in English first, then any Windows or Unicode text, then Mac Roman.
          for (const [want, how] of [[(p: number, e: number, l: number) => p === 3 && (e === 1 || e === 10) && l === 0x409, 'utf-16be'], [(p: number, e: number) => (p === 3 && (e === 1 || e === 10)) || p === 0, 'utf-16be'], [(p: number, e: number) => p === 1 && e === 0, 'macintosh']] as [(p: number, e: number, l: number) => boolean, string][]) for (let i = 0; i < n; i++) {
            const [p, e, l, id, len, off] = [0, 2, 4, 6, 8, 10].map((k) => d.getUint16(6 + i * 12 + k));
            const t = want(p, e, l) && !names.has(id) ? new TextDecoder(how).decode(name.subarray(start + off, start + off + len)).trim() : '';
            if (t) names.set(id, t);
          }
        }
        const get = (...ids: number[]) => ids.map((id) => names.get(id)).find(Boolean) ?? '–';
        const [head, maxp, os2, fvar] = ['head', 'maxp', 'OS/2', 'fvar'].map((k) => tables.get(k));
        const weight = os2 ? view(os2).getUint16(4) : 0;
        const width = os2 ? view(os2).getUint16(6) : 0;
        let axes = '';
        if (fvar) { const d = view(fvar); const [from, n, step] = [d.getUint16(4), d.getUint16(8), d.getUint16(10)]; axes = Array.from({ length: n }, (_, i) => { const a = from + i * step; const fixed = (k: number) => Math.round((d.getInt32(a + k) / 65536) * 1000) / 1000; return `${latin(fvar.subarray(a, a + 4))} ${fixed(4)}–${fixed(12)} (default ${fixed(8)})`; }).join(', '); }
        rows.push(['Family', get(16, 1)], ['Style', get(17, 2)], ['Full name', get(4)], ['Version', get(5)], ['Designer', get(9, 8)], ['Licence', get(13, 14)], ['Copyright', get(0)], ['Format', `${woff ? 'WOFF' : sig === 'ttcf' ? `Collection of ${v.getUint32(8)} fonts, the first is shown` : flavour === 'OTTO' ? 'OpenType (OTF)' : 'TrueType (TTF)'}, ${tables.has('CFF ') || tables.has('CFF2') ? outlines('OTTO') : outlines('')} outlines`], ['Glyphs', maxp ? view(maxp).getUint16(4) : '–'], ['Units per em', head ? view(head).getUint16(18) : '–'], ['Weight', os2 ? `${weight}${weight % 100 === 0 && WEIGHTS[weight / 100 - 1] ? ` (${WEIGHTS[weight / 100 - 1]})` : ''}` : '–'], ['Width', WIDTHS[width - 1] ?? '–'], ['Variable font', fvar ? `Yes: ${axes}` : 'No'], ['Tables', [...tables.keys()].map((t) => t.trim()).join(', ')]);
      } catch { throw new Error('This font file is damaged or cut short.'); }
      return { rows };
    },
    about: {
      seo: 'Font File Info: Name, Glyphs, Licence, Axes',
      intro: 'See what is inside a TTF, OTF or WOFF font file: family, style, version, designer, licence, glyph count, weight and the axes of a variable font.',
      notes: ['Names come from the name table of the font, in English where the font has it.', 'Weight and width are the classes the font declares, which is what CSS matches font-weight and font-stretch against.', 'A variable font lists each axis with its lowest, highest and default value.', 'WOFF2 files show only their format, outlines and size, because their tables are packed with Brotli.'],
      faq: [['May I use the font on my website?', 'Read the licence shown here and the one that came with the font. The tool only shows what the file says.'], ['Why is the family name different from the file name?', 'Programs show the name stored inside the font, not the name of the file.'], HERE],
    },
  },
  'video-frame-extractor': {
    files: { accept: 'video/*,.mp4,.webm,.mov,.m4v,.mkv', label: 'Video', maxMB: 2000, sample: sampleVideo },
    fields: [select('m', 'Take a picture', [['every', 'Every few seconds'], ['at', 'At the times I list']]), pos('e', 'Seconds between pictures', 0.5, { when: (r) => r.m === 'every' }), text('t', 'Times', '0, 1.5', { when: (r) => r.m === 'at', hint: 'Seconds such as 12.5, or minutes and seconds such as 1:30, with commas between them.' }), select('f', 'Save as', [['jpg', 'JPEG'], ['png', 'PNG']]), num('q', 'JPEG quality', 90, { min: 1, max: 100, when: (r) => r.f === 'jpg' })],
    run: async ({ files: [f], s, n }) => {
      const wanted = s.m === 'every' ? [] : s.t.split(/[,;\s]+/).filter(Boolean).map((x) => { if (!/^(\d+:)?(\d+:)?\d+(\.\d+)?$/.test(x)) throw new Error(`“${x.slice(0, 20)}” is not a time. Write seconds such as 12.5, or minutes and seconds such as 1:30.`); return x.split(':').reduce((a, p) => a * 60 + Number(p), 0); });
      const url = URL.createObjectURL(f);
      const v = document.createElement('video');
      [v.muted, v.playsInline, v.preload] = [true, true, 'auto'];
      const cannot = () => new Error('Your browser cannot play this video format. Convert it to MP4 or WebM first.');
      const until = (event: 'loadeddata' | 'seeked', start: () => void) => new Promise<void>((ok, no) => { const timer = setTimeout(() => no(cannot()), 15000); v.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(timer); no(cannot()); }, { once: true }); start(); });
      try {
        await until('loadeddata', () => { v.src = url; });
        const [w, h] = [v.videoWidth, v.videoHeight];
        if (!w || !h) throw new Error('This file has sound but no picture.');
        // A recording made in the browser does not say how long it is until its end has been visited.
        if (!Number.isFinite(v.duration)) await until('seeked', () => { v.currentTime = 1e7; });
        const length = Number.isFinite(v.duration) ? v.duration : v.currentTime;
        const late = wanted.find((t) => t > length);
        if (late !== undefined) throw new Error(`The video is ${fix(length, 1)} seconds long, so there is no picture at ${fix(late, 1)} seconds. Remove that time.`);
        const all = s.m === 'every' ? Math.floor(length / n.e - 1e-9) + 1 : wanted.length;
        const times = s.m === 'every' ? Array.from({ length: Math.min(all, MOST_FRAMES) }, (_, i) => i * n.e) : wanted.slice(0, MOST_FRAMES);
        const c = document.createElement('canvas');
        [c.width, c.height] = [w, h];
        const g = c.getContext('2d');
        if (!g) throw cannot();
        const out = [];
        for (const t of times) {
          // The last frame starts a little before the end.
          // The event says the place is found; the picture itself can come a moment later.
          const painted = new Promise<void>((ok) => { if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => ok()); else ok(); });
          await until('seeked', () => { v.currentTime = Math.min(t, Math.max(0, length - 0.05)); });
          await Promise.race([painted, new Promise((ok) => setTimeout(ok, 300))]);
          g.drawImage(v, 0, 0, w, h);
          const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, s.f === 'png' ? 'image/png' : 'image/jpeg', n.q / 100));
          if (!blob) throw cannot();
          out.push({ name: `${stem(f.name)}-${t.toFixed(2)}s.${s.f}`, blob });
        }
        return { files: out, rows: [['Pictures', out.length], ['Width', unit(w, 'px')], ['Height', unit(h, 'px')], ['Length of the video', unit(length, 'seconds', 1)]], note: all > MOST_FRAMES ? 'Only the first 200 pictures were made. Leave more seconds between them to cover the whole video.' : undefined };
      } finally {
        URL.revokeObjectURL(url);
        v.removeAttribute('src');
        v.load();
      }
    },
    about: {
      seo: 'Video Frame Extractor: Stills as JPG or PNG',
      intro: 'Save still pictures from a video in your browser: one every few seconds or at the times you list, as JPEG or PNG in the full size of the video.',
      notes: ['The pictures have the size of the video itself, so nothing is scaled.', 'At most 200 pictures are made at once. Leave more seconds between them for a long video.', 'Which formats work depends on your browser: MP4 and WebM play almost everywhere, MOV in Safari and often in Chrome.', 'PNG keeps every pixel as it is. JPEG files are much smaller.'],
      faq: [['Why is the picture a little before or after the time I asked for?', 'A video holds only so many pictures a second, so the nearest one is used.'], ['Can I get every single frame?', 'Enter the time of one frame as the gap, such as 0.04 seconds for 25 frames a second. A browser cannot promise to hit each frame exactly.'], HERE],
    },
  },
  'markdown-to-docx': {
    files: one('Markdown file (.md)', '.md,.markdown,.txt,text/markdown,text/plain', async () => [textFile('plan.md', MD_SAMPLE, 'text/markdown')], 20),
    fields: [select('p', 'Page size', [['a4', 'A4'], ['letter', 'US Letter']])],
    lead: false,
    run: async ({ files: [f], s }) => {
      const md = await readText(f);
      if (!md.trim()) throw new Error('The file is empty. Choose a Markdown file that has some text in it.');
      const { parts, count, links } = mdToDocx(md, s.p === 'letter');
      const out = await zipped(parts, `${stem(f.name)}.docx`, DOCX);
      return { files: [{ name: out.name, blob: out }], rows: [['Size', size(out.size)], ['Headings', count.headings], ['Links', links], ['Tables', count.tables], ['Pictures left as text', count.images]], note: count.images ? 'Pictures are not put into the document. Their description is kept as text in the same place.' : undefined };
    },
    about: {
      seo: 'Markdown to Word Converter: MD to DOCX',
      intro: 'Turn a Markdown file into a Word document in your browser, with real headings, lists, tables, links and code that Word, Pages and Google Docs open.',
      notes: ['Headings use the heading styles of Word, so the navigation pane and a table of contents work.', 'Numbered and bulleted lists are real lists, nested as in the Markdown.', 'Pictures are not embedded: their description stays as text.', 'Blocks of raw HTML are kept as plain text.'],
      faq: [['Does it open in Google Docs and Pages?', 'Yes. It is an ordinary .docx file.'], ['Can I change the fonts afterwards?', 'Yes. Change the styles Normal and Heading 1 to 6 in Word and the whole document follows.'], HERE],
    },
  },
  'docx-to-markdown': {
    files: one('Word file (.docx)', '.docx', async () => [await zipped(mdToDocx(MD_SAMPLE, false).parts, 'plan.docx', DOCX)]),
    fields: [],
    lead: false,
    run: async ({ files: [f] }) => {
      const { text: t, count } = docxToMd(await unzip(f, 'Word file (.docx)'));
      if (!t) throw new Error('There is no text in this document. Choose a Word file that has some.');
      return { text: t, textLabel: 'Markdown', file: `${stem(f.name)}.md`, rows: [['Words', countWords(t)], ['Headings', count.headings], ['Tables', count.tables], ['Pictures', count.images]], note: count.images ? 'Pictures are not taken out of the file. Each one is marked with ![image]() where it stood.' : undefined };
    },
    about: {
      seo: 'Word to Markdown Converter: DOCX to MD',
      intro: 'Turn a Word document into clean Markdown in your browser: headings, bold and italics, links, nested lists, tables and code, with no upload at all.',
      notes: ['Headings come from the heading styles of the document, not from the size of the text.', 'Numbered lists keep their numbers, and bulleted lists become dashes.', 'Text deleted with tracked changes is left out, and inserted text is kept.', 'Pictures, headers, footers and footnotes are not included.'],
      faq: [['Why is a heading missing?', 'Text that is only made large and bold is not a heading. Give it a heading style in Word and convert again.'], ['Can it open .doc files?', 'No. Save the file as .docx first, for example with LibreOffice.'], HERE],
    },
  },
  'csv-to-ics': {
    files: one('CSV file', '.csv,.tsv,.txt,text/csv', async () => [textFile('events.csv', CSV_EVENTS, 'text/csv')], 20),
    fields: [select('d', 'Dates such as 03/04/2025 mean', [['dmy', 'Day first: 3 April'], ['mdy', 'Month first: 4 March']]), select('z', 'Times are', [['local', 'Local time, wherever the calendar is'], ['utc', 'UTC']])],
    run: async ({ files: [f], s }) => {
      const parsed = Papa.parse<string[]>((await readText(f)).replace(/^\ufeff/, ''), { skipEmptyLines: false });
      const { ics, events, allDay } = csvToIcs(parsed.data, s.d === 'mdy', s.z === 'utc', new Date().toISOString().replace(/[-:]|\.\d+/g, ''));
      return { files: [file(`${stem(f.name)}.ics`, ics, 'text/calendar')], rows: [['Events', events], ['All-day events', allDay], ['Events with a time', events - allDay]] };
    },
    about: {
      seo: 'CSV to ICS Converter: Spreadsheet to Calendar',
      intro: 'Turn a spreadsheet of events into one calendar file in your browser, ready to import into Google Calendar, Outlook or Apple Calendar.',
      notes: ['The first row names the columns: Subject, Start Date, Start Time, End Date, End Time, All Day Event, Description and Location, as Google Calendar uses them.', 'One Start and one End column with a date and time such as 2025-03-31T14:30 work as well.', 'An event with no start time lasts the whole day.', 'Times are written without a time zone unless you choose UTC, so 09:00 stays 09:00 wherever the file is opened.'],
      faq: [['Why does it say a row cannot be read?', 'A date or time in that row is not written in a way that is sure to be understood. The message names the row and the column.'], ['How do I import the file?', 'In Google Calendar choose “Import” in the settings. In Outlook and Apple Calendar open the file.'], HERE],
    },
  },
};

export default specs;
