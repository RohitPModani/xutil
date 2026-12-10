import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react';
import type { PDFDocument } from 'pdf-lib';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, DownloadButton, EmptyState, FileDrop, formatSize, IconButton, Input, Panel, Stat, TwoPane, cn } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { loadPdf, mergePdfs, moveItem, pagesOrAll } from '../../utils/pdf';
import { plural } from '../../utils/text';

interface Item {
  id: number;
  file: File;
  doc: PDFDocument;
  pages: number;
  /** Page ranges as typed, e.g. "1-3, 5"; empty means every page. */
  range: string;
}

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
      setItems((list) => [...list, { id: nextId.current++, file, doc, pages: doc.getPageCount(), range: '' }]);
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

  // Where the dragged row started; a ref, because only the drop needs it.
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const drop = (to: number) => {
    const from = dragFrom.current;
    dragFrom.current = null;
    setDragOver(null);
    if (from !== null && from !== to) update(moveItem(items, from, to), `${items[from].file.name} moved to position ${to + 1} of ${items.length}`);
  };

  const selections = items.map((i) => pagesOrAll(i.range, i.pages));
  const totalPages = selections.reduce((n, s) => n + (s.pages?.length ?? 0), 0);
  const badRange = selections.some((s) => s.error);

  const merge = async () => {
    const mine = version.current;
    setMerging(true);
    setProblem('');
    try {
      const bytes = await mergePdfs(items.map((i) => i.doc), selections.map((s) => s.pages ?? []));
      if (mine === version.current) setResult({ blob: new Blob([bytes], { type: 'application/pdf' }), pages: totalPages });
    } catch (e) {
      if (mine === version.current) setProblem(`The files could not be merged. ${getErrorMessage(e, '')}`.trim());
    } finally {
      setMerging(false);
    }
  };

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
                    <li
                      key={item.id}
                      onDragOver={(e) => {
                        if (dragFrom.current === null) return;
                        e.preventDefault();
                        setDragOver(i);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        drop(i);
                      }}
                      className={cn('flex flex-wrap items-center gap-2 px-3 py-1.5', dragOver === i && 'bg-primary/10')}
                    >
                      {/* Pointer only; the arrows do the same from a keyboard or a touch screen. */}
                      <span
                        draggable
                        aria-hidden="true"
                        title="Drag to reorder"
                        onDragStart={(e) => {
                          dragFrom.current = i;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', item.file.name);
                        }}
                        onDragEnd={() => {
                          dragFrom.current = null;
                          setDragOver(null);
                        }}
                        className="hidden cursor-grab text-muted sm:block"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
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
                      {item.pages > 1 && (
                        <div className="w-full pl-7 sm:pl-[3.25rem]">
                          <Input
                            aria-label={`Pages to take from ${item.file.name}`}
                            aria-invalid={selections[i].error ? true : undefined}
                            value={item.range}
                            onChange={(e) => update(items.map((x) => (x.id === item.id ? { ...x, range: e.target.value } : x)))}
                            placeholder={`All ${item.pages} pages, or e.g. 1-${Math.min(3, item.pages)}`}
                          />
                          {selections[i].error && <p className="mt-1 text-xs text-danger">{selections[i].error}</p>}
                        </div>
                      )}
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
              <Button variant={result ? 'secondary' : 'primary'} onClick={merge} loading={merging} disabled={items.length < 2 || adding || badRange}>
                {items.length < 2 ? 'Merge' : `Merge ${items.length} files`}
              </Button>
              <DownloadButton content={result?.blob ?? ''} fileName="merged.pdf" mime="application/pdf" variant="primary" size="md" label={result ? `Download merged.pdf · ${plural(result.pages, 'page')}` : 'Download'} />
            </div>
            <p className="text-xs text-muted">{items.length < 2 ? 'Add at least two PDFs. Drag or use the arrows to change their order, and type page ranges to take only some pages.' : 'Changing the list clears the merged file; merge again to pick up the new order.'}</p>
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
