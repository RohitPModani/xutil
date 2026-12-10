import { useDeferredValue, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, CopyButton, EmptyState, Field, FileDrop, Input, Panel, TextArea, Toolbar, cn, useFlash } from '../../ui';
import type { JsonValue } from '../../types/json';
import { describeJsonError } from '../../utils/json';
import { plural } from '../../utils/text';
import { useSourceText } from '../../hooks/useSourceText';

/* ---- Logic (pure: scripts/check-data-tools.mjs imports the code above export default) */

interface Row {
  /** JSONPath of the node, for example `$.users[0]['first name']`. */
  path: string;
  depth: number;
  /** Object key (a string), array index (a number), or `$` for the root. */
  label: string | number;
  value: JsonValue;
  /** null for a leaf value; otherwise whether the node's children are listed. */
  open: boolean | null;
}

interface TreeState {
  /** Text to look for in keys and values; '' lists the tree as opened. */
  query: string;
  /** Without a hand-made choice, which nodes are open: the top two levels, all, or none. */
  mode: 'auto' | 'all' | 'none';
  /** Nodes opened or closed by hand, by path. */
  overrides: Map<string, boolean>;
  /** Stop listing after this many rows (one more is returned so the caller knows there are more). */
  limit: number;
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** `.name` for plain names, `['a key']` for the rest (quote and backslash escaped), `[0]` for indexes. */
function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`;
  return IDENTIFIER.test(key) ? `${parent}.${key}` : `${parent}['${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`;
}

const isContainer = (v: JsonValue): v is JsonValue[] | { [key: string]: JsonValue } => v !== null && typeof v === 'object';

/** Calls `visit` for each child until it returns false. */
function eachChild(value: JsonValue[] | { [key: string]: JsonValue }, visit: (key: string | number, child: JsonValue) => boolean | void) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) if (visit(i, value[i]) === false) return;
  } else {
    for (const key of Object.keys(value)) if (visit(key, value[key]) === false) return;
  }
}

/**
 * The rows to draw, top to bottom. Without a query this walks only the open
 * nodes and stops at the limit, so its cost does not grow with the document.
 * With a query it visits every node once: a row is kept when its key or value
 * contains the text, or something below it does, and `matches` counts the
 * nodes that matched even when they fall beyond the limit.
 */
function visibleRows(root: JsonValue, { query, mode, overrides, limit }: TreeState): { rows: Row[]; matches: number; more: boolean } {
  const rows: Row[] = [];
  const q = query.trim().toLowerCase();
  let matches = 0;

  const plain = (value: JsonValue, key: string | number, path: string, depth: number) => {
    const container = isContainer(value);
    const open = container ? (overrides.get(path) ?? (q ? false : mode === 'all' || (mode === 'auto' && depth < 2))) : null;
    rows.push({ path, depth, label: key, value, open });
    if (container && open) {
      eachChild(value, (k, child) => {
        if (rows.length > limit) return false;
        plain(child, k, childPath(path, k), depth + 1);
      });
    }
  };

  const filtered = (value: JsonValue, key: string | number, path: string, depth: number): boolean => {
    const container = isContainer(value);
    const self = (depth > 0 && typeof key === 'string' && key.toLowerCase().includes(q)) || (!container && String(value).toLowerCase().includes(q));
    if (self) matches += 1;
    const mark = rows.length;
    const listed = mark <= limit;
    const row: Row = { path, depth, label: key, value, open: container ? true : null };
    if (listed) rows.push(row);
    if (!container) {
      if (listed && !self) rows.length = mark;
      return self;
    }
    let below = false;
    eachChild(value, (k, child) => {
      below = filtered(child, k, childPath(path, k), depth + 1) || below;
    });
    if (listed) {
      const override = overrides.get(path);
      if (!self && !below) {
        rows.length = mark;
      } else if (override === false || !below) {
        // Closed by hand, or only the node's own key matched: its children are not listed...
        rows.length = mark + 1;
        row.open = false;
        // ...unless it was opened by hand, and then all of them are.
        if (override === true) {
          rows.length = mark;
          plain(value, key, path, depth);
        }
      }
    }
    return self || below;
  };

  if (q) filtered(root, '$', '$', 0);
  else plain(root, '$', '$', 0);
  const more = rows.length > limit;
  if (more) rows.length = limit;
  return { rows, matches, more };
}

/* ---- Page --------------------------------------------------------------- */

/** Rows drawn at first, and added by each "Show more". */
const STEP = 1000;
/** Longest value text drawn on one row; the rest is cut with an ellipsis. */
const MAX_TEXT = 300;

const valueClass = (v: JsonValue) => (v === null ? 'italic text-muted' : typeof v === 'string' ? 'text-success' : typeof v === 'number' ? 'text-link' : 'text-danger');

