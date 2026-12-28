import { area, check, date, escapeXml, fix, linesOf, num, percent, select, text, type Cell, type FieldDef, type Out, type Specs } from './engine';
import { parseXml } from './data';

const wide = (s: string) => {
  // Advance widths of Arial at 1 px, in thousandths: enough to tell where a search result is cut.
  let w = 0;
  for (const c of s) w += /[ijl'|.,:;!]/.test(c) ? 250 : /[ft\s()[\]/\\I-]/.test(c) ? 285 : /[rJ"]/.test(c) ? 340 : /[mM]/.test(c) ? 833 : /[wW@%]/.test(c) ? 860 : /[A-HK-Z&OQG]/.test(c) ? 690 : /[^\u0000-\u024f]/.test(c) ? 1000 : 545;
  return w / 1000;
};
export const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
export const link = (s: string, what = 'address'): string => {
  const t = s.trim();
  let u: URL;
  try { u = new URL(t); } catch { throw new Error(`Enter the full ${what}, such as https://example.com/page.`); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error(`Enter the full ${what}, such as https://example.com/page.`);
  return u.href;
};
const urls = (s: string, max = 50_000) => {
  const v = linesOf(s).map((l) => l.trim()).filter(Boolean);
  if (v.length > max) throw new Error(`Enter at most ${max.toLocaleString('en')} addresses.`);
  return v.map((x, i) => { try { return link(x); } catch { throw new Error(`Line ${i + 1} is not a full address: ${x.slice(0, 60)}. Start with https://.`); } });
};
export const opt = <T>(k: string, v: T | '' | null | undefined): Record<string, T> => (v === '' || v === null || v === undefined || Number.isNaN(v) ? {} : { [k]: v } as Record<string, T>);
/** `<` is escaped so that no text can close the script element. */
export const ld = (o: object): Out => {
  const j = JSON.stringify({ '@context': 'https://schema.org', ...o }, null, 2).replace(/</g, '\\u003c');
  return { text: `<script type="application/ld+json">\n${j}\n</script>`, textLabel: 'JSON-LD', file: 'schema.html' };
};
const pairs = (s: string, q: string): [string, string][] => {
  const v = s.split(/\n\s*\n/).map((b) => linesOf(b.trim())).filter((b) => b[0]?.trim());
  return v.map((b) => { if (b.length < 2) throw new Error(`“${b[0].slice(0, 40)}” has no ${q}. Write it on the next line, with an empty line between the pairs.`); return [clean(b[0]), b.slice(1).join('\n').trim()]; });
};
export const iso = (s: string, what: string) => { const t = s.trim(); if (t && !/^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:\d\d)?)?$/.test(t)) throw new Error(`Write the ${what} like 2026-03-31T19:00.`); if (t && Number.isNaN(Date.parse(t.slice(0, 10)))) throw new Error(`The ${what} is not a real date.`); return t; };
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');
/** Lines of calendars and contacts may hold 75 bytes; the rest goes on, indented. */
const fold = (l: string) => { const out: string[] = []; let [cur, n] = ['', 0]; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); [cur, n] = ['', 0]; } cur += c; n += b; } return [...out, cur].join('\r\n '); };
const phone = (s: string) => { const t = s.replace(/[\s().\-/]/g, '').replace(/^00/, '+'); if (!/^\+?\d{3,15}$/.test(t)) throw new Error('Enter a phone number with its country code, such as +44 20 7946 0958.'); return t; };
const enc = encodeURIComponent;
const safe = (s: string) => s.replace(/[\ud800-\udfff]/gu, '');
const STOP = new Set('a an and are as at be but by for from has have he her his i if in into is it its not of on or our she so than that the their them then there these they this to was we were what when which who will with you your can do does had how all also any been more no one out up us would about just like may my only over some such'.split(' '));
const TRACK = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|igshid|igsh|li_fat_id|mc_cid|mc_eid|_hsenc|_hsmi|hsCtaTracking|mkt_tok|vero_id|oly_enc_id|oly_anon_id|_openstat|wickedid|rb_clickid|s_cid|cmpid|epik|srsltid|_gl|_ga|ref_src|ref_url|si|spm|scm|trk|trkCampaign|ck_subscriber_id|_branch_match_id|_kx)$/i;
const day: FieldDef = date('d', 'Published', '2026-01-15');

