import { useEffect, useMemo, useRef, useState } from 'react';
import ImageBatchList from '../../components/ImageBatchList';
import ToolPage from '../../components/ToolPage';
import useDebounce from '../../hooks/useDebounce';
import { Callout, DownloadButton, EmptyState, Field, FileDrop, formatSize, Input, Panel, PreviewBox, RangeInput, Select, Stat, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { fileBaseName } from '../../utils/text';
import { useImageBatch, type BatchOutput } from '../../utils/useImageBatch';
import { outputName } from '../../utils/zip';

type Format = 'image/jpeg' | 'image/png' | 'image/webp';
const FORMATS: { value: Format; label: string; ext: string }[] = [
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
];
const MAX_SIDE = 8192;

interface Result {
  /** The image this was made from; a result is never shown for another one. */
  file: File;
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

const formatFor = (file: File): Format => (FORMATS.some((f) => f.value === file.type) ? (file.type as Format) : 'image/jpeg');

/** Decodes and scales once; the result is cached per file and side so quality changes only re-encode. */
async function scaleToCanvas(file: File, side: number) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('That file could not be read as an image.');
  }
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

function encode(canvas: HTMLCanvasElement, format: Format, quality: number) {
  let out = canvas;
  if (format === 'image/jpeg') {
    // JPEG has no alpha: transparent areas become white, not black.
    out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Canvas is not supported in this browser.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
  }
  return new Promise<Blob>((resolve, reject) =>
    out.toBlob(
      (b) => {
        // The flattened copy is finished with; releasing it now matters when many images follow one another.
        if (out !== canvas) out.width = out.height = 0;
        if (b) resolve(b);
        else reject(new Error('Could not encode the image.'));
      },
      format,
      quality
    )
  );
}

interface Settings {
  q: number;
  side: number;
  format: Format;
}

/** One file of a batch: the same scaling and encoding as a single image, with the canvas released straight away. */
async function compressOne(file: File, { q, side, format }: Settings): Promise<BatchOutput> {
  const canvas = await scaleToCanvas(file, side);
  try {
    return { blob: await encode(canvas, format, q), name: outputName(file.name, format, '-compressed'), width: canvas.width, height: canvas.height };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export default function ImageCompressor() {
  const [original, setOriginal] = useState('');
  const [format, setFormat] = useState<Format>('image/jpeg');
  const [quality, setQuality] = useState('0.8');
  const [maxSide, setMaxSide] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scaled = useRef<{ file: File; side: number; canvas: HTMLCanvasElement } | null>(null);

  const q = Math.min(1, Math.max(0.1, Number(quality) || 0.8));
  // Empty means the image keeps its own size; scaling never enlarges, so the cap stands in for "no limit".
  const side = Math.min(MAX_SIDE, Math.max(16, Number(maxSide) || MAX_SIDE));
  const settings = useMemo(() => ({ q, side, format }), [q, side, format]);
  const batch = useImageBatch(settings, compressOne);
  const many = batch.rows.length > 1;
  // One image is worked on here, with its previews, exactly as before; two or more go through the batch list.
  const file = batch.rows.length === 1 ? batch.rows[0].file : null;

  // One preview URL per file, revoked when it changes.
  useEffect(() => {
    if (!file) {
      setOriginal('');
      return;
    }
    const url = URL.createObjectURL(file);
    setOriginal(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => URL.revokeObjectURL(result?.url ?? ''), [result]);

  const wanted = useMemo(() => ({ file, q, side, format }), [file, q, side, format]);
  const opts = useDebounce(wanted, 200);

  const add = (files: File[]) => {
    setResult(null);
    // The format follows the first image, as it does for a single one; images added later keep what is chosen.
    if (batch.rows.length === 0) setFormat(formatFor(files[0]));
    setError('');
    batch.add(files);
  };
  const clear = () => {
    setResult(null);
    setError('');
    batch.clear();
  };

  useEffect(() => {
    if (!opts.file) return;
    const { file, q, side, format } = opts;
    let live = true;
    setBusy(true);
    (async () => {
      if (scaled.current?.file !== file || scaled.current.side !== side) {
        scaled.current = { file, side, canvas: await scaleToCanvas(file, side) };
      }
      const { canvas } = scaled.current;
      const blob = await encode(canvas, format, q);
      if (!live) return;
      setResult({ file, blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height });
      setError('');
    })()
      .catch((e: unknown) => {
        if (!live) return;
        setResult(null);
        setError(getErrorMessage(e, 'Could not compress the image.'));
      })
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [opts]);

  const shown = result && result.file === file ? result : null;
  const saved = file && shown ? 1 - shown.blob.size / file.size : 0;
  const ext = FORMATS.find((f) => f.value === format)?.ext ?? 'jpg';
  const outName = `${file ? fileBaseName(file.name) : 'image'}-compressed.${ext}`;
  const lossy = format !== 'image/png';

  return (
    <ToolPage id="image_compressor">
      <Panel title="Compress">
        <TwoPane>
          <div className="space-y-3">
            <FileDrop accept="image/*" label={many ? 'Add more images' : 'Choose images'} maxSizeMB={10} file={file} onFile={(f) => add([f])} onFiles={add} onClear={clear} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Output format" htmlFor="ic-format" hint={format === 'image/jpeg' ? 'No transparency; transparent areas become white.' : 'Keeps transparency.'}>
                <Select id="ic-format" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                  {FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Longest side (px)" htmlFor="ic-side" hint="Leave empty to keep the original size. Larger images are scaled down to fit.">
                <Input id="ic-side" type="number" min={16} max={MAX_SIDE} step={1} inputMode="numeric" placeholder="Original" value={maxSide} onChange={(e) => setMaxSide(e.target.value)} onBlur={() => setMaxSide(maxSide.trim() ? String(side) : '')} />
              </Field>
              <Field className="sm:col-span-2" label={`Quality · ${Math.round(q * 100)}%`} htmlFor="ic-quality" hint={lossy ? 'Lower is smaller.' : 'PNG is lossless, so quality has no effect.'}>
                <RangeInput id="ic-quality" label="Quality" min={0.1} max={1} step={0.05} value={q} onChange={(v) => setQuality(String(v))} />
              </Field>
            </div>
            {!many && (
              <PreviewBox>
                {original ? (
                  <img src={original} alt={`Original image ${file?.name ?? ''}`} className="max-h-full max-w-full object-contain" />
                ) : (
                  <EmptyState>The original appears here. Choose several images to compress them together.</EmptyState>
                )}
              </PreviewBox>
            )}
          </div>

          {many ? (
            <ImageBatchList batch={batch} verb="Compressing" zipName="compressed-images.zip" />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Original" value={file ? formatSize(file.size) : '—'} />
                <Stat label="Compressed" value={shown ? formatSize(shown.blob.size) : '—'} />
                <Stat label="Saved" value={shown ? (saved < 0 ? 'None' : pct.format(saved)) : '—'} />
              </div>
              <PreviewBox>
                {shown ? (
                  <img src={shown.url} alt={`Compressed image, ${shown.width} by ${shown.height} pixels`} width={shown.width} height={shown.height} className="h-auto max-h-full w-auto max-w-full object-contain" />
                ) : (
                  <EmptyState>{file && busy ? 'Compressing…' : 'The compressed image appears here'}</EmptyState>
                )}
              </PreviewBox>
              <DownloadButton content={shown?.blob ?? ''} fileName={outName} mime={format} variant="primary" size="md" loading={Boolean(file) && busy} label={shown ? `Download · ${shown.width}×${shown.height}` : 'Download'} />
            </div>
          )}
        </TwoPane>
        {shown && saved < 0 && (
          <Callout tone="info" className="mt-4">
            The result is {formatSize(shown.blob.size - (file?.size ?? 0))} larger than the original. The original is already well compressed; keep it, or try a lower quality or a smaller longest side.
          </Callout>
        )}
        {error && !many && (
          <Callout tone="error" className="mt-4">
            {error}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
