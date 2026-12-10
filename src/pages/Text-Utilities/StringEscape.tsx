import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, Field, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { escapeString, unescapeString, type EscapeFormat } from '../../utils/stringEscape';

type Direction = 'escape' | 'unescape';

const FORMATS: { value: EscapeFormat; label: string; escape: string; unescape: string; sample: string; escaped: string }[] = [
  {
    value: 'json',
    label: 'JSON',
    escape: 'Escapes ", \\ and control characters exactly as JSON.stringify does.',
    unescape: 'Reads JSON escapes, with or without the surrounding quotes. An escape JSON does not define is an error.',
    sample: 'She said "hi"\nC:\\temp',
    escaped: '"She said \\"hi\\"\\nC:\\\\temp"',
  },
  {
    value: 'js',
    label: 'JavaScript',
    escape: 'Escapes quotes, backslashes, line breaks and invisible characters for a string literal.',
    unescape: 'Reads \\n, \\xHH, \\uHHHH, \\u{…} and line continuations, with or without the surrounding quotes.',
    sample: "It's 5 o'clock\tsomewhere",
    escaped: "'It\\'s 5 o\\'clock\\tsomewhere'",
  },
  {
    value: 'python',
    label: 'Python',
    escape: 'Escapes quotes, backslashes, line breaks and invisible characters for a str literal.',
    unescape: 'Reads \\n, \\xHH, \\uHHHH, \\UHHHHHHHH and octal escapes, with or without the surrounding quotes.',
    sample: "It's 5 o'clock\tsomewhere",
    escaped: "'It\\'s 5 o\\'clock\\tsomewhere'",
  },
  {
    value: 'sql',
    label: 'SQL',
    escape: 'Doubles single quotes, the standard SQL way. Backslashes are left as they are.',
    unescape: 'Turns each doubled quote back into one and drops the surrounding quotes.',
    sample: "O'Brien",
    escaped: "'O''Brien'",
  },
  {
    value: 'csv',
    label: 'CSV',
    escape: 'Treats the input as one field: quoted if it holds a comma, quote, line break or edge space.',
    unescape: 'Reads one field: drops the surrounding quotes and un-doubles the quotes inside.',
    sample: 'Smith, "Jo"',
    escaped: '"Smith, ""Jo"""',
  },
  {
    value: 'shell',
    label: 'Shell',
    escape: 'Wraps the text in single quotes so a POSIX shell passes it on unchanged.',
    unescape: "Reads one shell word: single quotes, double quotes, $'…' and backslashes. Nothing is expanded.",
    sample: "it's $HOME",
    escaped: "'it'\\''s $HOME'",
  },
  {
    value: 'regex',
    label: 'Regex',
    escape: 'Escapes \\ ^ $ . * + ? ( ) [ ] { } | and / so the text matches literally. Escape only.',
    unescape: '',
    sample: 'price (USD): $4.99?',
    escaped: '',
  },
];

const HAS_QUOTES = new Set<EscapeFormat>(['json', 'js', 'python', 'sql']);
const HAS_ASCII = new Set<EscapeFormat>(['json', 'js', 'python']);

export default function StringEscape() {
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<EscapeFormat>('json');
  const [chosen, setDirection] = useState<Direction>('escape');
  const [quotes, setQuotes] = useState(false);
  const [ascii, setAscii] = useState(false);
  const deferred = useDeferredValue(input);

  const direction: Direction = format === 'regex' ? 'escape' : chosen;
  const info = FORMATS.find((f) => f.value === format)!;

  const result = useMemo(() => {
    if (!deferred) return { out: '', error: '' };
    try {
      if (direction === 'escape' || format === 'regex') return { out: escapeString(deferred, format, { quotes, ascii }), error: '' };
      return { out: unescapeString(deferred, format), error: '' };
    } catch (e) {
      return { out: '', error: getErrorMessage(e, 'Could not unescape this text.') };
    }
  }, [deferred, format, direction, quotes, ascii]);

  return (
    <ToolPage id="string_escape">
      <Panel
        title={direction === 'escape' ? 'Escape' : 'Unescape'}
        actions={
          <>
            <Segmented size="sm" label="Format" value={format} onChange={setFormat} options={FORMATS.map(({ value, label }) => ({ value, label }))} />
            {format !== 'regex' && (
              <Segmented
                size="sm"
                label="Direction"
                value={direction}
                onChange={setDirection}
                options={[
                  { value: 'escape', label: 'Escape' },
                  { value: 'unescape', label: 'Unescape' },
                ]}
              />
            )}
            {direction === 'escape' && HAS_QUOTES.has(format) && (
              <Checkbox label="Add quotes" checked={quotes} onChange={(e) => setQuotes(e.target.checked)} className="px-2" />
            )}
            {direction === 'escape' && HAS_ASCII.has(format) && (
              <Checkbox label="ASCII only" checked={ascii} onChange={(e) => setAscii(e.target.checked)} className="px-2" />
            )}
            <ClearButton onClick={() => setInput('')} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field
            label={direction === 'escape' ? 'Text' : `${info.label} string`}
            htmlFor="escape-input"
            error={result.error || undefined}
            hint={direction === 'escape' ? info.escape : info.unescape}
          >
            <TextArea
              id="escape-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={direction === 'escape' ? info.sample : info.escaped}
              rows={10}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
          </Field>
          <Output label={direction === 'escape' ? `${info.label} string` : 'Text'} value={result.out} rows={10} />
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
