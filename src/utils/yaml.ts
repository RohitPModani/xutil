import * as yaml from 'js-yaml';

/**
 * Every document in a YAML stream. The core schema keeps `2024-01-01` a
 * string and `0o17` an integer (the default schema turns the first into a
 * Date). A syntax error is rethrown as "Line n, column m: reason".
 */
export function loadYamlDocs(input: string): unknown[] {
  try {
    return yaml.loadAll(input, null, { schema: yaml.CORE_SCHEMA });
  } catch (e) {
    if (e instanceof yaml.YAMLException && e.mark) {
      // An end-of-stream error is marked one past the last line.
      const line = Math.min(e.mark.line + 1, input.split('\n').length);
      throw new Error(`Line ${line}, column ${e.mark.column + 1}: ${e.reason}`);
    }
    throw e;
  }
}
