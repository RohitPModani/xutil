import type { ComponentType } from 'react';

/**
 * The one registry every surface reads from: the sidebar, the index, the
 * command palette, the router, the tool-page header and the usage tracker.
 *
 * `in` / `out` form the tool's signature (`jwt → header · payload`), which
 * says what a tool does faster than its name can. Generators have no `in`.
 */
export type CategoryId = 'json' | 'encode' | 'crypto' | 'time' | 'code' | 'text' | 'units' | 'image' | 'reference' | 'fun';

export interface Category {
  id: CategoryId;
  /** URL of the category page: `/unit-converters`. */
  slug: string;
  /** Short label for the sidebar and chips. Page copy is in seo/categories.ts, keyed by slug. */
  title: string;
}

export interface Tool {
  /** Stable internal key (usage tracker, ToolPage). Also the pre-slug URL, which redirects. */
  id: string;
  /** The public URL: `/jwt-decoder`. */
  slug: string;
  name: string;
  category: CategoryId;
  in?: string;
  out: string;
  dir?: 'to' | 'both';
  blurb: string;
  keywords?: string;
  /** Key into `seoDescriptions`. */
  seo: string;
  load: () => Promise<{ default: ComponentType }>;
}

export const categories: Category[] = [
  { id: 'json', slug: 'json-tools', title: 'JSON & data' },
  { id: 'encode', slug: 'encode-decode-tools', title: 'Encode & decode' },
  { id: 'crypto', slug: 'security-tools', title: 'Security & IDs' },
  { id: 'time', slug: 'date-time-tools', title: 'Date & time' },
  { id: 'code', slug: 'code-tools', title: 'Code' },
  { id: 'text', slug: 'text-tools', title: 'Text' },
  { id: 'units', slug: 'unit-converters', title: 'Units & measures' },
  { id: 'image', slug: 'image-tools', title: 'Images & colour' },
  { id: 'reference', slug: 'network-reference-tools', title: 'Network & reference' },
  { id: 'fun', slug: 'word-tools', title: 'Word play' },
];

