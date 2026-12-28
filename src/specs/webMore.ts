import { area, check, date, escapeXml, linesOf, num, select, text, type Cell, type Specs } from './engine';
import { clean, iso, ld, link, opt } from './web';

/* ---- Reading HTML without a browser ------------------------------------- */

const NAMED = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' ']]);
const unesc = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (m, e: string) => {
  if (e[0] !== '#') return NAMED.get(e.toLowerCase()) ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
});
/** The inside of a tag: a `>` between quotes does not end it. */
const TAG = '((?:"[^"]*"|\'[^\']*\'|[^>"\'])*)';
/** Comments, scripts and styles hold text that only looks like tags. */
const bare = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
const attrs = (t: string) => {
  const a = new Map<string, string>();
  for (const m of t.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) if (!a.has(m[1].toLowerCase())) a.set(m[1].toLowerCase(), unesc(m[2] ?? m[3] ?? m[4] ?? ''));
  return a;
};
/** `name` is a regular expression so that a tag name is never taken for a word to translate. */
const tags = (h: string, name: RegExp) => [...h.matchAll(new RegExp(`<${name.source}(?=[\\s>/])${TAG}>`, 'gi'))].map((m) => attrs(m[1]));
/** Visible text; a picture counts as its alt text. */
const inner = (h: string) => clean(unesc(h.replace(/<img\b[^>]*?\balt\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi, ' $1$2 ').replace(/<[^>]*>/g, ' ')));
const count = (s: string) => [...s].length;
const enc = (s: string) => encodeURIComponent(s.replace(/[\ud800-\udfff]/gu, ''));

/* ---- robots.txt (RFC 9309) ---------------------------------------------- */

/** Section 2.2.2: other alphabets are percent-encoded, and %41 becomes A where the character needs no encoding. */
const norm = (p: string) => p.replace(/[\ud800-\udfff]/gu, '').replace(/[\u0080-\uffff]+/g, (m) => encodeURIComponent(m)).replace(/%([0-9a-f]{2})/gi, (m, h: string) => {
  const c = String.fromCharCode(parseInt(h, 16));
  return /[\w.~-]/.test(c) ? c : m.toUpperCase();
});
/** `*` stands for any run of characters; the whole of `s` must be used up. */
const glob = (pat: string, s: string) => {
  let [p, i, star, mark] = [0, 0, -1, 0];
  while (i < s.length) {
    if (pat[p] === '*') { star = p++; mark = i; } else if (p < pat.length && pat[p] === s[i]) { p++; i++; } else if (star >= 0) { p = star + 1; i = ++mark; } else return false;
  }
  while (pat[p] === '*') p++;
  return p === pat.length;
};

/* ---- Structured data ---------------------------------------------------- */

/** Minutes as an ISO 8601 duration: 90 is PT1H30M. */
const minutes = (n: number) => `PT${n >= 60 ? `${Math.floor(n / 60)}H` : ''}${n % 60 || n < 60 ? `${n % 60}M` : ''}`;
const stars = (r: number, k: number) => {
  if (Number.isNaN(r) !== Number.isNaN(k)) throw new Error('Enter both the average rating and the number of ratings, or neither.');
  return Number.isNaN(r) ? {} : { aggregateRating: { '@type': 'AggregateRating', ratingValue: r, ratingCount: k } };
};

