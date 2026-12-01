import { useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, CopyButton, EmptyState, Field, FileDrop, Output, Panel, PreviewBox, RangeInput, TwoPane } from '../../ui';
import { decodeImage, newCanvas } from '../../utils/canvas';
import { rgbToHex, rgbToHsl } from '../../utils/color';
import { getErrorMessage } from '../../utils/errors';
import { quantise } from '../../utils/media';

/** The image is sampled at this longest side: at most 40,000 pixels, whatever the original size. */
const SAMPLE_SIDE = 200;

/** A small copy of the image's pixels, which is all the palette needs. */
async function samplePixels(file: File) {
  const bitmap = await decodeImage(file);
  try {
    const k = Math.min(1, SAMPLE_SIDE / Math.max(bitmap.width, bitmap.height));
    const { canvas, ctx } = newCanvas(Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)));
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } finally {
    bitmap.close();
  }
}

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

export default function ColorPaletteExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [pixels, setPixels] = useState<Uint8ClampedArray | null>(null);
  const [count, setCount] = useState(6);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // A new file clears the last palette before anything is read.
    setPixels(null);
    setError('');
    setPreview('');
    if (!file) return;
    let live = true;
    const url = URL.createObjectURL(file);
    setPreview(url);
    setBusy(true);
    samplePixels(file)
      .then((data) => live && setPixels(data))
      .catch((e: unknown) => live && setError(getErrorMessage(e, 'Could not read the image.')))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const palette = useMemo(
    () =>
      (pixels ? quantise(pixels, count) : []).map((s) => {
        const hsl = rgbToHsl(s.r, s.g, s.b);
        return { ...s, hex: rgbToHex(s.r, s.g, s.b), rgb: `rgb(${s.r}, ${s.g}, ${s.b})`, hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`, hslParts: [hsl.h, hsl.s, hsl.l] };
      }),
    [pixels, count]
  );

  const css = palette.length ? `:root {\n${palette.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}` : '';
  const json = palette.length ? JSON.stringify(palette.map((c) => ({ hex: c.hex, rgb: [c.r, c.g, c.b], hsl: c.hslParts, share: Number(c.share.toFixed(4)) })), null, 2) : '';
  const transparentOnly = pixels !== null && palette.length === 0;

  return (
    <ToolPage id="color_palette">
      <Panel title="Extract">
        <TwoPane>
          <div className="space-y-3">
            <FileDrop accept="image/*" label="Choose an image" hint="PNG, JPEG, WebP, GIF, BMP, AVIF or SVG" maxSizeMB={25} file={file} onFile={setFile} onClear={() => setFile(null)} />
            <Field label="Colours" htmlFor="cpx-count" hint="3 to 12. Fewer are returned if the image has fewer distinct colours.">
              <RangeInput id="cpx-count" label="Colours" min={3} max={12} value={count} onChange={setCount} />
            </Field>
            <PreviewBox>{preview && !error ? <img src={preview} alt={`Source image ${file?.name ?? ''}`} className="max-h-full max-w-full object-contain" /> : <EmptyState>The image appears here</EmptyState>}</PreviewBox>
          </div>

          <div className="min-w-0 space-y-3">
            <div
              className="flex h-10 w-full overflow-hidden rounded-md border border-line bg-surface"
              role="img"
              aria-label={palette.length ? `Palette, widest first: ${palette.map((c) => c.hex).join(', ')}` : 'No palette yet'}
            >
              {palette.map((c, i) => (
                <div key={i} style={{ backgroundColor: c.hex, flexGrow: c.share, flexBasis: 0, minWidth: 4 }} />
              ))}
            </div>
            <div className="rounded-md border border-line bg-surface">
              {palette.length ? (
                <ul className="divide-y divide-line">
                  {palette.map((c, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-1.5">
                      <span className="h-8 w-8 shrink-0 rounded border border-line" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                      <span className="w-14 shrink-0 text-right font-mono text-[13px] tabular-nums text-muted" title="Share of the image">
                        {percent.format(c.share)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-wrap gap-x-1">
                        <CopyButton text={c.hex} label={c.hex} title={`Copy ${c.hex}`} className="font-mono" />
                        <CopyButton text={c.rgb} label={c.rgb} title={`Copy ${c.rgb}`} className="font-mono" />
                        <CopyButton text={c.hsl} label={c.hsl} title={`Copy ${c.hsl}`} className="font-mono" />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState>{busy ? 'Reading…' : transparentOnly ? 'This image is fully transparent, so it has no colours to report.' : 'The dominant colours appear here, each with its share of the image'}</EmptyState>
              )}
            </div>
          </div>
        </TwoPane>
        {error && (
          <Callout tone="error" className="mt-4">
            {error}
          </Callout>
        )}
      </Panel>

      <Panel title="Export">
        <TwoPane>
          <Output label="CSS custom properties" value={css} rows={8} wrap={false} placeholder="The palette as CSS variables appears here" fileName="palette.css" mime="text/css" />
          <Output label="JSON" value={json} rows={8} wrap={false} placeholder="The palette as JSON appears here" fileName="palette.json" mime="application/json" />
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
