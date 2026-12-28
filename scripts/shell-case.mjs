// What scripts/browser-check.mjs --shell does inside the page, once per screen
// width: the search box, saved and recent tools, menus, theme and filters.
export default async function shell(width) {
  const out = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, ok, ms = 8000) => {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      try {
        if (ok()) return true;
      } catch {
        // Not there yet.
      }
      await wait(15);
    }
    out.push(`never: ${what}`);
    return false;
  };
  const one = (q) => document.querySelector(q);
  const all = (q) => [...document.querySelectorAll(q)];
  const label = (b) => b.getAttribute('aria-label') ?? '';
  const h1 = () => one('main h1')?.textContent.trim();
  const box = () => one('dialog[open] input[role=combobox]') ?? one('main input[role=combobox]');
  const put = (e, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
    e.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const type = (v) => {
    box().focus();
    put(box(), v);
  };
  const key = (k, on = box() ?? document.body, o = {}) => on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  const go = (path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  };
  const home = async () => {
    go('/');
    await until('home', () => /free tools/.test(h1()));
  };
  const first = () => one('[role=option]')?.querySelector('span span')?.textContent;
  const filled = (v) => all('main input').some((i) => i.value === v);
  // The built page shows its text before the app has started.
  await until('the search box', () => box());
  await home();

  // An answer, then the tool it belongs to, filled in.
  type('20% off 85');
  await until('the answer 68', () => one('main [role=status] .text-2xl')?.textContent === '68');
  if (first() !== 'Discount Calculator') out.push(`20% off 85 puts first ${first()}`);
  key('Enter');
  await until('the discount calculator, filled in', () => h1() === 'Discount Calculator' && filled('85') && filled('20'));

  // The same tool again with other numbers starts afresh.
  key('k', document.body, { metaKey: true });
  await until('the dialog by ⌘K', () => one('dialog[open]'));
  type('30% off 200');
  await until('the answer 140', () => one('dialog[open] .text-2xl')?.textContent === '140');
  key('Enter');
  await until('the new numbers', () => !one('dialog[open]') && filled('200') && filled('30'));

  // Text pasted into the box arrives in the tool.
  key('/', document.body);
  await until('the dialog by /', () => one('dialog[open]'));
  type('{"a":[1,2]}');
  await until('JSON first', () => /JSON Formatter/.test(first()));
  key('Enter');
  await until('the pasted JSON', () => /JSON Formatter/.test(h1()) && one('main textarea').value === '{"a":[1,2]}');
  key('/', one('main textarea'));
  await wait(60);
  if (one('dialog[open]')) out.push('/ in a text box opens the dialog');

  // A saved tool shows on the home page and on the page of saved ones.
  const star = () => all('main button').find((b) => /^Saved?$/.test(b.textContent.trim()) && b.hasAttribute('aria-pressed'));
  if (star().getAttribute('aria-pressed') === 'true') star().click();
  await wait(40);
  star().click();
  await until('the star', () => JSON.parse(localStorage.getItem('favouriteTools')).length === 1);
  await home();
  await until('saved and recent on the home page', () => /JSON Formatter/.test(one('#starred').closest('section').innerText) && /Discount/.test(one('#recent').closest('section').innerText));
  go('/saved');
  await until('the saved tool on its page', () => h1() === 'Saved tools' && /JSON Formatter[\s\S]*Recently used[\s\S]*Discount/.test(one('main').innerText));
  await home();

  // A file dropped on the home page lists the tools for it, and the one picked opens with it inside.
  const drop = (...files) => {
    const d = new DataTransfer();
    for (const [name, text, type] of files) d.items.add(new File([text], name, { type }));
    one('main').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d }));
  };
  const link = (name) => all('main section a').find((a) => a.textContent.trim().startsWith(name));
  const boxes = () => all('main textarea').map((e) => e.value);
  type('loan');
  await until('a search under way', () => all('[role=option]').length);
  drop(['one.json', '{"a":1}', 'application/json']);
  await until('tools for a JSON file', () => /one\.json/.test(one('#fitting').textContent) && link('JSON Formatter') && link('Hash Generator') && !link('Merge PDF') && !one('#popular'));
  link('JSON Formatter').click();
  await until('the file in the formatter', () => /^JSON Formatter/.test(h1()) && boxes()[0] === '{"a":1}' && /one\.json/.test(one('main').innerText));
  history.back();
  await until('the file still there on the way back', () => /one\.json/.test(one('#fitting').textContent));
  type('json formatter');
  await until('the formatter in a search', () => /^JSON Formatter/.test(one('[role=option]')?.textContent ?? ''));
  one('[role=option]').click();
  await until('the file in a tool found by search', () => /^JSON Formatter/.test(h1()) && boxes()[0] === '{"a":1}');
  history.back();
  await until('the file kept after a search', () => one('#fitting'));
  link('JSON Minifier').click();
  await until('its text in a tool without a file box', () => h1() === 'JSON Minifier' && boxes()[0] === '{"a":1}');
  history.back();
  await until('the list again', () => one('#fitting'));
  drop(['two.json', '{"a":2}', 'application/json']);
  await until('tools for two files', () => link('JSON Diff') && !link('JSON Formatter'));
  link('JSON Diff').click();
  await until('one file on each side', () => boxes().join() === '{"a":1},{"a":2}');
  await home();
  await until('the usual home page', () => one('#popular') || one('#fitting'));
  if (one('#fitting')) one('main button[aria-label="Remove file"]').click();
  await until('an empty home page', () => one('#popular'));

  // Arrows move, Escape empties, and a dead end offers a way on.
  type('timer');
  await until('several timers', () => all('[role=option]').length > 3);
  key('ArrowDown');
  await wait(60);
  const at = all('[role=option]').findIndex((o) => o.getAttribute('aria-selected') === 'true');
  if (at !== 1) out.push(`ArrowDown selects ${at}`);
  if (document.getElementById(box().getAttribute('aria-activedescendant')) !== all('[role=option]')[1]) out.push('aria-activedescendant points elsewhere');
  key('Escape');
  await until('an empty box', () => box().value === '' && one('#popular'));
  type('zzzzqqq');
  await until('the empty state', () => /Nothing matches/.test(one('main').innerText));
  all('main button').find((b) => /ask for a new tool/.test(b.textContent)).click();
  await until('the request form', () => one('dialog[open]'));
  one('dialog[open]').close();
  await wait(60);
  type('');

  // Menus or the bottom bar, theme, filter, old and unknown addresses.
  if (width < 1000) {
    all('nav[aria-label=Main] a').find((a) => a.textContent === 'Browse').click();
    await until('the Browse page', () => /^All .* tools$/.test(h1()));
    one('nav[aria-label=Main] button').click();
    await until('the dialog from the bottom bar', () => one('dialog[open]'));
    one('dialog[open]').close();
    await wait(60);
    all('main a').find((a) => /^Maths/.test(a.textContent)).click();
  } else {
    const button = (id) => one(`[popovertarget=menu-${id}]`);
    const open = () => all(':popover-open').map((p) => p.id).join();
    button('media').click();
    button('study').click();
    await until('one menu at a time', () => open() === 'menu-study');
    if (one('#menu-study').getBoundingClientRect().bottom > innerHeight) out.push('the menu runs off the screen');
    all('#menu-study a').find((a) => /^Maths/.test(a.textContent)).click();
    await until('the menu to close', () => open() === '');
  }
  await until('the maths page', () => /Maths/.test(h1()) && !one('dialog[open]'));
  const dark = () => document.documentElement.classList.contains('dark');
  const was = dark();
  all('button').find((b) => /Switch to/.test(label(b)) && b.offsetParent).click();
  await wait(40);
  if (dark() === was) out.push('the theme does not change');
  put(one('main input[type=search]'), 'matrix');
  await until('matrix tools', () => /^\d+ tools$/.test(one('main [role=status]').textContent) && /Matrix Inverse/.test(one('main').innerText));
  if (width > 1000 && !one('[popovertarget=menu-study]').hasAttribute('aria-current')) out.push('the section is not marked');
  go('/maths-calculators#statistics');
  go('/loan-calculator');
  await until('its neighbours beside or under a tool', () => h1() === 'Loan Calculator' && one('.tool-rail [aria-current=page]').textContent === 'Loan Calculator' && /Mortgage/.test(one('.tool-rail').innerText));
  if (one('.spec-answer').getBoundingClientRect().bottom > innerHeight) out.push('the answer is below the fold');
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  go('/jwt');
  await until('the old address leads on', () => location.pathname === '/jwt-decoder' && h1() === 'JWT Decoder');
  go('/no-such-tool');
  await until('page not found', () => /does not exist/.test(h1()));
  await home();
  return out;
}
