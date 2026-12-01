/** Good enough to pick a default direction; the parser still decides. */
export const looksLikeJson = (s: string) => /^\s*[[{]/.test(s);

/** `report.final.json` → `report.final` */
export const fileBaseName = (name: string) => name.replace(/\.[^/.]+$/, '');

/** `plural(1, 'file')` → "1 file", `plural(3, 'match', 'matches')` → "3 matches". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
