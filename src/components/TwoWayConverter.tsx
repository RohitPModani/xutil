import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import ToolPage from './ToolPage';
import { Callout, ClearButton, Field, FileDrop, Output, Panel, Segmented, TextArea, TwoPane } from '../ui';
import { useSourceText } from '../hooks/useSourceText';
import { getErrorMessage } from '../utils/errors';
import { hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../utils/json';

export interface Format {
  /** Short label used in the direction switch, e.g. "YAML". */
  label: string;
  ext: string;
  mime: string;
  /** True when this side is JSON, so big-integer loss can be flagged. */
  json?: boolean;
}

export interface TwoWayConverterProps {
  /** Registry id. */
  id: string;
  formats: [Format, Format];
  /** File types accepted by the drop zone, e.g. ".yaml,.yml,.json". */
  accept: string;
  /** Which side the text looks like; null when unsure (defaults to side 0). */
  detect: (input: string) => 0 | 1 | null;
  /**
   * Converts text from side `from` to the other side. Throw to report an
   * error. Return `{ out, note }` to add a remark under the panes about what
   * the conversion did to the data (a duplicate key dropped, a rule applied).
   */
  convert: (input: string, from: 0 | 1) => string | { out: string; note?: string };
  placeholder?: string;
  hint?: string;
  /** Extra controls rendered above the panes (delimiter choice, etc.). */
  options?: ReactNode;
  /** Do not soft-wrap the output (CSV, wide XML). */
  wrapOutput?: boolean;
  maxSizeMB?: number;
  /** The page for the opposite direction (/json-to-yaml): starts fixed on side 1 → side 0 instead of Auto. */
  reverse?: boolean;
}

type Mode = 'auto' | 0 | 1;

/**
 * The shared shape of every "X ⇄ Y" page: one input (typed or from a file),
 * auto-detected direction with an override, one output named after the file.
 * Conversion runs on a deferred copy of the input so typing stays responsive
 * with large documents.
 */
export function TwoWayConverter({ id, formats, accept, detect, convert, placeholder, hint, options, wrapOutput = true, maxSizeMB = 5, reverse = false }: TwoWayConverterProps) {
  const { text: input, setText, file, fileBase, loadFile, clear } = useSourceText();
  const [mode, setMode] = useState<Mode>(reverse ? 1 : 'auto');
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return null;
    const from: 0 | 1 = mode === 'auto' ? (detect(deferred) ?? 0) : mode;
    const to: 0 | 1 = from === 0 ? 1 : 0;
    try {
      const converted = convert(deferred, from);
      const { out, note = '' }: { out: string; note?: string } = typeof converted === 'string' ? { out: converted } : converted;
      return { out, note, from, to, error: '' };
    } catch (e) {
      return { out: '', note: '', from, to, error: getErrorMessage(e, 'Could not parse the input.') };
    }
  }, [deferred, mode, detect, convert]);

  // The reverse page lists its own direction first.
  const [a, b] = reverse ? [formats[1], formats[0]] : formats;
  const sides = reverse ? ['1', '0'] : ['0', '1'];
  // A page's own hint describes its opening state; after a switch the generic one is accurate.
  const emptyHint =
    mode === (reverse ? 1 : 'auto') && hint
      ? hint
      : mode === 'auto'
        ? `Paste ${a.label} or ${b.label}. Direction is detected automatically.`
        : `Paste ${formats[mode].label} to convert it to ${formats[mode === 0 ? 1 : 0].label}.`;
  const toFormat = result ? formats[result.to] : null;
  const fromFormat = result ? formats[result.from] : null;
  const bigInts = useMemo(() => Boolean(result && !result.error && (fromFormat?.json || toFormat?.json) && hasUnsafeIntegers(fromFormat?.json ? deferred : result.out)), [result, fromFormat, toFormat, deferred]);

  return (
    <ToolPage id={id}>
      <Panel
        title="Convert"
        actions={
          <>
            <Segmented
              size="sm"
              label="Direction"
              value={mode === 'auto' ? 'auto' : String(mode)}
              onChange={(v) => setMode(v === 'auto' ? 'auto' : (Number(v) as 0 | 1))}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: sides[0], label: `${a.label} → ${b.label}` },
                { value: sides[1], label: `${b.label} → ${a.label}` },
              ]}
            />
            <ClearButton onClick={clear} disabled={!input} />
          </>
        }
      >
        {options && <div className="mb-4 flex flex-wrap items-end gap-3">{options}</div>}
        <TwoPane>
          <Field
            label="Input"
            htmlFor={`${id}-input`}
            error={result?.error}
            hint={result && !result.error ? (mode === 'auto' ? `Detected ${fromFormat?.label}; converting to ${toFormat?.label}.` : `Converting ${fromFormat?.label} to ${toFormat?.label}.`) : emptyHint}
          >
            <TextArea
              id={`${id}-input`}
              value={input}
              onChange={(e) => setText(e.target.value)}
              // The placeholder is written for the page's opening direction.
              sample={mode === (reverse ? 1 : 'auto') || mode === (reverse ? 1 : 0)}
              placeholder={placeholder}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept={accept} label="Load a file" file={file} maxSizeMB={maxSizeMB} onFile={loadFile} onClear={clear} />
          </Field>
          <Output
            label={toFormat ? `Output · ${toFormat.label}` : 'Output'}
            value={result?.out ?? ''}
            rows={12}
            wrap={wrapOutput}
            fileName={`${fileBase || 'converted'}.${toFormat?.ext ?? 'txt'}`}
            mime={toFormat?.mime}
          />
        </TwoPane>
        {result?.note && (
          <Callout tone="info" className="mt-4">
            {result.note}
          </Callout>
        )}
        {bigInts && (
          <Callout tone="info" className="mt-4">
            {UNSAFE_INTEGER_NOTE}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
