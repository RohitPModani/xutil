import { answer, converterFor, recognise, type Answer } from '../utils/answer';
import { helpFor, type Help } from './help';
import { INTENTS } from './intents';
import { rank } from './search';
import { toolBySlug, type Tool } from './tools';

export interface Reply {
  answer: Answer | null;
  /** The reply to a question about the site itself. */
  help?: Help;
  /** "a JWT", when something was pasted that is plain to see. */
  seen?: string;
  /** No tool does quite what was asked; the list holds the nearest ones. */
  loose?: boolean;
  tools: Tool[];
}

/** Everything the search box knows about what was typed, best tool first. */
export function ask(query: string, boost?: (id: string) => number): Reply {
  const q = query.trim();
  if (!q) return { answer: null, tools: [] };
  const seen = recognise(q);
  const said = answer(q);
  const first: string[] = [];
  if (seen) first.push(seen.tool);
  const converter = q.length < 80 ? converterFor(q) : undefined;
  if (converter) first.push(converter);
  const low = q.toLowerCase();
  if (q.length < 200) for (const [re, ...slugs] of INTENTS) if (re.test(low)) { first.push(...slugs); break; }
  const found = seen && q.length > 60 ? { tools: [], loose: false } : rank(q, 60, boost);
  // An answer names its tool, but a phrase about a job knows better which one is meant.
  if (said?.tool) first.push(said.tool);
  const lead = [...new Set(first)].map((s) => toolBySlug.get(s)).filter((t): t is Tool => Boolean(t));
  const help = said || seen ? undefined : helpFor(q);
  // A question about the site is not a search: only a tool it plainly names is listed under the reply.
  return { answer: said, help, seen: seen?.what, loose: found.loose && !lead.length && !said && !help, tools: [...lead, ...(help ? [] : found.tools.filter((t) => !lead.includes(t)))] };
}
