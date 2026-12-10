import { useState } from 'react';
import { PdfToolFrame } from '../../components/PdfToolFrame';
import { Field, Input, RangeInput, Select } from '../../ui';
import { addPageNumbers, mmToPt, pageNumberLabels, type NumberFormat, type NumberPosition } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';

// The logic is `pageNumberLabels`, `pageFrame` and `addPageNumbers` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

const POSITIONS: { value: NumberPosition; label: string }[] = [
  { value: 'bottom-centre', label: 'Bottom centre' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'top-centre', label: 'Top centre' },
  { value: 'top-left', label: 'Top left' },
  { value: 'top-right', label: 'Top right' },
];
const FORMATS: { value: NumberFormat; label: string }[] = [
  { value: 'n', label: '1' },
  { value: 'n-of', label: '1 / N' },
  { value: 'page-n', label: 'Page 1' },
  { value: 'page-n-of', label: 'Page 1 of N' },
];
const MAX_START = 999999;

/** A whole number from `min` to `max`, or null. */
const wholeNumber = (text: string, min: number, max: number) => {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export default function AddPageNumbersToPdf() {
  const [position, setPosition] = useState<NumberPosition>('bottom-centre');
  const [format, setFormat] = useState<NumberFormat>('n');
  const [startText, setStartText] = useState('1');
  const [firstPageText, setFirstPageText] = useState('1');
  const [size, setSize] = useState(11);
  const [margin, setMargin] = useState(10);
  const tool = usePdfTool([position, format, startText, firstPageText, size, margin].join('|'));
  const { doc, pageCount } = tool;

  const start = wholeNumber(startText, 0, MAX_START);
  const firstPage = wholeNumber(firstPageText, 1, Math.max(1, pageCount));
  const ready = start !== null && firstPage !== null;
  const labels = doc && ready ? pageNumberLabels(pageCount, { format, start, firstPage }) : [];

  return (
    <PdfToolFrame
      id="add_page_numbers_to_pdf"
      title="Page numbers"
      tool={tool}
      action="Add page numbers"
      suffix="numbered"
      ready={ready}
      onRun={() => ready && tool.run((bytes) => addPageNumbers(bytes, { position, format, start, firstPage, size, margin: mmToPt(margin) }))}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Position" htmlFor="pn-position">
          <Select id="pn-position" value={position} onChange={(e) => setPosition(e.target.value as NumberPosition)}>
            {POSITIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Format" htmlFor="pn-format">
          <Select id="pn-format" value={format} onChange={(e) => setFormat(e.target.value as NumberFormat)}>
            {FORMATS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Start number" htmlFor="pn-start" error={start === null ? `Use a whole number from 0 to ${MAX_START.toLocaleString()}, for example 1.` : undefined}>
          <Input id="pn-start" type="number" min={0} max={MAX_START} step={1} inputMode="numeric" value={startText} onChange={(e) => setStartText(e.target.value)} />
        </Field>
        <Field
          label="First page to number"
          htmlFor="pn-first"
          error={firstPage === null ? (doc ? `Use a page from 1 to ${pageCount.toLocaleString()}.` : 'Use a whole number, 1 or more.') : undefined}
          hint="2 skips a cover page."
        >
          <Input id="pn-first" type="number" min={1} max={Math.max(1, pageCount)} step={1} inputMode="numeric" value={firstPageText} onChange={(e) => setFirstPageText(e.target.value)} />
        </Field>
      </div>
      {labels.length > 0 && firstPage !== null && (
        <p className="text-xs text-muted">
          Page {firstPage} will read <span className="font-mono text-ink">{labels[firstPage - 1]}</span>
          {pageCount > firstPage && (
            <>
              {' '}
              and the last page <span className="font-mono text-ink">{labels[pageCount - 1]}</span>
            </>
          )}
          . N is the number on the last page.
        </p>
      )}
      <Field label="Font size (pt)" htmlFor="pn-size">
        <RangeInput id="pn-size" label="Font size" min={6} max={48} value={size} onChange={setSize} />
      </Field>
      <Field label="Margin from the edge (mm)" htmlFor="pn-margin">
        <RangeInput id="pn-margin" label="Margin" min={0} max={50} value={margin} onChange={setMargin} />
      </Field>
    </PdfToolFrame>
  );
}
