/**
 * Output names and the "Download all as ZIP" archive for the batch image
 * tools. Nothing here touches the DOM, so `scripts/check-batch-images.mjs`
 * runs it in Node. fflate is fetched only when a batch is on screen.
 */

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** `Holiday.final.HEIC` as `image/webp` with the suffix `-compressed` → `Holiday.final-compressed.webp`. */
export function outputName(original: string, format: string, suffix = '') {
  return `${original.replace(/\.[^/.]+$/, '') || 'image'}${suffix}.${EXTENSIONS[format] ?? 'png'}`;
}

/**
 * Makes every name distinct, in order: `photo.jpg`, `photo.jpg` → `photo.jpg`, `photo-2.jpg`.
 * Case is ignored, because macOS and Windows would unpack `Photo.jpg` over `photo.jpg`.
 */
export function uniqueNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let out = name;
    for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${base}-${n}${ext}`;
    taken.add(out.toLowerCase());
    return out;
  });
}

/** Fetches the ZIP code ahead of the click, so the button still works if the connection drops afterwards. */
export const loadZip = () => import('fflate');

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

/**
 * A ZIP of the files, stored without compression: images are compressed
 * already, so deflating them again costs time and saves nothing.
 */
// ponytail: built in one piece, so the tab briefly holds every file twice; switch to fflate's streaming Zip if batches reach hundreds of megabytes.
export async function zipFiles(files: ZipEntry[]): Promise<Uint8Array> {
  const { zipSync } = await loadZip();
  const names = uniqueNames(files.map((f) => f.name));
  return zipSync(Object.fromEntries(files.map((f, i) => [names[i], f.bytes])), { level: 0 });
}