export const tools: Tool[] = [
  // JSON & data
  { id: 'json_validator', slug: 'json-formatter', name: 'JSON Formatter & Validator', category: 'json', in: 'json', out: 'formatted · errors', blurb: 'Validate, pretty-print or minify JSON.', keywords: 'prettify beautify lint', seo: 'jsonValidator', load: () => import('../pages/Text-Utilities/JSONValidator') },
  { id: 'json_diff', slug: 'json-diff', name: 'JSON Diff', category: 'json', in: 'two json', out: 'diff', blurb: 'Compare two JSON documents, ignoring key order and formatting.', keywords: 'compare json', seo: 'jsonDiff', load: () => import('../pages/Text-Utilities/JsonDiff') },
  { id: 'json_path', slug: 'jsonpath-tester', name: 'JSONPath Tester', category: 'json', in: 'json · path', out: 'matches', blurb: 'Query JSON with a JSONPath expression.', keywords: 'query jq jsonpath', seo: 'jsonPath', load: () => import('../pages/Text-Utilities/JsonPath') },
  { id: 'xml_json', slug: 'xml-to-json', name: 'XML to JSON Converter', category: 'json', in: 'xml', out: 'json', dir: 'both', blurb: 'Convert between XML and JSON, from text or a file.', seo: 'xmlJson', load: () => import('../pages/Converters/XmlJsonConverter') },
  { id: 'yaml_json', slug: 'yaml-to-json', name: 'YAML to JSON Converter', category: 'json', in: 'yaml', out: 'json', dir: 'both', blurb: 'Convert between YAML and JSON, from text or a file.', seo: 'yamlJson', load: () => import('../pages/Converters/YamlJsonConverter') },
  { id: 'csv_json', slug: 'csv-to-json', name: 'CSV to JSON Converter', category: 'json', in: 'csv', out: 'json', dir: 'both', blurb: 'Convert between CSV and JSON, from text or a file.', seo: 'csvJson', load: () => import('../pages/Converters/CsvJsonConverter') },
  { id: 'json_ts', slug: 'json-to-typescript', name: 'JSON to TypeScript', category: 'json', in: 'json', out: 'interface', blurb: 'Infer TypeScript interfaces from a JSON sample.', keywords: 'types typescript', seo: 'jsonToTs', load: () => import('../pages/Converters/JsonTypescriptConverter') },
  { id: 'json_python', slug: 'json-to-python', name: 'JSON to Python Dataclass', category: 'json', in: 'json', out: 'dataclass', blurb: 'Infer Python dataclasses from a JSON sample.', keywords: 'python types', seo: 'jsonToPython', load: () => import('../pages/Converters/JsonPythonConverter') },
  { id: 'json_pydantic', slug: 'json-to-pydantic', name: 'JSON to Pydantic Model', category: 'json', in: 'json', out: 'basemodel', blurb: 'Infer Pydantic models from a JSON sample.', keywords: 'python pydantic', seo: 'jsonToPydantic', load: () => import('../pages/Converters/JsonPydanticConverter') },
  { id: 'json_go', slug: 'json-to-go', name: 'JSON to Go Struct', category: 'json', in: 'json', out: 'struct', blurb: 'Infer Go structs with json tags from a JSON sample.', keywords: 'golang types', seo: 'jsonToGo', load: () => import('../pages/Converters/JsonGoConverter') },
  { id: 'json_rust', slug: 'json-to-rust', name: 'JSON to Rust Struct', category: 'json', in: 'json', out: 'struct', blurb: 'Infer Rust structs with serde derives from a JSON sample.', keywords: 'serde types', seo: 'jsonToRust', load: () => import('../pages/Converters/JsonRustConverter') },
  { id: 'json_kotlin', slug: 'json-to-kotlin', name: 'JSON to Kotlin', category: 'json', in: 'json', out: 'data class', blurb: 'Infer Kotlin data classes from a JSON sample.', keywords: 'android types', seo: 'jsonToKotlin', load: () => import('../pages/Converters/JsonKotlinConverter') },
  { id: 'json_csharp', slug: 'json-to-csharp', name: 'JSON to C# Class', category: 'json', in: 'json', out: 'class', blurb: 'Infer C# classes from a JSON sample.', keywords: 'dotnet csharp types', seo: 'jsonToCsharp', load: () => import('../pages/Converters/JsonCsharpConverter') },

  // Encode & decode
  { id: 'base', slug: 'base64', name: 'Base64 Encoder / Decoder', category: 'encode', in: 'text', out: 'base64 · 32 · 58', dir: 'both', blurb: 'Base64, Base32 and Base58 in both directions.', keywords: 'base64 base32 base58 encode decode', seo: 'baseEncoder', load: () => import('../pages/Encode-Decode/BaseEncoderDecoder') },
  { id: 'jwt', slug: 'jwt-decoder', name: 'JWT Decoder', category: 'encode', in: 'jwt', out: 'header · payload', blurb: 'Read a token’s header and payload without sending it anywhere.', keywords: 'json web token claims', seo: 'jwtDecoder', load: () => import('../pages/Encode-Decode/JWTDecoder') },
  { id: 'eurl', slug: 'url-encoder', name: 'URL Encoder / Decoder', category: 'encode', in: 'text', out: 'percent-encoded', dir: 'both', blurb: 'Percent-encode text for URLs, or decode it back.', keywords: 'urlencode escape', seo: 'urlEncoder', load: () => import('../pages/Encode-Decode/URLEncoderDecoder') },
  { id: 'url_parser', slug: 'url-parser', name: 'URL Parser', category: 'encode', in: 'url', out: 'host · path · query', blurb: 'Break a URL into host, path, query and fragment.', keywords: 'query string params', seo: 'urlParser', load: () => import('../pages/Text-Utilities/URLParser') },
  { id: 'html', slug: 'html-entities', name: 'HTML Entities', category: 'encode', in: 'text', out: 'entities', dir: 'both', blurb: 'Escape &, < and > for HTML, or unescape them.', keywords: 'escape unescape', seo: 'htmlEntities', load: () => import('../pages/Encode-Decode/HTMLEntities') },
  { id: 'base64_image', slug: 'image-to-base64', name: 'Base64 Image Encoder', category: 'encode', in: 'image', out: 'data url', dir: 'both', blurb: 'Image to a Base64 data URL for CSS or HTML, or decode one back.', keywords: 'data uri img css base64', seo: 'base64Image', load: () => import('../pages/Encode-Decode/Base64Image') },
  { id: 'text_base', slug: 'text-to-binary', name: 'Text to Binary / Hex Converter', category: 'encode', in: 'text', out: 'bin · hex · dec', dir: 'both', blurb: 'Text to binary, hex, octal or decimal, and back.', keywords: 'ascii bytes', seo: 'textBase', load: () => import('../pages/Converters/TextBaseConverter') },
  { id: 'base_number', slug: 'number-base-converter', name: 'Base Number Converter', category: 'encode', in: 'number', out: 'base 2–36', dir: 'both', blurb: 'Binary, octal, decimal, hex and any base up to 36.', keywords: 'binary hex octal radix', seo: 'baseNumber', load: () => import('../pages/Converters/BaseNumberConverter') },
  { id: 'morse', slug: 'morse-code-translator', name: 'Morse Code Translator', category: 'encode', in: 'text', out: 'morse', dir: 'both', blurb: 'Text to dots and dashes, and back.', keywords: 'dots dashes', seo: 'morseCode', load: () => import('../pages/Encode-Decode/MorseCodeTranslator') },
  { id: 'cipher', slug: 'caesar-cipher', name: 'ROT13 / Caesar Cipher', category: 'encode', in: 'text', out: 'rot13 · caesar', dir: 'both', blurb: 'Shift letters by any amount, or ROT13 in one click.', keywords: 'rotate shift encrypt', seo: 'cipherEncoder', load: () => import('../pages/Encode-Decode/CipherEncoderDecoder') },

  // Security & IDs
  { id: 'password', slug: 'password-generator', name: 'Password Generator', category: 'crypto', out: 'password', blurb: 'Random passwords with length and character-set controls.', keywords: 'random secure', seo: 'passwordGenerator', load: () => import('../pages/Encode-Decode/PasswordGenerator') },
  { id: 'hash', slug: 'hash-generator', name: 'Hash Generator', category: 'crypto', in: 'text · file', out: 'md5 · sha256 · hmac', blurb: 'MD5, SHA-1, SHA-256, SHA-384, SHA-512 and HMAC for text or a file.', keywords: 'checksum digest sha md5 hmac', seo: 'hashGenerator', load: () => import('../pages/Encode-Decode/HashGenerator') },
  { id: 'bcrypt', slug: 'bcrypt-generator', name: 'Bcrypt Generator', category: 'crypto', in: 'password', out: 'bcrypt hash', dir: 'both', blurb: 'Hash a password with bcrypt, or check one against a hash.', keywords: 'password hash salt rounds verify', seo: 'bcryptGenerator', load: () => import('../pages/Encode-Decode/BcryptGenerator') },
  { id: 'aes', slug: 'aes-encryption', name: 'AES Encrypt / Decrypt', category: 'crypto', in: 'text', out: 'aes-gcm', dir: 'both', blurb: 'Encrypt text with a passphrase using AES-256-GCM, or decrypt it.', keywords: 'encryption cipher password', seo: 'aesEncrypt', load: () => import('../pages/Encode-Decode/AesEncryptDecrypt') },
  { id: 'guid', slug: 'uuid-generator', name: 'UUID / GUID Generator', category: 'crypto', out: 'uuid v4 · v7', blurb: 'One or many UUIDs, version 4 or 7.', keywords: 'uuid unique id', seo: 'guidGenerator', load: () => import('../pages/Encode-Decode/GuidGenerator') },
  { id: 'ulid', slug: 'ulid-generator', name: 'ULID Generator', category: 'crypto', out: 'ulid', blurb: 'Sortable 26-character IDs with a time prefix.', keywords: 'unique id sortable', seo: 'ulidGenerator', load: () => import('../pages/Encode-Decode/ULIDGenerator') },
  { id: 'random_number', slug: 'random-number-generator', name: 'Random Number Generator', category: 'crypto', out: 'random numbers', blurb: 'Random integers in a range, one or many, with or without repeats.', keywords: 'dice pick lottery rng', seo: 'randomNumber', load: () => import('../pages/Encode-Decode/RandomNumberGenerator') },

  // Date & time
  { id: 'unix_utc', slug: 'unix-timestamp-converter', name: 'Unix Timestamp Converter', category: 'time', in: 'epoch', out: 'utc', dir: 'both', blurb: 'Epoch seconds or milliseconds to a readable date, and back.', keywords: 'timestamp epoch date', seo: 'unixUtc', load: () => import('../pages/Converters/UnixUTCTimeConverter') },
  { id: 'epoch', slug: 'current-unix-timestamp', name: 'Epoch Clock', category: 'time', out: 'current unix time', blurb: 'The current Unix timestamp, live, in seconds and milliseconds.', keywords: 'unix timestamp now current time', seo: 'epochClock', load: () => import('../pages/Converters/EpochClock') },
  { id: 'timezone', slug: 'timezone-converter', name: 'Timezone Converter', category: 'time', in: 'time', out: 'any zone', blurb: 'Convert a time between cities, with DST handled.', keywords: 'time zone clock meeting', seo: 'timezone', load: () => import('../pages/Converters/TimezoneConverter') },
  { id: 'date_difference', slug: 'days-between-dates', name: 'Days Between Dates', category: 'time', in: 'two dates', out: 'days · weeks · months', blurb: 'The exact time between two dates, in days, weeks, months and years.', keywords: 'date difference duration calculator', seo: 'dateDifference', load: () => import('../pages/Converters/DateDifference') },
  { id: 'age', slug: 'age-calculator', name: 'Age Calculator', category: 'time', in: 'birth date', out: 'age', blurb: 'Exact age in years, months and days, and the next birthday.', keywords: 'birthday how old', seo: 'ageCalculator', load: () => import('../pages/Converters/AgeCalculator') },
  { id: 'cron', slug: 'cron-expression-generator', name: 'Cron Expression Generator', category: 'time', in: 'english', out: 'cron', blurb: 'Describe a schedule in words and get the cron expression.', keywords: 'schedule crontab', seo: 'cronConverter', load: () => import('../pages/Converters/CronConverter') },
  { id: 'cron_parser', slug: 'cron-parser', name: 'Cron Expression Parser', category: 'time', in: 'cron', out: 'english · next runs', blurb: 'Explain a cron expression in words and list its next run times.', keywords: 'crontab schedule explain', seo: 'cronParser', load: () => import('../pages/Converters/CronParser') },

  // Code
  { id: 'sql_formatter', slug: 'sql-formatter', name: 'SQL Formatter', category: 'code', in: 'sql', out: 'formatted sql', blurb: 'Format and indent SQL for any dialect.', keywords: 'beautify prettify mysql postgres', seo: 'sqlFormatter', load: () => import('../pages/Text-Utilities/SqlFormatter') },
  { id: 'js_formatter', slug: 'javascript-beautifier', name: 'JavaScript Beautifier', category: 'code', in: 'js · json', out: 'formatted js', blurb: 'Format minified or messy JavaScript into readable code.', keywords: 'beautify prettify unminify', seo: 'jsFormatter', load: () => import('../pages/Text-Utilities/JsFormatter') },
  { id: 'html_formatter', slug: 'html-formatter', name: 'HTML Formatter', category: 'code', in: 'html', out: 'formatted html', blurb: 'Indent and tidy HTML, or strip it down to one line.', keywords: 'beautify prettify minify', seo: 'htmlFormatter', load: () => import('../pages/Text-Utilities/HtmlFormatter') },
  { id: 'xml_formatter', slug: 'xml-formatter', name: 'XML Formatter', category: 'code', in: 'xml', out: 'formatted · minified', blurb: 'Pretty-print or minify XML, with error positions.', keywords: 'beautify prettify validate', seo: 'xmlFormatter', load: () => import('../pages/Text-Utilities/XmlFormatter') },
  { id: 'css_minifier', slug: 'css-minifier', name: 'CSS Minifier / Beautifier', category: 'code', in: 'css', out: 'minified · formatted', dir: 'both', blurb: 'Minify CSS, or expand it back to readable rules.', keywords: 'compress beautify prettify', seo: 'cssMinifier', load: () => import('../pages/Text-Utilities/CssMinifier') },
  { id: 'html_to_markdown', slug: 'html-to-markdown', name: 'HTML to Markdown', category: 'code', in: 'html', out: 'markdown', blurb: 'Convert HTML to clean Markdown.', keywords: 'md convert', seo: 'htmlToMarkdown', load: () => import('../pages/Text-Utilities/HtmlToMarkdown') },
  { id: 'markdown', slug: 'markdown-preview', name: 'Markdown Previewer', category: 'code', in: 'markdown', out: 'preview', blurb: 'Render Markdown as you type.', keywords: 'md', seo: 'markdownPreviewer', load: () => import('../pages/Text-Utilities/MarkdownPreviewer') },
  { id: 'regex', slug: 'regex-tester', name: 'Regex Tester', category: 'code', in: 'pattern', out: 'matches', blurb: 'Test a pattern against text with live matches.', keywords: 'regular expression', seo: 'regexTester', load: () => import('../pages/Text-Utilities/RegexTester') },
  { id: 'regex_cheatsheet', slug: 'regex-cheatsheet', name: 'Regex Cheatsheet', category: 'code', out: 'syntax reference', blurb: 'Regular-expression syntax with examples.', keywords: 'regular expression reference', seo: 'regexCheatsheet', load: () => import('../pages/Text-Utilities/RegexCheatSheet') },

  // Text
  { id: 'text_compare', slug: 'text-compare', name: 'Text Compare', category: 'text', in: 'two texts', out: 'diff', blurb: 'Diff by line, word or character, unified or side by side.', keywords: 'diff compare patch', seo: 'textCompare', load: () => import('../pages/Text-Utilities/TextCompare') },
  { id: 'text_case', slug: 'case-converter', name: 'Text Case Converter', category: 'text', in: 'text', out: 'camel · snake · kebab', blurb: 'camelCase, snake_case, kebab-case, Title Case and more.', keywords: 'uppercase lowercase', seo: 'textCase', load: () => import('../pages/Text-Utilities/TextCaseConverter') },
  { id: 'string_counter', slug: 'word-counter', name: 'Word and Character Counter', category: 'text', in: 'text', out: 'chars · words · lines', blurb: 'Characters, words, lines and bytes.', keywords: 'count length', seo: 'stringCounter', load: () => import('../pages/Text-Utilities/StringCounter') },
  { id: 'word_frequency_counter', slug: 'word-frequency-counter', name: 'Word Frequency Counter', category: 'text', in: 'text', out: 'word counts', blurb: 'Which words appear most, and how often.', seo: 'wordFrequencyCounter', load: () => import('../pages/Fun-Text-Utilities/WordFrequencyCounter') },
  { id: 'sort_lines', slug: 'sort-lines', name: 'Sort Lines', category: 'text', in: 'lines', out: 'sorted lines', blurb: 'Sort lines alphabetically, numerically, by length or reversed.', keywords: 'alphabetical order reverse shuffle', seo: 'sortLines', load: () => import('../pages/Text-Utilities/SortLines') },
  { id: 'duplicate_line_remover', slug: 'remove-duplicate-lines', name: 'Duplicate Line Remover', category: 'text', in: 'lines', out: 'unique lines', blurb: 'Keep each line once.', keywords: 'dedupe unique', seo: 'duplicateLineRemover', load: () => import('../pages/Text-Utilities/DuplicateLineRemover') },
  { id: 'line_break_whitespace_remover', slug: 'whitespace-remover', name: 'Whitespace Remover', category: 'text', in: 'text', out: 'cleaned', blurb: 'Strip line breaks, extra spaces or both.', keywords: 'trim newline', seo: 'lineBreakWhitespaceRemover', load: () => import('../pages/Text-Utilities/LineBreakWhiteSpaceRemover') },
  { id: 'string_reverser_rotator', slug: 'reverse-string', name: 'String Reverser / Rotator', category: 'text', in: 'text', out: 'reversed · rotated', blurb: 'Reverse a string or rotate it by n characters.', seo: 'stringReverser', load: () => import('../pages/Fun-Text-Utilities/StringReverserRotator') },
  { id: 'slug', slug: 'slug-generator', name: 'Slug Generator', category: 'text', in: 'title', out: 'url-slug', blurb: 'Turn a title into a URL-safe slug.', keywords: 'kebab url', seo: 'slug', load: () => import('../pages/Text-Utilities/SlugGenerator') },
  { id: 'lorem', slug: 'lorem-ipsum-generator', name: 'Lorem Ipsum Generator', category: 'text', out: 'placeholder text', blurb: 'Placeholder paragraphs, sentences or words.', keywords: 'filler dummy', seo: 'loremIpsum', load: () => import('../pages/Text-Utilities/LoremIpsumGenerator') },

  // Units & measures
  { id: 'angle', slug: 'angle-converter', name: 'Angle Converter', category: 'units', in: 'deg', out: 'rad · grad · turn', dir: 'both', blurb: 'Degrees, radians, gradians and turns.', seo: 'angle', load: () => import('../pages/GeneralConverters/AngleConverter') },
  { id: 'area', slug: 'area-converter', name: 'Area Converter', category: 'units', in: 'm²', out: 'ft² · acre · ha', dir: 'both', blurb: 'Square metres, feet, acres and hectares.', seo: 'area', load: () => import('../pages/GeneralConverters/AreaConverter') },
  { id: 'bit_byte', slug: 'bits-to-bytes', name: 'Bits to Bytes Converter', category: 'units', in: 'byte', out: 'kb · mb · gb', dir: 'both', blurb: 'Bits, bytes and every prefix up to petabytes.', keywords: 'storage size', seo: 'bitByte', load: () => import('../pages/GeneralConverters/BitByteConverter') },
  { id: 'energy', slug: 'energy-converter', name: 'Energy Converter', category: 'units', in: 'joule', out: 'cal · kwh · btu', dir: 'both', blurb: 'Joules, calories, kilowatt-hours and BTU.', seo: 'energy', load: () => import('../pages/GeneralConverters/EnergyConverter') },
  { id: 'frequency', slug: 'frequency-converter', name: 'Frequency Converter', category: 'units', in: 'hz', out: 'khz · mhz · rpm', dir: 'both', blurb: 'Hertz, kilohertz, megahertz and RPM.', seo: 'frequency', load: () => import('../pages/GeneralConverters/FrequencyConverter') },
  { id: 'fuel_economy', slug: 'fuel-economy-converter', name: 'Fuel Economy Converter', category: 'units', in: 'mpg', out: 'km/l · l/100km', dir: 'both', blurb: 'Miles per gallon, km per litre and litres per 100 km.', seo: 'fuelEconomy', load: () => import('../pages/GeneralConverters/FuelEconomyConverter') },
  { id: 'length', slug: 'length-converter', name: 'Length Converter', category: 'units', in: 'metre', out: 'ft · mile · inch', dir: 'both', blurb: 'Metres, feet, miles, inches and nautical miles.', keywords: 'distance', seo: 'length', load: () => import('../pages/GeneralConverters/LengthConverter') },
  { id: 'power', slug: 'power-converter', name: 'Power Converter', category: 'units', in: 'watt', out: 'hp · kw', dir: 'both', blurb: 'Watts, kilowatts and horsepower.', seo: 'power', load: () => import('../pages/GeneralConverters/PowerConverter') },
  { id: 'pressure', slug: 'pressure-converter', name: 'Pressure Converter', category: 'units', in: 'pascal', out: 'bar · psi · atm', dir: 'both', blurb: 'Pascals, bar, PSI and atmospheres.', seo: 'pressure', load: () => import('../pages/GeneralConverters/PressureConverter') },
  { id: 'speed', slug: 'speed-converter', name: 'Speed Converter', category: 'units', in: 'km/h', out: 'mph · knot · m/s', dir: 'both', blurb: 'km/h, mph, knots and metres per second.', seo: 'speed', load: () => import('../pages/GeneralConverters/SpeedConverter') },
  { id: 'temperature', slug: 'temperature-converter', name: 'Temperature Converter', category: 'units', in: '°c', out: '°f · k', dir: 'both', blurb: 'Celsius, Fahrenheit and Kelvin.', seo: 'temperature', load: () => import('../pages/GeneralConverters/TemperatureConverter') },
  { id: 'time', slug: 'time-unit-converter', name: 'Time Unit Converter', category: 'units', in: 'second', out: 'min · hr · day', dir: 'both', blurb: 'Seconds, minutes, hours, days and beyond.', keywords: 'duration', seo: 'timeUnit', load: () => import('../pages/GeneralConverters/TimeUnitConverter') },
  { id: 'volume', slug: 'volume-converter', name: 'Volume Converter', category: 'units', in: 'litre', out: 'gal · pint · m³', dir: 'both', blurb: 'Litres, gallons, pints and cubic metres.', seo: 'volume', load: () => import('../pages/GeneralConverters/VolumeConverter') },
  { id: 'weight', slug: 'weight-converter', name: 'Weight Converter', category: 'units', in: 'kg', out: 'lb · oz · stone', dir: 'both', blurb: 'Kilograms, pounds, ounces and stone.', keywords: 'mass', seo: 'weight', load: () => import('../pages/GeneralConverters/WeightConverter') },

  // Images & colour
  { id: 'qr_code', slug: 'qr-code-generator', name: 'QR Code Generator', category: 'image', in: 'text · url', out: 'qr png', blurb: 'QR codes for text, links, Wi-Fi and contacts.', keywords: 'wifi vcard', seo: 'qrCodeGenerator', load: () => import('../pages/Image-Tools/QRCodeGenerator') },
  { id: 'barcode_generator', slug: 'barcode-generator', name: 'Barcode Generator', category: 'image', in: 'digits', out: 'barcode svg', blurb: 'EAN, UPC, Code 128 and more as SVG or PNG.', keywords: 'ean upc code128', seo: 'barcodeGenerator', load: () => import('../pages/Image-Tools/BarCodeGenerator') },
  { id: 'barcode_reader', slug: 'barcode-reader', name: 'Barcode / QR Reader', category: 'image', in: 'image', out: 'decoded value', blurb: 'Decode a barcode or QR code from an image.', keywords: 'scan', seo: 'barcodeReader', load: () => import('../pages/Image-Tools/BarcodeReader') },
  { id: 'color_picker', slug: 'color-picker', name: 'Color Picker', category: 'image', in: 'colour', out: 'hex · rgb · hsl', blurb: 'Pick a colour and copy it in every format.', keywords: 'hex rgb hsl color', seo: 'colorPicker', load: () => import('../pages/Image-Tools/ColorPicker') },
  { id: 'image_converter', slug: 'image-converter', name: 'Image Converter', category: 'image', in: 'image', out: 'png · jpg · webp', blurb: 'Convert between PNG, JPEG and WebP, and resize on the way.', keywords: 'png to jpg webp to png convert resize', seo: 'imageConverter', load: () => import('../pages/Image-Tools/ImageConverter') },
  { id: 'contrast_checker', slug: 'contrast-checker', name: 'Contrast Checker', category: 'image', in: 'two colours', out: 'ratio · wcag', blurb: 'Contrast ratio of text on a background, against WCAG AA and AAA.', keywords: 'wcag accessibility a11y colour', seo: 'contrastChecker', load: () => import('../pages/Image-Tools/ContrastChecker') },
  { id: 'favicon', slug: 'favicon-generator', name: 'Favicon Generator', category: 'image', in: 'image', out: 'favicon set', blurb: 'Every favicon size from one image.', keywords: 'icon ico', seo: 'faviconGenerator', load: () => import('../pages/Image-Tools/FaviconGenerator') },
  { id: 'image_compressor', slug: 'image-compressor', name: 'Image Compressor', category: 'image', in: 'image', out: 'smaller image', blurb: 'Shrink a JPEG, PNG or WebP in the browser.', keywords: 'resize optimize', seo: 'imageCompressor', load: () => import('../pages/Image-Tools/ImageCompressor') },
  { id: 'gradient_generator', slug: 'css-gradient-generator', name: 'Gradient Generator', category: 'image', out: 'css gradient', blurb: 'Build a CSS gradient and copy the rule.', keywords: 'css linear radial', seo: 'gradientGenerator', load: () => import('../pages/Image-Tools/GradientGenerator') },
  { id: 'box_shadow_generator', slug: 'box-shadow-generator', name: 'Box Shadow Generator', category: 'image', out: 'css box-shadow', blurb: 'Tune a shadow and copy the CSS.', keywords: 'css shadow', seo: 'boxShadowGenerator', load: () => import('../pages/Image-Tools/BoxShadowGenerator') },

  // Network & reference
  { id: 'cidr', slug: 'cidr-calculator', name: 'CIDR / Subnet Calculator', category: 'reference', in: 'ip/prefix', out: 'range · mask · hosts', blurb: 'Network, broadcast, mask and host count for an IPv4 CIDR block.', keywords: 'ip subnet netmask network', seo: 'cidrCalculator', load: () => import('../pages/Converters/CidrCalculator') },
  { id: 'chmod', slug: 'chmod-calculator', name: 'Chmod Calculator', category: 'reference', in: 'rwx', out: 'octal · symbolic', dir: 'both', blurb: 'File permissions as octal (755) or symbolic (rwxr-xr-x).', keywords: 'permissions unix linux 755 644', seo: 'chmodCalculator', load: () => import('../pages/Converters/ChmodCalculator') },
  { id: 'http_status_codes', slug: 'http-status-codes', name: 'HTTP Status Codes', category: 'reference', out: '100–599', blurb: 'Every HTTP status code with what it means and when to use it.', keywords: 'http 404 500 response codes', seo: 'httpStatusCodes', load: () => import('../pages/Reference/HttpStatusCodes') },
  { id: 'mime_types', slug: 'mime-types', name: 'MIME Types', category: 'reference', out: 'type by extension', blurb: 'Common MIME types by file extension, searchable.', keywords: 'content-type media type extension', seo: 'mimeTypes', load: () => import('../pages/Reference/MimeTypes') },
  { id: 'port_numbers', slug: 'port-numbers', name: 'Port Numbers', category: 'reference', out: 'well-known ports', blurb: 'Well-known and registered TCP and UDP ports and the services behind them.', keywords: 'tcp udp port list', seo: 'portNumbers', load: () => import('../pages/Reference/PortNumbers') },
  { id: 'ascii_table', slug: 'ascii-table', name: 'ASCII Table', category: 'reference', out: 'codes 0–127', blurb: 'Every ASCII character with its decimal, hex, octal, binary and HTML code.', keywords: 'ascii chart character codes', seo: 'asciiTable', load: () => import('../pages/Reference/AsciiTable') },

  // Word play
  { id: 'palindrome', slug: 'palindrome-checker', name: 'Palindrome Checker', category: 'fun', in: 'text', out: 'yes · no', blurb: 'Does it read the same backwards?', seo: 'palindromeChecker', load: () => import('../pages/Fun-Text-Utilities/PalindromeChecker') },
  { id: 'roman_numeral', slug: 'roman-numeral-converter', name: 'Roman Numeral Converter', category: 'fun', in: 'number', out: 'roman', dir: 'both', blurb: '1984 ⇄ MCMLXXXIV.', seo: 'romanNumeral', load: () => import('../pages/Fun-Text-Utilities/RomanNumeralConverter') },
  { id: 'nato_phonetic', slug: 'nato-phonetic-alphabet', name: 'NATO Phonetic Alphabet', category: 'fun', in: 'text', out: 'alfa bravo', dir: 'both', blurb: 'Spell text out as Alfa, Bravo, Charlie.', seo: 'natoPhonetic', load: () => import('../pages/Fun-Text-Utilities/NATOPhonetic') },
  { id: 'pig_latin', slug: 'pig-latin-translator', name: 'Pig Latin Converter', category: 'fun', in: 'english', out: 'igpay atinlay', dir: 'both', blurb: 'English to Pig Latin and back.', seo: 'pigLatin', load: () => import('../pages/Fun-Text-Utilities/PigLatinConverter') },
  { id: 'numeronym', slug: 'numeronym-generator', name: 'Numeronym Generator', category: 'fun', in: 'word', out: 'i18n', blurb: 'internationalization → i18n.', seo: 'numeronym', load: () => import('../pages/Fun-Text-Utilities/NumeroNymGenerator') },
  { id: 'leetspeak', slug: 'leetspeak-translator', name: 'Leetspeak Translator', category: 'fun', in: 'text', out: 'l33t', dir: 'both', blurb: 'Text to l33t and back.', seo: 'leetspeak', load: () => import('../pages/Fun-Text-Utilities/LeetSpeakTranslator') },
];

export const toolById = new Map(tools.map((t) => [t.id, t]));
export const categoryById = new Map(categories.map((c) => [c.id, c]));

export const toolPath = (tool: Tool) => `/${tool.slug}`;
export const categoryPath = (category: Category) => `/${category.slug}`;

export const toolsInCategory = (id: CategoryId) => tools.filter((t) => t.category === id);

/** Plain-language version of the signature for screen readers. */
export const describeTool = (tool: Tool) => {
  if (!tool.in) return `${tool.name}. Produces ${tool.out}.`;
  const verb = tool.dir === 'both' ? 'converts between' : 'turns';
  return tool.dir === 'both'
    ? `${tool.name}. ${verb} ${tool.in} and ${tool.out}.`
    : `${tool.name}. ${verb} ${tool.in} into ${tool.out}.`;
};
