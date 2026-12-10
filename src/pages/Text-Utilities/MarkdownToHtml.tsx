import { useDeferredValue, useMemo, useState, type MouseEvent } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, EmptyState, Field, FileDrop, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { markdownToHtml, sanitiseHtml, wrapHtmlDocument } from '../../utils/markdown';
import { extractHeadings } from '../../utils/markdownToc';

/* ---- Logic (pure; the conversion is in src/utils/markdown.ts, checked by scripts/check-inspectors.mjs) */

interface Options {
  sanitise: boolean;
  headingIds: boolean;
  wrap: boolean;
}

/** `html` is what is copied and downloaded; `preview` is always sanitised, whatever the option says. */
function convert(md: string, { sanitise, headingIds, wrap }: Options, fallbackTitle: string): { html: string; preview: string } {
  if (!md.trim()) return { html: '', preview: '' };
  const raw = markdownToHtml(md, { sanitise: false, headingIds });
  const preview = sanitiseHtml(raw);
  const fragment = sanitise ? preview : raw;
  return { html: wrap ? wrapHtmlDocument(fragment, extractHeadings(md)[0]?.text || fallbackTitle) : fragment, preview };
}

/** "#%D0%BF" → "п". A malformed escape is left as it is. */
function decodeFragment(href: string): string {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
}

/* ---- Page --------------------------------------------------------------- */

type Tab = 'html' | 'preview';

/** Links in the preview must not navigate the app away: #fragments scroll inside it, web links open a new tab. */
function onPreviewClick(e: MouseEvent<HTMLDivElement>) {
  const link = (e.target as HTMLElement).closest('a');
  if (!link) return;
  e.preventDefault();
  const href = link.getAttribute('href') ?? '';
  if (href.startsWith('#')) e.currentTarget.querySelector(`[id="${CSS.escape(decodeFragment(href))}"]`)?.scrollIntoView({ block: 'nearest' });
  else if (/^(https?:|mailto:)/i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
}

export default function MarkdownToHtml() {
  const { text, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [sanitise, setSanitise] = useState(true);
  const [headingIds, setHeadingIds] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [tab, setTab] = useState<Tab>('html');
  const deferred = useDeferredValue(text);

  const { html, preview } = useMemo(
    () => convert(deferred, { sanitise, headingIds, wrap }, fileBase || 'Document'),
    [deferred, sanitise, headingIds, wrap, fileBase]
  );
  const tabs = <Segmented label="View" size="sm" value={tab} onChange={setTab} options={[{ value: 'html', label: 'HTML' }, { value: 'preview', label: 'Preview' }]} />;
  const fileName = `${fileBase || 'document'}.html`;

  return (
    <ToolPage id="markdown_to_html">
      <Panel title="Convert" actions={<ClearButton onClick={clear} disabled={!text} />}>
        <TwoPane>
          <div className="min-w-0 space-y-4">
            <Field label="Markdown" htmlFor="md2html-input">
              <TextArea
                id="md2html-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                sample
                placeholder={'# Heading\n\nSome **bold** text, a [link](https://example.com) and a list:\n\n- [x] done\n- [ ] to do'}
                rows={14}
                autoFocus
                autoSize={text.length < 200_000}
              />
            </Field>
            <FileDrop accept=".md,.markdown,.mdown,.txt" label="Load a .md file" file={file} onFile={loadFile} onClear={clear} />
            <div className="flex flex-col gap-2">
              <Checkbox label="Sanitise the HTML (remove scripts, event handlers and unsafe links)" checked={sanitise} onChange={(e) => setSanitise(e.target.checked)} />
              <Checkbox label="Add an id to each heading" checked={headingIds} onChange={(e) => setHeadingIds(e.target.checked)} />
              <Checkbox label="Wrap as a complete HTML document" checked={wrap} onChange={(e) => setWrap(e.target.checked)} />
            </div>
            {!sanitise && (
              <Callout>
                Raw HTML in the Markdown, scripts included, is now copied to the output as written. Use this only for Markdown you trust. The preview stays sanitised.
              </Callout>
            )}
          </div>
          {tab === 'html' ? (
            <Output label="HTML" value={html} placeholder="HTML source appears here" rows={20} fileName={fileName} mime="text/html" actions={tabs} />
          ) : (
            <Output label="Preview" copyText={html} fileName={fileName} mime="text/html" actions={tabs}>
              {preview ? (
                <div className="prose-tool thin-scroll max-h-[40rem] overflow-auto px-4 py-3" onClick={onPreviewClick} dangerouslySetInnerHTML={{ __html: preview }} />
              ) : (
                <EmptyState>The rendered page appears here</EmptyState>
              )}
            </Output>
          )}
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
