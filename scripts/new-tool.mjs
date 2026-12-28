// Scaffolds a new tool: a working page, its registry entry and an explainer
// stub. Then fill in the logic and the copy, and run `npm run dev`.
//
//   npm run new-tool -- --slug ip-to-binary --name "IP to Binary" --category reference
//
// The category ids are in src/data/tools.ts.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { categories, root, tools } from "./registry.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const slug = arg("slug");
const name = arg("name");
const category = arg("category");
const usage = 'Usage: npm run new-tool -- --slug my-tool --name "My Tool" --category text';

if (!slug || !name || !category) throw new Error(usage);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error("--slug must be lower-case words joined by hyphens, e.g. ip-to-binary.");
if (!categories.some((c) => c.id === category)) throw new Error(`--category must be one of: ${categories.map((c) => c.id).join(", ")}`);
if (/['\\]/.test(name)) throw new Error("--name cannot contain quotes or backslashes.");

const id = slug.replace(/-/g, "_");
const seoKey = id.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const component = slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
if (tools.some((t) => t.id === id || t.slug === slug || t.id === slug || t.slug === id)) throw new Error(`A tool with id or slug "${slug}" already exists.`);

// Each category's pages live in one folder.
const folder = {
  json: "Converters", encode: "Encode-Decode", crypto: "Encode-Decode", time: "Converters", code: "Text-Utilities",
  text: "Text-Utilities", calc: "Calculators", units: "GeneralConverters", image: "Image-Tools", pdf: "Pdf",
  web: "Webmaster", reference: "Reference", fun: "Fun-Text-Utilities",
}[category] ?? "Calculators";
const pagePath = join(root, "src/pages", folder, `${component}.tsx`);
if (existsSync(pagePath)) throw new Error(`${pagePath} already exists.`);

// 1. The page: a working input → output tool to replace with the real logic.
writeFileSync(
  pagePath,
  `import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, Field, Output, Panel, TextArea, TwoPane } from '../../ui';

/* ---- Logic (pure: scripts/check-*.mjs import the code above export default) */

function transform(input: string): string {
  // TODO: the tool's logic. Throw an Error with a plain sentence for bad input.
  return input;
}

/* ---- Page --------------------------------------------------------------- */

export default function ${component}() {
  const [input, setInput] = useState('');
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: '', error: '' };
    try {
      return { out: transform(deferred), error: '' };
    } catch (e) {
      return { out: '', error: e instanceof Error ? e.message : 'Could not process the input.' };
    }
  }, [deferred]);

  return (
    <ToolPage id="${id}">
      <Panel title="${name}" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <Field label="Input" htmlFor="${id}-input" error={result.error}>
            <TextArea id="${id}-input" value={input} onChange={(e) => setInput(e.target.value)} rows={8} autoFocus />
          </Field>
          <Output label="Result" value={result.out} rows={8} />
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
`
);

// 2. The registry entry, at the end of its category.
const registryPath = join(root, "src/data/tools.ts");
const registry = readFileSync(registryPath, "utf8");
const lines = registry.split("\n");
const isTool = (l) => l.trimStart().startsWith("{ id:") && l.includes("load: () =>");
const inCategory = lines.findLastIndex((l) => isTool(l) && l.includes(`category: '${category}'`));
// Some categories so far have only tools from specTools.ts.
const lastInCategory = inCategory >= 0 ? inCategory : lines.findLastIndex(isTool);
const entry = `  { id: '${id}', slug: '${slug}', name: '${name}', category: '${category}', in: 'input', out: 'result', blurb: 'TODO: one sentence saying what it does.', keywords: '', seo: '${seoKey}', load: () => import('../pages/${folder}/${component}') },`;
lines.splice(lastInCategory + 1, 0, entry);
writeFileSync(registryPath, lines.join("\n"));

// 3. The explainer stub. check-seo fails until it is written, on purpose.
const seoPath = join(root, "src/data/seo/community.ts");
if (!existsSync(seoPath)) {
  writeFileSync(seoPath, "import type { SEODescriptionContent } from './types';\n\n/** Explainers for tools added with `npm run new-tool`. */\nexport const communitySeo: Record<string, SEODescriptionContent> = {\n};\n");
  const indexPath = join(root, "src/data/seoDescriptions.ts");
  const index = readFileSync(indexPath, "utf8")
    .replace("\nexport type", "import { communitySeo } from './seo/community';\n\nexport type")
    .replace("};\n\nexport default", "  ...communitySeo,\n};\n\nexport default");
  writeFileSync(indexPath, index);
}
const seo = readFileSync(seoPath, "utf8");
writeFileSync(
  seoPath,
  seo.replace(
    /\n};\n$/,
    `
  ${seoKey}: {
    title: '${name}',
    seo: '${name} | XUtil',
    body: \`TODO: one plain sentence, 100 to 160 characters, saying what the tool does. It becomes the meta description.

## How to use

1. TODO

## What it does

TODO, including what it does not do.

## Example

\\\`\\\`\\\`
TODO
\\\`\\\`\\\`

## Privacy

Everything runs in your browser. Nothing you enter is uploaded.\`,
    faq: [
      { q: 'TODO: a question people search for?', a: 'TODO: a self-contained answer.' },
      { q: 'TODO', a: 'TODO' },
      { q: 'TODO', a: 'TODO' },
    ],
  },
};
`
  )
);

console.log(`Created ${pagePath.replace(root + "/", "")}
Added '${id}' to src/data/tools.ts (category ${category}) and an explainer stub to src/data/seo/community.ts.

Next:
  1. Write the logic in transform() and shape the page; npm run dev, then open /${slug}
  2. Fill in the blurb in tools.ts and the explainer in community.ts (npm run check reports what is missing)
  3. Add '${slug}' to a heading in src/data/groups.ts
  4. Add a scripts/check-*.mjs file or extend one with cases for transform()
  5. npm run og-cards for the link-preview image (needs Chrome; set CHROME=/path/to/chrome), or leave it to the maintainer`);