const specs: Specs = {
  'serp-preview': {
    fields: [text('t', 'Title', 'Mortgage Calculator: Monthly Payment and Interest | XUtil'), text('u', 'Address', 'https://xutil.in/mortgage-calculator'), area('d', 'Description', 'Work out your monthly mortgage payment, the interest over the whole term and what extra payments save, with a full payment plan. Runs in your browser.', { rows: 3 }), select('w', 'Device', [['d', 'Computer'], ['m', 'Phone']])],
    run: ({ s }) => {
      const [t, d] = [clean(s.t), clean(s.d)];
      const u = new URL(link(s.u));
      const [size, room] = s.w === 'd' ? [20, 580] : [18, 1.9 * 340];
      const [tw, dw] = [wide(t) * size, wide(d) * 14];
      const max = s.w === 'd' ? 920 : 680;
      const cut = (x: string, px: number, w: number) => { if (wide(x) * px <= w) return x; let r = ''; for (const c of x) { if ((wide(r + c) + 0.9) * px > w) break; r += c; } return `${r.replace(/\s+\S*$/, '')} …`; };
      const wrap = (x: string, px: number, w: number) => { const l = ['']; for (const p of x.split(' ')) { const n = l[l.length - 1]; if (n && wide(`${n} ${p}`) * px > w) l.push(p); else l[l.length - 1] = n ? `${n} ${p}` : p; } return l; };
      const W = s.w === 'd' ? 640 : 380;
      const tl = wrap(cut(t, size, room), size, W - 32);
      const dl = wrap(cut(d, 14, max), 14, W - 32);
      const path = [u.hostname, ...u.pathname.split('/').filter(Boolean)].join(' › ');
      let y = 40;
      const L = (x: string, px: number, f: string) => { const r = `<text x="16" y="${y}" font-size="${px}" fill="${f}">${escapeXml(x)}</text>`; y += px * 1.35; return r; };
      const body = L(cut(path, 13, W - 32), 13, '#4d5156') + (y += 8, '') + tl.map((x) => L(x, size, '#1a0dab')).join('') + (y += 2, '') + dl.map((x) => L(x, 14, '#4d5156')).join('');
      const verdict = (px: number, m: number, n: number) => `${[...(n ? t : d)].length} characters, about ${Math.round(px)} of ${Math.round(m)} px${px > m ? ', will be cut' : ''}`;
      return { rows: [['Title', verdict(tw, room, 1)], ['Description', verdict(dw, max, 0)]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Math.round(y + 6)}" width="${W}" height="${Math.round(y + 6)}" font-family="Arial, sans-serif"><rect width="${W}" height="${Math.round(y + 6)}" fill="#fff"/>${body}</svg>`, note: tw < 200 ? 'The title is short. There is room to say more.' : undefined };
    },
    about: {
      seo: 'SERP Preview: Google Title and Description Check',
      intro: 'A SERP preview that shows how your page may look in Google, on a computer or phone, and whether title and description are too long, measured in pixels.',
      notes: ['Google cuts by width, not by letters: “W” takes four times the room of “i”.', 'Aim for up to 580 px in the title and 920 px in the description on computers.', 'Google often writes its own title or description if it finds another one fits the search better.'],
      example: 'A title of 57 characters\nAbout 510 px, fits',
      faq: [['Does the description help me rank?', 'Not directly, but a good one gets more clicks.'], ['Should the brand be in the title?', 'At the end, if there is room. Google adds the site name above the result anyway.'], ['Is the preview exact?', 'The widths are close estimates. Google changes its layout now and then.']],
    },
  },
  'faq-schema-generator': {
    fields: [area('q', 'Questions and answers', 'Do you deliver on Sundays?\nYes, between 9 and 14.\n\nCan I return a bike?\nWithin 30 days, with the receipt.', { rows: 8, hint: 'Question, answer on the next line, then an empty line.' })],
    run: ({ s }) => ld({ '@type': 'FAQPage', mainEntity: pairs(s.q, 'answer').map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }),
    about: {
      seo: 'FAQ Schema Generator (FAQPage JSON-LD)',
      intro: 'An FAQ schema generator that turns plain questions and answers into FAQPage JSON-LD, escaped and ready to paste into the head or body of your page.',
      notes: ['The same questions and answers must be visible on the page.', 'Google now shows FAQ results mainly for well-known health and government sites. Other search engines and assistants still read the data.', 'Answers may contain simple HTML such as links.'],
      example: 'Two questions\nA FAQPage with two entries',
      faq: [['Where do I put the code?', 'Anywhere in the HTML of the page it describes, once.'], ['How do I test it?', 'With Google’s Rich Results Test or the validator of schema.org.'], ['Can I use it for user questions?', 'No. For pages where visitors answer, use QAPage.']],
    },
  },
  'breadcrumb-schema-generator': {
    fields: [area('b', 'Path: name and address', 'Home, https://example.com/\nBikes, https://example.com/bikes\nCity bikes', { rows: 5, hint: 'From the home page down. The last one needs no address.' })],
    run: ({ s }) => {
      const list = linesOf(s.b).filter((l) => l.trim()).map((l) => { const m = /^(.*?)[\s,;|]+(https?:\/\/\S+)\s*$/.exec(l); return m ? { name: clean(m[1]), item: link(m[2]) } : { name: clean(l), item: '' }; });
      if (list.length < 2) throw new Error('A path needs at least two steps.');
      const bad = list.findIndex((x, i) => !x.item && i < list.length - 1);
      if (bad >= 0) throw new Error(`Line ${bad + 1} needs an address. Only the last one may go without.`);
      return ld({ '@type': 'BreadcrumbList', itemListElement: list.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, ...opt('item', x.item) })) });
    },
    about: {
      seo: 'Breadcrumb Schema Generator (JSON-LD)',
      intro: 'A breadcrumb schema generator that writes BreadcrumbList JSON-LD from a simple list, so that search results show the path of your page.',
      notes: ['Write one step per line, from the home page to the current page.', 'The page itself comes last and may go without an address.', 'Show the same path on the page as well.'],
      example: 'Home, Bikes, City bikes\nThree list items with positions 1 to 3',
      faq: [['Do breadcrumbs help with SEO?', 'They make results on computers clearer and help search engines understand how your site is built.'], ['May a page have two paths?', 'Yes, add one BreadcrumbList for each.'], ['Must the path match the address?', 'No. It should follow how visitors get there.']],
    },
  },
  'article-schema-generator': {
    fields: [select('k', 'Kind', [['Article', 'Article'], ['BlogPosting', 'Blog post'], ['NewsArticle', 'News']]), text('t', 'Headline', 'How to choose a city bike'), text('u', 'Address', 'https://example.com/city-bike'), text('i', 'Image address', 'https://example.com/bike.jpg', { optional: true }), text('a', 'Author', 'Asha Kumar'), text('l', 'Page about the author', '', { optional: true }), text('p', 'Publisher', 'Example Bikes', { optional: true }), day, date('m', 'Changed', '', { optional: true })],
    run: ({ s }) => {
      if (s.m && s.m < s.d) throw new Error('The change cannot be earlier than the publication.');
      return ld({ '@type': s.k, headline: clean(s.t), ...opt('image', s.i.trim() && [link(s.i, 'image address')]), author: { '@type': 'Person', name: clean(s.a), ...opt('url', s.l.trim() && link(s.l)) }, ...(s.p.trim() ? { publisher: { '@type': 'Organization', name: clean(s.p) } } : {}), datePublished: s.d, dateModified: s.m || s.d, mainEntityOfPage: link(s.u) });
    },
    about: {
      seo: 'Article Schema Generator: Blog and News',
      intro: 'An article schema generator for blog posts, news and guides that writes JSON-LD with headline, author, dates and image as Google recommends it.',
      notes: ['Nothing is strictly required, but image, author and dates make a richer result likely.', 'Link the author to a page that says who they are.', 'Pictures should be at least 1,200 px wide.'],
      example: 'How to choose a city bike\nAn Article with author and dates',
      faq: [['Article or BlogPosting?', 'It makes no difference to Google. Choose what fits.'], ['Must the date have a time?', 'It may. Then add the time zone, such as 2026-01-15T08:00:00+01:00.'], ['Does this improve my ranking?', 'Not by itself. It helps search engines show title, picture and date correctly.']],
    },
  },
  'product-schema-generator': {
    fields: [text('n', 'Product', 'City Bike 3'), text('d', 'Description', 'A steel bike with three gears.', { optional: true }), text('i', 'Image address', 'https://example.com/bike.jpg', { optional: true }), text('b', 'Brand', 'Example', { optional: true }), text('g', 'GTIN or SKU', '', { optional: true }), text('u', 'Address of the offer', 'https://example.com/city-bike-3', { optional: true }), num('p', 'Price', 499, { min: 0, max: 1e12 }), text('c', 'Currency', 'EUR'), select('a', 'Stock', [['InStock', 'In stock'], ['OutOfStock', 'Out of stock'], ['PreOrder', 'Pre-order'], ['BackOrder', 'Back order'], ['Discontinued', 'Discontinued']]), num('r', 'Average rating', '', { min: 1, max: 5, optional: true }), num('k', 'Number of ratings', '', { min: 1, max: 1e9, int: true, optional: true })],
    run: ({ n, s }) => {
      const cur = s.c.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(cur)) throw new Error('Write the currency with three letters, such as EUR or INR.');
      if (Number.isNaN(n.r) !== Number.isNaN(n.k)) throw new Error('Enter both the average rating and the number of ratings, or neither.');
      const g = s.g.replace(/[\s-]/g, '');
      return ld({ '@type': 'Product', name: clean(s.n), ...opt('description', clean(s.d)), ...opt('image', s.i.trim() && link(s.i, 'image address')), ...(s.b.trim() ? { brand: { '@type': 'Brand', name: clean(s.b) } } : {}), ...(g ? (/^(\d{8}|\d{12,14})$/.test(g) ? { gtin: g } : { sku: s.g.trim() }) : {}), ...(Number.isNaN(n.r) ? {} : { aggregateRating: { '@type': 'AggregateRating', ratingValue: n.r, reviewCount: n.k } }), offers: { '@type': 'Offer', ...opt('url', s.u.trim() && link(s.u)), price: n.p.toFixed(2), priceCurrency: cur, availability: `https://schema.org/${s.a}` } });
    },
    about: {
      seo: 'Product Schema Generator with Price and Stars',
      intro: 'A product schema generator that writes JSON-LD with price, currency, stock, brand and rating, so that search results can show price and stars.',
      notes: ['Price, stock and rating must match what the page shows.', 'Ratings must come from real customers. Made-up ones break Google’s rules and often the law.', 'A number with 8, 12, 13 or 14 digits is taken as GTIN, anything else as SKU.'],
      example: 'City Bike 3, 499 EUR\nA Product with one Offer',
      faq: [['Why do no stars appear?', 'Google decides case by case. It can take weeks, and new shops wait longer.'], ['What about sizes and colours?', 'Use ProductGroup with a Product for each variant.'], ['Can I use it on a category page?', 'No, only on the page of a single product.']],
    },
  },
  'local-business-schema-generator': {
    fields: [text('k', 'Kind', 'BicycleStore', { hint: 'A schema.org type such as Restaurant, Dentist or Store.' }), text('n', 'Name', 'Example Bikes'), text('u', 'Website', 'https://example.com/'), text('t', 'Phone', '+44 113 496 0000', { optional: true }), text('a', 'Street', '12 Mill Lane'), text('c', 'Town', 'Leeds'), text('z', 'Postcode', 'LS1 4AP', { optional: true }), text('l', 'Country (two letters)', 'GB'), text('g', 'Coordinates', '', { optional: true, hint: '53.7997, -1.5492' }), area('h', 'Opening hours', 'Mo-Fr 09:00-18:00\nSa 10:00-16:00', { rows: 4, optional: true })],
    run: ({ s }) => {
      const kind = s.k.trim();
      if (!/^[A-Z][A-Za-z]{2,40}$/.test(kind)) throw new Error('Write the kind like Restaurant, Dentist or LocalBusiness.');
      const cc = s.l.trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(cc)) throw new Error('Write the country with two letters, such as GB or IN.');
      const D = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
      const F = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const hours = linesOf(s.h).filter((l) => l.trim()).map((l) => {
        const m = /^((?:mo|tu|we|th|fr|sa|su)[a-z]*(?:\s*[-–,]\s*(?:mo|tu|we|th|fr|sa|su)[a-z]*)*)\s+([01]?\d|2[0-4]):([0-5]\d)\s*[-–]\s*([01]?\d|2[0-4]):([0-5]\d)$/i.exec(l.trim());
        if (!m) throw new Error(`Write “${l.trim().slice(0, 30)}” like Mo-Fr 09:00-18:00.`);
        const at = (x: string) => D.findIndex((d) => d.toLowerCase() === x.trim().slice(0, 2).toLowerCase());
        const days = new Set<number>();
        m[1].split(',').forEach((p) => { const [a, b] = p.split(/[-–]/).map(at); for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (b === undefined || i === b) break; } });
        return { '@type': 'OpeningHoursSpecification', dayOfWeek: [...days].map((d) => F[d]), opens: `${m[2].padStart(2, '0')}:${m[3]}`, closes: `${m[4].padStart(2, '0')}:${m[5]}` };
      });
      const g = s.g.trim() ? s.g.split(/[,\s]+/).filter(Boolean).map(Number) : null;
      if (g && (g.length !== 2 || !(Math.abs(g[0]) <= 90) || !(Math.abs(g[1]) <= 180))) throw new Error('Write the coordinates like 53.7997, -1.5492.');
      return ld({ '@type': kind, name: clean(s.n), url: link(s.u), ...opt('telephone', s.t.trim() && phone(s.t)), address: { '@type': 'PostalAddress', streetAddress: clean(s.a), addressLocality: clean(s.c), ...opt('postalCode', clean(s.z)), addressCountry: cc }, ...(g ? { geo: { '@type': 'GeoCoordinates', latitude: g[0], longitude: g[1] } } : {}), ...(hours.length ? { openingHoursSpecification: hours } : {}) });
    },
    about: {
      seo: 'Local Business Schema Generator (JSON-LD)',
      intro: 'A local business schema generator for shops, restaurants and offices, with address, phone, coordinates and opening hours written the way people do.',
      notes: ['Name, address and phone should be the same as in your Google Business Profile.', 'Choose the most exact kind: Dentist rather than LocalBusiness.', 'For a lunch break write two lines for the same days.'],
      example: 'Mo-Fr 09:00-18:00\nMonday to Friday, opens 09:00',
      faq: [['Where do I find all kinds?', 'On schema.org/LocalBusiness, under “More specific types”.'], ['I have several branches. What now?', 'Give each its own page with its own data.'], ['Does this replace the Google Business Profile?', 'No. The profile is what puts you on the map. This backs it up.']],
    },
  },
  'event-schema-generator': {
    fields: [text('n', 'Event', 'Bike repair evening'), text('b', 'Begins', '2026-05-12T19:00'), text('e', 'Ends', '2026-05-12T21:00', { optional: true }), select('m', 'Held', [['o', 'At a place'], ['v', 'Online']]), text('p', 'Place', 'Town Hall', { when: (r) => r.m === 'o' }), text('a', 'Address', '1 Market Square, Leeds, GB', { when: (r) => r.m === 'o' }), text('v', 'Link to join', 'https://example.com/live', { when: (r) => r.m === 'v' }), text('d', 'Description', '', { optional: true }), num('c', 'Price', 0, { min: 0, max: 1e9 }), text('w', 'Currency', 'GBP'), text('u', 'Tickets', '', { optional: true }), select('s', 'Status', [['EventScheduled', 'As planned'], ['EventPostponed', 'Postponed'], ['EventCancelled', 'Cancelled']])],
    run: ({ n, s }) => {
      const [b, e] = [iso(s.b, 'start'), iso(s.e, 'end')];
      if (e && e < b) throw new Error('The event cannot end before it begins.');
      const cur = s.w.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(cur)) throw new Error('Write the currency with three letters, such as GBP.');
      return ld({ '@type': 'Event', name: clean(s.n), startDate: b, ...opt('endDate', e), eventStatus: `https://schema.org/${s.s}`, eventAttendanceMode: `https://schema.org/${s.m === 'o' ? 'Offline' : 'Online'}EventAttendanceMode`, location: s.m === 'o' ? { '@type': 'Place', name: clean(s.p), address: clean(s.a) } : { '@type': 'VirtualLocation', url: link(s.v, 'link') }, ...opt('description', clean(s.d)), offers: { '@type': 'Offer', price: n.c, priceCurrency: cur, availability: 'https://schema.org/InStock', ...opt('url', s.u.trim() && link(s.u)) } });
    },
    about: {
      seo: 'Event Schema Generator for Google Events',
      intro: 'An event schema generator that writes JSON-LD for concerts, courses and online events, with time, place, price and status for Google’s event search.',
      notes: ['Name, start and place are required by Google. The rest makes the entry better.', 'Without a time zone, Google takes the local time of the place.', 'If an event is cancelled, keep the date and change the status.'],
      example: '12 May 2026, 19:00, Town Hall\nAn Event with a free Offer',
      faq: [['How do I mark a weekly course?', 'Write one Event for each date.'], ['Does a price of 0 mean free?', 'Yes.'], ['How do I let people add it to their calendar?', 'Offer an .ics file from the calendar event generator.']],
    },
  },
  'organization-schema-generator': {
    fields: [text('n', 'Name', 'Example Bikes'), text('u', 'Website', 'https://example.com/'), text('l', 'Logo address', 'https://example.com/logo.png', { optional: true }), text('d', 'Description', '', { optional: true }), text('e', 'Email', '', { optional: true }), text('t', 'Phone', '', { optional: true }), area('s', 'Profiles elsewhere, one per line', 'https://www.linkedin.com/company/example\nhttps://www.instagram.com/example', { rows: 4, optional: true })],
    run: ({ s }) => {
      if (s.e.trim() && !/^\S+@\S+\.\S+$/.test(s.e.trim())) throw new Error('Check the email address.');
      const p = urls(s.s, 100);
      return ld({ '@type': 'Organization', name: clean(s.n), url: link(s.u), ...opt('logo', s.l.trim() && link(s.l, 'logo address')), ...opt('description', clean(s.d)), ...opt('email', s.e.trim()), ...opt('telephone', s.t.trim() && phone(s.t)), ...(p.length ? { sameAs: p } : {}) });
    },
    about: {
      seo: 'Organization Schema Generator (JSON-LD)',
      intro: 'An organization schema generator that tells search engines and AI assistants who is behind a website, with logo, contact and profiles on other sites.',
      notes: ['Put it on the home page only, once.', 'The logo should be at least 112 by 112 px and also work on white.', 'List only profiles that belong to you. They connect the site with what is known about you elsewhere.'],
      example: 'Example Bikes with two profiles\nAn Organization with sameAs',
      faq: [['Organization or LocalBusiness?', 'LocalBusiness, if customers visit you or you serve a town. Otherwise Organization.'], ['Will I get a knowledge panel?', 'It helps, but Google needs to find you in other places too, such as Wikidata.'], ['Can a person use it?', 'Use the type Person for that.']],
    },
  },
  'sitemap-generator': {
    fields: [area('u', 'Addresses, one per line', 'https://example.com/\nhttps://example.com/about\nhttps://example.com/blog?page=2&sort=new', { rows: 7 }), date('d', 'Last changed', '', { optional: true, hint: 'The same for all. Leave blank if you do not know.' })],
    run: ({ s }) => {
      const all = urls(s.u);
      const v = [...new Set(all)];
      const hosts = new Set(v.map((x) => new URL(x).host));
      return { rows: [['Pages', v.length], ...((all.length > v.length ? [['Repeats removed', all.length - v.length]] : []) as [string, Cell][])], text: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${v.map((x) => `  <url>\n    <loc>${escapeXml(x)}</loc>${s.d ? `\n    <lastmod>${s.d}</lastmod>` : ''}\n  </url>`).join('\n')}\n</urlset>`, textLabel: 'sitemap.xml', file: 'sitemap.xml', note: hosts.size > 1 ? `These addresses belong to ${hosts.size} hosts. A sitemap may list only pages of its own host.` : undefined };
    },
    about: {
      seo: 'XML Sitemap Generator from a List of URLs',
      intro: 'An XML sitemap generator that turns a list of addresses into a valid sitemap.xml, escaped, without repeats and with an optional date of change.',
      notes: ['It does not visit your site. Paste the addresses from your CMS or a crawler.', 'A sitemap may hold 50,000 addresses and 50 MB.', 'Priority and changefreq are left out, because Google ignores them.'],
      example: 'Three addresses\nA urlset with three entries',
      faq: [['Where do I put the file?', 'At the top level, such as example.com/sitemap.xml, and name it in robots.txt with “Sitemap:”.'], ['Do I need a sitemap?', 'Small, well-linked sites get by without. It helps large and new ones.'], ['Which pages belong in it?', 'Only those that should be found: no redirects, no noindex, no copies.']],
    },
  },
  'sitemap-url-extractor': {
    fields: [area('x', 'sitemap.xml', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://example.com/</loc><lastmod>2026-01-02</lastmod></url>\n  <url><loc>https://example.com/about</loc></url>\n</urlset>')],
    run: ({ s }) => {
      const r = parseXml(s.x);
      const root = r.name.replace(/^.*:/, '');
      if (!['urlset', 'sitemapindex'].includes(root)) throw new Error(`This is not a sitemap. It starts with <${r.name.slice(0, 30)}>.`);
      const get = (n: typeof r, k: string) => { const x = n.kids.find((q) => typeof q !== 'string' && q.name.replace(/^.*:/, '') === k); return x && typeof x !== 'string' ? x.kids.filter((q) => typeof q === 'string').join('').trim() : ''; };
      const v = r.kids.filter((k): k is typeof r => typeof k !== 'string').map((n) => [get(n, 'loc'), get(n, 'lastmod')]).filter(([l]) => l);
      if (!v.length) throw new Error('There are no addresses in this sitemap.');
      const twice = v.length - new Set(v.map(([l]) => l)).size;
      return { rows: [['Kind', root === 'urlset' ? 'Pages' : 'List of sitemaps'], ['Addresses', v.length], ['With a date', v.filter(([, d]) => d).length], ...((twice ? [['Repeats', twice]] : []) as [string, Cell][])], text: v.map(([l]) => l).join('\n'), textLabel: 'Addresses', file: 'urls.txt', table: { caption: 'With dates', head: ['Address', 'Last changed'], rows: v }, note: v.length > 50_000 ? 'A sitemap may hold at most 50,000 addresses. Split it.' : undefined };
    },
    about: {
      seo: 'Sitemap URL Extractor: XML Sitemap to List',
      intro: 'A sitemap URL extractor that reads a sitemap.xml and gives you a plain list of all addresses, with dates, repeats and a table to download as CSV.',
      notes: ['Open the sitemap in your browser, show its source, and paste all of it here.', 'A sitemap index lists other sitemaps. Paste those one after another.', 'The file is only read. No address is visited.'],
      example: 'A sitemap with two pages\nTwo addresses, one with a date',
      faq: [['Why can it not fetch the sitemap for me?', 'Browsers do not let one site read another, and this page sends nothing out.'], ['What can I do with the list?', 'Check redirects, plan a move to a new domain, or compare it with a crawl.'], ['My file ends in .gz. What now?', 'Unpack it first. Most systems do that with a double click.']],
    },
  },
  'hreflang-generator': {
    fields: [area('l', 'Language and address, one per line', 'en, https://example.com/\nde, https://example.com/de/\npt-BR, https://example.com/br/', { rows: 6 }), text('x', 'For everyone else (x-default)', 'https://example.com/', { optional: true }), select('f', 'Write as', [['html', 'HTML'], ['xml', 'Sitemap'], ['http', 'HTTP header']])],
    run: ({ s }) => {
      const list = linesOf(s.l).filter((l) => l.trim()).map((l, i): [string, string] => {
        const m = /^\s*([a-z]{2,3}(?:-[a-z]{4})?(?:-[a-z]{2})?)\s*[,;\s]\s*(\S+)\s*$/i.exec(l);
        if (!m) throw new Error(`Line ${i + 1} must be a language and an address, such as de-AT, https://example.com/at/.`);
        const p = m[1].split('-');
        const code = [p[0].toLowerCase(), ...p.slice(1).map((x) => (x.length === 4 ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toUpperCase()))].join('-');
        if (p.includes('UK') || p.includes('uk') && p.length > 1) throw new Error('The code of the United Kingdom is GB, so write en-GB.');
        return [code, link(m[2])];
      });
      if (!list.length) throw new Error('Enter at least one language.');
      const twice = list.find(([c], i) => list.findIndex(([d]) => d === c) !== i);
      if (twice) throw new Error(`${twice[0]} is listed twice.`);
      const all: [string, string][] = [...list, ...(s.x.trim() ? [['x-default', link(s.x)] as [string, string]] : [])];
      const e = escapeXml;
      const t = s.f === 'html' ? all.map(([c, u]) => `<link rel="alternate" hreflang="${c}" href="${e(u)}">`).join('\n') : s.f === 'http' ? `Link: ${all.map(([c, u]) => `<${u}>; rel="alternate"; hreflang="${c}"`).join(',\n      ')}` : [...new Set(list.map(([, u]) => u))].map((u) => `<url>\n  <loc>${e(u)}</loc>\n${all.map(([c, v]) => `  <xhtml:link rel="alternate" hreflang="${c}" href="${e(v)}"/>`).join('\n')}\n</url>`).join('\n');
      return { rows: [['Languages', list.length]], text: t, textLabel: { html: 'In the head of every version', xml: 'In the sitemap', http: 'HTTP header' }[s.f], note: s.f === 'xml' ? 'Add xmlns:xhtml="http://www.w3.org/1999/xhtml" to the urlset element.' : undefined };
    },
    about: {
      seo: 'Hreflang Tag Generator for HTML and Sitemaps',
      intro: 'An hreflang generator that writes the language links between versions of a page, as HTML tags, sitemap entries or HTTP header, and checks the codes.',
      notes: ['Every version must carry the whole set, including a link to itself.', 'A code is a language, or a language with a country: en, en-GB, pt-BR. A country alone does not work.', 'x-default is for visitors whose language you do not offer.'],
      example: 'en, de and pt-BR\nThree link tags and x-default',
      faq: [['Why does Google ignore my tags?', 'Mostly because the other version does not link back, or an address redirects.'], ['Is en-UK right?', 'No, it must be en-GB. This tool tells you.'], ['Do I need it for one language?', 'No, only if there are several versions of the same page.']],
    },
  },
  'keyword-density-checker': {
    lead: 'Density',
    fields: [area('t', 'Text', 'A city bike is a bike for short rides in town. A good city bike has lights, a rack and mudguards. Choose a bike that fits your height.', { rows: 9 }), text('k', 'Keyword', 'city bike', { optional: true }), check('s', 'Leave out small words', true)],
    run: ({ s, b }) => {
      const w = s.t.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
      if (!w.length) throw new Error('There are no words in the text.');
      const count = (n: number) => { const m = new Map<string, number>(); for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (b.s && (STOP.has(g[0]) || STOP.has(g[n - 1]) || (n === 1 && g[0].length < 2))) continue; const k = g.join(' '); m.set(k, (m.get(k) ?? 0) + 1); } return [...m].filter(([, c]) => n === 1 || c > 1).sort((x, y) => y[1] - x[1]).slice(0, 20).map(([k, c]): Cell[] => [k, n, c, fix((c / w.length) * 100, 2)]); };
      const key = s.k.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
      let hits = 0;
      let first = -1;
      if (key.length) for (let i = 0; i + key.length <= w.length; i++) if (key.every((x, j) => w[i + j] === x)) { hits++; if (first < 0) first = i; }
      return { rows: [['Words', w.length], ['Different words', new Set(w).size], ...((key.length ? [['Keyword found', hits], ['Density', percent((hits / w.length) * 100, 2)], ['First at word', first < 0 ? '–' : first + 1]] : []) as [string, Cell][])], table: { caption: 'Most common words and phrases', head: ['Phrase', 'Words', 'Times', 'Share (%)'], rows: [...count(1), ...count(2), ...count(3)] }, note: key.length && (hits / w.length) * key.length > 0.08 ? 'The keyword appears very often. Read the text aloud: does it still sound natural?' : undefined };
    },
    about: {
      seo: 'Keyword Density Checker: Words and Phrases',
      intro: 'A keyword density checker that counts words and phrases of two and three words in your text, shows how often a keyword appears and where it comes first.',
      notes: ['Density = times the keyword appears ÷ all words.', 'Small words such as “the” and “of” are left out of the list, but counted in the total.', 'There is no ideal density. If a text is natural for people, it is right.'],
      example: 'city bike in 28 words\n2 times, 7.14%',
      faq: [['Which density does Google want?', 'None. Repeating a word too often counts as keyword stuffing and can hurt.'], ['What should I check instead?', 'That the main term is in the title, near the start and in a heading, and that the question of the reader is answered.'], ['Does it work in other languages?', 'Counting does. Small words are only known for English, so untick the box.']],
    },
  },
  'mailto-link-generator': {
    fields: [text('a', 'To', 'hello@example.com'), text('c', 'Cc', '', { optional: true }), text('b', 'Bcc', '', { optional: true }), text('s', 'Subject', 'Question about my order', { optional: true }), area('t', 'Text', '', { rows: 4, optional: true }), text('l', 'Words of the link', 'Write to us', { optional: true })],
    run: ({ s }) => {
      const adr = (x: string, need = false) => { const v = x.split(/[,;\s]+/).filter(Boolean); if (need && !v.length) throw new Error('Enter at least one email address.'); const bad = v.find((y) => !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/.test(y)); if (bad) throw new Error(`“${bad.slice(0, 40)}” is not an email address.`); return v.map((y) => enc(safe(y)).replace(/%40/g, '@').replace(/%2B/g, '+')).join(','); };
      const q = [['cc', adr(s.c)], ['bcc', adr(s.b)], ['subject', enc(safe(clean(s.s)))], ['body', enc(safe(linesOf(s.t).join('\r\n').trim()))]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('&');
      const u = `mailto:${adr(s.a, true)}${q ? `?${q}` : ''}`;
      return { rows: [['Link', u]], text: `<a href="${escapeXml(u)}">${escapeXml(clean(s.l) || s.a.trim())}</a>`, textLabel: 'HTML', note: u.length > 2000 ? 'The link is longer than 2,000 characters, which some email programs cut off. Shorten the text.' : undefined };
    },
    about: {
      seo: 'Mailto Link Generator with Subject and Body',
      intro: 'A mailto link generator that makes an email link with subject, text, cc and bcc, encoded so that umlauts, line breaks and & survive.',
      notes: ['A click opens the visitor’s own email program with everything filled in.', 'Spaces are written as %20, because a + would show up as a plus sign.', 'Several receivers are separated by commas.'],
      example: 'hello@example.com, subject “My order”\nmailto:hello@example.com?subject=My%20order',
      faq: [['Can I attach a file?', 'No, browsers do not allow it for safety.'], ['Will my address get spam?', 'It is readable for collectors. A contact form or a separate address limits that.'], ['Nothing happens on click. Why?', 'No email program is set up on that device. Show the address as text too.']],
    },
  },
  'whatsapp-link-generator': {
    fields: [text('p', 'Phone with country code', '+44 7700 900123'), area('t', 'Message', 'Hello, I have a question about the city bike.', { rows: 4, optional: true }), text('l', 'Words of the link', 'Chat on WhatsApp', { optional: true })],
    run: ({ s }) => {
      const n = phone(s.p);
      const d = n.replace('+', '');
      if (d.startsWith('0')) throw new Error('Start with the country code, such as 44 for the UK or 91 for India, and leave out the first zero.');
      if (d.length < 7) throw new Error('The number is too short. Include the country code.');
      const t = enc(safe(s.t.trim()));
      const u = `https://wa.me/${d}${t ? `?text=${t}` : ''}`;
      return { rows: [['Link', u]], text: `<a href="${u}" target="_blank" rel="noopener">${escapeXml(clean(s.l) || u)}</a>`, textLabel: 'HTML' };
    },
    about: {
      seo: 'WhatsApp Link Generator with Message',
      intro: 'A WhatsApp link generator that makes a wa.me link for your number with a ready message, so customers can write to you without saving a contact.',
      notes: ['The number needs its country code, without + or zeros in front. That is done for you.', 'The message is only filled in. The visitor still has to send it.', 'On computers the link opens WhatsApp Web or the app.'],
      example: '+44 7700 900123\nhttps://wa.me/447700900123',
      faq: [['Do I need WhatsApp Business?', 'No, it works with any number that is on WhatsApp.'], ['Can I link to a group?', 'Not this way. Copy the invitation link in the group itself.'], ['How do I print it?', 'Turn the link into a QR code with the QR code generator.']],
    },
  },
  'web-app-manifest-generator': {
    fields: [text('n', 'Name', 'Example Bikes'), text('s', 'Short name', 'Bikes', { hint: 'Up to 12 characters fit below the icon.' }), text('u', 'Start page', '/'), select('d', 'Shown as', [['standalone', 'App of its own'], ['minimal-ui', 'App with small controls'], ['fullscreen', 'Whole screen'], ['browser', 'Browser tab']]), text('c', 'Theme colour', '#1F6F54'), text('b', 'Background', '#FFFFFF'), text('i', 'Icon path', '/icon-{size}.png', { hint: '{size} becomes 192 and 512.' }), text('t', 'Description', '', { optional: true })],
    run: ({ s }) => {
      for (const c of [s.c, s.b]) if (!/^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(c.trim())) throw new Error('Enter colours such as #1F6F54 or white.');
      const icon = (z: number, m = false) => ({ src: s.i.trim().replace(/\{size\}/g, String(z)), sizes: `${z}x${z}`, type: /\.svg$/i.test(s.i.trim()) ? 'image/svg+xml' : /\.webp$/i.test(s.i.trim()) ? 'image/webp' : 'image/png', ...(m ? { purpose: 'maskable' } : {}) });
      const m = { name: clean(s.n), short_name: clean(s.s), ...opt('description', clean(s.t)), id: s.u.trim(), start_url: s.u.trim(), scope: '/', display: s.d, theme_color: s.c.trim(), background_color: s.b.trim(), icons: [icon(192), icon(512), icon(512, true)] };
      return { text: JSON.stringify(m, null, 2), textLabel: 'manifest.webmanifest', file: 'manifest.webmanifest', table: { caption: 'Put into the head of every page', head: ['Tag'], rows: [['<link rel="manifest" href="/manifest.webmanifest">'], [`<meta name="theme-color" content="${s.c.trim()}">`], [`<link rel="apple-touch-icon" href="${escapeXml(s.i.trim().replace(/\{size\}/g, '192'))}">`]] }, note: [...clean(s.s)].length > 12 ? 'The short name has more than 12 characters and may be cut below the icon.' : undefined };
    },
    about: {
      seo: 'Web App Manifest Generator for PWAs',
      intro: 'A web app manifest generator that writes the file which makes a website installable, with icons, colours and start page, and the tags for the head.',
      notes: ['Browsers offer to install a site with a manifest, icons of 192 and 512 px, and HTTPS.', 'A maskable icon needs free space around the symbol, because Android cuts it into shapes. Better use a separate file for it.', 'The id keeps the app the same if the start page changes later.'],
      example: 'Example Bikes\nA manifest with three icons',
      faq: [['Do I need a service worker?', 'Not for installing any more. You need one to work offline.'], ['Does it work on iPhones?', 'Yes, through Share and “Add to Home Screen”.'], ['How do I make the icons?', 'With the favicon generator or the image resizer.']],
    },
  },
  'security-txt-generator': {
    fields: [text('c', 'Contact', 'mailto:security@example.com', { hint: 'An email or the address of a form.' }), date('e', 'Expires', '2027-01-01'), text('p', 'Policy', '', { optional: true }), text('k', 'Encryption key', '', { optional: true }), text('a', 'Thanks to finders', '', { optional: true }), text('l', 'Languages', 'en', { optional: true }), text('u', 'Address of this file', 'https://example.com/.well-known/security.txt', { optional: true })],
    run: ({ s }) => {
      const c = s.c.trim();
      const to = /^[^\s@:]+@[^\s@]+\.[^\s@]+$/.test(c) ? `mailto:${c}` : /^(mailto:\S+@\S+|tel:\+?[\d-]+|https:\/\/\S+)$/i.test(c) ? c : null;
      if (!to) throw new Error('Enter an email address or an https:// address.');
      const w = (k: string, v: string) => (v.trim() ? [`${k}: ${link(v).replace(/^http:/, 'https:')}`] : []);
      return { text: [`Contact: ${to}`, `Expires: ${s.e}T00:00:00Z`, ...w('Encryption', s.k), ...w('Acknowledgments', s.a), ...w('Policy', s.p), ...(s.l.trim() ? [`Preferred-Languages: ${s.l.split(/[,\s]+/).filter(Boolean).join(', ')}`] : []), ...w('Canonical', s.u)].join('\n'), textLabel: 'security.txt', file: 'security.txt', note: 'Expires should lie less than a year ahead. Set a reminder to renew the file.' };
    },
    about: {
      seo: 'Security.txt Generator (RFC 9116)',
      intro: 'A security.txt generator that writes the file which tells researchers how to report a weakness in your website, following the standard RFC 9116.',
      notes: ['Contact and Expires are required, the rest is up to you.', 'Put the file at /.well-known/security.txt and serve it over HTTPS as plain text.', 'After the expiry date the file counts as out of date.'],
      example: 'security@example.com\nContact: mailto:security@example.com',
      faq: [['Does a small site need it?', 'It costs nothing, and a finder knows whom to tell instead of giving up.'], ['Does it invite attackers?', 'No. It only makes honest reports easier.'], ['Must I pay a reward?', 'No. Say in your policy what people can expect.']],
    },
  },
  'content-security-policy-generator': {
    fields: [text('s', 'Scripts from', "'self'", { hint: "'self' is your own site. Add hosts such as https://cdn.example.com." }), text('c', 'Styles from', "'self'"), text('i', 'Images from', "'self' data:"), text('f', 'Fonts from', "'self'"), text('n', 'Requests to (fetch)', "'self'"), text('v', 'Embedded pages', "'none'"), text('a', 'May be embedded by', "'none'"), check('u', 'Turn http into https', true), check('r', 'Only report, do not block', false), select('o', 'Write as', [['h', 'HTTP header'], ['n', 'nginx'], ['a', 'Apache'], ['m', 'Meta tag']])],
    run: ({ s, b }) => {
      const KEY = /^'(self|none|unsafe-inline|unsafe-eval|unsafe-hashes|strict-dynamic|report-sample|wasm-unsafe-eval|nonce-[\w+/=-]+|sha(256|384|512)-[\w+/=-]+)'$/;
      const src = (v: string, what: string) => {
        const list = v.trim().split(/[\s,]+/).filter(Boolean).map((x) => { const w = /^(self|none|unsafe-inline|unsafe-eval|strict-dynamic)$/i.test(x) ? `'${x.toLowerCase()}'` : x; if (!KEY.test(w) && !/^([a-z][a-z0-9+.-]*:|(\w+:\/\/)?(\*\.)?[\w-]+(\.[\w-]+)*(:(\d+|\*))?(\/[^\s;,'"]*)?|\*)$/i.test(w)) throw new Error(`“${x.slice(0, 40)}” in ${what} is not a source. Write 'self', data: or https://cdn.example.com.`); return w; });
        if (list.length > 1 && list.includes("'none'")) throw new Error(`'none' in ${what} cannot stand beside other sources.`);
        return list.join(' ');
      };
      const d: [string, string][] = [['default-src', "'self'"], ['script-src', src(s.s, 'scripts')], ['style-src', src(s.c, 'styles')], ['img-src', src(s.i, 'images')], ['font-src', src(s.f, 'fonts')], ['connect-src', src(s.n, 'requests')], ['frame-src', src(s.v, 'embedded pages')], ['object-src', "'none'"], ['base-uri', "'self'"], ['form-action', "'self'"], ['frame-ancestors', src(s.a, 'embedding')]];
      const list = d.filter(([k]) => s.o !== 'm' || k !== 'frame-ancestors');
      const p = [...list.map((x) => x.join(' ')), ...(b.u ? ['upgrade-insecure-requests'] : [])].join('; ');
      const h = `Content-Security-Policy${b.r ? '-Report-Only' : ''}`;
      if (s.o === 'm' && b.r) throw new Error('A meta tag cannot only report. Use a header for that.');
      const weak = [["'unsafe-inline'", 'inline scripts, which is how most attacks work'], ["'unsafe-eval'", 'eval'], ['*', 'scripts from anywhere'], ['https:', 'scripts from anywhere'], ['data:', 'scripts in data addresses']].filter(([k]) => d[1][1].split(' ').includes(k)).map(([k, t]) => `${k} allows ${t}.`);
      return { text: { h: `${h}: ${p}`, n: `add_header ${h} "${p}" always;`, a: `Header always set ${h} "${p}"`, m: `<meta http-equiv="${h}" content="${p}">` }[s.o]!, textLabel: 'Policy', table: { caption: 'Line by line', head: ['Rule', 'Sources'], rows: list }, note: weak.length ? `Weak points: ${weak.join(' ')}` : undefined };
    },
    about: {
      seo: 'Content Security Policy (CSP) Generator',
      intro: 'A Content Security Policy generator that writes a strict CSP from simple questions, for nginx, Apache or a meta tag, and warns about weak sources.',
      notes: ['A policy tells the browser where scripts, styles and pictures may come from. Injected code from elsewhere does not run.', 'Start with “only report” and look at the browser console before you block anything.', 'Plugins, foreign base addresses and forms to other sites are closed by default.'],
      example: "Scripts from 'self'\nscript-src 'self'",
      faq: [['My inline script stopped. What now?', 'Move it into a file, or give it a nonce or hash and add that to the script sources.'], ['Why does a meta tag not cover everything?', 'frame-ancestors and reports work only in the HTTP header.'], ['How do I allow Google Analytics?', 'Add https://www.googletagmanager.com to scripts and https://*.google-analytics.com to requests and images.']],
    },
  },
  'cookie-header-generator': {
    fields: [text('n', 'Name', 'session'), text('v', 'Value', 'abc123', { optional: true }), select('a', 'Lasts', [['', 'Until the browser closes'], ['3600', 'One hour'], ['86400', 'One day'], ['2592000', '30 days'], ['31536000', 'One year'], ['0', 'Delete it now']].map(([v, l]): [string, string] => [v || 's', l])), text('p', 'Path', '/'), text('d', 'Domain', '', { optional: true, hint: 'Blank for this host only.' }), select('s', 'SameSite', [['Lax', 'Lax: also when coming by link'], ['Strict', 'Strict: only from your own site'], ['None', 'None: also inside other sites']]), check('c', 'Secure (HTTPS only)', true), check('h', 'HttpOnly (not for scripts)', true)],
    run: ({ s, b }) => {
      const n = s.n.trim();
      if (!/^[\w!#$%&'*+.^`|~-]+$/.test(n)) throw new Error('The name may not contain spaces, commas, semicolons, equals signs or brackets.');
      if (/[;,\s"\\]|[^\x21-\x7e]/.test(s.v)) throw new Error('The value has signs a cookie cannot hold. Encode it first with the URL encoder.');
      if (!/^\/[^;\s]*$/.test(s.p.trim())) throw new Error('The path must start with a slash.');
      const d = s.d.trim();
      if (d && !/^\.?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(d)) throw new Error('Enter a domain such as example.com, without https://.');
      if (s.s === 'None' && !b.c) throw new Error('SameSite=None works only with Secure.');
      if (n.startsWith('__Secure-') && !b.c) throw new Error('Names starting with __Secure- need Secure.');
      if (n.startsWith('__Host-') && (!b.c || d || s.p.trim() !== '/')) throw new Error('Names starting with __Host- need Secure, the path / and no domain.');
      const parts = [`${n}=${s.a === '0' ? '' : s.v}`, `Path=${s.p.trim()}`, ...(d ? [`Domain=${d.replace(/^\./, '')}`] : []), ...(s.a === 's' ? [] : [`Max-Age=${s.a}`]), `SameSite=${s.s}`, ...(b.c ? ['Secure'] : []), ...(b.h ? ['HttpOnly'] : [])];
      const line = parts.join('; ');
      return { rows: [['Size', `${line.length} bytes`]], text: `Set-Cookie: ${line}`, textLabel: 'HTTP header', table: { caption: 'In code', head: ['Where', 'Code'], rows: [...(b.h ? [] : [['JavaScript', `document.cookie = ${JSON.stringify(line)};`]]), ['Express', `res.cookie(${JSON.stringify(n)}, ${JSON.stringify(s.v)}, { path: ${JSON.stringify(s.p.trim())}, ${s.a === 's' ? '' : `maxAge: ${Number(s.a) * 1000}, `}sameSite: '${s.s.toLowerCase()}', secure: ${b.c}, httpOnly: ${b.h} });`]] }, note: !b.h && /sess|token|auth|sid/i.test(n) ? 'This looks like a login cookie. Turn on HttpOnly, so that scripts cannot steal it.' : undefined };
    },
    about: {
      seo: 'Set-Cookie Header Generator: SameSite, Secure',
      intro: 'A cookie header generator that writes a correct Set-Cookie line with lifetime, path, SameSite, Secure and HttpOnly, and catches mistakes browsers punish.',
      notes: ['Max-Age counts seconds. Without it the cookie is gone when the browser closes.', 'Chrome keeps cookies for at most 400 days.', 'Names starting with __Host- tie the cookie to exactly one host, which is the safest form.'],
      example: 'session=abc123\nSet-Cookie: session=abc123; Path=/; SameSite=Lax; Secure; HttpOnly',
      faq: [['Lax or Strict?', 'Lax suits most logins. With Strict, visitors who arrive by a link appear logged out at first.'], ['How large may a cookie be?', '4,096 bytes with name and attributes.'], ['Do I need consent?', 'In the EU not for cookies the site cannot work without, such as a login. For tracking you do.']],
    },
  },
  'cache-control-generator': {
    fields: [select('k', 'What is it?', [['asset', 'File with a hash in its name'], ['page', 'Page or HTML'], ['api', 'Public API answer'], ['private', 'Page of a logged-in user'], ['none', 'Never store it'], ['own', 'Set it myself']]), num('m', 'Fresh in the browser (seconds)', 300, { min: 0, max: 31536000, int: true, when: (r) => r.k === 'own' || r.k === 'api' }), num('c', 'Fresh in the CDN (seconds)', 3600, { min: 0, max: 31536000, int: true, when: (r) => r.k === 'own' || r.k === 'api' }), num('w', 'Serve old while fetching new (seconds)', 60, { min: 0, max: 31536000, int: true, when: (r) => r.k === 'own' || r.k === 'api' })],
    run: ({ n, s }) => {
      const v = { asset: 'public, max-age=31536000, immutable', page: 'public, max-age=0, must-revalidate', private: 'private, no-cache', none: 'no-store' }[s.k] ?? ['public', `max-age=${n.m}`, ...(n.c !== n.m ? [`s-maxage=${n.c}`] : []), ...(n.w ? [`stale-while-revalidate=${n.w}`] : [])].join(', ');
      const say: Record<string, string> = { public: 'Anyone may store it, also a CDN', private: 'Only the browser of this visitor may store it', 'no-cache': 'It may be stored, but must be checked before each use', 'no-store': 'It must not be stored anywhere', immutable: 'It never changes, so do not even check on reload', 'must-revalidate': 'Once it is old it must be checked' };
      const dur = (x: number) => (x === 0 ? 'no time' : x % 31536000 === 0 ? `${x / 31536000} year` : x >= 86400 ? `${fix(x / 86400, 1)} days` : x >= 3600 ? `${fix(x / 3600, 1)} hours` : x >= 60 ? `${fix(x / 60, 1)} minutes` : `${x} seconds`);
      return { text: `Cache-Control: ${v}`, textLabel: 'HTTP header', table: { caption: 'What it says', head: ['Part', 'Meaning'], rows: v.split(', ').map((p) => { const [k, x] = p.split('='); return [p, x === undefined ? say[k] : k === 'max-age' ? `Fresh for ${dur(Number(x))}` : k === 's-maxage' ? `Fresh in a CDN for ${dur(Number(x))}` : `May be shown for another ${dur(Number(x))} while a new copy is fetched`]; }) } };
    },
    about: {
      seo: 'Cache-Control Header Generator and Guide',
      intro: 'A Cache-Control generator that picks the right header for assets, pages, API answers and private data, and explains every part in plain words.',
      notes: ['Files with a hash in the name can stay for a year, because a change gets a new name.', 'HTML should be checked each time, so that visitors see new versions at once.', '“no-cache” does store. Only “no-store” forbids it.'],
      example: 'File with a hash\npublic, max-age=31536000, immutable',
      faq: [['Why do visitors still see the old page?', 'It was cached for too long. Browsers keep it until then, so set HTML to max-age=0.'], ['What is an ETag?', 'A fingerprint of the file. The browser sends it back and gets a short “304 Not Modified” if nothing changed.'], ['Do I still need Expires or Pragma?', 'No. All browsers follow Cache-Control.']],
    },
  },
  'security-headers-generator': {
    fields: [num('h', 'HTTPS only for (days)', 365, { min: 0, max: 3650, int: true }), check('s', 'Also for subdomains', true), check('p', 'Preload list', false), select('f', 'May be embedded', [['DENY', 'Nowhere'], ['SAMEORIGIN', 'By my own site'], ['', 'Anywhere']].map(([v, l]): [string, string] => [v || 'any', l])), select('r', 'Tell other sites where visitors come from', [['strict-origin-when-cross-origin', 'Only the domain'], ['no-referrer', 'Nothing'], ['same-origin', 'Only within my site']]), check('c', 'Block camera, microphone and location', true), select('o', 'Write as', [['h', 'HTTP headers'], ['n', 'nginx'], ['a', 'Apache'], ['v', 'vercel.json'], ['c', 'Netlify or Cloudflare _headers']])],
    run: ({ n, s, b }) => {
      if (b.p && (n.h < 365 || !b.s)) throw new Error('The preload list asks for at least 365 days and all subdomains.');
      const H: [string, string][] = [...(n.h ? [['Strict-Transport-Security', `max-age=${n.h * 86400}${b.s ? '; includeSubDomains' : ''}${b.p ? '; preload' : ''}`] as [string, string]] : []), ['X-Content-Type-Options', 'nosniff'], ...(s.f === 'any' ? [] : [['X-Frame-Options', s.f] as [string, string]]), ['Referrer-Policy', s.r], ...(b.c ? [['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'] as [string, string]] : []), ['Cross-Origin-Opener-Policy', 'same-origin']];
      const t = { h: H.map(([k, v]) => `${k}: ${v}`).join('\n'), n: H.map(([k, v]) => `add_header ${k} "${v}" always;`).join('\n'), a: `<IfModule mod_headers.c>\n${H.map(([k, v]) => `  Header always set ${k} "${v}"`).join('\n')}\n</IfModule>`, v: JSON.stringify({ headers: [{ source: '/(.*)', headers: H.map(([key, value]) => ({ key, value })) }] }, null, 2), c: `/*\n${H.map(([k, v]) => `  ${k}: ${v}`).join('\n')}` }[s.o]!;
      return { rows: [['Headers', H.length]], text: t, textLabel: 'Headers', note: b.p ? 'Getting off the preload list takes months. Be sure that every subdomain works with HTTPS.' : 'Add a Content Security Policy as well. There is a generator for it.' };
    },
    about: {
      seo: 'Security Headers Generator: HSTS, nosniff',
      intro: 'A security headers generator with HSTS, nosniff, frame protection, referrer and permissions policy, written for nginx, Apache, Vercel, Netlify or Cloudflare.',
      notes: ['HSTS makes browsers use HTTPS only. Start with a few days until you are sure that all works.', 'Without permission to embed, other sites cannot put yours into a frame and steal clicks.', 'X-XSS-Protection is left out on purpose. It is outdated and could do harm.'],
      example: '365 days with subdomains\nStrict-Transport-Security: max-age=31536000; includeSubDomains',
      faq: [['Will this break my site?', 'Cross-Origin-Opener-Policy can disturb logins in pop-up windows. Test those.'], ['How do I check the result?', 'Look at the response headers in the network tab of your browser.'], ['Do these headers matter for SEO?', 'Hardly. They protect your visitors.']],
    },
  },
  'htaccess-generator': {
    fields: [check('h', 'Send http to https', true), select('w', 'www', [['no', 'Remove www'], ['yes', 'Add www'], ['off', 'Leave as it is']]), check('g', 'Compress text', true), check('c', 'Let browsers keep files', true), check('i', 'Hide folder contents', true), check('d', 'Block hidden files such as .env', true), check('t', 'Remove .html from addresses', false), check('s', 'Single-page app: all to index.html', false), text('e', 'Error page 404', '', { optional: true })],
    run: ({ s, b }) => {
      const e = s.e.trim();
      if (e && !/^\/[\w./-]+$/.test(e)) throw new Error('The error page must be a path such as /404.html.');
      const rw: string[] = [];
      if (b.h && s.w !== 'off') rw.push(...(s.w === 'no' ? ['# https and no www, in one step', 'RewriteCond %{HTTPS} off [OR]', 'RewriteCond %{HTTP_HOST} ^www\\. [NC]', 'RewriteCond %{HTTP_HOST} ^(?:www\\.)?(.+)$ [NC]', 'RewriteRule ^ https://%1%{REQUEST_URI} [L,NE,R=301]'] : ['# https and www, in one step', 'RewriteCond %{HTTPS} off [OR]', 'RewriteCond %{HTTP_HOST} !^www\\. [NC]', 'RewriteCond %{HTTP_HOST} ^(?:www\\.)?(.+)$ [NC]', 'RewriteRule ^ https://www.%1%{REQUEST_URI} [L,NE,R=301]']));
      else if (b.h) rw.push('# https', 'RewriteCond %{HTTPS} off', 'RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,NE,R=301]');
      else if (s.w !== 'off') rw.push(...(s.w === 'no' ? ['# no www', 'RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]', 'RewriteRule ^ %{REQUEST_SCHEME}://%1%{REQUEST_URI} [L,NE,R=301]'] : ['# www', 'RewriteCond %{HTTP_HOST} !^www\\. [NC]', 'RewriteRule ^ %{REQUEST_SCHEME}://www.%{HTTP_HOST}%{REQUEST_URI} [L,NE,R=301]']));
      if (b.t) rw.push(...(rw.length ? [''] : []), '# /page.html becomes /page', 'RewriteCond %{THE_REQUEST} \\s/+(.+?)\\.html[\\s?] [NC]', 'RewriteRule ^ /%1 [L,NE,R=301]', 'RewriteCond %{REQUEST_FILENAME} !-d', 'RewriteCond %{REQUEST_FILENAME}.html -f', 'RewriteRule ^(.+?)/?$ $1.html [L]');
      if (b.s) rw.push(...(rw.length ? [''] : []), '# single-page app', 'RewriteCond %{REQUEST_FILENAME} !-f', 'RewriteCond %{REQUEST_FILENAME} !-d', 'RewriteRule ^ /index.html [L]');
      const out = [b.i && 'Options -Indexes', e && `ErrorDocument 404 ${e}`, rw.length && `<IfModule mod_rewrite.c>\nRewriteEngine On\n\n${rw.join('\n')}\n</IfModule>`, b.d && '# hidden files, but not .well-known\n<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteRule "(^|/)\\.(?!well-known/)" - [F]\n</IfModule>', b.g && '<IfModule mod_deflate.c>\nAddOutputFilterByType DEFLATE text/html text/plain text/css text/xml application/xml application/javascript text/javascript application/json image/svg+xml\n</IfModule>', b.c && '<IfModule mod_expires.c>\nExpiresActive On\nExpiresByType text/html "access plus 0 seconds"\nExpiresByType text/css "access plus 1 month"\nExpiresByType text/javascript "access plus 1 month"\nExpiresByType application/javascript "access plus 1 month"\nExpiresByType image/jpeg "access plus 1 year"\nExpiresByType image/png "access plus 1 year"\nExpiresByType image/webp "access plus 1 year"\nExpiresByType image/avif "access plus 1 year"\nExpiresByType image/svg+xml "access plus 1 year"\nExpiresByType font/woff2 "access plus 1 year"\n</IfModule>'].filter(Boolean);
      if (!out.length) throw new Error('Choose at least one setting.');
      return { text: out.join('\n\n'), textLabel: '.htaccess', file: 'htaccess.txt', note: 'Keep a copy of your old file. A mistake in .htaccess makes the whole site answer with error 500.' };
    },
    about: {
      seo: '.htaccess Generator: HTTPS, www, Caching',
      intro: 'An .htaccess generator for Apache that sends visitors to https with or without www in one step, compresses, caches, hides files and cleans addresses.',
      notes: ['Redirects for https and www are combined, so nobody is sent on twice.', 'The file must be called .htaccess, with the dot, and lie in the main folder of the site.', 'nginx does not read .htaccess files. Use the redirect generator for it.'],
      example: 'https and no www\nRewriteRule ^ https://%1%{REQUEST_URI} [L,NE,R=301]',
      faq: [['Why do I get a redirect loop?', 'Often a proxy such as Cloudflare talks to your server by http. Set its SSL mode to “Full”.'], ['How do I redirect single pages?', 'With the redirect generator.'], ['Is it bad for speed?', 'Apache reads the file on every request. If you can, put the rules into the server configuration.']],
    },
  },
  'nginx-config-generator': {
    fields: [text('d', 'Domain', 'example.com'), select('k', 'Serves', [['s', 'Files'], ['a', 'Single-page app'], ['p', 'App behind a port (proxy)'], ['h', 'PHP']]), text('r', 'Folder', '/var/www/example', { when: (r) => r.k !== 'p' }), num('p', 'Port', 3000, { min: 1, max: 65535, int: true, when: (r) => r.k === 'p' }), check('t', 'HTTPS with Let’s Encrypt', true), select('w', 'www', [['no', 'Remove www'], ['yes', 'Add www'], ['off', 'Do not serve www']]), check('g', 'Compress text', true), num('m', 'Largest upload (MB)', 10, { min: 1, max: 100000, int: true })],
    run: ({ n, s, b }) => {
      const d = s.d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
      if (!/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/.test(d)) throw new Error('Enter a domain such as example.com.');
      const r = (s.r ?? '').trim();
      if (s.k !== 'p' && !/^\/[\w./-]*$/.test(r)) throw new Error('The folder must be a full path such as /var/www/example.');
      const [main, other] = s.w === 'yes' ? [`www.${d}`, d] : [d, s.w === 'no' ? `www.${d}` : ''];
      const ssl = `    ssl_certificate     /etc/letsencrypt/live/${d}/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/${d}/privkey.pem;`;
      const listen = b.t ? '    listen 443 ssl;\n    listen [::]:443 ssl;\n    http2 on;' : '    listen 80;\n    listen [::]:80;';
      const loc = { s: '    location / {\n        try_files $uri $uri/ =404;\n    }', a: '    location / {\n        try_files $uri $uri/ /index.html;\n    }', p: `    location / {\n        proxy_pass http://127.0.0.1:${n.p};\n        proxy_http_version 1.1;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;\n        proxy_set_header Upgrade $http_upgrade;\n        proxy_set_header Connection "upgrade";\n    }`, h: '    location / {\n        try_files $uri $uri/ /index.php?$args;\n    }\n\n    location ~ \\.php$ {\n        include fastcgi_params;\n        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;\n        fastcgi_pass unix:/run/php/php-fpm.sock;\n    }' }[s.k]!;
      const blocks: string[] = [];
      if (b.t) blocks.push(`server {\n    listen 80;\n    listen [::]:80;\n    server_name ${[main, other].filter(Boolean).join(' ')};\n    return 301 https://${main}$request_uri;\n}`);
      if (other) blocks.push(`server {\n${listen}\n    server_name ${other};\n${b.t ? `${ssl}\n` : ''}    return 301 $scheme://${main}$request_uri;\n}`);
      blocks.push(`server {\n${listen}\n    server_name ${main};\n${b.t ? `${ssl}\n` : ''}\n${s.k === 'p' ? '' : `    root ${r};\n    index index.html${s.k === 'h' ? ' index.php' : ''};\n`}    client_max_body_size ${n.m}m;\n${b.g ? '\n    gzip on;\n    gzip_vary on;\n    gzip_types text/css text/plain application/javascript application/json application/xml image/svg+xml;\n' : ''}\n${loc}\n\n    location ~ /\\.(?!well-known) {\n        deny all;\n    }\n}`);
      return { text: blocks.join('\n\n'), textLabel: `/etc/nginx/sites-available/${d}`, file: `${d}.conf`, note: b.t ? `Get the certificate first: certbot certonly --nginx -d ${[main, other].filter(Boolean).join(' -d ')}` .concat('.') : undefined };
    },
    about: {
      seo: 'Nginx Config Generator: HTTPS, Proxy, SPA, PHP',
      intro: 'An nginx config generator for static sites, single-page apps, PHP and apps behind a port, with HTTPS, www redirect, compression and hidden files blocked.',
      notes: ['Save the text in sites-available and link it into sites-enabled.', 'Test with `nginx -t` before you reload with `systemctl reload nginx`.', '“http2 on” needs nginx 1.25.1. In older versions write `listen 443 ssl http2;` instead.'],
      example: 'example.com, port 3000\nproxy_pass http://127.0.0.1:3000;',
      faq: [['Why do I get 502 Bad Gateway?', 'The app behind the port is not running, or it listens on another port.'], ['Why does a reload in my app give 404?', 'The paths exist only in the browser. Choose “Single-page app”.'], ['Do WebSockets work?', 'Yes, the proxy passes on the upgrade.']],
    },
  },
  'tracking-parameter-remover': {
    fields: [area('u', 'Addresses, one per line', 'https://example.com/bike?utm_source=mail&utm_campaign=may&color=blue&fbclid=IwAR123\nhttps://example.com/?gclid=abc#top', { rows: 6 }), check('a', 'Remove all parameters', false), check('d', 'Remove repeated addresses', false)],
    run: ({ s, b }) => {
      let gone = 0;
      const names = new Map<string, number>();
      const lines = linesOf(s.u).filter((l) => l.trim()).map((l, i) => {
        let u: URL;
        try { u = new URL(l.trim()); } catch { throw new Error(`Line ${i + 1} is not a full address. Start with https://.`); }
        const q = u.search.slice(1).split('&').filter(Boolean);
        const key = (p: string) => { const k = p.split('=')[0]; try { return decodeURIComponent(k); } catch { return k; } };
        const keep = q.filter((p) => { const k = key(p); const drop = b.a || TRACK.test(k); if (drop) { gone++; names.set(k, (names.get(k) ?? 0) + 1); } return !drop; });
        const [base, hash] = [l.trim().split(/[?#]/)[0], u.hash];
        return `${base}${keep.length ? `?${keep.join('&')}` : ''}${hash}`;
      });
      const out = b.d ? [...new Set(lines)] : lines;
      return { rows: [['Addresses', out.length], ['Parameters removed', gone]], text: out.join('\n'), textLabel: 'Clean', ...(names.size ? { table: { caption: 'Removed', head: ['Parameter', 'Times'], rows: [...names].map(([k, c]) => [k.slice(0, 100), c]) } } : {}) };
    },
    about: {
      seo: 'URL Cleaner: Remove Tracking Parameters',
      intro: 'A tracking parameter remover that strips utm, fbclid, gclid and some 45 other tags from links, keeps what the page needs, and handles long lists at once.',
      notes: ['Only known tracking names are removed. Parameters such as id or color stay, because the page may need them.', 'What is left is not changed in any way, and the part after # stays.', 'Shortened links hide their target. They cannot be opened here.'],
      example: 'https://example.com/?id=5&utm_source=mail\nhttps://example.com/?id=5',
      faq: [['What does fbclid tell?', 'That you came from Facebook, with a number for that single click.'], ['Can a link break?', 'Hardly. If one does, the site used a tracking name for something else.'], ['How do I add such tags for my own campaign?', 'With the UTM builder.']],
    },
  },
  'llms-txt-generator': {
    fields: [text('n', 'Site', 'Example Bikes'), area('d', 'Summary', 'A shop and guide for city bikes in Leeds.', { rows: 2 }), area('l', 'Links', '# Guides\nHow to choose a bike | https://example.com/choose | Size, gears and price\nCare | https://example.com/care\n\n# Optional\nImprint | https://example.com/imprint', { rows: 8, hint: 'A heading with #, then name | address | note.' })],
    run: ({ s }) => {
      let n = 0;
      const body = linesOf(s.l).map((l) => l.trim()).filter(Boolean).map((l) => {
        if (l.startsWith('#')) return `\n## ${clean(l.replace(/^#+/, ''))}\n`;
        const [name, u, note] = l.split('|').map((x) => x.trim());
        if (!name || !u) throw new Error(`Write “${l.slice(0, 40)}” as name | address | note.`);
        n++;
        return `- [${name.replace(/[[\]]/g, '')}](${link(u)})${note ? `: ${note}` : ''}`;
      });
      return { rows: [['Links', n]], text: `# ${clean(s.n)}\n\n> ${clean(s.d)}\n${body.join('\n')}`.replace(/\n{3,}/g, '\n\n'), textLabel: 'llms.txt', file: 'llms.txt' };
    },
    about: {
      seo: 'llms.txt Generator for AI Assistants',
      intro: 'An llms.txt generator that writes the short guide to your site for AI assistants: name, summary and the most important pages with a note for each.',
      notes: ['The file is plain Markdown and lies at example.com/llms.txt.', 'Links under “Optional” may be skipped if there is little room.', 'It is a proposal from 2024. Google does not use it, while some tools for developers do.'],
      example: 'Example Bikes\n# Example Bikes with two sections',
      faq: [['Is it the same as robots.txt?', 'No. robots.txt says what may be read. llms.txt says what is worth reading.'], ['Will it bring me into AI answers?', 'There is no proof of that so far. Clear pages matter more.'], ['Which pages should I list?', 'Ten to thirty that explain what you offer, not every page.']],
    },
  },
  'ics-event-generator': {
    fields: [text('t', 'Event', 'Bike repair evening'), text('b', 'Begins', '2026-05-12T19:00', { hint: 'Or only the date for a whole day.' }), text('e', 'Ends', '2026-05-12T21:00', { hint: 'For whole days, the last day.' }), select('z', 'Time is', [['f', 'Local time wherever it is opened'], ['u', 'UTC']]), text('l', 'Place', 'Town Hall, Leeds', { optional: true }), area('d', 'Notes', '', { rows: 3, optional: true }), select('r', 'Repeats', [['no', 'Never'], ['DAILY', 'Daily'], ['WEEKLY', 'Weekly'], ['MONTHLY', 'Monthly'], ['YEARLY', 'Yearly']]), num('c', 'How many times', 10, { min: 2, max: 1000, int: true, when: (r) => r.r !== 'no' }), select('a', 'Reminder', [['0', 'None'], ['15', '15 minutes before'], ['60', '1 hour before'], ['1440', '1 day before']])],
    run: ({ n, s }) => {
      const [b, e] = [iso(s.b, 'start'), iso(s.e, 'end')];
      const whole = b.length === 10;
      if (whole !== (e.length === 10)) throw new Error('Give a time for both the start and the end, or for neither.');
      if (e < b || (!whole && e === b)) throw new Error('The end must be after the start.');
      const st = (x: string) => x.slice(0, 16).replace(/[-:]/g, '') + (x.length === 10 ? '' : '00') + (x.length > 10 && s.z === 'u' ? 'Z' : '');
      const next = (x: string) => new Date(Date.parse(x) + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
      let h = 0;
      for (const c of `${s.t}${b}`) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
      const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//XUtil//Calendar//EN', 'BEGIN:VEVENT', `UID:${h.toString(16)}-${st(b)}@xutil.in`, `DTSTAMP:${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`, whole ? `DTSTART;VALUE=DATE:${st(b)}` : `DTSTART:${st(b)}`, whole ? `DTEND;VALUE=DATE:${next(e)}` : `DTEND:${st(e)}`, `SUMMARY:${icsText(clean(s.t))}`, ...(s.l.trim() ? [`LOCATION:${icsText(clean(s.l))}`] : []), ...(s.d.trim() ? [`DESCRIPTION:${icsText(s.d.trim())}`] : []), ...(s.r === 'no' ? [] : [`RRULE:FREQ=${s.r};COUNT=${n.c}`]), ...(s.a === '0' ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(clean(s.t))}`, `TRIGGER:-PT${s.a}M`, 'END:VALARM']), 'END:VEVENT', 'END:VCALENDAR'];
      const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${enc(safe(clean(s.t)))}&dates=${st(b)}/${whole ? next(e) : st(e)}${s.l.trim() ? `&location=${enc(safe(clean(s.l)))}` : ''}${s.d.trim() ? `&details=${enc(safe(s.d.trim()))}` : ''}${s.r === 'no' ? '' : `&recur=${enc(`RRULE:FREQ=${s.r};COUNT=${n.c}`)}`}`;
      return { rows: [['Link for Google Calendar', g]], text: L.map(fold).join('\r\n'), textLabel: 'Calendar file', file: 'event.ics' };
    },
    about: {
      seo: 'ICS File Generator: Calendar Event Download',
      intro: 'An ICS generator that makes a calendar file for Outlook, Apple and Google Calendar, with place, notes, reminder and repeats, plus a link for Google.',
      notes: ['Double-click the file to add the event, or attach it to an email.', 'Local time shows the same hour everywhere, which suits events at a place. Use UTC for online meetings across time zones.', 'Whole days are written with dates only.'],
      example: '12 May 2026, 19:00 to 21:00\nDTSTART:20260512T190000',
      faq: [['How do I put it on my website?', 'Upload the file and link to it, or use the Google link beside it.'], ['Can I add several events?', 'Copy the parts from BEGIN:VEVENT to END:VEVENT into one file.'], ['Will changes reach people later?', 'No. The file is a copy. For that you need a shared calendar.']],
    },
  },
  'vcard-generator': {
    fields: [text('f', 'First name', 'Asha'), text('l', 'Last name', 'Kumar', { optional: true }), text('o', 'Company', 'Example Bikes', { optional: true }), text('j', 'Position', 'Mechanic', { optional: true }), text('p', 'Mobile', '+44 7700 900123', { optional: true }), text('w', 'Work phone', '', { optional: true }), text('e', 'Email', 'asha@example.com', { optional: true }), text('u', 'Website', 'https://example.com', { optional: true }), text('s', 'Street', '', { optional: true }), text('c', 'Town', '', { optional: true }), text('z', 'Postcode', '', { optional: true }), text('n', 'Country', '', { optional: true })],
    run: ({ s }) => {
      const t = (v: string) => icsText(clean(v));
      if (s.e.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.e.trim())) throw new Error('Check the email address.');
      const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${t(s.l)};${t(s.f)};;;`, `FN:${t(`${s.f} ${s.l}`)}`, ...(s.o.trim() ? [`ORG:${t(s.o)}`] : []), ...(s.j.trim() ? [`TITLE:${t(s.j)}`] : []), ...(s.p.trim() ? [`TEL;TYPE=CELL:${phone(s.p)}`] : []), ...(s.w.trim() ? [`TEL;TYPE=WORK,VOICE:${phone(s.w)}`] : []), ...(s.e.trim() ? [`EMAIL:${s.e.trim()}`] : []), ...(s.u.trim() ? [`URL:${link(s.u)}`] : []), ...([s.s, s.c, s.z, s.n].some((x) => x.trim()) ? [`ADR;TYPE=WORK:;;${t(s.s)};${t(s.c)};;${t(s.z)};${t(s.n)}`] : []), 'END:VCARD'];
      return { text: L.map(fold).join('\r\n'), textLabel: 'vCard', file: 'contact.vcf', note: 'Paste the text into the QR code generator to make a code that saves the contact.' };
    },
    about: {
      seo: 'vCard Generator: Contact File (.vcf)',
      intro: 'A vCard generator that makes a contact file for phones and email programs, or the text for a QR code on your business card, without uploading anything.',
      notes: ['It uses version 3.0, which iPhone, Android and Outlook all read.', 'Fields you leave blank are left out.', 'For a QR code keep it short. A long address makes the code hard to scan.'],
      example: 'Asha Kumar\nFN:Asha Kumar',
      faq: [['How do I add the contact to a phone?', 'Send the file by email or message and open it there.'], ['Can I add a photo?', 'Not here. It would make a QR code far too large.'], ['Can one file hold several contacts?', 'Yes, put the cards below each other in one .vcf file.']],
    },
  },
  'youtube-embed-generator': {
    lead: false,
    fields: [text('u', 'Video address', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s'), check('p', 'Without cookies until played', true), text('s', 'Start at', '', { optional: true, hint: '1:30 or 90. Blank takes it from the address.' }), check('c', 'Show controls', true), check('l', 'Repeat', false), text('t', 'Title for screen readers', 'Video')],
    run: ({ s, b }) => {
      const m = /(?:youtu\.be\/|\/(?:embed|shorts|live|v)\/|[?&]v=)([\w-]{11})(?![\w-])/.exec(s.u) ?? /^\s*([\w-]{11})\s*$/.exec(s.u);
      if (!m) throw new Error('No video was found in this address. It should look like https://youtu.be/dQw4w9WgXcQ.');
      const raw = s.s.trim() || /[?&#](?:t|start)=([\dhms]+)/.exec(s.u)?.[1] || '';
      const h = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(raw);
      const c = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/.exec(raw);
      if (raw && !h && !c) throw new Error('Write the start like 1:30 or 90.');
      const at = c ? Number(c[1] ?? 0) * 3600 + Number(c[2]) * 60 + Number(c[3]) : h ? Number(h[1] ?? 0) * 3600 + Number(h[2] ?? 0) * 60 + Number(h[3] ?? 0) : 0;
      const q = [at && `start=${at}`, !b.c && 'controls=0', b.l && `loop=1&playlist=${m[1]}`].filter(Boolean).join('&');
      const src = `https://www.youtube${b.p ? '-nocookie' : ''}.com/embed/${m[1]}${q ? `?${q}` : ''}`;
      const short = /\/shorts\//.test(s.u);
      return { rows: [['Video', m[1]], ['Starts at', `${at} s`], ['Short link', `https://youtu.be/${m[1]}${at ? `?t=${at}` : ''}`], ['Preview picture', `https://i.ytimg.com/vi/${m[1]}/maxresdefault.jpg`]], text: `<iframe src="${escapeXml(src)}" title="${escapeXml(clean(s.t))}" style="width: 100%; ${short ? 'max-width: 360px; aspect-ratio: 9 / 16' : 'aspect-ratio: 16 / 9'}; border: 0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`, textLabel: 'HTML' };
    },
    about: {
      seo: 'YouTube Embed Code Generator (Responsive)',
      intro: 'A YouTube embed code generator that makes a responsive, lazy-loading player from any video link or Short, with start time and fewer cookies.',
      notes: ['The player fills the width of its column and keeps its shape.', '“Without cookies” uses youtube-nocookie.com, which stores nothing until the video is played.', 'Nothing is loaded from YouTube on this page.'],
      example: 'https://youtu.be/dQw4w9WgXcQ?t=43\nstart=43',
      faq: [['Is the no-cookie version enough for the GDPR?', 'Not by itself, since the connection still tells YouTube the visitor’s address. A click before loading is safer.'], ['Why does it say the video is unavailable?', 'The owner has not allowed embedding.'], ['Does an embedded video slow my page down?', 'With lazy loading only once it comes into view.']],
    },
  },
  'srcset-generator': {
    lead: false,
    fields: [text('u', 'Image path', '/img/bike-{w}.webp', { hint: '{w} becomes the width.' }), num('a', 'Smallest width (px)', 400, { min: 16, max: 10000, int: true }), num('b', 'Largest width (px)', 1600, { min: 16, max: 10000, int: true }), num('n', 'Versions', 4, { min: 2, max: 12, int: true }), text('s', 'Shown at', '(max-width: 640px) 100vw, 50vw', { hint: 'The width on the page: 100vw, 50vw or 640px.' }), text('r', 'Shape', '3:2'), text('t', 'What the picture shows', 'A blue city bike', { optional: true }), check('l', 'Load only when near (lazy)', true)],
    run: ({ n, s, b }) => {
      if (n.b <= n.a) throw new Error('The largest width must be above the smallest.');
      if (!s.u.includes('{w}')) throw new Error('Put {w} where the width stands in the file name, such as /img/bike-{w}.webp.');
      const m = /^\s*(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)\s*$/.exec(s.r);
      if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0)) throw new Error('Write the shape like 3:2 or 16:9.');
      // Even steps in area, so that each version saves about as many bytes as the last.
      const w = [...new Set(Array.from({ length: n.n }, (_, i) => Math.round(Math.sqrt(n.a ** 2 + ((n.b ** 2 - n.a ** 2) * i) / (n.n - 1)) / 10) * 10))].map((x) => Math.min(n.b, Math.max(n.a, x)));
      const at = (x: number) => escapeXml(s.u.trim().replace(/\{w\}/g, String(x)));
      const h = Math.round((n.b * Number(m[2])) / Number(m[1]));
      return { rows: [['Widths', w.join(', ')], ['Height of the largest', h]], text: `<img\n  src="${at(w[Math.floor((w.length - 1) / 2)])}"\n  srcset="${w.map((x) => `${at(x)} ${x}w`).join(',\n          ')}"\n  sizes="${escapeXml(clean(s.s))}"\n  width="${n.b}" height="${h}"\n  alt="${escapeXml(clean(s.t))}"${b.l ? '\n  loading="lazy"' : '\n  fetchpriority="high"'}\n  decoding="async"\n>`, textLabel: 'HTML', note: b.l ? 'Do not load the large picture at the top of a page lazily. It would appear later.' : undefined };
    },
    about: {
      seo: 'Srcset Generator for Responsive Images',
      intro: 'A srcset generator that writes an img tag with several widths, sizes, width and height, so that phones load small pictures and nothing jumps.',
      notes: ['The browser picks a version by screen width and pixel density.', 'Widths are spaced by area, so that each step saves about the same number of bytes.', 'width and height give the shape, and the browser keeps the room free.'],
      example: '400 to 1600 px in 4 versions\n400, 980, 1330 and 1600 px',
      faq: [['How do I make the versions?', 'With the image resizer here, or automatically by your CMS or CDN.'], ['What does sizes do?', 'It tells how wide the picture will be on the page, before the CSS is loaded.'], ['When do I need <picture>?', 'For another crop on phones, or to offer several formats.']],
    },
  },
  'rss-feed-generator': {
    fields: [text('t', 'Title of the feed', 'Example Bikes News'), text('u', 'Website', 'https://example.com/'), text('d', 'Description', 'News from the workshop'), text('f', 'Address of the feed', 'https://example.com/feed.xml', { optional: true }), area('i', 'Entries: date | title | address | text', '2026-05-02 | New opening hours | https://example.com/hours | We now open at 9.\n2026-04-11 | Spring check | https://example.com/spring', { rows: 6 })],
    run: ({ s }) => {
      const e = escapeXml;
      const items = linesOf(s.i).filter((l) => l.trim()).map((l, i) => {
        const [d, t, u, ...x] = l.split('|').map((y) => y.trim());
        if (!t || !u) throw new Error(`Line ${i + 1} must be date | title | address | text.`);
        const at = Date.parse(iso(d, `date in line ${i + 1}`));
        if (!d || Number.isNaN(at)) throw new Error(`Line ${i + 1} needs a date such as 2026-05-02.`);
        return { at, t, u: link(u), x: x.join(' | ') };
      }).sort((a, b) => b.at - a.at);
      if (!items.length) throw new Error('Enter at least one entry.');
      const when = (x: number) => new Date(x).toUTCString().replace('GMT', '+0000');
      return { rows: [['Entries', items.length]], text: `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n  <title>${e(clean(s.t))}</title>\n  <link>${e(link(s.u))}</link>\n  <description>${e(clean(s.d))}</description>\n${s.f.trim() ? `  <atom:link href="${e(link(s.f))}" rel="self" type="application/rss+xml"/>\n` : ''}  <lastBuildDate>${when(items[0].at)}</lastBuildDate>\n${items.map((x) => `  <item>\n    <title>${e(x.t)}</title>\n    <link>${e(x.u)}</link>\n    <guid>${e(x.u)}</guid>\n    <pubDate>${when(x.at)}</pubDate>${x.x ? `\n    <description>${e(x.x)}</description>` : ''}\n  </item>`).join('\n')}\n</channel>\n</rss>`, textLabel: 'RSS 2.0', file: 'feed.xml' };
    },
    about: {
      seo: 'RSS Feed Generator: Make a Feed by Hand',
      intro: 'An RSS feed generator that turns a simple list of dates, titles and links into a valid RSS 2.0 file for sites without a system that does it for you.',
      notes: ['Entries are sorted, the newest first.', 'Upload the file as feed.xml and link to it in the head: `<link rel="alternate" type="application/rss+xml" href="/feed.xml">`.', 'The address serves as the id of an entry, so do not change it later.'],
      example: 'Two entries\nA channel with two items',
      faq: [['Is RSS still used?', 'Yes, by feed readers, newsletters, podcasts and many automations.'], ['Can I make a podcast feed?', 'Not here. Podcasts need an enclosure with the audio file and more tags.'], ['Does the feed update itself?', 'No. Add new lines, make the file again and upload it.']],
    },
  },
};

export default specs;
