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

  calculators: {
    title: 'Calculators',
    seo: 'Calculators: Percentage, PX to REM, Aspect Ratio | XUtil',
    body: `Everyday calculators for web and general work: percentages, px to rem, aspect ratios and how long a file takes to download at a given speed.

## Which calculator to use

- **Percentages:** the [Percentage Calculator](/percentage-calculator) answers the four usual questions: a percentage of a number, what percentage one number is of another, the change between two values, and a value increased or decreased by a percentage.
- **CSS sizes:** the [PX to REM Converter](/px-to-rem) converts between px, rem, em and pt for any root font size.
- **Screens and images:** the [Aspect Ratio Calculator](/aspect-ratio-calculator) reduces a width and height to a ratio such as 16:9, and scales one side from the other.
- **Storage:** the [RAID Calculator](/raid-calculator) shows usable space and how many disks can fail for RAID 0, 1, 5, 6, 10 and ZFS RAIDZ.
- **Transfers:** the [Download Time Calculator](/download-time-calculator) works out how long a file takes at a given connection speed, or the speed needed to finish in a given time.

## Things that trip people up

- **Percentage change is not symmetric.** A rise from 100 to 150 is 50 percent, but the fall from 150 back to 100 is 33.3 percent, because the starting value differs.
- **rem follows the root font size.** 1rem is 16px only while the browser default is unchanged; a user who raises their default size gets larger rem values, which is the point of using them.
- **Connection speeds are in bits, file sizes in bytes.** A 100 Mbps line moves at most 12.5 megabytes a second, before protocol overhead.`,
    faq: [
      {
        q: 'How do I work out a percentage of a number?',
        a: 'Multiply the number by the percentage and divide by 100. So 15 percent of 80 is 80 × 15 / 100, which is 12.',
      },
      {
        q: 'How many pixels is 1rem?',
        a: '1rem equals the root font size, which is 16px in every major browser unless the page or the user changes it. At that size 24px is 1.5rem.',
      },
      {
        q: 'How do I calculate an aspect ratio?',
        a: 'Divide the width and the height by their greatest common divisor. For 1920 × 1080 that divisor is 120, giving 16:9.',
      },
      {
        q: 'Why does my download take longer than the speed suggests?',
        a: 'Advertised speeds are in megabits per second, so divide by eight for megabytes. Protocol overhead, Wi-Fi and the server at the other end usually take a further share.',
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
    seo: 'Developer Reference: HTTP, MIME, Ports, Emoji, CIDR | XUtil',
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
    title: 'Word tools',
    seo: 'Word Tools: Palindromes, Pig Latin, Leetspeak, NATO | XUtil',
    body: `Small tools for playing with words: a palindrome checker, Roman numerals, the NATO phonetic alphabet, Pig Latin, numeronyms and leetspeak.

## What is here

- The [Palindrome Checker](/palindrome-checker) tests whether text reads the same backwards, ignoring case, accents, spaces and punctuation.
- The [Roman Numeral Converter](/roman-numeral-converter) converts numbers from 1 to 3999 and back.
- The [NATO Phonetic Alphabet](/nato-phonetic-alphabet) spells text out as Alfa, Bravo, Charlie.
- The [Pig Latin Converter](/pig-latin-translator) translates English to Pig Latin and back.
- The [Numeronym Generator](/numeronym-generator) shortens a word to its first letter, a count and its last letter.
- The [Leetspeak Translator](/leetspeak-translator) swaps letters for look-alike digits and symbols.

## Where these come up

The NATO alphabet is the dependable way to read a serial number, licence key or booking reference over the phone. Numeronyms are everywhere in software: i18n for internationalization, a11y for accessibility and k8s for Kubernetes. Roman numerals still appear in copyright years, outlines and clock faces, and palindromes are a standard programming exercise.`,
    faq: [
      {
        q: 'What is the NATO phonetic alphabet?',
        a: 'It is a set of 26 code words, one per letter, chosen to be distinct over a poor radio or phone line: Alfa, Bravo, Charlie, Delta and so on to Zulu.',
      },
      {
        q: 'Why do Roman numerals stop at 3999?',
        a: 'The standard symbols end at M for 1000, and a symbol is repeated at most three times, so the largest number is MMMCMXCIX. Larger values need an overline or other extension that is not part of the basic system.',
      },
      {
        q: 'What does i18n mean?',
        a: 'It is a numeronym for internationalization: the first letter, the 18 letters in between, and the last letter. In the same way a11y stands for accessibility and l10n for localization.',
      },
      {
        q: 'How does Pig Latin work?',
        a: 'For a word that starts with consonants, move them to the end and add "ay", so "string" becomes "ingstray". A word that starts with a vowel just gets "way" added.',
      },
    ],
  },
};
