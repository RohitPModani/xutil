import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, Field, FileDrop, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { useSourceText } from '../../hooks/useSourceText';

/* ---- Logic (pure; exercised by scripts/check-dev-generators.mjs) -------- */

interface MinifyOptions {
  /** Keep optimiser hints and MySQL conditional comments. */
  keepHints: boolean;
  /** A line break after each `;` instead of one line in all. */
  perStatement: boolean;
  /** MySQL rules: `#` comments, `--` needs a space after it, backslash escapes in strings, comments do not nest, no dollar quotes. */
  mysql: boolean;
}

const SQL_WORD = /[\w$\u0080-￿]/;
const SQL_SPACE = /\s+/y;
// A run with nothing that can start a string, a quoted name, a comment or a statement break.
const SQL_PLAIN = /[^\s'"`[$\-/#;]+/y;
const SQL_DOLLAR_TAG = /\$(?:[A-Za-z_\u0080-￿][\w\u0080-￿]*)?\$/y;

const lineOf = (sql: string, index: number) => sql.slice(0, index).split('\n').length;

/** Index just past the quoted run that opens at `start`, or -1. A doubled closing character is an escape. */
function endOfQuoted(sql: string, start: number, close: string, backslash: boolean): number {
  let i = start + 1;
  while (i < sql.length) {
    if (backslash && sql[i] === '\\') i += 2;
    else if (sql[i] !== close) i++;
    else if (sql[i + 1] === close) i += 2;
    else return i + 1;
  }
  return -1;
}

/** Index just past the block comment that opens at `start`, or -1. */
function endOfComment(sql: string, start: number, nested: boolean): number {
  let depth = 1;
  let i = start + 2;
  while (i < sql.length) {
    if (sql.startsWith('*/', i)) {
      i += 2;
      if (--depth === 0) return i;
    } else if (nested && sql.startsWith('/*', i)) {
      depth++;
      i += 2;
    } else i++;
  }
  return -1;
}

/**
 * Removes comments and collapses whitespace. Strings, quoted names and
 * dollar-quoted bodies are copied through untouched. Whitespace is dropped
 * only next to a comma, a semicolon, after `(` and before `)`; everywhere else
 * a run of whitespace or a removed comment becomes one space, so two tokens
 * that were apart never join (`a - -b` stays `a - -b`).
 */
function minifySql(sql: string, opts: MinifyOptions): string {
  let out = '';
  let gap: '' | ' ' | '\n' = '';
  let lastWasString = false;

  const emit = (piece: string, isString = false) => {
    if (out) {
      const prev = out[out.length - 1];
      if (prev === ';' && opts.perStatement) out += '\n';
      // Two string constants are joined into one only across a line break in standard SQL and PostgreSQL, so that break stays.
      else if (gap === '\n' && isString && lastWasString) out += '\n';
      // Quoted pieces never end in "(", "," or ";" and never start with ")", "," or ";", so these are real punctuation.
      else if (gap && !'(,;'.includes(prev) && !'),;'.includes(piece[0])) out += ' ';
    }
    out += piece;
    gap = '';
    lastWasString = isString;
  };
  const unclosed = (what: string, at: number, fix: string) => new Error(`The ${what} that starts on line ${lineOf(sql, at)} is never closed. ${fix}`);

  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const next = sql[i + 1];

    SQL_SPACE.lastIndex = i;
    const space = SQL_SPACE.exec(sql);
    if (space) {
      if (/[\n\r]/.test(space[0])) gap = '\n';
      else if (!gap) gap = ' ';
      i += space[0].length;
      continue;
    }

    // In MySQL "--" starts a comment only before a space or control character (or the end), so `a--1` is still arithmetic there.
    const dashComment = c === '-' && next === '-' && (!opts.mysql || !(sql.charCodeAt(i + 2) > 32));
    if (dashComment || (c === '#' && opts.mysql)) {
      const eol = sql.indexOf('\n', i);
      i = eol < 0 ? sql.length : eol;
      if (!gap) gap = ' ';
      continue;
    }

    if (c === '/' && next === '*') {
      const end = endOfComment(sql, i, !opts.mysql);
      if (end < 0) throw unclosed('comment', i, 'Add */ where it should end.');
      const hint = sql[i + 2] === '+' || sql[i + 2] === '!';
      if (hint && opts.keepHints) emit(sql.slice(i, end));
      else if (!gap) gap = ' ';
      i = end;
      continue;
    }

    if (c === "'") {
      // PostgreSQL E'…' strings use backslash escapes; so do all MySQL strings.
      const eString = /[eE]/.test(sql[i - 1] ?? '') && !SQL_WORD.test(sql[i - 2] ?? '');
      const end = endOfQuoted(sql, i, "'", opts.mysql || eString);
      if (end < 0) throw unclosed('string', i, "Add the closing ' or remove the stray one.");
      emit(sql.slice(i, end), true);
      i = end;
      continue;
    }

    if (c === '"' || c === '`') {
      const end = endOfQuoted(sql, i, c, opts.mysql && c === '"');
      if (end < 0) throw unclosed('quoted name', i, `Add the closing ${c} or remove the stray one.`);
      emit(sql.slice(i, end));
      i = end;
      continue;
    }

    // [bracketed name], unless the bracket follows a name, ")" or "]" with no space: that is an array subscript.
    if (c === '[' && !/[\w$\u0080-￿)\]"]/.test(sql[i - 1] ?? '')) {
      const end = endOfQuoted(sql, i, ']', false);
      if (end > 0 && !sql.slice(i, end).includes('\n')) {
        emit(sql.slice(i, end));
        i = end;
        continue;
      }
    }

    if (c === '$' && !opts.mysql && !SQL_WORD.test(sql[i - 1] ?? '')) {
      SQL_DOLLAR_TAG.lastIndex = i;
      const tag = SQL_DOLLAR_TAG.exec(sql)?.[0];
      if (tag) {
        const close = sql.indexOf(tag, i + tag.length);
        if (close < 0) throw unclosed('dollar-quoted string', i, `Add ${tag} where it should end.`);
        emit(sql.slice(i, close + tag.length));
        i = close + tag.length;
        continue;
      }
    }

    SQL_PLAIN.lastIndex = i;
    const plain = SQL_PLAIN.exec(sql)?.[0] ?? c;
    emit(plain);
    i += plain.length;
  }
  return out;
}

