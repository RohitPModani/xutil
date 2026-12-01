import type { SEODescriptionContent } from './types';

export const lookupSeo: Record<string, SEODescriptionContent> = {
  emojiList: {
    title: 'Emoji List',
    seo: 'Emoji List: Copy Emoji, Code Points and Escapes | XUtil',
    body: `A searchable emoji list grouped by category: click one to copy it and see its Unicode code points, HTML entity, JavaScript escape and CSS escape.

## How to use

1. Type in the filter: a word from the name (\`heart\`, \`cat face\`), a category (\`flags\`) or a code point (\`1F600\` or \`U+1F600\`). You can also paste an emoji to find it.
2. Click an emoji. It is copied to the clipboard and shown in the Selected panel.
3. Use the Copy button on a row of the panel for another form, or the Copy button above the rows for all of them at once.

## What it does

| Form | For 😀 | Where it is used |
| --- | --- | --- |
| Character | 😀 | Anywhere that accepts Unicode text |
| Code points | \`U+1F600\` | Unicode charts, documentation, bug reports |
| HTML entity | \`&#x1F600;\` | HTML source, whatever the file encoding |
| JavaScript | \`\\u{1F600}\` | String literals in ES2015 and later |
| JSON / UTF-16 | \`\\uD83D\\uDE00\` | JSON and older JavaScript; a code point above U+FFFF becomes a surrogate pair |
| CSS | \`\\1F600\` | The \`content\` property |

- The list comes from the open-source unicode-emoji-json package: about 1,900 emoji that Unicode recommends for general interchange, in the nine standard groups from Smileys & Emotion to Flags, with their Unicode names.
- Many emoji are sequences. A flag is two regional indicator letters, a profession joins a person and an object with a zero-width joiner (U+200D), and some characters carry the variation selector U+FE0F. Every form lists all the code points in order.
- In CSS, put a space after the escape if ordinary text follows it, so the next characters are not read as part of the number.

What it does not do:

- Skin-tone variants are not listed one by one. An emoji that accepts them says so in the panel, and pasting a toned emoji finds its base form.
- There are no synonyms. The search uses the Unicode names, so look for \`grinning\` or \`smiling\` rather than \`happy\`.
- It does not draw the emoji. Your system font does, so the newest ones can show as an empty box on an older system, and the same emoji looks different on each platform.

## Example

\`\`\`
Filter: technologist, then click 👨‍💻

Character      👨‍💻
Name           man technologist
Code points    U+1F468 U+200D U+1F4BB
HTML entity    &#x1F468;&#x200D;&#x1F4BB;
JavaScript     \\u{1F468}\\u{200D}\\u{1F4BB}
JSON / UTF-16  \\uD83D\\uDC68\\u200D\\uD83D\\uDCBB
CSS            \\1F468\\200D\\1F4BB
\`\`\`

## Privacy

The emoji data is a static file that is part of this site, loaded when the page opens. Searching, selecting and copying happen in the browser; nothing you type or pick is sent anywhere or stored.`,
    faq: [
      {
        q: 'How do I copy and paste an emoji?',
        a: 'Click the emoji in the list. It is placed on the clipboard as an ordinary character, so you can paste it into any app or field that accepts text.',
      },
      {
        q: 'What is the Unicode code point of an emoji?',
        a: 'It is the number Unicode assigns to a character, written as U+ and hexadecimal digits: 😀 is U+1F600. Many emoji are sequences of several code points, such as a flag (two regional indicators) or 👨‍💻 (man, zero-width joiner, laptop).',
      },
      {
        q: 'How do I use an emoji in HTML or CSS?',
        a: 'In an HTML file saved as UTF-8 you can paste the character itself; the entity form, such as &#x1F600;, works in any encoding. In CSS, use the escape inside a content value, for example content: "\\1F600".',
      },
      {
        q: 'Why does an emoji show as a box or look different on another device?',
        a: 'Each operating system draws emoji with its own font, so the same code points look different on Apple, Google, Microsoft and Samsung devices. A system older than the emoji shows a box, or the separate parts of a sequence, instead.',
      },
    ],
  },

  httpHeaders: {
    title: 'HTTP Headers',
    seo: 'HTTP Headers List: Request and Response Headers | XUtil',
    body: `A searchable list of about 150 HTTP request and response headers with what each one means, an example value, the spec that defines it and deprecation notes.

## How to use

1. Type in the filter: a header name (\`cache-control\`), a topic (\`cors\`, \`cookie\`), a spec (\`RFC 9111\`) or \`deprecated\`. Several words narrow the list, in any order.
2. Use Request or Response to hide headers that only travel the other way. Headers used in both directions stay in both views.
3. Read the meaning and the example line under it. Copy copies the header name.

## What it does

| Group | Examples |
| --- | --- |
| Request and response context | \`Host\`, \`User-Agent\`, \`Referer\`, \`Location\`, \`Retry-After\`, \`Link\` |
| Representation and content negotiation | \`Content-Type\`, \`Content-Encoding\`, \`Accept\`, \`Vary\` |
| Caching, conditional and range requests | \`Cache-Control\`, \`ETag\`, \`If-None-Match\`, \`Range\` |
| Authentication and cookies | \`Authorization\`, \`WWW-Authenticate\`, \`Cookie\`, \`Set-Cookie\` |
| CORS and security | \`Access-Control-Allow-Origin\`, \`Content-Security-Policy\`, \`Strict-Transport-Security\` |
| Connection, transfer and proxies | \`Connection\`, \`Transfer-Encoding\`, \`Forwarded\`, \`X-Forwarded-For\`, \`Via\` |
| Client hints and fetch metadata | \`Accept-CH\`, \`Sec-CH-UA\`, \`Sec-Fetch-Site\` |
| WebSocket and diagnostics | \`Sec-WebSocket-Key\`, \`Server-Timing\`, \`traceparent\` |

- Every row gives the direction (request, response or both), a one-sentence meaning, a realistic example and the defining document: RFC 9110 for HTTP semantics, RFC 9111 for caching, RFC 6265 for cookies, the Fetch and HTML standards, CSP and others, with a section number for the core RFCs.
- **deprecated** marks headers that still turn up but should not be sent by new code, among them \`Pragma\`, \`Warning\`, \`X-XSS-Protection\`, \`Expect-CT\`, \`Public-Key-Pins\` and \`Feature-Policy\`.
- **Non-standard** in the Spec column marks headers that no standard defines but that are widely used, such as \`X-Forwarded-For\` and \`X-Request-ID\`.

What it does not do:

- It is not the complete IANA field name registry, which is longer. Rare and WebDAV-only headers are left out, as are most vendor-specific ones.
- It does not list every directive or value a header accepts. One example is shown for each.
- It does not send a request or inspect the headers of a live site.

## Example

\`\`\`
Filter: rfc 9111
→ Cache-Control   Request and response   public, max-age=31536000, immutable
→ Expires         Response               Wed, 21 Oct 2015 07:28:00 GMT
→ Age             Response               3600
→ Pragma          Request                no-cache        deprecated
→ Warning         Request and response   110 - "Response is Stale"   deprecated
\`\`\`

## Privacy

The table is part of the page. Filtering runs in the browser; no request is made and nothing is stored.`,
    faq: [
      {
        q: 'What is the difference between request and response headers?',
        a: 'Request headers are sent by the client and describe what it wants and can accept, such as Accept, Authorization and Cookie. Response headers are sent by the server and describe the result, such as Location, Set-Cookie and ETag. A few, including Content-Type and Cache-Control, are used in both.',
      },
      {
        q: 'Are HTTP header names case sensitive?',
        a: 'No. Field names are case-insensitive, so Content-Type and content-type are the same header, and HTTP/2 and HTTP/3 always send names in lowercase. Values can be case-sensitive, depending on the header.',
      },
      {
        q: 'Which HTTP headers are deprecated?',
        a: 'Pragma (use Cache-Control), Warning, Accept-Charset, Content-MD5 and Digest (replaced by Content-Digest and Repr-Digest), X-XSS-Protection, Expect-CT, Public-Key-Pins, Feature-Policy (now Permissions-Policy), Report-To (now Reporting-Endpoints) and DNT. Type "deprecated" in the filter to list them.',
      },
      {
        q: 'What does the X- prefix on a header mean?',
        a: 'It was a convention for experimental or private headers. RFC 6648 retired the convention in 2012 because such headers kept becoming permanent, but many remain in everyday use, including X-Forwarded-For, X-Content-Type-Options and X-Frame-Options.',
      },
    ],
  },

  countryCodes: {
    title: 'Country Codes',
    seo: 'Country Codes: ISO Alpha-2, Alpha-3 and Dialling | XUtil',
    body: `A searchable table of countries with their ISO 3166-1 alpha-2 and alpha-3 codes, dialling code, capital, continent, currency and flag emoji.

## How to use

1. Type in the filter: a name (\`India\`), an alpha-2 code (\`DE\`), an alpha-3 code (\`GBR\`), a dialling code (\`+81\` or \`81\`), a capital, a continent or a currency code (\`EUR\`). An exact code match is listed first.
2. Click any code to copy it: alpha-2, alpha-3, dialling code or currency.

## What it does

| Column | Contents |
| --- | --- |
| Country | Flag emoji, English name and, where it differs, the name in the local language |
| Alpha-2 | The two-letter ISO 3166-1 code: \`IN\`, \`US\`, \`GB\` |
| Alpha-3 | The three-letter ISO 3166-1 code: \`IND\`, \`USA\`, \`GBR\` |
| Dialling code | The international calling code with its plus sign: \`+91\` |
| Capital | The capital city in English |
| Continent | One of Africa, Antarctica, Asia, Europe, North America, Oceania, South America |
| Currency | The ISO 4217 code or codes: \`INR\` |

- The rows come from the open-source countries-list package: about 250 countries and territories. Nothing in the table is typed by hand.
- Territories with their own ISO code are listed separately from the state they belong to, for example Guernsey, Puerto Rico and Hong Kong.
- A few rows have more than one dialling code or currency; all of them are shown. A dash means the package has no value, as for the capital of Antarctica.
- Kosovo is listed under \`XK\`, a user-assigned code that is not part of the official ISO list, and is labelled as such.

What it does not do:

- It has no ISO 3166-1 numeric codes, no ISO 3166-2 subdivision codes, no time zones and no population figures.
- It does not validate or format phone numbers. The dialling code is the country prefix only.
- It does not draw the flags. They are emoji, so they depend on your system: Windows has no flag emoji, and Chrome and Edge there show the two letters instead.

## Example

\`\`\`
Filter: +81
→ 🇯🇵 Japan (日本)   JP   JPN   +81   Tokyo   Asia   JPY
\`\`\`

## Privacy

The table is part of the page. Filtering and copying run in the browser; no request is made and nothing is stored.`,
    faq: [
      {
        q: 'What is the difference between alpha-2 and alpha-3 country codes?',
        a: 'Both come from ISO 3166-1 and identify the same countries. Alpha-2 codes have two letters (IN, DE) and are the ones used in locale tags such as en-GB and in most country domains; alpha-3 codes have three letters (IND, DEU) and are easier to recognise at a glance.',
      },
      {
        q: 'Why is the country code for the United Kingdom GB and not UK?',
        a: 'ISO 3166-1 assigns GB, from Great Britain, with GBR as the three-letter form. UK is reserved at the request of the United Kingdom and is used for the .uk domain, but it is not the official code.',
      },
      {
        q: 'What is the country code for India?',
        a: 'India is IN in alpha-2 and IND in alpha-3. Its dialling code is +91 and its currency code is INR.',
      },
      {
        q: 'Is the dialling code the same as the ISO country code?',
        a: 'No. ISO codes are letters assigned by ISO 3166; dialling codes are numbers assigned by the ITU. A dialling code can be shared: +1 covers the United States, Canada and much of the Caribbean, and +7 covers Russia and Kazakhstan.',
      },
    ],
  },

  currencyCodes: {
    title: 'Currency Codes',
    seo: 'Currency Codes: ISO 4217 List with Symbols | XUtil',
    body: `A searchable table of ISO 4217 currency codes with the name of each currency, its symbol, the number of decimal places and the countries that use it.

## How to use

1. Type in the filter: a code (\`EUR\`), part of a name (\`dollar\`), a symbol (\`£\`) or a country (\`Switzerland\`). An exact code match is listed first.
2. Click a code to copy it.

## What it does

| Column | Contents |
| --- | --- |
| Code | The three-letter ISO 4217 code: \`USD\`, \`EUR\`, \`JPY\` |
| Currency | The English name: US Dollar, Euro, Japanese Yen |
| Symbol | The short symbol used when formatting in English: \`$\`, \`€\`, \`¥\`. A dash means the currency has no symbol of its own |
| Decimals | How many decimal places an amount is formatted with: 2 for most, 0 for the yen, 3 for the Kuwaiti dinar |
| Used in | The countries and territories that list the currency |

- The table is built from your browser's own data. The codes come from \`Intl.supportedValuesOf('currency')\`, the names from \`Intl.DisplayNames\`, the symbol and decimals from \`Intl.NumberFormat\`, and the countries from the open-source countries-list package. Nothing is typed by hand.
- Because the list is the browser's, it can differ slightly between browsers and versions, and it may keep a code for a while after a country has changed currency.
- Several currencies share a symbol. The US, Canadian and Australian dollars all show \`$\`, which is why the code is the safe thing to store.
- Browsers format a few currencies with fewer decimals than ISO 4217 defines, because the small unit is not used in practice. Where that happens the ISO figure is shown under the browser's: the Iraqi dinar is formatted with none and has three in ISO 4217.

What it does not do:

- It has no exchange rates and does not convert amounts.
- It does not show the three-digit ISO numeric codes, such as 840 for the US dollar.
- It does not work in a browser without \`Intl.supportedValuesOf\`, which browsers have had since early 2022. The page says so there instead of showing a table.

## Example

\`\`\`
Filter: chf
→ CHF   Swiss Franc   —   2   Liechtenstein, Switzerland
\`\`\`

## Privacy

The currency data comes from your browser and from a file that is part of the page. Filtering and copying run in the browser; no request is made and nothing is stored.`,
    faq: [
      {
        q: 'What is ISO 4217?',
        a: 'It is the international standard for currency codes. It gives each currency a three-letter code such as USD, a three-digit number and a count of decimal places. The first two letters are usually the country code and the third the initial of the currency: US plus D for dollar.',
      },
      {
        q: 'Which currencies have no decimal places?',
        a: 'In ISO 4217 the Japanese yen (JPY), South Korean won (KRW), Vietnamese dong (VND), Chilean peso (CLP), Icelandic króna (ISK) and the CFA and CFP francs (XAF, XOF, XPF) have none. A few have three, including the Kuwaiti dinar (KWD), Bahraini dinar (BHD) and Omani rial (OMR).',
      },
      {
        q: 'What is the difference between a currency code and a currency symbol?',
        a: 'A code identifies exactly one currency: USD, CAD and AUD are different. A symbol is for display and is often shared: all three of those are written with $. Store and exchange the code, and show the symbol to people.',
      },
      {
        q: 'What do currency codes starting with X mean?',
        a: 'They are not tied to a single country. XAF and XOF are the two CFA francs, XCD is the East Caribbean dollar, XPF is the CFP franc and XDR is the Special Drawing Right of the IMF. ISO 4217 also has XAU for gold, XTS for testing and XXX for no currency, which a browser may leave out of its list.',
      },
    ],
  },

  keyCode: {
    title: 'JavaScript Key Code Viewer',
    seo: 'JavaScript Key Code Viewer: key, code, keyCode | XUtil',
    body: `Press any key to see its JavaScript event.key, event.code, keyCode, which, location and modifier state, with a reference table of common key codes.

## How to use

1. Click the capture area, or move to it with Tab. It says "Listening" while it has focus.
2. Press a key or a combination. The large number is \`keyCode\`; the list under it has every value with its own Copy button.
3. Recent keys keeps the last ten presses. Clear empties both.
4. To leave with the keyboard, press Tab to move on or Escape to let go of the area. Both are shown like any other key, and they still work.

## What it does

| Value | Meaning |
| --- | --- |
| \`event.key\` | What the key produces with the current layout and modifiers: \`a\`, \`A\`, \`Enter\`, \`ArrowLeft\` |
| \`event.code\` | The physical key, whatever the layout: \`KeyA\`, \`Digit1\`, \`ShiftLeft\` |
| \`event.keyCode\`, \`event.which\` | The legacy numbers. Deprecated, and different between browsers for a few keys, but still needed to read old code |
| \`event.location\` | 0 standard, 1 left, 2 right, 3 number pad. It tells the two Shift keys apart |
| Modifiers | Which of \`ctrlKey\`, \`shiftKey\`, \`altKey\` and \`metaKey\` were true |
| \`event.repeat\` | \`true\` while a key is held down and repeating |

- The values come from the \`keydown\` event, read only while the capture area has focus. Other keys are stopped from scrolling the page or triggering a browser shortcut while you are in the area.
- The Common keys table lists \`key\`, \`code\` and \`keyCode\` for the keys people look up most, for a US layout, with the values that differ in Firefox.

What it does not do:

- It does not read \`keyup\` or \`keypress\` events, or mouse buttons.
- It needs a physical keyboard. A phone's on-screen keyboard does not open for the capture area.
- It cannot see shortcuts the operating system or browser keeps for itself, such as Alt+Tab or Ctrl+W.

## Example

\`\`\`
Press Shift + A

event.key                    A
event.code                   KeyA
event.keyCode (deprecated)   65
event.which (deprecated)     65
event.location               0 (Standard)
Modifiers                    shiftKey
event.repeat                 false
\`\`\`

## Privacy

Key presses are read only while the capture area has focus. They are shown on the page and kept in memory until you clear them or leave; nothing is sent anywhere or stored.`,
    faq: [
      {
        q: 'What is the difference between event.key and event.code?',
        a: 'event.key is the meaning of the key and depends on the layout and modifiers; event.code is the physical position. On a French AZERTY keyboard the key labelled A gives key "a" but code "KeyQ". Use key for shortcuts named after a character and code for position-based controls such as WASD.',
      },
      {
        q: 'Is keyCode deprecated in JavaScript?',
        a: 'Yes. Both event.keyCode and event.which are deprecated in the UI Events standard, although browsers still support them. New code should use event.key or event.code.',
      },
      {
        q: 'What is the keyCode for Enter?',
        a: 'Enter is 13. Other common ones are Backspace 8, Tab 9, Escape 27, Space 32 and the arrow keys 37 to 40 in the order left, up, right, down.',
      },
      {
        q: 'Why is keyCode 229?',
        a: 'A keyCode of 229 means an input method editor is processing the key, as happens when typing Chinese, Japanese or Korean and with many on-screen keyboards. The real key is not reported; check event.isComposing and wait for the input event.',
      },
    ],
  },

  userAgentParser: {
    title: 'User Agent Parser',
    seo: 'User Agent Parser: Browser, OS and Device Type | XUtil',
    body: `Parse a user-agent string into browser, rendering engine, operating system and device type, starting with the string that your own browser sends.

## How to use

1. The box opens with your browser's own user-agent string, and "Parsed from the string" shows what it says.
2. Paste any other string, or pick one from Samples. The result updates as you type.
3. Use mine puts your own string back. Every row has a Copy button.
4. "Client hints from this browser" shows what \`navigator.userAgentData\` reports, where the browser has it.

## What it does

| Row | Examples |
| --- | --- |
| Browser and version | Chrome 131.0.0.0, Safari 18.1, Firefox 133.0, Googlebot 2.1 |
| Engine and version | Blink, WebKit 605.1.15, Gecko |
| Operating system and version | Windows NT 10.0 (10), macOS 10.15.7 (Catalina), iOS 18.1, Android 10 |
| Platform type | desktop, mobile, tablet, tv or bot, where the string makes it clear |
| Device vendor and model | Apple iPhone, where the string names one |

- Parsing is done by the open-source bowser library, which matches the string against rules for well-known browsers and crawlers. A client it has no rule for comes back as "Nothing recognised".
- The client hints panel lists the browser brands, the mobile flag and the platform, plus the platform version, architecture, bitness, model and full version list. Chromium-based browsers such as Chrome and Edge provide these on HTTPS pages; a browser without the API gets a note saying so.

What it does not do:

- It cannot check that the string is true. Any client can send any user-agent, so a string that says Googlebot is not proof of Googlebot.
- It cannot recover what browsers no longer put in the string. Chrome reports only the major version, Windows 11 still says Windows NT 10.0, a Mac stays at version 10.15, and Chrome on Android gives the model as K. The parsed result repeats those frozen values.
- It does not detect bots that do not name themselves, and it does not process log files in bulk.

## Example

\`\`\`
Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1

Browser            Safari
Browser version    18.1
Engine             WebKit
Engine version     605.1.15
Operating system   iOS
OS version         18.1
Platform type      mobile
Device vendor      Apple
Device model       iPhone
\`\`\`

## Privacy

Your user-agent string and client hints are read from your own browser and parsed on the page. Nothing you paste is sent to a server, and nothing is stored.`,
    faq: [
      {
        q: 'What is my user agent?',
        a: 'It is the line of text your browser sends in the User-Agent header of every request, naming the browser, its engine and the operating system. This page shows yours in the box when it opens.',
      },
      {
        q: 'Why do user agents start with Mozilla/5.0?',
        a: 'For compatibility. In the 1990s sites sent their better pages only to Netscape, whose code name was Mozilla, so other browsers added the word to get the same pages. The habit stuck, which is also why Chrome mentions Safari and "like Gecko".',
      },
      {
        q: 'Can a user agent be faked?',
        a: 'Yes. Browser developer tools, extensions and command-line clients can send any string, so a user-agent must not be used for security decisions. To confirm a crawler such as Googlebot, check the IP address with a reverse DNS lookup.',
      },
      {
        q: 'Why does my user agent say Windows 10 on Windows 11?',
        a: 'Browsers froze the platform part of the string to reduce fingerprinting, so Windows 10 and 11 both report Windows NT 10.0. Chromium-based browsers expose the real version through the Sec-CH-UA-Platform-Version client hint instead.',
      },
    ],
  },
};