const specs: Specs = {
  'robots-txt-tester': {
    fields: [
      area('r', 'robots.txt', 'User-agent: *\nDisallow: /private/\nAllow: /private/open/\nDisallow: /*.pdf$\n\nUser-agent: Googlebot\nDisallow: /search\nAllow: /search/about\n\nSitemap: https://example.com/sitemap.xml', { rows: 10 }),
      text('u', 'Path or address', '/search/about/team', { hint: 'Such as /blog/post or https://example.com/blog/post.' }),
      text('a', 'Crawler', 'Googlebot', { hint: 'The name the crawler uses in robots.txt, or * for any other.' }),
    ],
    run: ({ s }) => {
      const any = s.a.trim() === '*';
      const agents = new Set(s.a.toLowerCase().match(/[a-z_-]+/g) ?? []);
      if (!any && !agents.size) throw new Error('Enter the name of a crawler, such as Googlebot, or * for any crawler.');
      let path = s.u.trim();
      if (/^https?:\/\//i.test(path)) {
        try { const u = new URL(path); path = u.pathname + u.search; } catch { throw new Error('This address cannot be read. Enter a path such as /blog/post, or a full address.'); }
      } else path = path.replace(/#.*$/, '');
      if (!path.startsWith('/')) throw new Error('Start the path with a slash, such as /blog/post, or enter the full address.');
      path = norm(path);
      const groups: { agents: string[]; line: number; rules: { line: number; allow: boolean; pat: string; raw: string }[] }[] = [];
      // Lines other than these three, such as Sitemap, neither open nor close a group.
      let naming = false;
      linesOf(s.r.replace(/^\ufeff/, '')).forEach((l, i) => {
        const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(l.replace(/#.*$/, ''));
        if (!m) return;
        const [key, val] = [m[1].toLowerCase(), m[2]];
        if (key === 'user-agent') {
          if (!naming) groups.push({ agents: [], line: i + 1, rules: [] });
          naming = true;
          groups[groups.length - 1].agents.push(val === '*' ? '*' : (/^[a-z_-]+/i.exec(val)?.[0] ?? '').toLowerCase());
        } else if ((key === 'allow' || key === 'disallow') && groups.length) {
          naming = false;
          if (val) groups[groups.length - 1].rules.push({ line: i + 1, allow: key === 'allow', pat: norm(val), raw: l.replace(/#.*$/, '').trim() });
        }
      });
      const named = any ? '' : groups.flatMap((g) => g.agents).filter((a) => a !== '*' && agents.has(a)).sort((a, b) => b.length - a.length)[0] ?? '';
      const token = named || '*';
      const mine = groups.filter((g) => g.agents.includes(token));
      // The rule with the most characters wins, and Allow wins a tie.
      const hits = mine.flatMap((g) => g.rules).filter((r) => glob(r.pat.endsWith('$') ? r.pat.slice(0, -1) : `${r.pat}*`, path)).sort((a, b) => b.pat.length - a.pat.length || Number(b.allow) - Number(a.allow) || a.line - b.line);
      const own = path === '/robots.txt';
      const win = own ? undefined : hits[0];
      return {
        rows: [
          ['Result', !win || win.allow ? 'Allowed' : 'Blocked'],
          ['Deciding rule', own ? 'None: robots.txt itself may always be fetched' : win ? `Line ${win.line}: ${win.raw}` : 'None: no rule matches, so the address is allowed'],
          ['Group used', mine.length ? `User-agent: ${token} (line ${mine.map((g) => g.line).join(', ')})` : 'None: no group names this crawler or *'],
          ['Path compared', path],
        ],
        ...(hits.length ? { table: { caption: 'Rules that match, strongest first', head: ['Line', 'Rule', 'Length'], rows: hits.map((r): Cell[] => [r.line, r.raw, r.pat.length]) } } : {}),
      };
    },
    about: {
      seo: 'Robots.txt Tester: Is This Address Blocked?',
      intro: 'A robots.txt tester that says whether a crawler may fetch an address and shows the line that decides, following the rules of RFC 9309.',
      notes: [
        'The group that names the crawler is used, and the group for * only when none does. Groups with the same name are joined.',
        'Among the rules that match, the one with the longest path wins, and Allow wins a tie. * stands for any characters and $ for the end of the address.',
        'Names are compared without regard to case, paths with it. Percent-encoding is brought to one form first, so /caf%C3%A9 and /café are the same.',
        'Google’s extra crawlers fall back to the Googlebot group when none names them. Test both names to see that.',
      ],
      example: 'Disallow: /search and Allow: /search/about\n/search/about/team is allowed: the longer rule wins',
      faq: [
        ['Does blocking a page keep it out of search results?', 'No. It stops crawling, but the address can still be listed if others link to it. Use a noindex tag on a page that may be crawled.'],
        ['What if no rule matches?', 'Then the address may be fetched. The same holds when robots.txt is empty or missing.'],
        ['Is the order of the rules important?', 'Not under RFC 9309, which Google and Bing follow. Some older crawlers take the first rule that matches.'],
      ],
    },
  },
  'meta-tag-checker': {
    lead: 'To fix',
    fields: [area('h', 'HTML of the page', '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>How to Choose a City Bike | Example Bikes</title>\n<meta name="description" content="Frame size, gears and brakes explained, with a checklist to take to the shop.">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<link rel="canonical" href="https://example.com/guides/city-bike">\n<meta property="og:title" content="How to Choose a City Bike">\n<meta property="og:image" content="https://example.com/img/city-bike.jpg">\n<meta name="twitter:card" content="summary_large_image">\n</head>\n<body><h1>How to choose a city bike</h1></body>\n</html>', { rows: 12, hint: 'The source of the page: the head is enough.' })],
    run: ({ s }) => {
      const h = bare(s.h);
      const [metas, links, html] = [tags(h, /meta/), tags(h, /link/), tags(h, /html/)[0]];
      const titles = [...h.matchAll(/<title(?=[\s>])[^>]*>([\s\S]*?)<\/title\s*>/gi)].map((m) => inner(m[1]));
      if (!metas.length && !links.length && !titles.length && !html) throw new Error('No tags were found. Paste the HTML source of a page, including its head.');
      const all = (k: string) => metas.filter((m) => [m.get('name'), m.get('property')].some((v) => v?.trim().toLowerCase() === k)).map((m) => clean(m.get('content') ?? ''));
      const get = (k: string) => all(k)[0] ?? '';
      const canon = links.filter((l) => (l.get('rel') ?? '').toLowerCase().split(/\s+/).includes('canonical')).map((l) => (l.get('href') ?? '').trim());
      const charset = metas.map((m) => m.get('charset') ?? (/^content-type$/i.test(m.get('http-equiv') ?? '') ? /charset\s*=\s*([\w-]+)/i.exec(m.get('content') ?? '')?.[1] : '')).find(Boolean) ?? '';
      const lang = html?.get('lang')?.trim() ?? '';
      const [title, desc, robots] = [titles[0] ?? '', get('description'), get('robots')];
      const todo: string[] = [];
      if (!title) todo.push('Add a title.');
      else if (count(title) > 60) todo.push(`Shorten the title: it has ${count(title)} characters, and search results cut it at about 60.`);
      if (titles.length > 1) todo.push('Keep one title: the page has several.');
      if (!desc) todo.push('Add a meta description.');
      else if (count(desc) > 160) todo.push(`Shorten the description: it has ${count(desc)} characters, and search results cut it at about 160.`);
      if (all('description').length > 1) todo.push('Keep one meta description: the page has several.');
      if (!canon[0]) todo.push('Add a canonical link.');
      else if (!/^https?:\/\//i.test(canon[0])) todo.push('Write the canonical address in full, starting with https://.');
      if (canon.length > 1) todo.push('Keep one canonical link: the page has several.');
      if (/\b(noindex|none)\b/i.test(robots)) todo.push('The robots tag says noindex, so search engines will leave the page out.');
      if (!get('viewport')) todo.push('Add a viewport tag, or phones show the page zoomed out.');
      if (!lang) todo.push('Add a lang attribute to the html tag.');
      if (!charset) todo.push('Add a charset tag, such as utf-8.');
      const og = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'];
      for (const k of og) if (!get(k)) todo.push(`Add ${k}.`);
      if (get('og:image') && !/^https?:\/\//i.test(get('og:image'))) todo.push('Write og:image as a full address, starting with https://.');
      if (!get('twitter:card')) todo.push('Add twitter:card.');
      const row = (k: string, v: string, none = 'Missing'): Cell[] => [k, v || none, v ? count(v) : ''];
      return {
        rows: [['To fix', todo.length], ['Title', title ? `${count(title)} characters` : 'Missing'], ['Description', desc ? `${count(desc)} characters` : 'Missing'], ['Canonical', canon[0] || 'Missing'], ['Robots', robots || 'Not set, which means index and follow']],
        table: {
          head: ['Tag', 'Content', 'Characters'],
          rows: [row('title', title), row('description', desc), row('canonical', canon[0] ?? ''), row('robots', robots, 'Not set'), row('viewport', get('viewport')), row('lang', lang), row('charset', charset), ...og.map((k) => row(k, get(k))), row('og:site_name', get('og:site_name'), 'Not set'), row('twitter:card', get('twitter:card')), ...['twitter:title', 'twitter:description', 'twitter:image', 'twitter:site'].map((k) => row(k, get(k), 'Not set'))],
        },
        text: todo.join('\n') || 'Nothing is missing or too long.',
        textLabel: 'To fix',
      };
    },
    about: {
      seo: 'Meta Tag Checker: Title, Description, OG',
      intro: 'A meta tag checker that reads the HTML of a page and lists its title, description, canonical, Open Graph and Twitter tags, with what is missing.',
      notes: [
        'It reads the title, the meta description, the canonical link, robots, viewport, lang, charset, and the Open Graph and Twitter tags.',
        'A title over 60 characters or a description over 160 is marked, because search results usually cut them there. The true limit is a width in pixels.',
        'Twitter tags other than twitter:card are optional: X uses the Open Graph title, description and picture when they are absent.',
        'Only the HTML you paste is read. Tags that a script adds later are not seen, and neither are HTTP headers.',
      ],
      example: 'A page without og:description, og:url and og:type\nTo fix: 3',
      faq: [
        ['How do I get the HTML of a page?', 'Open the page, press Ctrl+U (Cmd+Option+U on a Mac) and copy everything. Or right-click and choose “View page source”.'],
        ['Is a missing robots tag a problem?', 'No. Without it search engines index the page and follow its links, which is what most pages want.'],
        ['Does the description affect ranking?', 'Not directly. It is often shown under the title in results, so a clear one brings more visits.'],
      ],
    },
  },
  'heading-structure-checker': {
    lead: 'Problems',
    fields: [area('h', 'HTML', '<h1>City bikes</h1>\n<h2>Choosing a frame</h2>\n<h4>Step-through frames</h4>\n<h2>Gears</h2>\n<h3></h3>\n<h2>Brakes &amp; lights</h2>', { rows: 10 })],
    run: ({ s }) => {
      const hs = [...bare(s.h).matchAll(/<h([1-6])(?=[\s>])[^>]*>([\s\S]*?)<\/h\1\s*>/gi)].map((m) => ({ n: Number(m[1]), t: inner(m[2]) }));
      if (!hs.length) throw new Error('No headings were found. Paste HTML that contains h1 to h6 tags.');
      const h1 = hs.filter((x) => x.n === 1).length;
      const why = hs.map((x, i) => [
        !x.t && 'Empty',
        i > 0 && x.n > hs[i - 1].n + 1 && `Skips from h${hs[i - 1].n} to h${x.n}`,
        i === 0 && x.n !== 1 && 'The first heading is not an h1',
        x.n === 1 && hs.findIndex((y) => y.n === 1) < i && 'A further h1',
      ].filter(Boolean).join('; '));
      const problems = why.filter(Boolean).length + (h1 ? 0 : 1);
      return {
        rows: [['Problems', problems], ['Headings', hs.length], ['h1 headings', h1]],
        text: hs.map((x) => `${'  '.repeat(x.n - 1)}h${x.n}  ${x.t || '(empty)'}`).join('\n'),
        textLabel: 'Outline',
        table: { head: ['Number', 'Level', 'Heading', 'Problem'], rows: hs.map((x, i): Cell[] => [i + 1, `h${x.n}`, x.t, why[i]]) },
        ...(h1 ? {} : { note: 'The page has no h1. Give it one heading that says what the page is about.' }),
      };
    },
    about: {
      seo: 'Heading Structure Checker (H1 to H6 Outline)',
      intro: 'A heading structure checker that draws the h1 to h6 outline of a page and marks a missing h1, several h1, skipped levels and empty headings.',
      notes: [
        'Every h1 to h6 tag is listed in the order of the page, indented by its level.',
        'A heading that is more than one level below the one before it is marked as a skip, such as an h4 straight after an h2. Going back up by any number of levels is fine.',
        'A heading that holds only a picture takes the alt text of the picture. Headings inside comments and scripts are left out.',
        'Headings made with CSS or with role="heading" are not seen: only real heading tags count.',
      ],
      example: 'h1, h2, h4\nThe h4 skips from h2 to h4',
      faq: [
        ['May a page have more than one h1?', 'HTML allows it and search engines cope, but one h1 that names the page is clearer for screen reader users.'],
        ['Why do skipped levels matter?', 'People who use a screen reader move through a page by its headings. A missing level suggests that a part of the page is missing.'],
        ['Do headings affect ranking?', 'A little. They mainly help readers and search engines to see what each part of the page is about.'],
      ],
    },
  },
  'html-link-extractor': {
    fields: [
      area('h', 'HTML', '<p>Read our <a href="/guides/city-bike">guide to city bikes</a> or the\n<a href="https://example.com/guides/city-bike">same guide</a>.</p>\n<a href="https://www.partner.example/offer?id=7" rel="sponsored nofollow" target="_blank">Partner offer</a>\n<a href="../about#team">About us</a>\n<a href="mailto:hello@example.com">Write to us</a>\n<a href="https://cdn.example.net/map.png"><img src="map.png" alt="Map of the shop"></a>', { rows: 10 }),
      text('b', 'Address of the page', 'https://example.com/blog/', { optional: true, hint: 'Used to complete short links and to tell internal from external.' }),
    ],
    run: ({ s }) => {
      const base = s.b.trim() ? new URL(link(s.b, 'address of the page')) : null;
      const site = (h: string) => h.replace(/^www\./, '');
      const found = [...bare(s.h).matchAll(new RegExp(`<a(?=[\\s>])${TAG}>([\\s\\S]*?)</a\\s*>`, 'gi'))].map((m) => ({ a: attrs(m[1]), t: inner(m[2]) })).filter((x) => x.a.has('href'));
      if (!found.length) throw new Error('No links were found. Paste HTML that contains a tags with an href.');
      const list = found.map(({ a, t }) => {
        const href = (a.get('href') ?? '').trim();
        let u: URL | null;
        try { u = base ? new URL(href, base) : new URL(href); } catch { u = null; }
        const kind = !u ? (base || /^[a-z][a-z0-9+.-]*:/i.test(href) ? 3 : 0) : !/^https?:$/.test(u.protocol) ? 2 : base && site(u.hostname) === site(base.hostname) ? 0 : 1;
        return { url: u ? u.href : href, t, rel: (a.get('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean), kind, target: a.get('target') ?? '' };
      });
      const times = new Map<string, number>();
      for (const l of list) times.set(l.url, (times.get(l.url) ?? 0) + 1);
      const KINDS = ['Internal', 'External', 'Other', 'Unreadable'];
      const n = (k: number) => list.filter((l) => l.kind === k).length;
      return {
        rows: [['Links', list.length], ['Internal', n(0)], ['External', n(1)], ['Other', n(2) + n(3)], ['Nofollow', list.filter((l) => l.rel.includes('nofollow')).length], ['Sponsored or UGC', list.filter((l) => l.rel.includes('sponsored') || l.rel.includes('ugc')).length], ['Repeats', list.length - times.size]],
        table: { head: ['Address', 'Text', 'Rel', 'Kind', 'Target', 'Times'], rows: list.map((l): Cell[] => [l.url, l.t, l.rel.join(' '), KINDS[l.kind], l.target, times.get(l.url) ?? 1]) },
        text: [...times.keys()].join('\n'),
        textLabel: 'Each address once',
        ...(base ? {} : { note: 'Without the address of the page, short links count as internal and every full address as external.' }),
      };
    },
    about: {
      seo: 'HTML Link Extractor: Internal, External, Nofollow',
      intro: 'An HTML link extractor that lists every link in a page with its address, text, rel and target, and tells internal links from external ones.',
      notes: [
        'Every a tag with an href is listed. Short addresses such as /about or ../page are completed with the address of the page.',
        'A link is internal when its host is the host of the page, with or without www. Links to mailto, tel and the like are counted as other.',
        'The text of a link that holds only a picture is the alt text of that picture.',
        'Links that a script adds later, links in comments and a base tag in the page are not read.',
      ],
      example: '<a href="/about" rel="nofollow">About</a> on https://example.com/blog/\nhttps://example.com/about, internal, nofollow',
      faq: [
        ['What do nofollow, sponsored and ugc mean?', 'They tell search engines not to count the link as a recommendation: sponsored for paid links, ugc for links written by visitors, nofollow for any other case.'],
        ['Why is a subdomain shown as external?', 'Only the same host counts as internal. blog.example.com and example.com are different hosts.'],
        ['Does it check whether the links work?', 'No. That would mean fetching each address, and this page sends nothing anywhere.'],
      ],
    },
  },
  'json-ld-extractor': {
    lead: 'Blocks',
    fields: [area('h', 'HTML', '<html><head>\n<script type="application/ld+json">\n{"@context":"https://schema.org","@type":"Article","headline":"How to choose a city bike","datePublished":"2026-01-15"}\n</script>\n<script type="application/ld+json">\n{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Guides",}]}\n</script>\n</head></html>', { rows: 10, hint: 'The source of a page, or one block of JSON-LD by itself.' })],
    run: ({ s }) => {
      const src = s.h.trim();
      const blocks = /^[[{]/.test(src)
        ? [{ body: src, line: 1 }]
        : [...s.h.matchAll(new RegExp(`<script(?=[\\s>])${TAG}>([\\s\\S]*?)</script\\s*>`, 'gi'))].filter((m) => (attrs(m[1]).get('type') ?? '').split(';')[0].trim().toLowerCase() === 'application/ld+json').map((m) => ({ body: m[2].trim(), line: s.h.slice(0, m.index).split('\n').length }));
      if (!blocks.length) throw new Error('No JSON-LD was found. Paste HTML that contains a script tag of the type application/ld+json.');
      const typesOf = (v: unknown): string[] => {
        if (Array.isArray(v)) return v.flatMap(typesOf);
        if (!v || typeof v !== 'object') return [];
        const o = v as Record<string, unknown>;
        return [...[o['@type']].flat().filter((t): t is string => typeof t === 'string'), ...typesOf(o['@graph'])];
      };
      const done = blocks.map((b) => {
        if (!b.body) return { ...b, types: [], state: 'Empty', pretty: '' };
        try {
          const v: unknown = JSON.parse(b.body);
          const state = v === null || typeof v !== 'object' ? 'Parses, but is not an object' : !Array.isArray(v) && !('@context' in v) ? 'Parses, but has no @context' : 'Parses';
          return { ...b, types: typesOf(v), state, pretty: JSON.stringify(v, null, 2) };
        } catch (e) {
          return { ...b, types: [], state: `Does not parse: ${e instanceof Error ? e.message : 'the JSON is broken'}`, pretty: '' };
        }
      });
      const good = done.filter((d) => d.pretty);
      const types = [...new Set(done.flatMap((d) => d.types))];
      return {
        rows: [['Blocks', done.length], ['Parse', good.length], ['Do not parse', done.length - good.length], ['Types', types.join(', ') || 'None']],
        table: { head: ['Block', 'Line', 'Types', 'Result'], rows: done.map((d, i): Cell[] => [i + 1, d.line, d.types.join(', '), d.state]) },
        ...(good.length ? { text: good.map((d) => d.pretty).join('\n\n'), textLabel: 'Parsed data' } : {}),
      };
    },
    about: {
      seo: 'JSON-LD Extractor and Structured Data Check',
      intro: 'A JSON-LD extractor that pulls every block of structured data out of the HTML of a page, checks that each one parses and lists its types.',
      notes: [
        'Every script tag of the type application/ld+json is read, parsed and written out again with indents.',
        'The types are taken from @type at the top of a block, of each entry of a list and of each entry of @graph.',
        'A block that does not parse is shown with the reason and the line of the page it starts on. Search engines ignore such a block entirely.',
        'It checks that the JSON is sound, not that the properties suit the type. Use Google’s Rich Results Test for that.',
      ],
      example: 'A page with an Article block and a block with a stray comma\nBlocks 2, parse 1, do not parse 1',
      faq: [
        ['What breaks JSON-LD most often?', 'A comma after the last entry, quotes inside a text that are not escaped, and line breaks inside a text.'],
        ['Does it read Microdata or RDFa?', 'No, only JSON-LD, which is the form Google recommends.'],
        ['May a page have several blocks?', 'Yes. Each is read by itself, and @id can tie them together.'],
      ],
    },
  },
  'social-share-link-generator': {
    lead: false,
    fields: [
      text('u', 'Address to share', 'https://example.com/guides/city-bike'),
      text('t', 'Text', 'How to choose a city bike', { optional: true }),
      text('h', 'Hashtags for X', 'cycling, bikes', { optional: true, hint: 'Without #, separated by commas.' }),
      text('v', 'Via, an X account', 'examplebikes', { optional: true }),
      text('i', 'Picture for Pinterest', '', { optional: true, placeholder: 'https://example.com/picture.jpg' }),
    ],
    run: ({ s }) => {
      const [u, t] = [link(s.u), clean(s.t)];
      const hash = s.h.split(/[\s,]+/).map((x) => x.replace(/^#/, '')).filter(Boolean);
      const odd = hash.find((x) => !/^[\p{L}\p{N}_]+$/u.test(x));
      if (odd !== undefined) throw new Error(`“${odd.slice(0, 30)}” cannot be a hashtag. Use letters, digits and underscores only.`);
      const via = s.v.trim().replace(/^@/, '');
      if (via && !/^\w{1,15}$/.test(via)) throw new Error('Write the X account as its name, such as examplebikes: up to 15 letters, digits or underscores.');
      const img = s.i.trim() && link(s.i, 'address of the picture');
      const q = (o: Record<string, string>) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${enc(v)}`).join('&');
      return {
        rows: [
          ['X', `https://x.com/intent/post?${q({ text: t, url: u, hashtags: hash.join(','), via })}`],
          ['Facebook', `https://www.facebook.com/sharer/sharer.php?${q({ u })}`],
          ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?${q({ url: u })}`],
          ['WhatsApp', `https://wa.me/?${q({ text: [t, u].filter(Boolean).join(' ') })}`],
          ['Telegram', `https://t.me/share/url?${q({ url: u, text: t })}`],
          ['Reddit', `https://www.reddit.com/submit?${q({ url: u, title: t })}`],
          ['Pinterest', `https://www.pinterest.com/pin/create/button/?${q({ url: u, media: img, description: t })}`],
          ['Email', `mailto:?${q({ subject: t, body: u })}`],
        ],
      };
    },
    about: {
      seo: 'Social Share Link Generator (No Scripts)',
      intro: 'A social share link generator that writes plain share links for X, Facebook, LinkedIn, WhatsApp, Telegram, Reddit, Pinterest and email.',
      notes: [
        'Each link opens the share window of its network with your address and text filled in. Put it in the href of an ordinary link or button.',
        'Addresses and text are percent-encoded, so spaces, ampersands and other alphabets arrive intact.',
        'Facebook and LinkedIn take only the address. They read the title and picture from the Open Graph tags of the page.',
        'Plain links need no script from the networks, so they set no cookies and do not slow the page.',
      ],
      example: 'https://example.com/a b\nhttps://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fexample.com%2Fa%2520b',
      faq: [
        ['Why does Facebook ignore my text?', 'Facebook does not let a link fill in the post. It shows the title, description and picture from the Open Graph tags of the page.'],
        ['How do I open the link in a small window?', 'Add target="_blank" and rel="noopener" to the link. A small pop-up needs a line of script with window.open.'],
        ['Can I count the clicks?', 'Add tracking parameters such as utm_source to the address before you make the links.'],
      ],
    },
  },
  'recipe-schema-generator': {
    fields: [
      text('n', 'Recipe', 'Lemon drizzle cake'),
      text('i', 'Address of the picture', 'https://example.com/img/lemon-cake.jpg'),
      text('d', 'Description', 'A soft loaf cake with a sharp lemon glaze.', { optional: true }),
      text('a', 'Author', 'Asha Kumar', { optional: true }),
      date('p', 'Published', '2026-01-15', { optional: true }),
      num('pt', 'Preparation in minutes', 20, { min: 0, max: 10000, int: true, optional: true }),
      num('ct', 'Cooking in minutes', 45, { min: 0, max: 10000, int: true, optional: true }),
      text('y', 'Makes', '8 slices', { optional: true }),
      text('c', 'Course', 'Dessert', { optional: true }),
      text('u', 'Cuisine', 'British', { optional: true }),
      num('k', 'Calories in a serving', 320, { min: 0, max: 100000, optional: true }),
      text('w', 'Keywords', 'lemon, cake, baking', { optional: true }),
      area('g', 'Ingredients', '225 g butter\n225 g caster sugar\n4 eggs\n225 g self-raising flour\n2 lemons', { rows: 6, hint: 'One on each line.' }),
      area('s', 'Steps', 'Beat the butter and sugar until pale.\nAdd the eggs, then fold in the flour and the lemon zest.\nBake at 180 °C for 45 minutes.\nPour the lemon juice mixed with sugar over the warm cake.', { rows: 6, hint: 'One on each line.' }),
      num('r', 'Average rating', '', { min: 1, max: 5, optional: true }),
      num('q', 'Number of ratings', '', { min: 1, max: 1e9, int: true, optional: true }),
    ],
    run: ({ n, s }) => {
      const each = (x: string) => linesOf(x).map((l) => clean(l).replace(/^(\d+[.)]|[-*•])\s+/, '')).filter(Boolean);
      const [parts, steps] = [each(s.g), each(s.s)];
      if (!parts.length || !steps.length) throw new Error('Enter at least one ingredient and one step, each on a line of its own.');
      if (!Number.isNaN(n.k) && !clean(s.y)) throw new Error('Say how much the recipe makes. Calories are counted for one serving.');
      const times = [n.pt, n.ct].filter((x) => !Number.isNaN(x));
      return ld({
        '@type': 'Recipe', name: clean(s.n), image: [link(s.i, 'address of the picture')], ...opt('description', clean(s.d)),
        ...(clean(s.a) ? { author: { '@type': 'Person', name: clean(s.a) } } : {}), ...opt('datePublished', iso(s.p, 'date')),
        ...opt('prepTime', Number.isNaN(n.pt) ? '' : minutes(n.pt)), ...opt('cookTime', Number.isNaN(n.ct) ? '' : minutes(n.ct)), ...opt('totalTime', times.length ? minutes(times.reduce((a, x) => a + x, 0)) : ''),
        ...opt('recipeYield', clean(s.y)), ...opt('recipeCategory', clean(s.c)), ...opt('recipeCuisine', clean(s.u)), ...opt('keywords', clean(s.w)),
        ...(Number.isNaN(n.k) ? {} : { nutrition: { '@type': 'NutritionInformation', calories: [n.k, 'calories'].join(' ') } }),
        recipeIngredient: parts, recipeInstructions: steps.map((x) => ({ '@type': 'HowToStep', text: x })), ...stars(n.r, n.q),
      });
    },
    about: {
      seo: 'Recipe Schema Generator (Recipe JSON-LD)',
      intro: 'A recipe schema generator that writes Recipe JSON-LD with times, ingredients, steps, calories and rating, ready to paste into the page.',
      notes: [
        'Google needs the name and a picture. Times, yield, ingredients, steps and the rest are recommended and make a richer result.',
        'Minutes are written as ISO 8601 durations: 90 minutes becomes PT1H30M. The total time is preparation plus cooking.',
        'Each line of the steps becomes a HowToStep. A number or a dash at the start of a line is dropped.',
        'The page must show the same recipe to its readers. Ratings must come from real visitors.',
      ],
      example: 'Preparation 20 minutes, cooking 45 minutes\n"prepTime": "PT20M", "cookTime": "PT45M", "totalTime": "PT1H5M"',
      faq: [
        ['Where do I put the code?', 'Anywhere in the HTML of the page that shows the recipe, once.'],
        ['Why must I say how much it makes?', 'Calories are given for one serving, so Google asks for the number of servings whenever calories are present.'],
        ['How many pictures should I give?', 'One is enough. Google prefers the same picture in three shapes: 16:9, 4:3 and 1:1.'],
      ],
    },
  },
  'video-schema-generator': {
    fields: [
      text('n', 'Title', 'How to fix a puncture'),
      text('d', 'Description', 'Take the wheel off, find the hole and patch the tube in ten minutes.', { optional: true }),
      text('t', 'Address of the preview picture', 'https://example.com/img/puncture.jpg'),
      text('u', 'Uploaded', '2026-01-15T08:00:00+00:00', { hint: 'Date, or date and time with the offset from UTC.' }),
      text('l', 'Length', '4:05', { optional: true, hint: '4:05, 1:02:30 or a number of seconds.' }),
      text('c', 'Address of the video file', 'https://example.com/video/puncture.mp4', { optional: true }),
      text('e', 'Address of the player', '', { optional: true, placeholder: 'https://www.youtube.com/embed/…' }),
      num('v', 'Views', '', { min: 0, max: 1e12, int: true, optional: true }),
    ],
    run: ({ n, s }) => {
      const m = /^(?:(?:(\d{1,3}):)?(\d{1,3}):)?(\d{1,6})$/.exec(s.l.trim());
      if (s.l.trim() && !m) throw new Error('Write the length like 4:05, 1:02:30 or as a number of seconds.');
      const sec = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3]) : 0;
      if (m && !sec) throw new Error('The length must be more than zero.');
      const [h, mi, se] = [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60];
      const [file, player] = [s.c.trim() && link(s.c, 'address of the video file'), s.e.trim() && link(s.e, 'address of the player')];
      return {
        ...ld({
          '@type': 'VideoObject', name: clean(s.n), ...opt('description', clean(s.d)), thumbnailUrl: [link(s.t, 'address of the preview picture')], uploadDate: iso(s.u, 'upload date'),
          ...opt('duration', sec ? `PT${h ? `${h}H` : ''}${mi ? `${mi}M` : ''}${se ? `${se}S` : ''}` : ''), ...opt('contentUrl', file), ...opt('embedUrl', player),
          ...(Number.isNaN(n.v) ? {} : { interactionStatistic: { '@type': 'InteractionCounter', interactionType: { '@type': 'WatchAction' }, userInteractionCount: n.v } }),
        }),
        ...(file || player ? {} : { note: 'Give the address of the video file or of the player. Without one, Google may not find the video.' }),
      };
    },
    about: {
      seo: 'Video Schema Generator (VideoObject JSON-LD)',
      intro: 'A video schema generator that writes VideoObject JSON-LD with title, preview picture, upload date, length and addresses for the page of a video.',
      notes: [
        'Google needs the title, a preview picture and the upload date. The description, length and the address of the file or player are recommended.',
        'The length is written as an ISO 8601 duration: 4:05 becomes PT4M5S.',
        'Give the upload date with its offset from UTC, such as 2026-01-15T08:00:00+00:00. A date alone is taken as midnight in Google’s own time zone.',
        'The address of the file must point at the video itself, such as an mp4, and the address of the player at the embed address.',
      ],
      example: 'Length 1:02:30\n"duration": "PT1H2M30S"',
      faq: [
        ['Do I need this for a YouTube video on my page?', 'It helps. It tells search engines that the page is about the video, and gives them the title and preview picture you chose.'],
        ['Which address do I give for a YouTube video?', 'The player address, which looks like https://www.youtube.com/embed/ followed by the video ID.'],
        ['Can I mark chapters?', 'Yes, with Clip entries under hasPart. This page does not write them.'],
      ],
    },
  },
  'job-posting-schema-generator': {
    fields: [
      text('t', 'Job title', 'Bicycle mechanic'),
      area('d', 'Description', '<p>We are looking for a mechanic to repair and service city bikes in our Leeds workshop.</p>\n<p>You have two years of workshop experience.</p>', { rows: 5, hint: 'The full advert. Simple HTML such as p, ul and li is kept.' }),
      date('p', 'Posted', '2026-01-15'),
      date('v', 'Apply until', '2026-03-31', { optional: true }),
      text('o', 'Employer', 'Example Bikes'),
      text('w', 'Website of the employer', 'https://example.com', { optional: true }),
      select('e', 'Kind of work', [['FULL_TIME', 'Full time'], ['PART_TIME', 'Part time'], ['CONTRACTOR', 'Contract'], ['TEMPORARY', 'Temporary'], ['INTERN', 'Internship'], ['VOLUNTEER', 'Voluntary'], ['PER_DIEM', 'Paid by the day'], ['OTHER', 'Other']]),
      check('r', 'Fully remote', false),
      text('s', 'Street', '12 Mill Lane', { optional: true }),
      text('c', 'Town', 'Leeds', { optional: true }),
      text('g', 'Region', 'West Yorkshire', { optional: true }),
      text('z', 'Postcode', 'LS1 4AP', { optional: true }),
      text('k', 'Country', 'GB', { hint: 'Two letters, such as GB, US or IN. For remote work, where applicants must live.' }),
      num('lo', 'Pay from', 28000, { min: 0, max: 1e12, optional: true }),
      num('hi', 'Pay to', 32000, { min: 0, max: 1e12, optional: true }),
      text('y', 'Currency', 'GBP'),
      select('per', 'Pay for each', [['YEAR', 'Year'], ['MONTH', 'Month'], ['WEEK', 'Week'], ['DAY', 'Day'], ['HOUR', 'Hour']]),
    ],
    run: ({ n, s, b }) => {
      const [country, cur] = [s.k.trim().toUpperCase(), s.y.trim().toUpperCase()];
      if (!/^[A-Z]{2}$/.test(country)) throw new Error('Write the country with two letters, such as GB, US or IN.');
      if (!/^[A-Z]{3}$/.test(cur)) throw new Error('Write the currency with three letters, such as GBP or INR.');
      if (!b.r && !clean(s.c)) throw new Error('Enter the town of the job, or tick “Fully remote”.');
      const [from, until] = [iso(s.p, 'date'), iso(s.v, 'date')];
      if (until && until < from) throw new Error('The last day to apply cannot be before the day the job was posted.');
      if (n.lo > n.hi) throw new Error('“Pay from” cannot be above “Pay to”.');
      const pay = [n.lo, n.hi].filter((x) => !Number.isNaN(x));
      return ld({
        '@type': 'JobPosting', title: clean(s.t), description: s.d.trim(), datePosted: from, ...opt('validThrough', until), employmentType: s.e,
        hiringOrganization: { '@type': 'Organization', name: clean(s.o), ...opt('sameAs', s.w.trim() && link(s.w, 'website of the employer')) },
        ...(b.r
          ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: country } }
          : { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', ...opt('streetAddress', clean(s.s)), addressLocality: clean(s.c), ...opt('addressRegion', clean(s.g)), ...opt('postalCode', clean(s.z)), addressCountry: country } } }),
        ...(pay.length ? { baseSalary: { '@type': 'MonetaryAmount', currency: cur, value: { '@type': 'QuantitativeValue', ...(pay.length === 2 && n.lo !== n.hi ? { minValue: n.lo, maxValue: n.hi } : { value: pay[0] }), unitText: s.per } } } : {}),
      });
    },
    about: {
      seo: 'Job Posting Schema Generator (JSON-LD)',
      intro: 'A job posting schema generator that writes JobPosting JSON-LD with place or remote work, pay range, dates and kind of work for a job advert.',
      notes: [
        'Google needs the title, the description, the date posted, the employer and the place of work. Pay, kind of work and the last day to apply are recommended.',
        'A fully remote job has no place of work. It is marked TELECOMMUTE, with the country where applicants must live.',
        'Two different pay figures are written as a range, one figure as a single value, each with its currency and period.',
        'Use it on the page of one job, not on a list of jobs, and take the advert down or set the last day when the job is filled.',
      ],
      example: 'Pay 28,000 to 32,000 GBP a year\n"minValue": 28000, "maxValue": 32000, "unitText": "YEAR"',
      faq: [
        ['Will the job show in Google’s job search?', 'It can, once Google has crawled the page. The advert must be open to applications on that page.'],
        ['What about a job that is partly remote?', 'Give the place of work and leave “Fully remote” off. Say in the description how many days are at home.'],
        ['Must I give the pay?', 'No, but adverts with pay are shown with it, and some countries now require it by law.'],
      ],
    },
  },
  'software-app-schema-generator': {
    fields: [
      text('n', 'Name', 'Ride Tracker'),
      select('t', 'Type', [['SoftwareApplication', 'Any program'], ['MobileApplication', 'Phone app'], ['WebApplication', 'Web app']]),
      select('c', 'Category', [['SportsApplication', 'Sports'], ['BusinessApplication', 'Business'], ['BrowserApplication', 'Browser'], ['CommunicationApplication', 'Communication'], ['DesignApplication', 'Design'], ['DesktopEnhancementApplication', 'Desktop'], ['DeveloperApplication', 'Developer tools'], ['DriverApplication', 'Drivers'], ['EducationalApplication', 'Education'], ['EntertainmentApplication', 'Entertainment'], ['FinanceApplication', 'Finance'], ['GameApplication', 'Games'], ['HealthApplication', 'Health'], ['HomeApplication', 'Home'], ['LifestyleApplication', 'Lifestyle'], ['MultimediaApplication', 'Multimedia'], ['ReferenceApplication', 'Reference'], ['SecurityApplication', 'Security'], ['ShoppingApplication', 'Shopping'], ['SocialNetworkingApplication', 'Social networking'], ['TravelApplication', 'Travel'], ['UtilitiesApplication', 'Utilities']]),
      text('o', 'Operating system', 'Android 10, iOS 16', { optional: true }),
      text('d', 'Description', 'Records your rides and shows distance, speed and climb.', { optional: true }),
      text('u', 'Address', 'https://example.com/ride-tracker', { optional: true }),
      num('p', 'Price', 0, { min: 0, max: 1e9, hint: '0 for a free app.' }),
      text('y', 'Currency', 'USD'),
      num('r', 'Average rating', 4.6, { min: 1, max: 5, optional: true }),
      num('q', 'Number of ratings', 8864, { min: 1, max: 1e9, int: true, optional: true }),
    ],
    run: ({ n, s }) => {
      const cur = s.y.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(cur)) throw new Error('Write the currency with three letters, such as USD or INR.');
      const rating = stars(n.r, n.q);
      return {
        ...ld({ '@type': s.t, name: clean(s.n), applicationCategory: s.c, ...opt('operatingSystem', clean(s.o)), ...opt('description', clean(s.d)), ...opt('url', s.u.trim() && link(s.u)), offers: { '@type': 'Offer', price: n.p, priceCurrency: cur }, ...rating }),
        ...('aggregateRating' in rating ? {} : { note: 'Google shows the result for an app only when it has a rating or a review.' }),
      };
    },
    about: {
      seo: 'Software App Schema Generator (JSON-LD)',
      intro: 'A software app schema generator that writes SoftwareApplication JSON-LD with price, rating, category and operating system for an app page.',
      notes: [
        'Google needs the name, an offer with a price, and a rating or a review. The category and operating system are recommended.',
        'A free app has the price 0. The currency is still written, as Google asks for it.',
        'The categories are the ones Google lists for applicationCategory.',
        'The rating must be the one shown on the page and come from real users, not from a store you do not control.',
      ],
      example: 'Free, rated 4.6 by 8,864 users\n"price": 0, "ratingValue": 4.6, "ratingCount": 8864',
      faq: [
        ['Where do I put the code?', 'In the HTML of the page that presents the app, once.'],
        ['Can I use the rating from the App Store?', 'Only if the page shows that rating and says where it comes from. Google wants ratings that visitors can check on the page.'],
        ['What about a game?', 'Choose the category Games. For a rich result Google asks for VideoGame together with another type, which this page does not write.'],
      ],
    },
  },
  'ads-txt-generator': {
    fields: [
      area('l', 'Sellers', 'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\nappnexus.com, 1234, RESELLER, f5ab79cb980f11d1\nrubiconproject.com, 5678, reseller', { rows: 6, hint: 'Domain, publisher ID, DIRECT or RESELLER, and the certification ID if there is one.' }),
      text('o', 'Domain of the owner', 'example.com', { optional: true }),
      text('m', 'Domain of the manager', '', { optional: true }),
      text('c', 'Contact', 'ads@example.com', { optional: true }),
      text('s', 'Subdomains with their own file', '', { optional: true, placeholder: 'news.example.com' }),
    ],
    run: ({ s }) => {
      const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
      const host = (x: string, what: string) => {
        const t = x.trim().toLowerCase();
        if (t && !DOMAIN.test(t)) throw new Error(`Write the ${what} like example.com, without https:// or a path.`);
        return t;
      };
      const seen = new Set<string>();
      let total = 0;
      linesOf(s.l).forEach((l, i) => {
        const f = l.replace(/#.*$/, '').split(',').map((x) => x.trim());
        if (!f.join('')) return;
        total++;
        if (f.length < 3 || f.length > 4) throw new Error(`Line ${i + 1} needs three or four parts with commas between them: domain, publisher ID, DIRECT or RESELLER, certification ID.`);
        if (!DOMAIN.test(f[0].toLowerCase())) throw new Error(`Line ${i + 1} must start with the domain of the ad system, such as google.com, without https:// or a path.`);
        if (!f[1] || /\s/.test(f[1])) throw new Error(`Line ${i + 1} needs the publisher ID as its second part, without spaces.`);
        const kind = f[2].toUpperCase();
        if (kind !== 'DIRECT' && kind !== 'RESELLER') throw new Error(`Line ${i + 1} must say DIRECT or RESELLER as its third part.`);
        if (f[3] && !/^[a-z0-9]+$/i.test(f[3])) throw new Error(`The certification ID of line ${i + 1} may hold only letters and digits.`);
        seen.add([f[0].toLowerCase(), f[1], kind, ...(f[3] ? [f[3]] : [])].join(', '));
      });
      if (!total) throw new Error('Enter at least one seller, such as google.com, pub-0000000000000000, DIRECT.');
      const [owner, manager] = [host(s.o, 'domain of the owner'), host(s.m, 'domain of the manager')];
      const subs = s.s.split(/[\s,]+/).filter(Boolean).map((x) => host(x, 'subdomains'));
      const list = [...seen];
      return {
        rows: [['Sellers', list.length], ['Direct', list.filter((l) => l.split(', ')[2] === 'DIRECT').length], ['Reseller', list.filter((l) => l.split(', ')[2] === 'RESELLER').length], ['Repeats removed', total - list.length]],
        text: [...[['OWNERDOMAIN', owner], ['MANAGERDOMAIN', manager], ['contact', clean(s.c)]].filter((v) => v[1]).map((v) => v.join('=')), ...list, ...subs.map((x) => ['subdomain', x].join('='))].join('\n'),
        textLabel: 'ads.txt',
        file: 'ads.txt',
      };
    },
    about: {
      seo: 'Ads.txt Generator and Validator',
      intro: 'An ads.txt generator that checks each seller line and writes the file that tells advertisers who may sell the ad space of your site.',
      notes: [
        'Each line holds the domain of the ad system, your publisher ID there, DIRECT or RESELLER, and the certification ID of the ad system if it has one.',
        'Every line is checked: the domain, the number of parts and the kind of account. Repeated lines are written once.',
        'OWNERDOMAIN and MANAGERDOMAIN come from version 1.1 of the IAB standard. Contact and subdomain lines are optional.',
        'Save the result as ads.txt in the top folder of the site, so that it opens at example.com/ads.txt.',
      ],
      example: 'google.com, pub-0000000000000000, direct, f08c47fec0942fa0\ngoogle.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0',
      faq: [
        ['What is the difference between DIRECT and RESELLER?', 'DIRECT means that you hold the account with the ad system yourself. RESELLER means that another company sells your space through its account.'],
        ['Where do I find the lines?', 'Each ad network gives you its line when you sign up. Copy it exactly: one wrong character and buyers ignore the line.'],
        ['Is app-ads.txt the same?', 'The lines are the same. The file is named app-ads.txt and lies on the developer website named in the app store.'],
      ],
    },
  },
  'iframe-generator': {
    fields: [
      text('u', 'Address', 'https://example.com/map'),
      text('t', 'Title for screen readers', 'Map of the shop'),
      num('w', 'Width', 600, { min: 1, max: 10000, int: true }),
      num('h', 'Height', 400, { min: 1, max: 10000, int: true }),
      check('r', 'Fit the width of the page and keep the shape', true),
      check('l', 'Load only when it comes into view', true),
      check('f', 'Allow full screen', false),
      select('s', 'Sandbox', [['off', 'None'], ['strict', 'Strict: no scripts, no forms'], ['scripts', 'Scripts'], ['forms', 'Scripts and forms'], ['same', 'Scripts, forms and its own storage']]),
    ],
    run: ({ n, s, b }) => {
      const gcd = (a: number, c: number): number => (c ? gcd(c, a % c) : a);
      const g = gcd(n.w, n.h);
      const box = new Map([['strict', 'sandbox'], ['scripts', 'sandbox="allow-scripts"'], ['forms', 'sandbox="allow-scripts allow-forms"'], ['same', 'sandbox="allow-scripts allow-forms allow-same-origin"']]).get(s.s);
      const frame = `<iframe ${[`src="${escapeXml(link(s.u))}"`, `title="${escapeXml(clean(s.t))}"`, `width="${n.w}"`, `height="${n.h}"`, b.l && 'loading="lazy"', box, b.f && 'allowfullscreen', `style="${b.r ? 'width: 100%; height: 100%; ' : ''}border: 0"`].filter(Boolean).join(' ')}></iframe>`;
      return {
        rows: [['Shape', `${n.w / g} / ${n.h / g}`]],
        text: b.r ? `<div style="max-width: ${n.w}px; aspect-ratio: ${n.w / g} / ${n.h / g}">\n  ${frame}\n</div>` : frame,
        textLabel: 'HTML',
        ...(s.s === 'same' ? { note: 'With scripts and its own storage together, a page from your own site could remove the sandbox. Use this setting only for pages from other sites.' } : {}),
      };
    },
    about: {
      seo: 'Iframe Generator: Responsive Embed Code',
      intro: 'An iframe generator that writes embed code with a title, lazy loading, a sandbox and a wrapper that keeps the shape on every screen width.',
      notes: [
        'The wrapper uses the CSS property aspect-ratio, so the frame fills the width it is given, up to the width you set, and keeps its shape.',
        'loading="lazy" makes the browser fetch the frame only when the reader scrolls near it.',
        'The sandbox takes rights away from the embedded page. Strict allows nothing; each further step gives back scripts, forms and the page’s own cookies and storage.',
        'A title is always written, because screen readers announce a frame by it.',
      ],
      example: '600 by 400\naspect-ratio: 3 / 2',
      faq: [
        ['Why does the frame stay empty?', 'Many sites forbid embedding with the headers X-Frame-Options or Content-Security-Policy. Only the owner of that site can change this.'],
        ['Which sandbox should I choose?', 'The strictest one with which the embedded page still works. Start with Strict and go up a step when something is missing.'],
        ['Should the first frame on a page load lazily?', 'No. Lazy loading suits frames further down. One that is visible at once should load straight away.'],
      ],
    },
  },
  'cors-header-generator': {
    fields: [
      text('o', 'Origins allowed', 'https://app.example.com', { hint: 'One or more with spaces between them, or * for any.' }),
      text('m', 'Methods', 'GET, POST, PUT, DELETE', { optional: true }),
      text('h', 'Request headers', 'Content-Type, Authorization', { optional: true }),
      text('e', 'Response headers scripts may read', '', { optional: true, placeholder: 'X-Total-Count' }),
      check('c', 'Allow cookies and other credentials', false),
      num('a', 'Remember the answer for (seconds)', 600, { min: 0, max: 86400, int: true, optional: true }),
      select('f', 'Written for', [['http', 'Plain HTTP headers'], ['nginx', 'Nginx'], ['apache', 'Apache'], ['express', 'Express']]),
    ],
    run: ({ n, s, b }) => {
      const list = (x: string) => x.split(/[\s,]+/).filter(Boolean);
      const given = list(s.o);
      if (!given.length) throw new Error('Enter at least one origin, such as https://app.example.com, or * for any.');
      const star = given.includes('*');
      if (star && given.length > 1) throw new Error('Use * by itself, or list the origins without it.');
      if (star && b.c) throw new Error('Browsers refuse credentials together with the origin *. Name each origin that may send cookies.');
      const origins = star ? ['*'] : [...new Set(given.map((o) => {
        const bad = new Error(`“${o.slice(0, 60)}” is not an origin. Write the scheme and host only, such as https://app.example.com.`);
        let u: URL;
        try { u = new URL(o); } catch { throw bad; }
        if (!/^https?:$/.test(u.protocol) || !/^https?:\/\/[^/?#@]+\/?$/i.test(o)) throw bad;
        return u.origin;
      }))];
      const names = (x: string, what: string, upper = false) => list(x).map((t) => {
        if (!/^([\w-]+|\*)$/.test(t)) throw new Error(`“${t.slice(0, 40)}” cannot be one of the ${what}. Use names such as ${upper ? 'GET' : 'Content-Type'}, with commas between them.`);
        if (t === '*' && b.c) throw new Error(`With credentials, browsers do not accept * for the ${what}. List them by name.`);
        return upper ? t.toUpperCase() : t;
      });
      const [methods, headers, exposed] = [names(s.m, 'methods', true), names(s.h, 'request headers'), names(s.e, 'response headers')];
      const many = origins.length > 1;
      const rest: [string, string][] = [
        ...(methods.length ? [['Access-Control-Allow-Methods', methods.join(', ')] as [string, string]] : []),
        ...(headers.length ? [['Access-Control-Allow-Headers', headers.join(', ')] as [string, string]] : []),
        ...(exposed.length ? [['Access-Control-Expose-Headers', exposed.join(', ')] as [string, string]] : []),
        ...(b.c ? [['Access-Control-Allow-Credentials', 'true'] as [string, string]] : []),
        ...(Number.isNaN(n.a) ? [] : [['Access-Control-Max-Age', String(n.a)] as [string, string]]),
      ];
      const out: Record<string, () => string> = {
        http: () => [`Access-Control-Allow-Origin: ${origins[0]}`, ...(many ? ['Vary: Origin'] : []), ...rest.map(([k, v]) => `${k}: ${v}`)].join('\n'),
        nginx: () => [
          ...(many ? ['# In the http block:', 'map $http_origin $cors_origin {', '    default "";', ...origins.map((o) => `    "${o}" $http_origin;`), '}', '', '# In the server or location block:'] : []),
          `add_header Access-Control-Allow-Origin ${many ? '$cors_origin' : `"${origins[0]}"`} always;`,
          ...(many ? ['add_header Vary Origin always;'] : []),
          ...rest.map(([k, v]) => `add_header ${k} "${v}" always;`),
          'if ($request_method = OPTIONS) {', '    return 204;', '}',
        ].join('\n'),
        apache: () => [
          '<IfModule mod_headers.c>',
          ...(many
            ? [`    SetEnvIf Origin "^(${origins.map((o) => o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$" CORS_ORIGIN=$0`, '    Header always set Access-Control-Allow-Origin "%{CORS_ORIGIN}e" env=CORS_ORIGIN', '    Header always merge Vary "Origin"']
            : [`    Header always set Access-Control-Allow-Origin "${origins[0]}"`]),
          ...rest.map(([k, v]) => `    Header always set ${k} "${v}"`),
          '</IfModule>', '<IfModule mod_rewrite.c>', '    RewriteEngine On', '    RewriteCond %{REQUEST_METHOD} OPTIONS', '    RewriteRule ^ - [R=204,L]', '</IfModule>',
        ].join('\n'),
        express: () => [
          "const cors = require('cors');", '', 'app.use(cors({',
          `  origin: ${star ? "'*'" : JSON.stringify(origins)},`,
          ...(methods.length ? [`  methods: ${JSON.stringify(methods)},`] : []), ...(headers.length ? [`  allowedHeaders: ${JSON.stringify(headers)},`] : []), ...(exposed.length ? [`  exposedHeaders: ${JSON.stringify(exposed)},`] : []),
          ...(b.c ? ['  credentials: true,'] : []), ...(Number.isNaN(n.a) ? [] : [`  maxAge: ${n.a},`]),
          '}));',
        ].join('\n'),
      };
      return {
        rows: [['Origins', origins.length]],
        text: out[s.f](),
        textLabel: 'Configuration',
        ...(many && s.f === 'http' ? { note: 'A response can name one origin only. Send back the Origin of the request when it is on your list, and add Vary: Origin.' } : star ? { note: 'With *, any website can read these responses. That suits public data only.' } : {}),
      };
    },
    about: {
      seo: 'CORS Header Generator: Nginx, Apache, Express',
      intro: 'A CORS header generator that writes the Access-Control headers for chosen origins, methods and headers as plain HTTP, Nginx, Apache or Express.',
      notes: [
        'It writes Access-Control-Allow-Origin, Allow-Methods, Allow-Headers, Expose-Headers, Allow-Credentials and Max-Age, and answers the OPTIONS request that browsers send first.',
        'A response may name one origin only. With several, the configuration compares the Origin of the request with your list, sends that one back and adds Vary: Origin.',
        'Credentials together with * are refused, because browsers reject that pair. The same holds for * as methods or headers.',
        'Browsers cap Max-Age: Chrome at 7,200 seconds and Firefox at 86,400. The Express code uses the cors package.',
      ],
      example: 'https://app.example.com, GET and POST\nAccess-Control-Allow-Origin: https://app.example.com\nAccess-Control-Allow-Methods: GET, POST',
      faq: [
        ['Does CORS protect my API?', 'No. It only tells browsers which other websites may read the answers. Programs outside a browser ignore it, so access still needs a login or a key.'],
        ['Why does the browser send an OPTIONS request?', 'Before a request with JSON, custom headers or methods such as PUT, the browser asks whether it is allowed. The answer needs the same headers and no body.'],
        ['Do GET, HEAD and POST need to be listed?', 'No. They are always allowed, as are a few simple headers. Listing them does no harm.'],
      ],
    },
  },
};

export default specs;
