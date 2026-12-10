import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, FileDrop, Input, Output, Panel, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { componentName, parseFragment, toJsx } from '../../utils/jsx';

export default function SvgToJsx() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [component, setComponent] = useState(true);
  const [typescript, setTypescript] = useState(true);
  const [spread, setSpread] = useState(true);
  const [comments, setComments] = useState(false);
  const [name, setName] = useState('');
  const deferred = useDeferredValue(input);

  // An empty name falls back to the loaded file's, then to "Icon".
  const finalName = componentName(name.trim() || fileBase);

  const result = useMemo(() => {
    if (!deferred.trim()) return { code: '', notes: [] as string[], error: '' };
    const svg = parseFragment(deferred).querySelector('svg');
    if (!svg) return { code: '', notes: [] as string[], error: 'There is no <svg> element in this text.' };
    return { ...toJsx([svg], { comments, spreadProps: spread, component: component ? { name: finalName, typescript } : undefined }), error: '' };
  }, [deferred, comments, spread, component, typescript, finalName]);

  const extension = component && typescript ? 'tsx' : 'jsx';

  return (
    <ToolPage id="svg_jsx">
      <Panel
        title="Convert"
        actions={
          <>
            <Checkbox label="React component" checked={component} onChange={(e) => setComponent(e.target.checked)} className="px-2" />
            <Checkbox label="Spread props" checked={spread} onChange={(e) => setSpread(e.target.checked)} className="px-2" />
            <Checkbox
              label="TypeScript props"
              checked={typescript && component && spread}
              disabled={!component || !spread}
              onChange={(e) => setTypescript(e.target.checked)}
              className="px-2"
            />
            <Checkbox label="Keep comments" checked={comments} onChange={(e) => setComments(e.target.checked)} className="px-2" />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field label="SVG" htmlFor="svg-input" error={result.error || undefined}>
            <TextArea
              id="svg-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-width="2" class="icon">\n  <path d="M5 12h14" stroke-linecap="round"/>\n</svg>'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".svg,image/svg+xml" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <div className="min-w-0">
            <Output label="JSX" value={result.code} rows={12} wrap={false} fileName={`${component ? finalName : fileBase || 'icon'}.${extension}`} mime="text/plain" />
            <Field
              label="Component name"
              htmlFor="svg-component-name"
              hint={component ? `Exported as ${finalName}.` : 'Turn on “React component” to wrap the JSX in a function.'}
              className="mt-3"
            >
              <Input id="svg-component-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={finalName} disabled={!component} maxLength={80} />
            </Field>
          </div>
        </TwoPane>
        {result.notes.length > 0 && (
          <Callout className="mt-4">
            <ul className="space-y-0.5">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
