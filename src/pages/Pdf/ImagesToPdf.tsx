import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import exifr from 'exifr';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, DownloadButton, EmptyState, Field, FileDrop, formatSize, IconButton, Panel, RangeInput, Segmented, Select, Stat, TwoPane } from '../../ui';
import { canvasBlob, decodeImage, newCanvas } from '../../utils/canvas';
import { getErrorMessage } from '../../utils/errors';
import { capSize, sniffImage, stripJpegMetadata } from '../../utils/media';
import { imagesToPdf, isPlainRotation, mmToPt, moveItem, type PageOrientation, type PageSizeName, type PdfImage } from '../../utils/pdf';

interface Item extends PdfImage {
  id: number;
  name: string;
  fileSize: number;
  /** Size as displayed, after any EXIF rotation. */
  width: number;
  height: number;
  /** A small JPEG data URL for the list; no object URL to keep track of. */
  thumb: string;
  converted: boolean;
}

const SIZES: { value: PageSizeName; label: string }[] = [
  { value: 'a4', label: 'A4 (210 × 297 mm)' },
  { value: 'letter', label: 'US Letter (8.5 × 11 in)' },
  { value: 'fit', label: 'Fit to image' },
];
const ORIENTATIONS: { value: PageOrientation; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
];
const THUMB_SIDE = 96;

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/**
 * Reads one image. A JPEG or PNG keeps its image data as it is (a turned
 * JPEG is rotated on the page, not re-encoded). Anything else, and the rare
 * mirrored JPEG, is redrawn on a canvas and stored as PNG, which PDF can hold.
 */
async function prepare(file: File): Promise<Omit<Item, 'id'>> {
  let bytes = new Uint8Array(await file.arrayBuffer());
  let kind = sniffImage(bytes);
  let orientation = kind === 'jpeg' ? ((await exifr.orientation(bytes).catch(() => undefined)) ?? 1) : 1;
  // Decoding also proves the file is an image the browser can read.
  const bitmap = await decodeImage(file);
  try {
    const converted = !kind || !isPlainRotation(orientation);
    if (converted) {
      const size = capSize(bitmap.width, bitmap.height);
      const { canvas, ctx } = newCanvas(size.w, size.h);
      ctx.drawImage(bitmap, 0, 0, size.w, size.h);
      bytes = new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer());
      kind = 'png';
      orientation = 1;
    }
    if (kind === 'jpeg') {
      // A JPEG goes into the PDF whole, so its EXIF (and any GPS position) is taken out first. The rotation is drawn instead.
      try {
        bytes = stripJpegMetadata(bytes);
      } catch {
        // An oddly built JPEG the browser could still decode: embed it as it is.
      }
    }
    const k = Math.min(1, THUMB_SIDE / Math.max(bitmap.width, bitmap.height));
    const { canvas, ctx } = newCanvas(Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { name: file.name, fileSize: file.size, bytes, kind: kind ?? 'png', orientation, width: bitmap.width, height: bitmap.height, thumb: canvas.toDataURL('image/jpeg', 0.7), converted };
  } finally {
    bitmap.close();
  }
}

