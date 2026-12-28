/** Good enough to pick a default direction; the parser still decides. */
export const looksLikeJson = (s: string) => /^\s*[[{]/.test(s);

/** `report.final.json` → `report.final` */
export const fileBaseName = (name: string) => name.replace(/\.[^/.]+$/, '');

/** Language of this build. scripts/i18n.mjs puts another code in place of __LANG__. */
export const LANG: string = typeof __LANG__ === 'undefined' ? 'en' : __LANG__;

/** A counted word with its forms, for `form` and `plural`: `noun('day')` → "day|days". Translations have one to three: one | few | many. */
export const noun = (one: string, many = `${one}s`) => (one.includes('|') ? one : `${one}|${many}`);
const rules = new Intl.PluralRules(LANG);
/** The form that goes with `n`: `form(2, 'day')` → "days". */
export const form = (n: number, one: string, many?: string) => {
  const forms = noun(one, many).split('|');
  return forms[Math.min({ one: 0, many: 2 }[rules.select(n) as string] ?? 1, forms.length - 1)];
};
/** `plural(1, 'file')` → "1 file", `plural(3, 'match', 'matches')` → "3 matches". */
export const plural = (n: number, one: string, many?: string) => `${n.toLocaleString()} ${form(n, one, many)}`;
