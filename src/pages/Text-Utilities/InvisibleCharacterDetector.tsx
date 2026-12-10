import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, EmptyState, Field, Output, Panel, Segmented, Stat, TextArea, Toolbar, cn } from '../../ui';
import { clean, codeOf, describe, reveal, revealedText, scan, type CleanOptions, type Hit, type Kind } from '../../utils/invisibleChars';

/** Longer text is not scanned: one object is kept per character found. */
const MAX_LENGTH = 2_000_000;

const KINDS: Record<Kind, string> = {
  'zero-width': 'Zero-width or formatting',
  space: 'Space',
  bidi: 'Text direction',
  tag: 'Tag',
  variation: 'Variation selector',
  control: 'Control',
  whitespace: 'Whitespace',
};

const SPACES: { value: CleanOptions['spaces']; label: string }[] = [
  { value: 'replace', label: 'Replace with a normal space' },
  { value: 'remove', label: 'Remove' },
];

const TH = 'px-3 py-2 font-medium';
const NO_HITS: Hit[] = [];

function Marker({ hit }: { hit: Hit }) {
  const info = describe(hit.cp);
  if (!info) return null;
  return (
    <span
      title={`${codeOf(hit.cp)} ${info.name}`}
      className={cn(
        'mx-px inline-block rounded border px-1 align-baseline font-mono text-[11px] leading-4',
        info.kind === 'bidi' || info.kind === 'tag' ? 'border-danger/60 text-danger' : 'border-control/70 text-muted'
      )}
    >
      {info.label}
    </span>
  );
}

export default function InvisibleCharacterDetector() {
  const [text, setText] = useState('');
  const [tabs, setTabs] = useState(false);
  const [lineEndings, setLineEndings] = useState(false);
  const [includeOrdinary, setIncludeOrdinary] = useState(false);
  const [spaces, setSpaces] = useState<CleanOptions['spaces']>('replace');
  const deferred = useDeferredValue(text);
  const tooLong = deferred.length > MAX_LENGTH;

  const result = useMemo(() => (deferred && !tooLong ? scan(deferred, { tabs, lineEndings }) : null), [deferred, tooLong, tabs, lineEndings]);
  const hits = result?.hits ?? NO_HITS;
  const view = useMemo(() => reveal(tooLong ? '' : deferred, hits, includeOrdinary), [deferred, tooLong, hits, includeOrdinary]);
  const cleaned = useMemo(
    () => (result ? clean(deferred, hits, { spaces, keepOrdinary: !includeOrdinary }) : ''),
    [result, deferred, hits, spaces, includeOrdinary]
  );
  const suspect = result ? result.total - result.ordinary : 0;

  return (
    <ToolPage id="invisible_chars">
      <Panel title="Scan" actions={<ClearButton onClick={() => setText('')} disabled={!text} />}>
        <Field
          label="Text"
          htmlFor="invisible-input"
          error={tooLong ? `That is ${deferred.length.toLocaleString()} characters. The limit is ${MAX_LENGTH.toLocaleString()}; scan it in parts.` : undefined}
        >
          <TextArea
            id="invisible-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            sample={'pass\u200Bword\u00A0= "hunter2"\u202E # caf\u00E9\uFEFF'}
            placeholder="Paste text that behaves oddly: a string that will not match, code that will not compile, a username that looks the same but is not."
            rows={6}
            autoFocus
            autoSize={text.length < 200_000}
          />
        </Field>
        <Toolbar className="mt-3 gap-x-5">
          <Checkbox label="Show tabs" checked={tabs} onChange={(e) => setTabs(e.target.checked)} />
          <Checkbox label="Show line endings (CR, LF)" checked={lineEndings} onChange={(e) => setLineEndings(e.target.checked)} />
          <Checkbox
            label="Also mark and remove characters in ordinary use (emoji joiners, Persian ZWNJ)"
            checked={includeOrdinary}
            onChange={(e) => setIncludeOrdinary(e.target.checked)}
          />
        </Toolbar>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:max-w-2xl">
          <Stat label="Flagged" value={suspect.toLocaleString()} />
          <Stat label="In ordinary use" value={(result?.ordinary ?? 0).toLocaleString()} />
          <Stat label="Different characters" value={(result?.findings.length ?? 0).toLocaleString()} />
        </div>
        <span className="sr-only" aria-live="polite">
          {result ? `${suspect} invisible characters flagged, ${result.ordinary} in ordinary use` : ''}
        </span>

        {result?.reorder && (
          <Callout tone="error" className="mt-4">
            This text contains bidirectional embedding, override or isolate controls (first at line {result.reorder.line}, column {result.reorder.col}). They
            make text display in a different order from the one it is stored in, which in source code can hide what a line really does. Remove them unless
            you put them there.
          </Callout>
        )}

        <Output className="mt-4" label="Revealed" copyText={revealedText(view.parts)}>
          <div className="thin-scroll h-56 overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-[13px] leading-relaxed text-ink">
            {view.parts.length === 0 ? (
              <span className="font-sans text-sm text-muted">Each invisible character is shown here as a labelled marker</span>
            ) : (
              view.parts.map((part, i) => (typeof part === 'string' ? part : <Marker key={i} hit={part} />))
            )}
          </div>
        </Output>
        {view.truncated && <p className="mt-1.5 text-xs text-muted">Only the start of the text is shown here. The table and the cleaned copy cover all of it.</p>}

        <div className="mt-4">
          <h3 className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Found</h3>
          <div className="thin-scroll max-h-96 overflow-auto rounded-md border border-line bg-surface">
            {!result || result.findings.length === 0 ? (
              <EmptyState>{result ? 'No invisible characters in this text.' : 'What is found is listed here by character.'}</EmptyState>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th scope="col" className={TH}>Character</th>
                    <th scope="col" className={TH}>Code point</th>
                    <th scope="col" className={`${TH} hidden sm:table-cell`}>Kind</th>
                    <th scope="col" className={`${TH} text-right`}>Count</th>
                    <th scope="col" className={`${TH} text-right`}>First at</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {result.findings.map((f) => (
                    <tr key={f.cp}>
                      <th scope="row" className="px-3 py-1.5 text-left align-top font-normal text-ink">
                        <span className="font-mono text-[13px] font-semibold">{f.label}</span>
                        <span className="ml-2 text-xs text-muted">{f.name}</span>
                        {f.ordinary > 0 && (
                          <div className="mt-0.5 text-xs text-muted">
                            {f.ordinary === f.count ? 'All' : f.ordinary.toLocaleString()} in ordinary use ({f.reason})
                          </div>
                        )}
                      </th>
                      <td className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-[13px] text-ink">{f.code}</td>
                      <td className="hidden px-3 py-1.5 align-top text-muted sm:table-cell">{KINDS[f.kind]}</td>
                      <td className="px-3 py-1.5 text-right align-top font-mono text-[13px] tabular-nums text-ink">{f.count.toLocaleString()}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right align-top font-mono text-[13px] tabular-nums text-ink">
                        {f.line.toLocaleString()}:{f.col.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted">Positions are line:column, counted in code points from 1.</p>
        </div>

        <Field className="mt-4" label="Unusual spaces in the cleaned copy" hint="Everything else that was found is removed. Tabs and line endings are never touched.">
          <Segmented label="Unusual spaces in the cleaned copy" value={spaces} onChange={setSpaces} options={SPACES} size="sm" />
        </Field>
        <Output className="mt-3" label="Cleaned" value={cleaned} rows={6} fileName="cleaned.txt" placeholder="The text without its invisible characters" />
      </Panel>
    </ToolPage>
  );
}
