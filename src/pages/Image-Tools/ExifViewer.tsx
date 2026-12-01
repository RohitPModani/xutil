import { useEffect, useMemo, useState } from 'react';
import exifr from 'exifr';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, DownloadButton, EmptyState, FileDrop, formatSize, KeyValueList, Output, Panel, Stat, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { allTagRows, formatCoordinates, hasGps, sniffImage, stripJpegMetadata, stripPngMetadata, summariseTags, type Size } from '../../utils/media';
import { fileBaseName } from '../../utils/text';

const ACCEPT = 'image/jpeg,image/png,image/heic,image/heif,image/avif,image/tiff,.jpg,.jpeg,.png,.heic,.heif,.avif,.tif,.tiff';

interface Info {
  file: File;
  bytes: Uint8Array;
  /** Only JPEG and PNG can be cleaned; anything else exifr can read is view-only. */
  kind: 'jpeg' | 'png' | null;
  tags: Record<string, unknown>;
  /** EXIF orientation, 1 to 8; 1 when there is none. */
  orientation: number;
  size?: Size;
}

async function read(file: File): Promise<Info> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let tags: Record<string, unknown>;
  try {
    tags = ((await exifr.parse(bytes, { xmp: true, iptc: true })) as Record<string, unknown> | undefined) ?? {};
  } catch {
    throw new Error('That file could not be read. Metadata can be read from JPEG, PNG, HEIC, AVIF and TIFF files.');
  }
  const orientation = (await exifr.orientation(bytes).catch(() => undefined)) ?? 1;
  // Not every browser can decode HEIC or TIFF; the size then comes from the tags, if they have it.
  const size = await createImageBitmap(file).then(
    (bitmap) => {
      const s = { w: bitmap.width, h: bitmap.height };
      bitmap.close();
      return s;
    },
    () => undefined
  );
  return { file, bytes, kind: sniffImage(bytes), tags, orientation, size };
}

export default function ExifViewer() {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [keepRotation, setKeepRotation] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // A new file clears everything read from the last one before it is parsed.
    setInfo(null);
    setError('');
    setKeepRotation(true);
    if (!file) return;
    let live = true;
    setBusy(true);
    read(file)
      .then((i) => live && setInfo(i))
      .catch((e: unknown) => live && setError(getErrorMessage(e, 'Could not read the file.')))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [file]);

  const summary = useMemo(() => (info ? summariseTags(info.tags, info.size) : []), [info]);
  const everything = useMemo(() => (info ? allTagRows(info.tags) : []), [info]);
  const tagCount = info ? Object.keys(info.tags).length : 0;
  const located = info && hasGps(info.tags) ? formatCoordinates(info.tags.latitude as number, info.tags.longitude as number) : '';
  const rotated = (info?.orientation ?? 1) > 1;

  const cleaned = useMemo(() => {
    if (!info?.kind) return null;
    try {
      const out = info.kind === 'jpeg' ? stripJpegMetadata(info.bytes, keepRotation ? info.orientation : 1) : stripPngMetadata(info.bytes);
      return { blob: new Blob([out], { type: info.kind === 'jpeg' ? 'image/jpeg' : 'image/png' }), error: '' };
    } catch (e) {
      return { blob: null, error: getErrorMessage(e, 'Could not remove the metadata.') };
    }
  }, [info, keepRotation]);

  const removed = info && cleaned?.blob ? info.bytes.length - cleaned.blob.size : 0;
  const outName = info ? `${fileBaseName(info.file.name)}-clean.${info.kind === 'png' ? 'png' : 'jpg'}` : 'image-clean.jpg';

  return (
    <ToolPage id="exif">
      <Panel title="Read">
        <div className="space-y-3">
          <FileDrop accept={ACCEPT} label="Choose a photo" hint="JPEG, PNG, HEIC, AVIF or TIFF" maxSizeMB={25} file={file} onFile={setFile} onClear={() => setFile(null)} />
          {located && (
            <Callout tone="info">
              <strong className="font-semibold">This photo records where it was taken:</strong> <span className="font-mono text-[13px]">{located}</span>. Anyone who receives the file can read that position. Remove the metadata below before sharing it if that matters.
            </Callout>
          )}
          <Output label={info ? `Summary · ${tagCount.toLocaleString()} tags in the file` : 'Summary'} copyText={summary.map((r) => `${r.label}: ${r.value}`).join('\n')}>
            {summary.length ? <KeyValueList items={summary} /> : <EmptyState>{busy ? 'Reading…' : info ? 'This file has no metadata.' : 'Camera, lens, exposure, date and location appear here'}</EmptyState>}
          </Output>
          {everything.length > 0 && (
            <details className="rounded-md border border-line bg-surface">
              <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted">All {everything.length.toLocaleString()} tags</summary>
              <KeyValueList items={everything} className="thin-scroll max-h-96 overflow-y-auto border-t border-line" />
            </details>
          )}
          {error && <Callout tone="error">{error}</Callout>}
        </div>
      </Panel>

      <Panel title="Remove">
        <TwoPane>
          <div className="space-y-3 text-sm text-ink">
            <p>
              The cleaned copy has the same pixels: the image data is copied byte for byte, not re-compressed. From a JPEG the EXIF, XMP, IPTC, thumbnail and other application segments go, with comments and anything stored after the end of the image; only the JFIF header, the ICC colour profile and the Adobe colour marker stay. From a PNG the <code className="font-mono text-[13px]">eXIf</code>, text and time chunks go.
            </p>
            {info?.kind === 'jpeg' && rotated && (
              <>
                <Checkbox label="Keep the rotation" checked={keepRotation} onChange={(e) => setKeepRotation(e.target.checked)} />
                <p className="text-xs text-muted">
                  This photo is stored turned and relies on its EXIF Orientation tag to display upright. Kept on its own, that tag is 36 bytes and says nothing else. Untick to remove it too; the picture will then display turned.
                </p>
              </>
            )}
            {info?.kind === 'png' && rotated && <Callout tone="info">This PNG stores its rotation in the metadata being removed, so the cleaned copy will display unrotated.</Callout>}
            {info && !info.kind && <Callout tone="info">Metadata can be removed from JPEG and PNG files only. This file can be read here but not cleaned.</Callout>}
            {cleaned?.error && <Callout tone="error">{cleaned.error}</Callout>}
            {cleaned?.blob && removed === 0 && <Callout tone="info">Nothing to remove: this file has no metadata segments.</Callout>}
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Original" value={info ? formatSize(info.bytes.length) : '—'} />
              <Stat label="Cleaned" value={cleaned?.blob ? formatSize(cleaned.blob.size) : '—'} />
              <Stat label="Removed" value={cleaned?.blob ? formatSize(removed) : '—'} />
            </div>
            <DownloadButton content={cleaned?.blob ?? ''} fileName={outName} mime={info?.kind === 'png' ? 'image/png' : 'image/jpeg'} variant="primary" size="md" loading={busy} label={cleaned?.blob ? `Download ${outName}` : 'Download cleaned copy'} />
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
