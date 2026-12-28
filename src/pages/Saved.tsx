import { Link } from 'react-router-dom';
import { toolById, type Tool } from '../data/tools';
import { clearRecent, useRecent, useStarred } from '../utils/shelf';
import { PageSEO } from '../components/PageSEO';
import { ToolCard } from '../components/ToolLinks';

const of = (ids: string[]) => ids.map((id) => toolById.get(id)).filter((t): t is Tool => Boolean(t));

/** `/saved`: starred and recent tools of this browser. Nothing here for a search engine. */
export default function Saved() {
  const saved = of(useStarred());
  const recent = of(useRecent()).filter((t) => !saved.includes(t));
  const grid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
  return (
    <>
      <PageSEO title="Saved tools | XUtil" description="The tools you saved and used last, kept in this browser." noindex />
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Saved tools</h1>
      <p className="mt-2 text-muted">Kept in this browser only.</p>
      <div className="mt-6 space-y-8">
        {saved.length ? (
          <div className={grid}>{saved.map((t) => <ToolCard key={t.id} tool={t} icon />)}</div>
        ) : (
          <p className="max-w-xl rounded-lg border border-line bg-panel p-4 text-ink">
            Nothing saved yet. Press the star beside a tool’s name and it appears here and on the home page. <Link to="/tools" className="text-link underline">Browse the tools</Link>
          </p>
        )}
        {recent.length > 0 && (
          <section aria-labelledby="recent">
            <div className="mb-2 flex items-center gap-3">
              <h2 id="recent" className="text-lg font-semibold text-ink">Recently used</h2>
              <button type="button" onClick={clearRecent} className="tap min-h-9 px-1 text-sm text-muted hover:text-ink">Clear</button>
            </div>
            <div className={grid}>{recent.map((t) => <ToolCard key={t.id} tool={t} icon />)}</div>
          </section>
        )}
      </div>
    </>
  );
}
