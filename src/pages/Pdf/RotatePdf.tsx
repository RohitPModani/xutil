import { useState } from 'react';
import { PagesField, PdfToolFrame } from '../../components/PdfToolFrame';
import { Field, Segmented } from '../../ui';
import { pagesOrAll, rotatePdf } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';

// The logic is `rotatePdf` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

type Turn = '90' | '180' | '270';

export default function RotatePdf() {
  const [turn, setTurn] = useState<Turn>('90');
  const [expression, setExpression] = useState('');
  const tool = usePdfTool(`${turn}|${expression}`);
  const selection = tool.doc ? pagesOrAll(expression, tool.pageCount) : null;

  return (
    <PdfToolFrame
      id="rotate_pdf"
      title="Rotate"
      tool={tool}
      action="Rotate"
      suffix="rotated"
      ready={Boolean(selection?.pages)}
      onRun={() => tool.run((bytes) => rotatePdf(bytes, selection?.pages ?? [], Number(turn)))}
    >
      <Field label="Turn clockwise by" hint="Added to any rotation a page already has. 270° is a quarter turn anticlockwise.">
        <Segmented
          label="Turn clockwise by"
          value={turn}
          onChange={setTurn}
          options={[
            { value: '90', label: '90°' },
            { value: '180', label: '180°' },
            { value: '270', label: '270°' },
          ]}
        />
      </Field>
      <PagesField id="rp-pages" value={expression} onChange={setExpression} selection={selection} />
    </PdfToolFrame>
  );
}
