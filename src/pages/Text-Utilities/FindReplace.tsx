import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, Output, Panel, Segmented, Stat, TextArea, Toolbar, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import useDebounce from '../../hooks/useDebounce';
import { useWorkerTask } from '../../hooks/useWorkerTask';
import { buildRegExp, MAX_SPANS, type FindRequest, type FindResponse } from '../../utils/findReplace';
import { plural } from '../../utils/text';

// The search runs in a worker so a pattern that backtracks without end can be killed.
const createWorker = () => new Worker(new URL('./findReplace.worker.ts', import.meta.url), { type: 'module' });

/** Above this the source is not echoed back with highlights; the result is still produced. */
const HIGHLIGHT_LIMIT = 200_000;

type Mode = 'plain' | 'regex';

const MODES: { value: Mode; label: string }[] = [
  { value: 'plain', label: 'Plain text' },
  { value: 'regex', label: 'Regular expression' },
];

/** The text with each matched span wrapped in <mark>. */
function highlight(text: string, spans: [number, number][]): ReactNode[] {
  const out: ReactNode[] = [];
  let cursor = 0;
  spans.forEach(([start, end], i) => {
    if (start > cursor) out.push(text.slice(cursor, start));
    out.push(
      <mark key={i} className="rounded-sm bg-primary/20 text-ink">
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  });
  if (cursor < text.length) out.push(text.slice(cursor));
  return out;
}

export default function FindReplace() {
  const [text, setText] = useState('');
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [mode, setMode] = useState<Mode>('plain');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [multiline, setMultiline] = useState(false);
  const [dotAll, setDotAll] = useState(false);
  const regex = mode === 'regex';

  // Syntax errors are cheap to find here and worth showing without the debounce.
  const syntaxError = useMemo(() => {
    if (!find) return '';
    try {
      buildRegExp({ find, regex, caseSensitive, wholeWord, multiline, dotAll });
      return '';
    } catch (e) {
      return getErrorMessage(e, 'Invalid pattern.');
    }
  }, [find, regex, caseSensitive, wholeWord, multiline, dotAll]);

  const request = useMemo<FindRequest | null>(
    () => (find && text && !syntaxError ? { text, find, replacement, regex, caseSensitive, wholeWord, multiline, dotAll } : null),
    [text, find, replacement, regex, caseSensitive, wholeWord, multiline, dotAll, syntaxError]
  );
  const debounced = useDebounce(request, 150);
  const task = useWorkerTask<FindRequest, FindResponse>(createWorker, 2000);
  const { run } = task;
  const sent = useRef('');
  useEffect(() => {
    sent.current = debounced?.text ?? '';
    run(debounced);
  }, [debounced, run]);

  // A result always answers the request sent last, so the two are paired as it
  // arrives; by a later render `debounced` may already be newer text, and the
  // spans would land in the wrong places.
  const [answer, setAnswer] = useState<{ result: FindResponse | null; text: string }>({ result: null, text: '' });
  if (answer.result !== task.result) setAnswer({ result: task.result, text: sent.current });

  const error = task.error || answer.result?.error || '';
  const result = error ? null : answer.result;
  const searched = answer.text;
  const tooLong = searched.length > HIGHLIGHT_LIMIT;
  const matchedText = result && !tooLong ? result.spans.map(([start, end]) => searched.slice(start, end)).join('\n') : '';

  return (
    <ToolPage id="find_replace">
      <Panel
        title="Find and replace"
        actions={
          <ClearButton
            onClick={() => {
              setText('');
              setFind('');
              setReplacement('');
            }}
            disabled={!text && !find && !replacement}
          />
        }
      >
        <Segmented label="Search mode" value={mode} onChange={setMode} options={MODES} />
        <TwoPane className="mt-3">
          <Field
            label="Find"
            htmlFor="fr-find"
            error={syntaxError || undefined}
            hint={regex ? 'JavaScript syntax with the Unicode flag: \\p{L} works, and . is one whole character.' : 'Matched exactly as typed, line breaks included.'}
          >
            <TextArea
              id="fr-find"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder={regex ? '(\\d{4})-(\\d{2})-(\\d{2})' : 'colour'}
              rows={2}
              autoFocus
            />
          </Field>
          <Field
            label="Replace with"
            htmlFor="fr-replace"
            hint={regex ? '$1, $<name> and $& insert what matched; \\n and \\t insert a line break or tab.' : 'Inserted exactly as typed; $ has no special meaning.'}
          >
            <TextArea
              id="fr-replace"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder={regex ? '$3/$2/$1' : 'color'}
              rows={2}
            />
          </Field>
        </TwoPane>
        <Toolbar className="mt-3 gap-x-5">
          <Checkbox label="Case-sensitive" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
          <Checkbox label="Whole word" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} />
          <Checkbox label="^ and $ match each line" checked={regex && multiline} disabled={!regex} onChange={(e) => setMultiline(e.target.checked)} />
          <Checkbox label=". matches line breaks" checked={regex && dotAll} disabled={!regex} onChange={(e) => setDotAll(e.target.checked)} />
        </Toolbar>

        <Field label="Text" htmlFor="fr-text" className="mt-4">
          <TextArea
            id="fr-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste the text to search"
            rows={8}
            mono={false}
            autoSize={text.length < HIGHLIGHT_LIMIT}
          />
        </Field>

        {error && (
          <Callout tone="error" className="mt-4">
            {error}
            {task.error && ' The search was stopped. A pattern with nested repeats such as (a+)+ can take this long; make it more specific.'}
          </Callout>
        )}
        <span className="sr-only" aria-live="polite">
          {task.busy ? 'Searching' : result ? plural(result.total, 'match', 'matches') : ''}
        </span>

        <div className="mt-4 space-y-3">
          <Stat label="Matches" value={(result?.total ?? 0).toLocaleString()} className="sm:max-w-[12rem]" />
          {result && result.empty > 0 && (
            <Callout tone="info">
              {result.empty.toLocaleString()} of these matched nothing at all: the pattern can match an empty string, so the replacement was inserted at
              those positions.
            </Callout>
          )}
          {result && !tooLong && result.total - result.empty > result.spans.length && (
            <Callout tone="info">
              Highlighting the first {MAX_SPANS.toLocaleString()} matches. All {result.total.toLocaleString()} are replaced in the result.
            </Callout>
          )}
          <TwoPane>
            <Output label="Matches in the text" copyText={matchedText}>
              <div className="thin-scroll h-[15.25rem] overflow-auto whitespace-pre-wrap break-words px-3 py-2 text-sm leading-relaxed text-ink">
                {!result ? (
                  <span className="text-muted">Matches are highlighted here</span>
                ) : tooLong ? (
                  <span className="text-muted">Highlighting is switched off above {HIGHLIGHT_LIMIT.toLocaleString()} characters. The result is complete.</span>
                ) : (
                  highlight(searched, result.spans)
                )}
              </div>
            </Output>
            <Output label="Result" value={result?.replaced ?? ''} rows={10} mono={false} fileName="replaced.txt" placeholder="The text with every match replaced" />
          </TwoPane>
        </div>
      </Panel>
    </ToolPage>
  );
}