/* ---- Page --------------------------------------------------------------- */

type Layout = 'one' | 'statement';

export default function SqlMinifier() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [layout, setLayout] = useState<Layout>('one');
  const [keepHints, setKeepHints] = useState(true);
  const [mysql, setMysql] = useState(false);
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: '', error: '' };
    try {
      return { out: minifySql(deferred, { keepHints, mysql, perStatement: layout === 'statement' }), error: '' };
    } catch (e) {
      return { out: '', error: getErrorMessage(e, 'Could not read this SQL.') };
    }
  }, [deferred, layout, keepHints, mysql]);

  const saved = deferred.length - result.out.length;
  const savedNote = result.out
    ? `${deferred.length.toLocaleString()} → ${result.out.length.toLocaleString()} characters · ${saved.toLocaleString()} saved (${Math.round((saved / deferred.length) * 100)}%)`
    : '';

  return (
    <ToolPage id="sql_minifier">
      <Panel
        title="Minify"
        actions={
          <>
            <Segmented
              size="sm"
              label="Output layout"
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'one', label: 'One line' },
                { value: 'statement', label: 'One line per statement' },
              ]}
            />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field label="SQL" htmlFor="sqlmin-input" error={result.error || undefined}>
            <TextArea
              id="sqlmin-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'SELECT id, name -- the key\nFROM users\nWHERE active = 1;'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".sql,text/plain" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <div className="min-w-0 space-y-3">
            <Output label="Minified" value={result.out} rows={12} fileName={`${fileBase || 'query'}.min.sql`} mime="application/sql" />
            {savedNote && <p className="font-mono text-xs tabular-nums text-muted">{savedNote}</p>}
            <div className="flex flex-col gap-2">
              <Checkbox label="Keep optimiser hints /*+ … */ and MySQL /*! … */ comments" checked={keepHints} onChange={(e) => setKeepHints(e.target.checked)} />
              <Checkbox label="MySQL rules: # comments and backslash escapes in strings" checked={mysql} onChange={(e) => setMysql(e.target.checked)} />
            </div>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
