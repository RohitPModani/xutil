// Expected values: worked by hand; avatar colours from FNV-1a (32-bit) of the lower-case name, modulo 12.
const href = (o) => /href="(data:image\/svg\+xml,[^"]*)">$/.exec(o.rows[0][1])[1];
export default {
  'svg-color-changer': [
    [{}, { 'Colours found': 2, 'Values replaced': 4, text: /fill="currentColor" \/>\n.*fill="none" stroke="currentColor".*\n.*style="fill: currentColor; stroke: currentColor"/ }],
    [{ f: 'rgb(0, 170, 119)', m: 'colour', t: '#ff0000' }, (o) => o.rows[1][1] === 2 && o.text.includes('r="10" fill="#ff0000"') && o.text.includes('style="fill: #ff0000; stroke: white"') && o.text.includes('fill="none" stroke="#FFFFFF"')],
    [
      { s: '<svg><linearGradient id="g"><stop stop-color="red"/></linearGradient><rect fill="url(#g)" stroke="none"/><style>.a{fill:#F00 !important}</style></svg>', f: '#f00', m: 'colour', t: '#0000ff' },
      { 'Colours found': 1, 'Values replaced': 2, text: '<svg><linearGradient id="g"><stop stop-color="#0000ff"/></linearGradient><rect fill="url(#g)" stroke="none"/><style>.a{fill:#0000ff !important}</style></svg>' },
    ],
    [{ f: 'blue' }, { error: /not in this SVG/ }],
    [{ s: '<p>hi</p>' }, { error: /No <svg> element/ }],
    [{ s: '<svg><path d="M0 0"/></svg>' }, { error: /No colours found/ }],
  ],
  'emoji-favicon-generator': [
    [{}, { 'Link tag': `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext x='50' y='50' dy='.35em' text-anchor='middle' font-family='system-ui, sans-serif' font-weight='700' font-size='90' fill='%23ffffff'%3E%F0%9F%9A%80%3C/text%3E%3C/svg%3E">` }],
    [{ e: 'A&', b: 'circle' }, (o) => decodeURIComponent(href(o)) === `data:image/svg+xml,${o.text.replace(/"/g, "'")}` && href(o).includes('%26amp;') && !/[&<>#]/.test(href(o)) && o.text.includes('<circle cx="50" cy="50" r="50" fill="#1e293b"/>') && o.text.includes('font-size="44" fill="#ffffff">A&amp;</text>')],
    [{ e: '👨‍👩‍👧' }, { svg: /font-size="90"/ }],
    [{ e: 'abc' }, { error: /too long for an icon/ }],
  ],
  'initials-avatar-generator': [
    [{}, { Initials: 'AK', Background: '#a16207', 'Text colour': '#ffffff', svg: /<circle cx="50" cy="50" r="50" fill="#a16207"\/>/ }],
    [{ n: 'ASHA   KUMAR' }, { Initials: 'AK', Background: '#a16207' }],
    [{ n: 'cher' }, { Initials: 'C', Background: '#c2410c' }],
    [{ n: '王 小明' }, { Initials: '王小', Background: '#1d4ed8' }],
    [{ n: 'Mary Jane Watson', a: false, bg: '#ffee00', s: 'round', z: 64 }, { Initials: 'MW', 'Text colour': '#111111', svg: /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="64" height="64" viewBox="0 0 100 100" role="img" aria-label="Mary Jane Watson"><rect width="100" height="100" rx="20" fill="#ffee00"\/>/ }],
  ],
  'git-branch-name-generator': [
    [{}, { 'Branch name': 'feature/ABC-123-add-login-page-oauth', text: 'git switch -c feature/ABC-123-add-login-page-oauth' }],
    [{ t: 'fix', k: '', n: '  Crème brûlée: déjà vu?? ', p: '-' }, { 'Branch name': 'fix-creme-brulee-deja-vu' }],
    [{ k: '', n: 'Add a very long title that keeps going and going', m: 30 }, { 'Branch name': 'feature/add-a-very-long-title' }],
    [{ k: 'abc 12', n: 'x..y~^:?*[\\ .lock' }, { 'Branch name': 'feature/abc-12-x-y-lock' }],
    [{ k: '', n: '日本語' }, { error: /at least one letter/ }],
    [{ m: 10 }, { error: /Raise the limit/ }],
  ],
  'html-boilerplate-generator': [
    [{}, { Lines: 19, text: '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>My page</title>\n  <meta name="description" content="A short description of this page.">\n  <meta name="color-scheme" content="light dark">\n  <link rel="icon" href="/favicon.ico" sizes="32x32">\n  <link rel="stylesheet" href="styles.css">\n  <script type="module" src="main.js"></script>\n</head>\n<body>\n  <a href="#main">Skip to content</a>\n  <main id="main">\n    <h1>My page</h1>\n  </main>\n</body>\n</html>' }],
    [
      { t: 'Tom & "Ann" <b>', d: '', l: 'pt-BR', c: 'dark', v: false, css: false, js: 'defer', og: true, ico: false, man: true, skip: false, ns: true },
      { text: '<!doctype html>\n<html lang="pt-BR">\n<head>\n  <meta charset="utf-8">\n  <title>Tom &amp; &quot;Ann&quot; &lt;b&gt;</title>\n  <meta name="color-scheme" content="dark">\n  <meta property="og:title" content="Tom &amp; &quot;Ann&quot; &lt;b&gt;">\n  <meta property="og:type" content="website">\n  <link rel="manifest" href="/manifest.webmanifest">\n  <script src="main.js" defer></script>\n</head>\n<body>\n  <h1>Tom &amp; &quot;Ann&quot; &lt;b&gt;</h1>\n  <noscript>This page needs JavaScript to work.</noscript>\n</body>\n</html>' },
    ],
    [{ l: 'english!' }, { error: /Write the language as a code/ }],
  ],
  'changelog-generator': [
    [{ d: '2024-03-01' }, { Version: '1.2.0', Changes: 3, text: '## [1.2.0] - 2024-03-01\n\n### Added\n\n- Dark mode for the dashboard\n- Export to CSV\n\n### Fixed\n\n- Crash when the list is empty\n\n[1.2.0]: https://github.com/acme/widget/compare/v1.1.0...v1.2.0' }],
    [
      { v: 'v2.0.0-rc.1', d: '2025-01-15', a: '', f: '', r: '- Old API\n* Legacy login', sec: 'Patched XSS', repo: '', prev: '', h: true },
      { text: '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\nThe format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),\nand this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).\n\n## [2.0.0-rc.1] - 2025-01-15\n\n### Removed\n\n- Old API\n- Legacy login\n\n### Security\n\n- Patched XSS' },
    ],
    [{ d: '2024-03-01', prev: '', repo: 'https://github.com/acme/widget.git/' }, { text: /\n\n\[1\.2\.0\]: https:\/\/github\.com\/acme\/widget\/releases\/tag\/v1\.2\.0$/ }],
    [{ v: '1.2' }, { error: /version as three numbers/ }],
    [{ a: '', f: '' }, { error: /at least one change/ }],
  ],
  'svg-sprite-generator': [
    [{}, { Icons: 2, text: '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n  <symbol id="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12l5 5L20 7"/></symbol>\n  <symbol id="close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor"/></symbol>\n</svg>' }],
    [
      { s: '<svg id="star" width="16px" height="20"><g xmlns="http://www.w3.org/2000/svg"><rect/></g></svg><svg id="star"><circle/></svg><svg data-id="x"><path/></svg>' },
      (o) => o.text === '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n  <symbol id="star" viewBox="0 0 16 20"><g><rect/></g></symbol>\n  <symbol id="star-2"><circle/></symbol>\n  <symbol id="icon-3"><path/></symbol>\n</svg>' && o.table.rows[1][1] === '<svg><use href="#star-2"/></svg>',
    ],
    [{ s: 'hello' }, { error: /No <svg> element/ }],
  ],
};
