import { Marked, marked } from 'marked';
import DOMPurify from 'dompurify';
import { createSlugger, plainText } from './markdownToc';

/** Markdown (GFM, tables included) to sanitised HTML for trusted site copy. */
export const renderMarkdown = (md: string) =>
  DOMPurify.sanitize(marked.parse(md, { async: false, gfm: true, breaks: false }) as string);

/* ---- Markdown to HTML for the converter page (scripts/check-inspectors.mjs) ---- */

type Purifier = ReturnType<typeof DOMPurify>;

/**
 * A DOMPurify instance of its own, so its hook does not touch other pages.
 * DOMPurify drops an id that matches a property of `document` ("title",
 * "links", "images"), which would lose the anchors of ordinary headings. An
 * id on a heading cannot shadow anything on `document`, so those are kept.
 */
export function createHtmlPurifier(win?: Parameters<typeof DOMPurify>[0]): Purifier {
  const purify = win ? DOMPurify(win) : DOMPurify();
  purify.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'id' && /^h[1-6]$/i.test(node.nodeName)) data.forceKeepAttr = true;
  });
  return purify;
}

let shared: Purifier | undefined;

/** Removes scripts, event handlers, javascript: links, and the style and form tags that would restyle or submit from a preview. */
export const sanitiseHtml = (html: string, purify: Purifier = (shared ??= createHtmlPurifier())) => purify.sanitize(html, { FORBID_TAGS: ['style', 'form'] });

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface MarkdownHtmlOptions {
  /** Pass the result through DOMPurify. */
  sanitise: boolean;
  /** Give each heading the id GitHub would, so #fragment links work. */
  headingIds: boolean;
}

/** GitHub Flavoured Markdown → an HTML fragment. Raw HTML in the Markdown passes through unless `sanitise` is on. */
export function markdownToHtml(md: string, { sanitise, headingIds }: MarkdownHtmlOptions, purify?: Purifier): string {
  const parser = new Marked({ gfm: true });
  if (headingIds) {
    const slug = createSlugger('github');
    parser.use({
      renderer: {
        heading({ tokens, depth }) {
          return `<h${depth} id="${escapeHtml(slug(plainText(tokens).trim()))}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
        },
      },
    });
  }
  const html = parser.parse(md, { async: false });
  return sanitise ? sanitiseHtml(html, purify) : html;
}

/** Wraps a fragment as a complete HTML5 document. */
export const wrapHtmlDocument = (body: string, title: string) =>
  `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHtml(title)}</title>\n</head>\n<body>\n${body.trimEnd()}\n</body>\n</html>\n`;