export default function ImagesToPdf() {
  // ponytail: every image stays in memory until the PDF is made; add a total-size cap if large batches exhaust the tab.
  const [items, setItems] = useState<Item[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeName>('a4');
  const [orientation, setOrientation] = useState<PageOrientation>('auto');
  const [margin, setMargin] = useState(10);
  const [result, setResult] = useState<{ blob: Blob; pages: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [making, setMaking] = useState(false);
  const [problem, setProblem] = useState('');
  const [status, setStatus] = useState('');
  const nextId = useRef(1);
  // Bumped by every change to the list or the page options, so a PDF that finishes late is not shown for different ones.
  const version = useRef(0);

  /** Anything that changes the output goes through here: the PDF made before it is no longer offered. */
  const change = (apply: () => void, said = '') => {
    version.current++;
    apply();
    setResult(null);
    setStatus(said);
  };

  // One at a time, so images are listed in the order they were chosen.
  const addAll = async (files: File[]) => {
    for (const f of files) await add(f);
  };

  const add = async (file: File) => {
    setAdding(true);
    setProblem('');
    try {
      const item = await prepare(file);
      // Functional update: the list may have changed while this image was being read.
      change(() => setItems((list) => [...list, { ...item, id: nextId.current++ }]), `Added ${file.name}`);
    } catch (e) {
      setProblem(`${file.name}: ${getErrorMessage(e, 'That file could not be read as an image.')}`);
    } finally {
      setAdding(false);
    }
  };

  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    change(() => setItems(moveItem(items, index, to)), `${items[index].name} moved to position ${to + 1} of ${items.length}`);
  };

  const make = async () => {
    const mine = version.current;
    setMaking(true);
    setProblem('');
    try {
      const bytes = await imagesToPdf(items, pageSize, orientation, mmToPt(margin));
      if (mine === version.current) setResult({ blob: new Blob([bytes], { type: 'application/pdf' }), pages: items.length });
    } catch (e) {
      if (mine === version.current) setProblem(getErrorMessage(e, 'The PDF could not be made.'));
    } finally {
      setMaking(false);
    }
  };

  return (
    <ToolPage id="images_pdf">
      <Panel title="Images" actions={items.length > 0 && <Button size="sm" variant="ghost" onClick={() => change(() => setItems([]), 'List cleared')}>Remove all</Button>}>
        <TwoPane>
          <div className="min-w-0 space-y-3">
            <FileDrop accept="image/*" label="Add images" hint="JPEG, PNG, WebP, GIF, BMP or AVIF" maxSizeMB={25} file={null} onFile={add} onFiles={addAll} disabled={adding || making} />
            <div className="rounded-md border border-line bg-surface">
              {items.length ? (
                <ol className="divide-y divide-line">
                  {items.map((item, i) => (
                    <li key={item.id} className="flex items-center gap-2 px-3 py-1.5">
                      <span className="w-5 shrink-0 text-right font-mono text-xs tabular-nums text-muted">{i + 1}</span>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                        <img src={item.thumb} alt="" className="max-h-full max-w-full rounded-sm border border-line" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] text-ink" title={item.name}>
                          {item.name}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {item.width}×{item.height} · {formatSize(item.fileSize)} · {item.converted ? 'converted to PNG' : 'not re-encoded'}
                        </span>
                      </span>
                      {/* aria-disabled, not disabled: the button keeps focus when its row reaches the end of the list. */}
                      <IconButton label={`Move ${item.name} up`} size="sm" aria-disabled={i === 0} className="aria-disabled:opacity-40" onClick={() => move(i, -1)}>
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Move ${item.name} down`} size="sm" aria-disabled={i === items.length - 1} className="aria-disabled:opacity-40" onClick={() => move(i, 1)}>
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Remove ${item.name}`} size="sm" onClick={() => change(() => setItems(items.filter((x) => x.id !== item.id)), `Removed ${item.name}`)}>
                        <X className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState>{adding ? 'Reading…' : 'Added images are listed here, one page each, in this order'}</EmptyState>
              )}
            </div>
            <span className="sr-only" aria-live="polite">
              {status}
            </span>
          </div>

          <div className="space-y-3">
            <Field label="Page size" htmlFor="ip-size" hint={pageSize === 'fit' ? 'Each page is the size of its image at 72 pixels per inch, plus the margin.' : 'The image is scaled to fill the page inside the margin, never stretched.'}>
              <Select id="ip-size" value={pageSize} onChange={(e) => change(() => setPageSize(e.target.value as PageSizeName))}>
                {SIZES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Orientation" hint={pageSize === 'fit' ? 'Not used with Fit to image: the page always matches the image.' : 'Auto turns each page to suit its image.'}>
              <Segmented label="Orientation" value={orientation} onChange={(o) => change(() => setOrientation(o))} options={ORIENTATIONS} />
            </Field>
            <Field label="Margin (mm)" htmlFor="ip-margin">
              <RangeInput id="ip-margin" label="Margin" min={0} max={50} value={margin} onChange={(m) => change(() => setMargin(m))} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Pages" value={items.length} />
              <Stat label="PDF size" value={result ? formatSize(result.blob.size) : '—'} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={result ? 'secondary' : 'primary'} onClick={make} loading={making} disabled={items.length === 0 || adding}>
                Create PDF
              </Button>
              <DownloadButton content={result?.blob ?? ''} fileName="images.pdf" mime="application/pdf" variant="primary" size="md" label={result ? `Download images.pdf · ${plural(result.pages, 'page')}` : 'Download'} />
            </div>
          </div>
        </TwoPane>
        {problem && (
          <Callout tone="error" className="mt-4">
            {problem}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
