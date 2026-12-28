import { useDeferredValue, useEffect, useId, useMemo, useState, type ComponentType } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp, Sparkles, X } from 'lucide-react';
import type { Asked } from './Ask';
import { ToolFrame } from './ToolFrame';
import { Button, Callout, Checkbox, ClearButton, ColorInput, DownloadButton, Field, FileDrop, GenerateButton, IconButton, Input, KeyValueList, Output, Panel, PreviewBox, Select, TextArea, CopyButton, formatSize } from '../ui';
import { CHECKERBOARD } from '../utils/canvas';
import { downloadBlob } from '../utils/download';
import { zipFiles } from '../utils/zip';
import { toolById } from '../data/tools';
import { getErrorMessage } from '../utils/errors';
import { cellCopy, cellText, defaults, explain, fromLink, readFields, toLink, visible, type Cell, type FieldDef, type Out, type Raw, type Spec } from '../specs/engine';
import { prefill } from '../specs/prefill';

/** One field of a spec, drawn with the shared form controls. */
export function SpecField({ field: f, id, value, error, onChange, autoFocus }: { field: FieldDef; id: string; value: string; error?: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  if (f.type === 'check') return <Checkbox id={id} label={f.label} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked ? '1' : '')} className="min-h-9 self-end" />;
  return (
    <Field label={f.optional ? `${f.label} (optional)` : f.label} htmlFor={id} hint={f.hint} error={error} className={f.type === 'area' ? 'sm:col-span-2' : undefined}>
      {f.type === 'area' ? (
        <TextArea id={id} value={value} onChange={(e) => onChange(e.target.value)} sample={f.sample} placeholder={f.placeholder ?? f.sample} rows={f.rows ?? 7} stats autoFocus={autoFocus} autoSize={value.length < 200_000} />
      ) : f.type === 'select' ? (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {f.options!.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      ) : f.type === 'color' ? (
        <ColorInput id={id} label={f.label} value={value} onChange={onChange} />
      ) : (
        <Input
          id={id}
          type={f.type === 'num' || f.type === 'text' ? 'text' : f.type}
          inputMode={f.type === 'num' ? (f.min !== undefined && f.min >= 0 && f.int ? 'numeric' : 'decimal') : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={f.placeholder}
          autoComplete="off"
          spellCheck={false}
        />
      )}
    </Field>
  );
}

const MAX_ROWS = 1000;

export function SpecTable({ table }: { table: NonNullable<Out['table']> }) {
  const id = useId();
  const tsv = useMemo(() => [table.head, ...table.rows.map((r) => r.map(cellCopy))].map((r) => r.join('\t')).join('\n'), [table]);
  const csv = useMemo(() => [table.head, ...table.rows.map((r) => r.map(cellCopy))].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n'), [table]);
  return (
    <div>
      <div className="mb-1.5 flex min-h-7 items-center justify-between gap-3">
        <span id={id} className="text-xs font-medium text-muted">
          {table.caption ?? 'Table'}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <CopyButton text={tsv} />
          <DownloadButton content={csv} fileName="table.csv" mime="text/csv" label="CSV" />
        </div>
      </div>
      {/* Focusable so the overflow can be scrolled from the keyboard. */}
      <div role="region" aria-labelledby={id} tabIndex={0} className="thin-scroll max-h-[28rem] overflow-auto rounded-md border border-line">
        <table className="w-full text-left text-[13px]">
          <thead className="sticky top-0 bg-surface text-xs text-muted">
            <tr>
              {table.head.map((h, i) => (
                <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line font-mono">
            {table.rows.slice(0, MAX_ROWS).map((r, i) => (
              <tr key={i}>
                {r.map((c: Cell, j) => (
                  <td key={j} className="whitespace-nowrap px-3 py-1.5 tabular-nums">
                    {cellText(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > MAX_ROWS && <p className="mt-1.5 text-xs text-muted">Showing the first {MAX_ROWS.toLocaleString()} of {table.rows.length.toLocaleString()} rows. Copy and CSV include them all.</p>}
    </div>
  );
}

const zipAll = async (files: NonNullable<Out['files']>) =>
  downloadBlob(new Blob([(await zipFiles(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) }))))) as BlobPart]), 'files.zip');

function ResultFiles({ files }: { files: NonNullable<Out['files']> }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = files.map((f) => URL.createObjectURL(f.blob));
    setUrls(made);
    // Not at once: a preview of the last result may still be loading.
    return () => void setTimeout(() => made.forEach((u) => URL.revokeObjectURL(u)), 10_000);
  }, [files]);
  // Only the first few get a preview: a grid of a thousand slices would decode them all.
  const show = (type: string, i: number) => i < 24 && urls[i] && (/^image\//.test(type) || /^(audio|video)\//.test(type));
  return (
    <div>
      {files.length > 1 && (
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted">{files.length.toLocaleString()} files</span>
          <Button size="sm" onClick={() => void zipAll(files)}>
            Download all as ZIP
          </Button>
        </div>
      )}
      <ul className={files.length > 1 ? 'thin-scroll grid max-h-[36rem] grid-cols-2 gap-2 overflow-y-auto' : undefined}>
        {files.slice(0, 500).map((f, i) => (
          <li key={i} className="min-w-0 overflow-hidden rounded-md border border-line bg-panel">
            {show(f.blob.type, i) &&
              (/^image\//.test(f.blob.type) ? (
                <div className="flex justify-center p-2" style={CHECKERBOARD}>
                  <img src={urls[i]} alt={`Preview of ${f.name}`} className={files.length > 1 ? 'max-h-40 max-w-full object-contain' : 'max-h-[28rem] max-w-full object-contain'} />
                </div>
              ) : (
                <audio src={urls[i]} controls className="block w-full p-2" aria-label={f.name} />
              ))}
            <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5">
              <span className="min-w-0 truncate text-xs text-ink" title={f.name}>
                {f.name} <span className="text-muted">· {formatSize(f.blob.size)}</span>
              </span>
              <Button size="sm" variant={files.length > 1 ? 'ghost' : 'primary'} onClick={() => downloadBlob(f.blob, f.name)} aria-label={`Download ${f.name}`}>
                Download
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The chosen files: in order, since for joining and collages the order is the result. */
function Chosen({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  return (
    <ol className="thin-scroll mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-md border border-line">
      {files.map((f, i) => (
        <li key={i} className="flex items-center gap-2 py-0.5 pl-3 pr-1 text-xs">
          <span className="min-w-0 flex-1 truncate text-ink">{f.name}</span>
          <span className="shrink-0 text-muted">{formatSize(f.size)}</span>
          <IconButton size="sm" label={`Move ${f.name} up`} disabled={i === 0} onClick={() => onChange(files.map((x, j) => (j === i - 1 ? f : j === i ? files[i - 1] : x)))}>
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </IconButton>
          <IconButton size="sm" label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </IconButton>
        </li>
      ))}
    </ol>
  );
}

/** The row that answers the question, for large type. Beside a text or a drawing the rows are only its figures. */
const leadOf = (spec: Spec, out?: Out) => {
  if (!out?.rows || spec.lead === false || out.text !== undefined || out.svg || out.swatches || out.files?.length) return;
  const row = out.rows.find(([label]) => label === spec.lead) ?? out.rows[0];
  return row && cellText(row[1]).length <= 32 ? row : undefined;
};

type Row = NonNullable<Out['rows']>[number];

/** On a phone it stays at the bottom of the screen while the fields above it are filled in. */
function Answer({ row: [label, value] }: { row: Row }) {
  return (
    <div className="spec-answer">
      <div className="min-w-0" role="status">
        <p className="text-sm text-muted">{label}</p>
        <p className="text-2xl font-semibold tabular-nums tracking-tight text-ink [overflow-wrap:anywhere] md:text-3xl">{cellText(value) || '—'}</p>
      </div>
      <CopyButton text={cellCopy(value)} />
    </div>
  );
}

function SpecResult({ out, lead }: { out: Out; lead?: Row }) {
  const rows = out.rows?.filter((r) => r !== lead);
  return (
    <div className="min-w-0 space-y-4">
      {out.files && out.files.length > 0 && <ResultFiles files={out.files} />}
      {out.svg && (
        <div>
          <PreviewBox height="min-h-56" className="bg-panel">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(out.svg)}`} alt="Preview of the result" className="max-h-96 max-w-full" />
          </PreviewBox>
          <div className="mt-1.5 flex justify-end gap-1">
            <CopyButton text={out.svg} label="Copy SVG" />
            <DownloadButton content={out.svg} fileName="image.svg" mime="image/svg+xml" label="SVG" />
          </div>
        </div>
      )}
      {out.css && (
        <PreviewBox height="min-h-64" className="p-6">
          <div style={out.cssText === undefined ? { width: 160, height: 160, ...out.css } : out.css}>{out.cssText}</div>
        </PreviewBox>
      )}
      {out.swatches && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {out.swatches.map((s, i) => (
            <li key={i} className="overflow-hidden rounded-md border border-line bg-panel">
              <div className="h-14" style={{ backgroundColor: s.hex }} />
              <div className="flex items-center justify-between gap-1 px-2 py-1">
                <span className="min-w-0 truncate text-xs text-muted">
                  <span className="block font-mono text-ink">{s.hex}</span>
                  {s.label}
                </span>
                <CopyButton text={s.hex} label={`Copy ${s.hex}`} compact />
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length > 0 && (
        <KeyValueList className="rounded-md border border-line bg-surface" items={rows.map(([label, value]) => ({ label, value: cellText(value), copy: cellCopy(value) }))} />
      )}
      {out.text !== undefined && <Output label={out.textLabel ?? 'Result'} value={out.text} fileName={out.file} rows={Math.min(18, Math.max(4, out.text.split('\n', 20).length + 1))} />}
      {out.note && <Callout tone={out.tone ?? 'info'}>{out.note}</Callout>}
    </div>
  );
}

function SpecTool({ id, spec }: { id: string; spec: Spec }) {
  const uid = useId();
  const initial = useMemo(() => defaults(spec), [spec]);
  const { state, hash } = useLocation();
  const asked = (state as Asked | null)?.ask;
  const [filled, setFilled] = useState(() => (asked ? prefill(spec, asked) : null));
  const [linked, setLinked] = useState(() => !filled && fromLink(spec, hash));
  const [raw, setRaw] = useState<Raw>(filled || linked || initial);
  // A link pasted into the address bar while its tool is already open changes only the fragment.
  useEffect(() => {
    const got = fromLink(spec, hash);
    if (!got) return;
    setRaw(got);
    setLinked(got);
  }, [spec, hash]);
  const [nonce, setNonce] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [sampling, setSampling] = useState(false);
  const fast = useDeferredValue(raw);
  // Work on files takes long enough that it should wait for a pause in typing.
  const [slow, setSlow] = useState(raw);
  useEffect(() => {
    if (!spec.files) return;
    const t = setTimeout(() => setSlow(raw), 250);
    return () => clearTimeout(t);
  }, [spec, raw]);
  const deferred = spec.files ? slow : fast;
  const { errors, vals } = useMemo(() => readFields(spec, deferred), [spec, deferred]);

  // `run` may be async (Web Crypto, WASM), so a settled result is kept in state.
  const now = useMemo<{ out?: Out; wait?: Promise<Out>; error?: string }>(() => {
    void nonce;
    if (!vals || (spec.files && files.length < (spec.files.min ?? 1))) return {};
    try {
      const r = spec.run({ ...vals, files });
      return r instanceof Promise ? { wait: r } : { out: r };
    } catch (e) {
      return { error: getErrorMessage(e, 'That input could not be processed.') };
    }
  }, [spec, vals, files, nonce]);
  const [later, setLater] = useState<{ from?: Promise<Out>; out?: Out; error?: string }>({});
  useEffect(() => {
    const { wait } = now;
    if (!wait) return;
    let live = true;
    wait.then(
      (out) => live && setLater({ from: wait, out }),
      (e) => live && setLater({ from: wait, error: getErrorMessage(e, 'That input could not be processed.') })
    );
    return () => {
      live = false;
    };
  }, [now]);
  const settled = now.wait ? (later.from === now.wait ? later : {}) : now;
  // While files are worked on again, the last result stays in place.
  const stale = spec.files && now.wait && later.from !== now.wait ? later.out : undefined;
  const { out = stale, error } = settled as { out?: Out; error?: string };

  const fields = visible(spec, raw);
  const firstArea = fields.find((f) => f.type === 'area')?.k;
  const dirty = Object.keys(initial).some((k) => raw[k] !== initial[k]);
  const tool = toolById.get(id)!;
  const again = spec.action && <GenerateButton label={spec.action} onClick={() => setNonce((n) => n + 1)} disabled={!vals} />;
  const empty = !out && !error;
  const missing = spec.files ? (spec.files.min ?? 1) - files.length : 0;
  const lead = leadOf(spec, out);
  const body = (
    <div className={stale ? 'min-w-0 opacity-60' : 'min-w-0'} aria-busy={Boolean(stale)}>
      {out && <SpecResult out={out} lead={lead} />}
      {error && !firstArea && <Callout tone="error">{error}</Callout>}
      {(empty || (error && firstArea)) && (
        <div className="flex min-h-32 items-center justify-center rounded-md border border-dashed border-line px-4 text-center text-sm text-muted">
          {error || Object.keys(errors).length ? 'Fix the marked field to see the result.' : now.wait ? 'Working…' : missing > 0 ? (spec.files?.min && files.length ? `Add ${missing} more.` : 'Choose a file to see the result.') : 'The result appears here.'}
        </div>
      )}
    </div>
  );

  return (
    <ToolFrame id={id} seo={explain(tool.name, spec)} share={toLink(spec, raw)}>
      {spec.files && (
        <Panel
          title={spec.files.label ?? (spec.files.multiple ? 'Files' : 'File')}
          actions={
            <Button
              size="sm"
              variant="ghost"
              icon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              disabled={sampling}
              onClick={() => {
                setSampling(true);
                void spec.files!.sample().then(setFiles).finally(() => setSampling(false));
              }}
            >
              Try a sample
            </Button>
          }
        >
          <FileDrop
            accept={spec.files.accept}
            maxSizeMB={spec.files.maxMB ?? 50}
            hint={spec.files.hint}
            label={spec.files.multiple ? 'Choose files' : 'Choose a file'}
            file={spec.files.multiple ? null : (files[0] ?? null)}
            onFile={(f) => setFiles([f])}
            onFiles={spec.files.multiple ? (more) => setFiles((had) => [...had, ...more]) : undefined}
            onClear={() => setFiles([])}
          />
          {spec.files.multiple && files.length > 0 && <Chosen files={files} onChange={setFiles} />}
        </Panel>
      )}
      <Panel title={spec.files && 'Result'}>
        {filled && <p className="mb-3 text-[13px] text-muted">Filled in from “{asked}”.</p>}
        {linked && <p className="mb-3 text-[13px] text-muted">Filled in from the link you opened.</p>}
        {fields.length ? (
          <div className="spec-panes">
            <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 md:max-lg:grid-cols-1">
              {fields.map((f, i) => (
                <SpecField
                  key={f.k}
                  field={f}
                  id={`${uid}${f.k}`}
                  value={raw[f.k]}
                  error={errors[f.k] || (f.k === firstArea ? error : undefined)}
                  autoFocus={i === 0}
                  onChange={(value) => setRaw((r) => ({ ...r, [f.k]: value }))}
                />
              ))}
              {(spec.action || dirty) && (
                <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                  {again}
                  {dirty && <ClearButton size="md" label={firstArea ? 'Clear' : 'Reset'} onClick={() => { setRaw(initial); setFilled(null); setLinked(false); }} />}
                </div>
              )}
            </div>
            {lead && <Answer row={lead} />}
            {body}
          </div>
        ) : (
          <div className="space-y-4">
            {again}
            {lead && <Answer row={lead} />}
            {body}
          </div>
        )}
        {out?.table && (
          <div className="mt-5">
            <SpecTable table={out.table} />
          </div>
        )}
      </Panel>
    </ToolFrame>
  );
}

/** The page component for one spec; called once per tool by the registry's `load`. */
export function specPage(id: string, spec: Spec): ComponentType {
  const View = spec.view;
  if (View)
    return function LiveToolPage() {
      return (
        <ToolFrame id={id} seo={explain(toolById.get(id)!.name, spec)}>
          <View />
        </ToolFrame>
      );
    };
  return function SpecToolPage() {
    return <SpecTool id={id} spec={spec} />;
  };
}
