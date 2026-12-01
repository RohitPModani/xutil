import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import figlet from 'figlet';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, Checkbox, EmptyState, Field, Input, Output, Panel, Segmented, Select, TextArea, TwoPane, cn } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

/* ---- Fonts and formatting (pure; exercised by scripts/check-requested3.mjs) */

// Every font is bundled with the page and loaded on first use. Nothing is
// fetched from another site, and figlet is told never to try.
const FONTS = {
  Standard: () => import('figlet/importable-fonts/Standard.js'),
  Big: () => import('figlet/importable-fonts/Big.js'),
  Slant: () => import('figlet/importable-fonts/Slant.js'),
  Small: () => import('figlet/importable-fonts/Small.js'),
  'Small Slant': () => import('figlet/importable-fonts/Small Slant.js'),
  Banner3: () => import('figlet/importable-fonts/Banner3.js'),
  Doom: () => import('figlet/importable-fonts/Doom.js'),
  Shadow: () => import('figlet/importable-fonts/Shadow.js'),
  Block: () => import('figlet/importable-fonts/Block.js'),
  Graffiti: () => import('figlet/importable-fonts/Graffiti.js'),
  'Star Wars': () => import('figlet/importable-fonts/Star Wars.js'),
  'ANSI Shadow': () => import('figlet/importable-fonts/ANSI Shadow.js'),
  'ANSI Regular': () => import('figlet/importable-fonts/ANSI Regular.js'),
  '3D-ASCII': () => import('figlet/importable-fonts/3D-ASCII.js'),
  'Big Money-ne': () => import('figlet/importable-fonts/Big Money-ne.js'),
  Colossal: () => import('figlet/importable-fonts/Colossal.js'),
  Isometric1: () => import('figlet/importable-fonts/Isometric1.js'),
  Ogre: () => import('figlet/importable-fonts/Ogre.js'),
  'Calvin S': () => import('figlet/importable-fonts/Calvin S.js'),
} satisfies Record<string, () => Promise<{ default: string }>>;

type FontName = keyof typeof FONTS;
const FONT_NAMES = Object.keys(FONTS) as FontName[];

figlet.defaults({ fetchFontIfMissing: false });

async function loadFont(name: FontName) {
  if (figlet.loadedFonts().includes(name)) return;
  const { default: data } = await FONTS[name]();
  figlet.parseFont(name, data);
}

type Layout = 'default' | 'full' | 'fitted' | 'controlled smushing' | 'universal smushing';
const LAYOUTS: { value: Layout; label: string }[] = [
  { value: 'default', label: 'Font default' },
  { value: 'full', label: 'Full width (no overlap)' },
  { value: 'fitted', label: 'Fitted (letters touch)' },
  { value: 'controlled smushing', label: 'Controlled smushing' },
  { value: 'universal smushing', label: 'Universal smushing' },
];

/** The banner with trailing spaces and trailing blank rows removed. The font must be loaded. */
function banner(text: string, font: FontName, layout: Layout = 'default', width?: number, breakAtSpaces = false): string {
  const art = figlet.textSync(text, { font, horizontalLayout: layout, width, whitespaceBreak: breakAtSpaces });
  return art
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n+$/, '');
}

/** Characters in `text` the font has no drawing for; figlet leaves them out. */
function missingChars(text: string, font: FontName): string[] {
  const glyphs = figlet.figFonts[font];
  return [...new Set(Array.from(text.replace(/\s/g, '')))].filter((c) => !glyphs?.[c.codePointAt(0) ?? 0]);
}

type CommentStyle = 'none' | '//' | '#' | '/*';

/** Wraps the art as a code comment. In a block comment, "*\/" would end it early, so it becomes "* /". */
function asComment(art: string, style: CommentStyle): string {
  if (style === 'none' || !art) return art;
  const lines = art.split('\n');
  if (style === '/*') return ['/*', ...lines.map((l) => ` * ${l.replace(/\*\//g, '* /')}`.trimEnd()), ' */'].join('\n');
  return lines.map((l) => `${style} ${l}`.trimEnd()).join('\n');
}

/** Blank is no limit; otherwise a whole number of columns. */
function readWidth(s: string): number | undefined | null {
  if (!s.trim()) return undefined;
  const n = Number(s);
  return Number.isInteger(n) && n >= 20 && n <= 1000 ? n : null;
}

/* ---- Page ---------------------------------------------------------------- */

const COMMENTS: { value: CommentStyle; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: '//', label: '//' },
  { value: '#', label: '#' },
  { value: '/*', label: '/* */' },
];

const MAX_CHARS = 200;
const ART_BOX = 'thin-scroll relative overflow-x-auto px-3 py-2 font-mono text-[13px] leading-[1.15] text-ink';

