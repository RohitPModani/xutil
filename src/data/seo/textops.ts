import type { SEODescriptionContent } from './types';

export const textopsSeo: Record<string, SEODescriptionContent> = {
  findReplace: {
    title: 'Find and Replace',
    seo: 'Find and Replace Text Online, with Regex | XUtil',
    body: `Find and replace text in the browser using plain text or a regular expression, with every match counted, highlighted and replaced as you type.

## How to use

1. Choose **Plain text** or **Regular expression**.
2. Type what to find and what to replace it with. Both fields take several lines, so a search can include line breaks.
3. Tick "Case-sensitive" or "Whole word" if you need them. In regular-expression mode, "^ and $ match each line" and ". matches line breaks" switch on the \`m\` and \`s\` flags.
4. Paste the text. After a short pause the match count, the text with its matches highlighted and the result all update.
5. Copy the result, or download it as \`replaced.txt\`.

## What it does

- Replaces every match. There is no "replace first only" and no stepping through matches one at a time.
- In plain-text mode the search and the replacement are both literal: \`.\`, \`*\`, \`$\` and \`\\\` mean themselves.
- In regular-expression mode the pattern is a JavaScript regular expression with the Unicode flag always on. \`\\p{L}\` works and \`.\` matches a whole emoji; in return, an unnecessary escape such as \`\\-\` outside a character class is a syntax error.
- In regular-expression mode the replacement understands \`$1\`, \`$<name>\`, \`$&\` and \`$$\` (a literal dollar sign), plus \`\\n\`, \`\\r\`, \`\\t\` and \`\\\\\`.
- The search ignores case unless "Case-sensitive" is ticked.
- "Whole word" accepts a match only when the characters on either side are not letters, digits, combining marks or underscores, in any script, so "café" is found as a word.
- A pattern that can match nothing, such as \`x*\` or \`^\`, has its empty matches counted and the replacement inserted at each one. The page tells you when that happens.
- The search runs in a Web Worker and is stopped after 2 seconds, so a pattern that backtracks without end cannot freeze the page.
- Limits: the first 5,000 matches are highlighted, and highlighting is switched off above 200,000 characters. The result is complete in both cases.
- It does not preserve the capitalisation of each replaced word, change the case of captured groups, or open files; paste the text in.

## Example

\`\`\`
Mode:          Regular expression
Find:          (\\d{4})-(\\d{2})-(\\d{2})
Replace with:  $3/$2/$1
Text:          Released 2024-01-15, patched 2024-03-02.

Matches:       2
Result:        Released 15/01/2024, patched 02/03/2024.
\`\`\`

## Privacy

The search runs in a Web Worker inside the browser. No request is made with the text, and nothing is stored.`,
    faq: [
      {
        q: 'How do I replace text with a new line?',
        a: 'Switch to Regular expression mode and type \\n in the Replace with field. Finding a comma and replacing it with \\n puts each item of a comma-separated list on its own line. In plain-text mode, press Enter in the Replace with field instead.',
      },
      {
        q: 'What do $1 and $& mean in a replacement?',
        a: '$1 inserts the text captured by the first pair of parentheses in the pattern, $2 the second, and so on. $<name> inserts a named group and $& the whole match. They work only in regular-expression mode, where $$ gives a literal dollar sign.',
      },
      {
        q: 'Why does a regular expression make the page hang?',
        a: 'A pattern with nested repeats, such as (a+)+$, can take exponential time on text that almost matches. This is called catastrophic backtracking. Here the search runs in a background worker and is stopped after 2 seconds; rewrite the pattern so its repeats cannot overlap.',
      },
      {
        q: 'How do I find and replace whole words only?',
        a: 'Tick "Whole word". A match then counts only when it is not next to a letter, digit or underscore, so searching for cat finds "cat" but not "concat" or "cats".',
      },
    ],
  },
  emailExtractor: {
    title: 'Email and URL Extractor',
    seo: 'Email and URL Extractor: Pull Them from Text | XUtil',
    body: `An email and URL extractor pulls every email address and link out of pasted text, with IPv4 addresses and phone-like numbers as options.

## How to use

1. Paste the text: an email thread, a log file, page source or a contact list. The lists update as you type.
2. Emails and URLs are always listed. Tick "IPv4 addresses" or "Phone-like numbers" to add those.
3. "Remove duplicates" is on by default. Tick "Sort" to order each list, and "Group URLs by domain" to put links under their host name.
4. Choose one per line or comma-separated.
5. Read the count for each kind, then copy a list or download it (\`emails.txt\`, \`urls.txt\`, \`ip-addresses.txt\`, \`phone-numbers.txt\`).

## What it does

- **Emails**: a name made of letters, digits and \`_ % + -\` with single dots or apostrophes inside it (\`o'neil@example.com\`), an @, and a domain with at least one dot and a top-level domain of two or more letters. Plus tags, subdomains and internationalised addresses are recognised, and a full stop that ends a sentence is left out. Quoted names and rarer characters such as \`!\` or an apostrophe are not picked up.
- An address inside a link's query string is listed. The \`user:password@host\` part of a URL is not mistaken for an address.
- **URLs**: anything that starts with a scheme and \`://\` (https, ftp, s3, file and so on) or with \`www.\`. Bare domains such as example.com and \`mailto:\` links are not listed as URLs.
- A URL ends at whitespace, a quotation mark or an angle bracket. Trailing sentence punctuation is dropped, and so is a closing bracket unless the URL contains the opening one, which keeps Wikipedia-style links such as \`/wiki/Rust_(programming_language)\` whole.
- **IPv4 addresses**: four numbers from 0 to 255 without leading zeros. Five-part version strings are skipped. IPv6 addresses are not extracted.
- **Phone-like numbers** are matched by shape only: 7 to 15 digits in groups separated by spaces, dots or hyphens, with an optional + country code and bracketed area code. A plain run of digits with no separator and no + is ignored, and dates, decimals and IP addresses are filtered out. Reference numbers of the same shape can still appear.
- Duplicates: emails are compared without regard to case and the first spelling is kept; URLs and IP addresses must match exactly; phone numbers are compared by their digits.
- Sorting is alphabetical, ignoring case; IP addresses sort by value.
- Grouping uses the host name with a leading \`www.\` removed. Subdomains are separate groups, and each heading shows how many links it holds.
- It does not check that an address exists or can receive mail, or that a link works. It reads pasted text only: it does not open files or fetch pages.

## Example

\`\`\`
Contact Jane <jane+news@example.com> or bob@mail.example.co.uk.
Docs: https://example.com/guide (see also www.example.org/faq).

Emails (2)
jane+news@example.com
bob@mail.example.co.uk

URLs (2)
https://example.com/guide
www.example.org/faq
\`\`\`

## Privacy

Extraction runs in the browser. No request is made with the text or to any address or link found in it, and nothing is stored.`,
    faq: [
      {
        q: 'How do I extract all email addresses from text?',
        a: 'Paste the text into the box. Every email address is listed, one per line or comma-separated, with duplicates removed unless you untick that option. Copy the list or download it as a text file.',
      },
      {
        q: 'Can I extract emails or links from a web page or a PDF?',
        a: 'Yes, by copying its text first. Select the page text, the page source or the text of the PDF, copy it and paste it in. The tool works on pasted text and does not open files or fetch pages itself.',
      },
      {
        q: 'Why is example.com not picked up as a URL?',
        a: 'A bare domain looks the same as a file name such as report.pdf or the end of one sentence running into the next. Only text that starts with a scheme such as https:// or with www. is treated as a URL.',
      },
      {
        q: 'Does the extractor check that the email addresses are valid?',
        a: 'It checks the shape only: a name, an @ and a domain with a top-level domain. Whether the mailbox exists can only be found out by the mail server for that domain, and this tool makes no network requests.',
      },
    ],
  },
  invisibleChars: {
    title: 'Invisible Character Detector',
    seo: 'Invisible Character Detector and Remover | XUtil',
    body: `An invisible character detector shows the zero-width spaces, direction controls and other hidden Unicode characters in pasted text, and removes them.

## How to use

1. Paste the text, up to 2,000,000 characters.
2. Read the **Revealed** view: each invisible character is replaced by a labelled marker such as ZWSP or NBSP. Hover over a marker for its code point and name.
3. Read the **Found** table: one row per character with its Unicode name, code point, kind, count and the line:column where it first appears.
4. Tick "Show tabs" or "Show line endings (CR, LF)" to mark those as well.
5. Choose whether unusual spaces become a normal space or are removed, then copy the **Cleaned** text or download it as \`cleaned.txt\`.

## What it does

- **Zero-width and formatting characters**: zero-width space, non-joiner and joiner, word joiner, the byte order mark (U+FEFF), soft hyphen, combining grapheme joiner, Mongolian vowel separator, the invisible mathematical operators and the interlinear annotation marks.
- **Spaces**: no-break and narrow no-break space, every space from U+2000 to U+200A, ideographic space, Ogham space mark, medium mathematical space, line and paragraph separators, the Hangul fillers and the blank Braille pattern.
- **Direction controls**: the marks LRM, RLM and ALM, the embeddings LRE and RLE, the overrides LRO and RLO, the isolates LRI, RLI and FSI, and the terminators PDF and PDI. A warning appears when an embedding, override or isolate is present.
- **Tag characters** (U+E0000 to U+E007F), each shown with the ASCII character it mirrors, so hidden text can be read off the markers.
- **Variation selectors** VS1 to VS256 and the Mongolian free variation selectors.
- **Control characters**: the C0 and C1 codes and DEL. Tabs, carriage returns and line feeds are reported only on request.
- Ordinary uses are counted separately and left alone: a joiner between two emoji, a variation selector after an emoji, keycap digit or Han character, joiners between letters of Arabic-script languages such as Persian and of the main Indic scripts, zero-width spaces between Thai, Lao, Khmer or Myanmar letters, and the tag characters inside a flag emoji. Tick "Also mark and remove characters in ordinary use" to treat them like the rest.
- Positions are line:column starting at 1, with columns counted in Unicode code points, so an emoji is one column and a combining accent is a column of its own. A line ends at LF, CRLF or a lone CR.
- The cleaned copy drops everything flagged. Unusual spaces become a normal space (line and paragraph separators become a line feed) or are removed, as you choose. Tabs and line endings are never changed.
- Limits: the Revealed view shows the first 100,000 characters or 5,000 markers. The table and the cleaned copy cover the whole text.
- It does not detect look-alike letters (a Cyrillic "а" in place of a Latin "a"), normalise Unicode, or flag ordinary spaces at the ends of lines.

## Example

\`\`\`
Input, with U+200B after "user" and U+00A0 before "km":
username 10 km

Revealed:  user[ZWSP]name 10[NBSP]km
Found:     ZWSP  ZERO WIDTH SPACE  U+200B  count 1  first at 1:5
           NBSP  NO-BREAK SPACE    U+00A0  count 1  first at 1:13
Cleaned:   username 10 km
\`\`\`

## Privacy

The scan runs in the browser. No request is made with the text, and nothing is stored.`,
    faq: [
      {
        q: 'What is a zero-width space?',
        a: 'U+200B, a character with no width that marks a place where a line may break. Most editors do not show it, but it is still part of the text, so two strings that look identical can compare as different.',
      },
      {
        q: 'How do I remove invisible characters from text?',
        a: 'Paste the text and copy the Cleaned output. Zero-width characters, direction controls, tag characters and control codes are removed, and unusual spaces are replaced with a normal space or removed. Joiners that hold an emoji together are kept unless you ask otherwise.',
      },
      {
        q: 'Why does copied text contain hidden characters?',
        a: 'Word processors, web pages and chat applications insert them for layout: no-break spaces to keep words together, soft hyphens for hyphenation, zero-width joiners inside emoji and direction marks around right-to-left text. They survive copy and paste.',
      },
      {
        q: 'What is a bidirectional override attack?',
        a: 'Unicode direction controls such as U+202E can make a line of source code display in a different order from the one the compiler reads, hiding what it does from a reviewer. The technique was published in 2021 as Trojan Source (CVE-2021-42574).',
      },
    ],
  },
  markdownTable: {
    title: 'Markdown Table Generator',
    seo: 'Markdown Table Generator from CSV or JSON | XUtil',
    body: `A Markdown table generator turns CSV, spreadsheet cells or a JSON array into a GitHub-flavoured Markdown table, and turns a table back into CSV.

## How to use

1. Paste CSV, cells copied from a spreadsheet, or a JSON array of objects. The format is detected; "Input format" overrides it.
2. Untick "First row is the header" if the data has no column names.
3. Pick the alignment (left, centre or right) and whether to pad the columns so the pipes line up.
4. Copy the table or download it as \`table.md\`. The preview underneath shows how it renders.
5. To go the other way, paste a Markdown table: the output becomes CSV, downloadable as \`table.csv\`.

## What it does

- Detection: text starting with \`[\` or \`{\` is JSON; a first line containing a pipe followed by a delimiter row is a Markdown table; a tab in the first line means TSV, which is what spreadsheets put on the clipboard; anything else is CSV.
- CSV and TSV are read by Papa Parse, so quoted fields, doubled quotes and line breaks inside a cell are handled, and comma, semicolon, tab and pipe delimiters are worked out automatically. Blank lines are skipped.
- JSON: an array of objects becomes one row per object, with a column for every key in the order first seen. Missing values are empty cells, and nested objects and arrays are written as JSON text. An array of arrays and a single object are also accepted.
- A pipe inside a cell is written as \`\\|\` and a line break as \`<br>\`. Cells are trimmed. Other Markdown in a cell, such as asterisks, backticks and links, is passed through and will render as Markdown.
- The alignment applies to every column and sets the delimiter row to \`:--\`, \`:-:\` or \`--:\`. Columns cannot be aligned individually.
- Padding measures width as a monospaced font shows it: CJK and full-width characters and emoji count as two columns, combining marks as none. Emoji built from several joined parts can be a column or two out.
- Without a header row the columns are named "Column 1", "Column 2" and so on, because a GitHub-flavoured table must have a header. Short rows are filled with empty cells.
- Markdown to CSV: the outer pipes and the delimiter row are dropped, \`\\|\` becomes a pipe, \`<br>\` becomes a line break, and lines without a pipe are ignored. Alignment is not carried over.
- The preview renders the first 200 rows. Links in it are not clickable.
- It does not merge cells, produce HTML tables, or convert a Markdown table to JSON.

## Example

\`\`\`
name,role,note
Ada,Engineer,"analyst | writer"
Grace,Admiral,

| name  | role     | note              |
| :---- | :------- | :---------------- |
| Ada   | Engineer | analyst \\| writer |
| Grace | Admiral  |                   |
\`\`\`

## Privacy

The conversion runs in the browser. No request is made with the data, and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert an Excel or Google Sheets table to Markdown?',
        a: 'Select the cells in the spreadsheet, copy them and paste them here. Spreadsheets put a tab between cells on the clipboard, which is detected as TSV and turned into a Markdown table with the first row as the header.',
      },
      {
        q: 'How do I put a pipe character inside a Markdown table cell?',
        a: 'Escape it with a backslash: \\|. GitHub-flavoured Markdown then shows a plain | and does not start a new cell. This generator escapes pipes in the data for you.',
      },
      {
        q: 'How do I align columns in a Markdown table?',
        a: 'With colons in the delimiter row under the header: :-- aligns a column left, :-: centres it and --: aligns it right. Any number of hyphens works; the colons decide.',
      },
      {
        q: 'Can a Markdown table cell contain a line break?',
        a: 'Not a real one, because a line break ends the row. Write <br> where the break should be; GitHub and most Markdown renderers that allow inline HTML show it as a new line within the cell.',
      },
    ],
  },
};
