import type { SEODescriptionContent } from './types';

/** Explainers for tools added with `npm run new-tool`. */
export const communitySeo: Record<string, SEODescriptionContent> = {
  yamlFormatter: {
    title: 'YAML Formatter & Validator',
    seo: 'YAML Formatter and Validator Online | XUtil',
    body: `A YAML formatter that checks a file for syntax errors, names the line and column of the first one, and rewrites valid YAML with even indentation.

## How to use

1. Paste YAML, or load a \`.yaml\` or \`.yml\` file with the file picker or by dropping it on the page.
2. If the YAML is valid, a green note says so and counts the documents. If not, the error under the input gives the line, the column and the reason.
3. Pick 2 or 4 spaces of indentation, and tick **Sort keys alphabetically** if you want a stable key order for diffs.
4. Copy the result, or Download it as \`.yaml\` named after the loaded file.

## What it does

- Parsing is done by js-yaml with the YAML 1.2 core schema. Bad indentation, an unclosed quote or bracket, a tab used for indentation and a duplicated key are all reported as errors.
- Valid YAML is written back in block style: flow collections such as \`{a: 1}\` and \`[x, y]\` are expanded to one entry per line, list items are indented under their key, and long strings are never wrapped.
- A stream of several documents stays several documents, separated by \`---\`.
- \`<<\` merge keys and aliases are kept, but anchors are renamed \`&ref_0\`, \`&ref_1\` and so on.
- Values are rewritten in their plain form: \`0o17\` becomes \`15\`, \`~\` becomes \`null\`, double quotes become single quotes where quoting is still needed, and a folded \`>\` string becomes a literal \`|\` block.

## What it does not do

- **Comments are removed.** The output is rebuilt from the parsed data, and comments are not part of it. The page says so when it sees a \`#\` comment. To change indentation in a file whose comments matter, use your editor's formatter.
- Blank lines between sections are not kept either.
- It checks syntax only. It does not know whether a Kubernetes manifest or a Compose file has the right fields.

## Example

\`\`\`
server: {host: localhost, port: 8080}
tags: [a, b]
→
server:
  host: localhost
  port: 8080
tags:
  - a
  - b
\`\`\`

## Privacy

Parsing and formatting run in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I check whether a YAML file is valid?',
        a: 'Paste it into a parser and see whether it loads. This page does that in the browser: valid YAML gets a green note with the number of documents, and invalid YAML gets the line, column and reason for the first error. On the command line, python -c "import yaml,sys; yaml.safe_load(sys.stdin)" < file.yaml does the same job.',
      },
      {
        q: 'Should YAML be indented with 2 or 4 spaces?',
        a: 'Either is valid, as long as entries at the same level line up. Two spaces is the common choice for Kubernetes, Docker Compose, GitHub Actions and most other config files. Tabs are not allowed for indentation in YAML at all.',
      },
      {
        q: 'Why does formatting remove my YAML comments?',
        a: 'A formatter that parses YAML into data and writes it back has nowhere to keep comments, because they are not part of the data. That is how this tool and most library-based formatters work. If the comments matter, reindent in an editor, or use a formatter that edits the text in place, such as Prettier.',
      },
      {
        q: 'What does "duplicated mapping key" mean?',
        a: 'The same key appears twice in one mapping, for example two "image:" lines under the same service. The YAML specification requires keys to be unique, and parsers that tolerate duplicates silently keep only one of the values, so it is reported as an error. Remove or rename one of the keys.',
      },
    ],
  },
  jsonToYaml: {
    title: 'JSON → YAML',
    seo: 'JSON to YAML Converter: Paste JSON, Get YAML | XUtil',
    body: `Paste JSON and get block-style YAML with two-space indentation, ready to drop into a Kubernetes manifest, a Compose file or any other YAML config.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB) with the file picker or by dropping it on the page.
2. The YAML appears as you type. A JSON syntax error is shown under the input with its line and column.
3. Copy the YAML, or Download it as \`.yaml\` named after the loaded file.

The page opens on JSON → YAML. To go the other way, switch the direction to YAML → JSON, or to Auto to have it detected.

## How JSON becomes YAML

- Objects become mappings and arrays become \`- \` lists, in block style, indented two spaces. Key order is kept as written.
- Strings are left unquoted when that is safe. A string that YAML would otherwise read as something else is put in single quotes: \`"1.10"\` becomes \`'1.10'\`, \`"yes"\` becomes \`'yes'\` and \`"01234"\` becomes \`'01234'\`, so version numbers and postcodes stay strings.
- A string containing line breaks becomes a \`|-\` block scalar, one line of text per line.
- Long strings are not wrapped.
- \`null\` is written as \`null\`, an empty object as \`{}\` and an empty array as \`[]\`.
- Numbers are written as JavaScript reads them, so \`1.0\` becomes \`1\`. An integer beyond 2^53 loses precision, and the page warns when it sees one.

## Example

\`\`\`
{
  "name": "api",
  "replicas": 3,
  "version": "1.10",
  "ports": [{ "port": 80, "protocol": "TCP" }]
}
→
name: api
replicas: 3
version: '1.10'
ports:
  - port: 80
    protocol: TCP
\`\`\`

## Privacy

The conversion runs in the page with js-yaml. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'Do I need to convert JSON to YAML at all?',
        a: 'Often not. YAML 1.2 accepts JSON syntax, so most YAML parsers will read a JSON document as it is. Converting is worth it when people will read or edit the file: block-style YAML drops the braces, brackets and most quotes, and allows comments.',
      },
      {
        q: 'Why are some values quoted in the YAML output?',
        a: 'Because without quotes a YAML parser would change their type. The JSON string "true" would become a boolean, "1.10" the number 1.1 and "no" a boolean in older YAML 1.1 parsers. Quoting keeps them strings, exactly as they were in the JSON.',
      },
      {
        q: 'How do I convert JSON to YAML on the command line?',
        a: 'With yq: yq -P file.json prints the YAML. With Python and PyYAML: python -c "import sys,json,yaml; print(yaml.safe_dump(json.load(sys.stdin), sort_keys=False))" < file.json.',
      },
      {
        q: 'Can the YAML be converted back to the same JSON?',
        a: 'Yes. JSON to YAML loses nothing except number spelling such as 1.0 against 1, so converting the output back gives the same data. The opposite trip is not lossless: YAML comments and anchors have no JSON form.',
      },
    ],
  },
  jsonToCsv: {
    title: 'JSON → CSV',
    seo: 'JSON to CSV Converter for Arrays of Objects | XUtil',
    body: `Turn a JSON array of objects into CSV with one row per object and one column per key, ready to open in Excel, Google Sheets or a database import.

## How to use

1. Paste a JSON array of objects (a single object also works), or load a \`.json\` file up to 5 MB.
2. Choose the delimiter: comma by default, or semicolon or tab.
3. Copy the CSV, or Download it as \`.csv\` named after the loaded file.

The page opens on JSON → CSV. Switch the direction to CSV → JSON, or to Auto, to go the other way.

## How the columns are built

- The header row is every key found in any object, in the order first seen. An object that lacks a key gets an empty cell in that column, so records with different shapes still line up.
- A nested object is flattened: \`{ "address": { "city": "London" } }\` becomes a column named \`address.city\`.
- An array inside a record is written as JSON text in one cell, for example \`["a","b"]\`. A record never turns into several rows.
- \`null\` becomes an empty cell; \`true\`, \`false\` and numbers are written as they are.
- A value containing the delimiter, a double quote or a line break is wrapped in double quotes, with inner quotes doubled, as RFC 4180 describes.
- Lines end with a line feed, and no byte order mark is added.

## What it will not convert

An array of plain values such as \`[1, 2, 3]\`, or an array of arrays, has no keys to use as a header, so it is reported as an error. Wrap the data in objects first.

## Example

\`\`\`
[
  { "id": 1, "name": "Ada", "address": { "city": "London" } },
  { "id": 2, "name": "Grace", "tags": ["navy", "cobol"] }
]
→
id,name,address.city,tags
1,Ada,London,
2,Grace,,"[""navy"",""cobol""]"
\`\`\`

## Privacy

The conversion runs in the page with papaparse. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I open JSON data in Excel?',
        a: 'Convert it to CSV, download the .csv file and open it in Excel. If accented or non-Latin characters look wrong, import it instead with Data, From Text/CSV and choose UTF-8, because the file has no byte order mark. Recent versions of Excel can also load JSON directly through Data, Get Data, From File, From JSON.',
      },
      {
        q: 'How is nested JSON converted to CSV?',
        a: 'CSV is flat, so nesting has to be encoded in the column names. Here each nested key is joined to its parent with a dot, giving columns such as address.city, and an array is kept as JSON text in a single cell. Converting that CSV back rebuilds the nested objects.',
      },
      {
        q: 'What if the objects in my JSON array have different keys?',
        a: 'The header is the union of all keys across the array, in the order they first appear. Each row fills the columns it has a value for and leaves the others empty, so no data is dropped.',
      },
      {
        q: 'Should I use a comma or a semicolon as the delimiter?',
        a: 'Comma is the standard and what most tools expect. Use a semicolon when the file will be opened in Excel under a locale that uses the comma as the decimal separator, such as German or French, where Excel expects semicolons. Use a tab to paste straight into a spreadsheet.',
      },
    ],
  },
  jsonToXml: {
    title: 'JSON → XML',
    seo: 'JSON to XML Converter with Attributes | XUtil',
    body: `Build an indented XML document from JSON: keys become elements, arrays become repeated elements, and an @attributes object becomes XML attributes.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB) with the file picker or by dropping it on the page.
