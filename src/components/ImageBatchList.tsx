import { useEffect, useState } from 'react';
import { Archive, X } from 'lucide-react';
import { Button, Callout, DownloadButton, formatSize, IconButton, Stat } from '../ui';
import { downloadBlob } from '../utils/download';
import { plural } from '../utils/text';
import type { ImageBatch } from '../utils/useImageBatch';
import { loadZip, zipFiles } from '../utils/zip';

const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

/** `saved 66%`, or `12% larger` when the result outgrew its source. */
const change = (before: number, after: number) => (after <= before ? `saved ${pct.format(1 - after / before)}` : `${pct.format(after / before - 1)} larger`);

interface Props {
  batch: ImageBatch;
  /** What is happening to each file, for the progress line: "Compressing". */
  verb: string;
  zipName: string;
}

/** The results of a batch: one row per file, the combined sizes, and everything as one ZIP. */
export default function ImageBatchList({ batch, verb, zipName }: Props) {
  const { rows, done, busy } = batch;
  const [zipping, setZipping] = useState(false);
  const [problem, setProblem] = useState('');

  // Fetched as soon as there is a batch, not on every page view.
  useEffect(() => {
    loadZip().catch(() => undefined);
  }, []);

  const ready = rows.flatMap((r) => (r.out ? [{ size: r.file.size, out: r.out }] : []));
  const failed = rows.filter((r) => r.error).length;
  const before = ready.reduce((n, r) => n + r.size, 0);
  const after = ready.reduce((n, r) => n + r.out.blob.size, 0);

  const downloadAll = async () => {
    setZipping(true);
    setProblem('');
    try {
      const files = [];
      for (const r of ready) files.push({ name: r.out.name, bytes: new Uint8Array(await r.out.blob.arrayBuffer()) });
      downloadBlob(new Blob([await zipFiles(files)], { type: 'application/zip' }), zipName);
    } catch {
      setProblem('The ZIP could not be built. The images may be too large to hold in memory together, or the page may be offline. Download the files one at a time, or remove some and try again.');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="min-w-0 space-y-3">
      <p role="status" className="text-xs text-muted">
        {busy ? `${verb} ${done + 1} of ${rows.length}…` : `${plural(ready.length, 'image')} ready${failed ? `, ${failed} could not be processed` : ''}`}
      </p>
      <ul className="divide-y divide-line rounded-md border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-1 py-1.5 pl-3 pr-1.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-[13px] text-ink" title={r.file.name}>
                {r.file.name}
              </span>
              {r.error ? (
                <span className="block text-xs text-danger">{r.error}</span>
              ) : r.out ? (
                <span className="block text-xs text-muted">
                  {formatSize(r.file.size)} to {formatSize(r.out.blob.size)} · {change(r.file.size, r.out.blob.size)} · {r.out.width}×{r.out.height}
                </span>
              ) : (
                <span className="block text-xs text-muted">{formatSize(r.file.size)} · waiting</span>
              )}
            </span>
            {!r.error && <DownloadButton compact content={r.out?.blob ?? ''} fileName={r.out?.name ?? ''} label={`Download ${r.out?.name ?? r.file.name}`} title={`Download ${r.out?.name ?? r.file.name}`} />}
            <IconButton label={`Remove ${r.file.name}`} size="sm" onClick={() => batch.remove(r.id)}>
              <X className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </li>
        ))}
      </ul>
      {/* Two columns on a phone: a combined size such as 124.56 MB does not fit a third of 375 px. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Total before" value={ready.length ? formatSize(before) : '—'} />
        <Stat label="Total after" value={ready.length ? formatSize(after) : '—'} />
        <Stat className="col-span-2 sm:col-span-1" label="Saved" value={ready.length ? (after > before ? 'None' : pct.format(1 - after / before)) : '—'} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={downloadAll} loading={zipping} disabled={busy || ready.length === 0} icon={<Archive className="h-4 w-4" aria-hidden="true" />}>
          Download all as ZIP
        </Button>
        <Button variant="ghost" size="sm" onClick={batch.clear}>
          Remove all
        </Button>
      </div>
      {problem && <Callout tone="error">{problem}</Callout>}
    </div>
  );
}
