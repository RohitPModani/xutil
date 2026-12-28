import type { SEODescriptionContent } from './types';

export const pdfPagesSeo: Record<string, SEODescriptionContent> = {
  rotatePdf: {
    title: 'Rotate PDF',
    seo: 'Rotate PDF Pages Online, No Upload | XUtil',
    body: `Rotate every page of a PDF, or only the pages you list, by 90, 180 or 270 degrees in your browser. The file is not uploaded or re-rendered.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Its page count and size are shown.
2. Pick the turn: 90°, 180° or 270°, measured clockwise. 270° is a quarter turn anticlockwise.
3. Leave Pages empty to turn every page, or list the ones to turn, for example \`1-3, 5, 8-\`.
4. Press Rotate and download the copy, named after the original with \`-rotated\` added.

## What it does

- Changes each page's rotation setting. The page contents are not redrawn, so text stays selectable and images keep their resolution.
- Adds the turn to whatever rotation a page already has. A page stored at 90° that you turn by 90° ends at 180°, and four quarter turns bring it back to where it began.
- Reads page ranges separated by commas: \`4\` is one page, \`2-6\` a range, \`8-\` runs to the last page and \`-3\` starts at the first. A page named twice is turned once.
- Checks the pages as you type and names the problem, such as a page beyond the end of the document.
- Keeps bookmarks, links, form fields and document properties, because the file is edited and saved, not rebuilt.

It turns pages in quarter turns only, so it cannot straighten a scan that is a few degrees off. It shows no preview of the pages; check the result in your PDF reader. A digital signature in the file will no longer validate after the change. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
scan.pdf · 6 pages, pages 2 and 5 scanned sideways
Turn clockwise by: 90°
Pages: 2, 5

→ scan-rotated.pdf · 6 pages, pages 2 and 5 upright
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I rotate a PDF and save it permanently?',
        a: 'Open the PDF here, choose 90°, 180° or 270°, press Rotate and download the copy. The rotation is written into the file, so it opens the right way up in any reader, unlike the temporary rotate view in most PDF viewers.',
      },
      {
        q: 'How do I rotate only one page of a PDF?',
        a: 'Type that page number in the Pages field, for example 3, or several such as 2, 5-7. Only those pages are turned; the rest are left as they are.',
      },
      {
        q: 'Does rotating a PDF reduce its quality?',
        a: 'No. Only the rotation setting of each page changes. The text, vector graphics and images on the page are not redrawn or re-compressed.',
      },
      {
        q: 'How do I rotate a PDF anticlockwise?',
        a: 'Choose 270°. Turns are measured clockwise, so 270° clockwise is the same as 90° anticlockwise.',
      },
    ],
  },
  deletePdfPages: {
    title: 'Delete PDF Pages',
    seo: 'Delete Pages From a PDF in Your Browser | XUtil',
    body: `Delete pages from a PDF in your browser: list them as 2, 5-7 and download a copy without them. The file is opened on your device and never uploaded.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Its page count and size are shown.
2. Type the pages to delete, separated by commas, for example \`2, 5-7\`. The line under the field says how many pages will go and how many will stay.
3. Press Delete and download the copy, named after the original with \`-pages-deleted\` added.

## What it does

- Reads page ranges separated by commas: \`4\` is one page, \`2-6\` a range, \`8-\` runs to the last page and \`-3\` starts at the first. The order does not matter, and naming a page twice changes nothing.
- Checks the list as you type and names the problem: a page beyond the end of the document, page 0, or text that is not a page or a range.
- Refuses a list that covers every page, because a PDF needs at least one page.
- Builds a new PDF from the pages you keep. The deleted pages are left out of the file, not hidden in it, even when a page you keep links to one of them. Fonts and images that a kept page also uses stay, because that page needs them.
- Copies the kept pages as they are, not re-rendered, so text stays selectable and images keep their resolution.

It shows no thumbnails, so find the page numbers in your PDF reader first. Because the result is a new document, it does not carry over bookmarks or document properties such as title and author, links that pointed to a deleted page stop working, and fillable form fields may stop being fillable. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
report.pdf · 10 pages
Pages to delete: 2, 5-7

→ report-pages-deleted.pdf · 6 pages (1, 3, 4, 8, 9, 10)
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I delete pages from a PDF without Adobe Acrobat?',
        a: 'Open the PDF here, type the page numbers to remove, such as 2, 5-7, and press Delete. The work is done by your browser, so no software has to be installed and the file is not uploaded.',
      },
      {
        q: 'How do I remove a blank page from a PDF?',
        a: 'Find the blank page’s number in your PDF reader, type it in the Pages to delete field and download the copy. To remove several, separate them with commas.',
      },
      {
        q: 'Are deleted PDF pages really gone from the file?',
        a: 'Yes. The new file is built only from the pages you keep, so the deleted pages are not stored in it. Shared resources such as a font or a logo used on a kept page remain, and the document’s text on other pages is not searched or edited.',
      },
      {
        q: 'Can I delete all the pages except a few?',
        a: 'You can list everything else, but it is quicker to use Split PDF and extract the pages you want to keep. This tool will not delete every page, since a PDF must have at least one.',
      },
    ],
  },
  reorderPdfPages: {
    title: 'Reorder PDF Pages',
    seo: 'Reorder PDF Pages: Rearrange Without Upload | XUtil',
    body: `Put the pages of a PDF in a new order in your browser: move them up and down a list, reverse them or type the order, with nothing uploaded.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Every page is listed by its number in the original.
2. Move a page with the up and down arrows on its row, or type the position it should have in the box on the row and press Enter.
3. Or type a whole order, for example \`3, 1, 2, 5-9\`, and press Apply typed order. Reverse order flips the list, and Reset puts it back.
4. Press Save new order and download the copy, named after the original with \`-reordered\` added.

## What it does

- Lists the pages in the order they will be written. Each row has move up, move down and a position box, all of which work from the keyboard and on a touch screen, and each move is announced to screen readers.
- Reads a typed order with the same ranges as the other PDF tools: \`5-9\` is pages 5 to 9, \`9-5\` counts down, \`8-\` runs to the last page. Each page may appear once; a page listed twice is reported.
- Drops pages that a typed order leaves out, but only after you tick a box that names them. Until then the order is not applied.
- Clears the new file whenever the order changes, so the download always matches the list on screen.
- Copies pages as they are, not re-rendered, so text stays selectable and images keep their resolution, and each page keeps its own rotation.

It shows no thumbnails and has no drag and drop: pages are identified by number, so note the numbers in your PDF reader first. Because the result is a new document, it does not carry over bookmarks or document properties such as title and author, and fillable form fields may stop being fillable. A very long document makes a very long list. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
handout.pdf · 9 pages
Type an order: 3, 1, 2, 5-9
☑ Drop 1 page not in this order: 4

→ handout-reordered.pdf · 8 pages (3, 1, 2, 5, 6, 7, 8, 9)
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I rearrange pages in a PDF for free?',
        a: 'Open the PDF here, move the pages in the list with the arrows or by typing a position, then press Save new order. It runs in your browser with no account and no upload.',
      },
      {
        q: 'How do I move one page to the front of a PDF?',
        a: 'Find the page’s row, type 1 in its position box and press Enter. The page moves to the top of the list and the others shift down by one.',
      },
      {
        q: 'How do I reverse the page order of a PDF?',
        a: 'Press Reverse order, then Save new order. The last page becomes the first, which is useful for a stack scanned back to front.',
      },
      {
        q: 'What happens to pages I leave out of the order?',
        a: 'They are dropped from the new file, but only if you confirm it. When a typed order misses pages, a tick box lists them, and the order is not applied until you tick it.',
      },
    ],
  },
  addPageNumbersToPdf: {
    title: 'Add Page Numbers to PDF',
    seo: 'Add Page Numbers to a PDF, No Upload | XUtil',
    body: `Add page numbers to a PDF in your browser: choose the corner, the format, the start number and the first page to number, with nothing uploaded.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Its page count and size are shown.
2. Pick a position (top or bottom; left, centre or right) and a format: \`1\`, \`1 / N\`, \`Page 1\` or \`Page 1 of N\`.
3. Set the start number, and the first page to number if a cover or contents page should be skipped. A line under the fields shows what the first and last numbers will read.
4. Adjust the font size and the margin from the edge of the page, press Add page numbers and download the copy, named after the original with \`-numbered\` added.

## What it does

- Draws the number on each page in black Helvetica, from 6 to 48 pt, with a margin of 0 to 50 mm from the edge.
- Starts at the page you choose and counts from the start number you give. Pages before it get no number. N is the number on the last page, so with a skipped cover a 12-page file ends at \`11 / 11\`.
- Places the number on the page as it is displayed. A page stored sideways or upside down, or one whose visible area does not start at the corner of the sheet, still gets its number upright in the corner you chose.
- Draws the numbers as real text on top of the page, leaving the existing contents as they are, so text stays selectable and images keep their resolution.
- Keeps bookmarks, links, form fields and document properties, because the file is edited and saved, not rebuilt.

It does not detect numbers that are already printed on the pages, move anything out of the way, or remove numbers afterwards; keep the original. It offers one typeface and colour, Arabic numerals only, and the same position on every page, so no Roman numerals and no alternating left and right for double-sided printing. It shows no preview. A digital signature in the file will no longer validate after the change. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
thesis.pdf · 12 pages
Position: Bottom centre      Format: Page 1 of N
Start number: 1              First page to number: 2

→ thesis-numbered.pdf
  page 1   (no number)
  page 2   Page 1 of 11
  page 12  Page 11 of 11
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I add page numbers to a PDF without Acrobat?',
        a: 'Open the PDF here, choose where the numbers go and how they read, and press Add page numbers. Your browser draws the numbers and gives you a new file; nothing is installed or uploaded.',
      },
      {
        q: 'How do I start page numbering on page 2 of a PDF?',
        a: 'Set First page to number to 2. The cover gets no number and page 2 is numbered with the start number, which is 1 unless you change it. Set the start number to 2 if the cover should still count.',
      },
      {
        q: 'How do I add "Page 1 of 10" to a PDF?',
        a: 'Choose the format Page 1 of N. N is worked out for you as the number on the last page, so it stays right when you skip a cover or change the start number.',
      },
      {
        q: 'Can I remove page numbers after adding them?',
        a: 'Not with this tool. The numbers become part of each page, so keep the original file and run it again with different settings if you change your mind.',
      },
    ],
  },
  watermarkPdf: {
    title: 'Watermark PDF',
    seo: 'Watermark PDF: Add a Text Stamp, No Upload | XUtil',
    body: `Stamp a text watermark such as DRAFT across the pages of a PDF in your browser, centred or tiled, with your own size, colour, opacity and angle.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Its page count and size are shown.
2. Type the text, and choose Centred for one stamp in the middle of each page or Tiled to repeat it across the whole page.
3. Set the font size, rotation, opacity and colour. The rotation starts at 45 degrees, which runs the text from bottom left to top right.
4. Leave Pages empty to stamp every page, or list the ones to stamp, for example \`1, 3-5\`. Press Add watermark and download the copy, named after the original with \`-watermarked\` added.

## What it does

- Draws the text in Helvetica on top of each chosen page, from 8 to 200 pt, at 5 to 100 % opacity and any angle from -90 to 90 degrees.
- Centres the stamp on the page as it is displayed, so a page stored sideways or with an offset visible area is stamped the same way as the rest. Tiled repeats the text in staggered rows that cover the page.
- Works in any script. The fonts built into PDF cover Western European letters, digits and common punctuation, so text with other characters, such as Chinese, Cyrillic or emoji, is drawn with a font of your device and placed as a picture.
- Leaves the existing page contents as they are, so text stays selectable and images keep their resolution.
- Keeps bookmarks, links, form fields and document properties, because the file is edited and saved, not rebuilt.

It stamps text only, not a logo or other image, in one typeface. The stamp goes over the page contents, not behind them, so use a low opacity to keep the page readable. It is ordinary page content that anyone with a PDF editor can remove, so it marks a document but does not protect it. It shows no preview. A digital signature in the file will no longer validate after the change. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
contract.pdf · 8 pages
Text: DRAFT        Layout: Centred
Font size: 60 pt   Rotation: 45   Opacity: 30 %   Colour: #808080

→ contract-watermarked.pdf · a grey DRAFT across the middle of all 8 pages
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I add a watermark to a PDF for free?',
        a: 'Open the PDF here, type the watermark text, adjust the size, colour, opacity and angle, and press Add watermark. It runs in your browser with no account, and the file is not uploaded.',
      },
      {
        q: 'How do I put a DRAFT or CONFIDENTIAL stamp on every page of a PDF?',
        a: 'Type the word in the Text field and leave Pages empty. Every page is stamped. Choose Tiled if the word should repeat across the page instead of appearing once in the middle.',
      },
      {
        q: 'Can a text watermark be removed from a PDF?',
        a: 'Yes, by someone with a PDF editor. A watermark added this way is normal page content, which discourages casual reuse but is not a security feature.',
      },
      {
        q: 'Can I use Chinese, Arabic or emoji in the watermark?',
        a: 'Yes. Western European text uses a font built into every PDF reader. Anything else is drawn with a font of your device and placed as a picture, so it looks the same everywhere but cannot be selected as text.',
      },
    ],
  },
  removePdfMetadata: {
    title: 'Remove PDF Metadata',
    seo: 'Remove PDF Metadata: Author, Title, XMP | XUtil',
    body: `See the title, author, dates and software recorded in a PDF, then download a copy with those properties and its XMP metadata removed, in your browser.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB.
2. Read what the file holds now: title, author, subject, keywords, creator, producer, the creation and modification dates, and whether it has XMP metadata.
3. Press Remove metadata and download the copy, named after the original with \`-no-metadata\` added. Open it here again to confirm that every field is empty.

## What it does

- Shows the document properties the file stores, including the producer and dates, without changing them on the way in. Dates are shown in UTC.
- Deletes the whole document information dictionary: title, author, subject, keywords, creator, producer, both dates and any custom fields an application added.
- Deletes the XMP metadata stream from the document catalog, and from any page, image or other object that carries one of its own.
- Deletes the file identifier, a fingerprint that lets software recognise two copies of the same document.
- Writes a new file without the removed data. It is deleted, not merely unlinked, and the tool does not add a producer line of its own.

It removes metadata, not content. The text and images on the pages are untouched, so names in the body, headers or footers stay. Comments and other annotations (which can record their author), form entries, bookmarks, attached files, scripts, hidden layers and the EXIF data inside embedded photographs are all kept. It does not rebuild the file from nothing either: data that earlier edits left behind unreferenced is copied across as it is. For a document that must not leak anything, treat this as one step, not a guarantee. A digital signature in the file will no longer validate after the change. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
Title         Q3 board pack (final v7)
Author        J. Okafor
Creator       Microsoft Word
Producer      Adobe PDF Library 17.0
Created       2025-09-30 16:42:10 UTC
XMP metadata  Present

→ board-pack-no-metadata.pdf · every field empty, XMP metadata none
\`\`\`

## Privacy

The PDF is read and rewritten by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I remove the author name from a PDF?',
        a: 'Open the PDF here and press Remove metadata. The copy has no author, title or other document properties and no XMP metadata. An author name typed on the pages themselves, or attached to a comment, is content and is not removed.',
      },
      {
        q: 'What metadata does a PDF file contain?',
        a: 'Usually a title, author, subject and keywords, the application that created the document, the software that produced the PDF, and creation and modification dates. Many files repeat these in an XMP block, which can also hold extra details such as an editing history.',
      },
      {
        q: 'Does removing PDF metadata remove hidden information?',
        a: 'Only the document properties, XMP metadata and file identifier. Comments, form entries, attachments, hidden layers and data inside embedded images stay, so check those separately before sharing a sensitive document.',
      },
      {
        q: 'How can I check a PDF’s metadata without uploading it?',
        a: 'Open it here. The properties are read by your browser and listed on the page, and the file never leaves your device. You do not have to remove anything to look.',
      },
    ],
  },
};
