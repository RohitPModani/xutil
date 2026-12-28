import { matchesAccept } from '../ui/accept';
import { pick, type Tool } from './tools';

/**
 * Which tools the home page offers for a dropped file, the likeliest first. A
 * file belongs to the first kind it matches. scripts/check-file-tools.mjs holds
 * every line against what the tools themselves accept.
 */
const images = (more = '') =>
  `image-compressor image-resizer image-converter image-cropper images-to-pdf compress-image-to-size ${more} remove-image-background-color add-text-to-image rotate-flip-image image-watermark passport-photo-maker social-media-image-resizer barcode-reader color-palette-from-image image-collage-maker favicon-generator image-filter-editor fit-image-to-size round-image-corners add-border-to-image grayscale-image blur-image sharpen-image pixelate-image image-color-replacer invert-image-colors meme-generator screenshot-beautifier image-to-base64 gif-maker image-trimmer image-splitter image-opacity-changer photo-to-sketch image-to-ascii-art sprite-sheet-generator image-difference-checker image-to-bmp-converter duotone-image image-vignette image-noise image-dithering halftone-generator color-blind-image-simulator image-histogram image-channel-splitter image-edge-detector normal-map-generator hide-text-in-image find-hidden-text-in-image`;

export const kinds: [accept: string, slugs: string][] = [
  ['.pdf,application/pdf', 'compress-pdf merge-pdf split-pdf pdf-to-word pdf-to-jpg pdf-to-text pdf-to-excel rotate-pdf delete-pdf-pages reorder-pdf-pages add-page-numbers-to-pdf watermark-pdf protect-pdf unlock-pdf add-image-to-pdf extract-images-from-pdf crop-pdf remove-pdf-metadata pdf-metadata-editor pdf-info pdf-page-resizer pdf-pages-per-sheet pdf-header-footer pdf-booklet-maker add-blank-pages-to-pdf split-pdf-pages-in-half flatten-pdf-form pdf-form-data-extractor interleave-pdf pdf-overlay pdf-poster-maker'],
  ['.jpg,.jpeg,.png,image/jpeg,image/png', images('remove-exif-data exif-viewer add-image-to-pdf image-dpi-changer')],
  ['.webp,image/webp', images('remove-exif-data')],
  ['.avif,image/avif', images('exif-viewer')],
  ['.bmp,.ico,image/bmp', images()],
  ['.gif,image/gif', 'gif-speed-changer gif-frame-extractor image-converter image-resizer images-to-pdf color-palette-from-image barcode-reader image-to-base64'],
  ['.svg,image/svg+xml', 'svg-to-png svg-optimizer svg-to-jsx image-converter image-resizer favicon-generator svg-color-changer svg-path-viewer svg-to-css-background image-to-base64 color-palette-from-image'],
  ['.heic,.heif,image/heic,image/heif', 'heic-to-jpg exif-viewer'],
  ['.tif,.tiff,image/tiff', 'exif-viewer'],
  ['.mp4,.webm,video/mp4,video/webm', 'video-to-mp3 video-to-gif video-frame-extractor audio-trimmer audio-to-mp3 audio-to-wav-converter volume-booster silence-remover audio-analyzer'],
  ['.mov,.m4v,.mkv,video/quicktime', 'video-to-mp3 video-to-gif video-frame-extractor'],
  ['.mp3,.wav,.m4a,.ogg,.flac,.aac,.opus,audio/mpeg,audio/wav,audio/mp4,audio/ogg', 'audio-trimmer audio-to-mp3 audio-to-wav-converter volume-booster audio-joiner audio-speed-changer pitch-shifter audio-fade-tool silence-remover audio-equalizer stereo-to-mono-converter audio-reverser audio-loop-maker echo-reverb-generator audio-channel-splitter bpm-detector waveform-generator spectrogram-generator audio-analyzer'],
  ['.csv,.tsv', 'csv-viewer csv-to-xlsx csv-to-json excel-to-pdf csv-merger csv-splitter csv-duplicate-remover csv-sorter csv-statistics csv-column-extractor csv-to-sql csv-to-tsv csv-transpose csv-delimiter-converter csv-to-html-table csv-to-xml csv-to-yaml csv-to-ics csv-to-vcf text-compare text-encoding-converter'],
  ['.xlsx,.xlsm', 'xlsx-to-csv excel-to-pdf'],
  ['.docx', 'word-to-pdf docx-to-text docx-to-markdown zip-extractor'],
  ['.pptx,.ppsx', 'pptx-to-text'],
  ['.odt,.ott,.fodt', 'odt-to-text'],
  ['.epub', 'epub-to-text zip-extractor'],
  ['.json', 'json-formatter json-viewer json-diff json-to-csv json-to-xlsx json-minifier json-repair json-to-yaml json-to-xml jsonpath-tester json-sort-keys json-flatten json-unflatten json-to-sql json-schema-generator json-schema-validator json-to-typescript json-to-python json-to-pydantic json-to-java json-to-csharp json-to-go json-to-kotlin json-to-swift json-to-rust json-to-php json-to-dart json-to-zod json-to-toml json-to-html-table json-to-markdown-table json-size-analyzer json-path-lister text-compare'],
  ['.jsonl,.ndjson', 'json-lines-converter'],
  ['.ipynb', 'jupyter-notebook-converter'],
  ['.har', 'har-file-analyzer'],
  ['.yaml,.yml', 'yaml-formatter yaml-to-json yaml-to-toml docker-run-to-compose text-compare'],
  ['.toml', 'toml-to-json toml-to-yaml text-compare'],
  ['.env', 'env-to-json env-example-generator text-compare'],
  ['.ini', 'ini-to-json text-compare'],
  ['.properties', 'properties-file-converter'],
  ['.xml', 'xml-formatter xml-to-json xml-minifier xml-to-csv xml-to-yaml sitemap-url-extractor dmarc-report-analyzer opml-converter text-compare'],
  ['.opml', 'opml-converter'],
  ['.html,.htm,text/html', 'html-formatter html-to-markdown html-to-jsx html-minifier html-tag-remover html-link-extractor html-table-converter meta-tag-checker heading-structure-checker json-ld-extractor bookmarks-file-converter text-compare text-encoding-converter'],
  ['.css', 'css-minifier css-formatter css-color-extractor css-to-js-converter text-compare'],
  // Before any video: browsers take .ts for an MPEG stream.
  ['.js,.mjs,.ts', 'javascript-beautifier code-comment-remover lines-of-code-counter text-compare'],
  ['.sql', 'sql-formatter sql-minifier sql-insert-to-csv text-compare'],
  ['.md,.markdown', 'markdown-preview markdown-to-html markdown-to-docx markdown-toc-generator markdown-to-text word-counter readability-checker text-compare'],
  ['.srt,.vtt', 'subtitle-converter subtitle-time-shifter text-encoding-converter'],
  ['.gpx', 'gpx-analyzer gps-file-converter'],
  ['.tcx', 'gpx-analyzer'],
  ['.kml,.kmz,.geojson', 'gps-file-converter'],
  ['.zip', 'zip-extractor whatsapp-chat-analyzer'],
  ['.jar,.apk,.cbz', 'zip-extractor'],
  ['.gz', 'gz-file-opener tar-extractor access-log-analyzer'],
  ['.tar,.tgz', 'tar-extractor'],
  ['.ttf,.otf,.ttc,.woff,.woff2', 'font-file-info'],
  ['.eml', 'eml-viewer email-header-analyzer'],
  ['.mht,.mhtml', 'eml-viewer'],
  ['.mbox,.mbx', 'mbox-viewer'],
  ['.vcf', 'vcf-to-csv'],
  ['.ics', 'ics-to-csv'],
  ['.torrent', 'torrent-file-viewer'],
  ['.pem', 'certificate-decoder pem-to-jwk-converter'],
  ['.crt,.cer,.der', 'certificate-decoder'],
  ['.log', 'access-log-analyzer line-filter find-and-replace text-compare text-encoding-converter line-ending-converter text-file-merger'],
  ['.txt', 'word-counter text-compare case-converter find-and-replace readability-checker remove-duplicate-lines sort-lines whitespace-remover word-frequency-counter email-extractor invisible-character-detector markdown-to-docx markdown-to-html text-file-merger text-encoding-converter line-ending-converter whatsapp-chat-analyzer kindle-highlights-converter ai-token-estimator text-redactor'],
  ['.jsx,.tsx,.py,.rb,.go,.rs,.java,.kt,.sh,text/*', 'text-compare lines-of-code-counter code-comment-remover indentation-converter find-and-replace text-encoding-converter line-ending-converter text-file-merger'],
];

