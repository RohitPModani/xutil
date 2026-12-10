import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, FileDrop, Output, Panel, Segmented, Select, TextArea, Toolbar, TwoPane } from '../../ui';
import type { JsonValue } from '../../types/json';
import { describeJsonError, hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../../utils/json';
import { useSourceText } from '../../hooks/useSourceText';

/* ---- Logic (pure: scripts/check-data-tools.mjs imports the code above export default) */

interface SortOptions {
  descending: boolean;
  /** Compare keys without regard to case; keys that differ only in case keep code-point order. */
  ignoreCase: boolean;
  /** '' for minified output, otherwise the text of one indent level. */
  indent: string;
}

/**
 * Serialises a parsed JSON value with every object's keys sorted. Arrays keep
 * their order. The text is written directly rather than by rebuilding objects
 * and calling JSON.stringify, because a JavaScript object always lists
 * integer-like keys ("2", "10") first and in numeric order, whatever order
 * they were added in, and treats "__proto__" specially.
 */
function sortedJson(value: JsonValue, options: SortOptions, depth = 0): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const { descending, ignoreCase, indent } = options;
  const open = indent ? `\n${indent.repeat(depth + 1)}` : '';
  const close = indent ? `\n${indent.repeat(depth)}` : '';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[${value.map((v) => open + sortedJson(v, options, depth + 1)).join(',')}${close}]`;
  }
  const plain = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const compare = ignoreCase ? (a: string, b: string) => plain(a.toLowerCase(), b.toLowerCase()) || plain(a, b) : plain;
  const keys = Object.keys(value).sort(descending ? (a, b) => compare(b, a) : compare);
  if (keys.length === 0) return '{}';
  return `{${keys.map((k) => `${open}${JSON.stringify(k)}:${indent ? ' ' : ''}${sortedJson(value[k], options, depth + 1)}`).join(',')}${close}}`;
}

function sortJsonKeys(input: string, options: SortOptions): string {
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(input) as JsonValue;
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  return sortedJson(parsed, options);
}

/* ---- Page --------------------------------------------------------------- */

const INDENTS = { '2': '  ', '4': '    ', tab: '\t', min: '' };
type Indent = keyof typeof INDENTS;

export default function JsonSortKeys() {
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [indent, setIndent] = useState<Indent>('2');
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: '', error: '', unsafe: false };
    try {
      return { out: sortJsonKeys(deferred, { descending: order === 'desc', ignoreCase, indent: INDENTS[indent] }), error: '', unsafe: hasUnsafeIntegers(deferred) };
    } catch (e) {
      return { out: '', error: e instanceof Error ? e.message : 'Could not parse this JSON.', unsafe: false };
    }
  }, [deferred, order, ignoreCase, indent]);

  return (
    <ToolPage id="json_sort_keys">
      <Panel
        title="Sort keys"
        actions={
          <>
            <Segmented
              size="sm"
              label="Order"
              value={order}
              onChange={setOrder}
              options={[
                { value: 'asc', label: 'A → Z' },
                { value: 'desc', label: 'Z → A' },
              ]}
            />
            <ClearButton onClick={clear} disabled={!input} />
          </>
        }
      >
        <Toolbar className="mb-4 items-end gap-x-5">
          <Field label="Indent" htmlFor="jsk-indent" className="w-36">
            <Select id="jsk-indent" value={indent} onChange={(e) => setIndent(e.target.value as Indent)}>
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
              <option value="tab">Tab</option>
              <option value="min">Minified</option>
            </Select>
          </Field>
          <Checkbox className="pb-2" label="Ignore case" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
        </Toolbar>
        <TwoPane>
          <Field label="JSON" htmlFor="jsk-input" error={result.error || undefined} hint="Keys are sorted at every level. Arrays keep their order.">
            <TextArea
              id="jsk-input"
              value={input}
              onChange={(e) => setText(e.target.value)}
              sample
              placeholder={'{"name": "xutil", "id": 7, "tags": ["b", "a"], "meta": {"z": 1, "a": 2}}'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".json,.txt" label="Load a file" file={file} onFile={loadFile} onClear={clear} />
          </Field>
          <Output label="Sorted" value={result.out} rows={12} wrap={indent !== 'min'} fileName={`${fileBase || 'sorted'}.json`} mime="application/json" />
        </TwoPane>
        {result.unsafe && (
          <Callout tone="info" className="mt-4">
            {UNSAFE_INTEGER_NOTE}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
