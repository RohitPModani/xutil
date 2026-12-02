import type { FAQ } from './seo/types';

/**
 * How-to guides aimed at a concrete search ("how to check when an SSL
 * certificate expires"). Each answers the question in plain steps, covers
 * the usual alternatives fairly, and ends at the tool that does it in the
 * browser. Served at /guides/<slug>; listed at /guides.
 */
export interface Guide {
  /** URL: `/guides/<slug>`. Phrase it as the search: `check-ssl-certificate-expiry`. */
  slug: string;
  /** The page heading, phrased as the question people type. */
  title: string;
  /** The <title>, 60 characters or fewer including " | XUtil". */
  seo: string;
  /** Meta description and intro, one plain sentence of 100 to 160 characters. */
  description: string;
  /** Registry id of the tool the guide leads to. */
  tool: string;
  /** Other registry ids worth a link at the end. */
  related?: string[];
  /** ISO date the guide first went live. */
  published: string;
  /** ISO date the guide was last checked. */
  updated: string;
  /** Markdown, starting with the first `##` section (the intro is `description`). Links to tools use their slug: `/exif-viewer`. */
  body: string;
  faq: FAQ[];
}

export const guides: Guide[] = [
  {
    slug: 'remove-gps-location-from-photo',
    title: 'How to remove GPS location and EXIF data from a photo',
    seo: 'Remove GPS Location and EXIF Data from a Photo | XUtil',
    description: 'Strip the GPS position and other EXIF metadata from a photo before you share it, using phone settings, exiftool or a browser tool.',
    tool: 'exif',
    related: ['image_compressor', 'image_resizer', 'image_converter'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

A photo's GPS position is stored in its EXIF metadata, next to the camera model and the time it was taken. Remove it before sharing by turning off location in your phone's share options, by running \`exiftool -gps:all= -xmp:geotag= photo.jpg\`, or by downloading a cleaned copy from a tool that strips the metadata without re-saving the picture.

## Check whether the photo has a location

Not every photo has one: it depends on whether the camera app had location access when the picture was taken. Open the file in an EXIF viewer, or list its GPS tags on the command line:

\`\`\`
exiftool -a -G1 "-gps*" photo.jpg
\`\`\`

No output means no GPS tags. The quotes stop zsh treating the asterisk as a file name pattern.

## On your phone or computer

- **iPhone**: when you share a photo, tap Options at the top of the share sheet and turn off Location. That applies only to the copy being shared. To stop recording positions at all, set the Camera app's location access to Never in the privacy settings.
- **Android**: camera apps have a setting to stop saving location, and Google Photos can leave the location out of items shared by link. The names and places of these settings vary between phones and versions.
- **Windows**: in File Explorer, open the file's Properties, go to Details and choose Remove Properties and Personal Information. It can make a copy with the properties removed or remove the ones you tick.
- **macOS**: Preview's Inspector shows a GPS section for a photo that has a position, with a button to remove it, and the export options in Photos can leave location information out.

Each of these handles a different set of tags, so check the result with a viewer before relying on it.

## With exiftool

[ExifTool](https://exiftool.org) is the standard command-line tool for metadata and works with nearly every image format, HEIC included. Remove only the location, from both the EXIF and XMP blocks:

\`\`\`
exiftool -gps:all= -xmp:geotag= photo.jpg
\`\`\`

Remove all metadata but copy the Orientation tag back, so the photo still displays upright:

\`\`\`
exiftool -all= -tagsfromfile @ -orientation photo.jpg
\`\`\`

ExifTool rewrites the metadata without re-compressing the image. It keeps the original as \`photo.jpg_original\`; add \`-overwrite_original\` to skip that backup, and give a folder name instead of a file to process every image in it.

ImageMagick can also do it, with \`magick photo.jpg -auto-orient -strip clean.jpg\`, but that decodes and re-saves the JPEG, which costs a little quality each time. \`-auto-orient\` turns the pixels upright first, since \`-strip\` removes the Orientation tag along with everything else.

## What to watch for

- **Orientation**: many cameras store a portrait photo sideways and rely on the Orientation tag to display it upright. Remove every tag and the photo shows sideways. Keep that one tag, or rotate the pixels first.
- **Embedded thumbnails**: the EXIF block can hold a small preview made before you cropped or edited the photo. Removing the whole block removes it; deleting individual tags does not.
- **Other copies of the position**: XMP can hold a second copy of the GPS tags, and videos store location in their own metadata. A tool that removes only the EXIF GPS block may leave these.
- **Sharing services**: some sites remove metadata from the images they display, but you cannot rely on it, and a photo sent as a file or email attachment usually arrives unchanged.
- **The picture itself**: removing metadata does nothing about a street sign, a house number or a landmark in the frame.

## Do it in your browser

The [EXIF Viewer & Remover](/exif-viewer) shows a photo's camera, date and GPS data, warns when it records where it was taken, and gives you a cleaned copy of a JPEG or PNG. It drops the EXIF, XMP and IPTC blocks and embedded thumbnails without re-compressing the image, keeps the colour profile, and for a JPEG can keep the Orientation tag on its own. It reads HEIC, AVIF and TIFF but cannot clean them; use exiftool for those. The photo is never uploaded.`,
    faq: [
      {
        q: 'Does removing EXIF data reduce photo quality?',
        a: 'Not when the tool rewrites only the metadata, as exiftool and the XUtil EXIF remover do. A tool that opens and re-saves the picture to drop the metadata re-compresses a JPEG and loses a little quality.',
      },
      {
        q: 'Do photos sent in a message keep their location?',
        a: 'It depends on the app and on how the photo is sent. Some services remove metadata from images, but a photo sent as a file or an email attachment usually keeps everything, so remove the location yourself if it matters.',
      },
      {
        q: 'How do I stop my phone adding location to photos?',
        a: 'Turn off location access for the camera app in your phone’s privacy or location settings. Photos taken afterwards have no GPS position; photos already taken keep theirs.',
      },
      {
        q: 'Why is my photo sideways after removing EXIF data?',
        a: 'The camera stored the pixels turned and relied on the Orientation tag to display them upright. Keep that tag when stripping, with -tagsfromfile @ -orientation in exiftool or the Keep the rotation option in the XUtil tool.',
      },
    ],
  },
  {
    slug: 'check-ssl-certificate-expiry',
    title: 'How to check when an SSL certificate expires',
    seo: 'Check When an SSL Certificate Expires | XUtil',
    description: 'Find the expiry date of an SSL/TLS certificate from the browser padlock, with openssl on the command line, or by decoding the PEM file.',
    tool: 'cert_decoder',
    related: ['key_pair', 'hash', 'unix_utc'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

Every certificate carries a notAfter date, the moment it stops being valid. For a live site, read it in the browser's certificate viewer or run \`openssl s_client\` piped into \`openssl x509 -noout -enddate\`. For a certificate file, run \`openssl x509 -in cert.pem -noout -enddate\` or paste the file into a certificate decoder.

## In the browser

Click the icon to the left of the address bar, open the connection or certificate details, and the certificate viewer lists the validity period as "Valid to" or "Expires on". The wording differs between browsers, but each shows the site's own certificate first, with the issuing certificates in a separate tab or list.

## With openssl, for a live site

\`\`\`
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null \\
  | openssl x509 -noout -enddate
\`\`\`

which prints a line such as:

\`\`\`
notAfter=Feb 22 23:53:08 2027 GMT
\`\`\`

- \`-servername\` sends the host name (SNI), so a server that hosts several sites returns the right certificate. Recent OpenSSL takes it from \`-connect\`, but stating it also works with older versions and with LibreSSL, which macOS ships as \`openssl\`.
- \`echo |\` closes the connection straight away instead of waiting for input.
- Use \`-dates\` instead of \`-enddate\` for both the start and end dates, and add \`-subject -issuer\` to see which certificate you are looking at.
- For a mail server or another protocol that upgrades with STARTTLS, add for example \`-starttls smtp\` and use that service's port.

\`-checkend\` turns this into a check for scripts. It takes a number of seconds and exits with status 1 if the certificate will have expired by then:

\`\`\`
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null \\
  | openssl x509 -noout -checkend 2592000 || echo "Expires within 30 days"
\`\`\`

curl prints the dates too in its verbose output, with most TLS back ends:

\`\`\`
curl -sv -o /dev/null https://example.com 2>&1 | grep -E 'start date|expire date'
\`\`\`

## For a certificate file

\`\`\`
openssl x509 -in cert.pem -noout -enddate
\`\`\`

Add \`-inform der\` for a binary DER file, often named \`.der\` or \`.cer\`. \`openssl x509\` reads only the first certificate in a file, so for a chain file such as \`fullchain.pem\` it shows the leaf, the certificate issued for your site.

## What to watch for

- **Leaf and chain**: a server sends its own certificate and usually one or more intermediates. An expired intermediate breaks connections just as an expired leaf does. Add \`-showcerts\` to \`s_client\` to print every certificate the server sends, and check each.
- **Time zone**: notAfter is in UTC (shown as GMT by openssl), so a certificate can expire on what is still the previous evening where you are.
- **Several servers**: behind a load balancer or CDN, different addresses can serve different certificates. A renewed certificate on one does not mean every one has been updated.
- **Valid is not trusted**: a date inside the validity period says nothing about whether the certificate is trusted or revoked. \`openssl s_client\` reports a "Verify return code" for the chain.
- **Short lifetimes**: certificates from automated authorities last a few months or less and are meant to renew on their own, so monitor the renewal job as well as the date.

## Do it in your browser

The [Certificate Decoder](/certificate-decoder) reads a PEM or DER certificate you paste or open and shows Valid from and Valid until in UTC, with a line giving the days remaining or the days since it expired. Paste a whole chain and each certificate is decoded in order. It cannot connect to a site, so fetch the certificate first with \`openssl s_client -showcerts\` or export it from the browser's certificate viewer. It does not verify the signature, the chain or revocation. Nothing you paste is uploaded.`,
    faq: [
      {
        q: 'How do I check an SSL certificate expiry date from the command line?',
        a: 'Run echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -enddate. The notAfter line is the expiry date in UTC.',
      },
      {
        q: 'What happens when an SSL certificate expires?',
        a: 'Browsers show a full-page warning and most API clients refuse to connect, so the site is effectively down for visitors. Nothing changes on the server; the certificate simply fails validation until it is replaced.',
      },
      {
        q: 'How do I check certificate expiry in a script?',
        a: 'Use openssl x509 -noout -checkend with a number of seconds. It exits with status 0 if the certificate is still valid at that point and 1 if it will have expired, which a cron job or monitoring check can act on.',
      },
      {
        q: 'Does the intermediate certificate’s expiry matter?',
        a: 'Yes. Clients check the chain the server sends, so an expired intermediate can break connections just as an expired leaf does. Check every certificate the server sends, not only the first.',
      },
    ],
  },
  {
    slug: 'convert-curl-to-python-requests',
    title: 'How to convert a curl command to Python requests',
    seo: 'Convert a curl Command to Python Requests | XUtil',
    description: 'Turn a curl command, including Copy as cURL from dev tools, into Python requests, fetch or axios code, and know which options do not carry over.',
    tool: 'curl_converter',
    related: ['json_validator', 'http_headers', 'url_parser', 'http_status_codes'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

Map each part of the command to the matching argument: the method to \`requests.get\` or \`requests.post\`, each \`-H\` to the \`headers\` dict, \`-d\` to \`data=\` (or \`json=\` for a JSON body) and \`-u\` to \`auth=\`. curlconverter does it on the command line, and the XUtil converter does it in the browser, for fetch and axios as well.

## Get the curl command

Browser dev tools write one for you: in the Network tab, right-click a request and choose Copy as cURL. Browsers offer a version for bash and one for Windows; the bash one is easier to read. The copied command includes your cookies and any authorisation header, so treat it like a password.

## By hand

A typical API call:

\`\`\`
curl https://api.example.com/users \\
  -H 'Authorization: Bearer abc123' \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"Ada"}'
\`\`\`

In Python requests:

\`\`\`python
import requests

response = requests.post(
    'https://api.example.com/users',
    headers={'Authorization': 'Bearer abc123'},
    json={'name': 'Ada'},
)
print(response.status_code, response.json())
\`\`\`

\`json=\` serialises the dict and sets \`Content-Type: application/json\`, so that header can go. The usual mappings:

| curl | requests |
|---|---|
| \`-X PUT\` | \`requests.put(...)\` |
| \`-H 'Name: value'\` | \`headers={'Name': 'value'}\` |
| \`-d 'a=1&b=2'\` | \`data={'a': '1', 'b': '2'}\` |
| \`-d '{"a":1}'\` with a JSON content type | \`json={'a': 1}\` |
| \`-G -d 'q=x'\` | \`params={'q': 'x'}\` |
| \`-u user:pass\` | \`auth=('user', 'pass')\` |
| \`-F 'file=@photo.jpg'\` | \`files={'file': open('photo.jpg', 'rb')}\` |
| \`-b 'id=1'\` | \`cookies={'id': '1'}\` |
| \`-k\` | \`verify=False\` |

The same request with fetch and with axios:

\`\`\`js
const response = await fetch('https://api.example.com/users', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer abc123', 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Ada' }),
});

const { data } = await axios.post('https://api.example.com/users', { name: 'Ada' }, {
  headers: { Authorization: 'Bearer abc123' },
});
\`\`\`

## With curlconverter

[curlconverter](https://github.com/curlconverter/curlconverter) is an open-source converter with a command-line version. Install it with npm and replace \`curl\` with \`curlconverter\`. Python requests is the default output; \`--language\` picks another, such as \`javascript\` or \`node-axios\`:

\`\`\`
npm install --global curlconverter
curlconverter https://api.example.com/users -H 'Authorization: Bearer abc123'
curlconverter --language node-axios https://api.example.com/users
\`\`\`

To convert a whole copied command, word \`curl\` included, pipe it in and pass \`-\`, for example \`pbpaste | curlconverter -\` on macOS. API clients such as Postman and Insomnia can also import a curl command and generate code from it.

## What to watch for

- **Content type**: \`-d\` sends \`application/x-www-form-urlencoded\` unless you set another type. requests sets that type when \`data=\` is a dict but sends no content type when it is a string, so a string body copied from curl may need the header added.
- **Exact bytes**: \`json=\` re-serialises the body, with spaces after colons and commas. If the server checks a signature over the raw body, send the original string with \`data=\` and set the header yourself.
- **Redirects**: curl follows redirects only with \`-L\`. requests follows them for every method except HEAD, and fetch and axios follow them too.
- **Shell syntax**: \`$TOKEN\`, \`$(...)\` and \`@file\` are expanded by the shell or by curl, not by a converter. Replace them with real values in the code.
- **Timeouts**: requests waits indefinitely unless you pass \`timeout=\`, so add one in production code.
- **\`-k\`**: \`verify=False\` turns off certificate checks. Do not leave it in production code; point \`verify=\` at a CA bundle file for a private certificate authority instead.

## Do it in your browser

The [cURL to Code Converter](/curl-converter) turns a pasted curl command, written for bash or Windows cmd, into fetch, axios or Python requests code as you type. It handles shell quoting, joined flags such as \`-sSL\`, \`--json\`, \`-u\`, \`-F\` and \`-G\`, turns a JSON body into an object literal when that gives back the same JSON, and lists every option it did not carry over, such as proxies and timeouts. It does not expand shell variables or read \`@\` files. The command, and whatever tokens it holds, stays in your browser.`,
    faq: [
      {
        q: 'How do I convert curl to Python requests?',
        a: 'Pass the URL to requests.get or requests.post, put each -H header in a headers dict, and pass -d as data= or a JSON body as json=. A converter such as curlconverter or the XUtil cURL converter does the mapping for you.',
      },
      {
        q: 'How do I copy a request as curl from Chrome?',
        a: 'Open dev tools, go to the Network tab, right-click the request and choose Copy, then Copy as cURL. The command includes cookies and authorisation headers, so do not paste it anywhere you would not paste a password.',
      },
      {
        q: 'What is the requests equivalent of curl -k?',
        a: 'verify=False. It turns off certificate verification, so use it only against a test server, and pass the path of a CA bundle to verify= when the server uses a private certificate authority.',
      },
      {
        q: 'Why does my converted request behave differently from curl?',
        a: 'Common causes are a missing Content-Type header for a string body, a redirect that requests followed and curl did not, and shell variables or @file references that were never replaced with real values.',
      },
    ],
  },
  {
    slug: 'decode-jwt-safely',
    title: 'How to decode a JWT without sending it anywhere',
    seo: 'Decode a JWT Safely, Without Sending It | XUtil',
    description: 'Read a JSON Web Token’s header and claims locally with jq, Python, Node or a browser tool, and why decoding a JWT is not the same as verifying it.',
    tool: 'jwt',
    related: ['jwt_encoder', 'base', 'unix_utc'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

A JWT is three base64url-encoded parts joined by dots: a header, a payload and a signature. The header and payload are plain JSON, so you can read them on your own machine with jq, Python, Node or a browser tool that makes no network request. Decoding is not verification: only checking the signature with the issuer's key shows the claims are genuine.

## Why it matters where you decode

A JWT that has not expired is a credential: whoever holds it can usually call the API as you. Pasting it into a website that sends it to a server hands it over. Decode it locally, or with a page you have checked makes no request, which you can see in the Network tab of the browser's dev tools.

## On the command line

Read the token from a file or the clipboard rather than typing it into the command, where it would be saved in your shell history. These examples use \`pbpaste\` on macOS; on Linux use \`wl-paste\` or \`xclip -o -selection clipboard\`.

With jq 1.6 or later:

\`\`\`
pbpaste | jq -R 'split(".") | .[1] | gsub("-";"+") | gsub("_";"/") | @base64d | fromjson'
\`\`\`

Use \`.[0]\` instead of \`.[1]\` for the header. With Python:

\`\`\`
pbpaste | python3 -c 'import sys,base64,json; p=sys.stdin.read().strip().split(".")[1]; print(json.dumps(json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4))), indent=2))'
\`\`\`

With Node 16 or later:

\`\`\`
pbpaste | node -e 'const p=require("fs").readFileSync(0,"utf8").trim().split(".")[1];console.log(JSON.parse(Buffer.from(p,"base64url")))'
\`\`\`

Plain \`base64 -d\` is a trap. JWTs use the URL-safe alphabet (\`-\` and \`_\`) and drop the \`=\` padding, so GNU \`base64\` reports invalid input and the macOS one can silently drop the last characters, leaving JSON with its closing brace missing. Translate the alphabet and add the padding first, or use one of the commands above.

## In the browser console

In the dev tools console of a blank tab, with the token in a variable called \`token\`:

\`\`\`js
JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
\`\`\`

\`atob\` accepts the missing padding but returns raw bytes as characters, so accented letters and other non-ASCII text in the claims come out garbled.

## What to watch for

- **Signed, not encrypted**: anyone with the token can read the payload, so it should never hold secrets. A token with five parts instead of three is an encrypted JWE, which cannot be read without the key.
- **Decoding is not verification**: a decoded payload is whatever the sender wrote. A server must verify the signature with a library such as jose, jsonwebtoken or PyJWT, check \`exp\`, \`nbf\`, \`iss\` and \`aud\`, and reject \`alg: none\`.
- **Timestamps are in seconds**: \`exp\`, \`iat\` and \`nbf\` are Unix times in seconds, not milliseconds. Multiply by 1000 before passing them to JavaScript's \`Date\`.
- **Clock differences**: a token can look expired on your machine but not on the server, or the other way round. Most libraries let you allow a few seconds of leeway.
- **The Bearer prefix**: a copied Authorization header starts with \`Bearer \`. Remove it before using the commands above.

## Do it in your browser

The [JWT Decoder](/jwt-decoder) splits a pasted token into its header and payload as you type, lists the registered claims with their dates in local time, says whether \`exp\` has passed or \`nbf\` is still ahead by your clock, and warns about \`alg: none\`. It ignores a leading \`Bearer \` and decodes UTF-8 correctly. Decoding happens in the page with no request. It does not verify the signature; the [JWT Encoder & Verifier](/jwt-encoder) checks a token against a secret or public key when you need that.`,
    faq: [
      {
        q: 'Is it safe to paste a JWT into an online decoder?',
        a: 'Only if the decoder runs entirely in your browser and sends nothing to a server, which you can check in the Network tab of the dev tools. A valid token is a credential, so treat it like a password.',
      },
      {
        q: 'Can you decode a JWT without the secret?',
        a: 'Yes. The header and payload are base64url-encoded JSON that anyone can read. The secret or public key is needed only to verify the signature, not to read the claims.',
      },
      {
        q: 'How do I check if a JWT has expired?',
        a: 'Decode the payload and compare its exp claim, a Unix time in seconds, with the current time. A server should rely on its JWT library’s expiry check rather than reading the claim by hand.',
      },
      {
        q: 'What is the difference between decoding and verifying a JWT?',
        a: 'Decoding reads the header and payload. Verifying checks the signature with the issuer’s secret or public key, which proves the token was issued by them and has not been changed; only a verified token’s claims can be trusted.',
      },
    ],
  },
  {
    slug: 'merge-pdf-without-uploading',
    title: 'How to merge PDF files without uploading them',
    seo: 'Merge PDF Files Without Uploading Them | XUtil',
    description: 'Combine several PDFs into one on your own device with macOS Preview, qpdf, pdfunite or a browser tool that never uploads the files.',
    tool: 'pdf_merge',
    related: ['pdf_split', 'images_pdf'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

Merging PDFs does not need a server. On a Mac, use Preview or Finder; on any system, \`qpdf --empty --pages a.pdf b.pdf -- merged.pdf\` or \`pdfunite a.pdf b.pdf merged.pdf\`; or use a browser tool that combines the files on your device.

## Why keep the files local

Contracts, payslips, medical letters and scanned IDs are the kind of files people merge. Uploading them to a merge website means trusting its operator with the contents and with deleting them afterwards. Doing it locally removes the question.

## On a Mac, iPhone or iPad

- **Preview**: open the first PDF, show the sidebar with View > Thumbnails, and drag the other PDFs onto it where their pages should go. Save with File > Export as PDF to leave the original unchanged.
- **Finder**: select the files, Control-click and choose Quick Actions > Create PDF. Check the page order in the result.
- **Files app**: on recent versions of iOS and iPadOS, selecting several files offers Create PDF.

On Windows and Linux, the usual routes are a PDF editor, the command line or a browser tool.

## On the command line

[qpdf](https://qpdf.readthedocs.io) is in most Linux package managers and Homebrew, with builds for Windows:

\`\`\`
qpdf --empty --pages cover.pdf report.pdf appendix.pdf -- merged.pdf
\`\`\`

A page range after a file name takes only those pages: \`qpdf --empty --pages a.pdf 1-3 b.pdf -- out.pdf\`.

pdfunite comes with Poppler (the \`poppler-utils\` package on many Linux systems, \`poppler\` in Homebrew):

\`\`\`
pdfunite cover.pdf report.pdf appendix.pdf merged.pdf
\`\`\`

The last name is the output, and pdfunite overwrites it without asking, so a missing output name means your last input is replaced.

With Python and pypdf:

\`\`\`python
from pypdf import PdfWriter

writer = PdfWriter()
for name in ["cover.pdf", "report.pdf", "appendix.pdf"]:
    writer.append(name)
writer.write("merged.pdf")
\`\`\`

Ghostscript also merges, with \`gs -dBATCH -dNOPAUSE -q -sDEVICE=pdfwrite -sOutputFile=merged.pdf a.pdf b.pdf\`, but it rewrites every page rather than copying it, which can change image quality and file size.

A shell pattern such as \`*.pdf\` expands in alphabetical order, so \`10.pdf\` comes before \`2.pdf\`. Number files with leading zeros or list them explicitly.

## What to watch for

- **Bookmarks and links**: tools differ in whether they keep each file's bookmarks (outline) and internal links. Check the result if you rely on them.
- **Form fields**: two files with fields of the same name can end up linked or broken after merging. Fill in and flatten forms first if you can.
- **Password-protected files**: a PDF that needs a password to open cannot be merged until it is unlocked. Remove the password in a PDF reader, or with qpdf's \`--decrypt\` option, using the password you were given.
- **Mixed page sizes**: A4 and Letter pages, or landscape scans, keep their own size; merging does not resize them.
- **File size**: the result is usually about the sum of the inputs, because fonts and images used in several files are generally stored once per file.

## Do it in your browser

[Merge PDF](/merge-pdf) joins PDFs in the order you set with the arrows. It copies the pages as they are with the pdf-lib library, so text stays selectable and nothing is re-compressed. It shows each file's page count, reports a damaged or password-protected file by name, and takes files up to 50 MB each. It does not keep bookmarks or document properties, fillable fields may stop working, and it cannot reorder pages inside a file; extract the pages you want with [Split PDF](/split-pdf) first. The files are never uploaded.`,
    faq: [
      {
        q: 'How do I merge PDFs on a Mac without extra software?',
        a: 'Open the first PDF in Preview, show the thumbnails sidebar, drag the other PDFs onto it, then use File > Export as PDF. Finder’s Create PDF quick action also combines selected files.',
      },
      {
        q: 'Is it safe to merge PDFs online?',
        a: 'It depends on whether the site uploads the files. A tool that merges in the browser keeps them on your device; one that uploads them means trusting its operator to protect and delete them.',
      },
      {
        q: 'Does merging PDFs reduce quality?',
        a: 'Not with tools that copy pages as they are, such as qpdf, pdfunite, pypdf and the XUtil merger. Tools that rewrite or re-render pages, such as Ghostscript or printing to PDF, can change image quality and file size.',
      },
      {
        q: 'How do I merge only some pages of a PDF?',
        a: 'With qpdf, put a page range after each file name, as in qpdf --empty --pages a.pdf 1-3 b.pdf 5 -- out.pdf. In the browser, extract the pages with Split PDF first, then merge the parts.',
      },
    ],
  },
  {
    slug: 'generate-typescript-types-from-json',
    title: 'How to generate TypeScript interfaces from JSON',
    seo: 'Generate TypeScript Interfaces from JSON | XUtil',
    description: 'Turn a JSON API response into TypeScript interfaces with quicktype, OpenAPI tooling or a browser tool, and check the fields one sample cannot show.',
    tool: 'json_ts',
    related: ['json_zod', 'json_schema_generator', 'json_validator'],
    published: '2026-12-01',
    updated: '2026-12-01',
    body: `## The short answer

Save a real response and infer the types from it with a generator: quicktype on the command line or a browser tool. If the API publishes an OpenAPI or JSON Schema description, generate the types from that instead, because it says which fields are optional and which values are allowed, and a sample cannot.

## Get a sample

\`\`\`
curl -s https://api.example.com/users/1 | jq . > user.json
\`\`\`

Pick a response with as many fields filled in as you can find. Several samples are better than one: \`jq -s . user1.json user2.json > users.json\` combines them into an array, and generators type an array's items together, so a key missing from some of them can be marked optional.

## With quicktype

[quicktype](https://github.com/glideapps/quicktype) infers types for many languages from JSON samples:

\`\`\`
npx quicktype user.json -o user.ts --just-types --top-level User
\`\`\`

\`--just-types\` emits plain interfaces; without it, quicktype also writes functions that convert and check the data at runtime. The output language follows the file extension of \`-o\`, or set it with \`--lang ts\`.

## From an OpenAPI description

If the API has an OpenAPI (Swagger) file, openapi-typescript generates types for every endpoint:

\`\`\`
npx openapi-typescript openapi.yaml -o schema.d.ts
\`\`\`

These come from the API's published contract rather than one response, so required and optional fields, enums and nullable values match what the API promises, as long as the description is kept up to date.

## What to watch for

- **Optional and nullable fields**: a field absent from your sample is missing from the type, and one that happened to be \`null\` is typed as \`null\`. Check the API documentation and add \`?\` or \`| null\` where needed.
- **Narrow values**: a \`status\` of \`"active"\` is typed as \`string\`. If the API documents a fixed set, write a union such as \`"active" | "suspended"\`.
- **Dates and large numbers**: JSON has no date type, so timestamps arrive as strings or numbers. Integers above 2^53 lose precision in \`JSON.parse\`, which is why many APIs send large IDs as strings.
- **Empty arrays**: \`[]\` gives no element type, so a generator falls back to \`any[]\` or similar. Fill it in once you know what the array holds.
- **Types are not checks**: TypeScript types disappear when the code is compiled, and \`await response.json()\` returns whatever the server sent. If the data must match, validate it, for example with a Zod schema.

## Do it in your browser

[JSON to TypeScript](/json-to-typescript) infers interfaces from JSON you paste or load from a file, updating as you type. Each nested object gets its own named interface, an array of objects is typed from every item with missing keys marked optional, and a field that is null in some items becomes \`T | null\`. You choose the root interface name. Interfaces are not exported, and an empty array becomes \`any[]\`. Nothing leaves your browser, which matters when the sample holds customer data. For runtime validation, [JSON to Zod Schema](/json-to-zod) builds a schema from the same sample.`,
    faq: [
      {
        q: 'How do I convert JSON to a TypeScript interface?',
        a: 'Paste a sample into a generator such as quicktype or the XUtil JSON to TypeScript tool, which infers a type for each key. Then check fields that can be missing or null, since one sample cannot show them.',
      },
      {
        q: 'Should I use interface or type for API responses?',
        a: 'Either works for object shapes. Interfaces can be extended and merged across declarations, while type aliases can also name unions and tuples; pick one and stay consistent.',
      },
      {
        q: 'Do TypeScript types validate JSON at runtime?',
        a: 'No. Types are removed when the code is compiled, so a response that does not match is not caught. Use a validator such as Zod, or JSON Schema with Ajv, when the data must be checked.',
      },
      {
        q: 'How do I get types for a whole API?',
        a: 'If it publishes an OpenAPI description, generate types from it with openapi-typescript. That covers every endpoint and records which fields are optional, which a sample response cannot.',
      },
    ],
  },
];
