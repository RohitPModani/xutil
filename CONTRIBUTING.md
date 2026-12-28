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

There are two ways. Most tools are a form with a result (a calculator, a converter, a generator), and those need no page of their own.

### A form with a result

1. **Registry row** in `src/data/specTools.ts`: slug, name, blurb, in, out and search keywords, in the group whose file will hold the tool.
2. **The tool** in `src/specs/<group>.ts`, under the same slug: `fields`, a `run` function that returns `rows`, `text`, `table`, `svg` or `files`, and an `about` with the copy. Throw an `Error` with a plain sentence for bad input. `src/specs/engine.ts` describes every option.
3. **Known answers** in `scripts/spec-cases/<group>.mjs`, taken from a standard, a textbook or another program. `node scripts/check-specs.mjs <slug>` runs them, together with a few dozen awkward values for each field.
4. **A heading** in `src/data/groups.ts`, so the tool is listed on its category page.

Tools that work on files are checked in a real browser: put the case in `scripts/browser-cases.mjs`, or in a file of its own under `scripts/browser-cases/`, and run `node scripts/browser-check.mjs --cases <slug>` beside `npm run dev`. Live pages (timers, games, microphone) are in `src/live/`, with cases in `scripts/live-cases.mjs` and `--live`.

A form's figures, choices and dates travel in a copied link, after the `#` (`toLink` and `fromLink` in `src/specs/engine.ts`); text never does, so give a field the type `text` or `area` when it may hold something private.

Questions about the site itself (is it free, is anything uploaded, does it work offline) are answered in the search box from `src/data/help.ts`. Each pattern must be a whole question, never a word a tool could be named with; `node scripts/check-search.mjs` tries every tool name against them.

The search box finds a tool by the words of its name, keywords and description, and by the searches people type for it, which are in `src/data/asks/<code>.json`, one file a language: “who goes first” finds the Coin Flipper, which has neither word. `npm run asks` writes them for tools that have none, with the Claude command line tool and your own account; `npm run asks -- --dry` only counts. A phrase counts when the search holds every word of it, so a wrong or missing one is corrected by hand in that file, as keywords are.

A job the site does not do should say so in the search box, not offer a lookalike. The box says “No tool does exactly this” only where that is certain: a job on the lists below, or a file type no tool turns into the other. Where the best tool merely leaves a word of the search unmet it says “These are the closest matches”, which is never false. One that needs a server (an exchange rate, a ping) joins `ELSEWHERE` in `src/data/help.ts`; one nobody has built yet (OCR, cutting a video) joins `ABSENT` in `src/data/intents.ts` with the nearest tools, and leaves that list on the day its tool is added. `STRAYS` in `scripts/check-search.mjs` names tools that must stay out of a list. A whole sentence that should lead with one tool (“take pages out of a pdf”) goes in `SENTENCES` there, and is usually fixed with a line in `INTENTS`. The same check types every tool's own name and fails if another tool comes first, so a new line in `INTENTS` or `ABSENT` cannot take a name away from its tool.

### A page of its own

```bash
npm run new-tool -- --slug ip-to-binary --name "IP to Binary" --category reference
```

That creates a working page in `src/pages/<folder>/`, adds the tool to the registry in `src/data/tools.ts`, and adds an explainer stub to `src/data/seo/community.ts`. Then:

1. **Write the logic** in the page's `transform()` (or replace the page body entirely). Keep pure logic above `export default function` so it can be tested.
2. **Shape the page** with the shared primitives in `src/ui/` (`Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output`, `KeyValueList`, `Callout`, `FileDrop`…). Look at a similar existing tool first; most patterns already exist.
3. **Fill in the registry entry**: `blurb` (one sentence), `in` and `out` (what goes in and comes out, for search and screen readers, such as `jwt → header · payload`), and `keywords` for search.
4. **Write the explainer** in `src/data/seo/community.ts`: a `seo` title of 60 characters or fewer, a first paragraph of 100 to 160 characters (it becomes the meta description), the How to use / What it does / Example / Privacy sections, and three or four FAQs. `npm run check` lists anything missing. Add the slug to `src/data/groups.ts` too.
5. **Add checks** for the logic in a `scripts/check-*.mjs` file. The existing ones show how to import a page's helpers and assert on them. Use independently known answers (an RFC test vector, a command-line tool's output), not values produced by the code under test.
6. **Social card**: `npm run og-cards` renders `public/og/<slug>.jpg` with headless Chrome (set `CHROME=/path/to/chrome` if it is not in the default place). The build stops at a tool without one, so if you cannot run it, say so in the pull request and the maintainer will add the card.

`README.md`, `public/sitemap.xml`, `public/llms.txt`, `public/_redirects` and `nginx/redirects.conf` are generated from the registry during `npm run build`; commit them as they come out.

## Translations

Write everything in English. The build makes one copy of the site for each language in `src/data/locales.json` and swaps in the text from `locales/<code>.json`; a text without a translation stays English.

- **Correct a translation:** search for the wrong text in `locales/<code>.json`, change it and open a pull request. Keep `{0}`, `{1}` and `|` where they are: they stand for values, and for the singular and plural forms.
- **Translate new text:** `npm run translate` fills in whatever is missing, with the Claude command line tool and your own account. `npm run translate -- de --dry` only counts. The translations are made by a machine, so corrections by native speakers are welcome.
- **Searches for a tool:** `src/data/asks/<code>.json` holds them as people type them in that language, not as translations. Correct one as you would a translation.
- **Questions in the search box:** the words for units, months, “off” or “until” are in `src/data/phrases/<code>.json`.
- **Words that must stay English:** a value that looks like text but is code goes under `keep` in `locales/keep.json`.
- **Look at one language:** `npm run dev` serves them all, so open `/de`. `XUTIL_LANGS=en,de npm run build` builds only those.

`node scripts/check-i18n.mjs` compares every tool in every language with the English one: same fields, same figures. Do not compare a word that is also shown on the page (`if (unit === 'Metres')`); compare a key instead.

## Style

- Plain, British English in all copy: no exclamation marks, no "simply" or "blazing fast". Say what the tool does and what it does not do.
- Errors are sentences that say what to change ("Use three or four octal digits, for example 755"), shown through `Field`'s `error` prop or a `Callout`.
- Work on each keystroke should stay fast: use `useDeferredValue`, cap very large inputs, and move anything slow to a worker (see `src/hooks/useWorkerTask.ts`).
- Check the page at 375 px wide; nothing should run off the screen.

## Reporting bugs

Use the [bug report form](https://github.com/RohitPModani/xutil/issues/new?template=bug_report.yml) with the tool's URL, what you entered and what you expected. Please remove tokens, passwords and personal data from examples.

## Licence

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
