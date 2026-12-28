import { Link } from 'react-router-dom';
import { categories, categoryPath, pick, sections, toolsInCategory } from '../data/tools';
import { CategoryIcon } from './ToolLinks';

/** Every category under its section, one tap each. On the home page and on Browse. */
export function CategoryTiles() {
  return (
    <div className="space-y-6">
      {sections.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-20 lg:grid lg:grid-cols-[9rem_minmax(0,1fr)] lg:gap-6">
          <h3 id={`${s.id}-h`} className="mb-2 font-semibold text-ink lg:mb-0 lg:pt-3">{s.title}</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            {categories
              .filter((c) => c.section === s.id)
              .map((c) => (
                <li key={c.id}>
                  <Link to={categoryPath(c)} className="flex h-full items-center gap-3 rounded-lg border border-line bg-panel p-3 transition-colors duration-150 hover:border-primary sm:items-start">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface">
                      <CategoryIcon of={c.id} className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold leading-snug text-ink">
                        {c.title} <span className="text-[13px] font-normal text-muted max-sm:hidden">{toolsInCategory(c.id).length}</span>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-muted max-sm:hidden">
                        {pick(c.top).slice(0, 3).map((t) => t.name.replace(/ Calculator$/, '')).join(', ')}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
