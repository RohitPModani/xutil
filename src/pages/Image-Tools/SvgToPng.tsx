import { useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import useDebounce from '../../hooks/useDebounce';
import { Callout, Checkbox, ClearButton, ColorInput, DownloadButton, EmptyState, Field, FileDrop, formatSize, Input, Panel, PreviewBox, RangeInput, Segmented, Stat, TextArea, TwoPane } from '../../ui';
import { canvasBlob, CHECKERBOARD, newCanvas, RASTER_FORMATS, type RasterFormat } from '../../utils/canvas';
import { isHex } from '../../utils/color';
import { getErrorMessage } from '../../utils/errors';
import { capSize, MAX_PIXELS, MAX_SIDE, outputSize, svgLength, svgSize, type Size } from '../../utils/media';
import { fileBaseName } from '../../utils/text';

const SVG_NS = 'http://www.w3.org/2000/svg';

type Scale = '1' | '2' | '3' | '4' | 'custom';
const SCALES: { value: Scale; label: string }[] = [
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: '4', label: '4×' },
  { value: 'custom', label: 'Custom' },
];

interface Parsed {
  /** The markup, with the SVG namespace added if it was missing. */
  markup: string;
  /** The size the drawing has at 1×. */
  natural: Size;
  /** True when the SVG has neither a viewBox nor a usable width and height. */
  unsized: boolean;
}

/** Checks that the text is an SVG document and works out its own size. */
function readSvg(text: string): Parsed {
  const parse = (s: string) => new DOMParser().parseFromString(s, 'image/svg+xml');
  let markup = text.trim();
  let doc = parse(markup);
  const invalid = () => doc.getElementsByTagName('parsererror').length > 0 || doc.documentElement.localName !== 'svg';
  if (invalid()) throw new Error('That is not valid SVG. It has to be well-formed XML with <svg> as the outer element.');
  if (doc.documentElement.namespaceURI !== SVG_NS) {
    // Inline SVG copied out of HTML often has no xmlns, and an <img> will not draw it without one.
    markup = markup.replace(/<svg(?=[\s>/])/, `<svg xmlns="${SVG_NS}"`);
    doc = parse(markup);
    if (invalid() || doc.documentElement.namespaceURI !== SVG_NS) throw new Error('That SVG uses a namespace this tool cannot read. Its root element should be <svg xmlns="http://www.w3.org/2000/svg">.');
  }
  const root = doc.documentElement;
  const width = root.getAttribute('width');
  const height = root.getAttribute('height');
  const viewBox = root.getAttribute('viewBox');
  return { markup, natural: svgSize({ width, height, viewBox }), unsized: !viewBox && !(svgLength(width) && svgLength(height)) };
}

