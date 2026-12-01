import { JsonTypePage } from '../../components/JsonTypePage';
import { camelCase, uniqueNames } from '../../utils/codegenNames';
import { collectObjects, isIdentifier, type Schema } from '../../utils/jsonSchema';

const PRIMITIVES = { string: 'string', integer: 'int', number: 'float', boolean: 'bool', null: 'mixed', any: 'mixed' } as const;

function phpParts(s: Schema, doc: boolean): string[] {
  if (s.kind === 'union') return s.options.flatMap((o) => phpParts(o, doc));
  const t = s.kind === 'primitive' ? PRIMITIVES[s.type] : s.kind === 'object' ? s.name : doc ? `list<${phpType(s.items, false, true)}>` : 'array';
  return s.nullable ? [t, 'null'] : [t];
}

/**
 * The native type, or with `doc` the docblock type, where an array names its
 * elements. Mixed samples become a union (`int|string`); `mixed` swallows
 * everything, null included, so it never takes `?`.
 */
function phpType(s: Schema, optional = false, doc = false): string {
  const parts = new Set(phpParts(s, doc));
  if (s.nullable || optional) parts.add('null');
  if (parts.has('mixed')) return 'mixed';
  const nullable = parts.delete('null');
  const types = [...parts];
  return !nullable ? types.join('|') : types.length === 1 ? `?${types[0]}` : `${types.join('|')}|null`;
}

/** The key itself when PHP accepts it as a variable name, otherwise camelCase. `$this` cannot be a parameter. */
function phpName(key: string): string {
  const name = isIdentifier(key) ? key : camelCase(key);
  return name === 'this' ? 'this_' : name;
}

/**
 * One class per object, dependencies first, with constructor-promoted
 * properties. Keys missing from some items default to null and are listed
 * last, because PHP deprecates a required parameter after an optional one.
 * The docblock carries what the signature cannot: array element types and
 * the original key of a renamed property.
 */
function emitPhp(schema: Schema): string {
  const classes = collectObjects(schema).map((obj) => {
    if (!obj.fields.length) return `class ${obj.name}\n{\n}`;
    const fields = [...obj.fields.filter((f) => !f.optional), ...obj.fields.filter((f) => f.optional)];
    const names = uniqueNames(fields.map((f) => phpName(f.key)));
    const docs: string[] = [];
    const params = fields.map((f, i) => {
      const type = phpType(f.schema, f.optional);
      const docType = phpType(f.schema, f.optional, true);
      const renamed = names[i] !== f.key;
      if (renamed || docType !== type) docs.push(`     * @param ${docType} $${names[i]}${renamed ? ` JSON key ${JSON.stringify(f.key)}` : ''}`);
      return `        public ${type} $${names[i]}${f.optional ? ' = null' : ''},`;
    });
    const docblock = docs.length ? ['    /**', ...docs, '     */'] : [];
    return [`class ${obj.name}`, '{', ...docblock, '    public function __construct(', ...params, '    ) {', '    }', '}'].join('\n');
  });
  return ['<?php', 'declare(strict_types=1);', ...classes].join('\n\n') + '\n';
}

export default function JsonPhpConverter() {
  return (
    <JsonTypePage
      id="json_php"
      nameLabel="Root class name"
      nameHint="Nested objects become classes named after their path, for example RootAddress."
      defaultName="Root"
      outputLabel="PHP"
      fileStem="Models"
      ext="php"
      mime="text/x-php"
      placeholder={'{\n  "id": 1,\n  "user_name": "Ada",\n  "tags": ["admin"]\n}'}
      emit={emitPhp}
    />
  );
}
