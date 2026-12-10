import type { SEODescriptionContent } from './types';

export const devGeneratorsSeo: Record<string, SEODescriptionContent> = {
  gitignoreGenerator: {
    title: 'Gitignore Generator',
    seo: '.gitignore Generator: Combine Templates Online | XUtil',
    body: `A .gitignore generator that combines templates for languages, frameworks, editors and operating systems into one file with duplicate lines removed.

## How to use

1. Type in the search box to narrow the list, for example \`python\`, \`intellij\` or \`macos\`. Names and common aliases both match.
2. Tick every template that applies to the project: usually one or two languages, the framework, your editor and your operating system.
3. Copy the result, or Download it and save it as \`.gitignore\` in the root of the repository. If the browser saves the file without the leading dot, rename it.

## What it does

- There are 25 templates: Node, Python, Java, Go, Rust, C and C++, C# and .NET, Ruby, PHP, Swift and Xcode, Kotlin and Android, Dart and Flutter, React with Next.js and Vite, Django, Laravel, Rails, Terraform, Unity, VS Code, JetBrains, Vim, macOS, Windows, Linux, and dotenv and secrets.
- Each template becomes a section with a \`# ---- Name ----\` comment above it. Sections come out in a fixed order, so the same choice always gives the same file.
- A pattern that an earlier section already lists is left out of the later ones, and the page says how many lines were left out. The first copy stays where it was, so a \`!\` exception still comes after the pattern it overrides.
- The templates are part of the page. Nothing is downloaded when you tick a box, and the page works offline once it has loaded.

## What it does not do

- The templates are short and conventional, not exhaustive. They cover build output, dependency folders, caches, logs and per-user editor files; add project-specific paths by hand.
- It does not untrack files. A file that Git already tracks stays tracked after you ignore it, until you run \`git rm --cached <file>\`.
- The secrets template is a safety net, not protection. A key that was committed once is still in the history and should be revoked.
- It does not read your repository, so it cannot tell which templates you need.

## Example

Ticking Node and macOS gives a file that starts each section like this:

\`\`\`
# ---- Node ----
node_modules/
npm-debug.log*
…

# ---- macOS ----
.DS_Store
.AppleDouble
…
\`\`\`

## Privacy

The templates are bundled with the page and combined in your browser. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'How do I create a .gitignore file?',
        a: 'Create a text file named .gitignore in the root of the repository and put one pattern on each line, such as node_modules/ or *.log. This page writes the file from templates; download it, check it and commit it.',
      },
      {
        q: 'Why is Git still tracking a file that is in .gitignore?',
        a: 'A .gitignore only affects files Git is not tracking yet. Run git rm --cached on the file, commit the change, and the pattern takes effect from then on.',
      },
      {
        q: 'Should I ignore the .idea or .vscode folder?',
        a: 'It depends on whether the team shares editor settings. The JetBrains template ignores only per-user files such as workspace.xml, and the VS Code template ignores the folder except settings.json, tasks.json, launch.json and extensions.json. Replace either with a single .idea/ or .vscode/ line to ignore everything.',
      },
      {
        q: 'Should .DS_Store and editor files go in the project .gitignore?',
        a: 'Either place works. Listing them in the project file protects every contributor; a personal global ignore file, set with git config --global core.excludesFile, keeps the project file shorter.',
      },
    ],
  },

  semverCalculator: {
    title: 'Semver Calculator',
    seo: 'Semver Calculator: Test npm Version Ranges | XUtil',
    body: `A semver calculator that parses a version, tests versions against an npm range such as ^1.2.3, compares two versions and shows the next bump.

## How to use

1. **Parse and bump**: enter a version to see its major, minor, patch, prerelease and build parts, and the next major, minor, patch and prerelease versions. Add a prerelease identifier such as \`beta\` to get \`1.2.4-beta.0\` instead of \`1.2.4-0\`.
2. **Test a range**: enter a range and a list of versions, one per line. Each version is marked as satisfying the range or not, the highest match is named, and the range is shown in comparator form.
3. **Compare**: enter two versions to see which is higher and at which level they differ.

## What it does

- Every answer comes from node-semver, the library npm uses, so ranges behave as they do in \`package.json\`.
- A caret range allows changes that do not touch the left-most non-zero number: \`^1.2.3\` is \`>=1.2.3 <2.0.0-0\`, \`^0.2.3\` is \`>=0.2.3 <0.3.0-0\` and \`^0.0.3\` is \`>=0.0.3 <0.0.4-0\`. Below 1.0.0 a caret is therefore much narrower, because a \`0.x\` minor release is treated as breaking.
- A tilde range allows patch releases when a minor version is given: \`~1.2.3\` is \`>=1.2.3 <1.3.0-0\`, and \`~1.2\` is the same starting from \`1.2.0\`. With only a major version, \`~1\` allows any \`1.x\`.
- Hyphen ranges (\`1.2.3 - 2.3.4\`), x-ranges (\`1.2.x\`, \`*\`), comparator sets (\`>=1 <2\`) and alternatives joined with \`||\` are accepted.
- A prerelease such as \`1.3.0-beta.1\` satisfies a range only when a comparator with the same major, minor and patch also has a prerelease tag. Tick **Let prereleases match** to lift that rule, as the \`includePrerelease\` option does.
- Comparison follows semver precedence: numeric parts compare as numbers, so \`1.10.0\` is higher than \`1.9.3\`; a prerelease is lower than its release; build metadata after \`+\` is ignored.
- A leading \`v\` or \`=\` is accepted and removed. Upper bounds end in \`-0\` so that prereleases of the next version are excluded, and a lower bound of \`>=0.0.0\` is left out because every version meets it.

## What it does not do

- It does not look anything up in the npm registry. It tests the versions you list, not the versions a package has published.
- It does not read \`package.json\` or lock files, and it knows nothing about dist-tags such as \`latest\`.
- Other ecosystems differ. Cargo, Composer and Bundler have their own range syntax and their own caret and tilde rules; results here follow node-semver, as used by npm.

## Example

\`\`\`
Range     ^0.2.3
Expanded  >=0.2.3 <0.3.0-0

0.2.3   satisfies
0.2.9   satisfies
0.3.0   does not satisfy
\`\`\`

## Privacy

Versions and ranges are evaluated in the page. Nothing is sent anywhere or stored.`,
    faq: [
      {
        q: 'What is the difference between ^ and ~ in package.json?',
        a: 'A caret allows any release that keeps the left-most non-zero number, so ^1.2.3 accepts 1.2.3 up to, but not including, 2.0.0. A tilde with a minor version allows patch releases only, so ~1.2.3 accepts 1.2.3 up to, but not including, 1.3.0.',
      },
      {
        q: 'What does ^0.2.3 mean in npm?',
        a: 'It means >=0.2.3 <0.3.0. For versions below 1.0.0 the caret locks the minor number, because a 0.x minor release may contain breaking changes. ^0.0.3 is narrower still and matches 0.0.3 only.',
      },
      {
        q: 'Why does a prerelease version not satisfy my semver range?',
        a: 'node-semver only lets a prerelease match when the range names a prerelease of the same major.minor.patch, so 1.3.0-beta.1 does not satisfy ^1.2.3. Tick the include-prereleases option on this page to see the result without that rule.',
      },
      {
        q: 'Is 1.10.0 higher than 1.9.0 in semver?',
        a: 'Yes. Each part is compared as a number, not as text, so minor version 10 is higher than minor version 9.',
      },
    ],
  },

  sqlMinifier: {
    title: 'SQL Minifier',
    seo: 'SQL Minifier: Remove Comments and Whitespace | XUtil',
    body: `An SQL minifier that removes comments and collapses whitespace to put a query on one line, without changing strings, quoted names or hints.

## How to use

1. Paste SQL, or load a \`.sql\` file.
2. Choose **One line**, or **One line per statement** to start a new line after each \`;\`.
3. Leave **Keep optimiser hints** ticked unless you want \`/*+ … */\` and \`/*! … */\` removed as well. Tick **MySQL rules** for MySQL and MariaDB scripts.
4. Copy the result or Download it. The line under the output shows how many characters were saved.

## What it does

- Removes \`--\` line comments and \`/* */\` block comments, and replaces each run of spaces, tabs and line breaks with one space.
- Copies these through exactly as written: single-quoted strings with \`''\` escapes, PostgreSQL \`E'…'\` strings with backslash escapes, dollar-quoted bodies (\`$$…$$\` and \`$tag$…$tag$\`), double-quoted and backtick names, and \`[bracketed]\` names.
- Drops the space next to a comma or semicolon, after \`(\` and before \`)\`. Every other gap keeps one space, so two tokens that were apart never join: \`a - -b\` cannot turn into \`a --b\`, which would start a comment.
- Keeps optimiser hints such as \`/*+ INDEX(t idx) */\` and MySQL conditional comments such as \`/*!40101 … */\` by default, because the database reads them.
- Block comments nest, as they do in standard SQL, PostgreSQL and SQL Server.
- With **MySQL rules** on, \`#\` starts a comment, \`--\` starts one only when a space follows, backslash escapes apply in every string, comments do not nest, and \`$$\` is not a quote.
- A string, quoted name or comment that is never closed is reported with its line number instead of being guessed at.

## What it does not do

- It does not parse SQL, rename anything, change keyword case or rewrite the query.
- Spaces around operators are kept. So is the space before \`(\`, because MySQL reads \`count (\` and \`count(\` differently.
- When two string constants are separated only by a line break, that break is kept: PostgreSQL and standard SQL join such strings only across a new line. The output then has more than one line.
- Client commands that depend on line breaks, such as \`GO\`, \`DELIMITER\` and psql backslash commands, are not SQL and will not work once joined to other lines. Minify each batch separately.
- A \`[\` directly after a name or \`)\` is read as an array subscript, not as a bracketed name. Hints that are kept are not minified inside.

## Example

\`\`\`
SELECT u.id,   -- primary key
       u.name
FROM users u   /* active only */
WHERE u.note = 'a -- b'
→
SELECT u.id,u.name FROM users u WHERE u.note = 'a -- b'
\`\`\`

## Privacy

The SQL is scanned in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I put an SQL query on one line?',
        a: 'Paste it here with One line selected. Comments are removed and every line break and run of spaces becomes a single space, while the contents of strings and quoted names stay as they were.',
      },
      {
        q: 'Does minifying SQL make a query run faster?',
        a: 'No. The database parses both forms into the same plan. Minifying helps when SQL has to fit in a log line, a JSON string, a configuration value or a command-line argument.',
      },
      {
        q: 'Is it safe to remove comments from SQL?',
        a: 'Ordinary comments can go. Optimiser hints written as /*+ … */ and MySQL conditional comments written as /*! … */ change how the statement runs, so this page keeps them unless you untick the option.',
      },
      {
        q: 'Why are some spaces left in the minified SQL?',
        a: 'Only spaces that are safe in every dialect are removed: those beside commas and semicolons and inside parentheses. Removing others can join two tokens into a different one, for example two minus signs into a comment marker.',
      },
    ],
  },

  nanoidGenerator: {
    title: 'Nano ID Generator',
    seo: 'Nano ID Generator with Custom Alphabet | XUtil',
    body: `A Nano ID generator with a choice of length and alphabet, bulk output, and the entropy and collision odds for the settings you pick.

## How to use

1. A 21-character ID is generated when the page opens. Press **New** for another, or Copy it.
2. Set the length from 1 to 128 and choose an alphabet: URL-safe, no look-alikes, lowercase, hex, numbers or custom.
3. For a custom alphabet, type the characters to draw from. Each one may appear once.
4. Under **Bulk**, enter a count of up to 1,000, then copy or download the list.

## What it does

- IDs are built from \`crypto.getRandomValues\`, the browser's cryptographic random source. \`Math.random\` is never used.
- The default matches the Nano ID library: 21 characters from \`A-Z a-z 0-9 _ -\`. That is 126 bits, close to the 122 random bits of a UUID v4, in 15 fewer characters.
- Each random byte is masked to the smallest power of two that covers the alphabet, and a value past the end of the alphabet is discarded and drawn again. Taking a remainder instead would make some characters more likely; this method does not.
- **No look-alikes** has 49 characters and leaves out 0, 1, 2, 5, I, O, S, Z, l, o, s, u and v. **Lowercase** is a to z and the digits.
- Entropy is the length times log2 of the alphabet size. The collision figure is the number of IDs you can generate before the chance that any two are equal reaches 1%, by the birthday approximation.
- A custom alphabet is rejected, with the reason, if a character repeats, if it has fewer than 2 or more than 256 characters, or if it contains whitespace.

## What it does not do

- It does not check IDs against your database and cannot promise uniqueness. Collisions are only very unlikely at the sizes shown.
- IDs are not sortable and carry no timestamp. Use a ULID or a UUID v7 when order matters.
- The collision figure is an estimate. It assumes every ID is generated the same way from a good random source.

## Example

\`\`\`
Length 21, URL-safe   V1StGXR8_Z5jdHi6B-myT   126 bits
Length 10, numbers    4193870265              33.2 bits
\`\`\`

## Privacy

IDs are generated in your browser from its own random source. Nothing is sent anywhere or stored.`,
    faq: [
      {
        q: 'How long should a Nano ID be?',
        a: 'The default of 21 characters gives 126 bits, and about 1.3 × 10^18 IDs are needed before a collision has a 1% chance. Shorter IDs suit smaller sets: compare the collision figure on the page with the number of IDs you expect to create.',
      },
      {
        q: 'What is the difference between Nano ID and UUID?',
        a: 'Both are random identifiers of similar strength. A UUID v4 has 122 random bits in a fixed 36-character format; a default Nano ID has 126 bits in 21 URL-safe characters, and its length and alphabet can be changed.',
      },
      {
        q: 'Are Nano IDs safe to use in URLs?',
        a: 'Yes with the default alphabet, which uses only letters, digits, the underscore and the hyphen. None of them needs percent-encoding in a path or query string.',
      },
      {
        q: 'Can two Nano IDs be the same?',
        a: 'In principle yes, because they are random, but at 21 characters it is extremely unlikely. If a duplicate would cause harm, keep a unique constraint in the database as well.',
      },
    ],
  },

  passphraseGenerator: {
    title: 'Passphrase Generator',
    seo: 'Passphrase Generator: Random Word Passwords | XUtil',
    body: `A passphrase generator that picks random words from a 2,048-word list, with a choice of length, separator, capitals and a digit, and shows the entropy.

## How to use

1. A six-word passphrase is generated when the page opens. Press **New** for another, or Copy it.
2. Set the number of words from 3 to 12 and choose a separator: hyphen, space, full stop, underscore or none.
3. Tick **Capitalise each word** or **Append a digit** if a site insists on an upper-case letter or a number.
4. Under **Bulk**, enter a count of up to 100, then copy or download the list.

## What it does

- Words come from the BIP39 English word list: 2,048 common words of three to eight letters, each one recognisable from its first four letters.
- Each word is chosen with \`crypto.getRandomValues\` and rejection sampling, so every word is equally likely. \`Math.random\` is never used.
- Each word adds 11 bits of entropy, the log2 of 2,048. Six words give 66 bits, eight give 88 and twelve give 132. The digit adds about 3.3 bits.
- Capitals and separators are applied the same way every time, so they add no entropy. They are there for password rules and readability.

## What it does not do

- **These are not wallet seed phrases.** A BIP39 mnemonic carries a checksum; these phrases have none, because every word is picked independently. Do not use them to create or restore a cryptocurrency wallet.
- It does not store, sync or remember passphrases. Keep the one you choose in a password manager.
- The entropy figure describes a phrase generated here and used unchanged. It says nothing about a phrase you edit by hand.
- With no separator and no capitals, a few pairs of words run together into another word on the list (car and pet, carpet), so the real figure is very slightly lower than shown.

## Example

\`\`\`
6 words, hyphen               ribbon-decade-voyage-swim-pencil-orbit   66 bits
4 words, capitals and digit   Lunar-Mango-Thrive-Canal8                47.3 bits
\`\`\`

## Privacy

Passphrases are generated in your browser from its own random source. Nothing is sent anywhere or stored.`,
    faq: [
      {
        q: 'How many words should a passphrase have?',
        a: 'Six words from this list give 66 bits, which is a sound choice for most accounts. For a password manager or disk encryption, where an attacker may be able to guess offline, seven or eight words (77 or 88 bits) leave a wider margin.',
      },
      {
        q: 'Is a passphrase more secure than a password?',
        a: 'Strength comes from entropy, not from the form. Six random words from this list have 66 bits, about the same as a 10-character random password of letters, digits and symbols, and are easier to type and remember.',
      },
      {
        q: 'Can I use a generated passphrase as a crypto wallet seed phrase?',
        a: 'No. The words come from the BIP39 list, but a wallet seed phrase also encodes a checksum, and these phrases do not. Create a seed phrase only in the wallet itself.',
      },
      {
        q: 'Does adding a number or capital letter make a passphrase stronger?',
        a: 'A random digit adds about 3.3 bits, and capitalising every word adds nothing because it is not random. One more word adds 11 bits, so that is the better way to strengthen it.',
      },
    ],
  },
};
