import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, RefreshCw, Search, X } from 'lucide-react';
import { ask, ready } from '../data/ask';
import { HELP } from '../data/help';
import { categoryById, pick, toolBySlug, toolById, toolPath, type Tool } from '../data/tools';
import { usageBoost, useRecent, useStarred } from '../utils/shelf';
import { CopyButton, IconButton } from '../ui';
import { cn } from '../ui/cn';
import { CategoryIcon, warm } from './ToolLinks';

/** What the box hands to the tool it opens; SpecPage and ToolFrame read it. */
export interface Asked {
  /** The words typed, for a form that can fill itself in from them. */
  ask?: string;
  /** Text that was plainly pasted for this tool: JSON, a token, a cron line. */
  paste?: string;
}

const POPULAR = 'percentage-calculator merge-pdf image-compressor qr-code-generator word-counter age-calculator password-generator json-formatter';
const MAX = 40;

interface AskProps {
  query: string;
  onQuery: (q: string) => void;
  /** Called when a tool is opened. */
  onGo?: () => void;
  /** Shown while the box is empty. The dialog lists saved and recent tools there. */
  idle?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  dialog?: boolean;
  onRequest: () => void;
}

/**
 * One box that finds a tool and answers small questions, on the home page and
 * in the ⌘K dialog. Everything it knows is in src/data/ask.ts and runs here on
 * every keystroke; nothing is sent anywhere.
 */
