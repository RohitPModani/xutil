import type { ComponentType } from 'react';

/**
 * The one registry every surface reads from: the sidebar, the index, the
 * command palette, the router, the tool-page header and the usage tracker.
 *
 * `in` / `out` form the tool's signature (`jwt → header · payload`), which
 * says what a tool does faster than its name can. Generators have no `in`.
 */
export type CategoryId = 'json' | 'encode' | 'crypto' | 'time' | 'code' | 'text' | 'calc' | 'units' | 'image' | 'pdf' | 'web' | 'reference' | 'fun';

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
  { id: 'calc', slug: 'calculators', title: 'Calculators' },
  { id: 'units', slug: 'unit-converters', title: 'Units & measures' },
  { id: 'image', slug: 'image-tools', title: 'Images & colour' },
  { id: 'pdf', slug: 'pdf-tools', title: 'PDF' },
  { id: 'web', slug: 'webmaster-tools', title: 'Webmaster' },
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
  { id: 'json_zod', slug: 'json-to-zod', name: 'JSON to Zod Schema', category: 'json', in: 'json', out: 'zod schema', blurb: 'Infer Zod schemas and their TypeScript types from a JSON sample.', keywords: 'zod typescript validation types', seo: 'jsonZod', load: () => import('../pages/Converters/JsonZodConverter') },
  { id: 'json_java', slug: 'json-to-java', name: 'JSON to Java Class', category: 'json', in: 'json', out: 'record', blurb: 'Infer Java records, ready for Jackson, from a JSON sample.', keywords: 'java record class pojo jackson types', seo: 'jsonJava', load: () => import('../pages/Converters/JsonJavaConverter') },
  { id: 'json_swift', slug: 'json-to-swift', name: 'JSON to Swift Struct', category: 'json', in: 'json', out: 'struct', blurb: 'Infer Swift Codable structs from a JSON sample.', keywords: 'swift codable ios types', seo: 'jsonSwift', load: () => import('../pages/Converters/JsonSwiftConverter') },
  { id: 'json_php', slug: 'json-to-php', name: 'JSON to PHP Class', category: 'json', in: 'json', out: 'class', blurb: 'Infer PHP 8 classes with typed, promoted properties from a JSON sample.', keywords: 'php class dto types', seo: 'jsonPhp', load: () => import('../pages/Converters/JsonPhpConverter') },
  { id: 'toml_json', slug: 'toml-to-json', name: 'TOML to JSON Converter', category: 'json', in: 'toml', out: 'json', dir: 'both', blurb: 'Convert between TOML and JSON, from text or a file.', keywords: 'toml config cargo pyproject', seo: 'tomlJson', load: () => import('../pages/Converters/TomlJsonConverter') },
  { id: 'env_json', slug: 'env-to-json', name: '.env to JSON Converter', category: 'json', in: '.env', out: 'json', dir: 'both', blurb: 'Convert between .env files and JSON, from text or a file.', keywords: 'dotenv environment variables config', seo: 'envJson', load: () => import('../pages/Converters/EnvJsonConverter') },
  { id: 'json_schema_generator', slug: 'json-schema-generator', name: 'JSON Schema Generator', category: 'json', in: 'json', out: 'json schema', blurb: 'Infer a draft 2020-12 JSON Schema from a JSON sample.', keywords: 'jsonschema generate infer draft', seo: 'jsonSchemaGenerator', load: () => import('../pages/Converters/JsonSchemaGenerator') },
  { id: 'json_schema_validator', slug: 'json-schema-validator', name: 'JSON Schema Validator', category: 'json', in: 'schema · json', out: 'valid · errors', blurb: 'Check a JSON document against a JSON Schema and list every error.', keywords: 'jsonschema validate check draft', seo: 'jsonSchemaValidator', load: () => import('../pages/Converters/JsonSchemaValidator') },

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
  { id: 'saml_decoder', slug: 'saml-decoder', name: 'SAML Decoder', category: 'encode', in: 'saml', out: 'xml · claims', blurb: 'Decode a SAMLRequest or SAMLResponse to readable XML, with issuer, NameID, conditions and attributes.', keywords: 'saml response request sso assertion base64 deflate inflate xml idp', seo: 'samlDecoder', load: () => import('../pages/Encode-Decode/SamlDecoder') },

  // Security & IDs
  { id: 'password', slug: 'password-generator', name: 'Password Generator', category: 'crypto', out: 'password', blurb: 'Random passwords with length and character-set controls.', keywords: 'random secure', seo: 'passwordGenerator', load: () => import('../pages/Encode-Decode/PasswordGenerator') },
  { id: 'hash', slug: 'hash-generator', name: 'Hash Generator', category: 'crypto', in: 'text · file', out: 'md5 · sha256 · hmac', blurb: 'MD5, SHA-1, SHA-256, SHA-384, SHA-512 and HMAC for text or a file.', keywords: 'checksum digest sha md5 hmac', seo: 'hashGenerator', load: () => import('../pages/Encode-Decode/HashGenerator') },
  { id: 'bcrypt', slug: 'bcrypt-generator', name: 'Bcrypt Generator', category: 'crypto', in: 'password', out: 'bcrypt hash', dir: 'both', blurb: 'Hash a password with bcrypt, or check one against a hash.', keywords: 'password hash salt rounds verify', seo: 'bcryptGenerator', load: () => import('../pages/Encode-Decode/BcryptGenerator') },
  { id: 'aes', slug: 'aes-encryption', name: 'AES Encrypt / Decrypt', category: 'crypto', in: 'text', out: 'aes-gcm', dir: 'both', blurb: 'Encrypt text with a passphrase using AES-256-GCM, or decrypt it.', keywords: 'encryption cipher password', seo: 'aesEncrypt', load: () => import('../pages/Encode-Decode/AesEncryptDecrypt') },
  { id: 'guid', slug: 'uuid-generator', name: 'UUID / GUID Generator', category: 'crypto', out: 'uuid v4 · v7', blurb: 'One or many UUIDs, version 4 or 7.', keywords: 'uuid unique id', seo: 'guidGenerator', load: () => import('../pages/Encode-Decode/GuidGenerator') },
  { id: 'ulid', slug: 'ulid-generator', name: 'ULID Generator', category: 'crypto', out: 'ulid', blurb: 'Sortable 26-character IDs with a time prefix.', keywords: 'unique id sortable', seo: 'ulidGenerator', load: () => import('../pages/Encode-Decode/ULIDGenerator') },
  { id: 'random_number', slug: 'random-number-generator', name: 'Random Number Generator', category: 'crypto', out: 'random numbers', blurb: 'Random integers in a range, one or many, with or without repeats.', keywords: 'dice pick lottery rng', seo: 'randomNumber', load: () => import('../pages/Encode-Decode/RandomNumberGenerator') },
  { id: 'cert_decoder', slug: 'certificate-decoder', name: 'Certificate Decoder', category: 'crypto', in: 'pem · der', out: 'subject · expiry · sans', blurb: 'Read an X.509 certificate or CSR: subject, issuer, expiry, SANs, key and fingerprints.', keywords: 'ssl tls x509 csr pem der openssl certificate checker expiry fingerprint', seo: 'certDecoder', load: () => import('../pages/Encode-Decode/CertificateDecoder') },
  { id: 'jwt_encoder', slug: 'jwt-encoder', name: 'JWT Encoder & Verifier', category: 'crypto', in: 'claims · secret', out: 'signed jwt', blurb: 'Sign a JWT with HS256, HS384 or HS512, or verify a token against a secret or public key.', keywords: 'json web token sign verify signature hs256 rs256 es256 hmac generator', seo: 'jwtEncoder', load: () => import('../pages/Encode-Decode/JwtEncoder') },
  { id: 'totp', slug: 'totp-generator', name: 'TOTP Code Generator', category: 'crypto', in: 'secret', out: '6-digit code', blurb: 'The current 2FA code for a Base32 secret or otpauth URI, and new secrets with a QR code.', keywords: '2fa otp mfa authenticator one-time password otpauth qr', seo: 'totpGenerator', load: () => import('../pages/Encode-Decode/TotpGenerator') },
  { id: 'key_pair', slug: 'rsa-key-generator', name: 'RSA & SSH Key Generator', category: 'crypto', out: 'rsa · ed25519 key pair', blurb: 'RSA key pairs, and Ed25519 where the browser supports it, as PEM and OpenSSH files.', keywords: 'ssh-keygen ssh key public private pem pkcs8 openssh id_rsa id_ed25519', seo: 'keyPairGenerator', load: () => import('../pages/Encode-Decode/KeyPairGenerator') },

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
  { id: 'curl_converter', slug: 'curl-converter', name: 'cURL to Code Converter', category: 'code', in: 'curl', out: 'fetch · axios · python', blurb: 'Turn a curl command into fetch, axios or Python requests code.', keywords: 'curl to fetch curl to python curl to axios copy as curl http request', seo: 'curlConverter', load: () => import('../pages/Text-Utilities/CurlConverter') },
  { id: 'string_escape', slug: 'string-escape', name: 'String Escape / Unescape', category: 'code', in: 'text', out: 'escaped string', dir: 'both', blurb: 'Escape or unescape text for JSON, JavaScript, Python, SQL, CSV, shell and regex.', keywords: 'escape unescape json string backslash quotes sql shell regex csv python', seo: 'stringEscape', load: () => import('../pages/Text-Utilities/StringEscape') },
  { id: 'svg_optimizer', slug: 'svg-optimizer', name: 'SVG Optimizer', category: 'code', in: 'svg', out: 'smaller svg', blurb: 'Shrink SVG files with SVGO and compare the result with the original.', keywords: 'svgo minify svg compress svg optimise optimize', seo: 'svgOptimizer', load: () => import('../pages/Text-Utilities/SvgOptimizer') },
  { id: 'svg_jsx', slug: 'svg-to-jsx', name: 'SVG to JSX Converter', category: 'code', in: 'svg', out: 'jsx · tsx', blurb: 'Convert SVG markup to JSX or a typed React component.', keywords: 'svg to react component tsx icon svgr', seo: 'svgJsx', load: () => import('../pages/Text-Utilities/SvgToJsx') },
  { id: 'html_jsx', slug: 'html-to-jsx', name: 'HTML to JSX Converter', category: 'code', in: 'html', out: 'jsx', blurb: 'Convert an HTML fragment to JSX that compiles in React.', keywords: 'html to react classname htmlfor jsx tsx', seo: 'htmlJsx', load: () => import('../pages/Text-Utilities/HtmlToJsx') },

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
  { id: 'find_replace', slug: 'find-and-replace', name: 'Find and Replace', category: 'text', in: 'text · pattern', out: 'replaced text', blurb: 'Replace every match of plain text or a regular expression, with the matches highlighted.', keywords: 'search replace regex substitute sed bulk', seo: 'findReplace', load: () => import('../pages/Text-Utilities/FindReplace') },
  { id: 'extract_text', slug: 'email-extractor', name: 'Email and URL Extractor', category: 'text', in: 'text', out: 'emails · urls', blurb: 'Pull every email address and link out of text, plus IP addresses and phone numbers on request.', keywords: 'extract emails links url ip phone grab list', seo: 'emailExtractor', load: () => import('../pages/Text-Utilities/EmailExtractor') },
  { id: 'invisible_chars', slug: 'invisible-character-detector', name: 'Invisible Character Detector', category: 'text', in: 'text', out: 'hidden characters · cleaned', blurb: 'Reveal and remove zero-width spaces, direction controls and other hidden Unicode characters.', keywords: 'zero width space zwsp nbsp bom hidden unicode whitespace bidi remove', seo: 'invisibleChars', load: () => import('../pages/Text-Utilities/InvisibleCharacterDetector') },
  { id: 'markdown_table', slug: 'markdown-table-generator', name: 'Markdown Table Generator', category: 'text', in: 'csv · tsv · json', out: 'markdown table', blurb: 'Turn CSV, spreadsheet cells or JSON into a Markdown table, or a table back into CSV.', keywords: 'md table csv to markdown excel tsv github gfm', seo: 'markdownTable', load: () => import('../pages/Text-Utilities/MarkdownTableGenerator') },

  // Calculators
  { id: 'px_rem', slug: 'px-to-rem', name: 'PX to REM Converter', category: 'calc', in: 'px', out: 'rem · em · pt', dir: 'both', blurb: 'Pixels to rem, em and points at any base font size, and back.', keywords: 'pixel rem em pt css font size', seo: 'pxRem', load: () => import('../pages/Calculators/PxRemConverter') },
  { id: 'percentage', slug: 'percentage-calculator', name: 'Percentage Calculator', category: 'calc', in: 'two numbers', out: 'percent · change', blurb: 'Percent of a number, percentage change, and a value plus or minus a percentage.', keywords: 'percent increase decrease difference', seo: 'percentageCalculator', load: () => import('../pages/Calculators/PercentageCalculator') },
  { id: 'aspect_ratio', slug: 'aspect-ratio-calculator', name: 'Aspect Ratio Calculator', category: 'calc', in: 'width × height', out: 'ratio · scaled size', blurb: 'Simplify a width and height to a ratio such as 16:9, and scale to a new size.', keywords: 'resolution 16:9 4:3 screen video resize', seo: 'aspectRatio', load: () => import('../pages/Calculators/AspectRatioCalculator') },
  { id: 'download_time', slug: 'download-time-calculator', name: 'Download Time Calculator', category: 'calc', in: 'size · speed', out: 'time', blurb: 'How long a file takes to transfer at a given speed, or the speed a deadline needs.', keywords: 'upload transfer bandwidth mbps file size', seo: 'downloadTime', load: () => import('../pages/Calculators/DownloadTimeCalculator') },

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
  { id: 'image_resizer', slug: 'image-resizer', name: 'Image Resizer & Cropper', category: 'image', in: 'image', out: 'resized · cropped', blurb: 'Resize by pixels or percentage and crop with a draggable box.', keywords: 'resize crop scale dimensions aspect ratio shrink enlarge photo', seo: 'imageResizer', load: () => import('../pages/Image-Tools/ImageResizer') },
  { id: 'exif', slug: 'exif-viewer', name: 'EXIF Viewer & Remover', category: 'image', in: 'photo', out: 'metadata · clean copy', blurb: 'Read a photo’s camera, date and GPS data, and strip it without re-encoding.', keywords: 'metadata gps location strip remove exif xmp iptc privacy camera', seo: 'exifViewer', load: () => import('../pages/Image-Tools/ExifViewer') },
  { id: 'svg_png', slug: 'svg-to-png', name: 'SVG to PNG Converter', category: 'image', in: 'svg', out: 'png · jpg · webp', blurb: 'Render an SVG to PNG, JPEG or WebP at any size, with or without a background.', keywords: 'svg to jpg rasterize rasterise export vector transparent 2x', seo: 'svgPng', load: () => import('../pages/Image-Tools/SvgToPng') },
  { id: 'color_palette', slug: 'color-palette-from-image', name: 'Colour Palette from Image', category: 'image', in: 'image', out: 'hex · rgb · hsl', blurb: 'The dominant colours of an image, with their share and CSS or JSON export.', keywords: 'color palette extractor dominant colors scheme swatches hex from photo', seo: 'colorPalette', load: () => import('../pages/Image-Tools/ColorPaletteExtractor') },

  // PDF
  { id: 'pdf_merge', slug: 'merge-pdf', name: 'Merge PDF', category: 'pdf', in: 'pdf files', out: 'one pdf', blurb: 'Join several PDFs into one, in the order you choose.', keywords: 'combine join concatenate append pdfs', seo: 'pdfMerge', load: () => import('../pages/Pdf/PdfMerge') },
  { id: 'pdf_split', slug: 'split-pdf', name: 'Split PDF', category: 'pdf', in: 'pdf', out: 'pages · parts', blurb: 'Extract pages by range, or split a PDF into one file per page or every N pages.', keywords: 'extract pages separate page range cut burst', seo: 'pdfSplit', load: () => import('../pages/Pdf/PdfSplit') },
  { id: 'images_pdf', slug: 'images-to-pdf', name: 'Images to PDF', category: 'pdf', in: 'images', out: 'pdf', blurb: 'One image per page, with page size, orientation and margin.', keywords: 'jpg to pdf png to pdf photo scan convert image a4 letter', seo: 'imagesPdf', load: () => import('../pages/Pdf/ImagesToPdf') },

  // Webmaster
  { id: 'meta_tags', slug: 'meta-tag-generator', name: 'Meta Tag Generator', category: 'web', out: 'head tags', blurb: 'Title, description, Open Graph and Twitter card tags, with previews.', keywords: 'seo og open graph twitter card html head', seo: 'metaTagGenerator', load: () => import('../pages/Webmaster/MetaTagGenerator') },
  { id: 'robots_txt', slug: 'robots-txt-generator', name: 'Robots.txt Generator', category: 'web', out: 'robots.txt', blurb: 'A robots.txt with allow and disallow rules, sitemaps and an AI crawler block.', keywords: 'crawler user-agent disallow sitemap gptbot ai bots', seo: 'robotsTxtGenerator', load: () => import('../pages/Webmaster/RobotsTxtGenerator') },
  { id: 'redirect_generator', slug: 'redirect-generator', name: 'Redirect Generator', category: 'web', in: 'from → to', out: 'htaccess · nginx · vercel', blurb: '301 and 302 rules for Apache, Nginx, Vercel, Netlify or a meta refresh.', keywords: 'htaccess 301 302 netlify _redirects', seo: 'redirectGenerator', load: () => import('../pages/Webmaster/RedirectGenerator') },
  { id: 'utm_builder', slug: 'utm-builder', name: 'UTM Link Builder', category: 'web', in: 'url', out: 'tagged url', dir: 'both', blurb: 'Add UTM campaign tags to a link, or split a tagged link into fields.', keywords: 'campaign url google analytics utm_source tracking', seo: 'utmBuilder', load: () => import('../pages/Webmaster/UtmBuilder') },

  // Network & reference
  { id: 'cidr', slug: 'cidr-calculator', name: 'CIDR / Subnet Calculator', category: 'reference', in: 'ip/prefix', out: 'range · mask · hosts', blurb: 'Network, broadcast, mask and host count for an IPv4 CIDR block.', keywords: 'ip subnet netmask network', seo: 'cidrCalculator', load: () => import('../pages/Converters/CidrCalculator') },
  { id: 'chmod', slug: 'chmod-calculator', name: 'Chmod Calculator', category: 'reference', in: 'rwx', out: 'octal · symbolic', dir: 'both', blurb: 'File permissions as octal (755) or symbolic (rwxr-xr-x).', keywords: 'permissions unix linux 755 644', seo: 'chmodCalculator', load: () => import('../pages/Converters/ChmodCalculator') },
  { id: 'http_status_codes', slug: 'http-status-codes', name: 'HTTP Status Codes', category: 'reference', out: '100–599', blurb: 'Every HTTP status code with what it means and when to use it.', keywords: 'http 404 500 response codes', seo: 'httpStatusCodes', load: () => import('../pages/Reference/HttpStatusCodes') },
  { id: 'mime_types', slug: 'mime-types', name: 'MIME Types', category: 'reference', out: 'type by extension', blurb: 'Common MIME types by file extension, searchable.', keywords: 'content-type media type extension', seo: 'mimeTypes', load: () => import('../pages/Reference/MimeTypes') },
  { id: 'port_numbers', slug: 'port-numbers', name: 'Port Numbers', category: 'reference', out: 'well-known ports', blurb: 'Well-known and registered TCP and UDP ports and the services behind them.', keywords: 'tcp udp port list', seo: 'portNumbers', load: () => import('../pages/Reference/PortNumbers') },
  { id: 'ascii_table', slug: 'ascii-table', name: 'ASCII Table', category: 'reference', out: 'codes 0–127', blurb: 'Every ASCII character with its decimal, hex, octal, binary and HTML code.', keywords: 'ascii chart character codes', seo: 'asciiTable', load: () => import('../pages/Reference/AsciiTable') },
  { id: 'emoji', slug: 'emoji-list', name: 'Emoji List', category: 'reference', out: 'character · code points · escapes', blurb: 'Every emoji by category: click to copy it, with code points and HTML, JavaScript and CSS escapes.', keywords: 'emoji picker unicode copy paste codepoint html entity css escape', seo: 'emojiList', load: () => import('../pages/Reference/EmojiList') },
  { id: 'http_headers', slug: 'http-headers', name: 'HTTP Headers', category: 'reference', out: 'request · response', blurb: 'Request and response headers with their meaning, an example value and the defining spec.', keywords: 'http header list cache-control cors content-type security headers rfc 9110', seo: 'httpHeaders', load: () => import('../pages/Reference/HttpHeaders') },
  { id: 'country_codes', slug: 'country-codes', name: 'Country Codes', category: 'reference', out: 'alpha-2 · alpha-3 · dialling', blurb: 'ISO 3166-1 country codes with dialling code, capital, continent, currency and flag.', keywords: 'iso 3166 country code alpha-2 alpha-3 calling phone code flag', seo: 'countryCodes', load: () => import('../pages/Reference/CountryCodes') },
  { id: 'currency_codes', slug: 'currency-codes', name: 'Currency Codes', category: 'reference', out: 'ISO 4217', blurb: 'ISO 4217 currency codes with name, symbol, decimal places and the countries that use each one.', keywords: 'iso 4217 currency code symbol usd eur inr minor unit', seo: 'currencyCodes', load: () => import('../pages/Reference/CurrencyCodes') },
  { id: 'keycode', slug: 'javascript-keycode', name: 'JavaScript Key Code Viewer', category: 'reference', in: 'key press', out: 'key · code · keyCode', blurb: 'Press a key to see event.key, event.code, keyCode, location and modifiers.', keywords: 'keycode keyboard event key code which javascript keydown', seo: 'keyCode', load: () => import('../pages/Reference/KeyCodeViewer') },
  { id: 'user_agent', slug: 'user-agent-parser', name: 'User Agent Parser', category: 'reference', in: 'user-agent', out: 'browser · os · device', blurb: 'Read the browser, engine, operating system and device type out of a user-agent string.', keywords: 'ua string parser what is my user agent browser detect client hints', seo: 'userAgentParser', load: () => import('../pages/Reference/UserAgentParser') },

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
