import { useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import useDebounce from '../../hooks/useDebounce';
import { Button, Callout, DownloadButton, EmptyState, Field, Panel, Segmented, Select, TextArea, TwoPane } from '../../ui';
import { canvasBlob, CHECKERBOARD, newCanvas } from '../../utils/canvas';
import { downloadBlob } from '../../utils/download';
import { getErrorMessage } from '../../utils/errors';
import { capSize, svgSize } from '../../utils/media';

/* ---- Examples, errors and sizing (pure; exercised by scripts/check-requested3.mjs) */

const EXAMPLES: [name: string, code: string][] = [
  ['Flowchart', `flowchart TD
    A[Start] --> B{Is it working?}
    B -- Yes --> C[Ship it]
    B -- No --> D[Read the logs]
    D --> B`],
  ['Sequence diagram', `sequenceDiagram
    participant Browser
    participant Server
    Browser->>Server: GET /api/items
    Server-->>Browser: 200 OK
    Browser->>Server: POST /api/items
    Server-->>Browser: 201 Created`],
  ['Class diagram', `classDiagram
    class Animal {
        +String name
        +int age
        +makeSound() void
    }
    class Dog {
        +fetch() void
    }
    class Cat {
        +climb() void
    }
    Animal <|-- Dog
    Animal <|-- Cat`],
  ['State diagram', `stateDiagram-v2
    [*] --> Draft
    Draft --> Review : submit
    Review --> Draft : request changes
    Review --> Published : approve
    Published --> [*]`],
  ['Entity relationship', `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE_ITEM : contains
    PRODUCT ||--o{ LINE_ITEM : "appears in"
    CUSTOMER {
        int id PK
        string name
        string email
    }
    ORDER {
        int id PK
        int customer_id FK
        date placed_on
    }`],
  ['Gantt chart', `gantt
    title Release plan
    dateFormat YYYY-MM-DD
    section Build
    Design      :done, des, 2025-01-06, 5d
    Development :active, dev, after des, 10d
    section Ship
    Testing     :test, after dev, 5d
    Release     :milestone, rel, after test, 0d`],
  ['Pie chart', `pie title Browser share
    "Chrome" : 64
    "Safari" : 19
    "Firefox" : 4
    "Other" : 13`],
];

/**
 * Mermaid counts lines after it strips front matter, %%{…}%% directives,
 * %% comment lines (with any blank lines just above them) and leading blank
 * lines. This walks the editor text the same way and returns the editor line
 * for Mermaid's line `reported`.
 */
function sourceLine(source: string, reported: number): number {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  if (/^---\s*$/.test(lines[0] ?? '')) {
    const end = lines.findIndex((l, j) => j > 0 && /^---\s*$/.test(l));
    if (end > 0) i = end + 1;
  }
  const isComment = (l: string) => /^\s*%%(?!\{)./.test(l);
  const isDirective = (l: string) => /^\s*%%\{.*\}%%\s*$/.test(l);
  let seen = 0;
  let started = false;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (isComment(l)) continue;
    if (!l.trim()) {
      // A blank line goes with a comment line that follows it, and before the diagram starts it is trimmed away.
      const next = lines.slice(i + 1).find((n) => n.trim());
      if (!started || (next !== undefined && isComment(next))) continue;
    }
    if (!started && isDirective(l)) continue;
    started = true;
    if (++seen === reported) return i + 1;
  }
  return lines.length;
}

/** Turns a Mermaid error into a message whose line numbers refer to the editor, plus the first such line. */
function describeError(err: unknown, source: string): { line: number | null; message: string } {
  const raw = getErrorMessage(err, 'The diagram could not be drawn.');
  if (/^No diagram type detected/i.test(raw)) {
    return { line: 1, message: 'No diagram type was recognised. The first line has to name one, such as flowchart TD, sequenceDiagram or pie.' };
  }
  const hash = (err as { hash?: { loc?: { first_line?: number } } } | null)?.hash;
  let line: number | null = hash?.loc?.first_line ?? null;
  const message = raw.replace(/\bline (\d+)/g, (_, n: string) => {
    line ??= Number(n);
    return `line ${sourceLine(source, Number(n))}`;
  });
  return { line: line === null ? null : sourceLine(source, line), message };
}

interface SizedSvg {
  svg: string;
  w: number;
  h: number;
}

/**
 * Mermaid draws `width="100%"` with a max-width style, which an <img> or an
 * SVG file opened on its own cannot size from. This sets a fixed width and
 * height from the viewBox, and an optional background colour.
 */
function sizeSvg(svg: string, background: string | null): SizedSvg | null {
  const open = /<svg\b[^>]*>/.exec(svg);
  if (!open) return null;
  const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(open[0])?.[1] ?? null;
  const natural = svgSize({ width: attr('width'), height: attr('height'), viewBox: attr('viewBox') });
  const w = Math.ceil(natural.w);
  const h = Math.ceil(natural.h);
  const tag = open[0]
    .replace(/\s(?:width|height|style)="[^"]*"/g, '')
    .replace(/^<svg/, `<svg width="${w}" height="${h}"${background ? ` style="background-color: ${background}"` : ''}`);
  // Serialised as HTML, labels can carry &nbsp;, which is not an XML entity and stops an SVG file from loading.
  const body = svg.slice(open.index + open[0].length).replace(/&nbsp;/g, '&#160;');
  return { svg: svg.slice(0, open.index) + tag + body, w, h };
}

/** Pixel size of a PNG at `scale`, kept within what browsers can draw. */
const exportSize = (w: number, h: number, scale: number) => capSize(Math.ceil(w * scale), Math.ceil(h * scale));

/* ---- Page ---------------------------------------------------------------- */

type Theme = 'default' | 'dark' | 'neutral' | 'forest';
const THEMES: { value: Theme; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'dark', label: 'Dark' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'forest', label: 'Forest' },
];
type Scale = '1' | '2' | '3';
type Background = 'transparent' | 'white';