export default function AsciiArtGenerator() {
  const [text, setText] = useState('Hello');
  const [font, setFont] = useState<FontName>('Standard');
  const [layout, setLayout] = useState<Layout>('default');
  const [widthText, setWidthText] = useState('80');
  const [breakAtSpaces, setBreakAtSpaces] = useState(true);
  const [comment, setComment] = useState<CommentStyle>('none');
  const [showAll, setShowAll] = useState(false);
  // Mirrors figlet's own font cache, so rendering waits for the font and re-runs once it is in.
  const [ready, setReady] = useState<ReadonlySet<string>>(() => new Set());
  const [loadError, setLoadError] = useState('');

  const input = useDeferredValue(text.slice(0, MAX_CHARS));
  const width = readWidth(widthText);

  useEffect(() => {
    let live = true;
    Promise.all((showAll ? FONT_NAMES : [font]).map(loadFont))
      .then(() => {
        if (!live) return;
        setReady(new Set(figlet.loadedFonts()));
        setLoadError('');
      })
      .catch((e: unknown) => live && setLoadError(getErrorMessage(e, 'A font could not be loaded.')));
    return () => {
      live = false;
    };
  }, [font, showAll]);

  const fontReady = ready.has(font);
  const art = useMemo(
    () => (fontReady && input.trim() && width !== null ? banner(input, font, layout, width, breakAtSpaces) : ''),
    [fontReady, input, font, layout, width, breakAtSpaces]
  );
  const output = asComment(art, comment);
  const missing = useMemo(() => (fontReady ? missingChars(input, font) : []), [fontReady, input, font]);

  const gallery = useMemo(() => {
    const line = input.split('\n')[0].slice(0, 24);
    return showAll ? FONT_NAMES.map((f) => ({ font: f, art: ready.has(f) && line.trim() ? banner(line, f) : '' })) : [];
  }, [showAll, input, ready]);

  return (
    <ToolPage id="ascii_art">
      <Panel title="Banner">
        <TwoPane>
          <div className="space-y-4">
            <Field label="Text" htmlFor="aa-text" hint={text.length > MAX_CHARS ? `Only the first ${MAX_CHARS} characters are drawn.` : 'A new line starts a new row of letters.'}>
              <TextArea id="aa-text" value={text} onChange={(e) => setText(e.target.value)} rows={2} mono={false} autoFocus />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Font" htmlFor="aa-font">
                <Select id="aa-font" value={font} onChange={(e) => setFont(e.target.value as FontName)}>
                  {FONT_NAMES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Letter spacing" htmlFor="aa-layout">
                <Select id="aa-layout" value={layout} onChange={(e) => setLayout(e.target.value as Layout)}>
                  {LAYOUTS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Maximum width (columns)" htmlFor="aa-width" error={width === null ? 'Enter a whole number from 20 to 1000, or leave it blank for no limit.' : undefined}>
                <Input id="aa-width" inputMode="numeric" value={widthText} onChange={(e) => setWidthText(e.target.value)} placeholder="No limit" />
              </Field>
              <div className="flex items-end pb-2">
                <Checkbox label="Wrap at spaces" checked={breakAtSpaces} onChange={(e) => setBreakAtSpaces(e.target.checked)} />
              </div>
            </div>
            <Field label="Wrap as a code comment">
              <Segmented label="Wrap as a code comment" value={comment} onChange={setComment} options={COMMENTS} />
            </Field>
          </div>
          <div className="space-y-3">
            <Output label={`ASCII art · ${font}`} copyText={output} fileName="ascii-art.txt">
              {output ? <pre className={cn(ART_BOX, 'min-h-[9rem]')}>{output}</pre> : <EmptyState>{!input.trim() ? 'Type some text' : width === null ? 'Fix the width to see the banner' : loadError ? 'The font did not load' : 'Loading the font…'}</EmptyState>}
            </Output>
            {missing.length > 0 && (
              <Callout>
                {font} has no drawing for {missing.slice(0, 12).join(' ')}, so {missing.length === 1 ? 'it is' : 'they are'} left out.
              </Callout>
            )}
            {loadError && <Callout tone="error">{loadError} Reload the page and try again.</Callout>}
          </div>
        </TwoPane>
      </Panel>

      <Panel
        title="Every font"
        actions={
          !showAll && (
            <Button size="sm" onClick={() => setShowAll(true)}>
              Preview every font
            </Button>
          )
        }
      >
        {showAll ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {gallery.map((g) => (
              <li key={g.font} className={cn('min-w-0 rounded-md border bg-surface', g.font === font ? 'border-primary' : 'border-line')}>
                <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
                  <span className="text-xs font-medium text-ink">{g.font}</span>
                  <Button size="sm" variant="ghost" onClick={() => setFont(g.font)} disabled={g.font === font} aria-label={`Use ${g.font}`}>
                    {g.font === font ? 'In use' : 'Use'}
                  </Button>
                </div>
                {g.art ? <pre className={ART_BOX}>{g.art}</pre> : <EmptyState>{input.trim() ? 'Loading…' : 'Type some text'}</EmptyState>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Shows the first line of your text, up to 24 characters, in all {FONT_NAMES.length} fonts so you can pick one.</p>
        )}
      </Panel>
    </ToolPage>
  );
}
