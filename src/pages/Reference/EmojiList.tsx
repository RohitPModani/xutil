import { memo, useDeferredValue, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Check } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, cn, useFlash, type KeyValueItem } from '../../ui';

/** One entry of unicode-emoji-json's data-by-group.json. Skin-tone variants are folded into the base emoji. */
interface Emoji {
  emoji: string;
  name: string;
  skin_tone_support: boolean;
  emoji_version: string;
}

interface EmojiGroup {
  name: string;
  emojis: Emoji[];
}

/* ---- Code points and escapes ------------------------------------------- */

const hex = (n: number) => n.toString(16).toUpperCase();
const codePointsOf = (s: string) => Array.from(s, (ch) => ch.codePointAt(0) ?? 0);

/** `U+1F468 U+200D U+1F4BB`: one entry per code point, padded to four digits. */
const toCodePoints = (s: string) => codePointsOf(s).map((cp) => `U+${hex(cp).padStart(4, '0')}`).join(' ');

/** `&#x1F468;&#x200D;&#x1F4BB;`: hexadecimal character references, valid in any HTML document. */
const toHtmlEntity = (s: string) => codePointsOf(s).map((cp) => `&#x${hex(cp)};`).join('');

/** `\u{1F468}\u{200D}\u{1F4BB}`: code point escapes, for JavaScript since ES2015. */
const toJsEscape = (s: string) => codePointsOf(s).map((cp) => `\\u{${hex(cp)}}`).join('');

/** `👨‍💻`: UTF-16 code units (surrogate pairs above U+FFFF), also valid in JSON. */
const toUtf16Escape = (s: string) => Array.from({ length: s.length }, (_, i) => `\\u${hex(s.charCodeAt(i)).padStart(4, '0')}`).join('');

/** `\1F468\200D\1F4BB`: CSS escapes, for the `content` property. */
const toCssEscape = (s: string) => codePointsOf(s).map((cp) => `\\${hex(cp)}`).join('');

/* ---- Filtering --------------------------------------------------------- */

/** Without variation selectors and skin-tone modifiers, so a pasted 👋🏽 finds 👋. */
const bare = (s: string) => s.replace(/️|[\u{1F3FB}-\u{1F3FF}]/gu, '');

/**
 * Every word of the query must appear in the emoji's name or its group. The
 * query also matches as a run of code points (`1F600`, `U+1F1EE U+1F1F3`),
 * where order matters, and a pasted emoji matches itself.
 */
