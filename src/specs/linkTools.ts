import { area, escapeXml, num, text, type Cell, type Specs } from './engine';

/** Percent-encoded; a stray half of a surrogate pair is dropped, since it cannot be encoded. */
const enc = (s: string) => encodeURIComponent(s.replace(/[\ud800-\udfff]/gu, ''));

const specs: Specs = {
  'map-link-generator': {
    fields: [
      text('q', 'Place or coordinates', '51.5007, -0.1246', { hint: 'An address, a name, or latitude and longitude in decimal degrees.' }),
      num('z', 'Zoom', 15, { min: 1, max: 19, int: true, optional: true, hint: '1 shows the world, 19 a single building.' }),
    ],
    lead: false,
    run: ({ s, n }) => {
      const q = s.q.trim().replace(/\s+/g, ' ');
      if (q.length > 500) throw new Error('The place is too long. Enter at most 500 characters.');
      const zoom = Number.isFinite(n.z) ? n.z : NaN;
      const m = /^([+-]?\d{1,3}(?:\.\d{1,12})?) ?[,; ] ?([+-]?\d{1,3}(?:\.\d{1,12})?)$/.exec(q.replace(/−/g, '-'));
      if (!m) {
        if (!enc(q)) throw new Error('Enter a place, such as an address, or coordinates such as 51.5007, -0.1246.');
        const rows: [string, Cell][] = [
          ['Google Maps', `https://www.google.com/maps/search/?api=1&query=${enc(q)}`],
          ['Google Maps directions', `https://www.google.com/maps/dir/?api=1&destination=${enc(q)}`],
          ['Apple Maps', `https://maps.apple.com/?q=${enc(q)}${Number.isFinite(zoom) ? `&z=${zoom}` : ''}`],
          ['OpenStreetMap', `https://www.openstreetmap.org/search?query=${enc(q)}`],
        ];
        return { rows, note: 'A geo: link needs coordinates. Zoom is used by Apple Maps only when you search by name.' };
      }
      const [lat, lon] = [Number(m[1]), Number(m[2])];
      if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Latitude must be from −90 to 90 and longitude from −180 to 180. Write latitude first.');
      const [a, o] = [String(lat), String(lon)];
      const rows: [string, Cell][] = [
        ['Google Maps', `https://www.google.com/maps/search/?api=1&query=${a}%2C${o}`],
        ['Google Maps directions', `https://www.google.com/maps/dir/?api=1&destination=${a}%2C${o}`],
        ['Apple Maps', `https://maps.apple.com/?ll=${a},${o}&q=${a}%2C${o}${Number.isFinite(zoom) ? `&z=${zoom}` : ''}`],
        ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${a}&mlon=${o}#map=${Number.isFinite(zoom) ? zoom : 15}/${a}/${o}`],
        ['geo: URI', `geo:${a},${o}`],
      ];
      return { rows, note: 'Google’s search and directions links choose their own zoom. Zoom is used by Apple Maps and OpenStreetMap.' };
    },
    about: {
      seo: 'Map Link Generator: Google, Apple and OSM',
      intro: 'A map link generator that turns an address or coordinates into links for Google Maps, Apple Maps and OpenStreetMap, plus a geo: URI.',
      notes: [
        'Two numbers separated by a comma or a space are read as latitude and longitude in decimal degrees. Anything else is treated as a place to search for.',
        'The Google links use the Maps URLs format with api=1, which opens the app on a phone and the website elsewhere. The directions link starts from where the reader is.',
        'For coordinates, the Apple Maps link centres the map and drops a pin, the OpenStreetMap link places a marker, and the geo: URI opens the map app that the device prefers.',
        'Nothing is looked up, so a misspelt address gives a link that finds nothing. Open each link once before you share it.',
      ],
      example: '51.5007, -0.1246\n→ https://www.google.com/maps/search/?api=1&query=51.5007%2C-0.1246\n→ geo:51.5007,-0.1246',
      faq: [
        ['Which comes first, latitude or longitude?', 'Latitude, then longitude. Latitude runs from −90 to 90 and longitude from −180 to 180, with south and west written as negative numbers.'],
        ['What is a geo: URI?', 'It is a standard link, defined in RFC 5870, that holds coordinates and no map service. Android opens it in the map app of your choice. Browsers on a computer often do nothing with it.'],
        ['Does the Apple Maps link work without an iPhone?', 'Yes. On Apple devices it opens the Maps app, and elsewhere it opens Apple Maps on the web.'],
      ],
    },
  },
  'tel-sms-link-generator': {
    fields: [
      text('p', 'Phone number', '+44 20 7946 0958', { hint: 'With the country code, such as +44.' }),
      area('m', 'Message', 'Hi, is the bike still for sale?', { optional: true, rows: 3 }),
      text('l', 'Link text for the call', 'Call us', { optional: true }),
      text('k', 'Link text for the message', 'Text us', { optional: true }),
    ],
    lead: false,
    run: ({ s }) => {
      const typed = s.p.trim();
      const tel = typed.replace(/^(\+[\d\s]{1,6})\(0\)/, '$1').replace(/[\s().\-\u2010-\u2015]/g, '');
      if (!/^\+?\d{3,15}$/.test(tel)) throw new Error('Enter a phone number of 3 to 15 digits, such as +44 20 7946 0958.');
      const body = (s.m ?? '').replace(/[\ud800-\udfff]/gu, '').trim();
      if (body.length > 1000) throw new Error('The message is too long for a link. Keep it under 1,000 characters.');
      const call = `tel:${tel}`;
      const sms = `sms:${tel}${body ? `?&body=${encodeURIComponent(body)}` : ''}`;
      const a = (href: string, label: string) => `<a href="${escapeXml(href)}">${escapeXml(label.trim() || typed)}</a>`;
      const plus = tel.startsWith('+');
      return {
        rows: [['Call link', call], ['SMS link', sms]],
        text: `${a(call, s.l ?? '')}\n${a(sms, s.k ?? '')}`,
        textLabel: 'HTML',
        file: 'links.html',
        tone: 'info',
        note: plus ? 'Tap the links on a phone to test them. A computer may offer a calling app or do nothing.' : 'There is no country code. Start the number with + and the country code, such as +44, so the links work from abroad.',
      };
    },
    about: {
      seo: 'Call and SMS Link Generator: tel: and sms:',
      intro: 'A call and SMS link generator that turns a phone number and an optional message into tel: and sms: links with ready HTML.',
      notes: [
        'Spaces, brackets, dots and dashes are removed from the number, since a tel: link is most reliable as plain digits after a plus sign. A “(0)” after the country code is dropped.',
        'The message is percent-encoded and added as ?&body=, the form that both iPhones and Android phones accept.',
        'The HTML escapes your link text and writes & as &amp; inside the href, so it can be pasted into a page as it is.',
        'A number without a country code works only inside its own country. WhatsApp links are a separate tool.',
      ],
      example: '+44 20 7946 0958\n→ tel:+442079460958\n→ sms:+442079460958?&body=Hi',
      faq: [
        ['Why is there a ?& before body?', 'iPhones once wanted sms:number&body= and Android wants sms:number?body=. Writing ?&body= is read correctly by both.'],
        ['Do these links work on a computer?', 'Only if a calling or messaging app has registered for them, such as a softphone or a paired phone. On a phone they open the dialler or the messages app.'],
        ['Does tapping the link place the call at once?', 'No. The phone shows the number and waits for the person to confirm, and a message link opens a draft that they still have to send.'],
      ],
    },
  },
};

export default specs;
