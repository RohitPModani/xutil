import { Star } from 'lucide-react';
import { Link, type LinkProps } from 'react-router-dom';
import { categoryById, describeTool, toolPath, type Tool } from '../data/tools';
import { toggleStar, useStarred } from '../utils/shelf';
import { cn } from '../ui/cn';
import { Button, IconButton } from '../ui';
import { categoryIcon } from './icons';

/** Fetches a tool's code while the pointer is still on its way, so the page is there on the click. */
export const warm = (tool: Tool) => void tool.load().catch(() => {});

/** A link to a tool whose code is fetched on hover or focus. */
export function ToolLink({ tool, ...rest }: { tool: Tool } & Omit<LinkProps, 'to'>) {
  return <Link to={toolPath(tool)} onPointerEnter={() => warm(tool)} onFocus={() => warm(tool)} {...rest} />;
}

export function CategoryIcon({ of, className }: { of: Tool['category']; className?: string }) {
  const Icon = categoryIcon[of];
  return <Icon className={cn(`hue-${categoryById.get(of)!.section}`, 'shrink-0', className)} strokeWidth={1.75} aria-hidden="true" />;
}

export function StarButton({ tool, className }: { tool: Tool; className?: string }) {
  const on = useStarred().includes(tool.id);
  return (
    <IconButton label={on ? `Remove ${tool.name} from saved tools` : `Save ${tool.name}`} aria-pressed={on} size="sm" className={className} onClick={() => toggleStar(tool.id)}>
      <Star className={cn('h-4 w-4', on && 'fill-star text-star')} aria-hidden="true" />
    </IconButton>
  );
}

/** The same with its word, beside a tool's own name. */
export function SaveButton({ tool }: { tool: Tool }) {
  const on = useStarred().includes(tool.id);
  return (
    <Button variant="ghost" size="sm" aria-pressed={on} title="Saved tools are on the home page" onClick={() => toggleStar(tool.id)} icon={<Star className={cn('h-4 w-4', on && 'fill-star text-star')} aria-hidden="true" />}>
      {on ? 'Saved' : 'Save'}
    </Button>
  );
}

export function ToolCard({ tool, icon }: { tool: Tool; icon?: boolean }) {
  return (
    <div className="group relative flex min-w-0 flex-col gap-0.5 rounded-lg border border-line bg-panel px-4 py-3 transition-colors duration-150 ease-out focus-within:border-primary hover:border-primary">
      <ToolLink tool={tool} aria-label={describeTool(tool)} className="flex items-center gap-2 pr-8 font-semibold leading-snug text-ink after:absolute after:inset-0 after:rounded-lg">
        {icon && <CategoryIcon of={tool.category} className="h-4 w-4" />}
        {tool.name}
      </ToolLink>
      <StarButton tool={tool} className="absolute right-1 top-1 z-10 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 aria-pressed:opacity-100 [@media(hover:none)]:opacity-100" />
      <span className="text-sm leading-snug text-muted">{tool.blurb}</span>
    </div>
  );
}

/** Small links in a wrapped row. */
export function ToolChips({ tools, icon }: { tools: Tool[]; icon?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {tools.map((t) => (
        <li key={t.id}>
          <ToolLink tool={t} className="flex h-10 items-center gap-2 rounded-md border border-line bg-panel px-3 text-sm text-ink transition-colors duration-150 hover:border-primary [@media(pointer:coarse)]:h-11">
            {icon && <CategoryIcon of={t.category} className="h-4 w-4" />}
            {t.name}
          </ToolLink>
        </li>
      ))}
    </ul>
  );
}

