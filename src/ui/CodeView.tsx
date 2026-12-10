import { useMemo, type KeyboardEvent } from 'react';
import { highlightLines, type TokenKind } from '../utils/highlight';
import { cn } from './cn';

/** Beyond this, thousands of spans cost more than colour is worth; Output falls back to a plain textarea. */
export const MAX_HIGHLIGHT = 60_000;

const COLOURS: Record<TokenKind, string> = {
  key: 'text-link',
  string: 'text-success',
  number: 'text-code-number',
  keyword: 'text-code-keyword',
  comment: 'text-muted',
};

export interface CodeViewProps {
  value: string;
  language: string;
  rows: number;
  wrap: boolean;
  labelledBy: string;
}

/** Read-only, coloured, line-numbered text. Select all stays inside the box, as it does in a textarea. */
export function CodeView({ value, language, rows, wrap, labelledBy }: CodeViewProps) {
  const lines = useMemo(() => highlightLines(value, language), [value, language]);

  const onKeyDown = (e: KeyboardEvent<HTMLPreElement>) => {
    if (e.key.toLowerCase() !== 'a' || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    window.getSelection()?.selectAllChildren(e.currentTarget);
  };

  return (
    <pre
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn(
        'code-view thin-scroll block max-h-[32rem] w-full overflow-auto rounded-md border border-line bg-surface py-2 pr-3 text-[13px] leading-relaxed text-ink',
        'focus:outline-2 focus:outline-primary focus:-outline-offset-1',
        wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
      )}
      style={{ minHeight: `calc(${rows * 1.625}em + 1.125rem)`, ['--gutter' as string]: `${String(lines.length).length}ch` }}
    >
      {lines.map((tokens, i) => (
        <span key={i} className="code-line">
          {tokens.length ? tokens.map((t, j) => (t.kind ? <span key={j} className={COLOURS[t.kind]}>{t.text}</span> : t.text)) : <br />}
        </span>
      ))}
    </pre>
  );
}
