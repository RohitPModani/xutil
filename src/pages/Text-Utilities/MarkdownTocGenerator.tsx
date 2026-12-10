import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, Field, FileDrop, Output, Panel, Segmented, Select, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { buildToc, hasTocMarkers, insertToc, type AnchorStyle, type TocOptions } from '../../utils/markdownToc';

/* ---- Logic (pure; the parsing is in src/utils/markdownToc.ts, checked by scripts/check-inspectors.mjs) */

const LEVELS = [1, 2, 3, 4, 5, 6];

function generate(markdown: string, options: TocOptions): { toc: string; updated: string; note: string } {
  if (!markdown.trim()) return { toc: '', updated: '', note: '' };
  const toc = buildToc(markdown, options);
  const range = options.minLevel === options.maxLevel ? `h${options.minLevel}` : `h${options.minLevel} to h${options.maxLevel}`;
  if (!toc) return { toc: '', updated: '', note: `No headings from ${range} were found. Headings inside code blocks, block quotes and list items are not listed.` };
  const entries = toc.split('\n').length;
  return { toc, updated: hasTocMarkers(markdown) ? insertToc(markdown, toc) : '', note: `${entries.toLocaleString()} ${entries === 1 ? 'entry' : 'entries'} from ${range}.` };
}

/* ---- Page --------------------------------------------------------------- */

export default function MarkdownTocGenerator() {
  const { text, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [minLevel, setMinLevel] = useState(1);
  const [maxLevel, setMaxLevel] = useState(3);
  const [list, setList] = useState<'bullet' | 'ordered'>('bullet');
  const [indent, setIndent] = useState(2);
  const [style, setStyle] = useState<AnchorStyle>('github');
  const deferred = useDeferredValue(text);

  const levelError = minLevel > maxLevel ? `The deepest level cannot be above the top level. Choose h${minLevel} or deeper.` : '';
  const { toc, updated, note } = useMemo(
    () => (levelError ? { toc: '', updated: '', note: '' } : generate(deferred, { minLevel, maxLevel, ordered: list === 'ordered', indent, style })),
    [deferred, minLevel, maxLevel, list, indent, style, levelError]
  );

  return (
    <ToolPage id="markdown_toc_generator">
      <Panel title="Table of contents" actions={<ClearButton onClick={clear} disabled={!text} />}>
        <TwoPane>
          <div className="min-w-0 space-y-4">
            <Field label="Markdown" htmlFor="toc-input">
              <TextArea
                id="toc-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                sample
                placeholder={'# Project\n\n## Install\n\n## Usage\n\n### Options'}
                rows={14}
                autoFocus
                autoSize={text.length < 200_000}
              />
            </Field>
            <FileDrop accept=".md,.markdown,.mdown,.txt" label="Load a .md file" file={file} onFile={loadFile} onClear={clear} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Top level" htmlFor="toc-min">
                <Select id="toc-min" value={minLevel} onChange={(e) => setMinLevel(Number(e.target.value))}>
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>{`h${l} (${'#'.repeat(l)})`}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Deepest level" htmlFor="toc-max" error={levelError || undefined}>
                <Select id="toc-max" value={maxLevel} onChange={(e) => setMaxLevel(Number(e.target.value))}>
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>{`h${l} (${'#'.repeat(l)})`}</option>
                  ))}
                </Select>
              </Field>
              <Field label="List" className="col-span-2 sm:col-span-1">
                <Segmented label="List" value={list} onChange={setList} options={[{ value: 'bullet', label: 'Bullets' }, { value: 'ordered', label: 'Numbered' }]} />
              </Field>
              <Field label="Indent" htmlFor="toc-indent" className="col-span-2 sm:col-span-1" hint={list === 'ordered' && indent < 3 ? 'A numbered list needs 3 spaces to nest, so 3 are used.' : undefined}>
                <Select id="toc-indent" value={indent} onChange={(e) => setIndent(Number(e.target.value))}>
                  <option value={2}>2 spaces</option>
                  <option value={3}>3 spaces</option>
                  <option value={4}>4 spaces</option>
                </Select>
              </Field>
              <Field label="Anchors" className="col-span-2" hint="Each site builds heading links its own way. Pick the one the file will be read on.">
                <Segmented label="Anchors" value={style} onChange={setStyle} options={[{ value: 'github', label: 'GitHub' }, { value: 'gitlab', label: 'GitLab' }]} />
              </Field>
            </div>
          </div>
          <div className="min-w-0 space-y-4">
            <div className="space-y-1.5">
              <Output label="Table of contents" value={toc} placeholder="The list of links appears here" rows={12} wrap={false} fileName="toc.md" mime="text/markdown" />
              <p className="min-h-4 text-xs text-muted" aria-live="polite">
                {note}
              </p>
            </div>
            <div className="space-y-1.5">
              <Output
                label="Updated document"
                value={updated}
                placeholder="Appears when the Markdown has both marker lines"
                rows={8}
                wrap={false}
                fileName={`${fileBase || 'document'}.md`}
                mime="text/markdown"
              />
              <p className="text-xs text-muted">
                Put <code className="font-mono">{'<!-- toc -->'}</code> and <code className="font-mono">{'<!-- tocstop -->'}</code> on their own lines where the list should go. Whatever is
                between them is replaced.
              </p>
            </div>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
