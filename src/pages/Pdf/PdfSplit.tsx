import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocument } from 'pdf-lib';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, DownloadButton, EmptyState, Field, FileDrop, formatSize, Input, Panel, Segmented, Stat, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { chunkPages, extractPages, loadPdf, pageSpan, parsePageRanges } from '../../utils/pdf';
import { fileBaseName } from '../../utils/text';

type Mode = 'extract' | 'split';
/** Each part is a separate download, and a separate copy in memory. */
const MAX_PARTS = 100;

interface Part {
  name: string;
  pages: number[];
  blob: Blob;
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

export default function PdfSplit() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocument | null>(null);
  const [mode, setMode] = useState<Mode>('extract');
  const [expression, setExpression] = useState('');
  const [every, setEvery] = useState('1');
  const [parts, setParts] = useState<Part[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Bumped whenever the file or an option changes, so parts that finish late are not shown for different settings.
  const version = useRef(0);

  useEffect(() => {
    // A new file clears the last document and everything made from it.
    version.current++;
    setDoc(null);
    setParts([]);
    setError('');
    if (!file) return;
    let live = true;
    setBusy(true);
    file
      .arrayBuffer()
      .then(loadPdf)
      .then((d) => live && setDoc(d))
      // loadPdf's message is written to follow the file name.
      .catch((e: unknown) => live && setError(`${file.name} ${getErrorMessage(e, 'could not be read.')}`))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [file]);

  const pageCount = doc?.getPageCount() ?? 0;
  const base = file ? fileBaseName(file.name) : 'document';

  const selection = useMemo(() => (doc && expression.trim() ? parsePageRanges(expression, pageCount) : null), [doc, expression, pageCount]);
  const size = Math.floor(Number(every));
  const sizeOk = Number.isFinite(size) && size >= 1;
  const groups = useMemo(() => (doc && sizeOk ? chunkPages(pageCount, size) : []), [doc, sizeOk, pageCount, size]);
  const tooMany = groups.length > MAX_PARTS;

  /** Options changed: parts made with the old ones are no longer offered. */
  const change = (apply: () => void) => {
    version.current++;
    apply();
    setParts([]);
    setError('');
  };

  const run = async (jobs: { name: string; pages: number[] }[]) => {
    if (!doc) return;
    const mine = version.current;
    setBusy(true);
    setError('');
    try {
      const made: Part[] = [];
      for (const job of jobs) {
        made.push({ ...job, blob: new Blob([await extractPages(doc, job.pages)], { type: 'application/pdf' }) });
        if (mine !== version.current) return;
      }
      setParts(made);
    } catch (e) {
      if (mine === version.current) setError(`The pages could not be copied. ${getErrorMessage(e, '')}`.trim());
    } finally {
      setBusy(false);
    }
  };

  const ready = mode === 'extract' ? Boolean(selection?.pages) : groups.length > 0 && !tooMany;
  const start = () =>
    mode === 'extract'
      ? run([{ name: `${base}-extract.pdf`, pages: selection?.pages ?? [] }])
      : run(groups.map((pages) => ({ name: `${base}-${pages.length > 1 ? 'pages' : 'page'}-${pageSpan(pages)}.pdf`, pages })));

  const everyError = !sizeOk
    ? 'Enter a whole number of pages, 1 or more.'
    : tooMany
      ? `That would make ${groups.length.toLocaleString()} files; the limit is ${MAX_PARTS}. Use ${Math.ceil(pageCount / MAX_PARTS)} or more pages per file.`
      : undefined;

  return (
    <ToolPage id="pdf_split">
      <Panel title="Split">
        <TwoPane>
          <div className="space-y-3">
            <FileDrop accept=".pdf,application/pdf" label="Choose a PDF" maxSizeMB={50} file={file} onFile={setFile} onClear={() => setFile(null)} />
            <Field label="Mode">
              <Segmented
                label="Mode"
                value={mode}
                onChange={(m) => change(() => setMode(m))}
                options={[
                  { value: 'extract', label: 'Extract pages' },
                  { value: 'split', label: 'Split into files' },
                ]}
              />
            </Field>
            {mode === 'extract' ? (
              <Field
                label="Pages"
                htmlFor="ps-pages"
                error={selection?.error}
                hint={selection?.pages ? `${plural(selection.pages.length, 'page')} selected, kept in the order written.` : 'Pages and ranges separated by commas. 8- runs to the last page, -3 starts at the first, 5-3 counts down.'}
              >
                <Input id="ps-pages" value={expression} onChange={(e) => change(() => setExpression(e.target.value))} placeholder="1-3, 5, 8-" inputMode="text" autoComplete="off" disabled={!doc} />
              </Field>
            ) : (
              <Field label="Pages per file" htmlFor="ps-every" error={doc ? everyError : undefined} hint={groups.length ? `${plural(groups.length, 'file')}${pageCount % size ? `; the last has ${plural(pageCount % size, 'page')}` : ''}.` : '1 gives one file per page.'}>
                <Input id="ps-every" type="number" min={1} max={Math.max(1, pageCount)} step={1} inputMode="numeric" value={every} onChange={(e) => change(() => setEvery(e.target.value))} disabled={!doc} />
              </Field>
            )}
            <Button variant="primary" onClick={start} loading={busy} disabled={!ready}>
              {mode === 'extract' ? 'Extract pages' : groups.length && !tooMany ? `Split into ${plural(groups.length, 'file')}` : 'Split'}
            </Button>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Pages in the PDF" value={doc ? pageCount.toLocaleString() : '—'} />
              <Stat label="Files made" value={parts.length || '—'} />
            </div>
            <div className="rounded-md border border-line bg-surface">
              {parts.length ? (
                <ul className="thin-scroll max-h-96 divide-y divide-line overflow-y-auto">
                  {parts.map((part) => (
                    <li key={part.name} className="flex items-center gap-3 px-3 py-1.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] text-ink" title={part.name}>
                          {part.name}
                        </span>
                        <span className="block text-xs text-muted">
                          {plural(part.pages.length, 'page')} · {formatSize(part.blob.size)}
                        </span>
                      </span>
                      <DownloadButton content={part.blob} fileName={part.name} mime="application/pdf" variant={parts.length === 1 ? 'primary' : 'secondary'} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState>{busy ? 'Working…' : 'Each new PDF appears here with its own download'}</EmptyState>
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
    </ToolPage>
  );
}
