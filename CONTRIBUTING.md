# Contributing to XUtil

Thanks for helping. Bug reports, tool ideas and pull requests are all welcome.

## The one rule

Every tool runs entirely in the browser. Nothing a person types, pastes or opens may be sent to a server, and a tool should keep working offline once the page has loaded. That rules out tools that need a backend (DNS lookups, fetching other websites, sending email). If you are not sure whether an idea fits, open a [tool request](https://github.com/RohitPModani/xutil/issues/new?template=tool_request.yml) first.

## Run it locally

You need Node 22 or later.

```bash
git clone https://github.com/RohitPModani/xutil.git
cd xutil
npm install
npm run dev
```

Before opening a pull request:

```bash
npm run lint    # ESLint
npm run check   # the logic checks in scripts/check-*.mjs, plus the explainer rules
npm run build   # type-check, build, prerender every page
```

CI runs the same three on every pull request.

## Add a tool

```bash
npm run new-tool -- --slug ip-to-binary --name "IP to Binary" --category reference
```

That creates a working page in `src/pages/<folder>/`, adds the tool to the registry in `src/data/tools.ts`, and adds an explainer stub to `src/data/seo/community.ts`. Then:

1. **Write the logic** in the page's `transform()` (or replace the page body entirely). Keep pure logic above `export default function` so it can be tested.
2. **Shape the page** with the shared primitives in `src/ui/` (`Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output`, `KeyValueList`, `Callout`, `FileDrop`…). Look at a similar existing tool first; most patterns already exist.
3. **Fill in the registry entry**: `blurb` (one sentence), `in` and `out` (the short signature shown on cards, such as `jwt → header · payload`), and `keywords` for search.
4. **Write the explainer** in `src/data/seo/community.ts`: a `seo` title of 60 characters or fewer, a first paragraph of 100 to 160 characters (it becomes the meta description), the How to use / What it does / Example / Privacy sections, and three or four FAQs. `npm run check` lists anything missing.
5. **Add checks** for the logic in a `scripts/check-*.mjs` file. The existing ones show how to import a page's helpers and assert on them. Use independently known answers (an RFC test vector, a command-line tool's output), not values produced by the code under test.
6. **Social card** (optional): `npm run og-cards` renders `public/og/<slug>.jpg` with headless Chrome (set `CHROME=/path/to/chrome` if it is not in the default place). If you cannot run it, leave it; the build falls back to the site card and the maintainer will add one.

`README.md`, `public/sitemap.xml`, `public/llms.txt`, `public/_redirects` and `nginx/redirects.conf` are generated from the registry during `npm run build`; commit them as they come out.

## Style

- Plain, British English in all copy: no exclamation marks, no "simply" or "blazing fast". Say what the tool does and what it does not do.
- Errors are sentences that say what to change ("Use three or four octal digits, for example 755"), shown through `Field`'s `error` prop or a `Callout`.
- Work on each keystroke should stay fast: use `useDeferredValue`, cap very large inputs, and move anything slow to a worker (see `src/hooks/useWorkerTask.ts`).
- Check the page at 375 px wide; nothing should run off the screen.

## Reporting bugs

Use the [bug report form](https://github.com/RohitPModani/xutil/issues/new?template=bug_report.yml) with the tool's URL, what you entered and what you expected. Please remove tokens, passwords and personal data from examples.

## Licence

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
