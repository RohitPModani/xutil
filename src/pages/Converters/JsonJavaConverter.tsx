import { JsonTypePage } from '../../components/JsonTypePage';
import { camelCase, uniqueNames } from '../../utils/codegenNames';
import { collectObjects, type Schema } from '../../utils/jsonSchema';

const PRIMITIVES = { string: 'String', integer: 'long', number: 'double', boolean: 'boolean', null: 'Object', any: 'Object' } as const;
const BOXED: Record<string, string> = { long: 'Long', double: 'Double', boolean: 'Boolean' };
/** Keywords and literals, plus the `Object` method names a record component may not take. */
const RESERVED = new Set(
  'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null _ clone finalize getClass hashCode notify notifyAll toString wait'.split(
    ' '
  )
);
const JSON_PROPERTY = 'com.fasterxml.jackson.annotation.JsonProperty';

/** `first-name` → `firstName`, `class` → `class_`. */
function javaName(key: string): string {
  const name = camelCase(key);
  return RESERVED.has(name) ? `${name}_` : name;
}

/** A primitive is boxed when it can be null or absent, and always inside `List<>`. */
function javaType(s: Schema, used: Set<string>, boxed = false): string {
  if (s.kind === 'array') {
    used.add('java.util.List');
    return `List<${javaType(s.items, used, true)}>`;
  }
  const t = s.kind === 'primitive' ? PRIMITIVES[s.type] : s.kind === 'object' ? s.name : 'Object';
  return s.nullable || boxed ? (BOXED[t] ?? t) : t;
}

/**
 * One record per object, dependencies first. Only the root is `public`, so
 * the whole output compiles as one file named after it. A component gets
 * `@JsonProperty` only when its camelCase name differs from the JSON key.
 */
function emitJava(schema: Schema, rootName: string): string {
  const used = new Set<string>();
  const records = collectObjects(schema).map((obj) => {
    const names = uniqueNames(obj.fields.map((f) => javaName(f.key)));
    const components = obj.fields.map((f, i) => {
      const renamed = names[i] !== f.key;
      if (renamed) used.add(JSON_PROPERTY);
      return `    ${renamed ? `@JsonProperty(${JSON.stringify(f.key)}) ` : ''}${javaType(f.schema, used, f.optional)} ${names[i]}`;
    });
    const head = `${obj.name === rootName ? 'public ' : ''}record ${obj.name}(`;
    return components.length ? `${head}\n${components.join(',\n')}\n) {}` : `${head}) {}`;
  });
  const imports = [...used].sort().map((u) => `import ${u};`);
  return [...(imports.length ? [imports.join('\n')] : []), ...records].join('\n\n');
}

export default function JsonJavaConverter() {
  return (
    <JsonTypePage
      id="json_java"
      nameLabel="Root record name"
      nameHint="Nested objects become records named after their path, for example RootAddress."
      defaultName="Root"
      outputLabel="Java"
      fileStem="Root"
      ext="java"
      mime="text/x-java"
      fileFromName
      placeholder={'{\n  "id": 1,\n  "user_name": "Ada",\n  "tags": ["admin"]\n}'}
      emit={emitJava}
    />
  );
}