/** These take a file of any type. */
export const ANY = 'zip-file-creator file-encryption hash-generator file-checksum-verifier file-type-identifier file-to-base64 hex-viewer file-comparer bulk-file-renamer duplicate-file-finder file-splitter file-joiner tar-creator';

/** These take several files at once, */
export const SEVERAL = 'merge-pdf images-to-pdf image-compressor image-converter image-resizer image-collage-maker sprite-sheet-generator image-watermark image-dpi-changer image-to-bmp-converter gif-maker image-difference-checker image-cropper remove-exif-data compress-image-to-size heic-to-jpg audio-to-wav-converter audio-joiner audio-analyzer audio-to-mp3 pdf-info pdf-form-data-extractor add-image-to-pdf interleave-pdf pdf-overlay zip-file-creator tar-creator file-joiner file-type-identifier text-encoding-converter line-ending-converter bulk-file-renamer duplicate-file-finder file-comparer text-file-merger csv-merger csv-to-xlsx vcf-to-csv ics-to-csv';
/** and these two, one on each side. */
export const TWO = 'text-compare json-diff';

/** These have no file box: ToolFrame puts the file's text into their first text box. */
export const TYPED = 'svg-color-changer svg-path-viewer svg-to-css-background csv-duplicate-remover csv-sorter csv-statistics csv-column-extractor csv-transpose csv-delimiter-converter csv-to-html-table csv-to-xml csv-to-yaml json-minifier json-repair json-to-dart json-to-toml json-to-html-table json-to-markdown-table json-size-analyzer json-path-lister json-lines-converter yaml-to-toml toml-to-yaml env-example-generator ini-to-json properties-file-converter xml-minifier xml-to-csv xml-to-yaml sitemap-url-extractor dmarc-report-analyzer html-minifier html-tag-remover html-link-extractor html-table-converter meta-tag-checker heading-structure-checker json-ld-extractor css-formatter css-color-extractor css-to-js-converter code-comment-remover lines-of-code-counter indentation-converter sql-insert-to-csv markdown-preview markdown-to-text word-counter readability-checker email-header-analyzer pem-to-jwk-converter line-filter find-and-replace case-converter remove-duplicate-lines sort-lines whitespace-remover word-frequency-counter email-extractor invisible-character-detector ai-token-estimator text-redactor';
/** A text box with more than this in it locks up the tab. */
const TYPED_MAX = 5 * 1024 * 1024;

const several = new Set(pick(SEVERAL));
const two = new Set(pick(TWO));
const typed = new Set(pick(TYPED));

/** Tools for these files together: `made` for their type, and `any` for whatever they are. */
export function toolsFor(files: File[]): { made: Tool[]; any: Tool[] } {
  const fits = (t: Tool) => (files.length < 2 || several.has(t) || (files.length === 2 && two.has(t))) && !(typed.has(t) && files[0].size > TYPED_MAX);
  const lists = files.map((f) => pick(kinds.find(([accept]) => matchesAccept(f, accept))?.[1] ?? ''));
  return { made: (lists[0] ?? []).filter((t) => fits(t) && lists.every((l) => l.includes(t))), any: pick(ANY).filter(fits) };
}
