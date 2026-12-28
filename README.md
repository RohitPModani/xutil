<p align="center">
  <a href="https://xutil.in">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="public/cog_dark.svg">
      <img src="public/cog_light.svg" alt="XUtil logo" width="72" height="72">
    </picture>
  </a>
</p>

<h1 align="center">XUtil</h1>

<p align="center">
  176 free developer tools that run entirely in your browser. Nothing you paste is uploaded.<br>
  <a href="https://xutil.in"><strong>xutil.in</strong></a> · <a href="https://xutil.in/guides">Guides</a> · <a href="#-self-host">Self-host</a> · <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/RohitPModani/xutil" alt="MIT licence"></a>
  <a href="https://github.com/RohitPModani/xutil/actions/workflows/ci.yml"><img src="https://github.com/RohitPModani/xutil/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/RohitPModani/xutil/releases"><img src="https://img.shields.io/github/v/release/RohitPModani/xutil?sort=date" alt="Latest release"></a>
  <a href="https://github.com/RohitPModani/xutil/stargazers"><img src="https://img.shields.io/github/stars/RohitPModani/xutil?style=flat" alt="GitHub stars"></a>
</p>

[![XUtil home page](docs/screenshot.png)](https://xutil.in)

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
- **Works Offline:** Once loaded, the site keeps working without a connection (it's a PWA)  
- **Fun Included:** From Morse code to Pig Latin, utility meets personality

---

## 🐳 Self-host

XUtil is a static site, so it runs anywhere. The Docker image serves the same build as xutil.in behind nginx, without the site's analytics beacon.

```bash
docker run -d --name xutil --restart unless-stopped -p 8080:80 ghcr.io/rohitpmodani/xutil:latest
```

Then open http://localhost:8080. Images are published for `linux/amd64` and `linux/arm64` (Raspberry Pi, Apple silicon) with each release.

With Docker Compose:

```yaml
services:
  xutil:
    image: ghcr.io/rohitpmodani/xutil:latest
    container_name: xutil
    restart: unless-stopped
    ports:
      - "8080:80"
```

To build it yourself, clone the repo and run `docker build -t xutil .`. Without Docker, `npm ci && npm run build` produces a `dist/` folder you can serve from any static host; `nginx/default.conf` shows the URL rules it expects.

---

## 🛠️ Available Tools

<!-- tools:start -->
176 tools in 13 categories. Each links to its page on [xutil.in](https://xutil.in).

### [JSON & data](https://xutil.in/json-tools)

- [JSON Formatter & Validator](https://xutil.in/json-formatter): Validate, pretty-print or minify JSON without changing a value.
- [JSON Diff](https://xutil.in/json-diff): Compare two JSON documents, ignoring key order and formatting.
- [JSONPath Tester](https://xutil.in/jsonpath-tester): Query JSON with a JSONPath expression.
- [XML to JSON Converter](https://xutil.in/xml-to-json): Convert between XML and JSON, from text or a file.
- [JSON to XML Converter](https://xutil.in/json-to-xml): Build an XML document from JSON, with attributes, repeated elements and escaping handled.
- [YAML to JSON Converter](https://xutil.in/yaml-to-json): Convert between YAML and JSON, from text or a file.
- [JSON to YAML Converter](https://xutil.in/json-to-yaml): Rewrite JSON as block-style YAML for config files and manifests.
- [CSV to JSON Converter](https://xutil.in/csv-to-json): Convert between CSV and JSON, from text or a file.
- [JSON to CSV Converter](https://xutil.in/json-to-csv): Flatten a JSON array of objects into CSV rows, with a delimiter of your choice.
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
- [JSON Key Sorter](https://xutil.in/json-sort-keys): Sort the keys of every object in a JSON document alphabetically, ascending or descending.
- [JSON Flattener](https://xutil.in/json-flatten): Flatten nested JSON into one level of path keys such as a.b[0].c.
- [JSON Unflattener](https://xutil.in/json-unflatten): Turn an object of path keys such as a.b[0].c back into nested JSON objects and arrays.
- [JSON Viewer](https://xutil.in/json-viewer): Browse JSON as a collapsible tree, search it, and copy the JSONPath of any node.
- [JSON to SQL Converter](https://xutil.in/json-to-sql): Turn a JSON array of objects into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server.
- [CSV to SQL Converter](https://xutil.in/csv-to-sql): Turn CSV with a header row into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server.
- [CSV to TSV Converter](https://xutil.in/csv-to-tsv): Convert between CSV and TSV, with fields quoted correctly for each.
- [CSV Viewer](https://xutil.in/csv-viewer): View CSV as a table you can sort, filter and export.

### [Encode & decode](https://xutil.in/encode-decode-tools)

- [Base64 Encoder / Decoder](https://xutil.in/base64): Base64, Base32 and Base58 in both directions, plus Nano’s Base32 for keys in hex.
- [JWT Decoder](https://xutil.in/jwt-decoder): Read a token’s header and payload, and check its signature.
- [URL Encoder / Decoder](https://xutil.in/url-encoder): Percent-encode text for URLs, or decode it back.
- [URL Parser](https://xutil.in/url-parser): Break a URL into host, path, query and fragment.
- [HTML Entities](https://xutil.in/html-entities): Escape &, < and > for HTML, or unescape them.
- [Base64 Image Encoder](https://xutil.in/image-to-base64): Image to a Base64 data URL for CSS or HTML, or decode one back.
- [Base64 to Image Converter](https://xutil.in/base64-to-image): Turn a Base64 string or data URL back into an image you can see and download.
- [Text to Binary / Hex Converter](https://xutil.in/text-to-binary): Text to binary, hex, octal or decimal, and back.
- [Base Number Converter](https://xutil.in/number-base-converter): Binary, octal, decimal, hex and any base up to 36.
- [Morse Code Translator](https://xutil.in/morse-code-translator): Text to dots and dashes, and back.
- [ROT13 / Caesar Cipher](https://xutil.in/caesar-cipher): Shift letters by any amount, or ROT13 in one click.
- [SAML Decoder](https://xutil.in/saml-decoder): Decode a SAMLRequest or SAMLResponse to readable XML, with issuer, NameID, conditions and attributes.
- [Unicode Inspector](https://xutil.in/unicode-inspector): See the code point, UTF-8 bytes, UTF-16 units, escapes, category, script and block of every character in a text.
- [Hex Viewer](https://xutil.in/hex-viewer): Open any file and read its bytes as a hex dump with offsets and an ASCII column, a page at a time.

### [Security & IDs](https://xutil.in/security-tools)

- [Password Generator](https://xutil.in/password-generator): Random passwords with length and character-set controls.
- [Hash Generator](https://xutil.in/hash-generator): MD5, SHA-1, SHA-2 and HMAC for text or a file, with a checksum comparison.
- [Bcrypt Generator](https://xutil.in/bcrypt-generator): Hash a password with bcrypt, or check one against a hash.
- [AES Encrypt / Decrypt](https://xutil.in/aes-encryption): Encrypt text with a passphrase using AES-256-GCM, or decrypt it.
- [UUID / GUID Generator](https://xutil.in/uuid-generator): Create UUIDs, version 4, 5 or 7, and inspect existing ones.
- [ULID Generator](https://xutil.in/ulid-generator): Sortable 26-character IDs with a time prefix.
- [Random Number Generator](https://xutil.in/random-number-generator): Random integers in a range, one or many, with or without repeats.
- [Certificate Decoder](https://xutil.in/certificate-decoder): Read an X.509 certificate or CSR: subject, issuer, expiry, SANs, key and fingerprints.
- [JWT Encoder & Verifier](https://xutil.in/jwt-encoder): Sign a JWT with HS256, HS384 or HS512, or verify a token against a secret or public key.
- [TOTP Code Generator](https://xutil.in/totp-generator): The current 2FA code for a Base32 secret or otpauth URI, and new secrets with a QR code.
- [RSA & SSH Key Generator](https://xutil.in/rsa-key-generator): RSA key pairs, and Ed25519 where the browser supports it, as PEM and OpenSSH files.
- [Htpasswd Generator](https://xutil.in/htpasswd-generator): Create .htpasswd lines with bcrypt, Apache MD5 or SHA-1, or check a password against one.
- [Argon2 Hash Generator](https://xutil.in/argon2-hash-generator): Hash a password with Argon2id, Argon2i or Argon2d, or check one against a hash.
- [Nano ID Generator](https://xutil.in/nanoid-generator): Nano IDs of any length from a preset or custom alphabet, with entropy and collision odds.
- [Passphrase Generator](https://xutil.in/passphrase-generator): Random-word passphrases of 3 to 12 words, with the entropy shown.

### [Date & time](https://xutil.in/date-time-tools)

- [Unix Timestamp Converter](https://xutil.in/unix-timestamp-converter): Epoch seconds or milliseconds to a readable date, and back.
- [Epoch Clock](https://xutil.in/current-unix-timestamp): The current Unix timestamp, live, in seconds and milliseconds.
- [Timezone Converter](https://xutil.in/timezone-converter): Convert a time between cities, with DST handled.
- [Days Between Dates](https://xutil.in/days-between-dates): The exact time between two dates, in days, weeks, months and years.
- [Age Calculator](https://xutil.in/age-calculator): Exact age in years, months and days, and the next birthday.
- [Cron Expression Generator](https://xutil.in/cron-expression-generator): Describe a schedule in words and get the cron expression.
- [Cron Expression Parser](https://xutil.in/cron-parser): Explain a cron expression in words and list its next run times.
- [Date Calculator](https://xutil.in/date-calculator): Add or subtract time from a date in any time zone, and count business days.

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
- [Mermaid Diagram Editor](https://xutil.in/mermaid-diagram-editor): Write Mermaid code, see the diagram as you type and export it as SVG or PNG.
- [Docker Run to Compose Converter](https://xutil.in/docker-run-to-compose): Turn docker run commands into a Compose file, or a Compose file into docker run commands.
- [YAML Formatter & Validator](https://xutil.in/yaml-formatter): Check YAML for syntax errors and re-indent it consistently.
- [Gitignore Generator](https://xutil.in/gitignore-generator): One .gitignore from templates for languages, frameworks, editors and operating systems.
- [Semver Calculator](https://xutil.in/semver-calculator): Parse and compare versions, test them against an npm range and see the next bump.
- [SQL Minifier](https://xutil.in/sql-minifier): Strip comments and collapse whitespace to put SQL on one line, leaving strings and hints intact.
- [Markdown to HTML Converter](https://xutil.in/markdown-to-html): Convert GitHub Flavoured Markdown to sanitised HTML source, with optional heading ids and a full-document wrapper.
- [Markdown Table of Contents Generator](https://xutil.in/markdown-toc-generator): Build a nested list of links to the headings of a Markdown file, with GitHub or GitLab anchors.

### [Text](https://xutil.in/text-tools)

- [Text Compare](https://xutil.in/text-compare): Diff by line, word or character, unified or side by side.
- [Text Case Converter](https://xutil.in/case-converter): camelCase, snake_case, kebab-case, Title Case and more.
- [Word and Character Counter](https://xutil.in/word-counter): Characters, words, lines, bytes and reading time.
- [Word Frequency Counter](https://xutil.in/word-frequency-counter): Which words or phrases appear most, and how often.
- [Sort Lines](https://xutil.in/sort-lines): Sort lines alphabetically, numerically, by length or reversed.
- [Duplicate Line Remover](https://xutil.in/remove-duplicate-lines): Keep each line once, or list only the repeats.
- [Whitespace Remover](https://xutil.in/whitespace-remover): Strip line breaks, extra spaces or both.
- [String Reverser / Rotator](https://xutil.in/reverse-string): Reverse text by character, word or line, or rotate it.
- [Slug Generator](https://xutil.in/slug-generator): Turn titles into URL-safe slugs, one per line.
- [Lorem Ipsum Generator](https://xutil.in/lorem-ipsum-generator): Placeholder paragraphs, sentences or words.
- [Find and Replace](https://xutil.in/find-and-replace): Replace every match of plain text or a regular expression, with the matches highlighted.
- [Email and URL Extractor](https://xutil.in/email-extractor): Pull every email address and link out of text, plus IP addresses and phone numbers on request.
- [Invisible Character Detector](https://xutil.in/invisible-character-detector): Reveal and remove zero-width spaces, direction controls and other hidden Unicode characters.
- [Markdown Table Generator](https://xutil.in/markdown-table-generator): Turn CSV, spreadsheet cells or JSON into a Markdown table, or a table back into CSV.
- [ASCII Art Text Generator](https://xutil.in/ascii-art-text-generator): Turn text into a large ASCII art banner in one of 19 FIGlet fonts.

### [Calculators](https://xutil.in/calculators)

- [PX to REM Converter](https://xutil.in/px-to-rem): Pixels to rem, em and points at any base font size, and back.
- [Percentage Calculator](https://xutil.in/percentage-calculator): Percent of a number, percentage change, and a value plus or minus a percentage.
- [Aspect Ratio Calculator](https://xutil.in/aspect-ratio-calculator): Simplify a width and height to a ratio such as 16:9, and scale to a new size.
- [Download Time Calculator](https://xutil.in/download-time-calculator): How long a file takes to transfer at a given speed, or the speed a deadline needs.
- [RAID Calculator](https://xutil.in/raid-calculator): Usable space and how many disks can fail for RAID 0, 1, 5, 6, 10 and ZFS RAIDZ.

### [Units & measures](https://xutil.in/unit-converters)

- [Angle Converter](https://xutil.in/angle-converter): Degrees, radians, gradians and turns.
- [Area Converter](https://xutil.in/area-converter): Square metres, feet, inches and miles, acres and hectares.
- [Bits to Bytes Converter](https://xutil.in/bits-to-bytes): Bits, bytes and every prefix up to petabytes.
- [Energy Converter](https://xutil.in/energy-converter): Joules, calories, kilowatt-hours and BTU.
- [Frequency Converter](https://xutil.in/frequency-converter): Hertz, kilohertz, megahertz and RPM.
- [Fuel Economy Converter](https://xutil.in/fuel-economy-converter): Miles per gallon, km per litre and litres per 100 km.
- [Length Converter](https://xutil.in/length-converter): Metres, feet, miles, inches and nautical miles.
- [Power Converter](https://xutil.in/power-converter): Watts, kilowatts and horsepower.
- [Pressure Converter](https://xutil.in/pressure-converter): Pascals, bar, PSI and atmospheres.
- [Speed Converter](https://xutil.in/speed-converter): km/h, mph, knots and metres per second.
- [Temperature Converter](https://xutil.in/temperature-converter): Celsius, Fahrenheit, Kelvin and Rankine.
- [Time Unit Converter](https://xutil.in/time-unit-converter): Seconds, minutes, hours, days and beyond.
- [Volume Converter](https://xutil.in/volume-converter): Litres, US and imperial gallons, pints, cups and cubic metres.
- [Weight Converter](https://xutil.in/weight-converter): Kilograms, pounds, ounces, stone and tons.

### [Images & colour](https://xutil.in/image-tools)

- [QR Code Generator](https://xutil.in/qr-code-generator): QR codes for text, links, Wi-Fi and contacts.
- [Barcode Generator](https://xutil.in/barcode-generator): EAN, UPC, Code 128 and more as SVG or PNG.
- [Barcode / QR Reader](https://xutil.in/barcode-reader): Decode a barcode or QR code from an image or the camera.
- [Color Picker](https://xutil.in/color-picker): Pick a colour and copy it in every format.
- [Image Converter](https://xutil.in/image-converter): Convert one image or a batch between PNG, JPEG and WebP, and resize on the way.
- [Contrast Checker](https://xutil.in/contrast-checker): Contrast ratio of text on a background, against WCAG AA and AAA.
- [Favicon Generator](https://xutil.in/favicon-generator): Every favicon size from one image.
- [Image Compressor](https://xutil.in/image-compressor): Shrink one JPEG, PNG or WebP, or a whole batch, in the browser.
- [Gradient Generator](https://xutil.in/css-gradient-generator): Build a CSS gradient and copy the rule.
- [Box Shadow Generator](https://xutil.in/box-shadow-generator): Tune a shadow and copy the CSS.
- [Image Resizer & Cropper](https://xutil.in/image-resizer): Resize one image or a batch by pixels or percentage, and crop a single image with a draggable box.
- [EXIF Viewer & Remover](https://xutil.in/exif-viewer): Read a photo’s camera, date and GPS data, and strip it without re-encoding.
- [SVG to PNG Converter](https://xutil.in/svg-to-png): Render an SVG to PNG, JPEG or WebP at any size, with or without a background.
- [Colour Palette from Image](https://xutil.in/color-palette-from-image): The dominant colours of an image, with their share and CSS or JSON export.

### [PDF](https://xutil.in/pdf-tools)

- [Merge PDF](https://xutil.in/merge-pdf): Join several PDFs, or chosen pages of each, into one.
- [Split PDF](https://xutil.in/split-pdf): Extract pages by range, or split a PDF into one file per page or every N pages.
- [Images to PDF](https://xutil.in/images-to-pdf): One image per page, with page size, orientation and margin.
- [Rotate PDF](https://xutil.in/rotate-pdf): Turn every page, or only the pages you list, by 90, 180 or 270 degrees.
- [Delete PDF Pages](https://xutil.in/delete-pdf-pages): Remove pages from a PDF by number or range, such as 2, 5-7.
- [Reorder PDF Pages](https://xutil.in/reorder-pdf-pages): Put the pages of a PDF in a new order by moving them in a list, reversing them or typing the order.
- [Add Page Numbers to PDF](https://xutil.in/add-page-numbers-to-pdf): Draw page numbers at the top or bottom of each page, with a format, a start number and a cover page to skip.
- [Watermark PDF](https://xutil.in/watermark-pdf): Stamp text such as DRAFT across the pages, centred or tiled, with size, colour, opacity and angle.
- [Remove PDF Metadata](https://xutil.in/remove-pdf-metadata): See the title, author, dates and producer stored in a PDF, then save a copy without them or its XMP metadata.

### [Webmaster](https://xutil.in/webmaster-tools)

- [Meta Tag Generator](https://xutil.in/meta-tag-generator): Title, description, Open Graph and Twitter card tags, with previews.
- [Robots.txt Generator](https://xutil.in/robots-txt-generator): A robots.txt with allow and disallow rules, sitemaps and an AI crawler block.
- [Redirect Generator](https://xutil.in/redirect-generator): 301 and 302 rules for Apache, Nginx, Vercel, Netlify or a meta refresh.
- [UTM Link Builder](https://xutil.in/utm-builder): Add UTM campaign tags to a link, or split a tagged link into fields.
- [SPF & DMARC Record Generator](https://xutil.in/spf-dmarc-generator): SPF and DMARC TXT records, with the SPF lookup count and long values split for DNS.

### [Network & reference](https://xutil.in/network-reference-tools)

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
- [IPv6 Subnet Calculator](https://xutil.in/ipv6-subnet-calculator): Range, address count, type and reverse DNS name for an IPv6 prefix, and the subnets inside it.
- [WireGuard Config Generator](https://xutil.in/wireguard-config-generator): Keys, a server wg0.conf and a config with a QR code for each peer, made in the browser.
- [MAC Address Formatter](https://xutil.in/mac-address-formatter): Convert a MAC address to colon, hyphen, Cisco dotted or bare form and inspect its flag bits.
- [CIDR Splitter](https://xutil.in/cidr-splitter): Split an IPv4 block into equal subnets by prefix length or by count, with each network, broadcast and host range.
- [IP Range to CIDR](https://xutil.in/ip-range-to-cidr): Convert an IPv4 address range into the fewest CIDR blocks that cover it exactly, or a CIDR block into its first and last address.

### [Word play](https://xutil.in/word-tools)

- [Palindrome Checker](https://xutil.in/palindrome-checker): Does it read the same backwards?
- [Roman Numeral Converter](https://xutil.in/roman-numeral-converter): 1984 ⇄ MCMLXXXIV.
- [NATO Phonetic Alphabet](https://xutil.in/nato-phonetic-alphabet): Spell text out as Alfa, Bravo, Charlie.
- [Pig Latin Converter](https://xutil.in/pig-latin-translator): English to Pig Latin and back.
- [Numeronym Generator](https://xutil.in/numeronym-generator): internationalization → i18n.
- [Leetspeak Translator](https://xutil.in/leetspeak-translator): Text to l33t and back.
<!-- tools:end -->

---

## 🤝 Contributing

Tool ideas, bug reports and pull requests are welcome. Adding a tool starts with one command:

```bash
npm run new-tool -- --slug my-tool --name "My Tool" --category text
```

[CONTRIBUTING.md](CONTRIBUTING.md) walks through the rest. Issues labelled [good first issue](https://github.com/RohitPModani/xutil/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are small, well-defined tools to start with, and [tool requests](https://github.com/RohitPModani/xutil/issues?q=is%3Aissue+is%3Aopen+label%3A%22tool+request%22) list what people have asked for.

Thanks to everyone who has contributed:

<a href="https://github.com/RohitPModani/xutil/graphs/contributors"><img src="https://contrib.rocks/image?repo=RohitPModani/xutil" alt="Contributors"></a>

---

## 🧰 Tech Stack

- **Frontend:** React + TypeScript + Vite  
- **Styling:** Tailwind CSS, tokens in `src/index.css`  
- **Hosting:** Cloudflare Workers, rebuilt on every push to main. `wrangler.jsonc` pins no trailing slash; `public/_redirects` holds the 308 redirects from old tool URLs (generated from the registry) and `public/_headers` the cache and nosniff headers; `npm run build` prerenders every route into `dist/<tool>/index.html` (`scripts/prerender.mjs`) so crawlers get the full page without running JavaScript  
- **Analytics:** Cloudflare Web Analytics, one beacon tag in `index.html`; visitors and per-tool pageviews at dash.cloudflare.com

## 🗂️ How the frontend is organised

- `src/data/tools.ts` — the registry. Every tool is one entry (id, name, category, signature, blurb, SEO key, lazy import). The sidebar, index, command palette, router, breadcrumb and sitemap all read from it, so adding a tool is one entry plus one page file.
- `src/ui/` — the primitives every page is built from: `Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output` (read-only result with Copy/Download built in), `KeyValueList`, `Callout`, `Stat`, `FileDrop`, `Dialog`, `Button`.
- `src/components/` — the shell: `Layout` (sidebar + topbar + content), `Sidebar`, `Topbar`, `CommandPalette` (⌘K / Ctrl K from anywhere), `ToolPage` (the frame every tool renders inside: title, signature, related tools, explainer).
- `src/pages/<category>/` — one file per tool. Pages render `<ToolPage id="…">` and compose primitives; synchronous tools compute as you type, so there are no Convert buttons.
- `.tastemaker/` — the design lock (palette, type, spacing, motion) and decision log for the current look.
- **Self-hosting:** `Dockerfile` builds the site and serves it with nginx (`nginx/default.conf`; the redirects in `nginx/redirects.conf` are generated from the registry)

## 🗂️ How the frontend is organised

- `src/data/tools.ts` — the registry. Every tool is one entry (id, name, category, signature, blurb, SEO key, lazy import). The sidebar, index, command palette, router, breadcrumb, sitemap and this README's tool list all read from it, so adding a tool is one entry plus one page file.
- `src/ui/` — the primitives every page is built from: `Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output` (read-only result with Copy/Download built in), `KeyValueList`, `Callout`, `Stat`, `FileDrop`, `Dialog`, `Button`.
- `src/components/` — the shell: `Layout` (sidebar + topbar + content), `Sidebar`, `Topbar`, `CommandPalette` (⌘K / Ctrl K from anywhere), `ToolPage` (the frame every tool renders inside: title, signature, related tools, explainer).
- `src/pages/<category>/` — one file per tool. Pages render `<ToolPage id="…">` and compose primitives; synchronous tools compute as you type, so there are no Convert buttons.
- `scripts/check-*.mjs` — the logic checks (`npm run check`); `scripts/prerender.mjs` and `scripts/generate-sitemap.mjs` run in the build.

## 🧪 Run Locally

```bash
git clone https://github.com/RohitPModani/xutil.git
cd xutil
npm install
npm run dev
```

After a deploy that changes pages, `npm run indexnow` tells Bing and other IndexNow search engines which URLs changed.

---

<a href="https://www.producthunt.com/posts/xutil?embed=true&utm_source=badge-featured&utm_medium=badge&utm_source=badge-xutil" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=969882&theme=light&t=1748242685186" alt="XUtil on Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>

## 📄 Licence

[MIT](LICENSE) © Rohit P Modani
