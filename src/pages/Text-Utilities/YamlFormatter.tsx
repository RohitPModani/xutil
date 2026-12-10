import { useDeferredValue, useMemo, useState } from 'react';
import * as yaml from 'js-yaml';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, FileDrop, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { plural } from '../../utils/text';
import { loadYamlDocs } from '../../utils/yaml';

/* ---- Logic (pure: scripts/check-converters.mjs imports the code above export default) */

interface YamlOptions {
  indent: number;
  sortKeys: boolean;
}

/**
 * Parses every document in the stream and writes it back in block style.
 * The text is rebuilt from the data, so comments are lost and anchors come
 * back as `&ref_0`; both are said on the page. The core schema on both sides
 * keeps `2024-01-01` an unquoted string and leaves `<<` merge keys in place.
 */
function formatYaml(input: string, { indent, sortKeys }: YamlOptions): { out: string; docs: number } {
  const docs = loadYamlDocs(input);
  if (!input.replace(/^\s*(#.*|---|\.\.\.)?\s*$/gm, '').trim()) throw new Error('There is no YAML data here, only comments or blank lines.');
  const out = docs.map((doc) => yaml.dump(doc, { schema: yaml.CORE_SCHEMA, indent, sortKeys, lineWidth: -1 })).join('---\n');
  return { out, docs: docs.length };
}

/** A `#` at the start of a line or after whitespace: a comment, or rarely the same inside a block scalar. */
const hasComments = (input: string) => /(^|\s)#/m.test(input);

/* ---- Page --------------------------------------------------------------- */

type Indent = '2' | '4';

export default function YamlFormatter() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [indent, setIndent] = useState<Indent>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      return { ...formatYaml(deferred, { indent: Number(indent), sortKeys }), comments: hasComments(deferred), error: '' };
    } catch (e) {
      return { out: '', docs: 0, comments: false, error: e instanceof Error ? e.message : 'Could not parse the YAML.' };
    }
  }, [deferred, indent, sortKeys]);

  return (
    <ToolPage id="yaml_formatter">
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
              ]}
            />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <div className="mb-4">
          <Checkbox label="Sort keys alphabetically" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} />
        </div>
        <TwoPane>
          <Field label="YAML" htmlFor="yaml-input" error={result?.error || undefined}>
            <TextArea
              id="yaml-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'server: {host: localhost, port: 8080}\ntags: [a, b]'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".yaml,.yml,.txt" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <Output label="Formatted" value={result?.out ?? ''} rows={12} fileName={`${fileBase || 'formatted'}.yaml`} mime="application/x-yaml" />
        </TwoPane>

        {result && !result.error && (
          <Callout tone="success" className="mt-4">
            Valid YAML · {plural(result.docs, 'document')}
          </Callout>
        )}
        {result?.comments && (
          <Callout tone="info" className="mt-4">
            Comments are not kept. The output is rebuilt from the parsed data, and comments are not part of it.
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
