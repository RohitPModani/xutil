import { JsonTypePage } from '../../components/JsonTypePage';
import { collectObjects, isIdentifier, type Schema } from '../../utils/jsonSchema';

const PRIMITIVES = { string: 'z.string()', integer: 'z.number().int()', number: 'z.number()', boolean: 'z.boolean()', null: 'z.unknown()', any: 'z.unknown()' } as const;

/**
 * Every refinement must accept the sample it came from. Zod's datetime wants
 * `T`, seconds and a zone, so looser timestamps stay plain strings; Zod 4's
 * `.int()` rejects integers beyond ±2^53, so those are plain numbers.
 * `z.unknown()` already admits null, so it is never `.nullable()`.
 */
function zodType(s: Schema, optional = false): string {
  let t: string;
  if (s.kind === 'primitive') {
    if (s.format === 'date') t = 'z.string().date()';
    else if (s.format === 'datetime' && s.rfc3339) t = 'z.string().datetime({ offset: true })';
    else t = s.unsafe ? 'z.number()' : PRIMITIVES[s.type];
  } else if (s.kind === 'object') t = `${s.name}Schema`;
  else if (s.kind === 'union') t = `z.union([${s.options.map((o) => zodType(o)).join(', ')}])`;
  else t = `z.array(${zodType(s.items)})`;
  const nullable = s.nullable && t !== 'z.unknown()';
  return t + (nullable && optional ? '.nullish()' : nullable ? '.nullable()' : optional ? '.optional()' : '');
}

/**
 * One `z.object` per object, dependencies first, each followed by its
 * inferred type. Keys that are not identifiers are quoted.
 */
function emitZod(schema: Schema): string {
  const blocks = collectObjects(schema).map((obj) => {
    const lines = obj.fields.map((f) => `  ${isIdentifier(f.key) ? f.key : JSON.stringify(f.key)}: ${zodType(f.schema, f.optional)},`);
    const body = lines.length ? `\n${lines.join('\n')}\n` : '';
    return `export const ${obj.name}Schema = z.object({${body}});\nexport type ${obj.name} = z.infer<typeof ${obj.name}Schema>;`;
  });
  return ["import { z } from 'zod';", ...blocks].join('\n\n');
}

export default function JsonZodConverter() {
  return (
    <JsonTypePage
      id="json_zod"
      nameLabel="Root type name"
      nameHint="The schema is named RootSchema and nested objects after their path, for example RootAddressSchema."
      defaultName="Root"
      outputLabel="Zod"
      fileStem="schema"
      ext="ts"
      mime="text/typescript"
      placeholder={'{\n  "id": 1,\n  "name": "Ada",\n  "joined": "2024-01-31"\n}'}
      emit={emitZod}
    />
  );
}
