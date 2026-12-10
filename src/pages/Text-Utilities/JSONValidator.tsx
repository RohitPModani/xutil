import { useDeferredValue, useMemo, useState } from 'react';
import { plural } from '../../utils/text';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, Field, FileDrop, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { describeJsonError, formatJson, relaxJson } from '../../utils/json';
import { useSourceText } from '../../hooks/useSourceText';

const INDENTS = { '2': '  ', '4': '    ', tab: '\t', min: '' };
type Indent = keyof typeof INDENTS;

const describe = (v: unknown) => {
  if (Array.isArray(v)) return plural(v.length, 'item');
  if (v && typeof v === 'object') return plural(Object.keys(v).length, 'key');
  return typeof v;
};

export default function JSONValidator() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [indent, setIndent] = useState<Indent>('2');
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      const summary = describe(JSON.parse(deferred));
      return { ...formatJson(deferred, INDENTS[indent]), summary, error: '', fixed: '' };
    } catch (e) {
      let fixed = relaxJson(deferred);
      try {
        JSON.parse(fixed);
      } catch {
        fixed = '';
      }
      return { out: '', duplicates: [], summary: '', error: describeJsonError(e, deferred), fixed };
    }
  }, [deferred, indent]);

  return (
    <ToolPage id="json_validator">
      <Panel
        title="Format"
        actions={
          <>
            <Segmented
              size="sm"
              label="Indent"
              value={indent}
              onChange={setIndent}
              options={[
                { value: '2', label: '2 spaces' },
                { value: '4', label: '4 spaces' },
                { value: 'tab', label: 'Tab' },
                { value: 'min', label: 'Minify' },
              ]}
            />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field label="JSON" htmlFor="json-input" error={result?.error || undefined}>
            <TextArea
              id="json-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'{"name": "xutil", "tools": 42}'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".json,.txt" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <Output
            label={indent === 'min' ? 'Minified' : 'Formatted'}
            value={result?.out ?? ''}
            rows={12}
            wrap={indent !== 'min'}
            fileName={`${fileBase || 'formatted'}.json`}
            mime="application/json"
          />
        </TwoPane>

        {result && !result.error && (
          <Callout tone="success" className="mt-4">
            Valid JSON · {result.summary}
          </Callout>
        )}
        {result?.fixed && (
          <Callout tone="info" className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Comments or trailing commas are the only problem here.</span>
              <Button size="sm" onClick={() => setInput(result.fixed)}>
                Remove them
              </Button>
            </div>
          </Callout>
        )}
        {result && result.duplicates.length > 0 && (
          <Callout tone="info" className="mt-4">
            {result.duplicates.length === 1 ? 'A key is' : 'Some keys are'} repeated within one object: <span className="font-mono">{result.duplicates.slice(0, 5).join(', ')}</span>
            {result.duplicates.length > 5 && ` and ${result.duplicates.length - 5} more`}. The text is kept as it is, but most parsers use only the last value.
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
