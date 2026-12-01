import type { SEODescriptionContent } from './types';

export const schemaSeo: Record<string, SEODescriptionContent> = {
  jsonZod: {
    title: 'JSON to Zod Schema',
    seo: 'JSON to Zod Schema Generator Online | XUtil',
    body: `Generate Zod schemas and their inferred TypeScript types from a JSON sample, with one z.object for each nested object, as you type.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB). The root must be an object or an array of objects.
2. Optionally change the root type name (default \`Root\`). It must start with a letter or underscore and contain only letters, digits and underscores.
3. The schema updates as you type. Copy it, or Download it as a \`.ts\` file. The output imports \`z\` from the \`zod\` package.

## What it does

| JSON | Zod |
| --- | --- |
| string | \`z.string()\` |
| \`YYYY-MM-DD\` string | \`z.string().date()\` |
| date-time string with \`T\`, seconds and a zone | \`z.string().datetime({ offset: true })\` |
| integer | \`z.number().int()\` |
| other number | \`z.number()\` |
| boolean | \`z.boolean()\` |
| array | \`z.array(T)\` |
| nested object | its own schema, \`RootAddressSchema\` |
| mixed types | \`z.union([A, B])\` |
| only null, or the items of an empty array | \`z.unknown()\` |
| null in some items | \`.nullable()\` |
| key missing from some items | \`.optional()\`, or \`.nullish()\` when it is also null somewhere |

- Each object becomes \`export const NameSchema = z.object({ ... })\` followed by \`export type Name = z.infer<typeof NameSchema>\`. Nested schemas are listed before the schema that uses them.
- A date-time is refined only when every sample has \`T\`, seconds and either \`Z\` or a \`+hh:mm\` offset, which is what Zod's check accepts. Other layouts, such as \`2024-01-31 10:00\`, stay \`z.string()\`.
- Keys that are not identifiers, such as \`first-name\`, are quoted.
- Integers above 2^53 are typed \`z.number()\`: JavaScript cannot hold them exactly, and Zod 4 rejects them in \`.int()\`.
- It does not infer enums, string lengths, number ranges, email or URL formats, or records with arbitrary keys, because one sample cannot show them. \`z.object\` strips unknown keys; add \`.strict()\` yourself to reject them.
- The \`.date()\` check needs Zod 3.23 or later.

## Example

\`\`\`json
{ "id": 1, "name": "Ada", "joined": "2024-01-31" }
\`\`\`

\`\`\`ts
import { z } from 'zod';

export const RootSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  joined: z.string().date(),
});
export type Root = z.infer<typeof RootSchema>;
\`\`\`

## Privacy

Inference runs in the page. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'How do I get a TypeScript type from a Zod schema?',
        a: 'Use z.infer: type Root = z.infer<typeof RootSchema>. The type is derived from the schema, so the two cannot drift apart. The generator writes this line after every schema.',
      },
      {
        q: 'What is the difference between optional, nullable and nullish in Zod?',
        a: '.optional() accepts undefined, which for an object key means the key may be missing. .nullable() accepts null. .nullish() accepts both.',
      },
      {
        q: 'How do I validate a date string with Zod?',
        a: 'z.string().date() accepts a YYYY-MM-DD date and z.string().datetime() an ISO 8601 date-time ending in Z; pass { offset: true } to also accept offsets such as +05:30. Both leave the value a string. Use z.coerce.date() to get a Date object instead.',
      },
      {
        q: 'Does Zod reject unknown keys?',
        a: 'Not by default: z.object() removes keys the schema does not declare and returns the rest. Call .strict() on the object schema to make an unknown key a validation error.',
      },
    ],
  },
  jsonJava: {
    title: 'JSON to Java Class',
    seo: 'JSON to Java Class: Generate Records Online | XUtil',
    body: `Generate Java records from a JSON sample, with List types, boxed types for values that can be null and Jackson annotations where a key needs one.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB). The root must be an object or an array of objects.
2. Optionally change the root record name (default \`Root\`). It must start with a letter or underscore and contain only letters, digits and underscores.
3. The Java code updates as you type. Copy it, or Download it as a \`.java\` file named after the root record. Records need Java 16 or later, and \`@JsonProperty\` needs Jackson on the classpath.

## What it does

| JSON | Java |
| --- | --- |
| string | \`String\` |
| integer | \`long\` |
| other number | \`double\` |
| boolean | \`boolean\` |
| null, or mixed types | \`Object\` |
| array | \`List<T>\`, with boxed elements such as \`List<Long>\` |
| nested object | a named record, \`RootAddress\` |
| null in some items, or key missing from some items | the boxed type: \`Long\`, \`Double\`, \`Boolean\` |

- Component names are camelCase. \`@JsonProperty("key")\` is added only when the name differs from the JSON key: \`user_name\` becomes \`userName\`, a key that starts with a digit gets an underscore (\`2fa\` becomes \`_2fa\`) and a reserved word gets one at the end (\`class\` becomes \`class_\`).
- Only the root record is \`public\`. Nested records are package-private and listed first, so the whole output compiles as one file; move a record to its own file to make it public.
- Imports cover only what is used: \`java.util.List\` and Jackson's \`JsonProperty\`.
- Two keys that would get the same name, such as \`first-name\` and \`first_name\`, are numbered: \`firstName\`, \`firstName2\`.
- It does not generate classes with getters and setters, Lombok or Gson annotations, or date types: date strings stay \`String\`. Integers are always \`long\`, which holds values up to 2^63 - 1; change a component to \`BigInteger\` by hand if a value is larger.

## Example

\`\`\`json
{ "id": 1, "user_name": "Ada", "tags": ["admin"] }
\`\`\`

\`\`\`java
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record Root(
    long id,
    @JsonProperty("user_name") String userName,
    List<String> tags
) {}
\`\`\`

## Privacy

Inference runs in the page. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'Should I use a record or a class for JSON in Java?',
        a: 'A record suits data that is read and passed on: it is immutable, and the compiler writes the constructor, accessors, equals, hashCode and toString. Use a class when the object must be mutable or the project runs on a Java version older than 16.',
      },
      {
        q: 'Does Jackson support Java records?',
        a: 'Yes, from Jackson 2.12. ObjectMapper.readValue(json, Root.class) calls the canonical constructor of the record and matches JSON keys to component names, or to the name given in @JsonProperty.',
      },
      {
        q: 'When do I need @JsonProperty?',
        a: 'When the JSON key is not the Java name: keys in snake_case or kebab-case, keys that start with a digit and keys that are reserved words such as class. Where the key already matches the component name the annotation adds nothing.',
      },
      {
        q: 'Why are JSON integers long and Long instead of int?',
        a: 'A JSON integer has no declared size, and IDs and timestamps often exceed the int limit of about 2.1 billion. The primitive long cannot be null, so a value that is null or missing somewhere in the sample uses the boxed Long.',
      },
    ],
  },
  jsonSwift: {
    title: 'JSON to Swift Struct',
    seo: 'JSON to Swift Codable Struct Generator | XUtil',
    body: `Generate Swift Codable structs from a JSON sample, with optionals for missing or null values and CodingKeys only where a key is renamed.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB). The root must be an object or an array of objects.
2. Optionally change the root struct name (default \`Root\`). It must start with a letter or underscore and contain only letters, digits and underscores.
3. The Swift code updates as you type. Copy it, or Download it as a \`.swift\` file.

## What it does

| JSON | Swift |
| --- | --- |
| string | \`String\` |
| integer | \`Int\` |
| other number | \`Double\` |
| boolean | \`Bool\` |
| array | \`[T]\` |
| nested object | a named struct, \`RootAddress\` |
| null in some items, or key missing from some items | \`T?\` |
| only null, mixed types, or the items of an empty array | \`JSONValue\` |

- Every struct conforms to \`Codable\` and has \`let\` properties in camelCase. Nested structs are listed before the struct that uses them.
- \`CodingKeys\` is added only to a struct in which some key differs from its property name, as \`user_name\` differs from \`userName\`. It then lists every property, because Swift treats the enum as the complete list of coded keys.
- Property names that are Swift keywords, such as \`class\` and \`init\`, are written in backticks. A key that starts with a digit gets an underscore in front.
- Where the sample gives no single type, the property is typed \`JSONValue\`, and a small \`enum JSONValue: Codable\` that can hold any JSON value is added at the end of the output.
- It does not use \`Date\`: date strings stay \`String\`, because decoding a date depends on the decoder's \`dateDecodingStrategy\`. It does not generate classes, \`var\` properties or hand-written decoding for your own structs.

## Example

\`\`\`json
{ "id": 1, "user_name": "Ada", "tags": ["admin"] }
\`\`\`

\`\`\`swift
struct Root: Codable {
    let id: Int
    let userName: String
    let tags: [String]

    enum CodingKeys: String, CodingKey {
        case id
        case userName = "user_name"
        case tags
    }
}
\`\`\`

## Privacy

Inference runs in the page. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'What is Codable in Swift?',
        a: 'Codable is a type alias for Encodable and Decodable. A struct whose properties are all Codable gets its encoding and decoding code from the compiler, so JSONDecoder().decode(Root.self, from: data) works without hand-written parsing.',
      },
      {
        q: 'When do I need CodingKeys?',
        a: 'When a JSON key is not the property name you want, for example user_name for userName. Declare enum CodingKeys: String, CodingKey with one case per property and give each renamed case the JSON key as its raw value.',
      },
      {
        q: 'How do I decode snake_case JSON without CodingKeys?',
        a: 'Set decoder.keyDecodingStrategy = .convertFromSnakeCase on the JSONDecoder, which maps user_name to userName for every type it decodes. Remove the generated CodingKeys in that case, because the two do not combine.',
      },
      {
        q: 'What happens to an optional property when the JSON key is missing?',
        a: 'A property declared T? decodes to nil both when the key is absent and when its value is null. A non-optional property makes decoding throw keyNotFound or valueNotFound instead.',
      },
    ],
  },
  jsonPhp: {
    title: 'JSON to PHP Class',
    seo: 'JSON to PHP Class Generator (PHP 8) | XUtil',
    body: `Generate PHP 8 classes from a JSON sample, with typed constructor-promoted properties, nullable types and array element types in docblocks.

## How to use

1. Paste JSON, or load a \`.json\` file (up to 5 MB). The root must be an object or an array of objects.
2. Optionally change the root class name (default \`Root\`). It must start with a letter or underscore and contain only letters, digits and underscores.
3. The PHP code updates as you type. Copy it, or Download it as a \`.php\` file. The output needs PHP 8.0 or later.

## What it does

| JSON | PHP |
| --- | --- |
| string | \`string\` |
| integer | \`int\` |
| other number | \`float\` |
| boolean | \`bool\` |
| array | \`array\`, with \`@param list<T>\` in the docblock |
| nested object | a named class, \`RootAddress\` |
| null in some items | \`?T\` |
| key missing from some items | \`?T\` with a default of \`null\` |
| mixed types | a union type |
| only null, or the items of an empty array | \`mixed\` |

- Each class has one constructor whose parameters are promoted to \`public\` properties. The file starts with \`declare(strict_types=1)\`, and nested classes are listed before the class that uses them.
- A property keeps the JSON key as its name when PHP allows it, so \`user_name\` stays \`$user_name\`. Otherwise it is renamed in camelCase (\`first-name\` becomes \`$firstName\`, \`2fa\` becomes \`$_2fa\`) and the docblock records the original key.
- Values of several types get a union such as \`int|string\`, or \`int|string|null\` when null also appears.
- Parameters with a default are moved to the end of the constructor, because PHP deprecates a required parameter after an optional one.
- It does not generate \`fromArray\` or \`jsonSerialize\` methods, getters and setters, \`readonly\` properties, enums, namespaces or date objects: date strings stay \`string\`.

## Example

\`\`\`json
{ "id": 1, "user_name": "Ada", "tags": ["admin"] }
\`\`\`

\`\`\`php
<?php

declare(strict_types=1);

class Root
{
    /**
     * @param list<string> $tags
     */
    public function __construct(
        public int $id,
        public string $user_name,
        public array $tags,
    ) {
    }
}
\`\`\`

## Privacy

Inference runs in the page. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'What is constructor property promotion in PHP?',
        a: 'Since PHP 8.0 a constructor parameter written with a visibility keyword, such as public int $id, declares the property and assigns it in one step. It replaces the separate property declaration and the $this->id = $id line.',
      },
      {
        q: 'How do I turn json_decode output into a typed object?',
        a: "json_decode($json, true) returns nested arrays, not instances of your classes. Pass the values to the constructor yourself, for example new Root(id: $data['id'], user_name: $data['user_name'], tags: $data['tags']), or use a mapping library such as Symfony Serializer or Valinor.",
      },
      {
        q: 'How do I type an array of objects in PHP?',
        a: 'The type system of PHP only has array, with no element type. Document the elements in a docblock, such as @param list<Item> $items, which PHPStan, Psalm and PhpStorm read and check.',
      },
      {
        q: 'What is the difference between ?string and string|null in PHP?',
        a: 'None in meaning: ?string is shorthand for string|null. The shorthand only works for a single type, so a union with null has to be written out, as in int|string|null.',
      },
    ],
  },
  tomlJson: {
    title: 'TOML ⇄ JSON',
    seo: 'TOML to JSON Converter, and JSON to TOML | XUtil',
    body: `Convert TOML to JSON or JSON to TOML in the browser, with tables, arrays of tables and dates handled and the direction detected as you type.

## How to use

1. Paste TOML or JSON, or load a \`.toml\` or \`.json\` file (up to 5 MB) with the file picker or by dropping it on the page.
2. Input that starts with \`{\` is read as JSON and converted to TOML; anything else is read as TOML. Use the Auto / TOML → JSON / JSON → TOML switch to force a direction.
3. For JSON → TOML, tick "write ISO date strings as TOML dates" if strings such as \`2024-01-31\` should become TOML dates instead of quoted strings.
4. The output updates as you type. Copy it, or Download it as \`.json\` or \`.toml\` named after the loaded file.

## What it does

- Parsing and writing are done by smol-toml, which implements TOML 1.1.
- TOML → JSON: tables and inline tables become objects, and arrays of tables (\`[[name]]\`) become arrays of objects. The output is indented with two spaces.
- TOML dates become JSON strings. An offset date-time keeps its offset (\`1979-05-27T07:32:00.000-08:00\`), a local date stays \`1979-05-27\` and a local time becomes \`07:32:00.000\`. Times are written to the millisecond; finer fractions are dropped.
- JSON → TOML: nested objects become \`[table]\` sections, arrays of objects become \`[[arrays of tables]]\`, and other arrays are written inline. The plain values of a table are written before its sub-tables, so key order can change.
- With the date option on, a string is written as a TOML date only if it is a complete, real date, date-time or time; \`2023-02-29\` and \`1.2.3\` stay strings.
- TOML has no null. JSON that contains null is not converted; the error says where the nulls are.
- JSON has no \`inf\` or \`nan\`, so TOML that contains them is refused in the same way. A TOML integer beyond 2^53 is refused with its position rather than rounded.
- The JSON root must be an object, because a TOML document is a table.
- A TOML syntax error names the line and column.
- Comments are not carried into JSON, and a trip through JSON does not bring back comments, inline-table style or the original layout.

## Example

\`\`\`
title = "xutil"

[owner]
name = "Ada"
joined = 2024-01-31
→
{
  "title": "xutil",
  "owner": {
    "name": "Ada",
    "joined": "2024-01-31"
  }
}
\`\`\`

## Privacy

Conversion runs in the page. A dropped file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'Does TOML support null?',
        a: 'No. TOML has no null value, so a key is either present with a value or absent. When converting from JSON, remove the keys whose value is null or replace the null with a placeholder your program understands, such as an empty string.',
      },
      {
        q: 'What is the difference between a table and an inline table in TOML?',
        a: 'They hold the same data. A table is a [name] header followed by key = value lines; an inline table writes the pairs inside braces, as in point = { x = 1, y = 2 }. Both become the same JSON object.',
      },
      {
        q: 'How are arrays of objects written in TOML?',
        a: 'As an array of tables: each object gets its own [[name]] header followed by its keys. Two [[fruit]] sections become a JSON array named fruit that holds two objects.',
      },
      {
        q: 'How does TOML represent dates?',
        a: 'Dates are a native type written without quotes: an offset date-time such as 1979-05-27T07:32:00Z, a local date-time, a local date or a local time. JSON has no date type, so they become strings there.',
      },
    ],
  },
  envJson: {
    title: '.env ⇄ JSON',
    seo: '.env to JSON Converter, and JSON to .env | XUtil',
    body: `Convert a .env file to JSON or JSON to .env in the browser, with quotes, comments, multi-line values and duplicate keys handled as you type.

## How to use

1. Paste the contents of a \`.env\` file or a JSON object, or load a file (up to 5 MB).
2. Input that starts with \`{\` is read as JSON and converted to .env; anything else is read as .env. Use the Auto / .env → JSON / JSON → .env switch to force a direction.
3. The output updates as you type. Copy it, or Download it as a \`.json\` or \`.env\` file.

## What it does

From .env to JSON:

- Each \`NAME=value\` line becomes a key with a string value. Values are never turned into numbers or booleans, so \`PORT=8080\` gives \`"8080"\`.
- Blank lines and lines that start with \`#\` are skipped, a leading \`export\` is ignored, and spaces around \`=\` are allowed. Names may contain letters, digits, \`_\`, \`.\` and \`-\`.
- An unquoted value is trimmed, and a \`#\` that follows a space starts a comment, so \`KEY=a#b\` keeps \`a#b\`. \`NAME=\` gives an empty string.
- A single-quoted value is taken literally. A double-quoted value has \`\\n\`, \`\\r\`, \`\\t\`, \`\\"\` and \`\\\\\` expanded. Both may run over several lines.
- When a name appears more than once the last value is used, and a note under the output names it.
- A line without \`=\`, an unclosed quote and text after a closing quote are reported with the line number.

From JSON to .env:

- The root must be an object. Nested keys are joined with \`_\` and array items take their index: \`{"db": {"host": "x"}}\` becomes \`db_host=x\` and \`{"tags": ["a"]}\` becomes \`tags_0=a\`. Names are not changed to upper case.
- A value is written bare when it holds only letters, digits and \`_ @ % + = : , . / -\`. Otherwise it goes in single quotes, or in double quotes with escapes when it contains a single quote, a line break or a tab.
- null becomes an empty value, and an empty object or array is written as \`{}\` or \`[]\`.
- Two values that flatten to the same name, and names with other characters such as spaces, are reported as errors.

It does not expand variables: \`\${VAR}\` and \`$VAR\` are left as written. Backticks are not treated as quotes, and comments are not carried into JSON.

## Example

\`\`\`
# database
DB_HOST=localhost
DB_PASS="s3cret#1"
export DEBUG=true
→
{
  "DB_HOST": "localhost",
  "DB_PASS": "s3cret#1",
  "DEBUG": "true"
}
\`\`\`

## Privacy

A .env file usually holds secrets, so it matters that conversion runs in the page: a dropped file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'Do values in a .env file need quotes?',
        a: 'A value without spaces or special characters can be written bare. Quote it when it has spaces at either end, a space followed by #, or a line break. Single quotes keep every character as written, which suits passwords that contain symbols.',
      },
      {
        q: 'How do I put a multi-line value in a .env file?',
        a: 'Wrap it in double quotes and either write each line break as \\n or break the lines inside the quotes. This converter reads both forms and writes \\n.',
      },
      {
        q: 'Are .env values strings, or can they be numbers and booleans?',
        a: 'They are always strings. Environment variables carry text only, so PORT=8080 and DEBUG=true reach the program as "8080" and "true" and the program has to convert them. The JSON produced here keeps them as strings for that reason.',
      },
      {
        q: 'What happens when a key appears twice in a .env file?',
        a: 'Within one file, common loaders such as dotenv for Node.js and python-dotenv use the last value, and so does this converter. The earlier line has no effect, so the note that names the repeated key is a prompt to delete it.',
      },
    ],
  },
  jsonSchemaGenerator: {
    title: 'JSON Schema Generator',
    seo: 'JSON Schema Generator from a JSON Sample | XUtil',
    body: `Generate a JSON Schema (draft 2020-12) from a JSON sample, with types, required properties, array items and date formats inferred as you type.

## How to use

1. Paste a JSON sample, or load a \`.json\` file (up to 5 MB). Any JSON value is accepted; an object or an array of objects gives the most useful schema.
2. Choose which properties are required. "Keys in every object" requires a key only when every object in the same position has it; "all keys" requires every key that was seen.
3. Tick "additionalProperties: false" to make every object reject keys that the sample does not have.
4. The schema updates as you type. Copy it, or Download it as a \`.schema.json\` file.

## What it does

| JSON | Schema |
| --- | --- |
| string | \`"type": "string"\` |
| \`YYYY-MM-DD\` string | also \`"format": "date"\` |
| date-time string with seconds and a zone, such as \`2024-01-31T10:00:00Z\` | also \`"format": "date-time"\` |
| integer | \`"type": "integer"\` |
| other number | \`"type": "number"\` |
| boolean | \`"type": "boolean"\` |
| null | \`"type": "null"\` |
| object | \`"type": "object"\` with \`properties\` and \`required\` |
| array | \`"type": "array"\` with \`items\` |

- All elements of an array are merged into one \`items\` schema, and the objects among them are merged key by key, so a list of records gives one record schema. An empty array gets no \`items\`.
- When one position holds several types, \`type\` is a list: \`["string", "null"]\` for a string that is sometimes null, \`["integer", "string"]\` for a mixed array. Integers mixed with other numbers are \`number\`.
- \`format\` is added only when every string in that position is a valid date or date-time, so \`2024-02-30\` is not labelled a date.
- The schema declares the 2020-12 draft in \`$schema\`. In "keys in every object" mode the sample always validates against its own schema.
- It does not infer \`enum\`, \`pattern\`, \`minimum\`, \`maxLength\`, \`$ref\` and \`$defs\`, tuples, titles or descriptions, and it detects no formats other than the two above. A schema made from one sample describes that sample, so review it before using it as a contract.

## Example

\`\`\`json
{ "id": 1, "joined": "2024-01-31" }
\`\`\`

\`\`\`json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "id": {
      "type": "integer"
    },
    "joined": {
      "type": "string",
      "format": "date"
    }
  },
  "required": [
    "id",
    "joined"
  ]
}
\`\`\`

## Privacy

Inference runs in the page. A dropped file is read locally, no request is made, and nothing is stored.`,
    faq: [
      {
        q: 'What is JSON Schema used for?',
        a: 'It describes the shape of JSON data: which properties exist, their types and which are required. Validators use it to check API requests, configuration files and form data, and editors use it for autocompletion.',
      },
      {
        q: 'How do I make a property nullable in JSON Schema?',
        a: 'List null as one of its types: "type": ["string", "null"]. The nullable keyword belongs to OpenAPI 3.0, not to JSON Schema, and standard validators ignore it.',
      },
      {
        q: 'What does additionalProperties: false do?',
        a: 'It makes an object invalid when it has a property that is not listed under properties or matched by patternProperties. Without it, JSON Schema allows extra properties.',
      },
      {
        q: 'How do I mark a property as required in JSON Schema?',
        a: 'Add its name to the required array of the object schema, next to properties. A property that is listed under properties but not in required may be left out, though when present it must still match its schema.',
      },
    ],
  },
  jsonSchemaValidator: {
    title: 'JSON Schema Validator',
    seo: 'JSON Schema Validator Online | XUtil',
    body: `Validate a JSON document against a JSON Schema in the browser and list every error with its path, the failing keyword and a message.

## How to use

1. Paste or load the schema on the left and the document on the right (\`.json\` files, up to 5 MB each). Each side reports its own JSON syntax error until it parses.
2. The result appears as you type: "Valid", or a table of errors with the draft that was used.
3. Each row gives the path to the failing value as a JSON Pointer (\`/items/0/name\`, or \`(root)\` for the document itself), the schema keyword that failed and the validator's message.
4. Copy the errors, or Download them as a tab-separated file.

## What it does

- Validation is done by @cfworker/json-schema, which supports drafts 4, 7, 2019-09 and 2020-12. The draft is taken from the schema's \`$schema\`. A draft-06 schema is checked as draft 7, and a schema with no \`$schema\`, or one that is not recognised, as 2020-12.
- Every error is collected, not only the first. A failure deep in the document also appears on each enclosing \`properties\` or \`items\` keyword, and \`anyOf\` and \`oneOf\` list the errors of each branch.
- \`format\` is checked for date, time, date-time, duration, uri, uri-reference, uri-template, url, email, hostname, ipv4, ipv6, regex, uuid, json-pointer, json-pointer-uri-fragment and relative-json-pointer. Other formats are ignored.
- A \`$ref\` to a definition inside the same schema, such as \`#/$defs/address\`, is followed.
- It does not fetch anything: a \`$ref\` to another file or URL is reported as unresolved.
- It does not check the schema against its meta-schema, so a misspelt keyword is ignored without a warning.
- Numbers are read as JavaScript numbers, so an integer above 2^53 is rounded before it is checked.
- The table shows the first 500 errors; Copy and Download include all of them.

## Example

\`\`\`
Schema
{ "type": "object", "properties": { "id": { "type": "integer" } }, "required": ["id"] }

Document
{ "id": "42" }

Errors
(root)  properties  Property "id" does not match schema.
/id     type        Instance type "string" is invalid. Expected "integer".
\`\`\`

## Privacy

Validation runs in the page. Dropped files are read locally, no request is made, not even for a remote \`$ref\`, and nothing is stored.`,
    faq: [
      {
        q: 'Which JSON Schema draft should I use?',
        a: 'Use 2020-12 for new schemas unless a tool you depend on needs an older draft; OpenAPI 3.1, for example, is built on 2020-12. Declare the draft with $schema so that every validator reads the keywords the same way.',
      },
      {
        q: 'What does $schema do in a JSON Schema?',
        a: 'It names the draft the schema is written for, for example https://json-schema.org/draft/2020-12/schema. Validators use it to decide how to read keywords whose meaning changed between drafts, such as items and exclusiveMinimum.',
      },
      {
        q: 'Why does my JSON pass validation when it has extra properties?',
        a: 'JSON Schema allows properties that the schema does not mention. Add "additionalProperties": false to the object schema to reject them.',
      },
      {
        q: 'Is format validated in JSON Schema?',
        a: 'It depends on the validator: since draft 2019-09 the specification treats format as an annotation unless assertion is switched on. This tool does check the formats it knows, such as date-time, email and uuid, and ignores the rest.',
      },
    ],
  },
};
