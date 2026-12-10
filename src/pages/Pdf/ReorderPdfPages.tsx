import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { PDFDocument } from 'pdf-lib';
import { PdfToolFrame } from '../../components/PdfToolFrame';
import { Button, Checkbox, EmptyState, Field, IconButton, Input, Toolbar } from '../../ui';
import { keepPages, moveItem, parsePageOrder } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';
import { plural } from '../../utils/text';

// The logic is `parsePageOrder`, `moveItem` and `keepPages` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

/** `4, 5, 9` for a short list; a long one is cut off with a count. */
const listPages = (pages: number[]) => (pages.length > 8 ? `${pages.slice(0, 8).join(', ')} and ${pages.length - 8} more` : pages.join(', '));

export default function ReorderPdfPages() {
  // The order belongs to one document; a new file starts again from 1, 2, 3…
  const [custom, setCustom] = useState<{ doc: PDFDocument; pages: number[] } | null>(null);
  const [typed, setTyped] = useState('');
  // The typed order whose left-out pages the user has agreed to drop.
  const [confirmedFor, setConfirmedFor] = useState<string | null>(null);
  // A position being typed into one row, before Enter or leaving the field applies it.
  const [draft, setDraft] = useState<{ page: number; text: string } | null>(null);
  const [status, setStatus] = useState('');

  const tool = usePdfTool(custom ? custom.pages.join(',') : '');
  const { doc, pageCount } = tool;
  const natural = useMemo(() => Array.from({ length: pageCount }, (_, i) => i + 1), [pageCount]);
  const order = custom && custom.doc === doc ? custom.pages : natural;
  const changed = order.length !== natural.length || order.some((p, i) => p !== i + 1);

  const setOrder = (pages: number[], said: string) => {
    if (!doc) return;
    setCustom({ doc, pages });
    setDraft(null);
    setStatus(said);
  };

  const move = (from: number, to: number) => {
    if (to === from || to < 0 || to >= order.length) return;
    setOrder(moveItem(order, from, to), `Page ${order[from]} moved to position ${to + 1} of ${order.length}`);
  };

  /** Applies a typed position: out-of-range numbers go to the nearest end, anything else is dropped. */
  const commit = (index: number) => {
    const n = draft ? Number(draft.text) : NaN;
    setDraft(null);
    if (Number.isInteger(n)) move(index, Math.min(order.length, Math.max(1, n)) - 1);
  };

  const parsed = doc && typed.trim() ? parsePageOrder(typed, pageCount) : null;
  const missing = parsed?.missing ?? [];
  const confirmed = missing.length === 0 || confirmedFor === typed;

  return (
    <PdfToolFrame id="reorder_pdf_pages" title="Reorder pages" tool={tool} action="Save new order" suffix="reordered" ready={changed} onRun={() => tool.run((bytes) => keepPages(bytes, order))}>
      <Field label="Type an order" htmlFor="ro-order" error={parsed?.error} hint="Optional. For example 3, 1, 2, 5-9. Pages you leave out are dropped from the new file, once you tick the box that appears to confirm it.">
        <Input id="ro-order" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="3, 1, 2, 5-9" inputMode="text" autoComplete="off" />
      </Field>
      {missing.length > 0 && <Checkbox label={`Drop ${plural(missing.length, 'page')} not in this order: ${listPages(missing)}`} checked={confirmedFor === typed} onChange={(e) => setConfirmedFor(e.target.checked ? typed : null)} />}
      <Toolbar>
        <Button onClick={() => parsed?.pages && setOrder(parsed.pages, `Order set to ${plural(parsed.pages.length, 'page')}`)} disabled={!parsed?.pages || !confirmed}>
          Apply typed order
        </Button>
        <Button variant="ghost" onClick={() => setOrder([...order].reverse(), 'Order reversed')} disabled={order.length < 2}>
          Reverse order
        </Button>
        <Button variant="ghost" onClick={() => setOrder(natural, 'Original order restored')} disabled={!changed}>
          Reset
        </Button>
      </Toolbar>

      <div>
        <p id="ro-list-label" className="mb-1.5 text-xs font-medium text-muted">
          New order{doc && order.length !== pageCount ? ` · ${order.length.toLocaleString()} of ${plural(pageCount, 'page')}` : ''}
        </p>
        <div className="rounded-md border border-line bg-surface">
          {doc ? (
            // ponytail: every row is rendered; a PDF with thousands of pages makes this list slow. Window it if that comes up.
            <ol aria-labelledby="ro-list-label" className="thin-scroll max-h-96 divide-y divide-line overflow-y-auto">
              {order.map((page, i) => (
                <li key={page} className="flex items-center gap-2 px-3 py-1.5">
                  <Input
                    aria-label={`Position of page ${page}`}
                    type="number"
                    min={1}
                    max={order.length}
                    step={1}
                    inputMode="numeric"
                    className="w-16 shrink-0"
                    value={draft?.page === page ? draft.text : String(i + 1)}
                    onChange={(e) => setDraft({ page, text: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && commit(i)}
                    onBlur={() => draft?.page === page && commit(i)}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">Page {page}</span>
                  {/* aria-disabled, not disabled: the button keeps focus when its row reaches the end of the list. */}
                  <IconButton label={`Move page ${page} up`} size="sm" aria-disabled={i === 0} className="aria-disabled:opacity-40" onClick={() => move(i, i - 1)}>
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Move page ${page} down`} size="sm" aria-disabled={i === order.length - 1} className="aria-disabled:opacity-40" onClick={() => move(i, i + 1)}>
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState>{tool.busy ? 'Reading…' : 'The pages are listed here, ready to move'}</EmptyState>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">Each row is a page, named by its number in the original. Use the arrows, or type a position and press Enter.</p>
        <span className="sr-only" aria-live="polite">
          {status}
        </span>
      </div>
    </PdfToolFrame>
  );
}
