/**
 * Pulls emails, URLs, IPv4 addresses and phone-like numbers out of free text.
 * Pure, and exercised by scripts/check-textops.mjs.
 *
 * Every pattern starts behind a lookbehind for its own character class, so a
 * match can only begin at the start of a run. Without that, one long token
 * (a Base64 blob, say) is rescanned from every offset and the page stalls.
 */

export interface ExtractOptions {
  dedupe: boolean;
  sort: boolean;
  ips: boolean;
  phones: boolean;
}

export interface Extracted {
  emails: string[];
  urls: string[];
  ips: string[];
  phones: string[];
}

const L = '\\p{L}\\p{N}';

/* ---- Emails ---------------------------------------------------------------- */

// An apostrophe counts only between two characters of the name, as in o'neil@; around an address it is a quote mark.
const LOCAL = `[${L}_%+-]+(?:[.'][${L}_%+-]+)*`;
const LABEL = `[${L}](?:[${L}-]*[${L}])?`;
const EMAIL = new RegExp(`(?<![${L}._%+-]|[${L}_%+-]')${LOCAL}@(?:${LABEL}\\.)+(?:xn--[a-z0-9-]*[a-z0-9]|\\p{L}{2,})(?![${L}])`, 'giu');

/** `https://user:pass@host.example` has the shape of an email at `pass@host.example`; it is not one. */
const USERINFO = /[a-z][a-z0-9+.-]*:\/\/[^\s/?#@]*$/i;

function findEmails(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(EMAIL)) {
    const start = m.index ?? 0;
    const before = text[start - 1];
    if ((before === ':' || before === '/') && USERINFO.test(text.slice(Math.max(0, start - 200), start))) continue;
    // b'jane@example.com' is a quoted address with a prefix: its closing quote pairs with the apostrophe inside the match.
    const quoted = text[start + m[0].length] === "'" && before !== "'";
    out.push(quoted ? m[0].slice(m[0].indexOf("'") + 1) : m[0]);
  }
  return out;
}

/* ---- URLs ------------------------------------------------------------------ */

