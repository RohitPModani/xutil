import { useDeferredValue, useMemo, useState } from 'react';
import { format } from '@cfworker/json-schema';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, Field, FileDrop, Output, Panel, Segmented, TextArea, Toolbar, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { describeJsonError } from '../../utils/json';
import type { JsonValue } from '../../types/json';

type RequiredMode = 'common' | 'all';

interface SchemaOptions {
  /** `common`: only keys present in every sample object of a slot. `all`: every key seen. */
  required: RequiredMode;
  /** Emit `additionalProperties: false` on every object. */
  closed: boolean;
}

/** Everything seen in one slot of the sample: the root, a property, or the items of an array. */
interface Shape {
  types: Set<string>;
  /** The format every string so far shares; `''` once one string has none or they differ. */
  format?: string;
  /** How many objects landed here, and for each key how many of them had it. */
  objects: number;
  props: Map<string, { count: number; shape: Shape }>;
  items?: Shape;
}

const newShape = (): Shape => ({ types: new Set(), objects: 0, props: new Map() });

/** The same checks the validator page applies, so a generated `format` always accepts its own sample. */
const stringFormat = (s: string) => (format['date-time'](s) ? 'date-time' : format.date(s) ? 'date' : '');

function observe(shape: Shape, value: JsonValue): Shape {
  if (value === null) shape.types.add('null');
  else if (Array.isArray(value)) {
    shape.types.add('array');
    shape.items ??= newShape();
    for (const v of value) observe(shape.items, v);
  } else if (typeof value === 'object') {
    shape.types.add('object');
    shape.objects++;
    for (const [key, v] of Object.entries(value)) {
      const prop = shape.props.get(key) ?? { count: 0, shape: newShape() };
      shape.props.set(key, prop);
      prop.count++;
      observe(prop.shape, v);
    }
  } else if (typeof value === 'string') {
    const f = stringFormat(value);
    shape.format = shape.types.has('string') && shape.format !== f ? '' : f;
    shape.types.add('string');
  } else if (typeof value === 'number') shape.types.add(Number.isInteger(value) ? 'integer' : 'number');
  else shape.types.add('boolean');
  return shape;
}

const TYPE_ORDER = ['object', 'array', 'string', 'integer', 'number', 'boolean', 'null'];

/** Several types in one slot become a `type` array (which is also how null is expressed); `number` covers `integer`. */
function toSchema(shape: Shape, options: SchemaOptions): Record<string, unknown> {
  const types = TYPE_ORDER.filter((t) => shape.types.has(t) && !(t === 'integer' && shape.types.has('number')));
  const out: Record<string, unknown> = {};
  if (types.length) out.type = types.length === 1 ? types[0] : types;
  if (shape.types.has('object')) {
    const props = [...shape.props];
    out.properties = Object.fromEntries(props.map(([key, p]) => [key, toSchema(p.shape, options)]));
    const required = props.filter(([, p]) => options.required === 'all' || p.count === shape.objects).map(([key]) => key);
    if (required.length) out.required = required;
    if (options.closed) out.additionalProperties = false;
  }
  if (shape.items?.types.size) out.items = toSchema(shape.items, options);
  if (shape.format) out.format = shape.format;
  return out;
}

/** A draft 2020-12 schema that the sample itself satisfies (in `common` mode). Throws SyntaxError on bad JSON. */
function generateSchema(json: string, options: SchemaOptions): string {
  const shape = observe(newShape(), JSON.parse(json) as JsonValue);
  return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...toSchema(shape, options) }, null, 2);
}

export default function JsonSchemaGenerator() {
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [required, setRequired] = useState<RequiredMode>('common');
  const [closed, setClosed] = useState(false);
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      return { out: generateSchema(deferred, { required, closed }), error: '' };
    } catch (e) {
      return { out: '', error: describeJsonError(e, deferred) };
    }
  }, [deferred, required, closed]);

  return (
    <ToolPage id="json_schema_generator">
      <Panel title="Generate" actions={<ClearButton onClick={clear} disabled={!input} />}>
        <Toolbar className="mb-4 gap-x-5">
          <Segmented
            size="sm"
            label="Required properties"
            value={required}
            onChange={setRequired}
            options={[
              { value: 'common', label: 'Required: keys in every object' },
              { value: 'all', label: 'Required: all keys' },
            ]}
          />
          <Checkbox label="additionalProperties: false" checked={closed} onChange={(e) => setClosed(e.target.checked)} />
        </Toolbar>
        <TwoPane>
          <Field label="JSON sample" htmlFor="jsg-input" error={result?.error || undefined}>
            <TextArea
              id="jsg-input"
              value={input}
              onChange={(e) => setText(e.target.value)}
              sample
              placeholder={'{\n  "id": 1,\n  "name": "Ada",\n  "joined": "2024-01-31",\n  "tags": ["admin"]\n}'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".json" label="Load a file" file={file} onFile={loadFile} onClear={clear} />
          </Field>
          <Output label="JSON Schema" value={result?.out ?? ''} rows={12} wrap={false} fileName={`${fileBase || 'sample'}.schema.json`} mime="application/schema+json" />
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
