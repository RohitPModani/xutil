import type { SEODescriptionContent } from './types';

export const inspectorsSeo: Record<string, SEODescriptionContent> = {
  cidrSplitter: {
    title: 'CIDR Splitter',
    seo: 'CIDR Splitter: Divide a Subnet into Equal Parts | XUtil',
    body: `Split an IPv4 CIDR block into equal subnets, by new prefix length or by how many you need, and list each network, broadcast and host range.

## How to use

1. Enter the block to divide, such as \`10.0.0.0/16\`.
2. Choose **Prefix length** and enter the size of the pieces (\`20\` for /20s), or choose **Number of subnets** and enter how many you need.
3. Read the table: one row per subnet with its CIDR, network address, broadcast address, first and last usable host and the number of usable hosts.
4. Use Copy for the table as tab-separated text, which pastes into a spreadsheet, or CSV to download \`subnets.csv\`.

## What it does

- Divides the block into subnets of one size. Going from /16 to /20 gives 16 subnets of 4,096 addresses each.
- A number of subnets is rounded up to the next power of two, because a block can only be halved. Asking for 6 gives 8, and a note says so.
- Usable hosts leave out the network and broadcast addresses. A /31 is treated as a point-to-point link with both addresses usable (RFC 3021), and a /32 as one host. For those two sizes the Broadcast column is only the last address of the block.
- An address inside a block, such as \`10.0.5.9/16\`, is read as the block it belongs to, and a note names it.
- The table stops at 1,024 rows. The line under it always gives the true number of subnets, and Copy and CSV hold the rows that are listed.

## What it does not do

- IPv6. The IPv6 subnet calculator on this site splits IPv6 networks.
- Subnets of different sizes from one block (VLSM). Every piece is the same size.
- Anything on your network. It is arithmetic on the numbers you type.

## Example

\`\`\`
192.168.1.0/24 split into /26

192.168.1.0/26    hosts 192.168.1.1   to 192.168.1.62    broadcast 192.168.1.63
192.168.1.64/26   hosts 192.168.1.65  to 192.168.1.126   broadcast 192.168.1.127
192.168.1.128/26  hosts 192.168.1.129 to 192.168.1.190   broadcast 192.168.1.191
192.168.1.192/26  hosts 192.168.1.193 to 192.168.1.254   broadcast 192.168.1.255
\`\`\`

## Privacy

The calculation runs in the page. The addresses you enter are not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I split a /24 into 4 subnets?',
        a: 'Add two bits to the prefix: four subnets need two more bits, so a /24 becomes four /26 blocks of 64 addresses each, with 62 usable hosts. For 192.168.1.0/24 they start at .0, .64, .128 and .192.',
      },
      {
        q: 'How many subnets do I get when I change the prefix length?',
        a: 'Two to the power of the difference. Going from /16 to /20 is four more bits, so 16 subnets. Going from /24 to /27 is three more bits, so 8 subnets of 32 addresses each.',
      },
      {
        q: 'What if I need a number of subnets that is not a power of two?',
        a: 'Round up. A block can only be cut in half, then in half again, so the possible counts are 2, 4, 8, 16 and so on. If you need 6 subnets you split into 8 and keep two spare.',
      },
      {
        q: 'Why does a /31 have two usable hosts and not zero?',
        a: 'RFC 3021 allows a /31 on a point-to-point link, where there is no need for a network or broadcast address, so both addresses are given to the two ends. A /32 is a single address, used for one host or a loopback.',
      },
    ],
  },

  ipRangeToCidr: {
    title: 'IP Range to CIDR',
    seo: 'IP Range to CIDR Converter (and CIDR to Range) | XUtil',
    body: `Convert an IPv4 address range into the shortest list of CIDR blocks that covers it exactly, or expand CIDR blocks into their first and last address.

## How to use

1. For one range, stay on **Start and end** and enter the first and last address. You can also paste a whole range such as \`10.0.0.5 - 10.0.0.20\` into the first field.
2. For several, switch to **List of ranges** and paste one range per line. The two addresses can be separated by a hyphen, a comma, a space or the word \`to\`.
3. To go the other way, switch to **CIDR to range** and paste one block per line.
4. Copy the result, or Download it as a text file.

## What it does

- Finds the fewest CIDR blocks that together cover every address from the start to the end, and no address outside it. Both ends are included.
- Works across the whole IPv4 space: \`0.0.0.0 - 255.255.255.255\` gives \`0.0.0.0/0\`.
- A line with a single address is a range of one and gives a /32.
- In the other direction, each block becomes \`first - last\`. A block written with host bits set, such as \`10.0.0.9/24\`, is read as the block it sits in.
- The line under the result counts the blocks and the addresses they cover.
- Errors say what to change: which line, which part is not a number from 0 to 255, or that the end is below the start.

## What it does not do

- IPv6 ranges.
- Merging. Each line of a list is converted on its own, so two ranges that touch or overlap are not combined into one block.
- More than 2,000 lines at a time.

## Example

\`\`\`
192.168.0.1 - 192.168.0.254
→
192.168.0.1/32
192.168.0.2/31
192.168.0.4/30
192.168.0.8/29
192.168.0.16/28
192.168.0.32/27
192.168.0.64/26
192.168.0.128/26
192.168.0.192/27
192.168.0.224/28
192.168.0.240/29
192.168.0.248/30
192.168.0.252/31
192.168.0.254/32
\`\`\`

## Privacy

The conversion runs in the page. The addresses you paste are not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert an IP range to CIDR notation?',
        a: 'Start at the first address and take the largest block that begins there and does not run past the end, then repeat from the next address until the range is used up. This page does that for you: enter the start and end and it lists the blocks.',
      },
      {
        q: 'Why does one IP range turn into several CIDR blocks?',
        a: 'A CIDR block must hold a power-of-two number of addresses and start on a multiple of its own size. Most ranges do not fit that shape, so they are written as a list of blocks. 192.168.0.1 to 192.168.0.254 needs 14 blocks, while 192.168.0.0 to 192.168.0.255 is one /24.',
      },
      {
        q: 'How do I find the first and last IP address of a CIDR block?',
        a: 'The first address has every host bit set to 0 and the last has every host bit set to 1. For 10.0.0.0/22 that is 10.0.0.0 to 10.0.3.255. The CIDR to range view on this page does it for a list of blocks.',
      },
      {
        q: 'Can a firewall rule take a range that is not a CIDR block?',
        a: 'Some can, but many firewalls, cloud security groups and routing tables accept only CIDR blocks. In that case convert the range to its list of blocks and add one rule per block.',
      },
    ],
  },

  unicodeInspector: {
    title: 'Unicode Inspector',
    seo: 'Unicode Inspector: Code Points, UTF-8 and UTF-16 | XUtil',
    body: `Paste text and see each character's code point, UTF-8 bytes, UTF-16 units, escapes, category, script and block, grouped by grapheme cluster.

## How to use

1. Type or paste text. The four totals update as you type: graphemes, code points, UTF-16 units and UTF-8 bytes.
2. Read the table. Each row is one code point, and a character made of several code points spans several rows.
3. To look up a code point, type it as \`U+1F600\`, \`\\u{1F600}\` or \`\\uD83D\\uDE00\`. Several can be separated by spaces or commas. Untick the box under the input if you want that notation inspected as plain text.
4. Copy takes the table as tab-separated text.

## What it does

- For each code point: \`U+XXXX\`, the decimal value, the UTF-8 bytes and UTF-16 code units in hex, the numeric HTML entity, and the JavaScript and CSS escapes.
- General category (such as \`Lu\`, uppercase letter) and script come from your browser's own Unicode data, so they are as current as the browser.
- The Unicode block comes from a built-in table of about 150 of the main blocks. A code point outside them is marked as not in the table.
- Groups code points into grapheme clusters, the units a reader sees as one character, using \`Intl.Segmenter\`. In a browser without it, each code point is listed on its own and the page says so.
- Lists the first 500 code points of long text. The totals always cover all of it, up to 200,000 characters.

## What it does not do

- **Character names are not shown.** Names such as "LATIN SMALL LETTER E WITH ACUTE" need the Unicode name database, which is not bundled with this page.
- Scripts are named for 40 common ones. Any other script is reported as Other.
- It does not hunt for hidden characters. To find and remove zero-width spaces and direction controls in a long text, use the Invisible Character Detector.
- No normalisation: the text is shown as it was pasted, so a precomposed é and an e followed by a combining accent look the same but list differently.

## Example

\`\`\`
é   U+00E9    UTF-8 C3 A9          UTF-16 00E9         &#xE9;      \\u00E9
😀  U+1F600   UTF-8 F0 9F 98 80    UTF-16 D83D DE00    &#x1F600;   \\u{1F600}
\`\`\`

## Privacy

Everything is worked out in the page. The text you paste is not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I find the Unicode code point of a character?',
        a: 'Paste the character into the box. The table shows its code point as U+ followed by hex digits, with the decimal value, the UTF-8 bytes and the escapes for HTML, JavaScript and CSS beside it.',
      },
      {
        q: 'Why does one emoji count as several characters?',
        a: 'Many emoji are sequences. A person at a laptop is three code points: a woman, a zero width joiner and a laptop. Emoji above U+FFFF also take two UTF-16 units each, so the length a program reports can be 5 or more for what a reader sees as one character.',
      },
      {
        q: 'What is the difference between UTF-8 and UTF-16?',
        a: 'Both encode the same code points. UTF-8 uses one to four bytes per code point and keeps ASCII as single bytes, which is why files and the web use it. UTF-16 uses one or two 16-bit units and is what JavaScript, Java and Windows use for strings in memory.',
      },
      {
        q: 'How do I type a character from its U+ code?',
        a: 'Enter the code here as U+ and the hex digits, for example U+00E9, and the page shows the character so you can copy it. In HTML you can write it as &#xE9; and in JavaScript as \\u00E9.',
      },
    ],
  },

  hexViewer: {
    title: 'Hex Viewer',
    seo: 'Hex Viewer: View Any File as a Hex Dump Online | XUtil',
    body: `A hex viewer that opens any file in your browser and shows its bytes as a classic hex dump: offsets, hex in groups of eight, and an ASCII column.

## How to use

1. Open a file with the picker or drop it on the page, or paste text to see its UTF-8 bytes.
2. Read the size and the detected file type beside it, then the dump below.
3. Change the layout if you like: 8, 16 or 32 bytes per row, offsets in hex or decimal, and hex digits in lower or upper case.
4. Move through the file with Previous and Next, or type an offset such as \`4096\` or \`0x1000\` and press Go.
5. Copy takes the rows on show. Download all saves the whole dump as a text file.

## What it does

- Each row has the offset of its first byte, the bytes in hex, and the same bytes as text between bars, with \`.\` for anything that is not printable ASCII. At 16 bytes per row the layout matches \`hexdump -C\`.
- Reads only the part of the file that is on show, 64 rows at a time, so a file of several gigabytes opens as quickly as a small one. Files up to 4,096 MB are accepted.
- Names the file type from the signature in its first bytes: PNG, JPEG, GIF, WebP, PDF, ZIP, GZIP, ELF, Mach-O, Windows executables with an MZ header, and Java class files.
- Download all is offered for data up to 1 MB, because the dump is about five times the size of the data.

## What it does not do

- It is a viewer, not an editor: bytes cannot be changed or saved back.
- There is no search for a byte sequence or a string.
- The text column is ASCII only. Bytes of UTF-8 or UTF-16 text beyond ASCII appear as dots.
- Type detection looks at the first bytes and nothing else. ZIP-based formats such as DOCX, XLSX and JAR are reported as ZIP, and a file with no known signature is reported as having none.

## Example

\`\`\`
00000000  48 65 6c 6c 6f 2c 20 77  6f 72 6c 64 0a 00 01 02  |Hello, world....|
00000010  ff 7f 7e 20 41 42 43 44  45 46 47 48 49 4a 4b 4c  |..~ ABCDEFGHIJKL|
00000020  4d 4e 4f 50                                       |MNOP|
\`\`\`

## Privacy

The file is read by your browser from your own disk. It is not uploaded, and nothing is kept once you close or clear the page.`,
    faq: [
      {
        q: 'How do I view a file in hex without installing anything?',
        a: 'Open it in a browser-based hex viewer such as this one: choose the file and its bytes are shown as a hex dump, read locally and not uploaded. On macOS and Linux the commands hexdump -C and xxd do the same in a terminal.',
      },
      {
        q: 'What do the columns of a hex dump mean?',
        a: 'The first column is the offset, the position in the file of the first byte on that row. The middle shows each byte as two hex digits. The last column shows the same bytes as text, with a dot for any byte that is not a printable ASCII character.',
      },
      {
        q: 'How can I tell what type a file really is?',
        a: 'Most formats begin with a fixed signature, often called magic bytes. A PNG starts with 89 50 4E 47, a PDF with %PDF-, a ZIP with PK and a JPEG with FF D8 FF. Looking at the first row of a hex dump tells you the type whatever the file is named.',
      },
      {
        q: 'Can a browser hex viewer open a very large file?',
        a: 'Yes, if it reads the file in pieces. This page reads only the rows on show, so opening a file of several gigabytes takes no longer than a small one. Downloading the whole dump as text is limited to 1 MB of data.',
      },
    ],
  },

  markdownToHtml: {
    title: 'Markdown to HTML Converter',
    seo: 'Markdown to HTML Converter with Preview | XUtil',
    body: `Convert Markdown to HTML source in your browser, with GitHub Flavoured Markdown, sanitising, optional heading ids and a rendered preview.

## How to use

1. Paste Markdown, or load a \`.md\` file with the picker or by dropping it on the page.
2. The HTML source appears on the right. Switch to **Preview** to see it rendered.
3. Set the options: sanitise the HTML (on by default), add an id to each heading, and wrap the result as a complete HTML document.
4. Copy the HTML, or Download it as an \`.html\` file named after the loaded file.

## What it does

- Converts with the marked library in GitHub Flavoured Markdown mode: tables, task lists, strikethrough, fenced code blocks and bare URLs turned into links.
- **Sanitise** passes the HTML through DOMPurify, which removes \`<script>\`, event handler attributes such as \`onerror\`, \`javascript:\` links and embedded frames. \`<style>\` and \`<form>\` tags are removed as well.
- The preview is always sanitised, whether or not the option is ticked.
- **Heading ids** use GitHub's rules, so \`## Getting Started\` becomes \`<h2 id="getting-started">\` and a repeated heading gets \`-1\`, \`-2\`. They match the links made by the Markdown Table of Contents Generator.
- **Complete document** adds a doctype, \`<html>\`, a UTF-8 charset, a viewport tag and a \`<title>\` taken from the first heading, or from the loaded file's name when there is none.

## What it does not do

- No CSS is added. The output is plain HTML and takes on the styles of the page you put it in.
- No syntax highlighting: a code block keeps its language as a class, such as \`language-js\`, for a highlighter to use.
- A single line break stays a line break in the source, not a \`<br>\`, as in standard Markdown.
- Footnotes, maths, emoji shortcodes and YAML front matter are not understood and are converted as ordinary text.
- With sanitising off, raw HTML in the Markdown is copied through as written, scripts included.

## Example

\`\`\`
## Tasks

- [x] Write the *draft*
- [ ] Publish
→
<h2>Tasks</h2>
<ul>
<li><input checked="" disabled="" type="checkbox"> Write the <em>draft</em></li>
<li><input disabled="" type="checkbox"> Publish</li>
</ul>
\`\`\`

## Privacy

The conversion runs in the page. Your Markdown and any file you load stay on your device, and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert Markdown to HTML?',
        a: 'Run it through a Markdown parser. Paste the Markdown here and the HTML source appears beside it, ready to copy or download. On the command line, pandoc file.md -o file.html does the same.',
      },
      {
        q: 'Is it safe to put HTML converted from Markdown on a web page?',
        a: 'Only if it is sanitised or you wrote the Markdown yourself. Markdown allows raw HTML, so a script tag or an onerror attribute in the source ends up in the output. Sanitising removes those, and it is on by default here.',
      },
      {
        q: 'Does Markdown to HTML conversion support tables and task lists?',
        a: 'Those belong to GitHub Flavoured Markdown, not the original Markdown, so it depends on the converter. This one supports GFM tables, task lists, strikethrough and automatic links.',
      },
      {
        q: 'How do I link to a heading in the converted HTML?',
        a: 'The heading needs an id. Tick "Add an id to each heading" and each one gets an id made from its text, such as getting-started, which you can link to as #getting-started.',
      },
    ],
  },

  markdownTocGenerator: {
    title: 'Markdown Table of Contents Generator',
    seo: 'Markdown Table of Contents Generator | XUtil',
    body: `Generate a table of contents for a Markdown file: a nested list of links to its headings, with anchors built the way GitHub or GitLab builds them.

## How to use

1. Paste the Markdown, or load a \`.md\` file.
2. Choose the top and deepest heading levels to include, bullets or numbers, the indent, and whether the anchors are for GitHub or GitLab.
3. Copy the list and paste it into the document, or Download it.
4. To have it placed for you, put \`<!-- toc -->\` and \`<!-- tocstop -->\` on their own lines where the list should go. The **Updated document** box then holds the whole file with the list between the markers, replacing whatever was there.

## What it does

- Reads headings written with hashes, with or without closing hashes, and Setext headings underlined with \`===\` or \`---\`.
- Ignores lines that start with \`#\` inside fenced code blocks, both backtick and tilde fences, and inside indented code.
- Strips emphasis, code marks, images and link targets from each heading, so the link text is plain.
- **GitHub anchors**: lower case, punctuation and symbols removed except hyphens and underscores, each space turned into a hyphen, and \`-1\`, \`-2\` added when a heading repeats.
- **GitLab anchors** follow the rules in GitLab's Markdown documentation: the same, but runs of hyphens become one hyphen and an anchor that is only digits gets an \`anchor-\` prefix.
- Nests by heading level. A skipped level, such as an h3 straight under an h1, is indented once. Numbered lists nest by at least 3 spaces, which Markdown needs.

## What it does not do

- Headings inside block quotes and list items are not listed, though they still count when repeated headings are numbered, as they do on the site.
- Headings written as HTML tags, such as \`<h2>\`, are not read.
- Emoji shortcodes such as \`:smile:\` are treated as the text they are typed as, so the anchor of a heading that uses one may differ from the site's.
- It does not check the links against a rendered page. Other renderers build anchors differently.

## Example

\`\`\`
# Project
## Install
## Usage
### Options
## Install
→
- [Project](#project)
  - [Install](#install)
  - [Usage](#usage)
    - [Options](#options)
  - [Install](#install-1)
\`\`\`

## Privacy

The headings are read and the list is built in the page. Your document is not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I add a table of contents to a README on GitHub?',
        a: 'Add a list of links to the headings, each pointing at the heading\'s anchor, for example - [Install](#install). Paste the README here to get that list. GitHub also shows an outline button above a rendered file, but that does not put a list in the document.',
      },
      {
        q: 'How does GitHub turn a heading into an anchor link?',
        a: 'It lower-cases the heading text, removes punctuation and symbols other than hyphens and underscores, and replaces each space with a hyphen. "Getting Started (v2)" becomes #getting-started-v2. Letters in any script are kept.',
      },
      {
        q: 'What happens when two headings have the same text?',
        a: 'The first keeps the plain anchor and later ones get a number: #install, then #install-1, then #install-2. The generated list uses the same numbering, so each link goes to the right heading.',
      },
      {
        q: 'Why is a heading missing from the table of contents?',
        a: 'It is probably outside the chosen levels, which default to h1 to h3, or it sits inside a code block, a block quote or a list item. A line such as #tag with no space after the hash is not a heading either.',
      },
    ],
  },
};