// Whitespace, the characters RFC 3986 never allows raw, curly quotes and CJK / full-width punctuation.
const STOP = '\\s<>"`{}|\\\\^\\u2018\\u2019\\u201C\\u201D\\u00AB\\u00BB\\u3000-\\u303F\\uFF00-\\uFF0F\\uFF1A-\\uFF20\\uFF3B-\\uFF40\\uFF5B-\\uFF65';
const SCHEME = '[A-Za-z][A-Za-z0-9+.-]*://';
const START = `(?:${SCHEME}|www\\.(?=[${L}-]+\\.[${L}]))`;
// A comma or semicolon straight before another URL separates the two: `https://a.example,https://b.example`.
const body = (stop: string) => `(?:(?![,;](?:${SCHEME}|www\\.))[^${stop}])+`;
// A URL opened by a single quote ends at the next one; elsewhere an apostrophe is part of the URL.
const URL_RE = new RegExp(`(?<=')${START}${body(`${STOP}'`)}|(?<![A-Za-z0-9+.'-])${START}${body(STOP)}`, 'gu');

const OPENER: Record<string, string> = { ')': '(', ']': '[' };

/** Drops sentence punctuation from the end, and a closing bracket that has no opener inside the URL. */
export function trimUrl(url: string): string {
  const n: Record<string, number> = { '(': 0, ')': 0, '[': 0, ']': 0 };
  for (const ch of url) if (ch in n) n[ch]++;
  let end = url.length;
  while (end > 0) {
    const last = url[end - 1];
    if (".,;:!?'*".includes(last)) end--;
    else if (last in OPENER && n[OPENER[last]] < n[last]) {
      n[last]--;
      end--;
    } else break;
  }
  return url.slice(0, end);
}

const HAS_HOST = /^(?:[A-Za-z][A-Za-z0-9+.-]*:\/\/.|www\.)/;

function findUrls(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const url = trimUrl(m[0]);
    if (HAS_HOST.test(url)) out.push(url);
  }
  return out;
}

/* ---- IPv4 ------------------------------------------------------------------ */

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_SOURCE = `(?<![\\d.])(?:${OCTET}\\.){3}${OCTET}(?!\\.?\\d)`;
const IPV4 = new RegExp(IPV4_SOURCE, 'g');
const CONTAINS_IPV4 = new RegExp(IPV4_SOURCE);

const ipKey = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);

/* ---- Phone-like numbers ---------------------------------------------------- */

// Digits in groups, one separator between groups; brackets only around an area code at the front.
// Each alternative consumes a fixed shape, so there is nothing to backtrack over.
const PHONE = new RegExp(`(?<![${L}+.-])(?:\\+\\d{1,3}[ .-]?)?(?:\\(\\d{1,5}\\)[ .-]?)?\\d(?:\\d|[ .-](?=\\d))*(?![${L}])`, 'gu');

/** False for the things that share the shape: dates, decimals, IP addresses and bare numbers. */
export function phoneLike(s: string): boolean {
  const digits = s.replace(/\D/g, '').length;
  // E.164 allows 15 digits; fewer than 7 is an extension or a year range.
  if (digits < 7 || digits > 15) return false;
  if (/^\d+(?:\.\d+)?$/.test(s)) return false; // an ID, a timestamp or a decimal
  if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}[.-]\d{1,2}[.-]\d{2,4}$/.test(s)) return false; // dates
  return !CONTAINS_IPV4.test(s);
}

const findPhones = (text: string) => (text.match(PHONE) ?? []).filter(phoneLike);

/* ---- Options --------------------------------------------------------------- */

function unique(items: string[], key: (item: string) => string): string[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Case-insensitive, by code unit rather than locale, so the order is the same in every browser. */
const byText = (a: string, b: string) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
};

export function extract(text: string, { dedupe, sort, ips, phones }: ExtractOptions): Extracted {
  let result: Extracted = {
    emails: findEmails(text),
    urls: findUrls(text),
    ips: ips ? (text.match(IPV4) ?? []) : [],
    phones: phones ? findPhones(text) : [],
  };
  if (dedupe) {
    result = {
      // Mailbox names are case-insensitive in practice; URL paths are not.
      emails: unique(result.emails, (e) => e.toLowerCase()),
      urls: unique(result.urls, (u) => u),
      ips: unique(result.ips, (i) => i),
      phones: unique(result.phones, (p) => p.replace(/[^\d+]/g, '')),
    };
  }
  if (sort) {
    result.emails.sort(byText);
    result.urls.sort(byText);
    result.ips.sort((a, b) => ipKey(a) - ipKey(b));
    result.phones.sort(byText);
  }
  return result;
}

/* ---- Output ---------------------------------------------------------------- */

export type Separator = 'lines' | 'commas';

export const formatList = (items: string[], separator: Separator) => items.join(separator === 'lines' ? '\n' : ', ');

/** The host a URL points at, lower-cased, without a leading `www.`; empty when there is none. */
export function hostOf(url: string): string {
  try {
    return new URL(/^www\./i.test(url) ? `http://${url}` : url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export interface HostGroup {
  host: string;
  urls: string[];
}

/** Groups in order of first appearance, or by host name when `sort` is set. */
export function groupByHost(urls: string[], sort: boolean): HostGroup[] {
  const groups = new Map<string, string[]>();
  for (const url of urls) {
    const host = hostOf(url);
    const list = groups.get(host);
    if (list) list.push(url);
    else groups.set(host, [url]);
  }
  const out = [...groups].map(([host, list]) => ({ host, urls: list }));
  if (sort) out.sort((a, b) => byText(a.host, b.host));
  return out;
}

export function formatGroups(groups: HostGroup[], separator: Separator): string {
  const title = (g: HostGroup) => `${g.host || '(no host)'} (${g.urls.length})`;
  return separator === 'lines'
    ? groups.map((g) => `${title(g)}\n${g.urls.join('\n')}`).join('\n\n')
    : groups.map((g) => `${title(g)}: ${g.urls.join(', ')}`).join('\n');
}
