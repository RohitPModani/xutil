import type { SEODescriptionContent } from './types';

export const mediaSeo: Record<string, SEODescriptionContent> = {
  imageResizer: {
    title: 'Image Resizer & Cropper',
    seo: 'Image Resizer and Cropper: PNG, JPEG, WebP | XUtil',
    body: `Resize one image or a batch by pixels or percentage, crop with a draggable box, and download as PNG, JPEG or WebP, all in your browser.

## How to use

1. Choose an image or drop it on the page: PNG, JPEG, WebP, GIF, BMP, AVIF or SVG, up to 25 MB. To resize several at once, choose or drop them together, or click Add more.
2. To crop, drag the box on the preview or pull one of its eight handles. Pick a crop shape (Free, 1:1, 4:3, 16:9 or 9:16) to hold the proportions, or type exact Left, Top, Width and Height values in pixels.
3. To resize, choose Percentage and set a scale from 1 to 400, or choose Pixels and type a width or height. With Lock aspect ratio ticked the other side follows.
4. Pick PNG, JPEG or WebP, set the quality for JPEG or WebP, and download. The output dimensions and file size are shown beside the preview.
5. With several images, a list shows each one's new dimensions and its size before and after. Download each from its row, or click Download all as ZIP.

## What it does

- Crops first, then scales the cropped area. Choosing a crop shape selects the largest centred area of that shape; dragging afterwards keeps the shape.
- Draws the result on a canvas with high-quality smoothing and re-encodes it. PNG is lossless; JPEG and WebP take a quality from 10% to 100%.
- JPEG has no transparency, so transparent areas become white. PNG and WebP keep them.
- Limits the output to 8,192 px per side and 16.7 megapixels, the size every current browser can draw. A larger request is scaled down in proportion and a note says so.
- Reads a photo the way it displays, with its EXIF rotation applied.
- With several images, applies the same percentage or pixel size, format and quality to each, one after another. Each image keeps its own aspect ratio while the lock is on: the side you type sets the size and the other follows the image. A file the browser cannot read is marked on its own row and the others carry on.
- Builds the ZIP in the browser and stores the files as they are. Results that would share a name are saved in it with \`-2\`, \`-3\` and so on added.

A batch cannot be cropped: one crop box cannot suit images of different sizes, so cropping is switched off while several images are loaded and each is resized whole. Load an image on its own to crop it.

It does not keep metadata or an embedded colour profile, because the image is redrawn. Enlarging cannot add detail that was not in the source. Only the first frame of an animated GIF is used. If your browser cannot encode WebP, the tool says so instead of saving a different format.

## Example

\`\`\`
Source: 4000×3000 JPEG
Crop shape 16:9   → 4000×2250 at left 0, top 375
Resize 50%        → 2000×1125
\`\`\`

## Privacy

The image is decoded, cropped and encoded by your browser, and the ZIP of a batch is put together there too. Nothing is uploaded, and nothing is stored after you close the tab.`,
    faq: [
      {
        q: 'How do I resize an image without losing quality?',
        a: 'Make it smaller rather than larger, and save as PNG, which is lossless, or as JPEG or WebP at 90% quality or more. Enlarging always softens an image, because the extra pixels have to be estimated from the ones that exist.',
      },
      {
        q: 'How do I crop a picture to 16:9?',
        a: 'Choose the 16:9 crop shape. The crop box jumps to the largest 16:9 area in the middle of the picture; drag it to choose which part to keep, or drag a handle to make it smaller while it holds the shape.',
      },
      {
        q: 'What is the difference between resizing and cropping an image?',
        a: 'Cropping cuts away the edges and keeps part of the picture at its original scale. Resizing keeps the whole picture and changes how many pixels it is made of. This tool crops first and then resizes what is left.',
      },
      {
        q: 'Can I resize several images at once?',
        a: 'Yes. Choose or drop several images and the percentage or pixel size is applied to each, keeping every image\'s own aspect ratio. Cropping is off for a batch, because one crop box cannot fit pictures of different sizes. Download the results one by one, or as a ZIP built in your browser.',
      },
    ],
  },
  exifViewer: {
    title: 'EXIF Viewer & Remover',
    seo: 'EXIF Viewer and Remover: Read or Strip Photo Data | XUtil',
    body: `View the EXIF metadata in a photo, including camera, exposure, date and GPS position, and remove it from a JPEG or PNG without re-encoding.

## How to use

1. Choose a photo or drop it on the page: JPEG, PNG, HEIC, AVIF or TIFF, up to 25 MB.
2. Read the summary: camera, lens, exposure, aperture, ISO, focal length, date taken, software, dimensions and orientation. Open "All tags" for everything else in the file.
3. If the photo contains GPS coordinates, a notice shows the position it was taken at.
4. For a JPEG or PNG, download the cleaned copy. The panel shows the original size, the cleaned size and how much was removed.

## What it does

- Reads EXIF, GPS, XMP and IPTC data with the exifr library.
- Removes metadata by rewriting the file's structure, not by re-compressing it, so the image data is copied byte for byte and the picture is unchanged.
- From a JPEG it drops every application segment except the JFIF header, the ICC colour profile and the Adobe colour marker. That takes out EXIF, XMP, IPTC, embedded thumbnails and maker data. Comment segments go too, and so does anything stored after the end of the image, such as an embedded preview or the video half of a motion photo.
- From a PNG it drops the \`eXIf\`, \`tEXt\`, \`zTXt\`, \`iTXt\` and \`tIME\` chunks and anything after the end of the image. Other chunks, such as the colour profile and pixel density, are kept.
- Many cameras store a portrait photo sideways and record the turn in the EXIF Orientation tag. For a JPEG, "Keep the rotation" writes back a 36-byte EXIF block holding only that tag, so the cleaned photo still displays upright. Untick it and the photo displays as stored. A PNG's rotation cannot be kept.

It does not remove metadata from HEIC, AVIF or TIFF files; those can only be read. It does not edit individual tags, and it cannot hide anything visible in the picture itself, such as a street sign or a face.

## Example

\`\`\`
IMG_2041.jpg · 3.20 MB
Camera        Apple iPhone 15
Exposure      1/250 s
Date taken    2025-06-14 18:02:11
GPS position  48.858370° N, 2.294481° E

→ IMG_2041-clean.jpg · 3.17 MB, no EXIF, GPS or XMP
\`\`\`

## Privacy

The photo is read and rewritten by your browser. It is never uploaded, which matters for a file that may contain your location.`,
    faq: [
      {
        q: 'How do I remove location data from a photo?',
        a: 'Open the photo here and download the cleaned copy. The GPS coordinates are stored in the EXIF segment of the file, and removing that segment removes them along with the camera details and timestamps.',
      },
      {
        q: 'Does removing EXIF data reduce image quality?',
        a: 'Not with this tool. The compressed image data is copied unchanged and only the metadata blocks around it are left out, so the pixels are identical. Tools that re-save the picture to drop metadata do lose a little quality on a JPEG.',
      },
      {
        q: 'What information is stored in a photo’s EXIF data?',
        a: 'Typically the camera make and model, lens, shutter speed, aperture, ISO, focal length, the date and time the photo was taken and the editing software used. Phones and GPS-equipped cameras also record the latitude, longitude and altitude.',
      },
      {
        q: 'Why is my photo sideways after removing EXIF data?',
        a: 'The camera saved the pixels turned and relied on the EXIF Orientation tag to display them upright. Removing every tag removes that instruction. Leave "Keep the rotation" ticked to keep that one tag and nothing else.',
      },
    ],
  },
  svgPng: {
    title: 'SVG to PNG Converter',
    seo: 'SVG to PNG Converter: Any Size, Transparent | XUtil',
    body: `Convert an SVG to PNG, JPEG or WebP at 1x to 4x or an exact pixel size, with a transparent or coloured background, without uploading it.

## How to use

1. Paste SVG markup into the box, or choose an .svg file (up to 5 MB).
2. Pick a size: 1×, 2×, 3× or 4× the size the SVG declares, or Custom to type a width and height in pixels.
3. Choose PNG, JPEG or WebP. Keep the background transparent, or untick it and pick a colour.
4. Check the preview and download.

## What it does

- Takes the 1× size from the SVG's \`width\` and \`height\`. If they are missing or are percentages, it uses the \`viewBox\`; if there is no \`viewBox\` either, it uses the browser default of 300×150 and says so.
- Renders with your browser's own SVG engine at the output size, so edges are sharp at 4× and not an enlarged 1× image.
- In Custom, Lock aspect ratio makes the height follow the width. With it off, a size of a different shape does not stretch the drawing: it follows the SVG's \`preserveAspectRatio\`, which by default fits and centres it.
- Adds the SVG namespace when pasted markup lacks it, which is common for SVG copied out of an HTML page.
- Limits the output to 8,192 px per side and 16.7 megapixels, and tells you when a request was scaled down.
- JPEG has no transparency, so it always gets the background colour.

It does not load anything the SVG refers to by URL, such as linked images, web fonts or external stylesheets; browsers block those when an SVG is drawn as an image. Text set in a font that is not installed on your device falls back to another font. Scripts do not run, and an animated SVG is captured as a still. Markup that is not well-formed XML, or that the browser cannot draw, is reported as an error.

## Example

\`\`\`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="10" fill="#057da0"/>
</svg>

Size 4× → 96×96 PNG, transparent background
\`\`\`

## Privacy

The SVG is parsed and drawn by your browser. Nothing is uploaded, and the markup is not stored.`,
    faq: [
      {
        q: 'How do I convert an SVG to a PNG with a transparent background?',
        a: 'Paste or open the SVG, choose PNG and leave "Transparent background" ticked. Areas the drawing does not cover stay transparent in the PNG. WebP keeps transparency too; JPEG cannot.',
      },
      {
        q: 'What size should I export an SVG at?',
        a: 'Export at the size it will be shown, multiplied by the screen density you need to cover. An icon shown at 24 px wants a 48 px PNG for 2× screens and 72 px for 3×. An SVG scales without loss, so a larger export costs file size, not sharpness.',
      },
      {
        q: 'Why does my SVG look different after converting it to PNG?',
        a: 'Usually because it depends on something outside the file. A browser drawing an SVG as an image will not fetch linked images, web fonts or stylesheets, so text falls back to a local font and linked pictures are left out. Convert text to outlines and embed images to avoid it.',
      },
      {
        q: 'Can I convert an SVG to JPG?',
        a: 'Yes. Choose JPEG as the output format and pick a background colour, since JPEG cannot store transparency. PNG is the better choice for logos and icons, because JPEG compression blurs sharp edges.',
      },
    ],
  },
  colorPalette: {
    title: 'Colour Palette from Image',
    seo: 'Colour Palette from Image: HEX, RGB, HSL | XUtil',
    body: `Extract the 3 to 12 dominant colours of an image as HEX, RGB and HSL, with each colour's share of the picture and CSS or JSON export.

## How to use

1. Choose an image or drop it on the page: PNG, JPEG, WebP, GIF, BMP, AVIF or SVG, up to 25 MB.
2. Set how many colours you want, from 3 to 12. The palette updates as you move the slider.
3. Each row shows a swatch, the share of the image that colour stands for, and its HEX, RGB and HSL values. Click a value to copy it.
4. Copy or download the whole palette as CSS custom properties or as JSON.

## What it does

- Scales the image down so its longest side is at most 200 px, which keeps the work quick and changes the result very little.
- Groups the pixels with a median-cut style quantiser: all colours start in one box, and the box whose colours vary most is split in two, at the point that separates its halves best, until there are as many boxes as colours requested.
- Reports each box as the average of its pixels, most common first, with its share of the image. For flat artwork the result is the exact colour; for a photo it is the average of a range of similar shades, so it may not match any single pixel.
- Ignores pixels less than half as opaque as the most opaque one, so soft edges do not add colours. An image that is see-through all over still gives its colours, without their transparency.
- Returns fewer colours than asked for when the image has fewer distinct ones.

It does not name colours, build colour harmonies or check contrast. Values are the sRGB numbers your browser decodes, without further colour management.

## Example

\`\`\`
Image: a flat graphic that is 60% crimson, 30% blue, 10% white

#DC143C  60%   rgb(220, 20, 60)    hsl(348, 83%, 47%)
#0000FF  30%   rgb(0, 0, 255)      hsl(240, 100%, 50%)
#FFFFFF  10%   rgb(255, 255, 255)  hsl(0, 0%, 100%)

:root {
  --color-1: #DC143C;
  --color-2: #0000FF;
  --color-3: #FFFFFF;
}
\`\`\`

## Privacy

The image is read and analysed by your browser. It is never uploaded, and nothing is stored.`,
    faq: [
      {
        q: 'How do I get a colour palette from an image?',
        a: 'Open the image here and choose how many colours you want. The tool groups similar pixels and lists the dominant colours with their HEX, RGB and HSL codes, ready to copy one at a time or export as CSS variables or JSON.',
      },
      {
        q: 'How does a palette generator find the dominant colours?',
        a: 'By colour quantisation. This tool uses a median-cut style method: it puts every pixel colour in one box, repeatedly splits the box with the widest spread of colours, and reports the average colour of each final box together with how many pixels fell into it.',
      },
      {
        q: 'Why is an extracted colour not exactly a colour in my photo?',
        a: 'Each palette entry is the average of a group of similar shades, so in a photograph it sits between them. In flat artwork such as a logo, where each area is a single colour, the extracted values are exact.',
      },
      {
        q: 'How do I use an image palette in CSS?',
        a: 'Copy the CSS export, which declares the colours as custom properties on :root (--color-1, --color-2 and so on), paste it into your stylesheet, and refer to a colour with var(--color-1).',
      },
    ],
  },
  pdfMerge: {
    title: 'Merge PDF',
    seo: 'Merge PDF Files in Your Browser, No Upload | XUtil',
    body: `Merge several PDF files into one in your browser: add them, put them in order and download the combined PDF, with nothing uploaded.

## How to use

1. Add PDFs with the button or drop them on the page. You can add several at once, and more later, up to 50 MB each.
2. Each file is listed with its page count and size. Drag a file by its handle or use the up and down arrows to change the order, and use the cross to remove it.
3. To take only some pages of a file, type them under its name, for example \`1-3, 5\` or \`8-\`. Leave the box empty for every page.
4. Press Merge, then download \`merged.pdf\`.

## What it does

- Copies the pages you chose from each file, in list order, into a new PDF. Pages follow the order you type them, so \`5-1\` reverses them and a page named twice appears twice. Pages are copied as they are, not re-rendered, so text stays selectable and images keep their resolution.
- Shows the total page count before you merge and the size of the result after.
- Reports a password-protected or damaged file by name and leaves it out; the other files are unaffected.
- Clears the merged file whenever the list changes, so the download always matches the order on screen.
- Works from the keyboard: the reorder and remove buttons are ordinary buttons, and each move is announced to screen readers.

It does not carry over bookmarks or document properties such as title and author, and fillable form fields may stop being fillable. It does not compress the result, and it cannot open a file that needs a password.

## Example

\`\`\`
1  cover-letter.pdf    1 page
2  cv.pdf              2 pages
3  references.pdf      1 page

→ merged.pdf · 4 pages
\`\`\`

## Privacy

The files are read and combined by your browser with the pdf-lib library. They are never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I merge PDF files without uploading them?',
        a: 'Use a tool that does the work in the browser, like this one. The files are opened by JavaScript on your own device and combined there, so they never travel to a server. You can confirm it by turning off your connection after the page loads.',
      },
      {
        q: 'Does merging PDFs reduce their quality?',
        a: 'No. The pages are copied into the new file as they are, without being re-rendered or re-compressed, so text, vector graphics and images are identical to the originals.',
      },
      {
        q: 'Can I merge password-protected PDFs?',
        a: 'Not here. An encrypted PDF cannot be read without its password, so it is reported by name and skipped. Remove the password in a PDF reader first, using the password you were given, then add the unlocked copy.',
      },
      {
        q: 'How do I change the order of files when combining PDFs?',
        a: 'Use the up and down arrows beside each file in the list. The merged PDF follows the list from top to bottom, and the numbers on the left show each file’s position.',
      },
    ],
  },
  pdfSplit: {
    title: 'Split PDF',
    seo: 'Split PDF: Extract Pages or Split Into Files | XUtil',
    body: `Split a PDF in your browser: extract pages with a range such as 1-3, 5, 8- or cut it into one file per page or every N pages.

## How to use

1. Choose a PDF or drop it on the page, up to 50 MB. Its page count is shown.
2. To pull out particular pages, stay on Extract pages and type the pages you want, for example \`1-3, 5, 8-\`. Press Extract pages and download the new PDF.
3. To cut the whole document up, switch to Split into files and set the pages per file: 1 gives one file per page, 5 gives a file for every five pages. Press Split and download each part.

## What it does

- Reads page ranges separated by commas. \`4\` is one page, \`2-6\` is a range, \`8-\` runs to the last page and \`-3\` starts at the first.
- Keeps pages in the order you write them, so \`3, 1\` puts page 3 first. A reversed range such as \`5-3\` counts down, and a page listed twice is included twice.
- Checks the expression as you type and names the problem: a page beyond the end of the document, page 0, or text that is not a page or a range.
- In Split into files, names each part after its pages, such as \`report-pages-1-5.pdf\`, and lists it with its page count, size and its own download button. The last part holds whatever pages remain.
- Copies pages as they are, not re-rendered, so text stays selectable and images keep their resolution.

It makes at most 100 files in one split; for a longer document use more pages per file. It does not bundle the parts into a zip, and it does not carry over bookmarks or document properties. It cannot open a password-protected PDF, which is reported by name, as is a damaged one.

## Example

\`\`\`
report.pdf · 10 pages
Pages: 1-3, 5, 8-

→ report-extract.pdf · 7 pages (1, 2, 3, 5, 8, 9, 10)
\`\`\`

## Privacy

The PDF is read and split by your browser with the pdf-lib library. It is never uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I extract specific pages from a PDF?',
        a: 'Open the PDF, type the pages you want separated by commas, such as 2, 5-7, and press Extract pages. The new PDF contains only those pages, in the order you wrote them.',
      },
      {
        q: 'How do I split a PDF into separate pages?',
        a: 'Switch to Split into files and leave pages per file at 1. Each page becomes its own PDF with its own download button. A document of more than 100 pages needs a larger number of pages per file.',
      },
      {
        q: 'What does a page range like 8- mean?',
        a: 'A range with no end runs to the last page, so 8- on a 10-page document means pages 8, 9 and 10. In the same way -3 means pages 1 to 3.',
      },
      {
        q: 'Does splitting a PDF make the files smaller?',
        a: 'Each part is smaller than the whole document, but the parts can add up to more than the original. Fonts and other resources shared between pages have to be copied into every part that uses them.',
      },
    ],
  },
  imagesPdf: {
    title: 'Images to PDF',
    seo: 'Images to PDF: JPG and PNG to PDF, No Upload | XUtil',
    body: `Turn JPEG, PNG and other images into a PDF with one image per page, choosing page size, orientation and margin, with nothing uploaded.

## How to use

1. Add images with the button or drop them on the page. You can add several at once, and more later, up to 25 MB each.
2. Each image is listed with a thumbnail and its dimensions. Use the up and down arrows to set the page order, or the cross to remove one.
3. Choose the page size (A4, US Letter or Fit to image), the orientation (Auto, Portrait or Landscape) and the margin in millimetres.
4. Press Create PDF, then download \`images.pdf\`.

## What it does

- Puts one image on each page, centred and scaled to fill the area inside the margin without stretching. Small images are enlarged to fit; large ones are reduced.
- Auto orientation turns each page to suit its image: landscape for a wide image, portrait for a tall one.
- Fit to image makes each page the size of its image at 72 pixels per inch, plus the margin, so nothing is scaled.
- Embeds JPEG and PNG images without re-encoding them, so there is no quality loss. A photo stored sideways with an EXIF rotation is turned upright on the page.
- Removes EXIF and other metadata from JPEGs before embedding, so a photo's GPS position does not travel inside the PDF.
- Redraws WebP, GIF, BMP, AVIF and SVG images and stores them as PNG, because a PDF cannot hold those formats directly. That is lossless, but it can make the PDF larger than the original files, and a redrawn image above 16.7 megapixels is scaled down to that size.

It does not put several images on one page, compress images or recognise text in them. Only the first frame of an animated GIF is used. Changing the list or a page setting clears the PDF, so the download always matches what is on screen.

## Example

\`\`\`
1  scan-front.jpg   2480×3508
2  scan-back.jpg    2480×3508
Page size A4 · Orientation Auto · Margin 10 mm

→ images.pdf · 2 pages, each 210 × 297 mm
\`\`\`

## Privacy

The images are read and the PDF is built by your browser with the pdf-lib library. Nothing is uploaded, and nothing is kept after you close the tab.`,
    faq: [
      {
        q: 'How do I convert JPG images to a PDF?',
        a: 'Add the images in the order you want the pages, choose a page size and press Create PDF. Each image becomes one page. JPEGs are embedded as they are, so the PDF keeps the full quality of the originals.',
      },
      {
        q: 'How do I combine multiple photos into one PDF?',
        a: 'Add each photo, then use the arrows beside each one to arrange them. With A4 or US Letter and Auto orientation, portrait and landscape photos each get a page turned the right way.',
      },
      {
        q: 'Does converting an image to PDF lower its quality?',
        a: 'Not for JPEG and PNG files here: their image data is placed in the PDF unchanged. Other formats are converted to PNG, which is lossless. The page size only changes how large the image prints, not the pixels stored.',
      },
      {
        q: 'What page size should I use for scanned documents?',
        a: 'Use A4 in most of the world and US Letter in the United States and Canada, so the PDF prints at full size. Use Fit to image when the PDF is only for viewing on screen and you want no white border.',
      },
    ],
  },
};