export function Ask({ query, onQuery, onGo, idle, inputRef, dialog, onRequest }: AskProps) {
  const uid = useId();
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const [again, setAgain] = useState(0);
  const [boost] = useState(usageBoost);
  const listRef = useRef<HTMLDivElement>(null);
  const starred = useStarred();
  const recent = useRecent();
  const blank = !query.trim();

  // The searches people type for each tool arrive after the page: what is on show is read again with them.
  useEffect(() => void ready().then(() => setAgain((n) => n + 1), () => {}), []);

  const reply = useMemo(() => {
    void again;
    return ask(query, boost);
  }, [query, boost, again]);

  const groups = useMemo<{ title?: string; items: Tool[] }[]>(() => {
    if (!blank) return [{ items: reply.tools.slice(0, MAX) }];
    if (idle) return [];
    const of = (ids: string[], n: number) => ids.map((id) => toolById.get(id)).filter((t): t is Tool => Boolean(t)).slice(0, n);
    const kept = of(starred, 8);
    const last = of(recent, 6).filter((t) => !kept.includes(t));
    return [
      { title: 'Saved', items: kept },
      { title: 'Recent', items: last },
      { title: 'Popular', items: pick(POPULAR).filter((t) => !kept.includes(t) && !last.includes(t)) },
    ].filter((g) => g.items.length);
  }, [blank, idle, reply, starred, recent]);
  const flat = groups.flatMap((g) => g.items);

  useEffect(() => setActive(0), [query]);
  const current = flat[active] as Tool | undefined;
  useEffect(() => {
    // The first match is the likely one: have its code ready before Enter.
    const t = current && setTimeout(() => warm(current), 150);
    return () => clearTimeout(t);
  }, [current]);

  const go = (tool: Tool) => {
    const state: Asked = blank ? {} : reply.seen && tool === reply.tools[0] ? { paste: query.trim() } : { ask: query.trim() };
    navigate(toolPath(tool), { state });
    onGo?.();
  };
  const move = (to: number) => {
    setActive(to);
    listRef.current?.querySelectorAll('[role="option"]')[to]?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' && flat.length) move((active + 1) % flat.length);
    else if (e.key === 'ArrowUp' && flat.length) move((active - 1 + flat.length) % flat.length);
    else if (e.key === 'Enter' && current) go(current);
    else if (e.key === 'Escape' && !dialog && query) onQuery('');
    else return;
    e.preventDefault();
  };

  const { answer, seen, help } = reply;
  const full = answer?.tool ? toolBySlug.get(answer.tool) : undefined;
  let index = -1;

  return (
    <div className={cn(dialog && 'flex min-h-0 flex-1 flex-col')}>
      <div className={cn('relative', dialog && 'shrink-0 border-b border-line')}>
        <Search className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted', dialog ? 'left-4 h-[18px] w-[18px]' : 'left-4 h-5 w-5')} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="go"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={flat.length > 0}
          aria-controls={`${uid}list`}
          aria-autocomplete="list"
          aria-activedescendant={current ? `${uid}${current.id}` : undefined}
          aria-label="Find a tool or ask for an answer"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Find a tool, or type 15% of 240"
          className={dialog ? 'h-14 w-full bg-transparent pl-12 pr-12 text-base text-ink outline-none placeholder:text-muted' : 'control h-14 pl-12 pr-12 text-base placeholder:text-muted'}
        />
        {query && (
          <IconButton label="Clear" size="sm" className="absolute right-3 top-1/2 -translate-y-1/2" onClick={() => onQuery('')}>
            <X className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        )}
      </div>

      <div className={cn(dialog && 'thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-2', !dialog && !blank && 'mt-3')}>
        {answer && (
          <div className={cn('rounded-md border border-primary/40 bg-surface px-4 py-3', dialog ? 'mb-2' : 'mb-3')} role="status">
            <p className="text-[13px] text-muted">{answer.label}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-2">
              {answer.swatch && <span className="h-7 w-7 shrink-0 rounded border border-line" style={{ backgroundColor: answer.swatch }} aria-hidden="true" />}
              <p className="min-w-0 break-words text-2xl font-semibold tracking-tight text-ink [overflow-wrap:anywhere]">{answer.value}</p>
              <span className="ml-auto flex items-center gap-1">
                {answer.again && (
                  <IconButton label="Another one" size="sm" onClick={() => setAgain((n) => n + 1)}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                )}
                <CopyButton text={answer.copy ?? answer.value} />
              </span>
            </div>
            {answer.more && answer.more.length > 0 && (
              <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5 text-[13px]">
                {answer.more.map(([k, v]) => (
                  <div key={k} className="flex gap-1.5">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {full && (
              <button type="button" onClick={() => go(full)} className="mt-2 text-[13px] font-medium text-link hover:underline">
                More options in {full.name}
              </button>
            )}
          </div>
        )}
        {help && (
          <div className={cn('rounded-md border border-primary/40 bg-surface px-4 py-3', dialog ? 'mb-2' : 'mb-3')} role="status">
            <p className="text-[13px] text-muted">{help.q}</p>
            <p className="mt-0.5 text-pretty text-ink">{help.a}</p>
            {/* "help" alone: every other topic, a press away. */}
            {help === HELP[0] && (
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {HELP.slice(1).map((h) => (
                  <li key={h.key}>
                    <button type="button" onClick={() => onQuery(h.key)} className="min-h-8 rounded-md border border-line bg-panel px-2.5 py-1 text-left text-[13px] text-ink transition-colors duration-150 hover:border-primary [@media(pointer:coarse)]:min-h-10">
                      {h.q}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {help.label &&
              (help.href ? (
                <a href={help.href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] font-medium text-link hover:underline">
                  {help.label}
                </a>
              ) : (
                <button type="button" onClick={onRequest} className="mt-2 text-[13px] font-medium text-link hover:underline">
                  {help.label}
                </button>
              ))}
          </div>
        )}
        {reply.loose && flat.length > 0 && (
          <p className="mb-1.5 px-2 text-[13px] text-muted" role="status">
            No tool does exactly this. These come closest, or you can{' '}
            <button type="button" onClick={onRequest} className="text-link hover:underline">
              ask for a new tool
            </button>
            .
          </p>
        )}
        {reply.unsure && flat.length > 0 && (
          <p className="mb-1.5 px-2 text-[13px] text-muted" role="status">
            These are the closest matches. If none fits, you can{' '}
            <button type="button" onClick={onRequest} className="text-link hover:underline">
              ask for a new tool
            </button>
            .
          </p>
        )}
        {seen && <p className="mb-1.5 px-2 text-[13px] text-muted">This looks like {seen}. Press Enter to open it in {reply.tools[0].name}.</p>}

        <div id={`${uid}list`} ref={listRef} role="listbox" aria-label={blank ? 'Suggested tools' : 'Matching tools'} className={cn(!dialog && flat.length > 0 && 'rounded-lg border border-line bg-panel p-1.5')}>
          {groups.map((g) => (
            <div key={g.title ?? ''} role="group" aria-label={g.title ?? 'Tools'}>
              {g.title && (
                <p className="px-2 pb-1 pt-2 text-xs font-semibold text-muted" aria-hidden="true">
                  {g.title}
                </p>
              )}
              {g.items.map((tool) => {
                const i = ++index;
                const on = i === active;
                return (
                  <div
                    key={tool.id}
                    id={`${uid}${tool.id}`}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => on || setActive(i)}
                    onClick={() => go(tool)}
                    className={cn('flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5', on && 'bg-surface')}
                  >
                    <CategoryIcon of={tool.category} className="h-[18px] w-[18px]" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug text-ink">{tool.name}</span>
                      <span className="block text-sm leading-snug text-muted sm:truncate">{tool.blurb}</span>
                    </span>
                    <span className="hidden w-32 shrink-0 truncate text-right text-xs text-muted sm:block">{categoryById.get(tool.category)!.title}</span>
                    <CornerDownLeft className={cn('hidden h-3.5 w-3.5 shrink-0 text-muted sm:block', !on && 'invisible')} aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p className="sr-only" role="status">
          {blank ? '' : `${flat.length} ${flat.length === 1 ? 'tool' : 'tools'}`}
        </p>
        {!blank && !flat.length && !help && (
          <div className="px-4 py-8 text-center text-sm">
            <p className="text-ink">{answer ? 'No tool goes with this one.' : `Nothing matches “${query.trim().slice(0, 60)}”.`}</p>
            {!answer && (
              <p className="mt-1 text-muted">
                Try what you have or want, such as “photo smaller” or “cm to feet”, or{' '}
                <button type="button" onClick={onRequest} className="text-link hover:underline">
                  ask for a new tool
                </button>
                .
              </p>
            )}
          </div>
        )}
        {blank && idle}
      </div>
    </div>
  );
}
