import { valid } from 'semver';
import { area, check, color, date, escapeXml, linesOf, num, pos, select, text, type Specs } from './engine';
import { hexToRgb } from '../utils/color';
import { anyColour } from './design';

const XMLNS = 'http://www.w3.org/2000/svg';

/* ---- SVG colours --------------------------------------------------------- */

const PROPS = 'fill|stroke|stop-color|flood-color|lighting-color|color';
const ATTR = new RegExp(`(?<![\\w-])(${PROPS})(\\s*=\\s*)(["'])(.*?)\\3`, 'gis');
const DECL = new RegExp(`(?<![\\w-])(${PROPS})(\\s*:\\s*)([^;{}"']+)`, 'gi');
const STYLE_ATTR = /(?<![\w-])style(\s*=\s*)(["'])(.*?)\2/gis;
/** Values that are not a colour of their own, so they stay as they are. */
const KEEP = /^(none|currentcolor|inherit|initial|unset|transparent|context-fill|context-stroke)$|^url\(|^var\(/i;

/** A colour as lower-case #rrggbb, or null when the value is not a plain colour. */
const hexOf = (v: string): string | null => {
  const t = v.trim();
  if (!t || t.length > 80 || KEEP.test(t)) return null;
  try {
    const h = anyColour(t);
    return /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : null;
  } catch {
    return null;
  }
};

/** Calls `swap` for every colour in attributes, style attributes and <style> blocks; a string it returns replaces the value. */
function recolour(svg: string, swap: (hex: string) => string | null): string {
  const value = (v: string) => {
    const m = /^(\s*)(.*?)(\s*(?:!important)?\s*)$/is.exec(v);
    const hex = m && hexOf(m[2]);
    const to = hex ? swap(hex) : null;
    return m && to ? m[1] + to + m[3] : v;
  };
  const css = (c: string) => c.replace(DECL, (_, p: string, sep: string, v: string) => p + sep + value(v));
  return svg
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, a: string, c: string, b: string) => a + css(c) + b)
    .replace(/<[a-z][^<>]*>/gi, (tag) =>
      tag.replace(STYLE_ATTR, (_, eq: string, q: string, c: string) => `style${eq}${q}${css(c)}${q}`).replace(ATTR, (_, p: string, eq: string, q: string, v: string) => p + eq + q + value(v) + q),
    );
}

/* ---- Small pictures ------------------------------------------------------ */

const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const graphemes = (t: string) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t), (x) => x.segment);
const hexField = (v: string) => {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim())) throw new Error('Write each colour as a hex code, such as #1e293b.');
  return v.trim().toLowerCase();
};
const back = (kind: string, fill: string) =>
  kind === 'circle' ? `<circle cx="50" cy="50" r="50" fill="${fill}"/>` : kind === 'round' ? `<rect width="100" height="100" rx="20" fill="${fill}"/>` : kind === 'square' ? `<rect width="100" height="100" fill="${fill}"/>` : '';

/** WCAG relative luminance of #rrggbb. */
const luminance = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  const [x, y, z] = [r, g, b].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};
// Each is dark enough for white text at 4.5:1.
const AVATAR = ['#b91c1c', '#c2410c', '#a16207', '#4d7c0f', '#15803d', '#0f766e', '#0e7490', '#1d4ed8', '#4338ca', '#7e22ce', '#be185d', '#475569'];
/** FNV-1a, 32 bits, over UTF-16 code units. */
const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

// Words inside the generated page: they stay in the page's own language.
const PAGE_SKIP = 'Skip to content';
const PAGE_NOSCRIPT = 'This page needs JavaScript to work.';

const CHANGES: [key: string, heading: string][] = [['a', 'Added'], ['c', 'Changed'], ['dp', 'Deprecated'], ['r', 'Removed'], ['f', 'Fixed'], ['sec', 'Security']];
const CHANGELOG_HEAD = '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\nThe format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),\nand this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).\n\n';

/** Root settings a symbol's shapes inherit; everything else on an icon's <svg> is dropped. */
const SYMBOL_KEEPS = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule'];

