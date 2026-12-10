import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, Field, Panel, Stat, TextArea } from '../../ui';

const fmt = new Intl.NumberFormat();

// Intl.Segmenter is not in the ES2020 lib typings; declare the bit used here.
type Segmenter = { segment(text: string): Iterable<unknown> };
const segmenter: Segmenter | null =
  'Segmenter' in Intl
    ? new (Intl as unknown as { Segmenter: new (locale: undefined, o: { granularity: 'grapheme' }) => Segmenter }).Segmenter(undefined, {
        granularity: 'grapheme',
      })
    : null;

/** User-perceived characters (graphemes) where the browser can segment them, otherwise code points. */
function countChars(text: string) {
  if (!segmenter) return [...text].length;
  let n = 0;
  for (const _ of segmenter.segment(text)) n++;
  return n;
}

/** Words as a reader sees them: letters and digits, with inner apostrophes and hyphens. */
const uniqueWords = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).size;

// Adult averages: 238 words a minute silently (Brysbaert, 2019), about 150 aloud.
const duration = (words: number, perMinute: number) => {
  const s = Math.round((words / perMinute) * 60);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
};

const CHAR_LABEL = segmenter ? 'Characters (graphemes)' : 'Characters (code points)';

export default function StringCounter() {
  const [text, setText] = useState('');

  const stats = useMemo(() => {
    const words = text.split(/\s+/).filter(Boolean);
    return [
      { label: CHAR_LABEL, value: countChars(text) },
      { label: 'Without spaces', value: countChars(text.replace(/\s/g, '')) },
      { label: 'UTF-16 units', value: text.length },
      { label: 'Bytes (UTF-8)', value: new TextEncoder().encode(text).length },
      { label: 'Words', value: words.length },
      { label: 'Unique words', value: uniqueWords(text) },
      { label: 'Lines', value: text ? text.split('\n').length : 0 },
      { label: 'Sentences', value: text.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length },
      { label: 'Paragraphs', value: text.split(/\n\s*\n/).filter((p) => p.trim()).length },
      { label: 'Longest line', value: text.split('\n').reduce((n, l) => Math.max(n, l.length), 0) },
      { label: 'Reading time', value: duration(words.length, 238) },
      { label: 'Speaking time', value: duration(words.length, 150) },
    ];
  }, [text]);

  return (
    <ToolPage id="string_counter">
      <Panel title="Count" actions={<ClearButton onClick={() => setText('')} disabled={!text} />}>
        <Field label="Text" htmlFor="count-input">
          <TextArea
            id="count-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            sample={'The quick brown fox jumps over the lazy dog. It took 0.3 seconds!\n\nThen the dog woke up, and the fox was gone. \u{1F98A}'}
            placeholder="Paste or type anything. Counts update as you go."
            rows={8}
            mono={false}
            autoFocus
            autoSize={text.length < 200_000}
          />
        </Field>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <Stat key={s.label} label={s.label} value={typeof s.value === 'number' ? fmt.format(s.value) : s.value} />
          ))}
        </div>
        <span className="sr-only" aria-live="polite">
          {text ? `${fmt.format(Number(stats[4].value))} words, ${fmt.format(Number(stats[0].value))} characters` : ''}
        </span>
      </Panel>
    </ToolPage>
  );
}
