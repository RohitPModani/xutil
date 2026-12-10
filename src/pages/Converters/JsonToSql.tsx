import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, FileDrop, Input, Output, Panel, Segmented, Select, TextArea, Toolbar, TwoPane } from '../../ui';
import { hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../../utils/json';
import { DIALECTS, tableFromCsv, tableFromJson, toSql, type Dialect } from '../../utils/sqlInsert';
import { getErrorMessage } from '../../utils/errors';
import { plural } from '../../utils/text';
import { useSourceText } from '../../hooks/useSourceText';

const SOURCES = {
  json: {
    id: 'json_to_sql',
    label: 'JSON',
    accept: '.json,.txt',
    placeholder: '[\n  { "id": 1, "name": "Ada", "active": true },\n  { "id": 2, "name": "O\'Brien", "active": false }\n]',
    hint: 'Paste an array of objects. Each object becomes a row and each key a column.',
  },
  csv: {
    id: 'csv_to_sql',
    label: 'CSV',
    accept: '.csv,.tsv,.txt',
    placeholder: "id,name,active\n1,Ada,true\n2,O'Brien,false",
    hint: 'Paste CSV with the column names in the first row. The delimiter is detected.',
  },
};

/** The shared page behind /json-to-sql and /csv-to-sql: only the reader differs. */
function RowsToSql({ source }: { source: keyof typeof SOURCES }) {
  const { id, label, accept, placeholder, hint } = SOURCES[source];
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [table, setTable] = useState('my_table');
  const [dialect, setDialect] = useState<Dialect>('postgres');
  const [createTable, setCreateTable] = useState(true);
  const [insert, setInsert] = useState<'multi' | 'single'>('multi');
  const [infer, setInfer] = useState(true);
  const deferred = useDeferredValue(input);

  // Reading the rows is the slow part, so it is kept apart from the options that only change how they are written.
  const parsed = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      return { table: source === 'json' ? tableFromJson(deferred) : tableFromCsv(deferred, infer), error: '' };
    } catch (e) {
      return { table: null, error: getErrorMessage(e, 'Could not read the input.') };
    }
  }, [deferred, source, infer]);

  const sql = useMemo(() => {
    if (!parsed?.table) return { out: '', error: '' };
    try {
      return { out: toSql(parsed.table, { table, dialect, createTable, multiRow: insert === 'multi' }), error: '' };
    } catch (e) {
      return { out: '', error: getErrorMessage(e, 'Could not write the SQL.') };
    }
  }, [parsed, table, dialect, createTable, insert]);

  const tableNameError = sql.error.startsWith('Enter a table name') ? sql.error : '';
  const inputError = parsed?.error || (tableNameError ? '' : sql.error);
  const unsafe = useMemo(() => source === 'json' && Boolean(sql.out) && hasUnsafeIntegers(deferred), [source, sql.out, deferred]);

  return (
    <ToolPage id={id}>
      <Panel
        title="Convert"
        actions={
          <>
            <Segmented
              size="sm"
              label="INSERT statements"
              value={insert}
              onChange={setInsert}
              options={[
                { value: 'multi', label: 'One INSERT' },
                { value: 'single', label: 'One per row' },
              ]}
            />
            <ClearButton onClick={clear} disabled={!input} />
          </>
        }
      >
        <Toolbar className="mb-4 items-end gap-x-5 gap-y-3">
          <Field label="Table name" htmlFor={`${id}-table`} className="w-44" error={tableNameError || undefined}>
            <Input id={`${id}-table`} value={table} onChange={(e) => setTable(e.target.value)} placeholder="users" autoComplete="off" />
          </Field>
          <Field label="Dialect" htmlFor={`${id}-dialect`} className="w-40">
            <Select id={`${id}-dialect`} value={dialect} onChange={(e) => setDialect(e.target.value as Dialect)}>
              {DIALECTS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          </Field>
          <Checkbox className="pb-2" label="Include CREATE TABLE" checked={createTable} onChange={(e) => setCreateTable(e.target.checked)} />
          {source === 'csv' && <Checkbox className="pb-2" label="Infer numbers and booleans" checked={infer} onChange={(e) => setInfer(e.target.checked)} />}
        </Toolbar>
        <TwoPane>
          <Field
            label={label}
            htmlFor={`${id}-input`}
            error={inputError || undefined}
            hint={parsed?.table ? `${plural(parsed.table.rows.length, 'row')} · ${plural(parsed.table.columns.length, 'column')}` : hint}
          >
            <TextArea
              id={`${id}-input`}
              value={input}
              onChange={(e) => setText(e.target.value)}
              sample
              placeholder={placeholder}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept={accept} label="Load a file" file={file} onFile={loadFile} onClear={clear} />
          </Field>
          <Output
            label={`SQL · ${DIALECTS.find((d) => d.value === dialect)?.label}`}
            value={sql.out}
            rows={12}
            wrap={false}
            fileName={`${fileBase || 'insert'}.sql`}
            mime="application/sql"
          />
        </TwoPane>
        {unsafe && (
          <Callout tone="info" className="mt-4">
            {UNSAFE_INTEGER_NOTE}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}

export default function JsonToSql() {
  return <RowsToSql source="json" />;
}

export const CsvToSql = () => <RowsToSql source="csv" />;
