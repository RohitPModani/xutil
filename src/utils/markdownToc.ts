/**
 * Headings, anchor slugs and a table of contents from Markdown. The headings
 * come from marked's own lexer, so fenced and indented code, Setext
 * underlines and closing hashes are handled as a renderer would. Pure, and
 * exercised by scripts/check-inspectors.mjs.
 */
import { Marked, type Token } from 'marked';

const lexer = new Marked({ gfm: true });

export type AnchorStyle = 'github' | 'gitlab';

/**
 * GitHub's heading anchor, as github-slugger computes it: lower-case, drop
 * everything that is not a letter, mark, digit, connector such as "_", hyphen
 * or space, then turn each space into a hyphen. Runs of hyphens are kept.
 */
export const githubSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{Nd}\p{Nl}\p{Pc}\p{Alphabetic}\- ]/gu, '')
    .replace(/ /g, '-');

/**
 * GitLab's anchor: as GitHub's, but runs of hyphens collapse to one and an
 * anchor that is only digits gets an "anchor-" prefix.
 */
export function gitlabSlug(text: string) {
  const id = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{Nd}\p{Pc}\p{Alphabetic}\- ]/gu, '')
    .replace(/ /g, '-')
    .replace(/-{2,}/g, '-');
  return /^\d+$/.test(id) ? `anchor-${id}` : id;
}

/** Hands out anchors for one document, numbering repeats "-1", "-2" as each site does. */
export function createSlugger(style: AnchorStyle = 'github') {
  const seen = new Map<string, number>();
  return (text: string): string => {
    if (style === 'gitlab') {
      const base = gitlabSlug(text);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return n ? `${base}-${n}` : base;
    }
    // github-slugger: keep counting until the candidate is free, so "a", "a", "a-1" gives a, a-1, a-1-1.
    const base = githubSlug(text);
    let slug = base;
    while (seen.has(slug)) {
      seen.set(base, seen.get(base)! + 1);
      slug = `${base}-${seen.get(base)}`;
    }
    seen.set(slug, 0);
    return slug;
  };
}

/** Inline tokens → the words a reader sees: no emphasis marks, link targets, images or HTML tags. */
export function plainText(tokens: Token[] | undefined): string {
  return (tokens ?? [])
    .map((t) => {
      if (t.type === 'image' || t.type === 'html') return '';
      if (t.type === 'br') return ' ';
      if ('tokens' in t && t.tokens) return plainText(t.tokens);
      return 'text' in t ? String(t.text) : '';
    })
    .join('');
}

export interface Heading {
  level: number;
  text: string;
  slug: string;
}

/**
 * Every top-level heading with its anchor. Headings inside block quotes and
 * list items are left out of the list but still take an anchor, so the "-1"
 * numbering of later headings matches what the site generates.
 */
export function extractHeadings(markdown: string, style: AnchorStyle = 'github'): Heading[] {
  const slug = createSlugger(style);
  const out: Heading[] = [];
  const visit = (tokens: Token[], top: boolean) => {
    for (const t of tokens) {
      if (t.type === 'heading') {
        const text = plainText(t.tokens).trim();
        const anchor = slug(text);
        if (top && text) out.push({ level: t.depth, text, slug: anchor });
      } else if (t.type === 'blockquote' && t.tokens) visit(t.tokens, false);
      else if (t.type === 'list') for (const item of t.items) visit(item.tokens, false);
    }
  };
  visit(lexer.lexer(markdown), true);
  return out;
}

export interface TocOptions {
  minLevel: number;
  maxLevel: number;
  ordered: boolean;
  /** Spaces per nesting level. A numbered list needs three to nest, so two is raised to three. */
  indent: number;
  style: AnchorStyle;
}

/** A nested Markdown list of links to the headings from minLevel to maxLevel. */
export function buildToc(markdown: string, { minLevel, maxLevel, ordered, indent, style }: TocOptions): string {
  const pad = ' '.repeat(ordered ? Math.max(indent, 3) : indent);
  const open: number[] = []; // heading levels of the entries the current one sits under
  const counters: number[] = [];
  return extractHeadings(markdown, style)
    .filter((h) => h.level >= minLevel && h.level <= maxLevel)
    .map((h) => {
      // Depth is the number of shallower headings above, so a jump from h1 to h3 indents once, not twice.
      while (open.length && open[open.length - 1] >= h.level) open.pop();
      const depth = open.length;
      open.push(h.level);
      counters.length = depth + 1;
      counters[depth] = (counters[depth] ?? 0) + 1;
      const label = h.text.replace(/[\\[\]]/g, '\\$&');
      return `${pad.repeat(depth)}${ordered ? `${counters[depth]}.` : '-'} [${label}](#${h.slug})`;
    })
    .join('\n');
}

const MARKERS = /(<!--\s*toc\s*-->)[\s\S]*?(<!--\s*tocstop\s*-->)/i;

export const hasTocMarkers = (markdown: string) => MARKERS.test(markdown);

/**
 * Replaces what is between <!-- toc --> and <!-- tocstop --> with the table of contents.
 * ponytail: the markers are found by pattern, so a pair inside a code block would match too; use token offsets if that ever matters.
 */
export const insertToc = (markdown: string, toc: string) => markdown.replace(MARKERS, (_, a: string, b: string) => `${a}\n\n${toc}\n\n${b}`);