function filterEmoji(groups: EmojiGroup[], query: string): EmojiGroup[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return groups;
  const words = q.split(' ');
  const pasted = bare(q);
  return groups
    .map((g) => ({
      ...g,
      emojis: g.emojis.filter((e) => {
        if (bare(e.emoji) === pasted || toCodePoints(e.emoji).toLowerCase().includes(q)) return true;
        const hay = `${e.name} ${g.name}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((g) => g.emojis.length > 0);
}

/** The rows of the detail panel: every form the selected emoji can be copied in. */
function emojiForms(e: Emoji): KeyValueItem[] {
  return [
    { label: 'Character', value: e.emoji, mono: false },
    { label: 'Name', value: e.name, mono: false },
    { label: 'Code points', value: toCodePoints(e.emoji) },
    { label: 'HTML entity', value: toHtmlEntity(e.emoji) },
    { label: 'JavaScript', value: toJsEscape(e.emoji) },
    { label: 'JSON / UTF-16', value: toUtf16Escape(e.emoji) },
    { label: 'CSS', value: toCssEscape(e.emoji) },
  ];
}

const count = (groups: EmojiGroup[]) => groups.reduce((n, g) => n + g.emojis.length, 0);

export default function EmojiList() {
  const [groups, setGroups] = useState<EmojiGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState<(Emoji & { group: string }) | null>(null);
  const [copied, flash] = useFlash();
  const deferred = useDeferredValue(filter);

  // The data is about 400 KB of JSON, so it loads as its own chunk after the page.
  useEffect(() => {
    let live = true;
    import('unicode-emoji-json/data-by-group.json').then(
      (m) => live && setGroups(m.default),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, []);

  const byChar = useMemo(
    () => new Map((groups ?? []).flatMap((g) => g.emojis.map((e) => [e.emoji, { ...e, group: g.name }] as const))),
    [groups]
  );
  const shown = useMemo(() => filterEmoji(groups ?? [], deferred), [groups, deferred]);
  const total = byChar.size;
  const matches = count(shown);

  // One listener for the whole grid, so 1,900 buttons need no handler each.
  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const char = (event.target as HTMLElement).closest<HTMLElement>('[data-emoji]')?.dataset.emoji;
    const emoji = char && byChar.get(char);
    if (!emoji) return;
    setPicked(emoji);
    navigator.clipboard.writeText(emoji.emoji).then(flash, () => undefined);
  };

  const forms = picked ? emojiForms(picked) : [];

  return (
    <ToolPage id="emoji">
      <Panel title="Find" actions={<ClearButton onClick={() => setFilter('')} disabled={!filter} />}>
        <Field
          label="Filter"
          htmlFor="emoji-filter"
          hint="Matches the name, the category or a code point such as 1F600. Paste an emoji to find it. Click one to copy it."
          actions={
            groups && (
              <span role="status" className="font-mono text-[11px] tabular-nums text-muted">
                {matches === total ? `${total.toLocaleString()} emoji` : `${matches.toLocaleString()} of ${total.toLocaleString()} emoji`}
              </span>
            )
          }
        >
          <Input
            id="emoji-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
            placeholder="heart, flag india, cat face, 1F600"
            autoFocus
          />
        </Field>
      </Panel>

      {failed && <Callout tone="error">The emoji data did not load. Reload the page to try again.</Callout>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel title="Selected" className="xl:sticky xl:top-16 xl:order-last xl:self-start">
          {picked ? (
            <>
              <div className="flex items-center gap-3">
                <span className="text-5xl leading-none">{picked.emoji}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink first-letter:uppercase">{picked.name}</div>
                  <div className="text-xs text-muted">
                    {picked.group} · Emoji {picked.emoji_version}
                    {picked.skin_tone_support && ' · takes skin-tone modifiers'}
                  </div>
                  <div role="status" className="min-h-4 text-xs text-success">
                    {copied ? 'Copied to the clipboard' : ''}
                  </div>
                </div>
              </div>
              <Output label="Copy as" copyText={forms.map((f) => `${f.label}: ${f.value}`).join('\n')} className="mt-2">
                <KeyValueList items={forms} className="[&_dt]:w-24" />
              </Output>
            </>
          ) : (
            <EmptyState>Select an emoji to copy it and see its code points and escapes.</EmptyState>
          )}
        </Panel>

        <div className="min-w-0 space-y-5" onClick={pick}>
          {!groups && !failed && (
            <Panel>
              <EmptyState>Loading emoji…</EmptyState>
            </Panel>
          )}
          {groups && shown.length === 0 && (
            <Panel>
              <EmptyState>No emoji match “{filter}”</EmptyState>
            </Panel>
          )}
          {shown.map((g) => {
            const active = picked?.group === g.name ? picked.emoji : '';
            return <Group key={g.name} group={g} active={active} copied={Boolean(active) && copied} />;
          })}
        </div>
      </div>
    </ToolPage>
  );
}

/** A category's grid. Off-screen groups skip layout and paint until they scroll into view. */
const Group = memo(function Group({ group, active, copied }: { group: EmojiGroup; active: string; copied: boolean }) {
  return (
    <Panel
      title={`${group.name} · ${group.emojis.length}`}
      bodyClassName="p-2 [contain-intrinsic-size:auto_20rem] [content-visibility:auto]"
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-0.5">
        {group.emojis.map((e) => {
          const on = e.emoji === active;
          return (
            <button
              key={e.emoji}
              type="button"
              data-emoji={e.emoji}
              title={e.name}
              aria-label={`Copy ${e.name}`}
              aria-pressed={on}
              className={cn(
                'flex h-10 items-center justify-center rounded-md text-2xl leading-none transition-colors duration-150 hover:bg-surface',
                on && 'bg-surface ring-2 ring-inset ring-primary'
              )}
            >
              {on && copied ? <Check className="h-5 w-5 text-success" aria-hidden="true" /> : e.emoji}
            </button>
          );
        })}
      </div>
    </Panel>
  );
});
