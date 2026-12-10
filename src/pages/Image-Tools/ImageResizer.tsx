import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import ImageBatchList from '../../components/ImageBatchList';
import ToolPage from '../../components/ToolPage';
import useDebounce from '../../hooks/useDebounce';
import { Button, Callout, Checkbox, DownloadButton, EmptyState, Field, FileDrop, formatSize, Input, Panel, PreviewBox, RangeInput, Segmented, Stat, TwoPane } from '../../ui';
import { canvasBlob, CHECKERBOARD, decodeImage, newCanvas, RASTER_FORMATS, type RasterFormat } from '../../utils/canvas';
import { getErrorMessage } from '../../utils/errors';
import { aspectRect, capSize, dragRect, editRect, MAX_PIXELS, MAX_SIDE, outputSize, type Handle, type Rect, type ResizeChoice } from '../../utils/media';
import { fileBaseName } from '../../utils/text';
import { useImageBatch, type BatchOutput } from '../../utils/useImageBatch';
import { outputName } from '../../utils/zip';

type Aspect = 'free' | '1:1' | '4:3' | '16:9' | '9:16';
const ASPECTS: { value: Aspect; label: string; ratio: number }[] = [
  { value: 'free', label: 'Free', ratio: 0 },
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '4:3', label: '4:3', ratio: 4 / 3 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 },
];

const HANDLES: { id: Handle; x: number; y: number; cursor: string }[] = [
  { id: 'nw', x: 0, y: 0, cursor: 'nwse-resize' },
  { id: 'n', x: 50, y: 0, cursor: 'ns-resize' },
  { id: 'ne', x: 100, y: 0, cursor: 'nesw-resize' },
  { id: 'e', x: 100, y: 50, cursor: 'ew-resize' },
  { id: 'se', x: 100, y: 100, cursor: 'nwse-resize' },
  { id: 's', x: 50, y: 100, cursor: 'ns-resize' },
  { id: 'sw', x: 0, y: 100, cursor: 'nesw-resize' },
  { id: 'w', x: 0, y: 50, cursor: 'ew-resize' },
];

const NO_RESIZE: ResizeChoice = { mode: 'pct', pct: 100, w: '', h: '', lock: true, driver: 'w' };
const EMPTY: Rect = { x: 0, y: 0, w: 1, h: 1 };
/** Longest side of the canvas the crop is drawn over; the full image is only used for the export. */
const PREVIEW_SIDE = 1024;

