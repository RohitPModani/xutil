import { useState } from 'react';
import { PagesField, PdfToolFrame } from '../../components/PdfToolFrame';
import { ColorInput, Field, Input, RangeInput, Segmented } from '../../ui';
import { hexToRgb, isHex } from '../../utils/color';
import { pagesOrAll, watermarkPdf, watermarkTextError, type WatermarkOptions } from '../../utils/pdf';
import { usePdfTool } from '../../utils/usePdfTool';

// The logic is `watermarkTextError`, `pageFrame` and `watermarkPdf` in src/utils/pdf.ts, checked by scripts/check-pdf-pages.mjs.

type Layout = WatermarkOptions['layout'];

export default function WatermarkPdf() {
  const [text, setText] = useState('DRAFT');
  const [layout, setLayout] = useState<Layout>('centre');
  const [size, setSize] = useState(60);
  const [colour, setColour] = useState('#808080');
  const [opacity, setOpacity] = useState(30);
  const [angle, setAngle] = useState(45);
  const [expression, setExpression] = useState('');
  const tool = usePdfTool(JSON.stringify([text, layout, size, colour, opacity, angle, expression]));

  const selection = tool.doc ? pagesOrAll(expression, tool.pageCount) : null;
  const textError = watermarkTextError(text);
  const colourOk = isHex(colour);
  const { r, g, b } = hexToRgb(colourOk ? colour : '#000000');

  return (
    <PdfToolFrame
      id="watermark_pdf"
      title="Watermark"
      tool={tool}
      action="Add watermark"
      suffix="watermarked"
      ready={!textError && colourOk && Boolean(selection?.pages)}
      onRun={() => tool.run((bytes) => watermarkPdf(bytes, { text, pages: selection?.pages ?? [], size, color: [r / 255, g / 255, b / 255], opacity: opacity / 100, angle, layout }))}
    >
      <Field label="Text" htmlFor="wm-text" error={textError || undefined}>
        <Input id="wm-text" mono={false} value={text} onChange={(e) => setText(e.target.value)} placeholder="DRAFT" maxLength={200} autoComplete="off" />
      </Field>
      <Field label="Layout" hint={layout === 'tile' ? 'Repeated across the whole page.' : 'Once, in the middle of the page.'}>
        <Segmented
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'centre', label: 'Centred' },
            { value: 'tile', label: 'Tiled' },
          ]}
        />
      </Field>
      <Field label="Font size (pt)" htmlFor="wm-size">
        <RangeInput id="wm-size" label="Font size" min={8} max={200} value={size} onChange={setSize} />
      </Field>
      <Field label="Rotation (degrees)" htmlFor="wm-angle" hint="Anticlockwise from level. 45 runs from bottom left to top right; 0 is level.">
        <RangeInput id="wm-angle" label="Rotation" min={-90} max={90} value={angle} onChange={setAngle} />
      </Field>
      <Field label="Opacity (%)" htmlFor="wm-opacity">
        <RangeInput id="wm-opacity" label="Opacity" min={5} max={100} value={opacity} onChange={setOpacity} />
      </Field>
      <Field label="Colour" htmlFor="wm-colour" error={colourOk ? undefined : 'Use a six-digit hex colour, for example #808080.'}>
        <ColorInput id="wm-colour" label="Colour" value={colour} onChange={setColour} placeholder="#808080" />
      </Field>
      <PagesField id="wm-pages" value={expression} onChange={setExpression} selection={selection} />
    </PdfToolFrame>
  );
}
