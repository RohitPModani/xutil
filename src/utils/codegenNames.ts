/** Member naming shared by the Java, Swift and PHP generators. */
import { pascalCase } from './jsonSchema';

/** `first_name` → `firstName`, `ID` → `id`, `2fa` → `_2fa`. */
export function camelCase(key: string): string {
  const p = pascalCase(key);
  const name = /^[A-Z0-9]+$/.test(p) ? p.toLowerCase() : p[0].toLowerCase() + p.slice(1);
  return /^\d/.test(name) ? `_${name}` : name;
}

/** Numbers repeats (`firstName`, `firstName2`), so `first-name` and `first_name` can share a class. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((base) => {
    let name = base;
    for (let n = 2; seen.has(name); n++) name = `${base}${n}`;
    seen.add(name);
    return name;
  });
}
