import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, EmptyState, Field, FileDrop, Input, KeyValueList, Output, Panel, Segmented, TextArea, TwoPane, formatSize } from '../../ui';
import { detectType, hexDump, offsetWidth, parseOffset, type HexDumpOptions } from '../../utils/hexDump';
import { downloadBlob } from '../../utils/download';
import { fileBaseName } from '../../utils/text';

/* ---- Logic (pure; the dump itself is in src/utils/hexDump.ts, checked by scripts/check-inspectors.mjs) */

/** Rows read and drawn at a time, however large the file is. */
const ROWS = 64;
/** The dump is about five times the size of the data, so the download stops here. */
const DOWNLOAD_CAP = 1024 * 1024;
const MAX_FILE_MB = 4096;

/** The row-aligned offset to start a page from, kept inside the file. */
function pageStart(wanted: number, size: number, perRow: number): number {
  const lastRow = Math.floor(Math.max(0, size - 1) / perRow) * perRow;
  return Math.min(Math.floor(wanted / perRow) * perRow, lastRow);
}

const hexOffset = (n: number) => `0x${n.toString(16).toUpperCase()}`;

/* ---- Page --------------------------------------------------------------- */

interface Page {
  start: number;
  bytes: Uint8Array;
  type: string | null;
}

export default function HexViewer() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [perRow, setPerRow] = useState<'8' | '16' | '32'>('16');
  const [offsetBase, setOffsetBase] = useState<'hex' | 'dec'>('hex');
  const [casing, setCasing] = useState<'lower' | 'upper'>('lower');
  const [wanted, setWanted] = useState(0);
  const [gotoText, setGotoText] = useState('');
  const [gotoError, setGotoError] = useState('');
  const [page, setPage] = useState<Page | null>(null);
  const [readError, setReadError] = useState('');
  const [saving, setSaving] = useState(false);

  const deferredText = useDeferredValue(text);
  // A file wins; otherwise the pasted text as UTF-8 bytes. Either way a Blob, so both are read by slice().
  const source = useMemo<Blob | null>(() => file ?? (deferredText ? new Blob([deferredText]) : null), [file, deferredText]);
  const size = source?.size ?? 0;
  const row = Number(perRow);
  const pageBytes = row * ROWS;
  const start = pageStart(wanted, size, row);

  // Only the bytes on show are ever read: one slice for the page, one for the signature.
  useEffect(() => {
    if (!source) return;
    let live = true;
    Promise.all([source.slice(start, start + pageBytes).arrayBuffer(), source.slice(0, 16).arrayBuffer()])
      .then(([body, head]) => {
        if (!live) return;
        setPage({ start, bytes: new Uint8Array(body), type: detectType(new Uint8Array(head)) });
        setReadError('');
      })
      .catch(() => {
        if (live) setReadError('Could not read the file. If it was moved or changed since you chose it, choose it again.');
      });
    return () => {
      live = false;
    };
  }, [source, start, pageBytes]);

  const options: HexDumpOptions = useMemo(
    () => ({ perRow: row, offsetBase, upper: casing === 'upper', offsetWidth: offsetWidth(size, offsetBase) }),
    [row, offsetBase, casing, size]
  );
  // While pasted text is being edited the last page stays up until the next one is read; a change of file drops it (see reset).
  const current = source ? page : null;
  const dump = useMemo(() => (current ? hexDump(current.bytes, current.start, options) : ''), [current, options]);

  const reset = () => {
    setWanted(0);
    setGotoText('');
    setGotoError('');
    setReadError('');
  };
  const changeFile = (f: File | null) => {
    setFile(f);
    setPage(null);
    reset();
  };
  const clear = () => {
    setText('');
    changeFile(null);
  };

  const goTo = () => {
    if (!gotoText.trim()) return;
    try {
      const n = parseOffset(gotoText);
      if (n >= size) throw new Error(`The data is ${size.toLocaleString()} bytes long, so the last offset is ${(size - 1).toLocaleString()} (${hexOffset(size - 1)}).`);
      setWanted(n);
      setGotoError('');
    } catch (e) {
      setGotoError((e as Error).message);
    }
  };

  const save = async () => {
    if (!source) return;
    setSaving(true);
    try {
      const bytes = new Uint8Array(await source.arrayBuffer());
      downloadBlob(hexDump(bytes, 0, options) + '\n', `${file ? fileBaseName(file.name) || 'file' : 'pasted-text'}-hexdump.txt`);
    } catch {
      setReadError('Could not read the file. If it was moved or changed since you chose it, choose it again.');
    } finally {
      setSaving(false);
    }
  };

  const shownEnd = current ? current.start + current.bytes.length : 0;
  const info = source
    ? [
        { label: 'Source', value: file ? file.name : 'Pasted text, as UTF-8', mono: false },
        { label: 'Size', value: `${size.toLocaleString()} bytes${size >= 1024 ? ` (${formatSize(size)})` : ''}`, copy: String(size) },
        { label: 'Detected type', value: current ? (current.type ?? 'No known signature in the first bytes') : '', mono: false },
      ]
    : [];

  return (
    <ToolPage id="hex_viewer">
      <Panel title="Data" actions={<ClearButton onClick={clear} disabled={!file && !text} />}>
        <TwoPane>
          <div className="min-w-0 space-y-4">
            <FileDrop
              accept=""
              hint="any file"
              label="Open a file"
              maxSizeMB={MAX_FILE_MB}
              file={file}
              onFile={changeFile}
              onClear={() => changeFile(null)}
            />
            <Field label="Or paste text" htmlFor="hex-text" hint="Shown as its UTF-8 bytes. Ignored while a file is open.">
              <TextArea
                id="hex-text"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (!file) reset();
                }}
                sample
                placeholder="Hello, world"
                rows={3}
                disabled={Boolean(file)}
                autoSize={text.length < 20_000}
              />
            </Field>
          </div>
          <div className="min-w-0 rounded-md border border-line bg-surface">
            {info.length ? <KeyValueList items={info} /> : <EmptyState>The size and file type appear here</EmptyState>}
          </div>
        </TwoPane>
        {readError && (
          <Callout tone="error" className="mt-4">
            {readError}
          </Callout>
        )}
      </Panel>

      <Panel title="Hex dump">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <Field label="Bytes per row">
            <Segmented label="Bytes per row" value={perRow} onChange={setPerRow} options={[{ value: '8', label: '8' }, { value: '16', label: '16' }, { value: '32', label: '32' }]} />
          </Field>
          <Field label="Offsets">
            <Segmented label="Offsets" value={offsetBase} onChange={setOffsetBase} options={[{ value: 'hex', label: 'Hex' }, { value: 'dec', label: 'Decimal' }]} />
          </Field>
          <Field label="Hex digits">
            <Segmented label="Hex digits" value={casing} onChange={setCasing} options={[{ value: 'lower', label: 'a–f' }, { value: 'upper', label: 'A–F' }]} />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-start gap-x-4 gap-y-3">
          <Field label="Go to offset" htmlFor="hex-goto" error={gotoError || undefined} className="w-full sm:w-64">
            <Input
              id="hex-goto"
              value={gotoText}
              onChange={(e) => setGotoText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && goTo()}
              placeholder="4096 or 0x1000"
              maxLength={20}
              autoComplete="off"
              spellCheck={false}
              disabled={!source}
            />
          </Field>
          <Field label="Page">
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={goTo} disabled={!source || !gotoText.trim()}>Go</Button>
            <Button onClick={() => setWanted(Math.max(0, start - pageBytes))} disabled={!source || start === 0} icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}>
              Previous
            </Button>
            <Button onClick={() => setWanted(start + pageBytes)} disabled={!source || start + pageBytes >= size} icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}>
              Next
            </Button>
            </div>
          </Field>
        </div>

        <Output
          className="mt-4"
          label={current && current.bytes.length > 0 ? `Bytes ${current.start.toLocaleString()} to ${(shownEnd - 1).toLocaleString()} of ${size.toLocaleString()}` : 'Dump'}
          copyText={dump}
          actions={
            <Button variant="ghost" size="sm" onClick={save} loading={saving} disabled={!source || size === 0 || size > DOWNLOAD_CAP} icon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}>
              Download all
            </Button>
          }
        >
          {dump ? (
            <pre className="thin-scroll max-h-[36rem] overflow-auto px-3 py-2 font-mono text-[13px] leading-relaxed text-ink">{dump}</pre>
          ) : (
            <EmptyState>{source && current && size === 0 ? 'This file is empty: 0 bytes.' : 'Open a file or paste text to see its bytes'}</EmptyState>
          )}
        </Output>
        <p className="mt-1.5 text-xs text-muted">
          {ROWS} rows are read and shown at a time, so a large file opens at once. Copy takes the rows on show. Download all writes the whole dump as text and is offered up to{' '}
          {formatSize(DOWNLOAD_CAP)} of data{size > DOWNLOAD_CAP ? `; this is ${formatSize(size)}` : ''}.
        </p>
      </Panel>
    </ToolPage>
  );
}
