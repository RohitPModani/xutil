import type { SEODescriptionContent } from './types';

export const dataToolsSeo: Record<string, SEODescriptionContent> = {
  jsonSortKeys: {
    title: 'JSON Key Sorter',
    seo: 'Sort JSON Keys Alphabetically Online | XUtil',
    body: `Sort the keys of a JSON document alphabetically at every level, A to Z or Z to A, and get it back indented or minified. Arrays keep their order.

## How to use

1. Paste JSON, or load a \`.json\` or \`.txt\` file of up to 5 MB with the file picker or by dropping it on the page.
2. Choose **A → Z** or **Z → A**, and tick **Ignore case** if capitals and lower-case letters should sort together.
3. Pick the indent: 2 spaces, 4 spaces, a tab, or minified on one line.
4. Copy the result, or Download it as \`.json\` named after the loaded file.

## What it does

- Sorts the keys of every object, however deeply nested, including objects that sit inside arrays.
- Leaves arrays in the order they came in. An array is an ordered list, so reordering it would change the data.
- Compares keys character by character in Unicode order, which puts digits first, then capitals, then lower-case letters: \`"Zed"\` comes before \`"apple"\`. With **Ignore case**, \`"apple"\` comes before \`"Zed"\`, and two keys that differ only in case stay next to each other.
- Sorts number-like keys as text, so \`"10"\` comes before \`"9"\`.
- Says what is wrong, with the line number where the browser gives one, if the input is not valid JSON.

## What it does not do

- It does not sort array items, and it does not sort by value.
- It reads strict JSON only: comments and trailing commas are errors.
- Numbers are rewritten in their shortest form, so \`1.0\` becomes \`1\` and \`1e3\` becomes \`1000\`. Integers above 2^53 are rounded by the browser, and the page says so when it sees one.
- If an object repeats a key, only the last value is kept.

## Example

\`\`\`
{"name": "xutil", "id": 7, "meta": {"z": 1, "a": 2}, "tags": ["b", "a"]}
→
{
  "id": 7,
  "meta": {
    "a": 2,
    "z": 1
  },
  "name": "xutil",
  "tags": [
    "b",
    "a"
  ]
}
\`\`\`

## Privacy

Sorting runs in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I sort JSON keys alphabetically?',
        a: 'Parse the JSON, sort the keys of each object, and write it back. This page does that for every nested object as you type. On the command line, jq -S . file.json does the same, and in Python json.dumps(data, sort_keys=True) does.',
      },
      {
        q: 'Does sorting the keys change what the JSON means?',
        a: 'No. The JSON specification describes an object as an unordered set of name and value pairs, so two objects with the same pairs in a different order are the same data. Arrays are ordered, which is why this tool leaves them alone.',
      },
      {
        q: 'Why would I sort JSON keys?',
        a: 'Sorted keys make two versions of a file line up in a diff, keep generated config files stable in version control, and give the same text for the same data, which matters when the text is hashed, signed or used as a cache key.',
      },
      {
        q: 'Why does "10" come before "9" after sorting?',
        a: 'Keys are strings, and strings are compared one character at a time: "1" comes before "9", so "10" comes before "9". This tool does not offer a numeric key order.',
      },
    ],
  },

  jsonFlatten: {
    title: 'JSON Flattener',
    seo: 'Flatten JSON to Dot Notation Online | XUtil',
    body: `Flatten nested JSON into a single-level object whose keys are full paths such as \`user.roles[0]\`, with a choice of delimiter and of array index style.

## How to use

1. Paste a JSON object or array, or load a \`.json\` or \`.txt\` file of up to 5 MB.
2. Choose the **Delimiter** that joins the path: dot, slash, underscore, two underscores or colon.
3. Choose how **Array indexes** are written: in brackets (\`a[0]\`) or joined with the delimiter (\`a.0\`).
4. Copy the flat object, or Download it as \`.json\`. Switch **Direction** to Unflatten to go the other way.

## What it does

- Every string, number, boolean and null gets one key that spells out the path to it. Keys appear in the order the values appear in the document.
- Arrays are flattened too, including arrays inside arrays (\`matrix[1][0]\`). A top-level array gives keys that start with the index, such as \`[0].id\`.
- An empty object or empty array is kept as a value (\`"meta": {}\`), so unflattening gives back the same document.
- If a key in the input already contains the delimiter, or looks like an array index, a note says so, because the flat keys can then no longer be turned back reliably.

## What it does not do

- It does not escape a delimiter that occurs inside a key. Pick a delimiter that your keys do not use. If two paths end up with the same flat key, the later value wins.
- A document that is a single value, such as \`42\`, has nothing to flatten and is refused.
- The output is always indented with 2 spaces. Integers above 2^53 are rounded by the browser, and the page says so when it sees one.

## Example

\`\`\`
{
  "user": { "name": "Ada", "roles": ["admin", "dev"] },
  "active": true
}
→
{
  "user.name": "Ada",
  "user.roles[0]": "admin",
  "user.roles[1]": "dev",
  "active": true
}
\`\`\`

## Privacy

Flattening runs in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I flatten a nested JSON object?',
        a: 'Walk the object and, for every value that is not itself an object or array, write one key made of the names on the way down, joined by a delimiter. {"a": {"b": 1}} becomes {"a.b": 1}. This page does it in the browser as you paste.',
      },
      {
        q: 'What is dot notation in JSON?',
        a: 'It is a way of writing the path to a nested value as one string, with a dot between each level: user.address.city. Array items are written either as user.roles[0] or as user.roles.0. Dot notation is common in configuration systems, MongoDB queries and spreadsheet exports.',
      },
      {
        q: 'How are arrays flattened?',
        a: 'Each item gets its own key that ends in its index. With brackets, {"tags": ["a", "b"]} becomes {"tags[0]": "a", "tags[1]": "b"}; with the delimiter style it becomes {"tags.0": "a", "tags.1": "b"}.',
      },
      {
        q: 'What if my JSON keys already contain dots?',
        a: 'Then a flat key such as a.b is ambiguous: it could be one key or two levels. The page tells you when this happens. Choose another delimiter, such as a slash or two underscores, that none of your keys contain.',
      },
    ],
  },

  jsonUnflatten: {
    title: 'JSON Unflattener',
    seo: 'Unflatten JSON: Dot Paths to Nested JSON | XUtil',
    body: `Unflatten a JSON object whose keys are paths, such as \`user.roles[0]\`, back into nested objects and arrays. Conflicting and unsafe keys are reported.

## How to use

1. Paste one flat JSON object, or load a \`.json\` or \`.txt\` file of up to 5 MB.
2. Set **Delimiter** and **Array indexes** to match how the keys were written: \`a.b[0]\` is a dot with brackets, \`a.b.0\` is a dot with the delimiter style.
3. Copy the nested JSON, or Download it as \`.json\`. Switch **Direction** to Flatten to go the other way.

## What it does

- Splits each key on the delimiter and builds an object for each name on the path.
- With brackets, \`[0]\` after a name makes an array. With the delimiter style, any part that is a whole number makes an array, so \`items.0.name\` becomes \`{"items": [{"name": …}]}\`.
- An array index that never gets a value is filled with \`null\`: \`{"a[1]": "x"}\` gives \`{"a": [null, "x"]}\`.
- A value that is already an object or array is kept as it is.
- Stops with a message naming the key when two keys cannot both be true, for example \`"a": 1\` together with \`"a.b": 2\`, or \`"a[0]"\` together with \`"a.b"\`.
- Refuses any key with \`__proto__\` in its path. Other names, such as \`constructor\`, become ordinary keys and cannot alter anything outside the result.

## What it does not do

- It cannot tell whether a number in a path was meant as a key or as an index. With the delimiter style it is always an index; with brackets, \`a.0\` is always the key \`"0"\`.
- Number-like object keys are listed first and in numeric order, because that is how JavaScript orders them.
- An index that would leave more than 100,000 empty slots is refused instead of producing a huge array.

## Example

\`\`\`
{
  "user.name": "Ada",
  "user.roles[0]": "admin",
  "user.roles[1]": "dev",
  "active": true
}
→
{
  "user": {
    "name": "Ada",
    "roles": [
      "admin",
      "dev"
    ]
  },
  "active": true
}
\`\`\`

## Privacy

Unflattening runs in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert dot notation keys back to nested JSON?',
        a: 'Split each key on the dot, create an object for every part except the last, and put the value under the last part. {"a.b": 1, "a.c": 2} becomes {"a": {"b": 1, "c": 2}}. This page does that in the browser, including array indexes.',
      },
      {
        q: 'How do I unflatten keys like items.0.name into an array?',
        a: 'Set Array indexes to the delimiter style. Every part of a path that is a whole number is then treated as an array index, so items.0.name and items.1.name become an array of two objects under items.',
      },
      {
        q: 'Why is a key containing __proto__ rejected?',
        a: 'In JavaScript, writing to __proto__ can change the behaviour of every object in a program. This is called prototype pollution. The result of this tool is meant to be pasted into other code, so a path that uses that name is refused rather than passed on.',
      },
      {
        q: 'What does it mean when two keys clash?',
        a: 'One key says a path holds a plain value and another says the same path has children, for example "a": 1 and "a.b": 2. Both cannot be true in one JSON document, so remove or rename one of them.',
      },
    ],
  },

  jsonViewer: {
    title: 'JSON Viewer',
    seo: 'JSON Viewer: Collapsible Tree with Search | XUtil',
    body: `View JSON as a collapsible tree: expand and collapse nodes, search keys and values, and click any key to copy its JSONPath. Works on files of a few MB.

## How to use

1. Paste JSON, or load a \`.json\` or \`.txt\` file of up to 5 MB. The tree opens with its top two levels expanded.
2. Click the arrow beside a node to open or close it, or use **Expand all** and **Collapse all**.
3. Click a key or an array index to copy the JSONPath of that node, for example \`$.users[0].email\`. The path also appears in the box above the tree.
4. Type in **Search keys and values** to show only the nodes that contain the text, with their parents.

## What it does

- Draws one row per key or array item. Strings, numbers, booleans and null each have their own colour, and every object and array shows how many keys or items it holds, whether it is open or closed.
- Writes paths in JSONPath form: \`.name\` for plain names, \`['first name']\` for names with spaces, dots or other punctuation, and \`[0]\` for array items.
- Search ignores case and looks for the text anywhere in a key or a value. Matches are highlighted and counted. A node that was matched by its key alone is listed closed, and can be opened to see everything under it.
- Stays responsive on large documents by drawing the first 1,000 rows and adding 1,000 more each time you ask. A value longer than 300 characters is cut short on screen.
- Says what is wrong, with the line number where the browser gives one, if the input is not valid JSON.

## What it does not do

- It is a viewer: values cannot be edited, and the JSON is not reformatted. Use the [JSON Formatter](/json-formatter) for that.
- It does not run JSONPath queries. Paste a copied path into the [JSONPath Tester](/jsonpath-tester) to do that.
- Search is plain text, not a regular expression, and it does not look at array index numbers.
- It reads strict JSON only: comments and trailing commas are errors.

## Example

\`\`\`
{"users": [{"first name": "Ada", "email": "ada@example.com"}]}

Clicking "email" copies       $.users[0].email
Clicking "first name" copies  $.users[0]['first name']
\`\`\`

## Privacy

The JSON is parsed and drawn in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I view a large JSON file in the browser?',
        a: 'Load it into a tree viewer that only draws what is open. This page takes files of up to 5 MB, opens the top two levels, and draws 1,000 rows at a time, so the tab does not freeze on a long array.',
      },
      {
        q: 'How do I find the JSONPath of a value?',
        a: 'Open the tree down to the value and click its key. The path from the root, such as $.store.books[2].title, is copied to the clipboard and shown above the tree.',
      },
      {
        q: 'How do I search inside a JSON file?',
        a: 'Type the text into the search box. The tree is reduced to the keys and values that contain it, together with the objects and arrays they sit in, and each match is highlighted. The search ignores case.',
      },
      {
        q: 'Is it safe to paste an API response into an online JSON viewer?',
        a: 'It depends on whether the viewer uploads it. This one does not: parsing and drawing happen in your browser and no request is made. It is still good practice to remove tokens and passwords before pasting data anywhere.',
      },
    ],
  },

  jsonToSql: {
    title: 'JSON to SQL Converter',
    seo: 'JSON to SQL Converter: CREATE TABLE and INSERT | XUtil',
    body: `Convert a JSON array of objects into a \`CREATE TABLE\` statement and \`INSERT\` statements for PostgreSQL, MySQL, SQLite or SQL Server, with types inferred.

## How to use

1. Paste a JSON array of objects, or load a \`.json\` or \`.txt\` file of up to 5 MB. Each object is a row and each key a column.
2. Enter the **Table name**. A name such as \`public.users\` is quoted as a schema and a table.
3. Choose the **Dialect**, whether to **Include CREATE TABLE**, and **One INSERT** for all rows or **One per row**.
4. Copy the SQL, or Download it as a \`.sql\` file.

## What it does

- Columns are every key found in any object, in the order first seen. A row without a key gets \`NULL\`.
- Types are inferred per column: whole numbers are \`INTEGER\` (\`INT\` in MySQL and SQL Server), or \`BIGINT\` beyond 32 bits; other numbers are \`DOUBLE PRECISION\`, \`DOUBLE\`, \`REAL\` or \`FLOAT\`; true and false are \`BOOLEAN\`, \`BIT\` in SQL Server and \`INTEGER\` 1 and 0 in SQLite; everything else is \`TEXT\`, or \`NVARCHAR(MAX)\` in SQL Server.
- A nested object or array is written as JSON text into a \`JSONB\` column in PostgreSQL, \`JSON\` in MySQL, and a text column in SQLite and SQL Server.
- A column that mixes types, such as numbers and strings, becomes text and its numbers are quoted.
- Identifiers are quoted for the dialect: double quotes for PostgreSQL and SQLite, backticks for MySQL, square brackets for SQL Server.
- In string values a single quote is doubled. MySQL also has its backslashes doubled, and SQL Server strings get the \`N\` prefix so that non-ASCII text survives.
- **One INSERT** is split into statements of 1,000 rows, the most SQL Server allows in one \`VALUES\` list.

## What it does not do

- It does not add a primary key, \`NOT NULL\`, lengths or indexes. Edit the \`CREATE TABLE\` to add them.
- Dates and times are not detected; they stay text.
- Nested objects are not spread into their own columns. Run the [JSON Flatten](/json-flatten) tool first if you want that.
- It does not connect to a database or run the SQL.
- The MySQL output assumes the default mode, in which a backslash is an escape character.

## Example

\`\`\`
[
  { "id": 1, "name": "Ada", "active": true },
  { "id": 2, "name": "O'Brien", "active": false }
]
→
CREATE TABLE "my_table" (
  "id" INTEGER,
  "name" TEXT,
  "active" BOOLEAN
);

INSERT INTO "my_table" ("id", "name", "active") VALUES
  (1, 'Ada', TRUE),
  (2, 'O''Brien', FALSE);
\`\`\`

## Privacy

The SQL is generated in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert JSON to SQL INSERT statements?',
        a: 'Take the keys of the objects as column names and write one row of values per object, quoting strings and writing missing values as NULL. This page does that for an array of objects and adds a matching CREATE TABLE if you want one.',
      },
      {
        q: 'How do I escape a single quote in a SQL string?',
        a: "Write it twice. The name O'Brien is written 'O''Brien' in PostgreSQL, MySQL, SQLite and SQL Server alike. This tool doubles every single quote in a value, so a quote can never end the string early.",
      },
      {
        q: 'What column type should hold a JSON object?',
        a: 'PostgreSQL has JSONB and MySQL has JSON, both of which check and index the content. SQLite and SQL Server have no separate JSON column type in most versions in use, so the JSON is stored as text there and read with their JSON functions.',
      },
      {
        q: 'Can I insert many rows with one INSERT statement?',
        a: 'Yes. All four databases accept INSERT INTO t (a, b) VALUES (1, 2), (3, 4). SQL Server limits one VALUES list to 1,000 rows, so this tool starts a new statement every 1,000 rows.',
      },
    ],
  },

  csvToSql: {
    title: 'CSV to SQL Converter',
    seo: 'CSV to SQL Converter: INSERT Statements Online | XUtil',
    body: `Convert CSV into a \`CREATE TABLE\` statement and \`INSERT\` statements for PostgreSQL, MySQL, SQLite or SQL Server, using the header row as column names.

## How to use

1. Paste CSV, or load a \`.csv\`, \`.tsv\` or \`.txt\` file of up to 5 MB. The first row must hold the column names.
2. Enter the **Table name**. A name such as \`public.users\` is quoted as a schema and a table.
3. Choose the **Dialect**, whether to **Include CREATE TABLE**, and **One INSERT** for all rows or **One per row**.
4. Leave **Infer numbers and booleans** ticked to get typed columns, or untick it to make every column text.
5. Copy the SQL, or Download it as a \`.sql\` file.

## What it does

- Detects the delimiter (comma, semicolon, tab or pipe) and reads quoted fields, including ones that contain the delimiter, line breaks or doubled quotes.
- An empty cell becomes \`NULL\`. A row with fewer cells than the header is padded with \`NULL\`. Blank lines are skipped.
- A column in which every cell is a plain number becomes \`INTEGER\`, \`BIGINT\` or a floating-point type; a column of only \`true\` and \`false\` becomes a boolean; every other column is text.
- A number with leading zeros, a plus sign, an exponent or more than 15 significant digits keeps its column as text, so postcodes, phone numbers and long identifiers are never altered.
- A blank header is named \`column_3\` after its position, and a repeated header gets \`_2\`, \`_3\`.
- Identifiers are quoted for the dialect, and a single quote inside a value is doubled. MySQL also has its backslashes doubled, and SQL Server strings get the \`N\` prefix.
- **One INSERT** is split into statements of 1,000 rows, the most SQL Server allows in one \`VALUES\` list.

## What it does not do

- CSV cannot tell an empty string from a missing value, so both become \`NULL\`. The word \`NULL\` in a cell is inserted as that text.
- Dates and times are not detected; they stay text.
- It does not add a primary key, \`NOT NULL\`, lengths or indexes, and it does not connect to a database or run the SQL.
- The MySQL output assumes the default mode, in which a backslash is an escape character.

## Example

\`\`\`
id,name,zip,active
1,"Smith, John",01234,true
2,O'Brien,,false
→
CREATE TABLE "my_table" (
  "id" INTEGER,
  "name" TEXT,
  "zip" TEXT,
  "active" BOOLEAN
);

INSERT INTO "my_table" ("id", "name", "zip", "active") VALUES
  (1, 'Smith, John', '01234', TRUE),
  (2, 'O''Brien', NULL, FALSE);
\`\`\`

## Privacy

The CSV is parsed and the SQL generated in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I import a CSV file into a SQL database?',
        a: 'Either use the bulk loader of the database, such as COPY in PostgreSQL, LOAD DATA INFILE in MySQL or .import in the sqlite3 shell, or turn the rows into INSERT statements and run those. This page does the second, which works anywhere you can run SQL.',
      },
      {
        q: 'How do I turn CSV rows into INSERT statements?',
        a: 'Use the header row as the column list and write each line as one tuple of values, quoting text and doubling any single quote in it. Paste the CSV here, set the table name and dialect, and copy the result.',
      },
      {
        q: 'Why are ZIP codes and phone numbers kept as text?',
        a: 'Because 01234 stored as a number becomes 1234. A column is only typed as a number when every cell is a plain number without leading zeros, so values that are really labels keep every character.',
      },
      {
        q: 'Do empty CSV cells become NULL or empty strings?',
        a: 'NULL. A CSV file has no way to mark the difference, and NULL is the safer reading for numeric and boolean columns. If you need empty strings, replace NULL in the text columns after generating the SQL.',
      },
    ],
  },

  csvToTsv: {
    title: 'CSV to TSV Converter',
    seo: 'CSV to TSV Converter (and TSV to CSV) Online | XUtil',
    body: `Convert CSV to TSV or TSV to CSV. Fields that contain tabs, commas, quotes or line breaks are quoted correctly for the format they are written in.

## How to use

1. Paste CSV or TSV, or load a \`.csv\`, \`.tsv\`, \`.tab\` or \`.txt\` file of up to 5 MB.
2. The direction is detected: a tab in the first line means TSV, anything else is read as CSV. Use **Direction** to set it yourself.
3. If the CSV side uses semicolons or pipes, choose that under **CSV delimiter**. Left on Detect, CSV input has its delimiter detected and CSV output is written with commas.
4. Copy the result, or Download it as \`.tsv\` or \`.csv\` named after the loaded file.

## What it does

- Reads the input as a table, honouring quoted fields, and writes every cell back with the other delimiter.
- A field is wrapped in double quotes when it contains the new delimiter, a double quote, a line break, or a space at its start or end. Double quotes inside it are doubled. This is the quoting rule of RFC 4180, applied to tabs as well as commas.
- Quotes that are no longer needed are dropped: \`"Smith, John"\` in CSV is written without quotes in TSV.
- Line endings are written as a single line feed and blank lines are kept.
- An unclosed quote is reported with the number of the row it is in.

## What it does not do

- It does not write backslash escapes such as \`\\t\` and \`\\n\`. Some tools, PostgreSQL \`COPY\` in text format among them, expect those rather than quotes; use their CSV mode with a tab delimiter to read this output.
- It does not change character encoding, trim cells or alter values.
- The file is not checked for rows of different lengths; they are passed through as they are.

## Example

\`\`\`
id,name,note
1,Ada,"likes tea, not coffee"
2,Grace,"said ""hello"""
→
id	name	note
1	Ada	likes tea, not coffee
2	Grace	"said ""hello"""
\`\`\`

## Privacy

The conversion runs in the page. A loaded file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'What is the difference between CSV and TSV?',
        a: 'Only the character between fields: a comma in CSV, a tab in TSV. TSV needs quoting less often, because text rarely contains tabs, which makes it convenient for pasting into spreadsheets and for data with many commas.',
      },
      {
        q: 'How do I convert a CSV file to TSV?',
        a: 'Parse it as CSV and write the cells back separated by tabs. Replacing every comma with a tab is not enough, because commas inside quoted fields are data. This page parses the quoting properly; so does csvformat -T from csvkit on the command line.',
      },
      {
        q: 'What happens to a field that contains a tab or a line break?',
        a: 'It is wrapped in double quotes in the TSV output, the same way a field with a comma is quoted in CSV. Excel, LibreOffice, Google Sheets and most CSV libraries read that form.',
      },
      {
        q: 'Can I convert semicolon-separated CSV to TSV?',
        a: 'Yes. Semicolons are detected in most files; if yours is read as a single column, choose Semicolon under CSV delimiter.',
      },
    ],
  },

  csvViewer: {
    title: 'CSV Viewer',
    seo: 'CSV Viewer: Sort and Filter CSV as a Table | XUtil',
    body: `Open or paste a CSV file and see it as a table. Click a header to sort, type to filter the rows, and export what you see as a new CSV file.

## How to use

1. Paste CSV, or load a \`.csv\`, \`.tsv\`, \`.tab\` or \`.txt\` file of up to 5 MB. Untick **First row is a header** if the file has no column names.
2. Click a column header to sort by it. Click again for descending order, and a third time to return to the order in the file.
3. Type in **Filter rows** to keep only the rows that contain the text in any column.
4. Use **Copy CSV** or **Download CSV** to take the rows as currently filtered and sorted.

## What it does

- Detects the delimiter (comma, semicolon, tab or pipe) and says which it found, next to the row and column counts.
- Sorting is numeric-aware: numbers are ordered by value and come before text, text is ordered ignoring case with numbers inside it compared as numbers (\`file2\` before \`file10\`), and empty cells go last in both directions.
- The filter ignores case and matches text anywhere in a cell.
- Draws the first 500 rows and adds 500 more each time you ask, so a large file does not freeze the page. Sorting, filtering and export always use every row.
- A blank header is named after its position, such as \`column_3\`, a repeated header gets \`_2\`, and short rows are padded with empty cells.
- The export is comma-separated with fields quoted where needed.

## What it does not do

- Cells cannot be edited, and columns cannot be hidden or reordered.
- There are no per-column filters and no regular expressions.
- Dates are sorted as text. Dates written year first, such as \`2026-03-09\`, still come out in order; \`09/03/2026\` does not.
- A long cell is cut short on screen; hover over it to read the whole value.

## Example

\`\`\`
name,team,score
Ada,blue,92
Grace,red,105
Linus,blue,8

Click "score":       8, 92, 105  (by value, not 105, 8, 92)
Filter "blue":       Ada and Linus remain; the count reads "2 of 3 rows"
\`\`\`

## Privacy

The file is parsed and drawn in the page. It is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I open a CSV file without Excel?',
        a: 'A CSV file is plain text, so any tool that understands the format can show it. Drop the file on this page and it is drawn as a table in the browser, with nothing to install and nothing uploaded.',
      },
      {
        q: 'How do I sort a CSV file by a column?',
        a: 'Load it here and click the header of the column. Numbers are sorted by value rather than as text, and a second click reverses the order. Download CSV then saves the rows in the sorted order.',
      },
      {
        q: 'How do I filter rows in a CSV file?',
        a: 'Type the text you are looking for into the filter box. Rows that contain it in any column stay and the rest are hidden. Download CSV saves only the rows that are left.',
      },
      {
        q: 'Why does my CSV open in a single column in Excel?',
        a: 'Excel splits on the list separator from the regional settings of the computer, which is a semicolon in many European locales, so a comma-separated file lands in one column. This viewer detects the delimiter from the file itself.',
      },
    ],
  },
};
