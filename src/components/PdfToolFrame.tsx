import type { ReactNode } from 'react';
import ToolPage from './ToolPage';
import { Button, Callout, DownloadButton, Field, FileDrop, formatSize, Input, Panel, Stat, TwoPane } from '../ui';
import type { PageSelection } from '../utils/pdf';
import { fileBaseName, plural } from '../utils/text';
import type { PdfTool } from '../utils/usePdfTool';

interface PdfToolFrameProps {
  /** Registry id. */
  id: string;
  title: string;
  tool: PdfTool;
  /** Text of the button that makes the new file, such as "Rotate". */
  action: string;
  /** Added to the file name: report.pdf becomes report-rotated.pdf. */
  suffix: string;
  /** False while the options are incomplete or invalid. */
  ready: boolean;
  onRun: () => void;
  /** The tool's options, under the file picker. */
  children: ReactNode;
  /** Shown under the download, for a tool with something to list. */
  aside?: ReactNode;
}

/** The layout the one-file PDF tools share: file and options on the left, counts and the download on the right. */
export function PdfToolFrame({ id, title, tool, action, suffix, ready, onRun, children, aside }: PdfToolFrameProps) {
  const { file, doc, result } = tool;
  const name = `${file ? fileBaseName(file.name) : 'document'}-${suffix}.pdf`;
  return (
    <ToolPage id={id}>
      <Panel title={title}>
        <TwoPane>
          <div className="min-w-0 space-y-3">
            <FileDrop accept=".pdf,application/pdf" label="Choose a PDF" maxSizeMB={50} file={file} onFile={tool.setFile} onClear={() => tool.setFile(null)} />
            {children}
          </div>
          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label="Pages" value={doc ? tool.pageCount.toLocaleString() : '—'} />
              <Stat label="File size" value={file && doc ? formatSize(file.size) : '—'} />
              <Stat label="New size" value={result ? formatSize(result.size) : '—'} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={result ? 'secondary' : 'primary'} onClick={onRun} loading={tool.busy} disabled={!doc || !ready}>
                {action}
              </Button>
              <DownloadButton content={result ?? ''} fileName={name} mime="application/pdf" variant="primary" size="md" />
            </div>
            {result ? (
              <p className="truncate text-xs text-muted" title={name}>
                Ready: <span className="font-mono">{name}</span>
              </p>
            ) : (
              <p className="text-xs text-muted">{doc ? `Press ${action} to make the new file. It is made in this tab and not uploaded.` : 'Choose a PDF to begin. It is opened in this tab and not uploaded.'}</p>
            )}
            {aside}
          </div>
        </TwoPane>
        {tool.error && (
          <Callout tone="error" className="mt-4">
            {tool.error}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}

interface PagesFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** The parsed value, or null while no PDF is open. */
  selection: PageSelection | null;
}

/** "Which pages" for tools that default to all of them. */
export function PagesField({ id, value, onChange, selection }: PagesFieldProps) {
  return (
    <Field
      label="Pages"
      htmlFor={id}
      error={selection?.error}
      hint={value.trim() && selection?.pages ? `${plural(new Set(selection.pages).size, 'page')} selected.` : 'Leave empty for every page, or list pages and ranges such as 1-3, 5, 8-'}
    >
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Every page" inputMode="text" autoComplete="off" />
    </Field>
  );
}
