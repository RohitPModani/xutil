import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { PDFDocument } from 'pdf-lib';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, DownloadButton, EmptyState, FileDrop, formatSize, IconButton, Panel, Stat, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { loadPdf, mergePdfs, moveItem } from '../../utils/pdf';

interface Item {
  id: number;
  file: File;
  doc: PDFDocument;
  pages: number;
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

export default function PdfMerge() {
  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<{ blob: Blob; pages: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [merging, setMerging] = useState(false);
  const [problem, setProblem] = useState('');
  const [status, setStatus] = useState('');
  const nextId = useRef(1);
  // Bumped by every change to the list, so a merge that finishes late is not shown for a different list.
  const version = useRef(0);

  /** Every change to the list goes through here: a merged file made from the old list is no longer offered. */
  const update = (next: Item[], said = '') => {
    version.current++;
    setItems(next);
    setResult(null);
    setStatus(said);
  };

  const add = async (file: File) => {
    setAdding(true);
    setProblem('');
    try {
      const doc = await loadPdf(await file.arrayBuffer());
      // Functional update: the list may have changed while this file was being read.
      version.current++;
      setItems((list) => [...list, { id: nextId.current++, file, doc, pages: doc.getPageCount() }]);
      setResult(null);
      setStatus(`Added ${file.name}`);
    } catch (e) {
      // loadPdf's message is written to follow the file name.
      setProblem(`${file.name} ${getErrorMessage(e, 'could not be read.')}`);
    } finally {
      setAdding(false);
    }
  };

  // One at a time, so files are listed in the order they were chosen.
  const addAll = async (files: File[]) => {
    for (const f of files) await add(f);
  };

  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    update(moveItem(items, index, to), `${items[index].file.name} moved to position ${to + 1} of ${items.length}`);
  };

  const merge = async () => {
    const mine = version.current;
    setMerging(true);
    setProblem('');
    try {
      const bytes = await mergePdfs(items.map((i) => i.doc));
      if (mine === version.current) setResult({ blob: new Blob([bytes], { type: 'application/pdf' }), pages: items.reduce((n, i) => n + i.pages, 0) });
    } catch (e) {
      if (mine === version.current) setProblem(`The files could not be merged. ${getErrorMessage(e, '')}`.trim());
    } finally {
      setMerging(false);
    }
  };

  const totalPages = items.reduce((n, i) => n + i.pages, 0);

  return (
    <ToolPage id="pdf_merge">
      <Panel title="Merge" actions={items.length > 0 && <Button size="sm" variant="ghost" onClick={() => update([], 'List cleared')}>Remove all</Button>}>
        <TwoPane>
          <div className="min-w-0 space-y-3">
            <FileDrop accept=".pdf,application/pdf" label="Add PDFs" hint="one or more PDFs" maxSizeMB={50} file={null} onFile={add} onFiles={addAll} disabled={adding || merging} />
            <div className="rounded-md border border-line bg-surface">
              {items.length ? (
                <ol className="divide-y divide-line">
                  {items.map((item, i) => (
                    <li key={item.id} className="flex items-center gap-2 px-3 py-1.5">
                      <span className="w-5 shrink-0 text-right font-mono text-xs tabular-nums text-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] text-ink" title={item.file.name}>
                          {item.file.name}
                        </span>
                        <span className="block text-xs text-muted">
                          {plural(item.pages, 'page')} · {formatSize(item.file.size)}
                        </span>
                      </span>
                      {/* aria-disabled, not disabled: the button keeps focus when its row reaches the end of the list. */}
                      <IconButton label={`Move ${item.file.name} up`} size="sm" aria-disabled={i === 0} className="aria-disabled:opacity-40" onClick={() => move(i, -1)}>
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Move ${item.file.name} down`} size="sm" aria-disabled={i === items.length - 1} className="aria-disabled:opacity-40" onClick={() => move(i, 1)}>
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Remove ${item.file.name}`} size="sm" onClick={() => update(items.filter((x) => x.id !== item.id), `Removed ${item.file.name}`)}>
                        <X className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState>{adding ? 'Reading…' : 'Added PDFs are listed here, in the order they will be joined'}</EmptyState>
              )}
            </div>
            <span className="sr-only" aria-live="polite">
              {status}
            </span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Files" value={items.length} />
              <Stat label="Pages" value={totalPages.toLocaleString()} />
              <Stat label="Merged size" value={result ? formatSize(result.blob.size) : '—'} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={result ? 'secondary' : 'primary'} onClick={merge} loading={merging} disabled={items.length < 2 || adding}>
                {items.length < 2 ? 'Merge' : `Merge ${items.length} files`}
              </Button>
              <DownloadButton content={result?.blob ?? ''} fileName="merged.pdf" mime="application/pdf" variant="primary" size="md" label={result ? `Download merged.pdf · ${plural(result.pages, 'page')}` : 'Download'} />
            </div>
            <p className="text-xs text-muted">{items.length < 2 ? 'Add at least two PDFs. Use the arrows to change their order.' : 'Changing the list clears the merged file; merge again to pick up the new order.'}</p>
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