/** Draws the SVG at exactly `width` by `height` through an <img> and a canvas. */
async function renderSvg(parsed: Parsed, width: number, height: number, format: RasterFormat, quality: number, background: string | null) {
  const doc = new DOMParser().parseFromString(parsed.markup, 'image/svg+xml');
  const root = doc.documentElement;
  // Without a viewBox the drawing would be cut off or left small instead of scaled.
  if (!root.getAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${parsed.natural.w} ${parsed.natural.h}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error('The browser could not render this SVG. Check it for unclosed shapes, unknown entities or broken references.');
    }
    const { canvas, ctx } = newCanvas(width, height);
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    return await canvasBlob(canvas, format, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Result {
  parsed: Parsed;
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

export default function SvgToPng() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [scale, setScale] = useState<Scale>('1');
  const [custom, setCustom] = useState<{ w: string; h: string; lock: boolean; driver: 'w' | 'h' }>({ w: '', h: '', lock: true, driver: 'w' });
  const [format, setFormat] = useState<RasterFormat>('image/png');
  const [quality, setQuality] = useState(0.9);
  const [transparent, setTransparent] = useState(true);
  const [background, setBackground] = useState('#FFFFFF');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  // An error belongs to the SVG that caused it (null: the file could not be read at all).
  const [error, setError] = useState<{ svg: Parsed | null; message: string } | null>(null);

  // Parsing waits for a pause in typing; a large pasted file is parsed once, not per character.
  const source = useDebounce(text, 250);
  const parsed = useMemo<Parsed | { error: string } | null>(() => {
    if (!source.trim()) return null;
    try {
      return readSvg(source);
    } catch (e) {
      return { error: getErrorMessage(e, 'That is not valid SVG.') };
    }
  }, [source]);
  const svg = parsed && 'markup' in parsed ? parsed : null;

  const natural = svg?.natural ?? { w: 0, h: 0 };
  const wantedSize = svg ? outputSize(natural.w, natural.h, { ...custom, mode: scale === 'custom' ? 'px' : 'pct', pct: Number(scale) * 100 }) : { w: 0, h: 0 };
  const size = svg ? capSize(wantedSize.w, wantedSize.h) : { w: 0, h: 0, capped: false };
  const opaque = format === 'image/jpeg' || !transparent;
  const bg = opaque ? (isHex(background) ? background : '#FFFFFF') : null;
  const wanted = useMemo(() => ({ svg, width: size.w, height: size.h, format, quality, bg }), [svg, size.w, size.h, format, quality, bg]);
  const opts = useDebounce(wanted, 200);

  useEffect(() => {
    if (!opts.svg) return;
    const { svg, width, height, format, quality, bg } = opts;
    let live = true;
    setBusy(true);
    renderSvg(svg, width, height, format, quality, bg)
      .then((blob) => {
        if (!live) return;
        setResult({ parsed: svg, blob, url: URL.createObjectURL(blob), width, height });
        setError(null);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setResult(null);
        setError({ svg, message: getErrorMessage(e, 'Could not convert the SVG.') });
      })
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [opts]);
  useEffect(() => () => URL.revokeObjectURL(result?.url ?? ''), [result]);

  const chooseFile = (f: File) => {
    setFile(f);
    f.text().then(setText, () => setError({ svg: null, message: 'That file could not be read.' }));
  };
  const clear = () => {
    setFile(null);
    setText('');
    setError(null);
  };

  // A result is only shown for the SVG it was drawn from.
  const shown = result && result.parsed === svg ? result : null;
  const pending = text !== source || wanted !== opts || busy;
  const problem = parsed && 'error' in parsed ? parsed.error : error && error.svg === svg ? error.message : '';

  const widthText = custom.lock && custom.driver === 'h' ? String(wantedSize.w) : custom.w;
  const heightText = custom.lock && custom.driver === 'w' ? String(wantedSize.h) : custom.h;
  const changeScale = (s: Scale) => {
    // Custom starts from whatever size is showing, so switching does not jump.
    if (s === 'custom' && svg) setCustom({ ...custom, w: String(size.w), h: String(size.h), driver: 'w' });
    setScale(s);
  };

  const fmt = RASTER_FORMATS.find((f) => f.value === format) ?? RASTER_FORMATS[0];
  const outName = `${file ? fileBaseName(file.name) : 'image'}${svg ? `-${size.w}x${size.h}` : ''}.${fmt.ext}`;
  const naturalText = svg ? `${Number(natural.w.toFixed(2))}×${Number(natural.h.toFixed(2))}` : '—';

  return (
    <ToolPage id="svg_png">
      <Panel title="Convert">
        <TwoPane>
          <div className="space-y-3">
            <FileDrop accept=".svg,image/svg+xml" label="Choose an SVG" hint="an .svg file" maxSizeMB={5} file={file} onFile={chooseFile} onClear={clear} />
            <Field label="SVG markup" htmlFor="sp-text" actions={<ClearButton onClick={clear} disabled={!text} />}>
              <TextArea
                id="sp-text"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFile(null);
                }}
                rows={8}
                autoSize={false}
                placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">…</svg>'}
              />
            </Field>
            <Field label="Size" hint={svg ? (svg.unsized ? 'This SVG declares no size, so the browser default of 300×150 px is used as 1×.' : `1× is ${naturalText} px.`) : 'Multiples of the size the SVG declares, or exact pixels.'}>
              <Segmented label="Size" value={scale} onChange={changeScale} options={SCALES} />
            </Field>
            {scale === 'custom' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Width (px)" htmlFor="sp-w">
                    <Input id="sp-w" type="number" min={1} max={MAX_SIDE} step={1} inputMode="numeric" value={widthText} onChange={(e) => setCustom({ ...custom, w: e.target.value, driver: 'w' })} onBlur={() => svg && setCustom({ ...custom, w: String(wantedSize.w) })} />
                  </Field>
                  <Field label="Height (px)" htmlFor="sp-h">
                    <Input id="sp-h" type="number" min={1} max={MAX_SIDE} step={1} inputMode="numeric" value={heightText} onChange={(e) => setCustom({ ...custom, h: e.target.value, driver: 'h' })} onBlur={() => svg && setCustom({ ...custom, h: String(wantedSize.h) })} />
                  </Field>
                </div>
                <Checkbox label="Lock aspect ratio" checked={custom.lock} onChange={(e) => setCustom({ ...custom, lock: e.target.checked, ...(svg ? { w: String(wantedSize.w), h: String(wantedSize.h) } : {}) })} />
              </div>
            )}
            <Field label="Output format">
              <Segmented label="Output format" value={format} onChange={setFormat} options={RASTER_FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
            </Field>
            {format !== 'image/png' && (
              <Field label={`Quality · ${Math.round(quality * 100)}%`} htmlFor="sp-quality" hint="Lower is smaller.">
                <RangeInput id="sp-quality" label="Quality" min={0.1} max={1} step={0.05} value={quality} onChange={setQuality} />
              </Field>
            )}
            <Checkbox label="Transparent background" checked={!opaque} disabled={format === 'image/jpeg'} onChange={(e) => setTransparent(e.target.checked)} />
            {opaque && (
              <Field label="Background" htmlFor="sp-bg" hint={format === 'image/jpeg' ? 'JPEG has no transparency, so empty areas take this colour.' : 'Fills the areas the drawing leaves empty.'}>
                <ColorInput id="sp-bg" label="Background" value={background} onChange={setBackground} />
              </Field>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="SVG size" value={naturalText} />
              <Stat label="Output" value={svg ? `${size.w}×${size.h}` : '—'} />
              <Stat label="File size" value={shown && !pending ? formatSize(shown.blob.size) : '—'} />
            </div>
            <PreviewBox height="h-72" style={CHECKERBOARD}>
              {shown ? (
                <img src={shown.url} alt={`Converted image, ${shown.width} by ${shown.height} pixels`} width={shown.width} height={shown.height} className="h-auto max-h-full w-auto max-w-full object-contain" />
              ) : (
                <EmptyState>{svg && pending ? 'Converting…' : 'The converted image appears here'}</EmptyState>
              )}
            </PreviewBox>
            <DownloadButton content={shown?.blob ?? ''} fileName={outName} mime={format} variant="primary" size="md" loading={Boolean(svg) && pending} label={shown ? `Download ${outName}` : 'Download'} />
          </div>
        </TwoPane>
        {svg && size.capped && (
          <Callout tone="info" className="mt-4">
            {wantedSize.w}×{wantedSize.h} is too large to draw reliably. The output is limited to {MAX_SIDE.toLocaleString()} px per side and {(MAX_PIXELS / 1e6).toFixed(1)} megapixels, so it is scaled down to {size.w}×{size.h}.
          </Callout>
        )}
        {problem && (
          <Callout tone="error" className="mt-4">
            {problem}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
