import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, Field, Output, Panel, Segmented, Stat, TextArea, Toolbar, TwoPane } from '../../ui';

interface Options {
  ignoreCase: boolean;
  trim: boolean;
  /** Blank lines pass through untouched instead of being dropped. */
  keepBlank: boolean;
}

function dedupe(input: string, { ignoreCase, trim, keepBlank }: Options) {
  const lines = input.split('\n');
  const seen = new Map<string, { line: string; n: number }>();
  const out: string[] = [];
  let duplicates = 0;
  let blanks = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      if (keepBlank) out.push(line);
      else blanks++;
      continue;
    }
    let key = trim ? line.trim() : line;
    if (ignoreCase) key = key.toLowerCase();
    const first = seen.get(key);
    if (first) {
      first.n++;
      duplicates++;
      continue;
    }
    seen.set(key, { line, n: 1 });
    out.push(line);
  }
  const groups = [...seen.values()];
  const only = (test: (n: number) => boolean) => groups.filter((g) => test(g.n)).map((g) => g.line).join('\n');
  return { out: out.join('\n'), repeated: only((n) => n > 1), once: only((n) => n === 1), before: lines.length, after: out.length, duplicates, blanks };
}

const VIEWS = {
  out: { label: 'Unique lines', file: 'unique-lines.txt' },
  repeated: { label: 'Repeated lines', file: 'repeated-lines.txt' },
  once: { label: 'Lines that occur once', file: 'single-lines.txt' },
};

export default function DuplicateLineRemover() {
  const [input, setInput] = useState('');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [trim, setTrim] = useState(true);
  const [keepBlank, setKeepBlank] = useState(false);

  const [show, setShow] = useState<keyof typeof VIEWS>('out');

  const result = useMemo(() => (input ? dedupe(input, { ignoreCase, trim, keepBlank }) : null), [input, ignoreCase, trim, keepBlank]);

  return (
    <ToolPage id="duplicate_line_remover">
      <Panel title="Remove duplicates" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <Field label="Lines" htmlFor="dedupe-input">
            <TextArea
              id="dedupe-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'apple\nbanana\napple\ncherry'}
              rows={12}
              autoFocus
            />
          </Field>
          <Output label={VIEWS[show].label} value={result?.[show] ?? ''} rows={12} fileName={VIEWS[show].file} />
        </TwoPane>

        <Toolbar className="mt-4 gap-x-5">
          <Segmented
            size="sm"
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              { value: 'out', label: 'Unique' },
              { value: 'repeated', label: 'Repeated only' },
              { value: 'once', label: 'Once only' },
            ]}
          />
          <Checkbox label="Ignore case" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
          <Checkbox label="Ignore leading and trailing spaces" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
          <Checkbox label="Keep blank lines" checked={keepBlank} onChange={(e) => setKeepBlank(e.target.checked)} />
        </Toolbar>

        {result && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:max-w-xl">
            <Stat label="Lines in" value={result.before.toLocaleString()} />
            <Stat label="Lines out" value={result.after.toLocaleString()} />
            <Stat label="Duplicates removed" value={result.duplicates.toLocaleString()} />
            <Stat label="Blank lines removed" value={result.blanks.toLocaleString()} />
          </div>
        )}
      </Panel>
    </ToolPage>
  );
}
