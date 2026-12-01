import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, PreviewBox, TwoPane, cn } from '../../ui';
import { formatPlain, positiveError, readNumber, tidy } from '../../utils/numberInput';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

const RATIO_PRESETS: [number, number][] = [
  [16, 9],
  [4, 3],
  [1, 1],
  [21, 9],
  [9, 16],
  [3, 2],
];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** 1920 × 1080 → [16, 9]. Decimal sides are scaled up to whole numbers first: 2.35 × 1 → [47, 20]. */
function simplifyRatio(width: number, height: number): [number, number] {
  if (!(width > 0) || !(height > 0)) throw new Error('Width and height must be greater than zero.');
  if (width > 1e9 || height > 1e9) throw new Error('Use values up to 1,000,000,000.');
  // Six decimal places is the limit, which keeps the scaled sides exact integers.
  const places = (n: number) => (String(Number(n.toFixed(6))).split('.')[1] ?? '').length;
  const scale = 10 ** Math.max(places(width), places(height));
  const a = Math.round(width * scale);
  const b = Math.round(height * scale);
  if (!a || !b) throw new Error('Use at most six decimal places.');
  const g = gcd(a, b);
  return [a / g, b / g];
}

/** Width divided by height, to four places: 16:9 → 1.7778. */
const ratioDecimal = (width: number, height: number) => Number((width / height).toFixed(4));

/** The side that keeps `width:height` when the other side is `known`. */
function otherSide(width: number, height: number, known: number, knownSide: 'width' | 'height'): number {
  if (!(width > 0) || !(height > 0) || !(known > 0)) throw new Error('Every side must be greater than zero.');
  return tidy(knownSide === 'width' ? (known * height) / width : (known * width) / height);
}

/** The largest box of this ratio inside maxW × maxH, in whole pixels (never thinner than 1). */
function fitBox(width: number, height: number, maxW: number, maxH: number): [number, number] {
  const scale = Math.min(maxW / width, maxH / height);
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/* ---- Page -------------------------------------------------------------- */

type Side = 'width' | 'height';

export default function AspectRatioCalculator() {
  const [width, setWidth] = useState('1920');
  const [height, setHeight] = useState('1080');
  // Scaling: the side typed in last is the source, the other one is worked out.
  const [scaled, setScaled] = useState<{ side: Side; text: string }>({ side: 'width', text: '1280' });

  const wRead = readNumber(width);
  const hRead = readNumber(height);
  let wError = positiveError(wRead, 'Width');
  const hError = positiveError(hRead, 'Height');

  let ratio: [number, number] | null = null;
  if (wRead.n !== null && hRead.n !== null && !wError && !hError) {
    try {
      ratio = simplifyRatio(wRead.n, hRead.n);
    } catch (e) {
      wError = (e as Error).message;
    }
  }
  const w = ratio ? (wRead.n as number) : null;
  const h = ratio ? (hRead.n as number) : null;

  const rows =
    ratio && w && h
      ? [
          { label: 'Ratio', value: `${ratio[0]}:${ratio[1]}` },
          { label: 'Decimal', value: `${ratioDecimal(w, h)}:1`, copy: String(ratioDecimal(w, h)) },
          { label: 'CSS', value: `aspect-ratio: ${ratio[0]} / ${ratio[1]};` },
          { label: 'Orientation', value: w === h ? 'Square' : w > h ? 'Landscape' : 'Portrait', mono: false },
        ]
      : [];

  const scaledRead = readNumber(scaled.text);
  const scaledError = positiveError(scaledRead, scaled.side === 'width' ? 'Width' : 'Height');
  const other = w && h && scaledRead.n !== null && !scaledError ? otherSide(w, h, scaledRead.n, scaled.side) : null;
  const scaledText = (side: Side) => (side === scaled.side ? scaled.text : other !== null ? formatPlain(Number(other.toFixed(2))) : '');

  const box = w && h ? fitBox(w, h, 240, 144) : null;
  const sameRatio = (p: [number, number]) => {
    const [a, b] = simplifyRatio(p[0], p[1]);
    return ratio !== null && ratio[0] === a && ratio[1] === b;
  };

  const scaleField = (side: Side, label: string) => (
    <Field label={label} htmlFor={`ar-scaled-${side}`} error={side === scaled.side ? scaledError || undefined : undefined}>
      <Input
        id={`ar-scaled-${side}`}
        inputMode="decimal"
        value={scaledText(side)}
        onChange={(e) => setScaled({ side, text: e.target.value })}
        placeholder={side === 'width' ? '1280' : '720'}
        maxLength={16}
        autoComplete="off"
      />
    </Field>
  );

  return (
    <ToolPage id="aspect_ratio">
      <Panel
        title="Simplify"
        actions={
          <ClearButton
            onClick={() => {
              setWidth('');
              setHeight('');
              setScaled({ side: 'width', text: '' });
            }}
            disabled={!width && !height && !scaled.text}
          />
        }
      >
        <TwoPane>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Width" htmlFor="ar-width" error={wError || undefined}>
                <Input id="ar-width" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} placeholder="1920" maxLength={16} autoComplete="off" autoFocus />
              </Field>
              <Field label="Height" htmlFor="ar-height" error={hError || undefined}>
                <Input id="ar-height" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="1080" maxLength={16} autoComplete="off" />
              </Field>
            </div>
            <Field label="Presets" hint="A preset replaces the width and height.">
              <div className="flex flex-wrap gap-2">
                {RATIO_PRESETS.map((p) => {
                  const active = sameRatio(p);
                  return (
                    <button
                      key={p.join(':')}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setWidth(String(p[0]));
                        setHeight(String(p[1]));
                      }}
                      className={cn(
                        'rounded-md border bg-panel px-3 py-1.5 font-mono text-xs transition-colors duration-150 hover:border-control hover:text-ink',
                        active ? 'border-primary text-ink' : 'border-line text-muted'
                      )}
                    >
                      {p.join(':')}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>

          <div className="space-y-3">
            <PreviewBox height="h-44" role="img" aria-label={ratio ? `A box in the ratio ${ratio[0]} to ${ratio[1]}` : 'Ratio preview'}>
              {box && ratio ? (
                <div
                  className="flex items-center justify-center overflow-hidden rounded-sm border border-primary bg-panel font-mono text-xs text-muted"
                  style={{ width: box[0], height: box[1] }}
                >
                  {box[0] >= 48 && box[1] >= 20 ? `${ratio[0]}:${ratio[1]}` : ''}
                </div>
              ) : (
                <span className="text-sm text-muted">Enter a width and height</span>
              )}
            </PreviewBox>
            <Output label="Ratio" copyText={rows.map((r) => `${r.label}: ${r.value}`).join('\n')}>
              <div className="flex min-h-[10.25rem] flex-col justify-center">
                {rows.length > 0 ? <KeyValueList items={rows} /> : <EmptyState>{wError || hError ? 'Fix the sides to see the ratio' : 'Enter a width and height'}</EmptyState>}
              </div>
            </Output>
          </div>
        </TwoPane>
      </Panel>

      <Panel title={ratio ? `Scale at ${ratio[0]}:${ratio[1]}` : 'Scale'}>
        <div className="grid gap-4 sm:grid-cols-2">
          {scaleField('width', 'New width')}
          {scaleField('height', 'New height')}
        </div>
        <p className="mt-3 text-xs text-muted">Type either side and the other follows the ratio above, rounded to two decimal places.</p>
      </Panel>
    </ToolPage>
  );
}
