import type { SEODescriptionContent } from './types';

/**
 * Category landing pages, keyed by the category's slug. `title` is the page
 * heading; the first paragraph of `body` is the intro and meta description.
 */
export const categorySeo: Record<string, SEODescriptionContent> = {
  'json-tools': {
    title: 'JSON and data tools',
    seo: 'JSON Tools: Format, Validate, Diff, Convert, Typegen | XUtil',
    body: `Format, validate and diff JSON, convert it to XML, YAML, CSV, TOML and .env, check it against a schema, and generate types for eleven languages.

## Which tool to use

- **Check or tidy a document:** the [JSON Formatter & Validator](/json-formatter) validates, pretty-prints or minifies.
- **See what changed:** [JSON Diff](/json-diff) compares two documents while ignoring key order and formatting.
- **Pull values out of a large document:** the [JSONPath Tester](/jsonpath-tester) runs a JSONPath expression and shows the matches.
- **Move between formats:** the [XML](/xml-to-json), [YAML](/yaml-to-json), [CSV](/csv-to-json), [TOML](/toml-to-json) and [.env](/env-to-json) converters work in both directions, from pasted text or a file.
- **Describe or enforce a shape:** the [JSON Schema Generator](/json-schema-generator) infers a schema from a sample, and the [JSON Schema Validator](/json-schema-validator) checks a document against one and lists every error.
- **Turn a sample response into types:** JSON to [TypeScript interfaces](/json-to-typescript), [Python dataclasses](/json-to-python), [Pydantic models](/json-to-pydantic), [Go structs](/json-to-go), [Rust structs](/json-to-rust), [Kotlin data classes](/json-to-kotlin), [C# classes](/json-to-csharp), [Java records](/json-to-java), [Swift structs](/json-to-swift), [PHP classes](/json-to-php) or [Zod schemas](/json-to-zod).

## What to expect from the type generators

The generators infer types from a single sample, so they can only describe what the sample shows. A field that is null, missing or an empty array in the sample cannot be typed precisely. Paste the most complete response you have, then review optional and nullable fields by hand.

## Privacy

API responses tend to carry tokens, email addresses and customer records. Every tool in this group parses and converts in the browser tab, so the document is never uploaded.`,
    faq: [
      {
        q: 'How do I validate JSON online without uploading it?',
        a: 'Use a validator that runs in the browser. The JSON Formatter & Validator on XUtil parses the text in the page itself, so the document never leaves your machine.',
      },
      {
        q: 'What is the difference between JSON and YAML?',
        a: 'Both describe the same kinds of data. JSON is strict, uses braces and quotes, and is what most APIs exchange. YAML uses indentation, allows comments and is common in configuration files. Converting YAML to JSON drops the comments.',
      },
      {
        q: 'Can I generate TypeScript types from a JSON response?',
        a: 'Yes. Paste a sample response into the JSON to TypeScript tool and it infers interfaces from it. Check optional and nullable fields afterwards, because one sample cannot show every shape the API returns.',
      },
      {
        q: 'Why does converting XML to JSON and back not give the same file?',
        a: 'XML has attributes, namespaces, mixed text and element order, none of which map directly onto JSON objects. A converter has to pick a convention for each, so a round trip keeps the data but not always the exact layout.',
      },
    ],
  },

  'encode-decode-tools': {
    title: 'Encode and decode tools',
    seo: 'Encode & Decode Tools: Base64, JWT, URL, HTML, Hex | XUtil',
    body: `Encoders and decoders that run in your browser: Base64, JWT, URL and HTML escaping, image data URLs, binary and hex, number bases and Morse.

## Which tool to use

- **Base64, Base32 or Base58 text:** the [Base64 Encoder / Decoder](/base64). For an image as a data URL, use the [Base64 Image Encoder](/image-to-base64).
- **A token from an Authorization header:** the [JWT Decoder](/jwt-decoder) shows the header and payload. To check the signature, use the [JWT Encoder & Verifier](/jwt-encoder).
- **Single sign-on:** the [SAML Decoder](/saml-decoder) turns a SAMLRequest or SAMLResponse into readable XML and lists the issuer, NameID, conditions and attributes.
- **Query strings and links:** the [URL Encoder / Decoder](/url-encoder) percent-encodes text, and the [URL Parser](/url-parser) splits a URL into host, path, query and fragment.
- **Text going into a web page:** [HTML Entities](/html-entities) escapes or unescapes characters such as &, < and >.
- **Bits and bases:** [Text to Binary / Hex](/text-to-binary) converts text to binary, hex, octal or decimal, and the [Base Number Converter](/number-base-converter) converts a number between any bases up to 36.
- **Classic codes:** the [Morse Code Translator](/morse-code-translator) and the [ROT13 / Caesar Cipher](/caesar-cipher).

## Encoding is not encryption

Base64, percent-encoding and HTML entities can be reversed by anyone, with no key. They make data safe to transport, not secret. The payload of a JWT is only Base64url text, so never put anything confidential in one. ROT13 and the Caesar cipher are puzzles rather than protection.

When the goal is secrecy, use [AES Encrypt / Decrypt](/aes-encryption). To store a password, use a [bcrypt hash](/bcrypt-generator).

## Privacy

Tokens and encoded strings often contain credentials. Decoding happens in the page and no request is made, so a pasted token is not transmitted.`,
    faq: [
      {
        q: 'Is Base64 a form of encryption?',
        a: 'No. Base64 is an encoding that represents bytes as 64 printable characters so they survive text-only channels. Anyone can decode it without a key, so it provides no secrecy.',
      },
      {
        q: 'What is the difference between URL encoding and HTML encoding?',
        a: 'URL encoding replaces characters that are not allowed in a URL with a percent sign and two hex digits, such as %20 for a space. HTML encoding replaces characters that have meaning in markup with entities, such as &lt; for <. Each protects a different context.',
      },
      {
        q: 'Is it safe to decode a JWT online?',
        a: 'Only when the decoder runs locally. XUtil decodes the token in the browser with no network request. A JWT is still a working credential until it expires, so avoid pasting production tokens into tools you have not checked.',
      },
      {
        q: 'How is text converted to binary?',
        a: 'Each character is mapped to a number by a character encoding, usually UTF-8, and each resulting byte is written as eight bits. The letter A is 65, which is 01000001.',
      },
    ],
  },

  'security-tools': {
    title: 'Security and ID tools',
    seo: 'Security Tools: Password, Hash, Bcrypt, AES, UUID | XUtil',
    body: `Passwords, hashes, bcrypt, AES, JWT signing, 2FA codes, RSA and SSH keys, certificate decoding and unique IDs, all generated in the browser.

## Which tool to use

- **A new password:** the [Password Generator](/password-generator), with length and character-set controls.
- **A checksum or HMAC:** the [Hash Generator](/hash-generator) covers MD5, SHA-1, SHA-256, SHA-384 and SHA-512 for text or a file.
- **A password hash for a database:** the [Bcrypt Generator](/bcrypt-generator) hashes a password or checks one against an existing hash.
- **Text only you should read:** [AES Encrypt / Decrypt](/aes-encryption) uses AES-256-GCM with a passphrase.
- **Tokens and 2FA:** the [JWT Encoder & Verifier](/jwt-encoder) signs a token with HS256, HS384 or HS512 and verifies HMAC, RS256 and ES256 signatures, and the [TOTP Code Generator](/totp-generator) shows the current code for an authenticator secret.
- **Keys and certificates:** the [RSA & SSH Key Generator](/rsa-key-generator) makes key pairs as PEM and OpenSSH files, and the [Certificate Decoder](/certificate-decoder) reads an X.509 certificate or CSR: subject, issuer, expiry, SANs and fingerprints.
- **Server passwords:** the [Htpasswd Generator](/htpasswd-generator) writes \`.htpasswd\` lines for basic authentication, and the [Argon2 Hash Generator](/argon2-hash-generator) hashes and verifies passwords with Argon2id.
- **Identifiers:** the [UUID / GUID Generator](/uuid-generator) for version 4 or 7, the [ULID Generator](/ulid-generator) for sortable 26-character IDs, and the [Random Number Generator](/random-number-generator) for integers in a range.

## Hashing, password hashing and encryption

These three are often confused:

- **A hash** such as SHA-256 is a one-way fingerprint. It is fast, which suits checksums and signatures.
- **A password hash** such as bcrypt is deliberately slow and salted, so a stolen database is expensive to crack.
- **Encryption** such as AES is reversible, but only with the key.

MD5 and SHA-1 are no longer collision-resistant. They are still fine for spotting accidental corruption, and should not be used where an attacker could choose the input.

## Privacy

Secrets are the last thing to paste into a remote service. Passwords are generated with the browser's cryptographic random source, and hashing and encryption run in the page.`,
    faq: [
      {
        q: 'Should I use SHA-256 or bcrypt to store passwords?',
        a: 'Use bcrypt, or another dedicated password hash such as Argon2 or scrypt. SHA-256 is designed to be fast, which lets an attacker try billions of guesses per second. Bcrypt is slow on purpose and adds a salt to every hash.',
      },
      {
        q: 'What is the difference between UUID v4 and UUID v7?',
        a: 'Version 4 is entirely random. Version 7 starts with a millisecond timestamp followed by random bits, so IDs sort by creation time, which keeps database indexes compact.',
      },
      {
        q: 'What is the difference between a UUID and a ULID?',
        a: 'Both are 128-bit identifiers. A UUID is written as 36 characters of hex with hyphens. A ULID is 26 characters of Crockford Base32 that begins with a timestamp, so it sorts as plain text.',
      },
      {
        q: 'Is it safe to generate a password in the browser?',
        a: 'Yes, when it is generated locally and never transmitted. XUtil builds the password in the page from the browser\'s cryptographic random source and makes no network request.',
      },
    ],
  },

  'date-time-tools': {
    title: 'Date and time tools',
    seo: 'Date & Time Tools: Unix Timestamp, Timezone, Cron | XUtil',
    body: `Convert Unix timestamps and timezones, count the days between dates, work out an exact age, and build or explain cron expressions.

## Which tool to use

- **A number from a log or an API:** the [Unix Timestamp Converter](/unix-timestamp-converter) turns epoch seconds or milliseconds into a readable date, and back. The [Epoch Clock](/current-unix-timestamp) shows the current timestamp live.
- **A meeting across regions:** the [Timezone Converter](/timezone-converter) converts a time between cities with daylight saving handled.
- **A span of time:** [Days Between Dates](/days-between-dates) gives days, weeks, months and years, and the [Age Calculator](/age-calculator) gives an exact age and the next birthday.
- **Date arithmetic:** the [Date Calculator](/date-calculator) adds or subtracts a duration in any time zone and counts business days between two dates.
- **A scheduled job:** the [Cron Expression Generator](/cron-expression-generator) turns a schedule described in words into a cron expression, and the [Cron Expression Parser](/cron-parser) explains an existing one and lists its next run times.

## Things that trip people up

- **Seconds or milliseconds.** For present-day dates a timestamp in seconds has 10 digits and one in milliseconds has 13. Mixing them up gives a date in 1970 or tens of thousands of years ahead.
- **A Unix timestamp has no timezone.** It counts seconds since 1 January 1970 at 00:00 UTC. A timezone only applies when the value is displayed.
- **Cron runs on the server's clock.** A job set for 9 in the morning fires at 9 in whatever timezone the scheduler uses, which is often UTC.
- **Months are not a fixed length.** The gap between two dates in months depends on the calendar, not on dividing days by 30.`,
    faq: [
      {
        q: 'What is a Unix timestamp?',
        a: 'It is the number of seconds that have passed since 00:00:00 UTC on 1 January 1970, not counting leap seconds. It is a compact, timezone-free way to store a moment in time.',
      },
      {
        q: 'How can I tell whether a timestamp is in seconds or milliseconds?',
        a: 'Count the digits. A current timestamp in seconds has 10 digits, and one in milliseconds has 13. JavaScript uses milliseconds; most Unix tools and databases use seconds.',
      },
      {
        q: 'What do the five fields of a cron expression mean?',
        a: 'In order they are minute, hour, day of the month, month and day of the week. An asterisk means every value, so 0 9 * * 1 runs at 09:00 every Monday.',
      },
      {
        q: 'Does a Unix timestamp change with the timezone?',
        a: 'No. The same instant has the same timestamp everywhere. Only the human-readable date derived from it changes with the timezone.',
      },
    ],
  },

  'code-tools': {
    title: 'Code formatters and testers',
    seo: 'Code Tools: Formatters, cURL to Code, JSX, Regex | XUtil',
    body: `Format SQL, JavaScript, HTML, XML and CSS, convert cURL to code and HTML or SVG to JSX, optimise SVG, escape strings and test regular expressions.

## Which tool to use

- **A long query on one line:** the [SQL Formatter](/sql-formatter) indents SQL for any dialect.
- **Minified or messy script:** the [JavaScript Beautifier](/javascript-beautifier) lays it out as readable code.
- **Markup:** the [HTML Formatter](/html-formatter) indents HTML or strips it to one line, and the [XML Formatter](/xml-formatter) pretty-prints or minifies XML and reports error positions.
- **Stylesheets:** the [CSS Minifier / Beautifier](/css-minifier) compresses CSS or expands it back into readable rules.
- **Documentation:** [HTML to Markdown](/html-to-markdown) converts a page fragment to Markdown, and the [Markdown Previewer](/markdown-preview) renders Markdown as you type.
- **Patterns:** the [Regex Tester](/regex-tester) shows live matches, with the [Regex Cheatsheet](/regex-cheatsheet) for syntax.
- **API calls:** the [cURL to Code Converter](/curl-converter) turns a curl command, such as one copied from the browser's dev tools, into fetch, axios or Python requests code.
- **Strings in code:** [String Escape / Unescape](/string-escape) escapes text for JSON, JavaScript, Python, SQL, CSV, shell or a regular expression, and back.
- **React and SVG:** [HTML to JSX](/html-to-jsx) and [SVG to JSX](/svg-to-jsx) rewrite markup so it compiles in React, and the [SVG Optimizer](/svg-optimizer) shrinks an SVG with SVGO.
- **Containers and diagrams:** the [Docker Run to Compose Converter](/docker-run-to-compose) turns \`docker run\` commands into a Compose file and back, and the [Mermaid Diagram Editor](/mermaid-diagram-editor) draws flowcharts, sequence diagrams and more from text and exports them as SVG or PNG.

## Formatting, minifying and beautifying

Formatting only changes whitespace and line breaks, so the code means the same afterwards. Minifying removes that whitespace, and usually comments, to cut bytes. Beautifying puts the layout back, but it cannot recover what a minifier threw away: shortened variable names stay short and comments do not return.

## Privacy

Queries name your tables and source files can hold keys. All formatting here happens in the browser, so the code is not uploaded.`,
    faq: [
      {
        q: 'What is the difference between minifying and beautifying code?',
        a: 'Minifying strips whitespace and comments to make a file smaller for delivery. Beautifying adds indentation and line breaks to make it readable. Neither changes what the code does.',
      },
      {
        q: 'Can a beautifier restore minified JavaScript to the original source?',
        a: 'Only the layout. Names that a minifier shortened and comments it removed are gone. Recovering the original needs a source map or the source itself.',
      },
      {
        q: 'Does formatting SQL change what the query does?',
        a: 'No. A formatter changes indentation, line breaks and keyword case. The statement the database receives is equivalent.',
      },
      {
        q: 'Which regular expression flavour does the Regex Tester use?',
        a: 'JavaScript. Patterns run on the browser\'s own RegExp engine, so syntax from PCRE, Python or .NET that JavaScript lacks will not work the same way.',
      },
    ],
  },

  'text-tools': {
    title: 'Text tools',
    seo: 'Text Tools: Diff, Case Converter, Word Counter, Sort | XUtil',
    body: `Compare two texts, change case, count words and characters, sort lines, remove duplicates and whitespace, and generate slugs or lorem ipsum.

## Which tool to use

- **Find what changed:** [Text Compare](/text-compare) diffs by line, word or character, unified or side by side.
- **Rename an identifier:** the [Text Case Converter](/case-converter) switches between camelCase, snake_case, kebab-case, Title Case and more.
- **Measure a draft:** the [Word and Character Counter](/word-counter) counts characters, words, lines and bytes, and the [Word Frequency Counter](/word-frequency-counter) shows which words appear most.
- **Clean up a list:** [Sort Lines](/sort-lines) orders lines alphabetically, numerically, by length or in reverse. The [Duplicate Line Remover](/remove-duplicate-lines) keeps each line once, and the [Whitespace Remover](/whitespace-remover) strips line breaks and extra spaces.
- **Generate text:** the [Slug Generator](/slug-generator) turns a title into a URL-safe slug, and the [Lorem Ipsum Generator](/lorem-ipsum-generator) produces placeholder paragraphs, sentences or words.
- **Flip or shift a string:** the [String Reverser / Rotator](/reverse-string).
- **Edit in bulk:** [Find and Replace](/find-and-replace) works with plain text or regular expressions, and the [Email and URL Extractor](/email-extractor) pulls every address and link out of a block of text.
- **Hidden problems:** the [Invisible Character Detector](/invisible-character-detector) reveals and removes zero-width spaces, direction controls and other characters you cannot see.
- **Tables:** the [Markdown Table Generator](/markdown-table-generator) turns CSV, spreadsheet cells or JSON into a Markdown table, and back.
- **Banners:** the [ASCII Art Text Generator](/ascii-art-text-generator) turns text into a large FIGlet banner for a README, a terminal or a code comment.

## Characters, bytes and words

A length limit can mean characters or bytes, and the two differ outside plain English. In UTF-8 the letter e is one byte, é is two and most emoji are four. Database columns and network protocols usually count bytes, while a tweet or a meta description counts characters.

Word counts depend on spaces, so they are reliable for languages that separate words with them and approximate for Chinese, Japanese and Thai.`,
    faq: [
      {
        q: 'How do I compare two pieces of text online?',
        a: 'Paste the original on one side of Text Compare and the changed version on the other. Additions and removals are highlighted, by line, word or character.',
      },
      {
        q: 'What is the difference between characters and bytes?',
        a: 'A character is one symbol as a reader sees it. A byte is a unit of storage. In UTF-8 a character takes between one and four bytes, so a text with accents or emoji has more bytes than characters.',
      },
      {
        q: 'How do I remove duplicate lines from a list?',
        a: 'Paste the list into the Duplicate Line Remover and each distinct line is kept once. Sorting first is not required.',
      },
      {
        q: 'What is a URL slug?',
        a: 'It is the readable part of a URL that identifies a page, such as my-first-post. Slugs are lower case, use hyphens instead of spaces and drop punctuation and accents.',
      },
    ],
  },

  'calculators': {
    title: 'Quick calculators',
    seo: 'Quick Calculators: Percent, Tip, Discount, Grade | XUtil',
    body: `The calculators people reach for most: percentages, tips, discounts, fractions, averages, grades, unit prices and a full scientific calculator.

## Which tool to use

- **A percentage of something, or a change:** the [Percentage Calculator](/percentage-calculator) covers “X% of Y”, “X is what percent of Y” and the change between two numbers.
- **Any sum with brackets or functions:** the [Scientific Calculator](/scientific-calculator) takes a whole expression at once.
- **In a shop or a restaurant:** work out a [discount](/discount-calculator), a [tip](/tip-calculator), [sales tax](/sales-tax-calculator) or [who owes whom](/split-bill-calculator), and compare pack sizes by [unit price](/unit-price-calculator).
- **At school:** the [Grade Calculator](/grade-calculator) weighs your marks, the [Final Grade Calculator](/final-grade-calculator) says what the last exam has to be, and the [GPA Calculator](/gpa-calculator) averages a term.
- **On a screen:** [aspect ratios](/aspect-ratio-calculator), [pixels to rem](/px-to-rem) and [download times](/download-time-calculator).

## Rounding

The calculators work with full precision and round only what they show, so a total can differ by a penny from adding up rounded lines. Copy takes the value that is shown.

For loans and savings see [Money and business](/finance-calculators); for algebra, statistics and geometry see [Maths and statistics](/math-calculators).`,
    faq: [
      {
        q: 'How do I work out a percentage of a number?',
        a: 'Multiply the number by the percentage and divide by 100. For example, 15% of 240 is 240 × 15 ÷ 100 = 36.',
      },
      {
        q: 'Can I type a sum into the search box instead?',
        a: 'Yes. The search box on every page answers sums, percentages and unit conversions as you type, so “20% off 85” gives 68 without opening a calculator.',
      },
      {
        q: 'Why is adding 10% and then taking off 10% not the same number?',
        a: 'The second 10% is taken from the larger number. 100 plus 10% is 110, and 110 minus 10% is 99.',
      },
      {
        q: 'Do the calculators work without a connection?',
        a: 'Yes. They run in the page itself, so once the site has loaded they keep working offline.',
      },
    ],
  },

  'unit-converters': {
    title: 'Unit converters',
    seo: 'Unit Converters: Length, Weight, Temperature, Speed | XUtil',
    body: `Unit converters for length, weight, temperature, speed, area, volume, pressure, energy, power, data size and more, with every unit at once.

## Which converter to use

- **Everyday measures:** [Length](/length-converter), [Weight](/weight-converter), [Temperature](/temperature-converter), [Volume](/volume-converter), [Area](/area-converter), [Speed](/speed-converter) and [Fuel Economy](/fuel-economy-converter).
- **Engineering:** [Pressure](/pressure-converter), [Energy](/energy-converter), [Power](/power-converter), [Frequency](/frequency-converter) and [Angle](/angle-converter).
- **Computing:** [Bits to Bytes](/bits-to-bytes) for data sizes and the [Time Unit Converter](/time-unit-converter) for durations.

Enter a value and choose its unit, and the result appears in every other unit at once, so there is no target unit to pick.

## Units that catch people out

- **Gallons and pints** differ between the United States and the United Kingdom. A US gallon is 3.785 litres and an imperial gallon is 4.546 litres, so miles per gallon figures are not comparable across the two.
- **Kilobytes** are 1000 bytes in the SI system and 1024 bytes in the binary convention, properly called kibibytes. The gap grows with each prefix.
- **Temperature** is not a simple multiplication, because the scales start at different points. Fahrenheit is Celsius times 9/5, plus 32.
- **Fuel economy** runs in opposite directions. Higher miles per gallon is better, while lower litres per 100 km is better.`,
    faq: [
      {
        q: 'How do I convert Celsius to Fahrenheit?',
        a: 'Multiply the Celsius value by 9/5 and add 32. So 20 °C is 68 °F. To go the other way, subtract 32 and multiply by 5/9.',
      },
      {
        q: 'Is a kilobyte 1000 or 1024 bytes?',
        a: 'Strictly, a kilobyte (kB) is 1000 bytes and a kibibyte (KiB) is 1024 bytes. Many operating systems still label the 1024-byte unit as a kilobyte, which is where the confusion comes from.',
      },
      {
        q: 'Why is a US gallon different from a UK gallon?',
        a: 'They come from different historical definitions. The US gallon is 3.785 litres and the imperial gallon is 4.546 litres, about 20 percent larger.',
      },
      {
        q: 'How many feet are in a metre?',
        a: 'One metre is about 3.28084 feet. A foot is defined as exactly 0.3048 metres.',
      },
    ],
  },

  'image-tools': {
    title: 'Image and colour tools',
    seo: 'Image & Colour Tools: QR, Barcode, Favicon, Compress | XUtil',
    body: `Image and colour tools that never upload your files: QR and barcode generators, image converter and compressor, favicons, gradients and contrast.

## Which tool to use

- **Codes to scan:** the [QR Code Generator](/qr-code-generator) makes codes for text, links, Wi-Fi and contacts, the [Barcode Generator](/barcode-generator) makes EAN, UPC, Code 128 and more as SVG or PNG, and the [Barcode / QR Reader](/barcode-reader) decodes one from an image.
- **Image files:** the [Image Converter](/image-converter) converts between PNG, JPEG and WebP, the [Image Resizer & Cropper](/image-resizer) resizes and crops, the [Image Compressor](/image-compressor) shrinks a file, [SVG to PNG](/svg-to-png) renders a vector at any size, and the [Favicon Generator](/favicon-generator) produces every favicon size from one image.
- **Photo metadata:** the [EXIF Viewer & Remover](/exif-viewer) shows a photo's camera, date and GPS location, and strips them without re-encoding.
- **Colour:** the [Color Picker](/color-picker) gives a colour in every format, the [Colour Palette from Image](/color-palette-from-image) pulls the dominant colours out of a picture, and the [Contrast Checker](/contrast-checker) tests text against a background for WCAG AA and AAA.
- **CSS effects:** the [Gradient Generator](/css-gradient-generator) and the [Box Shadow Generator](/box-shadow-generator) build the rule for you to copy.

## Choosing an image format

- **JPEG** is lossy and has no transparency. It suits photographs.
- **PNG** is lossless and supports transparency. It suits screenshots, logos and anything with sharp edges or text.
- **WebP** does both, usually at a smaller size, and is supported by every current browser.

## Privacy

Images are decoded, resized and re-encoded by the browser itself. The file is read from your disk into the page and is not sent anywhere.`,
    faq: [
      {
        q: 'Should I use PNG, JPEG or WebP?',
        a: 'Use JPEG for photographs, PNG for screenshots, logos and images that need transparency, and WebP when you want either at a smaller size and do not need to support very old browsers.',
      },
      {
        q: 'What contrast ratio does WCAG require?',
        a: 'Level AA asks for at least 4.5:1 for normal text and 3:1 for large text. Level AAA asks for 7:1 and 4.5:1.',
      },
      {
        q: 'Do QR codes expire?',
        a: 'A static QR code holds the data itself and works for as long as it can be scanned. Only dynamic codes, which redirect through a service, can stop working. The generator here makes static codes.',
      },
      {
        q: 'What sizes does a favicon need?',
        a: 'An ICO file with 16, 32 and 48 pixel images covers browser tabs. Add a 180 pixel PNG for Apple touch icons and 192 and 512 pixel PNGs for a web app manifest.',
      },
    ],
  },

  'pdf-tools': {
    title: 'PDF tools',
    seo: 'PDF Tools: Merge, Split and Images to PDF, No Upload | XUtil',
    body: `Merge PDF files, split one into parts or chosen pages, and turn images into a PDF, all in the browser so the documents are never uploaded.

## Which tool to use

- **Combine documents:** [Merge PDF](/merge-pdf) joins several PDFs in the order you set.
- **Take pages out:** [Split PDF](/split-pdf) extracts a page range such as 1-3, 5 into a new file, or splits a document into one file per page or every few pages.
- **Scans and photos:** [Images to PDF](/images-to-pdf) places one image per page, at A4, Letter or the image's own size.

## What these tools do not do

They work on whole pages. They do not edit text, compress, or run OCR on scanned pages. Password-protected PDFs need to be unlocked first; such files are reported rather than processed.

## Privacy

Contracts, statements and scanned IDs are exactly the files that should not go to an unknown server. The PDF is read and rebuilt inside the browser tab, and nothing is sent anywhere.`,
    faq: [
      {
        q: 'How can I merge PDF files without uploading them?',
        a: 'Use a tool that runs in the browser. Merge PDF on XUtil reads the files from your disk into the page, joins them there and offers the result as a download, with no network request.',
      },
      {
        q: 'How do I extract certain pages from a PDF?',
        a: 'Open Split PDF, load the file and type the pages you want, for example 1-3, 7, 10-. The tool builds a new PDF with just those pages.',
      },
      {
        q: 'Does merging or splitting reduce the quality of a PDF?',
        a: 'No. Pages are copied as they are, so text stays text and images keep their resolution.',
      },
      {
        q: 'Can I merge password-protected PDFs?',
        a: 'Not directly. Remove the password in a PDF reader that knows it, then merge the unlocked copy.',
      },
    ],
  },

  'webmaster-tools': {
    title: 'Webmaster tools',
    seo: 'Webmaster Tools: Meta Tags, robots.txt, Redirects | XUtil',
    body: `Generators for the small files and snippets every site needs: meta and Open Graph tags, robots.txt, redirect rules for each server and UTM links.

## Which tool to use

- **Page metadata:** the [Meta Tag Generator](/meta-tag-generator) writes the title, description, canonical, robots, Open Graph and Twitter tags, with previews of a search result and a social card.
- **Crawler rules:** the [Robots.txt Generator](/robots-txt-generator) builds a robots.txt, including a preset that blocks common AI crawlers.
- **Moved pages:** the [Redirect Generator](/redirect-generator) turns a list of old and new paths into rules for Apache, Nginx, Vercel and Netlify.
- **Email authentication:** the [SPF & DMARC Record Generator](/spf-dmarc-generator) builds the TXT records that tell mail servers who may send for your domain.
- **Campaign links:** the [UTM Link Builder](/utm-builder) adds utm_source, utm_medium and utm_campaign to a URL, or splits a tagged URL back into its parts.

## Things worth knowing

- **robots.txt is a request, not a lock.** Well-behaved crawlers follow it, but it does not stop access, and a page blocked from crawling can still be indexed if other sites link to it. Use a noindex tag to keep a page out of results.
- **Use 301 or 308 for permanent moves.** They pass the old URL's standing to the new one; 302 and 307 tell search engines the move is temporary.
- **Social cards need absolute image URLs.** Most platforms ignore a relative og:image path.`,
    faq: [
      {
        q: 'Which meta tags matter for SEO?',
        a: 'The title tag and meta description matter most, along with a canonical link on pages that can be reached by more than one URL. Open Graph and Twitter tags control how links look when shared.',
      },
      {
        q: 'How do I block AI crawlers in robots.txt?',
        a: 'Add a User-agent group for each crawler, such as GPTBot, ClaudeBot, CCBot and Google-Extended, with Disallow: /. Only crawlers that honour robots.txt are affected.',
      },
      {
        q: 'What is the difference between a 301 and a 308 redirect?',
        a: 'Both are permanent. A 308 requires the browser to repeat the original request method, so a POST stays a POST; a 301 lets it switch to GET.',
      },
      {
        q: 'What are UTM parameters?',
        a: 'Query string tags such as utm_source and utm_campaign that analytics tools read to attribute a visit to a campaign. They do not change the page that loads.',
      },
    ],
  },

  'network-reference-tools': {
    title: 'Network tools and reference tables',
    seo: 'Network & Reference Lists: HTTP, Ports, Emoji, IP | XUtil',
    body: `CIDR and chmod calculators, a user-agent parser and searchable tables: HTTP status codes and headers, MIME types, ports, ASCII, emoji, countries, currencies.

## What is here

- **Subnets and VPNs:** the [CIDR / Subnet Calculator](/cidr-calculator) covers IPv4 blocks, the [IPv6 Subnet Calculator](/ipv6-subnet-calculator) covers IPv6 prefixes and their subnets, and the [WireGuard Config Generator](/wireguard-config-generator) makes keys and configs for a server and its peers.
- **File permissions:** the [Chmod Calculator](/chmod-calculator) converts between octal, such as 755, and symbolic, such as rwxr-xr-x.
- **HTTP and the web:** [HTTP Status Codes](/http-status-codes) and [HTTP Headers](/http-headers) with what each means, [MIME Types](/mime-types) by file extension, [Port Numbers](/port-numbers) for well-known TCP and UDP services, and the [User Agent Parser](/user-agent-parser).
- **Characters and keys:** the [ASCII Table](/ascii-table) in decimal, hex, octal, binary and HTML, the [Emoji List](/emoji-list) with code points and escapes, and the [JavaScript Key Code Viewer](/javascript-keycode) for keyboard events.
- **Countries and money:** [Country Codes](/country-codes) (ISO 3166-1, dialling codes) and [Currency Codes](/currency-codes) (ISO 4217).

## Quick reminders

- **CIDR.** A /24 holds 256 addresses, 254 of them usable. Each step down in the prefix doubles the block, so a /23 holds 512.
- **chmod.** Read is 4, write is 2 and execute is 1. The three digits are owner, group and others, so 644 is a typical file and 755 a typical directory or script.
- **HTTP status classes.** 2xx is success, 3xx is a redirect, 4xx is a client error and 5xx is a server error.
- **Port ranges.** 0 to 1023 are well-known ports, 1024 to 49151 are registered and 49152 to 65535 are dynamic.`,
    faq: [
      {
        q: 'How many hosts are in a /24 subnet?',
        a: 'A /24 has 256 addresses. The first is the network address and the last is the broadcast address, which leaves 254 for hosts.',
      },
      {
        q: 'What does chmod 755 mean?',
        a: 'The owner can read, write and execute; the group and everyone else can read and execute. In symbolic form it is rwxr-xr-x.',
      },
      {
        q: 'What is the difference between a 301 and a 302 redirect?',
        a: 'A 301 says the resource has moved permanently, so browsers and search engines update to the new URL. A 302 says the move is temporary and the original URL should keep being used.',
      },
      {
        q: 'Which port does HTTPS use?',
        a: 'HTTPS uses TCP port 443 by default. Plain HTTP uses port 80 and SSH uses port 22.',
      },
    ],
  },

  'word-tools': {
    title: 'Games and word play',
    seo: 'Games, Word Play & Random Pickers Online | XUtil',
    body: `Play 2048, Minesweeper, Snake or Sudoku, test your typing and reactions, spin a wheel, draw teams, and turn text into fancy letters or Pig Latin.

## Which tool to use

- **A short game:** [2048](/game-2048), [Snake](/snake-game), [Minesweeper](/minesweeper), [Tic-Tac-Toe](/tic-tac-toe), [Connect Four](/connect-four) and a [memory game](/memory-match-game).
- **Test yourself:** [typing speed](/typing-speed-test), [reaction time](/reaction-time-test), [clicks per second](/click-speed-test), [aim](/aim-trainer) and [number memory](/number-memory-test).
- **Let chance decide:** the [Wheel Spinner](/wheel-spinner), a [coin](/coin-flipper), [dice](/dice-roller), a [random name](/random-name-picker) or a [yes or no](/decision-maker).
- **Groups and events:** [random teams](/random-team-generator), [Secret Santa](/secret-santa-generator), a [round robin](/round-robin-generator), a [tournament bracket](/tournament-bracket-generator) and [bingo cards](/bingo-card-generator).
- **Puzzles:** [solve](/sudoku-solver) or [print a Sudoku](/sudoku-generator), a [word search](/word-search-generator) or a [maze](/maze-generator).
- **Words:** [fancy text](/fancy-text-generator), [Pig Latin](/pig-latin-translator), the [NATO alphabet](/nato-phonetic-alphabet), [Roman numerals](/roman-numeral-converter) and [palindromes](/palindrome-checker).

## Is it really random?

Coins, dice, wheels and draws use the browser's cryptographic random numbers, the same source that is used for security keys. Every outcome has the same chance each time, and earlier results change nothing.

## No accounts and no ads

Best scores are kept in your own browser. There is nothing to sign up for.`,
    faq: [
      {
        q: 'What is a good typing speed?',
        a: 'Around 40 words a minute is average for an adult. People who type all day often reach 60 to 80 with few mistakes.',
      },
      {
        q: 'Is the wheel spinner fair?',
        a: 'Yes. The winner is drawn with a cryptographic random number before the wheel turns, and each entry has the same chance. To favour one, list it more than once.',
      },
      {
        q: 'What is the NATO phonetic alphabet?',
        a: 'A set of 26 code words, one per letter, chosen to be distinct over a poor phone line: Alfa, Bravo, Charlie and so on to Zulu.',
      },
      {
        q: 'Can I play offline?',
        a: 'Yes. The games run in the page, so they keep working without a connection once the site has loaded.',
      },
    ],
  },

  'finance-calculators': {
    title: 'Money and business calculators',
    seo: 'Finance Calculators: Loan, Mortgage, Savings, Tax | XUtil',
    body: `Calculators for loans, mortgages, savings, pay, tax, investing and running a business, with schedules and formulas. Your figures never leave the page.

## Which tool to use

- **Borrowing:** the [Mortgage Calculator](/mortgage-calculator), [Loan Calculator](/loan-calculator) and [EMI Calculator](/emi-calculator) give the payment and the total interest, the [amortisation schedule](/amortization-schedule-calculator) lists every payment, and [loan comparison](/loan-comparison-calculator) sets offers side by side.
- **Saving:** see [compound interest](/compound-interest-calculator) over time, what a [savings goal](/savings-goal-calculator) needs each month, or how a [monthly investment](/sip-calculator) grows.
- **Planning:** a [budget](/budget-calculator), your [net worth](/net-worth-calculator), an [emergency fund](/emergency-fund-calculator), [early retirement](/fire-calculator) and [renting against buying](/rent-vs-buy-calculator).
- **Pay and prices:** [salary](/salary-calculator) by hour, month and year, [overtime](/overtime-pay-calculator), [markup](/markup-calculator), [profit margin](/profit-margin-calculator), [VAT](/vat-calculator) and [GST](/gst-calculator).
- **Business and investing:** [break-even point](/break-even-calculator), [ROI](/roi-calculator), [NPV](/npv-calculator), [IRR](/irr-calculator) and [bond prices](/bond-price-calculator).

## What the results are

They are arithmetic on the figures you enter: rates stay fixed for the whole term, and fees and taxes count only where a field asks for them. A lender or a tax office may round or count days differently. Use the results to compare and to check, and ask an adviser before a large decision.

## Privacy

Salaries, debts and savings are worked out in the browser tab. There is no account, and nothing is sent or stored on a server.`,
    faq: [
      {
        q: 'How is a monthly loan payment worked out?',
        a: 'With the annuity formula: payment = P × r ÷ (1 − (1 + r)^−n), where P is the amount borrowed, r is the interest rate per month and n is the number of months.',
      },
      {
        q: 'What is the difference between markup and margin?',
        a: 'Markup is the profit as a share of the cost, margin is the profit as a share of the price. Buying at 80 and selling at 100 is a 25% markup and a 20% margin.',
      },
      {
        q: 'What is the difference between APR and APY?',
        a: 'APR is the yearly rate without compounding. APY includes the interest earned on interest during the year, so it is higher whenever interest is added more than once a year.',
      },
      {
        q: 'Is this financial advice?',
        a: 'No. The calculators apply published formulas to the numbers you enter. They do not know your situation or the terms of a contract.',
      },
    ],
  },

  'math-calculators': {
    title: 'Maths and statistics calculators',
    seo: 'Math Calculators: Algebra, Graphs, Statistics | XUtil',
    body: `Solve equations, graph functions, handle matrices, fractions and primes, run statistical tests and draw charts, with the working shown at each step.

## Which tool to use

- **Equations:** the [Equation Solver](/equation-solver) finds the roots of almost anything, and the [quadratic](/quadratic-equation-solver), [cubic](/cubic-equation-solver) and [simultaneous](/system-of-equations-solver) solvers show the method.
- **Graphs and calculus:** plot with the [Function Grapher](/function-grapher), differentiate with the [Derivative Calculator](/derivative-calculator) and integrate with the [Definite Integral Calculator](/definite-integral-calculator).
- **Matrices and geometry:** [matrix arithmetic](/matrix-calculator), the [inverse](/matrix-inverse-calculator), [eigenvalues](/eigenvalue-calculator), [triangles](/triangle-calculator) and [volumes](/volume-calculator).
- **Statistics:** [standard deviation](/standard-deviation-calculator), [linear regression](/linear-regression-calculator), a [confidence interval](/confidence-interval-calculator), the [t-test](/t-test-calculator), [chi-square](/chi-square-calculator) and [ANOVA](/anova-calculator).
- **Charts:** make a [bar](/bar-chart-maker), [pie](/pie-chart-maker), [line](/line-chart-maker) or [scatter](/scatter-plot-maker) chart from pasted numbers and save it as SVG.

## Exact or approximate

Fractions, primes, factorials and the [Big Number Calculator](/big-number-calculator) are exact however long the numbers are. Roots, trigonometry and statistics use double-precision arithmetic, which is good for about 15 significant digits.

## Why the working is shown

An answer alone does not help with homework or with checking a result. Where a method has steps, such as long division, Euclid's algorithm or completing a square, the page lists them.`,
    faq: [
      {
        q: 'Can I solve an equation without rearranging it first?',
        a: 'Yes. Type it as it stands, with an equals sign, into the Equation Solver. It moves everything to one side and looks for every root in the range you give.',
      },
      {
        q: 'Should I use the sample or the population standard deviation?',
        a: 'Use the sample version, which divides by n − 1, when your numbers are a sample of something larger. Use the population version when they are all the values there are.',
      },
      {
        q: 'What does a p-value tell me?',
        a: 'How likely a difference at least this large would be if there were no real effect. A small value speaks against chance alone, but it does not say how large or how important the effect is.',
      },
      {
        q: 'How large can the numbers be?',
        a: 'The Big Number Calculator adds, multiplies and raises whole numbers with thousands of digits exactly. Other tools say so when a number is beyond their range.',
      },
    ],
  },

  'science-calculators': {
    title: 'Science and engineering calculators',
    seo: 'Physics, Chemistry & Engineering Calculators | XUtil',
    body: `Calculators for physics, chemistry, biology, astronomy, electronics and mechanical engineering, each with its formula, units and a worked explanation.

## Which tool to use

- **Chemistry:** look up an element in the [Periodic Table](/periodic-table-lookup), find a [molar mass](/molar-mass-calculator), [balance an equation](/chemical-equation-balancer), or work out [stoichiometry](/stoichiometry-calculator), [dilutions](/dilution-calculator) and [pH](/ph-calculator).
- **Physics:** [projectile motion](/projectile-motion-calculator), [forces](/force-calculator), [lenses](/lens-calculator), [half-life](/half-life-calculator), [time dilation](/time-dilation-calculator) and a [double pendulum](/double-pendulum-simulator) to watch.
- **Electronics:** [Ohm's law](/ohms-law-calculator), [resistor colour codes](/resistor-color-code-calculator), a [voltage divider](/voltage-divider-calculator), [RC filters](/rc-filter-calculator) and [PCB trace width](/pcb-trace-width-calculator).
- **Engineering:** [beam deflection](/beam-deflection-calculator), [bolt torque](/bolt-torque-calculator), [gear ratios](/gear-ratio-calculator), [cutting speed](/cutting-speed-calculator) and [pipe pressure drop](/pipe-pressure-drop-calculator).
- **Biology:** [DNA to protein](/dna-sequence-tool), [Punnett squares](/punnett-square-calculator), [PCR mixes](/pcr-master-mix-calculator) and [cell counts](/cell-counting-calculator).
- **Space:** your [weight on other planets](/planet-weight-calculator), [escape velocity](/escape-velocity-calculator), [orbits](/orbital-period-calculator) and [black holes](/black-hole-calculator).

## Units and constants

Fields name their unit, and most tools let you pick another one. Physical constants are the CODATA values, and atomic masses are the standard IUPAC ones.

## Limits

The formulas are the textbook ones: no air resistance unless a tool says so, ideal components, small deflections. They suit study, estimates and a second opinion. Anything that carries a load, mains voltage or a dose must be checked by a qualified person against the standard that applies.`,
    faq: [
      {
        q: 'How do I find the molar mass of a compound?',
        a: 'Add up the atomic masses of all its atoms. Water, H₂O, is 2 × 1.008 + 15.999 = 18.015 g/mol. The Molar Mass Calculator does it from the formula, brackets and hydrates included.',
      },
      {
        q: 'How do I read a resistor with four colour bands?',
        a: 'The first two bands are digits, the third is the number of zeros and the fourth is the tolerance. Yellow, violet, red, gold is 47 with two zeros, so 4,700 Ω ± 5%.',
      },
      {
        q: 'Which units should I use?',
        a: 'The ones on the field. Where a unit menu is shown you can enter the value as you have it, and the tool converts it.',
      },
      {
        q: 'Can I use the results for real construction or wiring?',
        a: 'As a check, not as the design. Building and electrical codes add safety factors and rules that a formula does not contain.',
      },
    ],
  },

  'health-calculators': {
    title: 'Health and fitness calculators',
    seo: 'Health Calculators: BMI, Calories, Pace, Sleep | XUtil',
    body: `Calculators for BMI, daily calories, body fat, running pace, heart rate zones, sleep, water and due dates. Your body data stays on your own device.

## Which tool to use

- **Weight:** the [BMI Calculator](/bmi-calculator), [ideal weight](/ideal-weight-calculator), [body fat](/body-fat-calculator) and [waist-to-hip ratio](/waist-to-hip-ratio-calculator) each look at the body in a different way.
- **Food:** the [TDEE Calculator](/tdee-calculator) estimates the calories you use in a day, the [Macro Calculator](/macro-calculator) divides them into protein, carbohydrate and fat.
- **Training:** [running pace](/running-pace-calculator), a [race time prediction](/race-time-predictor), [heart rate zones](/heart-rate-zone-calculator), your [one-rep maximum](/one-rep-max-calculator) and [which plates to load](/plate-calculator).
- **Rest:** the [Sleep Calculator](/sleep-calculator) finds a bedtime that ends between sleep cycles, and the [Breathing Exercise](/breathing-exercise) paces slow breaths.
- **Pregnancy:** the [due date](/due-date-calculator) and the [fertile days](/ovulation-calculator).

## Estimates, not diagnoses

These formulas describe averages over many people. They can be well off for athletes, children, older people and during pregnancy. Use them to follow a change over time, and talk to a doctor about anything that worries you or before a large change in diet or training.

## Privacy

Health details are among the most private there are. They are worked out in the browser tab and are not sent anywhere.`,
    faq: [
      {
        q: 'What is a healthy BMI?',
        a: 'For adults the World Health Organization counts 18.5 to 24.9 as the normal range. Lower cut-offs are used for many Asian populations, and the calculator offers both.',
      },
      {
        q: 'How many calories do I need in a day?',
        a: 'It depends on your size, age, sex and how much you move. The TDEE Calculator estimates it with the Mifflin–St Jeor equation and an activity factor.',
      },
      {
        q: 'How is a due date worked out?',
        a: 'By counting 280 days, or 40 weeks, from the first day of the last period, adjusted for the length of the cycle. Only about one baby in twenty arrives on the day itself.',
      },
      {
        q: 'Are my measurements saved?',
        a: 'No. They stay in the page and are gone when you close it.',
      },
    ],
  },

  'everyday-calculators': {
    title: 'Home and hobby calculators',
    seo: 'Home Calculators: Paint, Tiles, Recipes, Garden | XUtil',
    body: `Work out paint, tiles, concrete, recipes, fuel, garden beds, photo settings, crafts and sport scores, and keep a list or a tally in the same place.

## Which tool to use

- **Decorating and building:** how much [paint](/paint-calculator), [wallpaper](/wallpaper-calculator), [tile](/tile-calculator), [flooring](/flooring-calculator) or [concrete](/concrete-calculator) to buy, and how to set out [stairs](/stair-calculator) and [rafters](/rafter-length-calculator).
- **In the kitchen:** [scale a recipe](/recipe-scaler), swap a [baking pan](/baking-pan-converter), find a [coffee ratio](/coffee-ratio-calculator) or [baker's percentages](/bakers-percentage-calculator).
- **Car and energy:** the [fuel cost](/fuel-cost-calculator) of a trip, what an [appliance](/appliance-energy-calculator) or an [electric car](/ev-charging-calculator) costs to run, and the size of a [solar system](/solar-panel-calculator).
- **Garden and pets:** [plant spacing](/plant-spacing-calculator), [grass seed](/grass-seed-calculator) and a [dog's age](/dog-age-calculator) in human years.
- **Hobbies:** [depth of field](/depth-of-field-calculator), [3D print cost](/3d-print-cost-calculator), [knitting gauge](/knitting-gauge-calculator) and a [scoreboard](/scoreboard).

## Buy a little more

Paint soaks in, tiles break and boards are cut. Most tools here have a field for waste: 10% suits simple rooms, and 15% suits diagonal patterns or many corners. Results are rounded up to whole packs where that is how the material is sold.

## Metric or imperial

Pick the units once at the top of a tool and every field follows.`,
    faq: [
      {
        q: 'How much paint do I need for a room?',
        a: 'Add up the wall areas, take off doors and windows, multiply by the number of coats and divide by the coverage on the tin, often 10 to 12 m² per litre. The Paint Calculator does this for you.',
      },
      {
        q: 'How do I change a recipe for more people?',
        a: 'Multiply every ingredient by the new number of servings divided by the old one. Seasoning, raising agents and baking time need a lighter hand than a straight multiplication.',
      },
      {
        q: 'How much extra tile should I buy?',
        a: 'About 10% for a straight layout and 15% for a diagonal one. Keep a few tiles for later repairs, because shades differ between batches.',
      },
      {
        q: 'Are my lists saved?',
        a: 'The to-do list, the tally counter and the scoreboard keep their content in your own browser, so it is there next time on the same device and nowhere else.',
      },
    ],
  },

  'css-design-tools': {
    title: 'Colour and design tools',
    seo: 'Color & CSS Tools: Palettes, Gradients, Shapes | XUtil',
    body: `Convert and mix colours, build palettes, and make glass, shadow, wave, blob and loader effects with a live preview and CSS or SVG that is ready to copy.

## Which tool to use

- **Convert a colour:** the [Color Converter](/color-converter) shows HEX, RGB, HSL, CMYK, OKLCH and more at once, and the [Color Name Finder](/color-name-finder) names the nearest one.
- **Build a palette:** [shades and tints](/color-shades-generator), [harmonies](/color-harmony-generator), a [mix of two colours](/color-mixer) or a [random colour](/random-color-generator).
- **Check it:** the [Color Blindness Simulator](/color-blindness-simulator) shows how a palette looks to others, and the [Contrast Checker](/contrast-checker) tests text on a background.
- **CSS effects:** [glassmorphism](/glassmorphism-generator), [text shadows](/text-shadow-generator), [clip paths](/clip-path-generator), [patterns](/css-pattern-generator) and [loaders](/css-loader-generator).
- **Type and layout:** a [type scale](/type-scale-calculator), [fluid sizes with clamp()](/css-clamp-calculator) and the [golden ratio](/golden-ratio-calculator).
- **Shapes:** [waves](/svg-wave-generator) and [blobs](/svg-blob-generator) as SVG.

## Colours on screen and in print

HEX, RGB and HSL are three ways to write the same screen colour. CMYK is for ink, and a conversion without a printer's profile is only a starting point. OKLCH spaces colours the way the eye sees them, which makes even steps in a palette easier.`,
    faq: [
      {
        q: 'How do I turn a HEX colour into RGB?',
        a: 'Split it into three pairs and read each as a base-16 number. #FF8800 is FF, 88 and 00, so rgb(255, 136, 0).',
      },
      {
        q: 'What are complementary colours?',
        a: 'Two colours opposite each other on the colour wheel, 180° apart in hue, such as blue and orange. They stand out strongly against each other.',
      },
      {
        q: 'Can I use the generated CSS in a commercial project?',
        a: 'Yes. The code is yours to use, with no credit needed.',
      },
      {
        q: 'Which browsers support the effects?',
        a: 'All current ones. Where a property still needs a prefix in some browser, the generated code includes it.',
      },
    ],
  },

  'audio-device-tools': {
    title: 'Audio tools and device tests',
    seo: 'Audio Tools & Tests: Trim, Record, Mic, Webcam | XUtil',
    body: `Trim and change audio, record voice or screen, tune an instrument, and test a microphone, webcam, keyboard, screen or speakers, all in your browser.

## Which tool to use

- **Edit a recording:** [trim](/audio-trimmer), [join](/audio-joiner), [change the speed](/audio-speed-changer) or [pitch](/pitch-shifter), [make it louder](/volume-booster) or [cut the silences](/silence-remover).
- **Record:** your [voice](/voice-recorder) or your [screen](/screen-recorder), or have a text [read aloud](/text-to-speech).
- **Make music:** a [metronome](/metronome), an [instrument tuner](/instrument-tuner), a [piano](/virtual-piano), a [drum machine](/drum-machine), and [chords](/chord-notes-finder) and [scales](/musical-scale-finder) to look up.
- **Test a device:** the [microphone](/microphone-test), [webcam](/webcam-test), [speakers](/speaker-test), [keyboard](/keyboard-tester), [mouse](/mouse-tester), [gamepad](/gamepad-tester) and [screen](/dead-pixel-test).
- **Handy extras:** [white noise](/noise-generator), a [ruler](/screen-ruler), a [spirit level](/spirit-level) and a page that [keeps the screen on](/keep-screen-awake).

## Permission for the microphone and camera

The browser asks before a page may listen or look, and it shows a sign while it does. Sound and pictures are used in the page only. Close the tab or press Stop and access ends.

## File formats

The editors open whatever your browser can play, usually MP3, WAV, M4A, OGG and FLAC, and save WAV, which loses nothing.`,
    faq: [
      {
        q: 'How can I test my microphone?',
        a: 'Open the Microphone Test, allow access and speak. A moving level means the microphone works. You can record a few seconds and play them back to hear how you sound.',
      },
      {
        q: 'Are my recordings uploaded?',
        a: 'No. They are made and kept in the page until you download them or close it.',
      },
      {
        q: 'Why does the browser not see my camera or microphone?',
        a: 'Usually another app is using it, access was refused earlier, or the system settings block the browser. Look at the permission sign next to the address and at the privacy settings of your computer.',
      },
      {
        q: 'Why is the edited file larger than the original?',
        a: 'It is saved as WAV, which is not compressed. A minute of stereo sound takes about 10 MB.',
      },
    ],
  },

  'file-tools': {
    title: 'File and archive tools',
    seo: 'File Tools: Zip, Unzip, Rename, Excel to CSV | XUtil',
    body: `Open and create zip and tar files, rename in bulk, find duplicates, encrypt, split and join files, and read Word, Excel, EPUB and email files offline.

## Which tool to use

- **Archives:** [make a zip](/zip-file-creator), [open one](/zip-extractor), or unpack [tar](/tar-extractor) and [gz](/gz-file-opener) files.
- **Many files at once:** [rename in bulk](/bulk-file-renamer), [find duplicates](/duplicate-file-finder), [merge text files](/text-file-merger) or [merge CSVs](/csv-merger).
- **Documents:** [Excel to CSV](/xlsx-to-csv), [CSV to Excel](/csv-to-xlsx), [Word to text](/docx-to-text), [EPUB to text](/epub-to-text) and an [email viewer](/eml-viewer) for .eml files.
- **Safety:** [encrypt a file](/file-encryption) with a password, or [check a download](/file-checksum-verifier) against its published checksum.
- **A file you cannot open:** the [File Type Identifier](/file-type-identifier) looks at the content instead of the name.
- **Exports:** read a [WhatsApp chat](/whatsapp-chat-analyzer), a [GPX track](/gpx-analyzer), [Kindle highlights](/kindle-highlights-converter) or [contacts](/vcf-to-csv).

## Privacy

Files are read from your disk into the page and processed there. Nothing is uploaded, so contracts, statements and chats stay with you.

## How large a file can be

The limit is your device's memory, not a plan. A few hundred megabytes is fine on a computer, and less on a phone.`,
    faq: [
      {
        q: 'How do I open a zip file without installing anything?',
        a: 'Drop it on the Zip Extractor. It lists what is inside, and you can save single files or all of them.',
      },
      {
        q: 'Is the file encryption safe?',
        a: 'It uses AES-256-GCM with a key made from your password by PBKDF2, both built into the browser. The weak spot is the password: use a long one and keep it, because a lost password cannot be recovered.',
      },
      {
        q: 'Can I convert an Excel file without uploading it?',
        a: 'Yes. The workbook is read in the page, and each sheet can be saved as CSV.',
      },
      {
        q: 'Why do two files with different names count as duplicates?',
        a: 'The finder compares content, not names. Two files with the same bytes are the same file, whatever they are called.',
      },
    ],
  },
};
