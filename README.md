# ⚙️ XUtil

**[xutil.in](https://xutil.in)** is a free, privacy-first toolbox of developer tools that run entirely in your browser: JSON, JWT, Base64, PDF, image, regex, cron, unit converters and more. No ads, no signups, and nothing you paste is uploaded.

[![XUtil home page](docs/screenshot.png)](https://xutil.in)

---

## 💡 Why XUtil?

Most "free" online tools come at a hidden cost:
- Intrusive ads and popups  
- Data tracking and analytics  
- Account walls just to get results  
- Sluggish performance and bloated interfaces  

**XUtil fixes all that.**  
Whether you're debugging JSON at 2AM or whipping up a UUID between meetings, XUtil is your always-ready, always-private companion.

---

## 🚀 Features

- **Privacy-First:** Every tool runs in the browser, so your inputs never leave your device. No cookies; page views are counted with cookieless Cloudflare Web Analytics  
- **Fast as Lightning:** Built with performance in mind. Tools load instantly  
- **Ad-Free & Account-Free:** No signups. No ads. No BS  
- **Dev-First UX:** Tailored for developers who just want tools that work  
- **Fun Included:** From Morse code to Pig Latin, utility meets personality  

---

## 🧰 Tech Stack

- **Frontend:** React + TypeScript + Vite  
- **Styling:** Tailwind CSS, tokens in `src/index.css`  
- **Hosting:** Vercel. `vercel.json` pins no trailing slash and holds the 308 redirects from old tool URLs (generated from the registry); `npm run build` prerenders every route into `dist/<tool>/index.html` (`scripts/prerender.mjs`) so crawlers get the full page without running JavaScript  
- **Analytics:** Cloudflare Web Analytics, one beacon tag in `index.html`; visitors and per-tool pageviews at dash.cloudflare.com

## 🗂️ How the frontend is organised

- `src/data/tools.ts` — the registry. Every tool is one entry (id, name, category, signature, blurb, SEO key, lazy import). The sidebar, index, command palette, router, breadcrumb and sitemap all read from it, so adding a tool is one entry plus one page file.
- `src/ui/` — the primitives every page is built from: `Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output` (read-only result with Copy/Download built in), `KeyValueList`, `Callout`, `Stat`, `FileDrop`, `Dialog`, `Button`.
- `src/components/` — the shell: `Layout` (sidebar + topbar + content), `Sidebar`, `Topbar`, `CommandPalette` (⌘K / Ctrl K from anywhere), `ToolPage` (the frame every tool renders inside: title, signature, related tools, explainer).
- `src/pages/<category>/` — one file per tool. Pages render `<ToolPage id="…">` and compose primitives; synchronous tools compute as you type, so there are no Convert buttons.
- `.tastemaker/` — the design lock (palette, type, spacing, motion) and decision log for the current look.

---

## 🛠️ Available Tools

<!-- tools:start -->
136 tools in 13 categories. Each links to its page on [xutil.in](https://xutil.in).

### [JSON & data](https://xutil.in/json-tools)

- [JSON Formatter & Validator](https://xutil.in/json-formatter): Validate, pretty-print or minify JSON.
- [JSON Diff](https://xutil.in/json-diff): Compare two JSON documents, ignoring key order and formatting.
- [JSONPath Tester](https://xutil.in/jsonpath-tester): Query JSON with a JSONPath expression.
- [XML to JSON Converter](https://xutil.in/xml-to-json): Convert between XML and JSON, from text or a file.
- [YAML to JSON Converter](https://xutil.in/yaml-to-json): Convert between YAML and JSON, from text or a file.
- [CSV to JSON Converter](https://xutil.in/csv-to-json): Convert between CSV and JSON, from text or a file.
- [JSON to TypeScript](https://xutil.in/json-to-typescript): Infer TypeScript interfaces from a JSON sample.
- [JSON to Python Dataclass](https://xutil.in/json-to-python): Infer Python dataclasses from a JSON sample.
- [JSON to Pydantic Model](https://xutil.in/json-to-pydantic): Infer Pydantic models from a JSON sample.
- [JSON to Go Struct](https://xutil.in/json-to-go): Infer Go structs with json tags from a JSON sample.
- [JSON to Rust Struct](https://xutil.in/json-to-rust): Infer Rust structs with serde derives from a JSON sample.
- [JSON to Kotlin](https://xutil.in/json-to-kotlin): Infer Kotlin data classes from a JSON sample.
- [JSON to C# Class](https://xutil.in/json-to-csharp): Infer C# classes from a JSON sample.
- [JSON to Zod Schema](https://xutil.in/json-to-zod): Infer Zod schemas and their TypeScript types from a JSON sample.
- [JSON to Java Class](https://xutil.in/json-to-java): Infer Java records, ready for Jackson, from a JSON sample.
- [JSON to Swift Struct](https://xutil.in/json-to-swift): Infer Swift Codable structs from a JSON sample.
- [JSON to PHP Class](https://xutil.in/json-to-php): Infer PHP 8 classes with typed, promoted properties from a JSON sample.
- [TOML to JSON Converter](https://xutil.in/toml-to-json): Convert between TOML and JSON, from text or a file.
- [.env to JSON Converter](https://xutil.in/env-to-json): Convert between .env files and JSON, from text or a file.
- [JSON Schema Generator](https://xutil.in/json-schema-generator): Infer a draft 2020-12 JSON Schema from a JSON sample.
- [JSON Schema Validator](https://xutil.in/json-schema-validator): Check a JSON document against a JSON Schema and list every error.

### [Encode & decode](https://xutil.in/encode-decode-tools)

- [Base64 Encoder / Decoder](https://xutil.in/base64): Base64, Base32 and Base58 in both directions.
- [JWT Decoder](https://xutil.in/jwt-decoder): Read a token’s header and payload without sending it anywhere.
- [URL Encoder / Decoder](https://xutil.in/url-encoder): Percent-encode text for URLs, or decode it back.
- [URL Parser](https://xutil.in/url-parser): Break a URL into host, path, query and fragment.
- [HTML Entities](https://xutil.in/html-entities): Escape &, < and > for HTML, or unescape them.
- [Base64 Image Encoder](https://xutil.in/image-to-base64): Image to a Base64 data URL for CSS or HTML, or decode one back.
- [Text to Binary / Hex Converter](https://xutil.in/text-to-binary): Text to binary, hex, octal or decimal, and back.
- [Base Number Converter](https://xutil.in/number-base-converter): Binary, octal, decimal, hex and any base up to 36.
- [Morse Code Translator](https://xutil.in/morse-code-translator): Text to dots and dashes, and back.
- [ROT13 / Caesar Cipher](https://xutil.in/caesar-cipher): Shift letters by any amount, or ROT13 in one click.
- [SAML Decoder](https://xutil.in/saml-decoder): Decode a SAMLRequest or SAMLResponse to readable XML, with issuer, NameID, conditions and attributes.

### [Security & IDs](https://xutil.in/security-tools)

- [Password Generator](https://xutil.in/password-generator): Random passwords with length and character-set controls.
- [Hash Generator](https://xutil.in/hash-generator): MD5, SHA-1, SHA-256, SHA-384, SHA-512 and HMAC for text or a file.
- [Bcrypt Generator](https://xutil.in/bcrypt-generator): Hash a password with bcrypt, or check one against a hash.
- [AES Encrypt / Decrypt](https://xutil.in/aes-encryption): Encrypt text with a passphrase using AES-256-GCM, or decrypt it.
- [UUID / GUID Generator](https://xutil.in/uuid-generator): One or many UUIDs, version 4 or 7.
- [ULID Generator](https://xutil.in/ulid-generator): Sortable 26-character IDs with a time prefix.
- [Random Number Generator](https://xutil.in/random-number-generator): Random integers in a range, one or many, with or without repeats.
- [Certificate Decoder](https://xutil.in/certificate-decoder): Read an X.509 certificate or CSR: subject, issuer, expiry, SANs, key and fingerprints.
- [JWT Encoder & Verifier](https://xutil.in/jwt-encoder): Sign a JWT with HS256, HS384 or HS512, or verify a token against a secret or public key.
- [TOTP Code Generator](https://xutil.in/totp-generator): The current 2FA code for a Base32 secret or otpauth URI, and new secrets with a QR code.
- [RSA & SSH Key Generator](https://xutil.in/rsa-key-generator): RSA key pairs, and Ed25519 where the browser supports it, as PEM and OpenSSH files.

### [Date & time](https://xutil.in/date-time-tools)

- [Unix Timestamp Converter](https://xutil.in/unix-timestamp-converter): Epoch seconds or milliseconds to a readable date, and back.
- [Epoch Clock](https://xutil.in/current-unix-timestamp): The current Unix timestamp, live, in seconds and milliseconds.
- [Timezone Converter](https://xutil.in/timezone-converter): Convert a time between cities, with DST handled.
- [Days Between Dates](https://xutil.in/days-between-dates): The exact time between two dates, in days, weeks, months and years.
- [Age Calculator](https://xutil.in/age-calculator): Exact age in years, months and days, and the next birthday.
- [Cron Expression Generator](https://xutil.in/cron-expression-generator): Describe a schedule in words and get the cron expression.
- [Cron Expression Parser](https://xutil.in/cron-parser): Explain a cron expression in words and list its next run times.

### [Code](https://xutil.in/code-tools)

- [SQL Formatter](https://xutil.in/sql-formatter): Format and indent SQL for any dialect.
- [JavaScript Beautifier](https://xutil.in/javascript-beautifier): Format minified or messy JavaScript into readable code.
- [HTML Formatter](https://xutil.in/html-formatter): Indent and tidy HTML, or strip it down to one line.
- [XML Formatter](https://xutil.in/xml-formatter): Pretty-print or minify XML, with error positions.
- [CSS Minifier / Beautifier](https://xutil.in/css-minifier): Minify CSS, or expand it back to readable rules.
- [HTML to Markdown](https://xutil.in/html-to-markdown): Convert HTML to clean Markdown.
- [Markdown Previewer](https://xutil.in/markdown-preview): Render Markdown as you type.
- [Regex Tester](https://xutil.in/regex-tester): Test a pattern against text with live matches.
- [Regex Cheatsheet](https://xutil.in/regex-cheatsheet): Regular-expression syntax with examples.
- [cURL to Code Converter](https://xutil.in/curl-converter): Turn a curl command into fetch, axios or Python requests code.
- [String Escape / Unescape](https://xutil.in/string-escape): Escape or unescape text for JSON, JavaScript, Python, SQL, CSV, shell and regex.
- [SVG Optimizer](https://xutil.in/svg-optimizer): Shrink SVG files with SVGO and compare the result with the original.
- [SVG to JSX Converter](https://xutil.in/svg-to-jsx): Convert SVG markup to JSX or a typed React component.
- [HTML to JSX Converter](https://xutil.in/html-to-jsx): Convert an HTML fragment to JSX that compiles in React.

### [Text](https://xutil.in/text-tools)

- [Text Compare](https://xutil.in/text-compare): Diff by line, word or character, unified or side by side.
- [Text Case Converter](https://xutil.in/case-converter): camelCase, snake_case, kebab-case, Title Case and more.
- [Word and Character Counter](https://xutil.in/word-counter): Characters, words, lines and bytes.
- [Word Frequency Counter](https://xutil.in/word-frequency-counter): Which words appear most, and how often.
- [Sort Lines](https://xutil.in/sort-lines): Sort lines alphabetically, numerically, by length or reversed.
- [Duplicate Line Remover](https://xutil.in/remove-duplicate-lines): Keep each line once.
- [Whitespace Remover](https://xutil.in/whitespace-remover): Strip line breaks, extra spaces or both.
- [String Reverser / Rotator](https://xutil.in/reverse-string): Reverse a string or rotate it by n characters.
- [Slug Generator](https://xutil.in/slug-generator): Turn a title into a URL-safe slug.
- [Lorem Ipsum Generator](https://xutil.in/lorem-ipsum-generator): Placeholder paragraphs, sentences or words.
- [Find and Replace](https://xutil.in/find-and-replace): Replace every match of plain text or a regular expression, with the matches highlighted.
- [Email and URL Extractor](https://xutil.in/email-extractor): Pull every email address and link out of text, plus IP addresses and phone numbers on request.
- [Invisible Character Detector](https://xutil.in/invisible-character-detector): Reveal and remove zero-width spaces, direction controls and other hidden Unicode characters.
- [Markdown Table Generator](https://xutil.in/markdown-table-generator): Turn CSV, spreadsheet cells or JSON into a Markdown table, or a table back into CSV.

### [Calculators](https://xutil.in/calculators)

- [PX to REM Converter](https://xutil.in/px-to-rem): Pixels to rem, em and points at any base font size, and back.
- [Percentage Calculator](https://xutil.in/percentage-calculator): Percent of a number, percentage change, and a value plus or minus a percentage.
- [Aspect Ratio Calculator](https://xutil.in/aspect-ratio-calculator): Simplify a width and height to a ratio such as 16:9, and scale to a new size.
- [Download Time Calculator](https://xutil.in/download-time-calculator): How long a file takes to transfer at a given speed, or the speed a deadline needs.

### [Units & measures](https://xutil.in/unit-converters)

- [Angle Converter](https://xutil.in/angle-converter): Degrees, radians, gradians and turns.
- [Area Converter](https://xutil.in/area-converter): Square metres, feet, acres and hectares.
- [Bits to Bytes Converter](https://xutil.in/bits-to-bytes): Bits, bytes and every prefix up to petabytes.
- [Energy Converter](https://xutil.in/energy-converter): Joules, calories, kilowatt-hours and BTU.
- [Frequency Converter](https://xutil.in/frequency-converter): Hertz, kilohertz, megahertz and RPM.
- [Fuel Economy Converter](https://xutil.in/fuel-economy-converter): Miles per gallon, km per litre and litres per 100 km.
- [Length Converter](https://xutil.in/length-converter): Metres, feet, miles, inches and nautical miles.
- [Power Converter](https://xutil.in/power-converter): Watts, kilowatts and horsepower.
- [Pressure Converter](https://xutil.in/pressure-converter): Pascals, bar, PSI and atmospheres.
- [Speed Converter](https://xutil.in/speed-converter): km/h, mph, knots and metres per second.
- [Temperature Converter](https://xutil.in/temperature-converter): Celsius, Fahrenheit and Kelvin.
- [Time Unit Converter](https://xutil.in/time-unit-converter): Seconds, minutes, hours, days and beyond.
- [Volume Converter](https://xutil.in/volume-converter): Litres, gallons, pints and cubic metres.
- [Weight Converter](https://xutil.in/weight-converter): Kilograms, pounds, ounces and stone.

### [Images & colour](https://xutil.in/image-tools)

- [QR Code Generator](https://xutil.in/qr-code-generator): QR codes for text, links, Wi-Fi and contacts.
- [Barcode Generator](https://xutil.in/barcode-generator): EAN, UPC, Code 128 and more as SVG or PNG.
- [Barcode / QR Reader](https://xutil.in/barcode-reader): Decode a barcode or QR code from an image.
- [Color Picker](https://xutil.in/color-picker): Pick a colour and copy it in every format.
- [Image Converter](https://xutil.in/image-converter): Convert between PNG, JPEG and WebP, and resize on the way.
- [Contrast Checker](https://xutil.in/contrast-checker): Contrast ratio of text on a background, against WCAG AA and AAA.
- [Favicon Generator](https://xutil.in/favicon-generator): Every favicon size from one image.
- [Image Compressor](https://xutil.in/image-compressor): Shrink a JPEG, PNG or WebP in the browser.
- [Gradient Generator](https://xutil.in/css-gradient-generator): Build a CSS gradient and copy the rule.
- [Box Shadow Generator](https://xutil.in/box-shadow-generator): Tune a shadow and copy the CSS.
- [Image Resizer & Cropper](https://xutil.in/image-resizer): Resize by pixels or percentage and crop with a draggable box.
- [EXIF Viewer & Remover](https://xutil.in/exif-viewer): Read a photo’s camera, date and GPS data, and strip it without re-encoding.
- [SVG to PNG Converter](https://xutil.in/svg-to-png): Render an SVG to PNG, JPEG or WebP at any size, with or without a background.
- [Colour Palette from Image](https://xutil.in/color-palette-from-image): The dominant colours of an image, with their share and CSS or JSON export.

### [PDF](https://xutil.in/pdf-tools)

- [Merge PDF](https://xutil.in/merge-pdf): Join several PDFs into one, in the order you choose.
- [Split PDF](https://xutil.in/split-pdf): Extract pages by range, or split a PDF into one file per page or every N pages.
- [Images to PDF](https://xutil.in/images-to-pdf): One image per page, with page size, orientation and margin.

### [Webmaster](https://xutil.in/webmaster-tools)

- [Meta Tag Generator](https://xutil.in/meta-tag-generator): Title, description, Open Graph and Twitter card tags, with previews.
- [Robots.txt Generator](https://xutil.in/robots-txt-generator): A robots.txt with allow and disallow rules, sitemaps and an AI crawler block.
- [Redirect Generator](https://xutil.in/redirect-generator): 301 and 302 rules for Apache, Nginx, Vercel, Netlify or a meta refresh.
- [UTM Link Builder](https://xutil.in/utm-builder): Add UTM campaign tags to a link, or split a tagged link into fields.

### [Network & reference](https://xutil.in/network-reference-tools)

- [MAC Address Formatter](https://xutil.in/mac-address-formatter): Convert a MAC address to colon, hyphen, Cisco dotted or bare form and inspect its flag bits.
- [CIDR / Subnet Calculator](https://xutil.in/cidr-calculator): Network, broadcast, mask and host count for an IPv4 CIDR block.
- [Chmod Calculator](https://xutil.in/chmod-calculator): File permissions as octal (755) or symbolic (rwxr-xr-x).
- [HTTP Status Codes](https://xutil.in/http-status-codes): Every HTTP status code with what it means and when to use it.
- [MIME Types](https://xutil.in/mime-types): Common MIME types by file extension, searchable.
- [Port Numbers](https://xutil.in/port-numbers): Well-known and registered TCP and UDP ports and the services behind them.
- [ASCII Table](https://xutil.in/ascii-table): Every ASCII character with its decimal, hex, octal, binary and HTML code.
- [Emoji List](https://xutil.in/emoji-list): Every emoji by category: click to copy it, with code points and HTML, JavaScript and CSS escapes.
- [HTTP Headers](https://xutil.in/http-headers): Request and response headers with their meaning, an example value and the defining spec.
- [Country Codes](https://xutil.in/country-codes): ISO 3166-1 country codes with dialling code, capital, continent, currency and flag.
- [Currency Codes](https://xutil.in/currency-codes): ISO 4217 currency codes with name, symbol, decimal places and the countries that use each one.
- [JavaScript Key Code Viewer](https://xutil.in/javascript-keycode): Press a key to see event.key, event.code, keyCode, location and modifiers.
- [User Agent Parser](https://xutil.in/user-agent-parser): Read the browser, engine, operating system and device type out of a user-agent string.

### [Word play](https://xutil.in/word-tools)

- [Palindrome Checker](https://xutil.in/palindrome-checker): Does it read the same backwards?
- [Roman Numeral Converter](https://xutil.in/roman-numeral-converter): 1984 ⇄ MCMLXXXIV.
- [NATO Phonetic Alphabet](https://xutil.in/nato-phonetic-alphabet): Spell text out as Alfa, Bravo, Charlie.
- [Pig Latin Converter](https://xutil.in/pig-latin-translator): English to Pig Latin and back.
- [Numeronym Generator](https://xutil.in/numeronym-generator): internationalization → i18n.
- [Leetspeak Translator](https://xutil.in/leetspeak-translator): Text to l33t and back.
<!-- tools:end -->

---

<a href="https://www.producthunt.com/posts/xutil?embed=true&utm_source=badge-featured&utm_medium=badge&utm_source=badge-xutil" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=969882&theme=light&t=1748242685186" alt="XUtil - A&#0032;minimalist&#0032;one&#0032;stop&#0032;destination&#0032;for&#0032;all&#0032;Dev&#0032;tools | Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>

---

## 🧪 Run Locally

Clone the repository and start the development server:

```bash
git clone https://github.com/RohitPModani/xutil.git
cd xutil
npm install
npm run dev
```

After a deploy that changes pages, `npm run indexnow` tells Bing and other IndexNow search engines which URLs changed.
