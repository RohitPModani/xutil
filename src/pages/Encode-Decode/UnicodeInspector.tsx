import { Fragment, useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, EmptyState, Field, Output, Panel, Stat, TextArea } from '../../ui';
import { inspect, parseCodePoints, type CodePointInfo, type Inspection } from '../../utils/unicodeInspect';

/* ---- Logic (pure; the rest is in src/utils/unicodeInspect.ts, checked by scripts/check-inspectors.mjs) */

const MAX_CHARS = 200_000;
const MAX_ROWS = 500;

const COLUMNS: { label: string; value: (p: CodePointInfo) => string }[] = [
  { label: 'Code point', value: (p) => p.code },
  { label: 'Decimal', value: (p) => String(p.cp) },
  { label: 'UTF-8', value: (p) => p.utf8 },
  { label: 'UTF-16', value: (p) => p.utf16 },
  { label: 'HTML', value: (p) => p.html },
  { label: 'JavaScript', value: (p) => p.js },
  { label: 'CSS', value: (p) => p.css },
  { label: 'Category', value: (p) => p.category },
  { label: 'Script', value: (p) => p.script },
  { label: 'Block', value: (p) => p.block },
];

/** The table as tab-separated text, one line per code point. */
const toTsv = (result: Inspection) =>
  [
    ['Character', ...COLUMNS.map((c) => c.label)].join('\t'),
    // Control characters would break the rows apart, so they are left out of the first column.
    ...result.clusters.flatMap((c) => c.points.map((p) => [/\p{Cc}/u.test(p.char) ? '' : p.char, ...COLUMNS.map((col) => col.value(p))].join('\t'))),
  ].join('\n');

function analyse(input: string, notation: boolean): { result: Inspection | null; decoded: string | null; error: string } {
  if (!input) return { result: null, decoded: null, error: '' };
  if (input.length > MAX_CHARS) return { result: null, decoded: null, error: `That is ${input.length.toLocaleString()} characters. Paste ${MAX_CHARS.toLocaleString()} or fewer.` };
  try {
    const decoded = notation ? parseCodePoints(input) : null;
    return { result: inspect(decoded ?? input, MAX_ROWS), decoded, error: '' };
  } catch (e) {
    return { result: null, decoded: null, error: (e as Error).message };
  }
}

/* ---- Page --------------------------------------------------------------- */

const TH = 'sticky top-0 whitespace-nowrap bg-surface px-3 py-2 font-medium';
const TD = 'whitespace-nowrap px-3 py-1.5 align-top font-mono text-[13px] text-ink';
const hasSegmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl;

export default function UnicodeInspector() {
  const [input, setInput] = useState('');
  const [notation, setNotation] = useState(true);
  const deferred = useDeferredValue(input);

  const { result, decoded, error } = useMemo(() => analyse(deferred, notation), [deferred, notation]);
  const totals = result?.totals;
  const stat = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString());

  return (
    <ToolPage id="unicode_inspector">
      <Panel title="Inspect" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <Field label="Text or code points" htmlFor="unicode-input" error={error || undefined}>
          <TextArea
            id="unicode-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            sample={'e\u0301 caf\u00E9 \u{1F469}\u200D\u{1F4BB} \u0430dmin'}
            placeholder={'Type or paste text, or code points such as U+1F600 or \\u{1F600}'}
            rows={4}
            autoFocus
            autoSize={input.length < 20_000}
          />
        </Field>
        <Checkbox className="mt-3" label={'Read U+1F600 and \\u{1F600} notation as code points'} checked={notation} onChange={(e) => setNotation(e.target.checked)} />
        {decoded !== null && (
          <Callout className="mt-3">
            Read as code point notation: <span className="font-mono">{decoded}</span>
          </Callout>
        )}
        {!hasSegmenter && <Callout className="mt-3">This browser has no Intl.Segmenter, so characters are not grouped into grapheme clusters: each code point is listed on its own.</Callout>}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Graphemes" value={stat(totals?.graphemes)} />
          <Stat label="Code points" value={stat(totals?.codePoints)} />
          <Stat label="UTF-16 units" value={stat(totals?.utf16)} />
          <Stat label="UTF-8 bytes" value={stat(totals?.utf8)} />
        </div>

        <Output className="mt-4" label="Characters" copyText={result ? toTsv(result) : ''}>
          {result && result.clusters.length > 0 ? (
            <div className="thin-scroll max-h-[36rem] overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th scope="col" className={TH}>Character</th>
                    {COLUMNS.map((c) => (
                      <th key={c.label} scope="col" className={TH}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="border-t border-line">
                  {result.clusters.map((cluster, i) => (
                    <Fragment key={i}>
                      {cluster.points.map((p, j) => (
                        <tr key={j} className={j === 0 ? 'border-t border-line' : undefined}>
                          {j === 0 && (
                            <th scope="rowgroup" rowSpan={cluster.points.length} className="whitespace-pre px-3 py-1.5 text-left align-top text-xl font-normal text-ink">
                              {cluster.text}
                            </th>
                          )}
                          {COLUMNS.map((c, k) => (
                            <td key={c.label} className={k < 7 ? TD : 'whitespace-nowrap px-3 py-1.5 align-top text-[13px] text-ink'}>{c.value(p)}</td>
                          ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>Each character is listed here with its code point, encodings and properties</EmptyState>
          )}
        </Output>
        <p className="mt-1.5 min-h-4 text-xs text-muted" aria-live="polite">
          {result && totals && result.shown < totals.codePoints
            ? `The first ${result.shown.toLocaleString()} of ${totals.codePoints.toLocaleString()} code points are listed. The totals above cover all of the text.`
            : 'A character made of several code points, such as an emoji joined by zero width joiners, spans several rows.'}
        </p>
      </Panel>
    </ToolPage>
  );
}
