/** Canvas and decoding helpers shared by the image tools. Browser only. */

export type RasterFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export const RASTER_FORMATS: { value: RasterFormat; label: string; ext: string }[] = [
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
];

/** The checkerboard that shows through transparent parts of a preview. */
export const CHECKERBOARD = {
  backgroundImage: 'repeating-conic-gradient(rgb(var(--line) / 0.5) 0 25%, transparent 0 50%)',
  backgroundSize: '16px 16px',
};

/**
 * Decodes an image the right way up (EXIF orientation applied).
 * createImageBitmap rejects SVG blobs in most browsers; an <img> decodes them.
 */
export async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      throw new Error('That file could not be read as an image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/** Encodes a canvas. A browser that cannot write the format falls back to PNG silently, so that is checked. */
export function canvasBlob(canvas: HTMLCanvasElement, format: RasterFormat, quality?: number) {
  const name = RASTER_FORMATS.find((f) => f.value === format)?.label ?? format;
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error(`Could not encode the image as ${name}. It may be too large for this browser.`));
          else if (blob.type !== format) reject(new Error(`This browser cannot encode ${name}. Choose another format.`));
          else resolve(blob);
        },
        format,
        quality
      );
    } catch {
      // A canvas tainted by cross-origin content throws here.
      reject(new Error('The browser blocked reading the drawing back, usually because it refers to outside content.'));
    }
  });
}
