import type { SEODescriptionContent } from './types';

export const requested3Seo: Record<string, SEODescriptionContent> = {
  mermaidEditor: {
    title: 'Mermaid Diagram Editor',
    seo: 'Mermaid Diagram Editor, Export SVG and PNG | XUtil',
    body: `Write Mermaid code and see the diagram as you type, with syntax errors shown by line, four themes, and SVG or PNG downloads made in the browser.

## How to use

1. Type or paste Mermaid code, or pick an example to start from: flowchart, sequence, class, state, entity relationship, Gantt or pie. Picking an example replaces the text in the editor.
2. The preview redraws after a short pause in typing. If the code has a mistake, the line number and Mermaid's own message appear under the editor, and the last diagram that worked stays in view, faded.
3. Choose a theme: Default, Dark, Neutral or Forest.
4. Choose a white or transparent background, and a PNG scale of 1×, 2× or 3×. The PNG's size in pixels is shown under the scale.
5. Download the SVG or the PNG.

## What it does

- Draws any diagram type the bundled Mermaid library supports. Mermaid is loaded only when this page opens, so other pages stay small.
- Line numbers count from the top of the editor. Mermaid itself leaves front matter, \`%%{init}%%\` directives and \`%%\` comment lines out of its count; the page adds them back so the number matches what you see.
- Uses Mermaid's strict security level, which encodes tags in labels and turns off \`click\` callbacks. HTML labels are off too, and a diagram's front matter or init directive cannot switch these back on. The preview is shown as an image, so nothing inside the SVG can run and its links cannot be followed.
- A theme set in the diagram's own front matter or init directive takes priority over the theme buttons.
- The SVG keeps text as text and is given a fixed width and height, so it opens at its natural size. The PNG is drawn from the same SVG, up to 8,192 pixels a side and 16.7 megapixels; a larger diagram at 3× is scaled down to fit and the page says so.
- It does not save diagrams, make share links, draw several diagrams from one Markdown file, or let you move shapes by dragging. The text is not kept when you leave the page.

## Example

\`\`\`
flowchart TD
    A[Start] --> B{Is it working?}
    B -->> C

Shown under the editor:  Syntax error on line 3.
\`\`\`

\`-->>\` is a sequence-diagram arrow; in a flowchart the arrow is \`-->\`. Fixing it redraws the diagram.

## Privacy

Mermaid runs inside the browser and the PNG is drawn on a canvas in the page. The diagram code is not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I export a Mermaid diagram as a PNG?',
        a: 'Paste the Mermaid code, choose a background and a scale of 1×, 2× or 3×, then select Download PNG. 2× gives a sharp image on high-density screens and in slides. Download SVG instead if the diagram needs to scale without blurring.',
      },
      {
        q: 'How do I find a syntax error in Mermaid code?',
        a: 'The editor shows "Syntax error on line N" under the code, with Mermaid\'s message and what it expected next. The line number counts every line in the editor, including front matter and comments, so it points at the line you see.',
      },
      {
        q: 'Can I export a Mermaid diagram with a transparent background?',
        a: 'Yes. Choose Transparent before downloading; both the PNG and the SVG are then left without a background. With the Dark theme, a transparent background suits a dark page, while White suits documents.',
      },
      {
        q: 'Is my Mermaid code uploaded to a server?',
        a: 'No. Mermaid is part of the page and draws the diagram in your browser, and the PNG is made on a canvas in the same page. Nothing is sent or stored.',
      },
    ],
  },

  asciiArt: {
    title: 'ASCII Art Text Generator',
    seo: 'ASCII Art Text Generator (FIGlet Fonts) | XUtil',
    body: `Turn text into a large ASCII art banner in one of 19 FIGlet fonts, compare it in every font, and copy it as plain text or as a code comment.

## How to use

1. Type the text. A new line starts a new row of letters.
2. Pick a font, or select **Preview every font** and then **Use** under the one you like.
3. Change the letter spacing if you want the letters further apart or closer together.
4. Set a maximum width in columns, or leave it blank for one long line. With "Wrap at spaces" ticked, long text breaks between words.
5. Optionally wrap the banner as a \`//\`, \`#\` or \`/* */\` comment, then copy it or download it as \`ascii-art.txt\`.

## What it does

- Draws text with the figlet library and 19 fonts: Standard, Big, Slant, Small, Small Slant, Banner3, Doom, Shadow, Block, Graffiti, Star Wars, ANSI Shadow, ANSI Regular, 3D-ASCII, Big Money-ne, Colossal, Isometric1, Ogre and Calvin S.
- The fonts are part of this site and each one loads the first time you use it. Nothing is fetched from another site.
- Letter spacing follows FIGlet's layouts: the font's default, full width (no overlap), fitted (letters touch), and controlled or universal smushing (letters overlap).
- Characters a font has no drawing for, such as Chinese characters in Standard, are left out, and the page lists them.
- Trailing spaces and empty rows at the bottom are removed, so the banner pastes cleanly into code.
- In a \`/* */\` comment, any \`*/\` in the art is written as \`* /\` so it cannot end the comment early.
- Up to 200 characters are drawn. It does not colour text, turn images into ASCII art, draw vertically, or load your own \`.flf\` font files.

## Example

\`\`\`
Text:     Hi
Font:     Standard
Comment:  //

//   _   _ _
//  | | | (_)
//  | |_| | |
//  |  _  | |
//  |_| |_|_|
\`\`\`

## Privacy

The banner is drawn in the browser from fonts bundled with the page. The text is not sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'How do I make big ASCII text for a terminal or README?',
        a: 'Type the text, pick a font such as Standard, Slant or ANSI Shadow, and copy the result. Paste it inside a code block in Markdown, or in a terminal banner script, so the spacing is kept in a monospaced font.',
      },
      {
        q: 'What is a FIGlet font?',
        a: 'FIGlet is a program from 1991 that draws large letters out of ordinary characters, and a FIGlet font (.flf) describes how each letter is built. Hundreds of fonts exist; this page bundles 19 widely used ones.',
      },
      {
        q: 'Why are some characters missing from my ASCII art?',
        a: 'Each FIGlet font only has drawings for the characters its author made, usually English letters, digits and punctuation. Characters outside that set are left out, and the page names them so you can choose another font or remove them.',
      },
      {
        q: 'How do I add an ASCII art banner as a code comment?',
        a: 'Choose // for JavaScript, C, Go or Rust, # for Python, shell, Ruby or YAML, or /* */ for a block comment in CSS or C. Each line of the banner gets the comment marker, with trailing spaces removed.',
      },
    ],
  },

  dateCalculator: {
    title: 'Date Calculator',
    seo: 'Date Calculator: Add Days, Months, Business Days | XUtil',
    body: `Add or subtract years, months, weeks, days, hours, minutes and seconds from a date and time in any time zone, and count business days between two dates.

## How to use

1. Pick the start date and time, and the time zone it is in. **Now** fills in the current time.
2. Choose **Add** or **Subtract** and type whole numbers into any of the amount fields. Blank fields count as zero.
3. Read the result with its weekday, ISO week number, day of year, Unix timestamp, UTC offset and the exact time elapsed. Notes appear when a month end, a leap year or a clock change affected it.
4. To count working days, pick a start and an end date below, and list any holidays to leave out, one per line.

## What it does

- **Month arithmetic:** years and months are applied first. If the day does not exist in the month reached, the last day of that month is used, so 31 January plus one month is 28 February, or 29 February in a leap year, and 29 February 2024 plus one year is 28 February 2025. Weeks and days are added after that.
- **Clock changes:** years, months, weeks and days keep the clock time, while hours, minutes and seconds are exact elapsed time. In Europe/London, 12:00 on 30 March 2024 plus 1 day is 12:00 on 31 March, only 23 hours later, but plus 24 hours is 13:00.
- A start time that does not exist because the clocks go forward is refused with an explanation. A time that happens twice because the clocks go back uses the first occurrence, and the page says so. If adding days lands in a skipped hour, the result moves on by the length of the gap.
- **ISO week** follows ISO 8601: weeks start on Monday and week 1 is the one with the year's first Thursday, so 3 January 2021 is in week 53 of 2020. The **Unix timestamp** is whole seconds since 1970-01-01 00:00 UTC.
- **Business days** count Monday to Friday with both dates included, as a spreadsheet's NETWORKDAYS does. A holiday on a weekend or listed twice is only left out once.
- It does not know any country's public holidays (list the ones you need), treat Friday and Saturday as the weekend, or accept fractions such as 1.5 days. For the plain number of days, weeks or months between two dates, use [Days Between Dates](/days-between-dates).

## Example

\`\`\`
Start:         2024-01-31 09:00, Europe/London
Add:           1 month
Result:        Thursday 29 February 2024, 09:00:00
ISO week:      2024-W09
Day of year:   60
Unix:          1709197200

Business days: 2025-12-22 to 2025-12-31
Holidays:      2025-12-25, 2025-12-26
Result:        6 business days
\`\`\`

## Privacy

All of the date arithmetic runs in the browser with the Luxon library and the browser's own time zone data. Nothing is sent anywhere and nothing is stored.`,
    faq: [
      {
        q: 'What is 31 January plus one month?',
        a: 'February has no 31st, so the result is the last day of February: 28 February, or 29 February in a leap year. Adding one month to 28 February then gives 28 March, so month arithmetic cannot always be reversed exactly.',
      },
      {
        q: 'How do I calculate business days between two dates excluding holidays?',
        a: 'Pick the two dates under "Business days between two dates" and list the holidays as YYYY-MM-DD, one per line. Monday to Friday are counted with both dates included, and each listed holiday that falls on a weekday is taken off once.',
      },
      {
        q: 'Is adding 1 day the same as adding 24 hours?',
        a: 'Not on the day the clocks change. Adding 1 day keeps the clock time, so across the spring change it is only 23 hours later, and across the autumn change 25 hours. Adding 24 hours is always exactly 24 hours of elapsed time.',
      },
      {
        q: 'What week number is a date in?',
        a: 'The result shows the ISO 8601 week, written like 2020-W53. ISO weeks start on Monday and the first week of a year contains its first Thursday, so the first days of January can belong to the last week of the year before.',
      },
    ],
  },
};