2. The XML appears as you type. A JSON syntax error, or a key that cannot be an XML name, is explained under the input.
3. Copy the XML, or Download it as \`.xml\` named after the loaded file.

The page opens on JSON → XML. Switch the direction to XML → JSON, or to Auto, to go the other way.

## How JSON becomes XML

- **Root element.** XML needs exactly one root. If the JSON is an object with a single key, that key is the root. Otherwise (several top-level keys, or an array) everything is wrapped in \`<root>\`, and the items of a top-level array become \`<item>\` elements.
- **Arrays** repeat the element once per item: \`"tag": ["a", "b"]\` gives \`<tag>a</tag>\` and \`<tag>b</tag>\`.
- **Attributes.** An \`@attributes\` object inside an element is written as attributes on its opening tag. A \`#text\` key gives the element its text when it also has attributes.
- **Empty values.** \`null\` and an empty object become a self-closing element such as \`<note/>\`.
- **Escaping.** \`&\`, \`<\`, \`>\`, \`"\` and \`'\` in text and attribute values are written as entities.
- **Names.** A key that is not a valid XML name, such as one containing a space or starting with a digit, is reported as an error instead of being changed silently.
- The output starts with \`<?xml version="1.0" encoding="UTF-8"?>\` and is indented two spaces. Namespaces need no special handling: a key such as \`soap:Body\` is written as it is.

## Example

\`\`\`
{
  "note": {
    "@attributes": { "id": "1" },
    "to": ["Ada", "Grace"],
    "body": "Tea & biscuits"
  }
}
→
<?xml version="1.0" encoding="UTF-8"?>
<note id="1">
  <to>Ada</to>
  <to>Grace</to>
  <body>Tea &amp; biscuits</body>
</note>
\`\`\`

## Privacy

The conversion runs in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I add XML attributes from JSON?',
        a: 'Put them in an object under the key @attributes inside the element, for example {"price": {"@attributes": {"currency": "GBP"}, "#text": "9.99"}}, which gives <price currency="GBP">9.99</price>. JSON has no attributes of its own, so every converter needs a convention like this one.',
      },
      {
        q: 'How are JSON arrays written in XML?',
        a: 'XML has no array type, so an array becomes the same element repeated, once per item, under the name of its key. An array at the very top of the document has no key, so its items are written as <item> elements inside <root>.',
      },
      {
        q: 'Why is my output wrapped in a root element?',
        a: 'A well-formed XML document has exactly one root element. JSON with several top-level keys, or a top-level array, would produce several, so they are placed inside <root>. To choose the name yourself, wrap the JSON in an object with one key, such as {"catalogue": …}.',
      },
      {
        q: 'Which JSON keys are not valid XML element names?',
        a: 'An XML name must start with a letter, an underscore or a colon, and may then contain letters, digits, hyphens, underscores, colons and full stops. Keys with spaces, keys that start with a digit such as "2024", and keys with characters like $ or / are rejected, and the error names the key so you can rename it.',
      },
    ],
  },
  base64ToImage: {
    title: 'Base64 → Image',
    seo: 'Base64 to Image: Decode, Preview and Download | XUtil',
    body: `Paste a Base64 string or a data URL to see the image it holds, check its type and size, and download it as a PNG, JPEG, GIF, WebP or SVG file.

