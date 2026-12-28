import type { ReactNode } from 'react';
import { toolById } from '../data/tools';
import seoDescriptions from '../data/seoDescriptions';
import { ToolFrame } from './ToolFrame';

interface ToolPageProps {
  /** Registry id, e.g. "jwt". */
  id: string;
  children: ReactNode;
}

/**
 * ToolFrame with the explainer looked up from src/data/seo. Pages that carry
 * their own explainer (src/specs) use ToolFrame directly, so they do not
 * download everyone else's.
 */
export default function ToolPage({ id, children }: ToolPageProps) {
  const seo = seoDescriptions[toolById.get(id)?.seo ?? ''];
  return (
    <ToolFrame id={id} seo={seo}>
      {children}
    </ToolFrame>
  );
}
