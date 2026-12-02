import * as yaml from 'js-yaml';
import { TwoWayConverter, type Format } from '../../components/TwoWayConverter';
import { describeJsonError } from '../../utils/json';
import { looksLikeJson } from '../../utils/text';
import { loadYamlDocs } from '../../utils/yaml';

/** A stream of several `---` documents becomes a JSON array. */
function yamlToJson(input: string): string {
  const docs = loadYamlDocs(input);
  return JSON.stringify(docs.length > 1 ? docs : (docs[0] ?? null), null, 2);
}

function jsonToYaml(input: string): string {
  try {
    return yaml.dump(JSON.parse(input), { lineWidth: -1 });
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
}

const isJson = (input: string) => {
  try {
    JSON.parse(input);
    return true;
  } catch {
    return false;
  }
};

const FORMATS: [Format, Format] = [
  { label: 'YAML', ext: 'yaml', mime: 'application/x-yaml' },
  { label: 'JSON', ext: 'json', mime: 'application/json', json: true },
];

/** Flow-style YAML such as `{a: 1}` looks like JSON but is not; only real JSON goes to the JSON side. */
const detect = (input: string): 0 | 1 => (looksLikeJson(input) && isJson(input) ? 1 : 0);

const convert = (input: string, from: 0 | 1) => (from === 1 ? jsonToYaml(input) : yamlToJson(input));

/** `reverse` is the /json-to-yaml page: the same converter, opened JSON → YAML. */
export default function YamlJsonConverter({ reverse = false }: { reverse?: boolean }) {
  return (
    <TwoWayConverter
      id={reverse ? 'json_to_yaml' : 'yaml_json'}
      reverse={reverse}
      formats={FORMATS}
      accept=".yaml,.yml,.json"
      detect={detect}
      convert={convert}
      placeholder={reverse ? '{\n  "name": "xutil",\n  "tools": ["jwt", "yaml"]\n}' : 'name: xutil\ntools:\n  - jwt\n  - yaml'}
    />
  );
}

export const JsonToYaml = () => <YamlJsonConverter reverse />;
