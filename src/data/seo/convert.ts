import type { SEODescriptionContent } from './types';

export const convertSeo: Record<string, SEODescriptionContent> = {
  curlConverter: {
    title: 'cURL to Code Converter',
    seo: 'cURL to Fetch, Axios and Python Converter | XUtil',
    body: `A cURL converter that turns a curl command, including Copy as cURL from browser dev tools, into JavaScript fetch, axios or Python requests code.

## How to use

1. Paste a curl command. In a browser's dev tools, right-click a request in the Network tab and choose Copy as cURL; the bash and the Windows cmd versions are both read.
2. Choose the output: fetch, axios or Python requests. The code updates as you type.
3. The shell is detected from the command, where \`^"\` quoting or a \`^\` at a line end means Windows cmd. Set it by hand if the guess is wrong.
4. Read the list under the code: it names every option that was not carried over. Then copy the code or download it.

## What it does

- Splits the command the way the shell would: single quotes, double quotes with backslash escapes, \`$'…'\` strings with \`\\n\`, \`\\xHH\` and \`\\uHHHH\`, and backslash line continuations. For Windows cmd it applies the \`^\` escapes first and then the C runtime's backslash and quote rules.
- Reads the URL and \`-X\`, \`-H\`, \`-d\`, \`--data-raw\`, \`--data-binary\`, \`--data-urlencode\`, \`--json\`, \`-F\`, \`--form-string\`, \`-u\`, \`-b\`, \`-A\`, \`-e\`, \`--oauth2-bearer\`, \`-G\`, \`-I\`, \`-k\` and \`-L\`, including joined short flags such as \`-sSL\` and \`-XPOST\`.
- Picks the method as curl does: POST when there is data or a form, HEAD for \`-I\`, GET with the data moved into the query string for \`-G\`, and whatever \`-X\` says otherwise. A \`-d\` body with no content type gets \`application/x-www-form-urlencoded\`, which is what curl sends.
- A JSON body sent as JSON becomes an object literal, with \`JSON.stringify\` for fetch and \`json=\` for requests, but only when serialising it again gives back the same JSON. A body holding an integer above 2^53 or a repeated key stays a string.
- \`-u\` becomes a Basic \`Authorization\` header for fetch and \`auth\` for axios and requests. \`-F\` becomes \`FormData\` or a requests \`files\` list. \`-k\` becomes \`verify=False\` or an https agent; fetch has no equivalent, so it gets a comment instead.
- It does not expand shell variables such as \`$TOKEN\`, and it does not read files named with \`@\`: uploads appear as placeholders in JavaScript and as \`open()\` calls in Python. Proxies, timeouts, client certificates, output files and options it does not know are not converted, and each one is listed under the code. Only the first URL is used.
- Without \`-L\` curl does not follow redirects, while fetch, axios and requests follow them by default. The generated code leaves those defaults alone.

## Example

\`\`\`
curl https://api.example.com/users -u ada:secret -H 'Content-Type: application/json' -d '{"name":"Ada"}'
→
const response = await fetch('https://api.example.com/users', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Basic ' + btoa('ada:secret'),
  },
  body: JSON.stringify({
    "name": "Ada"
  }),
});
\`\`\`

## Privacy

The command is parsed in the browser. No request is made, to the URL in the command or to anywhere else, and nothing is stored. A command copied from dev tools usually carries cookies and tokens, so treat the generated code as a secret too.`,
    faq: [
      {
        q: 'How do I convert a curl command to fetch?',
        a: 'The URL becomes the first argument to fetch, -X becomes the method, each -H becomes an entry in headers and -d becomes the body. curl sends POST whenever -d is present, so the method has to be set to POST even if the command has no -X.',
      },
      {
        q: 'How do I copy a request as cURL from Chrome?',
        a: 'Open DevTools, go to the Network tab, right-click the request and choose Copy, then Copy as cURL. On Windows there are two versions, cmd and bash; either can be pasted here. The copied command includes your cookies and authorisation headers.',
      },
      {
        q: 'What is the Python requests equivalent of curl -d?',
        a: 'requests.post(url, data=body) sends the same body. For a JSON body use json= with a dictionary, for -F use files=, and for -u use auth=(user, password).',
      },
      {
        q: 'Why does my fetch call fail with a CORS error when the curl command works?',
        a: 'curl is not a browser, so the same-origin policy does not apply to it. A page calling fetch needs the server to allow its origin with CORS headers, and the browser also ignores some headers set from script, such as Cookie and Origin. Running the code in Node or on a server avoids both.',
      },
    ],
  },

  stringEscape: {
    title: 'String Escape / Unescape',
    seo: 'String Escape and Unescape: JSON, JS, SQL, Shell | XUtil',
    body: `Escape or unescape a string for JSON, JavaScript, Python, SQL, CSV, the shell or a regular expression, with quotes, backslashes and Unicode handled exactly.

## How to use

1. Pick the format: JSON, JavaScript, Python, SQL, CSV, Shell or Regex.
2. Choose Escape or Unescape. Regex is escape only.
3. Paste the text. The result updates as you type, and an escape that is not valid is reported with its position.
4. When escaping, *Add quotes* wraps the result in the format's quotes (JSON, JavaScript, Python, SQL) and *ASCII only* writes every non-ASCII character as an escape (JSON, JavaScript, Python).

## What it does

- **JSON**: escapes \`"\`, \`\\\` and control characters, giving the same text as \`JSON.stringify\`. With *ASCII only*, a character outside the Basic Multilingual Plane, such as an emoji, becomes a surrogate pair.
- **JavaScript**: escapes both kinds of quote, backslashes, line breaks, and invisible characters as \`\\xHH\` or \`\\uHHHH\`. The result is for a single-quoted or double-quoted string; backticks and \`\${\` are not escaped, so it is not safe inside a template literal.
- **Python**: the same for a \`str\` literal, with \`\\UHHHHHHHH\` for characters above U+FFFF when *ASCII only* is on. It does not produce bytes or raw-string literals.
- **SQL**: doubles each single quote, the standard SQL rule used by PostgreSQL, SQLite, SQL Server and Oracle. Backslashes are left alone, so it is not enough for MySQL in its default mode, where a backslash is also an escape. It is no substitute for parameterised queries.
- **CSV**: treats the input as one field and quotes it when it holds a comma, a quote, a line break or a space at either end, doubling the quotes inside. It does not split text into rows or columns.
- **Shell**: wraps the text in single quotes and writes each single quote as \`'\\''\`, which sh, bash and zsh pass on unchanged. It is not for cmd or PowerShell. Unescape reads one shell word and expands nothing.
- **Regex**: escapes \`\\ ^ $ . * + ? ( ) [ ] { } |\` and \`/\`, and writes line breaks and tabs as \`\\n\`, \`\\r\` and \`\\t\`.
- Unescape accepts the string with or without its surrounding quotes. It does not guess: \`\\x41\` is an error in JSON, an octal escape is an error in JavaScript, and Python's \`\\N{name}\` form is not supported.

## Example

\`\`\`
She said "hi"
C:\\temp
→ JSON, with quotes
"She said \\"hi\\"\\nC:\\\\temp"

it's $HOME
→ Shell
'it'\\''s $HOME'
\`\`\`

## Privacy

Escaping and unescaping run in the browser. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I escape a string for JSON?',
        a: 'Put a backslash before every double quote and backslash, write line breaks and tabs as \\n and \\t, and write any other control character as \\u followed by four hex digits. Nothing else needs escaping, including single quotes and non-ASCII characters.',
      },
      {
        q: 'How do you escape a single quote in SQL?',
        a: "Double it: the name O'Brien is written 'O''Brien'. This is standard SQL and works in every major database. For values that come from users, use a parameterised query instead of building the string yourself.",
      },
      {
        q: 'How do I escape a string for a shell command?',
        a: "Wrap it in single quotes, inside which the shell treats every character literally, and replace each single quote in the text with '\\'' (close the quotes, an escaped quote, open them again).",
      },
      {
        q: 'Which characters need escaping in a regular expression?',
        a: 'Fourteen characters have a special meaning outside a character class: \\ ^ $ . * + ? ( ) [ ] { } and |. A forward slash also needs a backslash inside a JavaScript regex literal, because it would end the literal.',
      },
    ],
  },

  svgOptimizer: {
    title: 'SVG Optimizer',
    seo: 'SVG Optimizer: Minify SVG Online with SVGO | XUtil',
    body: `An SVG optimizer that shrinks SVG files with SVGO in the browser, showing the size before and after and a rendered preview of both versions.

## How to use

1. Paste SVG markup or load an \`.svg\` file of up to 5 MB. The optimised markup appears as you type.
2. Read the sizes under the editor: original, optimised and the percentage saved.
3. Adjust the options if needed, and compare the two previews to check that nothing visible changed.
4. Copy the result or download it as \`.min.svg\`, named after the loaded file.

## What it does

- Runs SVGO 4 with its default preset. That removes comments, metadata, editor data, the XML declaration and doctype, hidden and empty elements and unused definitions; collapses needless groups; converts basic shapes to paths; and shortens path data, colours, transforms, styles and ids.
- **Multipass** runs the preset again until the output stops getting smaller.
- **Number precision** sets how many decimal places are kept, from 0 to 8, with 3 as the default. Lower values save more and move points further from where they were.
- **Keep viewBox** is on by default. Turned off, a \`viewBox\` that only repeats the width and height is removed. **Remove width and height** drops those two attributes and keeps a \`viewBox\`, so the image scales to its container.
- **Prettify** indents the output by two spaces instead of writing one line.
- The previews are drawn as images from data URLs, never inserted into the page as markup, so a script inside the SVG cannot run. An SVG without an \`xmlns\` attribute gets one for the preview only.
- It does not convert SVG to PNG, outline text, embed fonts or offer a switch for each SVGO plugin. Ids are shortened, which can break CSS or scripts elsewhere that refer to them by name. Markup that is not well-formed XML is reported with a line and column, not repaired.

## Example

\`\`\`
<svg xmlns="http://www.w3.org/2000/svg" width="24px" height="24px" viewBox="0 0 24 24">
  <!-- red dot -->
  <g fill="none">
    <circle cx="12.000" cy="12.000" r="10.000" fill="#ff0000"/>
  </g>
</svg>
→ 202 B to 132 B, 34.7% saved
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="red"/></svg>
\`\`\`

## Privacy

Optimising and previewing run in the browser. The file is not uploaded, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I reduce the size of an SVG file?',
        a: 'Remove what the renderer does not need: comments, editor metadata, empty groups and default attribute values, then shorten path data and round coordinates to two or three decimal places. An optimiser such as SVGO does all of this in one pass.',
      },
      {
        q: 'Does optimising an SVG reduce its quality?',
        a: 'Usually not visibly. Most of the saving is data that never affected the drawing. The one lossy step is rounding numbers; at three decimal places the difference is far below a pixel for ordinary icons, but at zero or one it can shift curves, so compare the previews.',
      },
      {
        q: 'Should I remove the viewBox from an SVG?',
        a: 'No, in most cases. The viewBox is what lets an SVG scale to any size set in CSS. Without it the drawing stays at its original pixel size and is cropped when the element is smaller.',
      },
      {
        q: 'What is SVGO?',
        a: 'SVGO (SVG Optimizer) is an open-source tool, written for Node.js, that applies a set of plugins to an SVG to remove redundant data. It is what most build tools and image pipelines use to minify SVG. This page runs its browser build.',
      },
    ],
  },

  svgJsx: {
    title: 'SVG to JSX Converter',
    seo: 'SVG to JSX Converter: SVG to React Component | XUtil',
    body: `An SVG to JSX converter that rewrites attributes and inline styles for React and can wrap the result in a typed component that spreads its props.

## How to use

1. Paste SVG markup or load an \`.svg\` file. The JSX updates as you type.
2. Leave *React component* on to get a function component, and give it a name. With no name it takes the loaded file's name, or \`Icon\`.
3. *Spread props* adds \`{...props}\` to the \`<svg>\` element; *TypeScript props* types them as \`SVGProps<SVGSVGElement>\`. *Keep comments* turns SVG comments into JSX comments.
4. Copy the code or download it as \`.jsx\` or \`.tsx\`.

## What it does

- Renames attributes to the props React expects: \`stroke-width\` to \`strokeWidth\`, \`class\` to \`className\`, \`xlink:href\` to \`xlinkHref\`, \`xml:space\` to \`xmlSpace\`. \`data-\` and \`aria-\` attributes keep their hyphens, and \`viewBox\` and other camelCase attributes keep their case.
- Turns a \`style\` string into an object: \`style="stop-opacity:1"\` becomes \`style={{ stopOpacity: 1 }}\`. Numbers stay strings unless React treats the property as unitless.
- Self-closes empty elements, drops the XML declaration and doctype, and puts the contents of a \`<style>\` element in a template literal.
- Leaves out attributes in an editor's namespace, such as \`inkscape:label\` and \`sodipodi:docname\`, because JSX has no way to write them. They are listed under the output.
- The spread comes last on the \`<svg>\`, so a prop you pass, such as \`width\` or \`className\`, replaces the one in the file.
- It does not optimise the drawing (run the SVG Optimizer first), replace colours with \`currentColor\`, change sizes or target React Native. The markup is read by the browser's HTML parser, so a broken file is repaired the way a browser would repair it, not reported. Only the first \`<svg>\` in the input is converted.

## Example

\`\`\`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-width="2" class="icon">
  <path d="M5 12h14" stroke-linecap="round" style="stroke: currentColor"/>
</svg>
→
import type { SVGProps } from 'react';

export default function ArrowRight(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      strokeWidth="2"
      className="icon"
      {...props}
    >
      <path
        d="M5 12h14"
        strokeLinecap="round"
        style={{ stroke: 'currentColor' }}
      />
    </svg>
  );
}
\`\`\`

## Privacy

The conversion runs in the browser. The SVG is parsed into an inert document, so nothing in it runs or loads. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I use an SVG in React?',
        a: 'There are three common ways: point an <img> at the file, let a bundler plugin such as SVGR import it as a component, or paste the markup into a component as JSX. Inline JSX is the one that lets you style the drawing with CSS and props, and it needs the attribute names converted first.',
      },
      {
        q: 'Why does React warn about stroke-width or class in my SVG?',
        a: 'JSX props follow JavaScript property names, so hyphenated SVG attributes are written in camelCase (strokeWidth, fillRule, clipPath) and class is written className. React still renders the hyphenated forms but logs an invalid DOM property warning for each.',
      },
      {
        q: 'What is SVGProps<SVGSVGElement>?',
        a: 'It is the type from the react package that describes every prop an <svg> element accepts, such as className, width, fill and onClick. Typing an icon component with it lets callers pass any of them through a spread.',
      },
      {
        q: 'Should I still write xlink:href in an SVG?',
        a: 'Not in new files. SVG 2 replaced xlink:href with plain href, and current browsers support it. Older files still use the xlink form, which React accepts as xlinkHref; this converter keeps whichever one the file has.',
      },
    ],
  },

  htmlJsx: {
    title: 'HTML to JSX Converter',
    seo: 'HTML to JSX Converter for React | XUtil',
    body: `An HTML to JSX converter that renames attributes, turns inline styles into objects, closes void elements and escapes braces so the markup compiles in React.

## How to use

1. Paste an HTML fragment or load an \`.html\` file. The JSX updates as you type.
2. Turn *Keep comments* off to drop HTML comments instead of converting them.
3. Read any notes under the output: they list what was left out or needs a second look.
4. Copy the JSX or download it as \`.jsx\`.

## What it does

- Renames attributes: \`class\` to \`className\`, \`for\` to \`htmlFor\`, and the rest to React's camelCase, such as \`tabindex\` to \`tabIndex\`, \`maxlength\` to \`maxLength\` and \`srcset\` to \`srcSet\`. \`data-\` and \`aria-\` attributes are unchanged.
- Writes boolean attributes bare (\`disabled="disabled"\` becomes \`disabled\`) and whole-number values of \`tabIndex\`, \`colSpan\`, \`rowSpan\`, \`maxLength\`, \`rows\` and similar as numbers.
- Turns \`style="margin-top: 8px"\` into \`style={{ marginTop: '8px' }}\`, and wraps an inline handler such as \`onclick="send()"\` in an arrow function under \`onClick\`.
- On inputs, \`value\` and \`checked\` become \`defaultValue\` and \`defaultChecked\`, and a textarea's text becomes \`defaultValue\`, so the fields stay editable.
- Self-closes void and empty elements, converts comments to \`{/* */}\`, escapes \`{\` and \`}\` in text, and wraps several top-level nodes in a fragment.
- Collapses whitespace as a browser does. Indentation between tags is dropped, a space that would show on screen is kept, and text inside \`<pre>\` is preserved exactly. The contents of \`<style>\` and \`<script>\` go into a template literal.
- Custom elements keep their attributes as written, and an inline \`<svg>\` is converted with the SVG rules.
- The input is read by the browser's HTML parser, so invalid markup is repaired the way a browser repairs it, and \`<html>\`, \`<head>\` and \`<body>\` tags are dropped while their contents stay. Attribute names JSX cannot express, such as \`@click\` and \`:class\`, are left out and listed. \`selected\` on an option is left as it is, the contents of a nested \`<template>\` are not converted, long lines of text are not wrapped, and no component is generated around the result.

## Example

\`\`\`
<label for="email" class="field">Email</label>
<input id="email" type="email" maxlength="80" required>
<button onclick="send()" style="margin-top: 8px">Send</button>
→
<>
  <label htmlFor="email" className="field">Email</label>
  <input id="email" type="email" maxLength={80} required />
  <button onClick={() => { send() }} style={{ marginTop: '8px' }}>Send</button>
</>
\`\`\`

## Privacy

The conversion runs in the browser. The HTML is parsed into an inert document, so its scripts do not run and its images are not fetched. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'What is the difference between HTML and JSX?',
        a: 'JSX is JavaScript syntax that looks like HTML. Attributes are props named in camelCase, class and for are written className and htmlFor, every element must be closed, style takes an object, and anything in braces is a JavaScript expression.',
      },
      {
        q: 'Why does React use className instead of class?',
        a: 'JSX props are named after DOM properties, and the DOM property for the class attribute is className, because class is a reserved word in JavaScript. The same reasoning gives htmlFor for the for attribute.',
      },
      {
        q: 'How do I write inline styles in JSX?',
        a: "Pass an object with camelCase property names: style={{ marginTop: '8px', fontWeight: 600 }}. A bare number gets px added, except for unitless properties such as opacity, zIndex, flex and lineHeight.",
      },
      {
        q: 'How do I write a comment in JSX?',
        a: 'Put a JavaScript block comment inside braces: {/* like this */}. An HTML comment written as <!-- --> is a syntax error in JSX.',
      },
    ],
  },
};