## How to use

1. Paste the Base64 text. Either a full data URL (\`data:image/png;base64,iVBORw0KGgo…\`) or the bare Base64 after the comma works, and spaces and line breaks are ignored.
2. The image appears in the preview, with its detected type and its size in bytes.
3. Press Download to save it. The file gets the extension that matches the detected type.

The page opens on Decode. Switch to Encode to turn an image file into Base64 instead.

## How the image type is found

The type is read from the first bytes of the decoded data, not from the label in the data URL, so a JPEG marked \`data:image/png\` is still saved as \`.jpg\`. PNG, JPEG, GIF, WebP, BMP, ICO, AVIF and SVG are recognised. If the bytes match none of them, the type named in the data URL is used; if there is none, the data is reported as not an image.

## Limits

- Up to 5 MB of image data, which is about 6.7 million Base64 characters.
- Standard Base64 only: \`A–Z\`, \`a–z\`, \`0–9\`, \`+\` and \`/\`, with optional \`=\` padding. URL-safe Base64 uses \`-\` and \`_\` instead; replace them with \`+\` and \`/\` before pasting.
- Percent-encoded data URLs (no \`;base64\`), which some SVG tools produce, are not decoded.
- Leave out anything around the string, such as JSON quotes or \`url(…)\`.

## Example

\`\`\`
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==
→ image/png · 70 B · image.png (a single pixel)
\`\`\`

## Privacy

Decoding uses the browser's own \`atob\`. The text never leaves the page, no request is made, and nothing is stored, so it is safe for screenshots or documents taken from an API response.`,
    faq: [
      {
        q: 'How can I tell what kind of image a Base64 string is?',
        a: 'Look at how it starts. PNG data begins iVBORw0KGgo, JPEG begins /9j/, GIF begins R0lGOD, WebP begins UklGR, and SVG usually begins PHN2Zy or PD94bWw. Those are the Base64 forms of each format\'s fixed first bytes, which is also how this page detects the type.',
      },
      {
        q: 'Why will my Base64 string not decode to an image?',
        a: 'The usual causes are a string cut short when copying, quotes or other text left around it, URL-safe characters (- and _) in place of + and /, or data that is valid Base64 but is not an image, such as a PDF or JSON. The error message says which of these the page ran into.',
      },
      {
        q: 'What is the difference between a data URL and a Base64 string?',
        a: 'A data URL is a Base64 string with a header in front: data:, the media type, ;base64 and a comma, as in data:image/png;base64,iVBOR…. The part after the comma is the image itself. Browsers need the full data URL in src or url(); most APIs send only the Base64 part.',
      },
      {
        q: 'How do I decode a Base64 image on the command line?',
        a: 'On Linux, base64 -d image.txt > image.png. On macOS, base64 -D -i image.txt -o image.png. Remove the data:image/…;base64, header first if the text is a data URL, since the header is not Base64.',
      },
    ],
  },
};
