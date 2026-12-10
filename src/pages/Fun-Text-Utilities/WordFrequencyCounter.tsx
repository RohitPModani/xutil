import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Button, Checkbox, ClearButton, EmptyState, Field, KeyValueList, Output, Panel, Segmented, Stat, TextArea, Toolbar, TwoPane } from '../../ui';

const STOP_WORDS = new Set(
  'a an and are as at be but by for from has he in is it its of on or that the this to was were will with you your i we they not no so if then than there their'.split(' ')
);

// Letters or digits in any script, with inner apostrophes ("don't" is one word).
const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const TOP = 200;

// count:start
/**
 * Runs of `size` words and how often each occurs, most frequent first. Phrases
 * stay inside a sentence. With `skip`, words in it are dropped, and so are
 * phrases that start or end with one ("of the", "the end").
 */
function countWords(text: string, size: number, skip: Set<string> | null): { total: number; rows: [string, number][] } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const sentence of size > 1 ? text.split(/[.!?;:]+(?=\s|$)|\n+/) : [text]) {
    const words = sentence.match(WORD) ?? [];
    for (let i = 0; i + size <= words.length; i++) {
      if (skip && (skip.has(words[i].toLowerCase()) || skip.has(words[i + size - 1].toLowerCase()))) continue;
      const phrase = words.slice(i, i + size).join(' ');
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
      total++;
    }
  }
  return { total, rows: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}
// count:end

const format = (n: number) => new Intl.NumberFormat().format(n);

export default function WordFrequencyCounter() {
  const [input, setInput] = useState('');
  const [ignoreCase, setIgnoreCase] = useState(true);
  const [skipStopWords, setSkipStopWords] = useState(false);
  const [size, setSize] = useState<'1' | '2' | '3'>('1');
  const [showAll, setShowAll] = useState(false);
  const deferred = useDeferredValue(input);

  const result = useMemo(
    () => countWords(ignoreCase ? deferred.toLowerCase() : deferred, Number(size), skipStopWords ? STOP_WORDS : null),
    [deferred, ignoreCase, skipStopWords, size]
  );
  const share = (c: number) => ((c / result.total) * 100).toFixed(1);

  const tsv = result.rows.map(([w, c]) => `${w}\t${c}\t${share(c)}%`).join('\n');
  const shown = showAll ? result.rows : result.rows.slice(0, TOP);

  return (
    <ToolPage id="word_frequency_counter">
      <Panel title="Count" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <div className="space-y-4">
            <Field label="Text" htmlFor="wf-input">
              <TextArea id="wf-input" value={input} onChange={(e) => setInput(e.target.value)} sample placeholder="This is fun, this is great" rows={10} stats autoFocus mono={false} autoSize={input.length < 200_000} />
            </Field>
            <Toolbar className="gap-x-5">
              <Segmented
                size="sm"
                label="Count"
                value={size}
                onChange={setSize}
                options={[
                  { value: '1', label: 'Words' },
                  { value: '2', label: '2-word phrases' },
                  { value: '3', label: '3-word' },
                ]}
              />
              <Checkbox label="Ignore case" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
              <Checkbox label="Ignore common words" checked={skipStopWords} onChange={(e) => setSkipStopWords(e.target.checked)} />
            </Toolbar>
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Counted" value={format(result.total)} />
              <Stat label="Unique" value={format(result.rows.length)} />
            </div>
            <Output label="Frequency" copyText={tsv} fileName="word-frequency.tsv" mime="text/tab-separated-values">
              {result.rows.length ? (
                <>
                  <KeyValueList items={shown.map(([w, c]) => ({ label: w, value: `${format(c)} · ${share(c)}%`, copy: w }))} />
                  {shown.length < result.rows.length && (
                    <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShowAll(true)}>
                      Show all {format(result.rows.length)} {size === '1' ? 'words' : 'phrases'}
                    </Button>
                  )}
                </>
              ) : (
                <EmptyState>Counts appear here</EmptyState>
              )}
            </Output>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
