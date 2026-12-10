import { useMemo } from 'react';
import { PdfToolFrame } from '../../components/PdfToolFrame';
import { Callout, EmptyState, KeyValueList } from '../../ui';
import { readMetadata, removeMetadata } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';

// The logic is `readMetadata` and `removeMetadata` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

export default function RemovePdfMetadata() {
  const tool = usePdfTool('');
  const { doc } = tool;

  const rows = useMemo(() => {
    if (!doc) return [];
    const m = readMetadata(doc);
    return [
      { label: 'Title', value: m.title },
      { label: 'Author', value: m.author },
      { label: 'Subject', value: m.subject },
      { label: 'Keywords', value: m.keywords },
      { label: 'Creator', value: m.creator },
      { label: 'Producer', value: m.producer },
      { label: 'Created', value: m.created },
      { label: 'Modified', value: m.modified },
      { label: 'XMP metadata', value: m.xmp ? 'Present' : 'None', mono: false },
    ];
  }, [doc]);

  return (
    <PdfToolFrame
      id="remove_pdf_metadata"
      title="Remove metadata"
      tool={tool}
      action="Remove metadata"
      suffix="no-metadata"
      ready
      onRun={() => tool.run(removeMetadata)}
      aside={
        <div>
          <p id="rm-current" className="mb-1.5 text-xs font-medium text-muted">
            In this file now
          </p>
          <div role="region" aria-labelledby="rm-current" className="rounded-md border border-line bg-surface">
            {rows.length ? <KeyValueList items={rows} /> : <EmptyState>{tool.busy ? 'Reading…' : 'Title, author, dates and the software that made the file appear here'}</EmptyState>}
          </div>
        </div>
      }
    >
      <Callout>
        The copy has no document properties (title, author, subject, keywords, creator, producer, dates or custom fields), no XMP metadata and no file identifier. The pages are not changed, so names in the text, comments, form
        entries, attachments and data inside images such as a photo’s EXIF all stay.
      </Callout>
    </PdfToolFrame>
  );
}
