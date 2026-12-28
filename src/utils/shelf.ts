import { useSyncExternalStore } from 'react';

/**
 * What this person keeps and comes back to: starred tools, the last ones
 * opened, and how often each was opened. All of it stays in localStorage.
 * Storage access is defensive: private mode, quota and manual edits must never
 * break a page.
 */
function list(key: string, max: number) {
  let cache: string[] | undefined;
  const heard = new Set<() => void>();
  const read = () => {
    if (cache) return cache;
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) || '[]');
      cache = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(0, max) : [];
    } catch {
      cache = [];
    }
    return cache;
  };
  const write = (next: string[]) => {
    cache = next.slice(0, max);
    try {
      localStorage.setItem(key, JSON.stringify(cache));
    } catch {
      // Kept for this visit only.
    }
    heard.forEach((f) => f());
  };
  const subscribe = (f: () => void) => {
    const other = (e: StorageEvent) => {
      if (e.key === key || e.key === null) {
        cache = undefined;
        f();
      }
    };
    heard.add(f);
    window.addEventListener('storage', other);
    return () => {
      heard.delete(f);
      window.removeEventListener('storage', other);
    };
  };
  return { read, write, use: () => useSyncExternalStore(subscribe, read) };
}

const starred = list('favouriteTools', 200);
const recent = list('recentTools', 12);

export const useStarred = starred.use;
export const useRecent = recent.use;
/** Turns the star on or off. */
export const toggleStar = (id: string) => starred.write(starred.read().includes(id) ? starred.read().filter((x) => x !== id) : [...starred.read(), id]);
export const clearRecent = () => recent.write([]);

const USAGE = 'toolUsage';
const usage = (): Record<string, number> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(USAGE) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
};

export const recordToolUse = (id: string) => {
  recent.write([id, ...recent.read().filter((x) => x !== id)]);
  const all = usage();
  all[id] = (Number(all[id]) || 0) + 1;
  try {
    localStorage.setItem(USAGE, JSON.stringify(all));
  } catch {
    // Non-essential.
  }
};

/** How much a tool should rise in search for this person. */
export const usageBoost = () => {
  const all = usage();
  const kept = new Set(starred.read());
  return (id: string) => Math.min(5, Number(all[id]) || 0) + (kept.has(id) ? 3 : 0);
};
