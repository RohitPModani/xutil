import { useDeferredValue, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, Checkbox, ClearButton, CopyButton, DownloadButton, EmptyState, Field, FileDrop, Input, Panel, TextArea, Toolbar } from '../../ui';
import { parseDelimited, toTable } from '../../utils/csvTable';
import { getErrorMessage } from '../../utils/errors';
import { plural } from '../../utils/text';
import { useSourceText } from '../../hooks/useSourceText';

/* ---- Logic (pure: scripts/check-data-tools.mjs imports the code above export default) */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const asNumber = (cell: string): number | null => {
  const n = cell.trim() === '' ? NaN : Number(cell);
  return Number.isFinite(n) ? n : null;
};

/** Numbers by value and before text; text in natural order ("file2" before "file10"), ignoring case. */
function compareCells(a: string, b: string): number {
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) return x - y;
  if (x !== null || y !== null) return x !== null ? -1 : 1;
  return collator.compare(a, b);
}

/** A sorted copy. Empty cells go last in both directions; rows that tie keep their order. */
function sortRows(rows: string[][], col: number, descending: boolean): string[][] {
  const sign = descending ? -1 : 1;
  return [...rows].sort((r, s) => {
    const emptyR = r[col].trim() === '';
    const emptyS = s[col].trim() === '';
    return emptyR || emptyS ? Number(emptyR) - Number(emptyS) : sign * compareCells(r[col], s[col]);
  });
}

/** Rows with the text in any cell, ignoring case. */
function filterRows(rows: string[][], query: string): string[][] {
  const q = query.trim().toLowerCase();
  return q ? rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(q))) : rows;
}

const toCsv = (columns: string[] | null, rows: string[][]) => Papa.unparse(columns ? [columns, ...rows] : rows, { newline: '\n' });

/* ---- Page --------------------------------------------------------------- */

/** Rows drawn at first, and added by each "Show more". */
const STEP = 500;
const NO_COLUMNS: string[] = [];
const DELIMITER_NAMES: Record<string, string> = { ',': 'comma', '\t': 'tab', ';': 'semicolon', '|': 'pipe' };

export default function CsvViewer() {
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [header, setHeader] = useState(true);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<{ col: number; descending: boolean } | null>(null);
  const [limit, setLimit] = useState(STEP);
  const deferred = useDeferredValue(input);
  const query = useDeferredValue(filter);

  const parsed = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      const { rows, delimiter } = parseDelimited(deferred);
      return { ...toTable(rows, header), delimiter, error: '' };
    } catch (e) {
      return { columns: [], rows: [], delimiter: '', error: getErrorMessage(e, 'Could not read this CSV.') };
    }
  }, [deferred, header]);

  const columns = parsed?.columns ?? NO_COLUMNS;
  const active = sort && sort.col < columns.length ? sort : null;
  const shown = useMemo(() => {
    const kept = filterRows(parsed?.rows ?? [], query);
    return active ? sortRows(kept, active.col, active.descending) : kept;
  }, [parsed, query, active]);
  const csv = useMemo(() => (shown.length ? toCsv(header ? columns : null, shown) : ''), [shown, header, columns]);

  // First click sorts ascending, the second descending, the third puts the file's order back.
  const cycle = (col: number) => setSort(active?.col !== col ? { col, descending: false } : active.descending ? null : { col, descending: true });
  const total = parsed?.rows.length ?? 0;

  return (
    <ToolPage id="csv_viewer">
      <Panel title="CSV" actions={<ClearButton onClick={clear} disabled={!input} />}>
        <Field label="Paste CSV or load a file" htmlFor="cv-input" error={parsed?.error || undefined} hint="Comma, semicolon, tab and pipe delimiters are detected.">
          <TextArea
            id="cv-input"
            value={input}
            onChange={(e) => setText(e.target.value)}
            sample
            placeholder={'name,team,score\nAda,blue,92\nGrace,red,105\nLinus,blue,8'}
            rows={5}
            autoFocus
            autoSize={false}
          />
          <FileDrop className="mt-3" accept=".csv,.tsv,.tab,.txt" label="Load a file" file={file} onFile={loadFile} onClear={clear} />
        </Field>
        <Checkbox className="mt-3" label="First row is a header" checked={header} onChange={(e) => setHeader(e.target.checked)} />
      </Panel>

      {parsed && !parsed.error && (
        <Panel
          title="Table"
          bodyClassName="p-0"
          actions={
            <>
              <CopyButton text={csv} label="Copy CSV" />
              <DownloadButton content={csv} fileName={`${fileBase || 'table'}${query.trim() || active ? '-view' : ''}.csv`} mime="text/csv" label="Download CSV" />
            </>
          }
        >
          <Toolbar className="items-end gap-x-4 gap-y-2 border-b border-line p-4">
            <Field label="Filter rows" htmlFor="cv-filter" className="w-full sm:w-72">
              <Input id="cv-filter" type="search" mono={false} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Text in any column" autoComplete="off" />
            </Field>
            <p className="pb-2 text-xs text-muted" role="status">
              {shown.length === total ? plural(total, 'row') : `${shown.length.toLocaleString()} of ${plural(total, 'row')}`} · {plural(columns.length, 'column')}
              {DELIMITER_NAMES[parsed.delimiter] ? ` · ${DELIMITER_NAMES[parsed.delimiter]}-separated` : ''}
            </p>
          </Toolbar>
          {shown.length === 0 ? (
            <EmptyState>{total === 0 ? 'There are no data rows under the header.' : 'No row contains that text. Shorten or clear the filter.'}</EmptyState>
          ) : (
            <div className="thin-scroll max-h-[36rem] overflow-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead className="sticky top-0 bg-panel">
                  <tr>
                    {columns.map((name, col) => {
                      const dir = active?.col === col ? (active.descending ? 'descending' : 'ascending') : 'none';
                      const Icon = dir === 'none' ? ChevronsUpDown : dir === 'ascending' ? ArrowUp : ArrowDown;
                      return (
                        <th key={col} scope="col" aria-sort={dir} className="border-b border-line p-0 text-left">
                          <button
                            type="button"
                            onClick={() => cycle(col)}
                            title={`Sort by ${name}`}
                            className="flex w-full items-center gap-1 whitespace-nowrap px-3 py-2 text-xs font-semibold text-ink hover:bg-surface"
                          >
                            {name}
                            <Icon className={dir === 'none' ? 'h-3 w-3 text-muted/60' : 'h-3 w-3 text-primary'} aria-hidden="true" />
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono">
                  {shown.slice(0, limit).map((row, i) => (
                    <tr key={i} className="hover:bg-surface">
                      {row.map((cell, col) => (
                        <td key={col} title={cell.length > 40 ? cell : undefined} className="max-w-[22rem] truncate px-3 py-1.5 text-ink">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {shown.length > limit && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted">
              <span>
                The first {limit.toLocaleString()} of {shown.length.toLocaleString()} rows are drawn. Sorting, filtering, Copy and Download use all of them.
              </span>
              <Button size="sm" onClick={() => setLimit(limit + STEP)}>
                Show {STEP} more
              </Button>
            </div>
          )}
        </Panel>
      )}
      {parsed && !parsed.error && columns.length === 1 && total > 0 && (
        <Callout tone="info">
          Only one column was found. If the file uses an unusual delimiter, replace it with commas or tabs first.
        </Callout>
      )}
    </ToolPage>
  );
}