// Settings a diagram's own front matter or %%{init}%% directive may not change.
const SECURE = ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'maxEdges', 'htmlLabels'];

let renderCount = 0;

/** Loads Mermaid on first use (it is large) and draws one diagram to an SVG string. */
async function renderDiagram(source: string, theme: Theme): Promise<string> {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    suppressErrorRendering: true,
    secure: SECURE,
    theme,
  });
  const { svg } = await mermaid.render(`xutil-mermaid-${++renderCount}`, source);
  return svg;
}

export default function MermaidEditor() {
  const [text, setText] = useState(EXAMPLES[0][1]);
  const [theme, setTheme] = useState<Theme>('default');
  const [scale, setScale] = useState<Scale>('2');
  const [background, setBackground] = useState<Background>('white');
  const [raw, setRaw] = useState('');
  const [error, setError] = useState<{ line: number | null; message: string } | null>(null);
  const [busy, setBusy] = useState(true);
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);

  const source = useDebounce(text, 300);

  useEffect(() => {
    if (!source.trim()) {
      setRaw('');
      setError(null);
      setBusy(false);
      return;
    }
    let live = true;
    setBusy(true);
    renderDiagram(source, theme)
      .then((svg) => {
        if (!live) return;
        setRaw(svg);
        setError(null);
      })
      .catch((e: unknown) => live && setError(describeError(e, source)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [source, theme]);

  const sized = useMemo(() => (raw ? sizeSvg(raw, background === 'white' ? '#ffffff' : null) : null), [raw, background]);

  // The preview is an <img>, so nothing in the SVG can run script or style the page.
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!sized) {
      setUrl('');
      return;
    }
    const u = URL.createObjectURL(new Blob([sized.svg], { type: 'image/svg+xml' }));
    setUrl(u);
    setExportError('');
    return () => URL.revokeObjectURL(u);
  }, [sized]);

  const png = sized ? exportSize(sized.w, sized.h, Number(scale)) : null;

  const downloadPng = async () => {
    if (!sized || !png || !url) return;
    setExporting(true);
    setExportError('');
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const { canvas, ctx } = newCanvas(png.w, png.h);
      if (background === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, png.w, png.h);
      }
      ctx.drawImage(img, 0, 0, png.w, png.h);
      downloadBlob(await canvasBlob(canvas, 'image/png'), `diagram@${scale}x.png`, 'image/png');
    } catch (e) {
      setExportError(getErrorMessage(e, 'The PNG could not be made.'));
    } finally {
      setExporting(false);
    }
  };

  const pending = text !== source || busy;

  return (
    <ToolPage id="mermaid">
      <Panel title="Diagram">
        <TwoPane>
          <div className="space-y-4">
            <Field label="Start from an example" htmlFor="mm-example" hint="Replaces the text in the editor.">
              <Select
                id="mm-example"
                value=""
                onChange={(e) => {
                  if (e.target.value) setText(EXAMPLES[Number(e.target.value)][1]);
                }}
              >
                <option value="">Choose an example…</option>
                {EXAMPLES.map(([name], i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mermaid code" htmlFor="mm-code" error={error ? (error.line ? `Syntax error on line ${error.line}.` : 'The diagram could not be drawn.') : undefined}>
              <TextArea id="mm-code" value={text} onChange={(e) => setText(e.target.value)} rows={16} autoSize={false} autoFocus sample placeholder={'flowchart TD\n    A --> B'} />
            </Field>
            {error && (
              <Callout tone="error">
                <pre className="thin-scroll overflow-x-auto whitespace-pre font-mono text-xs">{error.message}</pre>
              </Callout>
            )}
          </div>

          <div className="space-y-4">
            <Field label="Theme">
              <Segmented label="Theme" value={theme} onChange={setTheme} options={THEMES} />
            </Field>
            <div
              aria-busy={pending}
              className="thin-scroll relative flex h-[28rem] items-center justify-center overflow-auto rounded-md border border-line bg-surface p-3"
              style={background === 'transparent' ? CHECKERBOARD : undefined}
            >
              {url && sized ? (
                <img
                  src={url}
                  alt="Diagram preview"
                  width={sized.w}
                  height={sized.h}
                  onError={() => setExportError('The browser could not display this SVG, so it cannot be exported as a PNG either.')}
                  className={`m-auto h-auto max-w-full ${error ? 'opacity-40' : ''}`}
                />
              ) : (
                <EmptyState>{pending ? 'Drawing…' : 'The diagram appears here'}</EmptyState>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              <Field label="Background">
                <Segmented
                  label="Background"
                  value={background}
                  onChange={setBackground}
                  options={[
                    { value: 'white', label: 'White' },
                    { value: 'transparent', label: 'Transparent' },
                  ]}
                />
              </Field>
              <Field label="PNG scale" hint={png ? `${png.w}×${png.h} px${png.capped ? ', reduced to fit the browser limit' : ''}` : ' '}>
                <Segmented
                  label="PNG scale"
                  value={scale}
                  onChange={setScale}
                  options={[
                    { value: '1', label: '1×' },
                    { value: '2', label: '2×' },
                    { value: '3', label: '3×' },
                  ]}
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={downloadPng} disabled={!sized} loading={exporting}>
                Download PNG
              </Button>
              <DownloadButton content={sized?.svg ?? ''} fileName="diagram.svg" mime="image/svg+xml" label="Download SVG" variant="secondary" size="md" />
            </div>
            {exportError && <Callout tone="error">{exportError}</Callout>}
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
