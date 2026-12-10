import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, Field, FileDrop, Output, Panel, Segmented, Select, TextArea, Toolbar, TwoPane } from '../../ui';
import type { JsonValue } from '../../types/json';
import { describeJsonError, hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../../utils/json';
import { flattenJson, formatFlat, unflattenJson, type FlattenOptions } from '../../utils/jsonFlatten';
import { plural } from '../../utils/text';
import { useSourceText } from '../../hooks/useSourceText';

type Direction = 'flatten' | 'unflatten';

function run(input: string, direction: Direction, options: FlattenOptions): { out: string; note: string } {
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(input) as JsonValue;
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  if (direction === 'unflatten') return { out: JSON.stringify(unflattenJson(parsed, options), null, 2), note: '' };
  const { entries, ambiguous } = flattenJson(parsed, options);
  const note = ambiguous
    ? `${plural(ambiguous, 'key')} in the input ${ambiguous === 1 ? 'contains' : 'contain'} the delimiter or ${ambiguous === 1 ? 'reads' : 'read'} as an array index, so unflattening this result will not give the same document back. Pick a delimiter that does not occur in the keys.`
    : '';
  return { out: formatFlat(entries), note };
}

const EXAMPLE = '{\n  "user": { "name": "Ada", "roles": ["admin", "dev"] },\n  "active": true\n}';
const FLAT_EXAMPLE = '{\n  "user.name": "Ada",\n  "user.roles[0]": "admin",\n  "user.roles[1]": "dev",\n  "active": true\n}';

/**
 * One page for both routes: /json-flatten opens on Flatten, /json-unflatten
 * (`reverse`) on Unflatten. The direction is a switch rather than detected,
 * because a flat object is valid input for both.
 */
export default function JsonFlatten({ reverse = false }: { reverse?: boolean }) {
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [direction, setDirection] = useState<Direction>(reverse ? 'unflatten' : 'flatten');
  const [delimiter, setDelimiter] = useState('.');
  const [arrays, setArrays] = useState<'bracket' | 'dot'>('bracket');
  const deferred = useDeferredValue(input);
  const id = reverse ? 'json_unflatten' : 'json_flatten';
  const flattening = direction === 'flatten';

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: '', note: '', error: '', unsafe: false };
    try {
      return { ...run(deferred, direction, { delimiter, brackets: arrays === 'bracket' }), error: '', unsafe: hasUnsafeIntegers(deferred) };
    } catch (e) {
      return { out: '', note: '', error: e instanceof Error ? e.message : 'Could not parse this JSON.', unsafe: false };
    }
  }, [deferred, direction, delimiter, arrays]);

  return (
    <ToolPage id={id}>
      <Panel
        title={flattening ? 'Flatten' : 'Unflatten'}
        actions={
          <>
            <Segmented
              size="sm"
              label="Direction"
              value={direction}
              onChange={setDirection}
              options={[
                { value: 'flatten', label: 'Flatten' },
                { value: 'unflatten', label: 'Unflatten' },
              ]}
            />
            <ClearButton onClick={clear} disabled={!input} />
          </>
        }
      >
        <Toolbar className="mb-4 items-end gap-3">
          <Field label="Delimiter" htmlFor={`${id}-delimiter`} className="w-44">
            <Select id={`${id}-delimiter`} value={delimiter} onChange={(e) => setDelimiter(e.target.value)}>
              <option value=".">Dot (a.b)</option>
              <option value="/">Slash (a/b)</option>
              <option value="_">Underscore (a_b)</option>
              <option value="__">Two underscores (a__b)</option>
              <option value=":">Colon (a:b)</option>
            </Select>
          </Field>
          <Field label="Array indexes" htmlFor={`${id}-arrays`} className="w-44">
            <Select id={`${id}-arrays`} value={arrays} onChange={(e) => setArrays(e.target.value as 'bracket' | 'dot')}>
              <option value="bracket">{`Brackets (a[0])`}</option>
              <option value="dot">{`Delimiter (a${delimiter}0)`}</option>
            </Select>
          </Field>
        </Toolbar>
        <TwoPane>
          <Field
            label={flattening ? 'Nested JSON' : 'Flat JSON'}
            htmlFor={`${id}-input`}
            error={result.error || undefined}
            hint={flattening ? 'Paste an object or an array. Every leaf value gets one key holding its full path.' : 'Paste one object whose keys are paths. Use the delimiter and index style the keys were written with.'}
          >
            <TextArea
              id={`${id}-input`}
              value={input}
              onChange={(e) => setText(e.target.value)}
              sample
              placeholder={flattening ? EXAMPLE : FLAT_EXAMPLE}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".json,.txt" label="Load a file" file={file} onFile={loadFile} onClear={clear} />
          </Field>
          <Output
            label={flattening ? 'Flat JSON' : 'Nested JSON'}
            value={result.out}
            rows={12}
            fileName={`${fileBase || (flattening ? 'flat' : 'nested')}.json`}
            mime="application/json"
          />
        </TwoPane>
        {result.note && (
          <Callout tone="info" className="mt-4">
            {result.note}
          </Callout>
        )}
        {result.unsafe && (
          <Callout tone="info" className="mt-4">
            {UNSAFE_INTEGER_NOTE}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}

export const JsonUnflatten = () => <JsonFlatten reverse />;