interface Source {
  file: File;
  bitmap: ImageBitmap;
}
interface Result {
  source: Source;
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

const formatOf = (file: File): RasterFormat => (RASTER_FORMATS.some((f) => f.value === file.type) ? (file.type as RasterFormat) : 'image/png');

/** Draws the `crop` area of an image at `width` by `height` and encodes it. The canvas is released as soon as the file exists. */
async function draw(bitmap: ImageBitmap, crop: Rect, width: number, height: number, format: RasterFormat, quality: number) {
  const { canvas, ctx } = newCanvas(width, height);
  try {
    if (format === 'image/jpeg') {
      // JPEG has no alpha: transparent areas become white, not black.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
    return await canvasBlob(canvas, format, quality);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

interface Settings {
  resize: ResizeChoice;
  format: RasterFormat;
  quality: number;
}

/** One file of a batch: the whole image, resized by the same rules as a single one and capped the same way. No crop. */
async function resizeOne(file: File, { resize, format, quality }: Settings): Promise<BatchOutput> {
  const bitmap = await decodeImage(file);
  try {
    const want = outputSize(bitmap.width, bitmap.height, resize);
    const size = capSize(want.w, want.h);
    const blob = await draw(bitmap, { x: 0, y: 0, w: bitmap.width, h: bitmap.height }, size.w, size.h, format, quality);
    return { blob, name: outputName(file.name, format, `-${size.w}x${size.h}`), width: size.w, height: size.h };
  } finally {
    bitmap.close();
  }
}

/** A whole-pixel field that keeps what is being typed until it is a usable number. */
function PixelField({ id, label, value, max, disabled, onCommit }: { id: string; label: string; value: number; max: number; disabled: boolean; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <Field label={label} htmlFor={id}>
      <Input
        id={id}
        type="number"
        min={0}
        max={max}
        step={1}
        inputMode="numeric"
        disabled={disabled}
        value={disabled ? '' : text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onCommit(n);
        }}
        onBlur={() => setText(String(value))}
      />
    </Field>
  );
}

export default function ImageResizer() {
  const [source, setSource] = useState<Source | null>(null);
  const [crop, setCrop] = useState<Rect>(EMPTY);
  const [aspect, setAspect] = useState<Aspect>('free');
  const [resize, setResize] = useState<ResizeChoice>(NO_RESIZE);
  const [format, setFormat] = useState<RasterFormat>('image/png');
  const [quality, setQuality] = useState(0.9);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const boxRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ handle: Handle; x: number; y: number; rect: Rect } | null>(null);

  const settings = useMemo(() => ({ resize, format, quality }), [resize, format, quality]);
  const batch = useImageBatch(settings, resizeOne);
  const many = batch.rows.length > 1;
  // One image is worked on here, with its crop box, exactly as before; two or more go through the batch list.
  const file = batch.rows.length === 1 ? batch.rows[0].file : null;

  // Decode once per file; the bitmap is reused for the preview and every export.
  useEffect(() => {
    if (!file) return;
    let live = true;
    setBusy(true);
    decodeImage(file)
      .then((bitmap) => {
        if (!live) return bitmap.close();
        setSource({ file, bitmap });
        setCrop({ x: 0, y: 0, w: bitmap.width, h: bitmap.height });
        setAspect('free');
        setResize(NO_RESIZE);
        setFormat(formatOf(file));
      })
      .catch((e: unknown) => {
        if (!live) return;
        setError(getErrorMessage(e, 'Could not read the image.'));
        setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [file]);
  useEffect(() => () => source?.bitmap.close(), [source]);
  useEffect(() => () => URL.revokeObjectURL(result?.url ?? ''), [result]);

  // The crop overlay is sized in CSS pixels from the space the preview box really has.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const nw = source?.bitmap.width ?? 0;
  const nh = source?.bitmap.height ?? 0;

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !source) return;
    const k = Math.min(1, PREVIEW_SIDE / Math.max(source.bitmap.width, source.bitmap.height));
    canvas.width = Math.max(1, Math.round(source.bitmap.width * k));
    canvas.height = Math.max(1, Math.round(source.bitmap.height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source.bitmap, 0, 0, canvas.width, canvas.height);
  }, [source]);

  const ratio = ASPECTS.find((a) => a.value === aspect)?.ratio ?? 0;
  const wantedSize = outputSize(crop.w, crop.h, resize);
  const size = capSize(wantedSize.w, wantedSize.h);
  const wanted = useMemo(() => ({ source, crop, width: size.w, height: size.h, format, quality }), [source, crop, size.w, size.h, format, quality]);
  const opts = useDebounce(wanted, 200);

  useEffect(() => {
    if (!opts.source) return;
    const { source, crop, width, height, format, quality } = opts;
    let live = true;
    setBusy(true);
    draw(source.bitmap, crop, width, height, format, quality)
      .then((blob) => {
        if (!live) return;
        setResult({ source, blob, url: URL.createObjectURL(blob), width, height });
        setError('');
      })
      .catch((e: unknown) => {
        if (!live) return;
        setResult(null);
        setError(getErrorMessage(e, 'Could not resize the image.'));
      })
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [opts]);

  // Drops the old image at once, so nothing of it is shown or downloadable while the new one decodes.
  const reset = () => {
    setSource(null);
    setResult(null);
    setError('');
    setBusy(false);
  };
  const add = (files: File[]) => {
    // Several images into an empty tool start from the defaults, as one image does; the format follows the first.
    if (batch.rows.length === 0 && files.length > 1) {
      setResize(NO_RESIZE);
      setFormat(formatOf(files[0]));
    }
    reset();
    batch.add(files);
  };
  const clear = () => {
    reset();
    batch.clear();
  };

  // A result belongs to one image; one made from the previous file is never shown.
  const shown = result && result.source === source ? result : null;
  const pending = busy || wanted !== opts;

  const changeAspect = (a: Aspect) => {
    setAspect(a);
    const r = ASPECTS.find((x) => x.value === a)?.ratio ?? 0;
    if (r && source) setCrop(aspectRect(r, nw, nh));
  };
  const resetCrop = () => {
    setAspect('free');
    setCrop({ x: 0, y: 0, w: nw, h: nh });
  };

  const grab = (handle: Handle) => (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, rect: crop };
  };
  const scale = nw ? Math.min(box.w / nw, box.h / nh, 8) : 0;
  const onDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !scale) return;
    setCrop(dragRect(d.rect, d.handle, (e.clientX - d.x) / scale, (e.clientY - d.y) / scale, nw, nh, ratio));
  };
  const endDrag = () => {
    drag.current = null;
  };

  // In a batch there is no one image to fill the pixel fields from: a blank side is left to each image.
  const setMode = (mode: ResizeChoice['mode']) => setResize({ ...resize, mode, w: many ? '' : String(size.w), h: many ? '' : String(size.h), driver: 'w' });
  const setLock = (lock: boolean) => setResize(many ? { ...resize, lock } : { ...resize, lock, w: String(wantedSize.w), h: String(wantedSize.h) });
  const widthText = resize.lock && resize.driver === 'h' ? (many ? '' : String(wantedSize.w)) : resize.w;
  const heightText = resize.lock && resize.driver === 'w' ? (many ? '' : String(wantedSize.h)) : resize.h;

  const fmt = RASTER_FORMATS.find((f) => f.value === format) ?? RASTER_FORMATS[0];
  const lossy = format !== 'image/png';
  const outName = `${file ? fileBaseName(file.name) : 'image'}-${size.w}x${size.h}.${fmt.ext}`;
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  const cropBox = { left: pct(crop.x, nw), top: pct(crop.y, nh), width: pct(crop.w, nw), height: pct(crop.h, nh) };

  return (
    <ToolPage id="image_resizer">
      <Panel title={many ? 'Images' : 'Crop'}>
        <div className="space-y-3">
          <FileDrop accept="image/*" label={many ? 'Add more images' : 'Choose images'} hint="PNG, JPEG, WebP, GIF, BMP, AVIF or SVG" maxSizeMB={25} file={file} onFile={(f) => add([f])} onFiles={add} onClear={clear} />
          {many && <Callout tone="info">Cropping is off while several images are loaded, because one crop box cannot suit images of different sizes. Each image is resized whole. To crop an image, load it on its own.</Callout>}
          {/* Hidden, not unmounted: the size observer below stays attached to the preview box. */}
          <div className={many ? 'hidden' : undefined}>
            <TwoPane>
              <PreviewBox height="h-80" style={CHECKERBOARD}>
                <div ref={boxRef} className="flex h-full w-full items-center justify-center">
                  {source && scale ? (
                    <div className="relative shrink-0 select-none" style={{ width: nw * scale, height: nh * scale }} onPointerMove={onDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
                      <canvas ref={previewRef} className="block h-full w-full" role="img" aria-label={`Source image, ${nw} by ${nh} pixels, with the crop area outlined`} />
                      {/* The dimming is clipped to the image; the handles below are not, so they stay whole at the edges. */}
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                        <div className="absolute" style={{ ...cropBox, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)' }} />
                      </div>
                      <div aria-hidden="true" onPointerDown={grab('move')} className="absolute touch-none border border-white" style={{ ...cropBox, cursor: 'move' }}>
                        {HANDLES.map((h) => (
                          <div
                            key={h.id}
                            onPointerDown={grab(h.id)}
                            className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
                            style={{ left: `${h.x}%`, top: `${h.y}%`, cursor: h.cursor }}
                          >
                            <span className="h-2.5 w-2.5 rounded-sm border border-black/70 bg-white" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <EmptyState>{file && busy ? 'Reading…' : 'The image appears here, with a crop box to drag'}</EmptyState>
                  )}
                </div>
              </PreviewBox>

              <div className="space-y-3">
                <Field label="Crop shape" hint="Drag the box or its handles, or type exact pixels below.">
                  <Segmented label="Crop shape" value={aspect} onChange={changeAspect} options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))} />
                </Field>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                  <PixelField id="ir-x" label="Left (px)" value={crop.x} max={nw} disabled={!source} onCommit={(n) => setCrop(editRect(crop, 'x', n, nw, nh, ratio))} />
                  <PixelField id="ir-y" label="Top (px)" value={crop.y} max={nh} disabled={!source} onCommit={(n) => setCrop(editRect(crop, 'y', n, nw, nh, ratio))} />
                  <PixelField id="ir-cw" label="Width (px)" value={crop.w} max={nw} disabled={!source} onCommit={(n) => setCrop(editRect(crop, 'w', n, nw, nh, ratio))} />
                  <PixelField id="ir-ch" label="Height (px)" value={crop.h} max={nh} disabled={!source} onCommit={(n) => setCrop(editRect(crop, 'h', n, nw, nh, ratio))} />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" onClick={resetCrop} disabled={!source || (crop.w === nw && crop.h === nh)}>
                    Reset crop
                  </Button>
                  <span className="font-mono text-xs text-muted">{source ? `Source ${nw}×${nh} · ${formatSize(source.file.size)}` : 'No image yet'}</span>
                </div>
              </div>
            </TwoPane>
          </div>
        </div>
      </Panel>

      <Panel title="Resize and download">
        <TwoPane>
          <div className="space-y-3">
            <Field label="Resize by">
              <Segmented
                label="Resize by"
                value={resize.mode}
                onChange={setMode}
                options={[
                  { value: 'pct', label: 'Percentage' },
                  { value: 'px', label: 'Pixels' },
                ]}
              />
            </Field>
            {resize.mode === 'pct' ? (
              <Field label="Scale (%)" htmlFor="ir-pct" hint={many ? 'Of each image. 100 keeps every pixel.' : 'Of the cropped area. 100 keeps every pixel.'}>
                <RangeInput id="ir-pct" label="Scale" min={1} max={400} value={resize.pct} onChange={(v) => setResize({ ...resize, pct: v })} />
              </Field>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Width (px)" htmlFor="ir-w">
                    <Input id="ir-w" type="number" min={1} max={MAX_SIDE} step={1} inputMode="numeric" value={widthText} placeholder={many ? 'auto' : undefined} disabled={!source && !many} onChange={(e) => setResize({ ...resize, w: e.target.value, driver: 'w' })} onBlur={() => !many && setResize({ ...resize, w: String(wantedSize.w) })} />
                  </Field>
                  <Field label="Height (px)" htmlFor="ir-h">
                    <Input id="ir-h" type="number" min={1} max={MAX_SIDE} step={1} inputMode="numeric" value={heightText} placeholder={many ? 'auto' : undefined} disabled={!source && !many} onChange={(e) => setResize({ ...resize, h: e.target.value, driver: 'h' })} onBlur={() => !many && setResize({ ...resize, h: String(wantedSize.h) })} />
                  </Field>
                </div>
                <Checkbox label="Lock aspect ratio" checked={resize.lock} onChange={(e) => setLock(e.target.checked)} />
                {many && <p className="text-xs text-muted">{resize.lock ? 'The side you type sets the size of every image, and each keeps its own shape. A blank side follows the image.' : 'With the lock off, every image is stretched to the typed width and height. A blank side keeps the image\'s own.'}</p>}
              </div>
            )}
            <Field label="Output format" hint={format === 'image/jpeg' ? 'No transparency; transparent areas become white.' : 'Keeps transparency.'}>
              <Segmented label="Output format" value={format} onChange={setFormat} options={RASTER_FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
            </Field>
            {lossy && (
              <Field label={`Quality · ${Math.round(quality * 100)}%`} htmlFor="ir-quality" hint="Lower is smaller.">
                <RangeInput id="ir-quality" label="Quality" min={0.1} max={1} step={0.05} value={quality} onChange={setQuality} />
              </Field>
            )}
          </div>

          {many ? (
            <ImageBatchList batch={batch} verb="Resizing" zipName="resized-images.zip" />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Output" value={source ? `${size.w}×${size.h}` : '—'} />
                <Stat label="Output size" value={shown && !pending ? formatSize(shown.blob.size) : '—'} />
              </div>
              <PreviewBox style={CHECKERBOARD}>
                {shown ? (
                  <img src={shown.url} alt={`Result, ${shown.width} by ${shown.height} pixels`} width={shown.width} height={shown.height} className="h-auto max-h-full w-auto max-w-full object-contain" />
                ) : (
                  <EmptyState>{source && pending ? 'Working…' : 'The result appears here'}</EmptyState>
                )}
              </PreviewBox>
              <DownloadButton content={shown?.blob ?? ''} fileName={outName} mime={format} variant="primary" size="md" loading={Boolean(source) && pending} label={shown ? `Download ${outName}` : 'Download'} />
            </div>
          )}
        </TwoPane>
        {source && size.capped && (
          <Callout tone="info" className="mt-4">
            {wantedSize.w}×{wantedSize.h} is too large to draw reliably. The output is limited to {MAX_SIDE.toLocaleString()} px per side and {(MAX_PIXELS / 1e6).toFixed(1)} megapixels, so it is scaled down to {size.w}×{size.h}.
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
