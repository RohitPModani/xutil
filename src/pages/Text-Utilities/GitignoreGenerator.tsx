import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, EmptyState, Field, Input, Output, Panel, TwoPane } from '../../ui';
import { plural } from '../../utils/text';
import { GITIGNORE_GROUPS, GITIGNORE_TEMPLATES } from '../../data/gitignoreTemplates';

/* ---- Logic (pure; exercised by scripts/check-dev-generators.mjs) -------- */

/**
 * One file from several templates: a commented heading per template, and a
 * line that an earlier section already has is left out of the later ones.
 * The first copy keeps its place, so `!` exceptions still follow the pattern
 * they override.
 */
function buildGitignore(templates: { name: string; body: string }[]): { text: string; removed: number } {
  const seen = new Set<string>();
  let removed = 0;
  const sections = templates.map((t) => {
    const lines: string[] = [];
    for (const raw of t.body.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (seen.has(line)) removed++;
      else {
        seen.add(line);
        lines.push(line);
      }
    }
    return `# ---- ${t.name} ----\n${lines.length ? lines.join('\n') : '# Every pattern is already listed above.'}`;
  });
  return { text: sections.length ? `${sections.join('\n\n')}\n` : '', removed };
}

/** Templates whose name or keywords contain every word of the query. */
function searchTemplates<T extends { name: string; keywords: string }>(templates: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return templates.filter((t) => {
    const hay = `${t.name} ${t.keywords}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/* ---- Page --------------------------------------------------------------- */

export default function GitignoreGenerator() {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');

  const matches = useMemo(() => searchTemplates(GITIGNORE_TEMPLATES, query), [query]);
  // Sections follow the list order, not the order of ticking, so the same choice always gives the same file.
  const { text, removed } = useMemo(() => buildGitignore(GITIGNORE_TEMPLATES.filter((t) => picked.has(t.id))), [picked]);

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <ToolPage id="gitignore_generator">
      <Panel title="Templates" actions={<ClearButton onClick={() => setPicked(new Set())} disabled={picked.size === 0} />}>
        <TwoPane>
          <div className="min-w-0 space-y-3">
            <Field label="Find a template" htmlFor="gitignore-search" hint={`${picked.size} of ${GITIGNORE_TEMPLATES.length} selected`}>
              <Input
                id="gitignore-search"
                type="search"
                mono={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="node, python, macos, jetbrains…"
                autoComplete="off"
                autoFocus
              />
            </Field>
            {matches.length === 0 && <EmptyState>No template matches “{query.trim()}”. Try a language, framework, editor or operating system.</EmptyState>}
            {GITIGNORE_GROUPS.map((group) => {
              const items = matches.filter((t) => t.group === group);
              if (!items.length) return null;
              return (
                <fieldset key={group} className="min-w-0">
                  <legend className="mb-1.5 text-xs font-medium text-muted">{group}</legend>
                  <div className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2">
                    {items.map((t) => (
                      <Checkbox key={t.id} label={t.name} checked={picked.has(t.id)} onChange={(e) => toggle(t.id, e.target.checked)} />
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div className="min-w-0 space-y-3">
            <Output
              label={picked.size ? `.gitignore · ${plural(picked.size, 'template')}` : '.gitignore'}
              value={text}
              placeholder="Tick one or more templates"
              rows={20}
              wrap={false}
              fileName=".gitignore"
            />
            {removed > 0 && <p className="text-xs text-muted">{plural(removed, 'duplicate line')} left out of later sections.</p>}
            <p className="text-xs text-muted">
              Save the file as .gitignore in the root of the repository; if your browser drops the leading dot from the download, rename it. A file that Git
              already tracks stays tracked until you run git rm --cached on it.
            </p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
