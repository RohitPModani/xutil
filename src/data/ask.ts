import { answer, asked, converterFor, recognise, type Answer } from '../utils/answer';
import { NATIVE } from '../utils/native';
import { helpFor, type Help } from './help';
import { ABSENT, INTENTS } from './intents';
import { ELIDED, rank } from './search';
export { learn, ready } from './search';
import { toolBySlug, type Tool } from './tools';

export interface Reply {
  answer: Answer | null;
  /** The reply to a question about the site itself. */
  help?: Help;
  /** "a JWT", when something was pasted that is plain to see. */
  seen?: string;
  /** No tool does what was asked: a job known to be missing, or a file type no tool turns into the other. The list holds the nearest ones. */
  loose?: boolean;
  /** The best tool leaves a word of the search unmet, so the list is the nearest ones and may not hold the job. */
  unsure?: boolean;
  tools: Tool[];
}

/** Everything the search box knows about what was typed, best tool first. */
export function ask(query: string, boost?: (id: string) => number): Reply {
  const q = query.trim();
  if (!q) return { answer: null, tools: [] };
  const seen = recognise(q);
  // "l'heure à Tokyo" asks what "heure à Tokyo" asks.
  const said = answer(q) ?? (NATIVE ? answer(q.replace(ELIDED, ' ').trim()) : null);
  const first: string[] = [];
  if (seen) first.push(seen.tool);
  // "5 kg to lbs" and "how heavy is 5 kg in lbs" name the same converter as "kg to lbs".
  const converter = q.length < 80 ? converterFor(q) ?? converterFor(asked(q).replace(/^[\d.,\s]+/, '')) : undefined;
  if (converter) first.push(converter);
  const low = q.toLowerCase();
  const found = seen && q.length > 60 ? { tools: [], loose: false } : rank(q, 60, boost);
  // A tool's whole name means that tool, whatever job its words would otherwise stand for: "PDF Poster Maker", "Zodiac Sign Calculator".
  const phrases = q.length < 200 && !found.exact;
  if (found.exact && found.tools[0]) first.unshift(found.tools[0].slug);
  const absent = phrases && !seen ? ABSENT.find(([re]) => re.test(low)) : undefined;
  if (absent) first.push(...(absent.slice(1) as string[]));
  let phrase = false;
  if (!absent && phrases) for (const [re, ...slugs] of INTENTS) if (re.test(low)) { first.push(...slugs); phrase = true; break; }
  // So does a search somebody is known to type for a tool ("who goes first"), where no phrase about the job has named one.
  if (found.said && !absent && !phrase && found.tools[0]) first.push(found.tools[0].slug);
  // An answer names its tool, but a phrase about a job knows better which one is meant.
  if (said?.tool) first.push(said.tool);
  const lead = [...new Set(first)].map((s) => toolBySlug.get(s)).filter((t): t is Tool => Boolean(t));
  const help = said || seen ? undefined : helpFor(q);
  // A question about the site is not a search: only a tool it plainly names is listed under the reply.
  // Nor is "kg to lbs", which names its converter, or a sum like "15% of 200", whose words say nothing about a tool.
  // In other languages a pair of units is found too readily to stop the search there ("Fuß und Zoll" is a tool of its own), as is "feet and inches" in English.
  const named = !found.exact && ((converter && !NATIVE && /\s(to|into|in|2)\s/i.test(q)) || (lead.length > 0 && (found.vague || found.loose)));
  // And a job no tool does gets the nearest tools by hand, not by likeness. Where nothing fits, six near ones are enough. After a phrase that names its tool ("how many words is my essay"), five more are.
  const plain = help || absent || named;
  return { answer: said, help, seen: seen?.what, loose: !said && !help && Boolean(absent || (found.turned && !lead.length)), unsure: !said && !help && !absent && !lead.length && ((found.loose && !found.turned) || Boolean(found.guessed)), tools: [...lead, ...(plain ? [] : found.tools.filter((t) => !lead.includes(t)).slice(0, found.loose ? 6 : phrase ? 5 : undefined))] };
}
