import { useState } from 'react';
import { PdfToolFrame } from '../../components/PdfToolFrame';
import { Field, Input } from '../../ui';
import { keepPages, pagesToKeep, parsePageRanges } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';
import { plural } from '../../utils/text';

// The logic is `pagesToKeep` and `keepPages` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

export default function DeletePdfPages() {
  const [expression, setExpression] = useState('');
  const tool = usePdfTool(expression);
  const { pageCount } = tool;

  const removal = tool.doc && expression.trim() ? parsePageRanges(expression, pageCount) : null;
  const kept = removal?.pages ? pagesToKeep(removal.pages, pageCount) : null;
  const pages = kept?.pages;

  return (
    <PdfToolFrame
      id="delete_pdf_pages"
      title="Delete pages"
      tool={tool}
      action={pages ? `Delete ${plural(pageCount - pages.length, 'page')}` : 'Delete pages'}
      suffix="pages-deleted"
      ready={Boolean(pages)}
      onRun={() => tool.run((bytes) => keepPages(bytes, pages ?? []))}
    >
      <Field
        label="Pages to delete"
        htmlFor="dp-pages"
        error={removal?.error ?? kept?.error}
        hint={pages ? `Deletes ${plural(pageCount - pages.length, 'page')} and keeps ${pages.length.toLocaleString()}.` : 'Pages and ranges separated by commas. 8- runs to the last page and -3 starts at the first.'}
      >
        <Input id="dp-pages" value={expression} onChange={(e) => setExpression(e.target.value)} placeholder="2, 5-7" inputMode="text" autoComplete="off" />
      </Field>
    </PdfToolFrame>
  );
}