const specs: Specs = {
  'svg-color-changer': {
    fields: [
      area('s', 'SVG', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">\n  <circle cx="12" cy="12" r="10" fill="#0a7" />\n  <path d="M7 12l3 3 7-7" fill="none" stroke="#FFFFFF" stroke-width="2" />\n  <circle cx="19" cy="5" r="3" style="fill: #00AA77; stroke: white" />\n</svg>', { rows: 8 }),
      text('f', 'Colour to replace', '', { optional: true, placeholder: '#00aa77', hint: 'Leave empty to replace every colour.' }),
      select('m', 'Replace with', [['current', 'currentColor (follows the text)'], ['colour', 'A colour']]),
      color('t', 'New colour', '#2563eb', { when: (raw) => raw.m === 'colour' }),
    ],
    lead: false,
    run: ({ s }) => {
      const at = s.s.search(/<svg\b/i);
      if (at < 0) throw new Error('No <svg> element found. Paste the whole SVG, starting with <svg.');
      const src = s.s.slice(at).replace(LONE, '\ufffd');
      const found = new Map<string, number>();
      recolour(src, (hex) => {
        found.set(hex, (found.get(hex) ?? 0) + 1);
        return null;
      });
      if (!found.size) throw new Error('No colours found. This SVG sets no fill, stroke or stop-color, so add fill="#000" to its first tag and try again.');
      const from = s.f.trim() ? hexOf(s.f) : null;
      if (s.f.trim() && !from) throw new Error('Write the colour to replace as a hex code, rgb() or a CSS name, or leave it empty.');
      if (from && !found.has(from)) throw new Error(`The colour ${from} is not in this SVG. It uses ${[...found.keys()].slice(0, 12).join(', ')}.`);
      const to = s.m === 'colour' ? hexField(s.t) : 'currentColor';
      let done = 0;
      const out = recolour(src, (hex) => {
        if (from && hex !== from) return null;
        done++;
        return to;
      });
      return {
        rows: [['Colours found', found.size], ['Values replaced', done]],
        swatches: [...found].slice(0, 60).map(([hex, n]) => ({ hex, label: `${hex} × ${n}` })),
        text: out,
        textLabel: 'SVG',
        file: 'icon.svg',
        svg: /^<svg\b[^>]*\sxmlns\s*=/i.test(out) ? out : out.replace(/^<svg\b/i, (m) => `${m} xmlns="${XMLNS}"`),
        note: s.m === 'colour' ? 'Values such as none and url(#…) were left alone.' : 'currentColor takes the text colour of the page around an inline SVG. In this preview, and in any <img>, it shows as black.',
      };
    },
    about: {
      seo: 'SVG Color Changer: Recolour or currentColor',
      intro: 'An SVG colour changer that lists every fill and stroke colour in an icon and swaps one or all of them for a new colour or currentColor.',
      notes: [
        'Colours are read from fill, stroke, stop-color, flood-color, lighting-color and color, both as attributes and inside style attributes and <style> blocks.',
        'Colours are compared by value, so #F00, #ff0000, red and rgb(255, 0, 0) count as one colour.',
        'The values none, transparent, inherit, currentColor and url(#…) are never changed, so gradients and cut-outs keep working.',
        'Shapes with no fill at all are drawn black by default. They hold no colour to replace, so give them a fill first.',
      ],
      faq: [
        ['What does currentColor do?', 'It makes the shape take the CSS color of the element around it. An inline icon then matches the text beside it, and changes with hover and dark mode.'],
        ['Why is my icon still black on the page?', 'currentColor only works for inline SVG. An SVG loaded with <img> or as a background is a separate document, so it cannot see the page colour.'],
        ['Does it change gradients?', 'Yes. The stop-color of each gradient stop is listed and replaced like any other colour. The url(#…) reference that points to the gradient stays.'],
      ],
    },
  },

  'emoji-favicon-generator': {
    fields: [
      text('e', 'Emoji or letters', '🚀'),
      select('b', 'Background', [['none', 'None'], ['circle', 'Circle'], ['round', 'Rounded square'], ['square', 'Square']]),
      color('bg', 'Background colour', '#1e293b', { when: (raw) => raw.b !== 'none' }),
      color('c', 'Text colour', '#ffffff'),
    ],
    lead: 'Link tag',
    run: ({ s }) => {
      const t = s.e.trim().replace(LONE, '\ufffd');
      const n = graphemes(t).length;
      if (!n) throw new Error('Type one emoji, or one or two letters.');
      if (n > 2) throw new Error('That is too long for an icon. Use one emoji, or one or two letters.');
      const plain = s.b === 'none';
      const size = plain ? (n === 1 ? 90 : 52) : n === 1 ? 62 : 44;
      const svg = `<svg xmlns="${XMLNS}" viewBox="0 0 100 100">${plain ? '' : back(s.b, hexField(s.bg))}<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="${size}" fill="${hexField(s.c)}">${escapeXml(t)}</text></svg>`;
      // The text is escaped, so every double quote left is an attribute's. & is escaped for the HTML attribute the URL sits in.
      const url = `data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[%#<>"&{}|\\^`\u0000-\u001f\u{7f}-\u{10ffff}]/gu, (c) => encodeURIComponent(c))}`;
      return {
        rows: [['Link tag', `<link rel="icon" href="${url}">`], ['Length', `${url.length.toLocaleString('en')} characters`]],
        text: svg,
        textLabel: 'favicon.svg',
        file: 'favicon.svg',
        svg,
        note: 'Safari does not show SVG favicons. Keep a favicon.ico or a PNG icon as well for it.',
      };
    },
    about: {
      seo: 'Emoji Favicon Generator (SVG Link Tag)',
      intro: 'An emoji favicon generator that turns an emoji or a letter into an SVG icon and a one-line link tag you can paste into any HTML page.',
      notes: [
        'The link tag holds the whole icon as a data URL, so there is no file to upload. Paste it inside <head>.',
        'The URL is percent-encoded, so the emoji, #, < and > survive being pasted into HTML.',
        'An emoji is drawn by the visitor’s own system font, so it looks a little different on Windows, Android and Apple devices.',
        'The text colour applies to letters. Emoji keep their own colours.',
      ],
      faq: [
        ['Does it work in every browser?', 'Chrome, Edge and Firefox show SVG favicons. Safari does not, so add a favicon.ico or a PNG icon after this line as a fallback.'],
        ['Can I use the SVG as a file?', 'Yes. Save the SVG text as favicon.svg and link it with <link rel="icon" href="/favicon.svg" type="image/svg+xml">.'],
        ['Why is my emoji cut off?', 'Some emoji are wider than others. Choose a background shape, which draws the emoji smaller with room around it.'],
      ],
    },
  },

  'initials-avatar-generator': {
    fields: [
      text('n', 'Name', 'Asha Kumar'),
      select('s', 'Shape', [['circle', 'Circle'], ['round', 'Rounded square'], ['square', 'Square']]),
      check('a', 'Choose the colour from the name', true),
      color('bg', 'Background colour', '#2563eb', { when: (raw) => !raw.a }),
      pos('z', 'Size in pixels', 128, { int: true, max: 2048 }),
    ],
    lead: 'Initials',
    run: ({ s, b, n }) => {
      const name = s.n.trim().replace(LONE, '\ufffd').replace(/\s+/g, ' ');
      // A word's first letter or digit; a word of symbols only gives its first character.
      const first = (w: string) => (/[\p{L}\p{N}]/u.exec(w)?.[0] ?? Array.from(w)[0] ?? '').toUpperCase();
      const words = name.split(' ').filter(Boolean);
      if (!words.length) throw new Error('Type a name.');
      const initials = first(words[0]) + (words.length > 1 ? first(words[words.length - 1]) : '');
      const bg = b.a ? AVATAR[fnv(name.toLowerCase()) % AVATAR.length] : hexField(s.bg);
      const fill = bg.length === 4 ? `#${[...bg.slice(1)].map((c) => c + c).join('')}` : bg;
      // Black wins where its contrast with the background is higher than white's.
      const ink = luminance(fill) > 0.179 ? '#111111' : '#ffffff';
      const svg = `<svg xmlns="${XMLNS}" width="${n.z}" height="${n.z}" viewBox="0 0 100 100" role="img" aria-label="${escapeXml(name)}">${back(s.s, fill)}<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="600" font-size="${Array.from(initials).length > 1 ? 40 : 48}" fill="${ink}">${escapeXml(initials)}</text></svg>`;
      return { rows: [['Initials', initials], ['Background', fill], ['Text colour', ink]], swatches: [{ hex: fill, label: fill }], text: svg, textLabel: 'SVG', file: 'avatar.svg', svg };
    },
    about: {
      seo: 'Initials Avatar Generator (SVG)',
      intro: 'An initials avatar generator that makes an SVG profile picture from a name, with a colour that stays the same for the same name.',
      notes: [
        'The initials are the first letter of the first word and of the last word. A single word gives one letter.',
        'The colour is picked from twelve by a hash of the name in lower case, so Asha Kumar and asha kumar always get the same one.',
        'The text is white or near black, whichever has the higher contrast with the background by the WCAG formula.',
        'Names in any script work. Letters without capitals, such as Chinese or Arabic ones, are kept as written.',
      ],
      faq: [
        ['Will the same name always get the same colour?', 'Yes. The colour comes only from the letters of the name, so it is the same on every device and every visit.'],
        ['Can I choose my own colour?', 'Yes. Untick the box and pick a background. The text colour still changes to stay readable.'],
        ['How do I use the SVG?', 'Save it as a file and use it as an image, or paste the markup straight into your HTML. It scales to any size without blur.'],
      ],
    },
  },

  'git-branch-name-generator': {
    fields: [
      select('t', 'Type', ['feature', 'fix', 'hotfix', 'chore', 'docs', 'refactor', 'release']),
      text('k', 'Ticket', 'ABC-123', { optional: true, hint: 'Optional. Its capitals are kept.' }),
      text('n', 'Title', 'Add login page (OAuth)'),
      select('p', 'Separator after the type', ['/', '-']),
      num('m', 'Longest name', 60, { int: true, min: 10, max: 200 }),
    ],
    run: ({ s, n }) => {
      const plain = (v: string) => v.normalize('NFKD').replace(/\p{M}/gu, '');
      const ticket = plain(s.k).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const slug = plain(s.n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!slug && !ticket) throw new Error('Type a title with at least one letter from a to z or one digit.');
      const type = /^(feature|fix|hotfix|chore|docs|refactor|release)$/.test(s.t) ? s.t : 'feature';
      const head = type + (s.p === '-' ? '-' : '/') + ticket;
      const room = n.m - head.length - (ticket ? 1 : 0);
      if (slug && room < 1) throw new Error('The type and ticket alone reach the longest name. Raise the limit or shorten the ticket.');
      let tail = slug;
      if (tail.length > room) {
        // Cut at the last whole word that fits; one long word is cut where the limit falls.
        const cut = tail.slice(0, room + 1).lastIndexOf('-');
        tail = tail.slice(0, cut > 0 ? cut : room).replace(/-$/, '');
      }
      const name = head + (ticket && tail ? '-' : '') + tail;
      return { rows: [['Branch name', name], ['Length', `${name.length} characters`]], text: `git switch -c ${name}`, textLabel: 'Command', note: tail.length < slug.length ? 'The title was cut at a word to fit the longest name.' : undefined };
    },
    about: {
      seo: 'Git Branch Name Generator',
      intro: 'A Git branch name generator that turns a ticket and a title into a tidy, valid branch name with the git switch command to create it.',
      notes: [
        'The title is put in lower case, accents are removed, and everything other than a to z and 0 to 9 becomes a hyphen.',
        'Hyphens never repeat and never start or end the name. A long title is cut at a whole word.',
        'The result uses only letters, digits, hyphens and one slash, so it meets every Git rule for branch names: no spaces, no two dots, no ~ ^ : ? * [ or backslash, and no .lock ending.',
        'Titles written only in a script other than Latin leave nothing to keep, so type a short English title for them.',
      ],
      faq: [
        ['Why is the ticket kept in capitals?', 'Jira, Linear and GitHub link a branch to its ticket by the exact key, such as ABC-123, so it is left as written.'],
        ['Should I use a slash or a hyphen?', 'A slash groups branches into folders in most Git tools, as in feature/…. Use a hyphen if a tool of yours cannot handle slashes.'],
        ['What does git switch -c do?', 'It creates the branch and moves to it. On Git older than 2.23, use git checkout -b with the same name.'],
      ],
    },
  },

  'html-boilerplate-generator': {
    fields: [
      text('t', 'Title', 'My page'),
      text('d', 'Description', 'A short description of this page.', { optional: true }),
      text('l', 'Language', 'en', { hint: 'A code such as en, en-GB or pt-BR.' }),
      select('c', 'Colour scheme', [['both', 'Light and dark'], ['light', 'Light'], ['dark', 'Dark']]),
      check('v', 'Viewport meta', true),
      check('css', 'Stylesheet link', true),
      select('js', 'Script', [['module', 'Module'], ['defer', 'Deferred'], ['none', 'None']]),
      check('og', 'Open Graph tags'),
      check('ico', 'Favicon link', true),
      check('man', 'Web manifest link'),
      check('skip', 'Skip link and main landmark', true),
      check('ns', 'Noscript notice'),
    ],
    lead: false,
    run: ({ s, b }) => {
      const lang = s.l.trim();
      if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) throw new Error('Write the language as a code such as en, en-GB or pt-BR.');
      const title = escapeXml(s.t.trim().replace(LONE, '\ufffd'));
      const desc = escapeXml(s.d.trim().replace(LONE, '\ufffd'));
      const head = [
        '<meta charset="utf-8">',
        b.v && '<meta name="viewport" content="width=device-width, initial-scale=1">',
        `<title>${title}</title>`,
        desc && `<meta name="description" content="${desc}">`,
        `<meta name="color-scheme" content="${s.c === 'light' ? 'light' : s.c === 'dark' ? 'dark' : 'light dark'}">`,
        b.og && `<meta property="og:title" content="${title}">`,
        b.og && desc && `<meta property="og:description" content="${desc}">`,
        b.og && '<meta property="og:type" content="website">',
        b.ico && '<link rel="icon" href="/favicon.ico" sizes="32x32">',
        b.man && '<link rel="manifest" href="/manifest.webmanifest">',
        b.css && '<link rel="stylesheet" href="styles.css">',
        s.js === 'module' && '<script type="module" src="main.js"></script>',
        s.js === 'defer' && '<script src="main.js" defer></script>',
      ];
      const body = [...(b.skip ? [`<a href="#main">${PAGE_SKIP}</a>`, '<main id="main">', `  <h1>${title}</h1>`, '</main>'] : [`<h1>${title}</h1>`]), b.ns && `<noscript>${PAGE_NOSCRIPT}</noscript>`];
      const inner = (list: (string | false)[]) => list.filter(Boolean).map((l) => `  ${l}`);
      const lines = ['<!doctype html>', `<html lang="${lang}">`, '<head>', ...inner(head), '</head>', '<body>', ...inner(body), '</body>', '</html>'];
      return { rows: [['Lines', lines.length]], text: lines.join('\n'), textLabel: 'HTML', file: 'index.html' };
    },
    about: {
      seo: 'HTML Boilerplate Generator (HTML5 Template)',
      intro: 'An HTML boilerplate generator that builds a clean, valid HTML5 starter page with the meta tags, links and landmarks you tick.',
      notes: [
        'The page starts with the doctype, the language and the character set, which every HTML page needs.',
        'The title and description are escaped, so characters such as &, < and quotes cannot break the markup.',
        'The colour scheme tag tells the browser which themes the page supports, so form controls and scrollbars match before any CSS loads.',
        'File names such as styles.css, main.js and /favicon.ico are placeholders. Change them to match your project.',
      ],
      faq: [
        ['Why is there a skip link?', 'It lets keyboard and screen reader users jump past the header to the main content. Style it to show only when focused.'],
        ['Module or deferred script?', 'Both run after the page is parsed. A module script can use import and runs in strict mode, so choose it for new code.'],
        ['Do I still need the viewport tag?', 'Yes. Without it, phones draw the page at desktop width and shrink it.'],
      ],
    },
  },

  'changelog-generator': {
    fields: [
      text('v', 'Version', '1.2.0'),
      date('d', 'Date', new Date().toISOString().slice(0, 10), { optional: true }),
      area('a', 'Added', 'Dark mode for the dashboard\nExport to CSV', { rows: 3, optional: true }),
      area('c', 'Changed', '', { rows: 3, optional: true }),
      area('dp', 'Deprecated', '', { rows: 2, optional: true }),
      area('r', 'Removed', '', { rows: 2, optional: true }),
      area('f', 'Fixed', 'Crash when the list is empty', { rows: 3, optional: true }),
      area('sec', 'Security', '', { rows: 2, optional: true }),
      text('repo', 'Repository address', 'https://github.com/acme/widget', { optional: true, hint: 'Optional. Adds the compare link.' }),
      text('prev', 'Previous version', '1.1.0', { optional: true }),
      check('h', 'Include the file header for a new changelog'),
    ],
    lead: false,
    run: ({ s, b }) => {
      const version = valid(s.v.trim().replace(/^v/i, ''));
      if (!version) throw new Error('Write the version as three numbers, such as 1.2.0.');
      const prev = s.prev.trim() ? valid(s.prev.trim().replace(/^v/i, '')) : '';
      if (prev === null) throw new Error('Write the previous version as three numbers, such as 1.1.0, or leave it empty.');
      const repo = s.repo.trim().replace(/(\.git)?\/*$/, '');
      if (repo && !/^https?:\/\/[^\s<>"]+$/i.test(repo)) throw new Error('Write the repository address in full, such as https://github.com/acme/widget.');
      const day = /^\d{4}-\d{2}-\d{2}$/.test(s.d) ? s.d : new Date().toISOString().slice(0, 10);
      let count = 0;
      const parts = [`## [${version}] - ${day}`];
      for (const [k, heading] of CHANGES) {
        const items = linesOf(s[k] ?? '').map((l) => l.replace(LONE, '\ufffd').trim().replace(/^[-*+]\s+/, '')).filter(Boolean);
        if (!items.length) continue;
        count += items.length;
        parts.push(`### ${heading}`, items.map((l) => `- ${l}`).join('\n'));
      }
      if (!count) throw new Error('Add at least one change, one per line, under Added, Changed, Fixed or another heading.');
      if (repo) parts.push(`[${version}]: ${repo}/${prev ? `compare/v${prev}...v${version}` : `releases/tag/v${version}`}`);
      return { rows: [['Version', version], ['Changes', count]], text: (b.h ? CHANGELOG_HEAD : '') + parts.join('\n\n'), textLabel: 'Markdown', file: 'CHANGELOG.md' };
    },
    about: {
      seo: 'Changelog Generator (Keep a Changelog)',
      intro: 'A changelog generator that writes a release entry in the Keep a Changelog 1.1.0 form, with dated version, sections and a compare link.',
      notes: [
        'Write one change per line. A leading hyphen or star is removed, and each line becomes a list item.',
        'Sections come in the order Added, Changed, Deprecated, Removed, Fixed, Security. Empty ones are left out.',
        'The version must be a valid Semantic Versioning number. The date is written as year, month, day.',
        'The compare link assumes your tags are named with a v, such as v1.2.0. Change the link if yours are not.',
      ],
      faq: [
        ['Where does the entry go?', 'Paste it at the top of CHANGELOG.md, below the header and above the last release. Put the link line with the other links at the bottom.'],
        ['What is Keep a Changelog?', 'It is a widely used convention for changelogs written for people: newest release first, one section for each kind of change, and a date for each version.'],
        ['What if this is the first release?', 'Leave the previous version empty. The link then points to the release tag, since there is nothing to compare with.'],
      ],
    },
  },

  'svg-sprite-generator': {
    fields: [area('s', 'SVG icons', '--- check\n<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">\n  <path d="M5 12l5 5L20 7"/>\n</svg>\n--- close\n<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">\n  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor"/>\n</svg>', { rows: 12, hint: 'Put a line such as --- name before each icon to name it.' })],
    lead: false,
    run: ({ s }) => {
      const src = s.s.replace(LONE, '\ufffd').replace(/<!--[\s\S]*?-->/g, '');
      const attr = (tag: string, n: string) => new RegExp(`(?<![\\w:-])${n}\\s*=\\s*(["'])(.*?)\\1`, 'is').exec(tag)?.[2];
      const used = new Set<string>();
      const symbols: string[] = [];
      let from = 0;
      // ponytail: an <svg> nested inside another ends the outer one early; split such icons by hand.
      for (const m of src.matchAll(/(<svg\b[^>]*>)([\s\S]*?)<\/svg\s*>/gi)) {
        const [, root, inner] = m;
        const named = [...src.slice(from, m.index).matchAll(/^[ \t]*---+[ \t]*(.+?)[ \t]*$/gm)].pop()?.[1];
        from = m.index + m[0].length;
        let id = (named ?? attr(root, 'id') ?? '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '');
        if (!id) id = `icon-${symbols.length + 1}`;
        if (/^[\d.-]/.test(id)) id = `icon-${id}`;
        const base = id;
        for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
        used.add(id);
        const [w, h] = [attr(root, 'width'), attr(root, 'height')].map((v) => (v && /^\s*\d*\.?\d+\s*(px)?\s*$/i.test(v) ? parseFloat(v) : NaN));
        const box = attr(root, 'viewBox')?.trim().replace(/[\s,]+/g, ' ') || (w > 0 && h > 0 ? `0 0 ${w} ${h}` : '');
        const kept = SYMBOL_KEEPS.map((n) => [n, attr(root, n)]).filter(([, v]) => v !== undefined && !/["<>]/.test(v ?? ''));
        symbols.push(`  <symbol id="${id}"${box ? ` viewBox="${escapeXml(box)}"` : ''}${kept.map(([n, v]) => ` ${n}="${v}"`).join('')}>${inner.replace(/\sxmlns\s*=\s*(["'])http:\/\/www\.w3\.org\/2000\/svg\1/g, '').trim()}</symbol>`);
        if (symbols.length > 500) throw new Error('That is more than 500 icons. Make the sprite in smaller parts.');
      }
      if (!symbols.length) throw new Error('No <svg> element found. Paste one or more whole SVG icons, each from <svg to </svg>.');
      return {
        rows: [['Icons', symbols.length]],
        text: `<svg xmlns="${XMLNS}" style="display:none">\n${symbols.join('\n')}\n</svg>`,
        textLabel: 'Sprite',
        file: 'sprite.svg',
        table: { head: ['Icon', 'Use it'], rows: [...used].map((id) => [id, `<svg><use href="#${id}"/></svg>`]) },
      };
    },
    about: {
      seo: 'SVG Sprite Generator (Symbol and Use)',
      intro: 'An SVG sprite generator that joins several icons into one hidden SVG of symbols and gives the use snippet that shows each icon.',
      notes: [
        'Each icon becomes a <symbol> with its own id and viewBox. An icon with only a width and height gets a viewBox made from them.',
        'The size, class and xmlns of each icon are dropped. Its fill and stroke settings move to the symbol, so line icons still draw as lines.',
        'Names come from the --- name line before an icon, then from its id, then from its place in the list. Repeated names get a number.',
        'Ids inside the icons, such as gradients, are not renamed. Make sure two icons do not share one.',
      ],
      faq: [
        ['How do I use the sprite?', 'Paste the sprite once near the top of <body>. Then put the use snippet wherever the icon should appear, and size it with CSS.'],
        ['Can I keep the sprite in a separate file?', 'Yes. Save it as sprite.svg without the style attribute and point to it with <use href="sprite.svg#name"/>. The file must come from the same site.'],
        ['How do I change the icon colour?', 'Use currentColor for fill or stroke in the icons. Each one then takes the CSS color of the element it is used in.'],
      ],
    },
  },
};

export default specs;
