import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, EmptyState, Field, Output, Panel, Segmented, Select, TextArea, Toolbar, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../../utils/json';
import { renderMarkdown } from '../../utils/markdown';
import { convert, toMarkdown, type Align, type Converted, type SourceFormat } from '../../utils/markdownTable';

/** The preview renders this many rows; the output always has all of them. */
const PREVIEW_ROWS = 200;

const FORMAT_NAMES: Record<SourceFormat, string> = { csv: 'CSV', tsv: 'TSV', json: 'JSON', markdown: 'Markdown table' };

const ALIGNMENTS: { value: Align; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centre' },
  { value: 'right', label: 'Right' },
];

export default function MarkdownTableGenerator() {
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<SourceFormat | 'auto'>('auto');
  const [header, setHeader] = useState(true);
  const [align, setAlign] = useState<Align>('left');
  const [pretty, setPretty] = useState(true);
  const deferred = useDeferredValue(input);

  const { result, error } = useMemo((): { result: Converted | null; error: string } => {
    if (!deferred.trim()) return { result: null, error: '' };
    try {
      return { result: convert(deferred, format, { header, align, pretty }), error: '' };
    } catch (e) {
      return { result: null, error: getErrorMessage(e, 'Could not read this as a table.') };
    }
  }, [deferred, format, header, align, pretty]);

  const reverse = result?.format === 'markdown';
  const dataRows = result ? Math.max(0, result.rows.length - (reverse || header ? 1 : 0)) : 0;
  const columns = result ? result.rows.reduce((n, row) => Math.max(n, row.length), 0) : 0;

  // Rendered from the rows either way, so the reverse direction previews what was understood.
  const preview = useMemo(() => {
    if (!result) return '';
    const options = reverse ? { header: true, align: 'left' as const, pretty: false } : { header, align, pretty: false };
    return renderMarkdown(toMarkdown(result.rows.slice(0, PREVIEW_ROWS + (options.header ? 1 : 0)), options));
  }, [result, reverse, header, align]);

  return (
    <ToolPage id="markdown_table">
      <Panel title="Convert" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <Toolbar className="items-end gap-x-5 gap-y-3">
          <Field label="Input format" htmlFor="mdt-format" className="w-44">
            <Select id="mdt-format" value={format} onChange={(e) => setFormat(e.target.value as SourceFormat | 'auto')}>
              <option value="auto">Detect</option>
              <option value="csv">CSV</option>
              <option value="tsv">TSV (spreadsheet)</option>
              <option value="json">JSON</option>
              <option value="markdown">Markdown table → CSV</option>
            </Select>
          </Field>
          <Field label="Alignment">
            <Segmented label="Alignment" value={align} onChange={setAlign} options={ALIGNMENTS} />
          </Field>
          <Checkbox className="pb-2" label="First row is the header" checked={header} onChange={(e) => setHeader(e.target.checked)} disabled={reverse} />
          <Checkbox className="pb-2" label="Pad columns to line up" checked={pretty} onChange={(e) => setPretty(e.target.checked)} disabled={reverse} />
        </Toolbar>

        <TwoPane className="mt-4">
          <Field
            label="CSV, TSV, JSON or a Markdown table"
            htmlFor="mdt-input"
            error={error || undefined}
            hint={
              result
                ? `Read as ${FORMAT_NAMES[result.format]}: ${dataRows.toLocaleString()} ${dataRows === 1 ? 'row' : 'rows'} and ${columns.toLocaleString()} ${columns === 1 ? 'column' : 'columns'}${reverse || header ? ', plus the header' : ''}.`
                : 'Paste cells copied from a spreadsheet, a CSV file, or a JSON array of objects.'
            }
          >
            <TextArea
              id="mdt-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'name,role,city\nAda,Engineer,London\nGrace,Admiral,Arlington'}
              rows={12}
              autoFocus
              autoSize={input.length < 200_000}
            />
          </Field>
          <Output
            label={reverse ? 'CSV' : 'Markdown table'}
            value={result?.output ?? ''}
            rows={12}
            wrap={false}
            fileName={reverse ? 'table.csv' : 'table.md'}
            mime={reverse ? 'text/csv' : 'text/markdown'}
          />
        </TwoPane>
        {result?.format === 'json' && hasUnsafeIntegers(deferred) && (
          <Callout tone="info" className="mt-4">
            {UNSAFE_INTEGER_NOTE}
          </Callout>
        )}

        <div className="mt-4">
          <h3 className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">
            Preview{dataRows > PREVIEW_ROWS ? ` (first ${PREVIEW_ROWS} of ${dataRows.toLocaleString()} rows)` : ''}
          </h3>
          <div className="thin-scroll max-h-[32rem] overflow-auto rounded-md border border-line bg-surface">
            {preview ? (
              // Links in a cell are shown, not followed: leaving the page would lose the pasted table.
              // The typography styles reset text-align on cells, so the align attribute is restored here.
              <div
                className="prose-tool px-4 py-1 [&_[align=center]]:text-center [&_[align=right]]:text-right"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a')) e.preventDefault();
                }}
                dangerouslySetInnerHTML={{ __html: preview }}
              />
            ) : (
              <EmptyState>The table appears here as it will render</EmptyState>
            )}
          </div>
        </div>
      </Panel>
    </ToolPage>
  );
}
