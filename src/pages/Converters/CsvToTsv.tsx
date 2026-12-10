import { useCallback, useState } from 'react';
import Papa from 'papaparse';
import { TwoWayConverter, type Format } from '../../components/TwoWayConverter';
import { Field, Select } from '../../ui';
import { parseDelimited } from '../../utils/csvTable';

/* ---- Logic (pure: scripts/check-data-tools.mjs imports the code above export default) */

/**
 * Re-writes delimited text with another delimiter. Fields are re-quoted for
 * the new delimiter by the usual CSV rule: a field holding the delimiter, a
 * double quote, a line break or a leading or trailing space is wrapped in
 * double quotes, with quotes inside it doubled. Blank lines are kept.
 * An empty `from` lets papaparse detect the input's delimiter.
 */
function redelimit(input: string, from: string, to: string): string {
  const { rows } = parseDelimited(input, { delimiter: from, keepBlankLines: true });
  return Papa.unparse(rows, { delimiter: to, newline: '\n' });
}

/** TSV when the first line has a tab in it, otherwise CSV. */
const detect = (input: string): 0 | 1 => (input.split(/\r?\n/, 1)[0].includes('\t') ? 1 : 0);

/* ---- Page --------------------------------------------------------------- */

const FORMATS: [Format, Format] = [
  { label: 'CSV', ext: 'csv', mime: 'text/csv' },
  { label: 'TSV', ext: 'tsv', mime: 'text/tab-separated-values' },
];

export default function CsvToTsv() {
  const [delimiter, setDelimiter] = useState('');

  const convert = useCallback((input: string, from: 0 | 1) => (from === 0 ? redelimit(input, delimiter, '\t') : redelimit(input, '\t', delimiter || ',')), [delimiter]);

  return (
    <TwoWayConverter
      id="csv_to_tsv"
      formats={FORMATS}
      accept=".csv,.tsv,.tab,.txt"
      detect={detect}
      convert={convert}
      wrapOutput={false}
      placeholder={'id,name,note\n1,Ada,"likes tea, not coffee"\n2,Grace,"said ""hello"""'}
      hint="Paste CSV or TSV. Tabs in the first line mean TSV; anything else is read as CSV."
      options={
        <Field label="CSV delimiter" htmlFor="ct-delimiter" className="w-44">
          <Select id="ct-delimiter" value={delimiter} onChange={(e) => setDelimiter(e.target.value)}>
            <option value="">Detect (writes comma)</option>
            <option value=",">Comma</option>
            <option value=";">Semicolon</option>
            <option value="|">Pipe</option>
          </Select>
        </Field>
      }
    />
  );
}
