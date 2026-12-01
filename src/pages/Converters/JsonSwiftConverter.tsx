import { JsonTypePage } from '../../components/JsonTypePage';
import { camelCase, uniqueNames } from '../../utils/codegenNames';
import { collectObjects, type Schema } from '../../utils/jsonSchema';

const PRIMITIVES = { string: 'String', integer: 'Int', number: 'Double', boolean: 'Bool', null: 'JSONValue', any: 'JSONValue' } as const;
const KEYWORDS = new Set(
  'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private precedencegroup protocol public rethrows static struct subscript typealias var break case catch continue default defer do else fallthrough for guard if in repeat return throw switch where while as false is nil self super throws true try'.split(
    ' '
  )
);

/** Swift has no built-in type for "any JSON", so the output carries this one when a field needs it. */
const JSON_VALUE = `enum JSONValue: Codable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case object([String: JSONValue])
    case array([JSONValue])
    case null

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else if let value = try? container.decode(Bool.self) {
            self = .bool(value)
        } else if let value = try? container.decode(Double.self) {
            self = .number(value)
        } else if let value = try? container.decode(String.self) {
            self = .string(value)
        } else if let value = try? container.decode([JSONValue].self) {
            self = .array(value)
        } else {
            self = .object(try container.decode([String: JSONValue].self))
        }
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .object(let value): try container.encode(value)
        case .array(let value): try container.encode(value)
        case .null: try container.encodeNil()
        }
    }
}`;

function swiftType(s: Schema, used: Set<string>, optional = false): string {
  let t: string;
  if (s.kind === 'primitive') t = PRIMITIVES[s.type];
  else if (s.kind === 'object') t = s.name;
  else if (s.kind === 'union') t = 'JSONValue';
  else t = `[${swiftType(s.items, used)}]`;
  if (t === 'JSONValue') used.add(t);
  return s.nullable || optional || (s.kind === 'primitive' && s.type === 'null') ? `${t}?` : t;
}

const ident = (name: string) => (KEYWORDS.has(name) ? `\`${name}\`` : name);

/**
 * One `struct: Codable` per object, dependencies first, with camelCase `let`
 * properties. `CodingKeys` appears only in a struct where some key differs
 * from its property name, and then lists every property, as Swift requires.
 */
function emitSwift(schema: Schema): string {
  const used = new Set<string>();
  const structs = collectObjects(schema).map((obj) => {
    if (!obj.fields.length) return `struct ${obj.name}: Codable {}`;
    const names = uniqueNames(obj.fields.map((f) => camelCase(f.key)));
    const props = obj.fields.map((f, i) => `    let ${ident(names[i])}: ${swiftType(f.schema, used, f.optional)}`);
    // ponytail: JSON.stringify is a Swift string literal for everything but control characters in a key (\u0001 would need \u{1}).
    const cases = obj.fields.map((f, i) => `        case ${ident(names[i])}${names[i] === f.key ? '' : ` = ${JSON.stringify(f.key)}`}`);
    const keys = obj.fields.some((f, i) => names[i] !== f.key) ? ['', '    enum CodingKeys: String, CodingKey {', ...cases, '    }'] : [];
    return [`struct ${obj.name}: Codable {`, ...props, ...keys, '}'].join('\n');
  });
  return [...structs, ...(used.has('JSONValue') ? [JSON_VALUE] : [])].join('\n\n');
}

export default function JsonSwiftConverter() {
  return (
    <JsonTypePage
      id="json_swift"
      nameLabel="Root struct name"
      nameHint="Nested objects become structs named after their path, for example RootAddress."
      defaultName="Root"
      outputLabel="Swift"
      fileStem="Models"
      ext="swift"
      mime="text/x-swift"
      placeholder={'{\n  "id": 1,\n  "user_name": "Ada",\n  "tags": ["admin"]\n}'}
      emit={emitSwift}
    />
  );
}