/** `text` with each occurrence of `q` (already lower case) marked. */
function Marked({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, from)) {
    parts.push(text.slice(from, at), <mark key={at} className="rounded-sm bg-primary/25 text-inherit">{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

export default function JsonViewer() {
  const { text: input, setText, file, loadFile, clear } = useSourceText();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<TreeState['mode']>('auto');
  const [overrides, setOverrides] = useState(() => new Map<string, boolean>());
  const [limit, setLimit] = useState(STEP);
  const [selected, setSelected] = useState('');
  const [copied, flash] = useFlash();
  const deferred = useDeferredValue(input);
  const query = useDeferredValue(search);
  const q = query.trim().toLowerCase();

  /** A new document or a new search starts from a tree nobody has opened by hand. */
  const reset = (nextMode: TreeState['mode'] = 'auto') => {
    setMode(nextMode);
    if (overrides.size) setOverrides(new Map());
    setLimit(STEP);
  };

  const parsed = useMemo(() => {
    if (!deferred.trim()) return null;
    try {
      return { value: JSON.parse(deferred) as JsonValue, error: '' };
    } catch (e) {
      return { value: null, error: describeJsonError(e, deferred) };
    }
  }, [deferred]);

  const tree = useMemo(() => (parsed && !parsed.error ? visibleRows(parsed.value, { query, mode, overrides, limit }) : null), [parsed, query, mode, overrides, limit]);

  const toggle = (row: Row) => setOverrides(new Map(overrides).set(row.path, !row.open));
  const select = (path: string) => {
    setSelected(path);
    navigator.clipboard?.writeText(path).then(flash, () => {});
  };

  return (
    <ToolPage id="json_viewer">
      <Panel
        title="JSON"
        actions={
          <ClearButton
            onClick={() => {
              clear();
              reset();
              setSelected('');
            }}
            disabled={!input}
          />
        }
      >
        <Field label="Paste JSON or load a file" htmlFor="jv-input" error={parsed?.error || undefined}>
          <TextArea
            id="jv-input"
            value={input}
            onChange={(e) => {
              setText(e.target.value);
              reset();
            }}
            sample
            placeholder={'{"name": "xutil", "tags": ["json", "viewer"], "stats": {"tools": 42, "open": true}}'}
            rows={5}
            autoFocus
            autoSize={false}
          />
          <FileDrop
            className="mt-3"
            accept=".json,.txt"
            label="Load a file"
            file={file}
            onFile={(f) => {
              reset();
              void loadFile(f);
            }}
            onClear={clear}
          />
        </Field>
      </Panel>

      {tree && (
        <Panel
          title="Tree"
          bodyClassName="p-0"
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={() => reset('all')} disabled={Boolean(q)}>
                Expand all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => reset('none')} disabled={Boolean(q)}>
                Collapse all
              </Button>
            </>
          }
        >
          <Toolbar className="items-start gap-x-4 gap-y-3 border-b border-line p-4">
            <Field
              label="Search keys and values"
              htmlFor="jv-search"
              className="w-full sm:w-64"
              hint={q ? `${plural(tree.matches, 'match', 'matches')}. Other nodes are hidden.` : undefined}
            >
              <Input
                id="jv-search"
                type="search"
                mono={false}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  reset(mode);
                }}
                placeholder="Text to find"
                autoComplete="off"
              />
            </Field>
            <Field
              label="JSONPath of the selected node"
              htmlFor="jv-path"
              className="w-full min-w-0 flex-1 sm:w-auto"
              hint={copied ? 'Copied to the clipboard.' : 'Click a key in the tree to copy its path.'}
              actions={<CopyButton text={selected} compact />}
            >
              <Input id="jv-path" readOnly value={selected} placeholder="$" />
            </Field>
          </Toolbar>
          {tree.rows.length === 0 ? (
            <EmptyState>No key or value contains that text. Shorten or clear the search.</EmptyState>
          ) : (
            <div className="thin-scroll max-h-[40rem] overflow-auto py-1 font-mono text-[13px] leading-relaxed">
              {tree.rows.map((row) => {
                const { value } = row;
                const text = typeof value === 'string' ? JSON.stringify(value) : String(value);
                const Chevron = row.open ? ChevronDown : ChevronRight;
                return (
                  <div
                    key={row.path}
                    className={cn('flex items-start gap-1 pr-3 hover:bg-surface', selected === row.path && 'bg-surface')}
                    style={{ paddingLeft: 8 + Math.min(row.depth, 20) * 14 }}
                  >
                    {row.open === null ? (
                      <span className="w-5 shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggle(row)}
                        aria-expanded={row.open}
                        aria-label={`${row.open ? 'Collapse' : 'Expand'} ${row.path}`}
                        className="mt-0.5 flex h-4 w-5 shrink-0 items-center justify-center rounded text-muted hover:text-ink"
                      >
                        <Chevron className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => select(row.path)} title={`Copy ${row.path}`} className="min-w-0 break-all text-left text-ink hover:underline">
                      <Marked text={String(row.label)} q={row.depth > 0 && typeof row.label === 'string' ? q : ''} />
                    </button>
                    <span className="text-muted">:</span>
                    {isContainer(value) ? (
                      <span className="whitespace-nowrap text-muted">
                        {Array.isArray(value) ? `[${plural(value.length, 'item')}]` : `{${plural(Object.keys(value).length, 'key')}}`}
                      </span>
                    ) : (
                      <span className={cn('min-w-0 whitespace-pre-wrap break-all', valueClass(value))}>
                        <Marked text={text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text} q={q} />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {tree.more && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted">
              <span>The first {limit.toLocaleString()} rows are drawn. Collapse a node or search to narrow the tree.</span>
              <Button size="sm" onClick={() => setLimit(limit + STEP)}>
                Show {STEP.toLocaleString()} more
              </Button>
            </div>
          )}
        </Panel>
      )}
      {parsed && !parsed.error && !isContainer(parsed.value) && (
        <Callout tone="info">This JSON is a single value, so there is no tree to open.</Callout>
      )}
    </ToolPage>
  );
}
