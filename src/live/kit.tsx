/** Pieces the live pages share: timers, stored settings, keys, sound and the big display. */
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Maximize } from 'lucide-react';
import { Button, cn } from '../ui';

export const pad = (n: number, k = 2) => String(n).padStart(k, '0');
/** 1:02:03 or 02:03, with tenths or hundredths if wanted. */
export function clock(ms: number, digits = 0): string {
  const u = Math.floor(Math.max(0, ms) / 10 ** (3 - digits) + 1e-6);
  const s = Math.floor(u / 10 ** digits);
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return `${h ? `${h}:` : ''}${pad(m)}:${pad(s % 60)}${digits ? `.${pad(u % 10 ** digits, digits)}` : ''}`;
}

/** State that is still there on the next visit. `ok` guards against old or foreign content. */
export function useStored<T>(key: string, initial: T, ok: (v: unknown) => boolean = (v) => typeof v === typeof initial && Array.isArray(v) === Array.isArray(initial) && v !== null) {
  const name = `xutil:live:${key}`;
  const [value, set] = useState<T>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(name) ?? 'null');
      return v !== null && ok(v) ? (v as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Private windows may have no storage; the page still works.
    }
  }, [name, value]);
  return [value, set] as const;
}

/** Always calls the newest version of a handler, so listeners need not be re-attached. */
export function useLatest<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  const ref = useRef(f);
  useEffect(() => { ref.current = f; });
  return useCallback((...a: A) => ref.current(...a), []);
}

/** Draws again on every frame while `on`, or every `ms` milliseconds. */
export function useTick(on: boolean, ms = 0, then?: () => void) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const tick = useLatest(() => { then?.(); redraw(); });
  useEffect(() => {
    if (!on) return;
    if (ms) { const id = setInterval(tick, ms); return () => clearInterval(id); }
    let id = requestAnimationFrame(function f() { tick(); id = requestAnimationFrame(f); });
    // There are no frames in a hidden tab, but its title and its alarms go on.
    const slow = setInterval(() => { if (document.hidden) tick(); }, 500);
    return () => { cancelAnimationFrame(id); clearInterval(slow); };
  }, [on, ms, tick]);
}

/** Shows e.g. the time left in the browser tab while there is some. */
export function useTitle(text: string | null) {
  const before = useRef('');
  useEffect(() => {
    if (text === null) { if (before.current) { document.title = before.current; before.current = ''; } return; }
    before.current ||= document.title;
    document.title = text;
  }, [text]);
  useEffect(() => () => { if (before.current) document.title = before.current; }, []);
}

/** Keeps the screen on while `on`, where the browser can. */
export function useWake(on: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const get = () => {
      // The browser lets go when the tab is hidden, so ask again when it is back.
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((l) => { if (gone) return void l.release(); lock = l; setHeld(true); l.addEventListener('release', () => setHeld(false)); }, () => setHeld(false));
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { gone = true; document.removeEventListener('visibilitychange', get); void lock?.release(); setHeld(false); };
  }, [on]);
  return held;
}

/** Key presses that are not meant for a field or a button. Return true when the key was used. */
export function useKey(handler: (e: KeyboardEvent) => boolean | void) {
  const f = useLatest(handler);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return;
      if ((e.key === ' ' || e.key === 'Enter') && t.closest?.('button, a, summary')) return;
      if (f(e)) e.preventDefault();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [f]);
}

/* ---- Sound ---- */
let ctx: AudioContext | undefined;
/** One context for all pages. Call it from a click, or the browser keeps it silent. */
export function audio(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** A soft-edged tone `at` seconds from now. */
export function beep(hz = 880, secs = 0.15, at = 0, volume = 0.25, type: OscillatorType = 'sine') {
  const c = audio();
  const t = c.currentTime + at;
  const [o, g] = [new OscillatorNode(c, { frequency: hz, type }), new GainNode(c, { gain: 0 })];
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.005);
  g.gain.setValueAtTime(volume, t + Math.max(0.006, secs - 0.03));
  g.gain.linearRampToValueAtTime(0, t + secs);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + secs + 0.01);
  return () => { try { o.stop(); } catch { /* it has ended */ } };
}
/**
 * An alarm in `at` seconds. It is handed to the sound card right away, so it
 * rings on time even when the browser slows the tab down in the background.
 */
export function ring(at = 0, times = 4) {
  const all = Array.from({ length: times * 3 }, (_, i) => beep(i % 3 === 2 ? 1318.5 : 1046.5, 0.14, at + Math.floor(i / 3) * 0.9 + (i % 3) * 0.18, 0.3));
  return () => all.forEach((stop) => stop());
}

/* ---- Layout ---- */
/** The number everything on the page is about. */
export const Big = ({ children, className, label }: { children: ReactNode; className?: string; label?: string }) => (
  <p role={label ? 'timer' : undefined} aria-label={label} className={cn('text-center font-mono text-[clamp(2.75rem,13vw,6.5rem)] font-medium leading-none tabular-nums text-ink', className)}>
    {children}
  </p>
);
export const Row = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('flex flex-wrap items-center justify-center gap-2', className)}>{children}</div>;
export const Hint = ({ children }: { children: ReactNode }) => <p className="text-center text-xs text-muted">{children}</p>;
export const Key = ({ children }: { children: ReactNode }) => <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink">{children}</kbd>;

export function FullScreen({ target }: { target: RefObject<HTMLElement | null> }) {
  if (typeof document !== 'undefined' && !document.fullscreenEnabled) return null;
  return (
    <Button variant="ghost" icon={<Maximize className="h-4 w-4" />} onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void target.current?.requestFullscreen().catch(() => {}))}>
      Full screen
    </Button>
  );
}
/** For what is shown in full screen: a plain, centred page there, nothing special otherwise. */
export const STAGE = '[&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:items-center [&:fullscreen]:justify-center [&:fullscreen]:gap-8 [&:fullscreen]:bg-canvas [&:fullscreen]:p-6';

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Why a camera, microphone or screen could not be opened, as a sentence. */
export const mediaError = (e: unknown, what: string): string => {
  const n = (e as Error)?.name;
  return n === 'NotAllowedError' ? `The browser may not use the ${what}. Allow it in the address bar and try again.` : n === 'NotFoundError' || n === 'OverconstrainedError' ? `No ${what} was found.` : n === 'NotReadableError' ? `Another program is using the ${what}. Close it and try again.` : `The ${what} could not be opened.`;
};
export const stop = (s?: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
