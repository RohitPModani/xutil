import { useDeferredValue, useMemo, useState } from 'react';
import { optimize, type Config } from 'svgo/browser';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, EmptyState, Field, FileDrop, formatSize, Output, Panel, PreviewBox, RangeInput, Stat, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { useSourceText } from '../../hooks/useSourceText';

interface Options {
  multipass: boolean;
  precision: number;
  keepViewBox: boolean;
  removeDimensions: boolean;
  pretty: boolean;
}

/** SVGO's default preset, plus the two plugins the checkboxes control. */
function svgoConfig(o: Options): Config {
  return {
    multipass: o.multipass,
    floatPrecision: o.precision,
    plugins: [
      'preset-default',
      // removeDimensions swaps width and height for a viewBox, so the viewBox has to stay with it.
      ...(o.removeDimensions ? (['removeDimensions'] as const) : o.keepViewBox ? [] : (['removeViewBox'] as const)),
    ],
    js2svg: { pretty: o.pretty, indent: 2 },
  };
}

/** SVGO's parser reports a reason and a position; show those rather than its code frame. */
function describeError(e: unknown): string {
  const p = e as { reason?: string; line?: number; column?: number } | null;
  if (p?.reason && p.line) return `Line ${p.line}, column ${p.column}: ${p.reason}.`;
  return getErrorMessage(e, 'Could not optimise this SVG.');
}

/**
 * An SVG as an image URL. As an <img> it cannot run scripts or load anything
 * external. Inline SVG copied out of HTML has no namespace and would not
 * render on its own, so one is added for the preview only.
 */
function previewUrl(svg: string): string {
  const withNs = /<svg\b[^>]*\sxmlns\s*=/i.test(svg) ? svg : svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  try {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
  } catch {
    // A lone surrogate cannot be percent-encoded.
    return '';
  }
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

const CHECKER = { backgroundImage: 'repeating-conic-gradient(rgb(var(--line) / 0.5) 0 25%, transparent 0 50%)', backgroundSize: '16px 16px' };

export default function SvgOptimizer() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [multipass, setMultipass] = useState(true);
  const [precision, setPrecision] = useState(3);
  const [keepViewBox, setKeepViewBox] = useState(true);
  const [removeDimensions, setRemoveDimensions] = useState(false);
  const [pretty, setPretty] = useState(false);
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: '', error: '' };
    if (!/<svg[\s>]/i.test(deferred)) return { out: '', error: 'There is no <svg> element in this text.' };
    try {
      return { out: optimize(deferred, svgoConfig({ multipass, precision, keepViewBox, removeDimensions, pretty })).data, error: '' };
    } catch (e) {
      return { out: '', error: describeError(e) };
    }
  }, [deferred, multipass, precision, keepViewBox, removeDimensions, pretty]);

  const { out } = result;
  const before = bytes(deferred);
  const after = bytes(out);
  const saved = before - after;
  const beforeUrl = useMemo(() => (out ? previewUrl(deferred) : ''), [out, deferred]);
  const afterUrl = useMemo(() => (out ? previewUrl(out) : ''), [out]);

  return (
    <ToolPage id="svg_optimizer">
      <Panel
        title="Optimise"
        actions={
          <>
            <Checkbox label="Multipass" checked={multipass} onChange={(e) => setMultipass(e.target.checked)} className="px-2" />
            <Checkbox
              label="Keep viewBox"
              checked={keepViewBox || removeDimensions}
              disabled={removeDimensions}
              onChange={(e) => setKeepViewBox(e.target.checked)}
              className="px-2"
            />
            <Checkbox label="Remove width and height" checked={removeDimensions} onChange={(e) => setRemoveDimensions(e.target.checked)} className="px-2" />
            <Checkbox label="Prettify" checked={pretty} onChange={(e) => setPretty(e.target.checked)} className="px-2" />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field label="SVG" htmlFor="svg-input" error={result.error || undefined}>
            <TextArea
              id="svg-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">\n  <circle cx="12.000" cy="12.000" r="10.000" fill="#ff0000"/>\n</svg>'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".svg,image/svg+xml" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <div className="min-w-0">
            <Output label="Optimised SVG" value={out} rows={12} wrap={!pretty} fileName={`${fileBase || 'image'}.min.svg`} mime="image/svg+xml" />
            <Field label="Number precision" htmlFor="svg-precision" hint="Decimal places kept in coordinates and other numbers. Lower is smaller, and less exact." className="mt-3">
              <RangeInput id="svg-precision" label="Number precision" min={0} max={8} value={precision} onChange={setPrecision} />
            </Field>
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Before and after">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Original" value={out ? formatSize(before) : '—'} />
          <Stat label="Optimised" value={out ? formatSize(after) : '—'} />
          <Stat label="Saved" value={out && before ? `${((saved / before) * 100).toFixed(1)}%` : '—'} />
        </div>
        <TwoPane className="mt-3">
          <figure className="min-w-0">
            <figcaption className="mb-1.5 text-xs font-medium text-muted">Original</figcaption>
            <PreviewBox style={CHECKER}>
              {beforeUrl ? <img src={beforeUrl} alt="The original SVG, rendered" className="h-full w-full object-contain" /> : <EmptyState>The original appears here</EmptyState>}
            </PreviewBox>
          </figure>
          <figure className="min-w-0">
            <figcaption className="mb-1.5 text-xs font-medium text-muted">Optimised</figcaption>
            <PreviewBox style={CHECKER}>
              {afterUrl ? <img src={afterUrl} alt="The optimised SVG, rendered" className="h-full w-full object-contain" /> : <EmptyState>The optimised image appears here</EmptyState>}
            </PreviewBox>
          </figure>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
