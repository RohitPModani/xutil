import { useDeferredValue, useMemo } from 'react';
import { Validator, type Schema, type SchemaDraft } from '@cfworker/json-schema';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, Field, FileDrop, Output, Panel, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { getErrorMessage } from '../../utils/errors';
import { describeJsonError } from '../../utils/json';

interface SchemaIssue {
  /** JSON Pointer to the failing value in the document; `(root)` for the document itself. */
  path: string;
  keyword: string;
  message: string;
}

const DRAFTS: [RegExp, SchemaDraft][] = [
  [/draft-04/, '4'],
  // Draft 6 has no validator of its own here; draft 7 is the closest superset.
  [/draft-0[67]/, '7'],
  [/2019-09/, '2019-09'],
];

/** The draft named by `$schema`, or 2020-12 when it is absent or unrecognised. */
function draftOf(schema: Schema | boolean): SchemaDraft {
  const uri = typeof schema === 'object' && typeof schema.$schema === 'string' ? schema.$schema : '';
  return DRAFTS.find(([re]) => re.test(uri))?.[1] ?? '2020-12';
}

/**
 * Every failure the validator reports, parents included: a failing leaf also
 * fails the `properties` or `items` above it, and `anyOf` lists each branch.
 * Throws when the schema itself cannot be used (not an object or boolean, an
 * unresolved `$ref`, an invalid `pattern`).
 */
function validateDocument(schema: unknown, doc: unknown): { draft: SchemaDraft; issues: SchemaIssue[] } {
  if (typeof schema !== 'boolean' && (schema === null || typeof schema !== 'object' || Array.isArray(schema))) {
    throw new Error('A schema must be a JSON object, or true or false.');
  }
  const draft = draftOf(schema as Schema | boolean);
  try {
    const { errors } = new Validator(schema as Schema | boolean, draft, false).validate(doc);
    // instanceLocation is a URI fragment, "#/items/0/first%20name"; shown as the JSON Pointer it encodes.
    return { draft, issues: errors.map((e) => ({ path: decodeURIComponent(e.instanceLocation.slice(1)) || '(root)', keyword: e.keyword, message: e.error })) };
  } catch (e) {
    const message = getErrorMessage(e, 'This schema could not be used.').split('\n')[0];
    throw new Error(message.startsWith('Unresolved $ref') ? `${message} References to other files or URLs are not fetched; put the definition under $defs.` : message);
  }
}

const MAX_ROWS = 500;

function parseSide(text: string): { value?: unknown; error: string; ready: boolean } {
  if (!text.trim()) return { error: '', ready: false };
  try {
    return { value: JSON.parse(text) as unknown, error: '', ready: true };
  } catch (e) {
    return { error: describeJsonError(e, text), ready: false };
  }
}

export default function JsonSchemaValidator() {
  const schema = useSourceText();
  const doc = useSourceText();
  const schemaText = useDeferredValue(schema.text);
  const docText = useDeferredValue(doc.text);

  const sideSchema = useMemo(() => parseSide(schemaText), [schemaText]);
  const sideDoc = useMemo(() => parseSide(docText), [docText]);

  const result = useMemo(() => {
    if (!sideSchema.ready || !sideDoc.ready) return null;
    try {
      return { ...validateDocument(sideSchema.value, sideDoc.value), error: '' };
    } catch (e) {
      return { draft: '', issues: [], error: getErrorMessage(e, 'This schema could not be used.') };
    }
  }, [sideSchema, sideDoc]);

  const issues = result?.issues ?? [];
  const clear = () => {
    schema.clear();
    doc.clear();
  };

  return (
    <ToolPage id="json_schema_validator">
      <Panel title="Validate" actions={<ClearButton onClick={clear} disabled={!schema.text && !doc.text} />}>
        <TwoPane>
          <Field label={schema.file ? `Schema · ${schema.file.name}` : 'Schema'} htmlFor="jsv-schema" error={sideSchema.error || result?.error || undefined}>
            <TextArea
              id="jsv-schema"
              value={schema.text}
              onChange={(e) => schema.setText(e.target.value)}
              rows={10}
              stats
              autoFocus
              sample
              placeholder={'{\n  "type": "object",\n  "properties": { "id": { "type": "integer" } },\n  "required": ["id"]\n}'}
              autoSize={schema.text.length < 200_000}
            />
            <FileDrop className="mt-2" accept=".json,application/json" label="Load a file" file={schema.file} onFile={schema.loadFile} onClear={schema.clear} />
          </Field>
          <Field label={doc.file ? `Document · ${doc.file.name}` : 'Document'} htmlFor="jsv-doc" error={sideDoc.error || undefined}>
            <TextArea id="jsv-doc" value={doc.text} onChange={(e) => doc.setText(e.target.value)} rows={10} stats sample placeholder={'{\n  "id": "42"\n}'} autoSize={doc.text.length < 200_000} />
            <FileDrop className="mt-2" accept=".json,application/json" label="Load a file" file={doc.file} onFile={doc.loadFile} onClear={doc.clear} />
          </Field>
        </TwoPane>

        {result && !result.error && issues.length === 0 && (
          <Callout tone="success" className="mt-4">
            Valid · the document matches the schema (draft {result.draft})
          </Callout>
        )}

        {issues.length > 0 && (
          <Output
            className="mt-4"
            label={
              <>
                <span className="text-danger">
                  Not valid · {issues.length.toLocaleString()} {issues.length === 1 ? 'error' : 'errors'}
                </span>{' '}
                · draft {result?.draft}
              </>
            }
            copyText={issues.map((e) => `${e.path}\t${e.keyword}\t${e.message}`).join('\n')}
            fileName="schema-errors.tsv"
            mime="text/tab-separated-values"
          >
            <div className="thin-scroll max-h-[32rem] overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th scope="col" className="px-3 py-2 font-medium">
                      Path
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Keyword
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Message
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {issues.slice(0, MAX_ROWS).map((e, i) => (
                    <tr key={i}>
                      <td className="break-all px-3 py-1.5 align-top font-mono text-[13px] text-ink">{e.path}</td>
                      <td className="px-3 py-1.5 align-top font-mono text-[13px] text-muted">{e.keyword}</td>
                      <td className="px-3 py-1.5 align-top text-ink">{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {issues.length > MAX_ROWS && (
              <div className="border-t border-line px-3 py-2 text-xs text-muted">
                Showing the first {MAX_ROWS.toLocaleString()} of {issues.length.toLocaleString()} errors. Copy or download for the full list.
              </div>
            )}
          </Output>
        )}
      </Panel>
    </ToolPage>
  );
}
