import { CITIES } from '../data/cities';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Flag, Pause, Play, Plus, RotateCcw, SkipForward, X } from 'lucide-react';
import { Button, Checkbox, CopyButton, Field, IconButton, Input, Panel, Segmented, Select, cn } from '../ui';
import { form, noun } from '../utils/text';
import { Big, FullScreen, Hint, Key, Row, STAGE, audio, beep, clock, pad, plural, ring, useKey, useStored, useTick, useTitle, useWake } from './kit';

const clampInt = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || 0));

/* ---- Stopwatch ---- */
export function Stopwatch() {
  // Kept as moments in time, so a reload or a sleeping tab loses nothing.
  const [s, set] = useStored('stopwatch', { from: 0, spent: 0, laps: [] as number[] }, (v) => Array.isArray((v as { laps?: unknown }).laps));
  const on = s.from > 0;
  useTick(on);
  const now = s.spent + (on ? Date.now() - s.from : 0);
  const toggle = () => set((o) => (o.from ? { ...o, from: 0, spent: o.spent + Date.now() - o.from } : { ...o, from: Date.now() }));
  const lap = () => set((o) => ({ ...o, laps: [...o.laps, o.spent + (o.from ? Date.now() - o.from : 0)] }));
  const reset = () => set({ from: 0, spent: 0, laps: [] });
  useKey((e) => { if (e.key === ' ') toggle(); else if (e.key.toLowerCase() === 'l' && on) lap(); else if (e.key.toLowerCase() === 'r' && !on) reset(); else return; return true; });
  useTitle(on ? `${clock(now)} – Stopwatch` : null);
  const each = s.laps.map((t, i) => t - (s.laps[i - 1] ?? 0));
  const [fast, slow] = [Math.min(...each), Math.max(...each)];
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big label="Stopwatch">{clock(now, 2)}</Big>
      <Row>
        <Button onClick={toggle} variant="primary" icon={on ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{on ? 'Stop' : now ? 'Go on' : 'Start'}</Button>
        <Button onClick={lap} disabled={!on} icon={<Flag className="h-4 w-4" />}>Lap</Button>
        <Button onClick={reset} disabled={on || !now} icon={<RotateCcw className="h-4 w-4" />}>Reset</Button>
      </Row>
      {s.laps.length > 0 && (
        <div className="mx-auto max-w-md">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-muted"><tr><th className="py-1 font-medium">Lap</th><th className="font-medium">Time</th><th className="font-medium">Total</th></tr></thead>
            <tbody className="font-mono">
              {each.map((t, i) => [t, i]).reverse().map(([t, i]) => (
                <tr key={i} className="border-t border-line"><td className="py-1.5">{i + 1}</td><td className={cn(each.length > 1 && t === fast && 'text-success', each.length > 1 && t === slow && 'text-danger')}>{clock(t, 2)}{each.length > 1 && (t === fast ? ' fastest' : t === slow ? ' slowest' : '')}</td><td>{clock(s.laps[i], 2)}</td></tr>
              ))}
            </tbody>
          </table>
          <Row className="mt-3"><CopyButton text={['Lap\tTime\tTotal', ...each.map((t, i) => `${i + 1}\t${clock(t, 2)}\t${clock(s.laps[i], 2)}`)].join('\n')} label="Copy laps" /></Row>
        </div>
      )}
      <Hint><Key>Space</Key> start and stop, <Key>L</Key> lap, <Key>R</Key> reset</Hint>
    </Panel>
  );
}

/* ---- Countdown ---- */
function useCountdown() {
  const [end, setEnd] = useState(0);
  const [left, setLeft] = useState(0);
  const [over, setOver] = useState(false);
  const quiet = useRef<() => void>(() => {});
  const running = end > 0;
  const now = running ? Math.max(0, end - Date.now()) : left;
  useTick(running, 0);
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => { setEnd(0); setLeft(0); setOver(true); }, Math.max(0, end - Date.now()));
    return () => clearTimeout(id);
  }, [running, end]);
  useEffect(() => () => quiet.current(), []);
  return {
    now, running, over,
    start(ms: number, sound = true) { quiet.current(); audio(); quiet.current = sound ? ring(ms / 1000, 8) : () => {}; setOver(false); setEnd(Date.now() + ms); },
    pause() { quiet.current(); setLeft(Math.max(0, end - Date.now())); setEnd(0); },
    reset() { quiet.current(); setEnd(0); setLeft(0); setOver(false); },
  };
}

export function CountdownTimer() {
  const [set, save] = useStored('countdown', { h: 0, m: 5, s: 0 });
  const [sound, setSound] = useStored('countdown-sound', true);
  const t = useCountdown();
  const stage = useRef<HTMLDivElement>(null);
  const total = ((set.h * 60 + set.m) * 60 + set.s) * 1000;
  const active = t.running || t.now > 0 || t.over;
  useWake(t.running);
  useTitle(t.over ? 'Time is up' : t.running ? `${clock(Math.ceil(t.now / 1000) * 1000)} – Timer` : null);
  const toggle = () => (t.running ? t.pause() : t.over ? t.reset() : t.start(t.now || total, sound));
  useKey((e) => { if (e.key === ' ' && (total || active)) toggle(); else if (e.key.toLowerCase() === 'r') t.reset(); else return; return true; });
  return (
    <Panel bodyClassName="py-8">
      <div ref={stage} className={cn('space-y-6', STAGE)}>
        <Big label="Time left" className={cn(t.over && 'text-danger')}>{active ? clock(Math.ceil(t.now / 1000) * 1000) : clock(total)}</Big>
        {t.over && <p role="alert" className="text-center font-semibold text-danger">Time is up.</p>}
        <div className="mx-auto h-1.5 w-full max-w-md overflow-hidden rounded bg-surface" aria-hidden="true"><div className="h-full bg-primary" style={{ width: `${active && total ? Math.min(100, (t.now / total) * 100) : 100}%` }} /></div>
        {!active && (
          <>
            <div className="mx-auto grid max-w-xs grid-cols-3 gap-2">
              {([['h', 'Hours', 99], ['m', 'Minutes', 59], ['s', 'Seconds', 59]] as const).map(([k, label, max]) => (
                <Field key={k} label={label} htmlFor={`cd-${k}`}><Input id={`cd-${k}`} type="number" inputMode="numeric" min={0} max={max} value={set[k]} onChange={(e) => save({ ...set, [k]: clampInt(e.target.value, 0, max) })} /></Field>
              ))}
            </div>
            <Row>{[1, 3, 5, 10, 15, 20, 30, 45, 60].map((m) => <Button key={m} size="sm" onClick={() => { save({ h: Math.floor(m / 60), m: m % 60, s: 0 }); t.start(m * 60000, sound); }}>{m} min</Button>)}</Row>
          </>
        )}
        <Row>
          <Button variant="primary" disabled={!active && !total} onClick={toggle} icon={t.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{t.running ? 'Pause' : t.over ? 'Again' : t.now ? 'Go on' : 'Start'}</Button>
          <Button disabled={!active} onClick={t.reset} icon={<RotateCcw className="h-4 w-4" />}>Reset</Button>
          <FullScreen target={stage} />
        </Row>
      </div>
      <Row className="mt-5"><Checkbox label="Ring at the end" checked={sound} disabled={active} onChange={(e) => setSound(e.target.checked)} /></Row>
    </Panel>
  );
}

/* ---- Pomodoro and intervals: a list of steps, one after the other ---- */
interface Step { name: string; secs: number; rest?: boolean }
function useSteps(steps: Step[], onStep: (i: number) => void) {
  const [st, set] = useState({ i: 0, end: 0, left: 0 });
  const running = st.end > 0;
  const now = running ? Math.max(0, st.end - Date.now()) : st.left;
  const go = (i: number, late = 0) => {
    if (i >= steps.length) return set({ i: steps.length, end: 0, left: 0 });
    set({ i, end: Date.now() - late + steps[i].secs * 1000, left: 0 });
  };
  const next = () => { const i = st.i + 1; const late = Math.min(0, st.end - Date.now()); onStep(i); go(i, -late); };
  useTick(running, 0, () => { if (st.end && Date.now() >= st.end) next(); });
  return { i: st.i, now, running, idle: !running && !st.left, done: st.i >= steps.length, start: () => { audio(); if (st.left) set({ i: st.i, end: Date.now() + st.left, left: 0 }); else { onStep(0); go(0); } }, pause: () => set({ i: st.i, end: 0, left: now }), skip: () => { onStep(st.i + 1); go(st.i + 1); }, reset: () => set({ i: 0, end: 0, left: 0 }) };
}
const NumberField = ({ label, id, value, min, max, onChange }: { label: string; id: string; value: number; min: number; max: number; onChange: (n: number) => void }) => <Field label={label} htmlFor={id}><Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value || ''} onChange={(e) => onChange(clampInt(e.target.value, 0, max))} onBlur={() => value < min && onChange(min)} /></Field>;

export function Pomodoro() {
  const [o, save] = useStored('pomodoro', { work: 25, short: 5, long: 15, n: 4 });
  const [today, setToday] = useStored('pomodoro-done', { day: '', n: 0 });
  const day = new Date().toLocaleDateString('en-CA');
  const steps = useMemo<Step[]>(() => Array.from({ length: Math.max(1, o.n) * 2 }, (_, i) => (i % 2 ? { name: i === Math.max(1, o.n) * 2 - 1 ? 'Long break' : 'Short break', secs: Math.max(1, i === Math.max(1, o.n) * 2 - 1 ? o.long : o.short) * 60, rest: true } : { name: `Focus ${i / 2 + 1} of ${Math.max(1, o.n)}`, secs: Math.max(1, o.work) * 60 })), [o]);
  const t = useSteps(steps, (i) => { if (i) ring(0, 2); if (i % 2 === 1) setToday((d) => ({ day, n: d.day === day ? d.n + 1 : 1 })); });
  const step = steps[Math.min(t.i, steps.length - 1)];
  const shown = t.idle ? (t.done ? 0 : steps[t.i].secs * 1000) : t.now;
  useTitle(t.running ? `${clock(Math.ceil(shown / 1000) * 1000)} – ${step.name}` : null);
  useKey((e) => { if (e.key !== ' ') return; if (t.running) t.pause(); else if (t.done) t.reset(); else t.start(); return true; });
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <p aria-live="polite" className={cn('text-center text-lg font-semibold', step.rest ? 'text-success' : 'text-ink')}>{t.done ? 'All done. Well worked.' : step.name}</p>
      <Big label="Time left">{clock(Math.ceil(shown / 1000) * 1000)}</Big>
      <div className="flex justify-center gap-1.5" aria-hidden="true">{steps.filter((x) => !x.rest).map((_, i) => <span key={i} className={cn('h-2 w-8 rounded', i * 2 < t.i ? 'bg-primary' : 'bg-line')} />)}</div>
      <Row>
        <Button variant="primary" onClick={() => (t.running ? t.pause() : t.done ? t.reset() : t.start())} icon={t.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{t.running ? 'Pause' : t.done ? 'New round' : t.idle ? 'Start' : 'Go on'}</Button>
        <Button disabled={!t.running} onClick={t.skip} icon={<SkipForward className="h-4 w-4" />}>Skip</Button>
        <Button disabled={t.idle && !t.i} onClick={t.reset} icon={<RotateCcw className="h-4 w-4" />}>Reset</Button>
      </Row>
      <Hint>Focus rounds finished today: {today.day === day ? today.n : 0}</Hint>
      {t.idle && !t.i && (
        <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
          <NumberField id="pw" label="Focus (min)" min={1} max={240} value={o.work} onChange={(work) => save({ ...o, work })} />
          <NumberField id="ps" label="Short break" min={1} max={120} value={o.short} onChange={(short) => save({ ...o, short })} />
          <NumberField id="pl" label="Long break" min={1} max={240} value={o.long} onChange={(long) => save({ ...o, long })} />
          <NumberField id="pn" label="Rounds" min={1} max={12} value={o.n} onChange={(n) => save({ ...o, n })} />
        </div>
      )}
    </Panel>
  );
}

export function IntervalTimer() {
  const [o, save] = useStored('interval', { ready: 10, work: 20, rest: 10, rounds: 8, sets: 1, between: 60 });
  const steps = useMemo<Step[]>(() => {
    const out: Step[] = o.ready ? [{ name: 'Get ready', secs: o.ready, rest: true }] : [];
    const [sets, rounds] = [Math.max(1, o.sets), Math.max(1, o.rounds)];
    for (let s = 1; s <= sets; s++) for (let r = 1; r <= rounds; r++) {
      out.push({ name: `Work ${r} of ${rounds}${sets > 1 ? `, set ${s} of ${sets}` : ''}`, secs: Math.max(1, o.work) });
      if (r < rounds ? o.rest : s < sets && o.between) out.push({ name: r < rounds ? 'Rest' : 'Rest between sets', secs: r < rounds ? o.rest : o.between, rest: true });
    }
    return out;
  }, [o]);
  const total = steps.reduce((a, s) => a + s.secs, 0);
  const t = useSteps(steps, (i) => (i >= steps.length ? void ring(0, 2) : steps[i].rest ? void beep(520, 0.35) : void beep(1040, 0.5)));
  const counted = useRef('');
  const step = steps[Math.min(t.i, steps.length - 1)];
  const secs = Math.ceil(t.now / 1000);
  useEffect(() => { const key = `${t.i}:${secs}`; if (t.running && secs <= 3 && secs > 0 && counted.current !== key) { counted.current = key; beep(780, 0.09); } }, [t.i, t.running, secs]);
  useWake(t.running);
  useTitle(t.running ? `${secs} – ${step.name}` : null);
  useKey((e) => { if (e.key !== ' ') return; if (t.running) t.pause(); else if (t.done) t.reset(); else t.start(); return true; });
  const stage = useRef<HTMLDivElement>(null);
  const field = (k: keyof typeof o, label: string, min: number, max: number) => <NumberField key={k} id={`iv-${k}`} label={label} min={min} max={max} value={o[k]} onChange={(n) => save({ ...o, [k]: n })} />;
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <div ref={stage} className={cn('space-y-6 rounded-md py-4', STAGE, t.running && (step.rest ? 'bg-success/10' : 'bg-primary/10'))}>
        <p aria-live="assertive" className="text-center text-lg font-semibold text-ink">{t.done ? 'Finished' : step.name}</p>
        <Big label="Time left">{t.idle ? clock(t.done ? 0 : total * 1000) : clock(secs * 1000)}</Big>
        <Hint>{t.idle ? `${clock(total * 1000)} in all, ${plural(steps.filter((s) => !s.rest).length, 'interval')}` : `${clock(secs * 1000 + steps.slice(t.i + 1).reduce((a, s) => a + s.secs, 0) * 1000)} left in all${steps[t.i + 1] ? `. Next: ${steps[t.i + 1].name}` : ''}`}</Hint>
        <Row>
          <Button variant="primary" onClick={() => (t.running ? t.pause() : t.done ? t.reset() : t.start())} icon={t.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{t.running ? 'Pause' : t.done ? 'Again' : t.idle ? 'Start' : 'Go on'}</Button>
          <Button disabled={!t.running} onClick={t.skip} icon={<SkipForward className="h-4 w-4" />}>Skip</Button>
          <Button disabled={t.idle && !t.i} onClick={t.reset} icon={<RotateCcw className="h-4 w-4" />}>Reset</Button>
          <FullScreen target={stage} />
        </Row>
      </div>
      {t.idle && !t.i && (
        <>
          <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-3">{field('work', 'Work (s)', 1, 3600)}{field('rest', 'Rest (s)', 0, 3600)}{field('rounds', 'Rounds', 1, 99)}{field('sets', 'Sets', 1, 20)}{field('between', 'Between sets (s)', 0, 3600)}{field('ready', 'Get ready (s)', 0, 120)}</div>
          <Row>
            <Button size="sm" onClick={() => save({ ready: 10, work: 20, rest: 10, rounds: 8, sets: 1, between: 60 })}>Tabata 20/10</Button>
            <Button size="sm" onClick={() => save({ ready: 10, work: 40, rest: 20, rounds: 10, sets: 1, between: 60 })}>HIIT 40/20</Button>
            <Button size="sm" onClick={() => save({ ready: 10, work: 60, rest: 0, rounds: 10, sets: 1, between: 0 })}>EMOM 10</Button>
            <Button size="sm" onClick={() => save({ ready: 10, work: 180, rest: 60, rounds: 12, sets: 1, between: 0 })}>Boxing 3/1</Button>
          </Row>
        </>
      )}
    </Panel>
  );
}

/* ---- Clocks ---- */
export function OnlineClock() {
  const [o, save] = useStored('clock', { h12: false, secs: true, date: true, face: false });
  const stage = useRef<HTMLDivElement>(null);
  useTick(true, 0);
  const d = new Date();
  const h = d.getHours();
  const t = `${o.h12 ? h % 12 || 12 : pad(h)}:${pad(d.getMinutes())}${o.secs ? `:${pad(d.getSeconds())}` : ''}`;
  const s = d.getSeconds() + d.getMilliseconds() / 1000;
  const hand = (deg: number, len: number, w: number, c: string) => <line x1="100" y1="100" x2={100 + len * Math.sin((deg * Math.PI) / 180)} y2={100 - len * Math.cos((deg * Math.PI) / 180)} stroke={c} strokeWidth={w} strokeLinecap="round" />;
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <div ref={stage} className={cn('space-y-5', STAGE)}>
        {o.face && (
          <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[18rem] text-ink" role="img" aria-label={`Clock showing ${t}`}>
            <circle cx="100" cy="100" r="96" fill="none" stroke="currentColor" strokeWidth="3" />
            {Array.from({ length: 60 }, (_, i) => <line key={i} x1={100 + (i % 5 ? 90 : 83) * Math.sin((i * Math.PI) / 30)} y1={100 - (i % 5 ? 90 : 83) * Math.cos((i * Math.PI) / 30)} x2={100 + 93 * Math.sin((i * Math.PI) / 30)} y2={100 - 93 * Math.cos((i * Math.PI) / 30)} stroke="currentColor" strokeWidth={i % 5 ? 1 : 3} />)}
            {hand(((h % 12) + d.getMinutes() / 60) * 30, 50, 6, 'currentColor')}
            {hand((d.getMinutes() + s / 60) * 6, 74, 4, 'currentColor')}
            {o.secs && hand(Math.floor(s) * 6, 82, 1.5, 'rgb(var(--danger))')}
          </svg>
        )}
        <Big label="Time now">{t}{o.h12 && <span className="ml-2 text-[0.4em]">{h < 12 ? 'AM' : 'PM'}</span>}</Big>
        {o.date && <p className="text-center text-lg text-muted">{d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>}
        <Hint>{Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}</Hint>
      </div>
      <Row className="gap-4">
        <Checkbox label="12 hours" checked={o.h12} onChange={(e) => save({ ...o, h12: e.target.checked })} />
        <Checkbox label="Seconds" checked={o.secs} onChange={(e) => save({ ...o, secs: e.target.checked })} />
        <Checkbox label="Date" checked={o.date} onChange={(e) => save({ ...o, date: e.target.checked })} />
        <Checkbox label="Dial" checked={o.face} onChange={(e) => save({ ...o, face: e.target.checked })} />
        <FullScreen target={stage} />
      </Row>
    </Panel>
  );
}

// Browsers list some places under the names they had decades ago.
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'America/Godthab': 'America/Nuuk', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'Africa/Asmera': 'Africa/Asmara', 'Pacific/Truk': 'Pacific/Chuuk', 'Pacific/Ponape': 'Pacific/Pohnpei' };
const known = (z: string) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
/** Every zone, and more cities as "zone|City". */
const zones = () => {
  const own = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? Object.keys(CITIES);
  const all = [...new Set([...own.map((z) => RENAMED[z] ?? z), ...Object.keys(CITIES)])].filter(known);
  return [...all, ...Object.entries(CITIES).flatMap(([z, c]) => c.split(' ').map((x) => `${z}|${x}`))];
};
const placeName = (z: string) => z.split(/[/|]/).pop()!.replace(/_/g, ' ');
/** Minutes a zone is ahead of UTC at a moment. */
export function offsetOf(zone: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}
export function WorldClock() {
  const all = useMemo(zones, []);
  const [list, save] = useStored('world-clock', ['Europe/London', 'America/New_York', 'Asia/Kolkata', 'Asia/Tokyo'], (v) => Array.isArray(v) && v.every((z) => known(String(z).split('|')[0])));
  const [q, setQ] = useState('');
  const [move, setMove] = useState(0);
  useTick(true, 1000);
  const at = new Date(Date.now() + move * 60000);
  const here = -at.getTimezoneOffset();
  const first = (z: string) => placeName(z).toLowerCase().startsWith(q.trim().toLowerCase());
  const hit = q.trim() ? all.filter((z) => z.toLowerCase().replace(/[_/|]/g, ' ').includes(q.trim().toLowerCase()) && !list.includes(z)).sort((a, b) => Number(first(b)) - Number(first(a))).slice(0, 6) : [];
  const diff = (m: number) => { const d = m - here; const a = Math.abs(d); return d === 0 ? 'same time as you' : `${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''} h ${d > 0 ? 'ahead' : 'behind'}`; };
  return (
    <Panel bodyClassName="space-y-5">
      <Field label="Add a city" htmlFor="wc-q" hint="Type a large city or a region, such as Paris or Sydney.">
        <Input id="wc-q" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hit[0]) { save([...list, hit[0]]); setQ(''); } }} />
      </Field>
      {q.trim() && <Row className="justify-start">{hit.length ? hit.map((z) => <Button key={z} size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { save([...list, z]); setQ(''); }}>{placeName(z)}</Button>) : <span className="text-sm text-muted">No such place in the list. Try the largest city nearby.</span>}</Row>}
      <ul className="divide-y divide-line border-y border-line">
        {list.map((k) => {
          const z = k.split('|')[0];
          const o = offsetOf(z, at);
          const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: 'numeric', hourCycle: 'h23' }).format(at));
          return (
            <li key={k} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{placeName(k)}</p>
                <p className="text-xs text-muted">{at.toLocaleDateString('en-GB', { timeZone: z, weekday: 'short', day: 'numeric', month: 'short' })}, {diff(o)}, UTC{o < 0 ? '-' : '+'}{Math.floor(Math.abs(o) / 60)}{o % 60 ? `:${pad(Math.abs(o) % 60)}` : ''}</p>
              </div>
              <span className="text-xs text-muted">{hour >= 9 && hour < 17 ? 'office hours' : hour < 7 || hour >= 22 ? 'night' : ''}</span>
              <span className="font-mono text-2xl tabular-nums text-ink">{at.toLocaleTimeString('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' })}</span>
              <IconButton label={`Remove ${placeName(k)}`} size="sm" onClick={() => save(list.filter((x) => x !== k))}><X className="h-3.5 w-3.5" /></IconButton>
            </li>
          );
        })}
      </ul>
      <Field label={move ? `${move > 0 ? '+' : '-'}${clock(Math.abs(move) * 60000).replace(/:00$/, '')} from now` : 'Look at another time'} htmlFor="wc-move">
        <input id="wc-move" type="range" min={-720} max={720} step={15} value={move} onChange={(e) => setMove(Number(e.target.value))} className="w-full" />
      </Field>
      {move !== 0 && <Row><Button size="sm" onClick={() => setMove(0)}>Back to now</Button></Row>}
    </Panel>
  );
}

/* ---- Chess clock ---- */
export function ChessClock() {
  const [o, save] = useStored('chess-clock', { min: 10, inc: 5, mode: 'f' });
  const fresh = () => ({ left: [o.min * 60000, o.min * 60000], moves: [0, 0], turn: -1, from: 0, over: -1 });
  const [g, set] = useState(fresh);
  const live = g.turn >= 0 && g.from > 0;
  // With a delay (US), the first seconds of each move are free.
  const used = () => Math.max(0, performance.now() - g.from - (o.mode === 'd' ? o.inc * 1000 : 0));
  const left = (i: number) => Math.max(0, g.left[i] - (live && g.turn === i ? used() : 0));
  useTick(live, 0, () => { if (live && left(g.turn) <= 0) { ring(0, 2); set({ ...g, left: g.left.map((x, i) => (i === g.turn ? 0 : x)), over: g.turn, from: 0 }); } });
  useWake(live);
  const press = (i: number) => {
    audio();
    if (g.over >= 0 || (g.turn >= 0 && (g.turn !== i || !g.from))) return;
    beep(420, 0.04);
    if (g.turn < 0) return set({ ...g, turn: 1 - i, from: performance.now() });
    set({ ...g, left: g.left.map((x, k) => (k === i ? left(i) + (o.mode === 'f' ? o.inc * 1000 : 0) : x)), moves: g.moves.map((m, k) => (k === i ? m + 1 : m)), turn: 1 - i, from: performance.now() });
  };
  const pause = () => set(live ? { ...g, left: [left(0), left(1)], from: 0 } : { ...g, from: performance.now() });
  useKey((e) => { if (e.key === ' ') press(g.turn >= 0 ? g.turn : 0); else if (e.key.toLowerCase() === 'p' && g.turn >= 0 && g.over < 0) pause(); else return; return true; });
  const show = (ms: number) => (ms < 20000 ? clock(ms, 1) : clock(Math.ceil(ms / 1000) * 1000));
  return (
    <Panel bodyClassName="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <button key={i} type="button" onClick={() => press(i)} aria-label={`Player ${i + 1}, ${show(left(i))}. Press after your move.`} className={cn('touch-manipulation select-none rounded-md border px-4 py-10 text-center transition-colors', g.over === i ? 'border-danger bg-danger/10' : g.turn === i ? 'border-primary bg-primary/15' : 'border-line bg-surface', i === 0 && 'max-sm:rotate-180')}>
            <span className="block text-sm text-muted">Player {i + 1}, {plural(g.moves[i], 'move')}</span>
            <span className="mt-2 block font-mono text-5xl tabular-nums text-ink">{show(left(i))}</span>
            <span className="mt-2 block text-sm font-medium text-danger">{g.over === i ? 'Time over' : '\u00a0'}</span>
          </button>
        ))}
      </div>
      <Row>
        <Button disabled={g.turn < 0 || g.over >= 0} onClick={pause} icon={live ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{live || g.turn < 0 ? 'Pause' : 'Go on'}</Button>
        <Button onClick={() => set(fresh())} icon={<RotateCcw className="h-4 w-4" />}>Reset</Button>
      </Row>
      {g.turn < 0 && (
        <>
          <div className="mx-auto grid max-w-lg grid-cols-3 gap-3">
            <NumberField id="cc-m" label="Minutes" min={1} max={600} value={o.min} onChange={(min) => { save({ ...o, min }); set({ ...fresh(), left: [min * 60000, min * 60000] }); }} />
            <NumberField id="cc-i" label="Seconds a move" min={0} max={600} value={o.inc} onChange={(inc) => save({ ...o, inc })} />
            <Field label="They are" htmlFor="cc-k"><Select id="cc-k" value={o.mode} onChange={(e) => save({ ...o, mode: e.target.value })}><option value="f">Added (Fischer)</option><option value="d">Free (delay)</option></Select></Field>
          </div>
          <Row>{[[1, 0], [3, 2], [5, 0], [10, 5], [15, 10], [90, 30]].map(([min, inc]) => <Button key={min} size="sm" onClick={() => { save({ ...o, min, inc, mode: 'f' }); set({ ...fresh(), left: [min * 60000, min * 60000] }); }}>{min} + {inc}</Button>)}</Row>
        </>
      )}
      <Hint>{g.turn < 0 ? 'The player who does not begin presses first. ' : ''}<Key>Space</Key> ends the move, <Key>P</Key> pauses</Hint>
    </Panel>
  );
}

/* ---- Until a day ---- */
export function EventCountdown() {
  const next = new Date().getFullYear() + 1;
  const [o, save] = useStored('event', { name: `New Year ${next}`, at: `${next}-01-01T00:00` });
  useTick(true, 1000);
  const t = new Date(o.at).getTime();
  const ms = t - Date.now();
  const a = Math.floor(Math.abs(ms) / 1000);
  const parts: [number, string][] = [[Math.floor(a / 86400), noun('day')], [Math.floor(a / 3600) % 24, noun('hour')], [Math.floor(a / 60) % 60, noun('minute')], [a % 60, noun('second')]];
  // Clocks change in between, so weekdays and sleeps are counted by calendar.
  const nights = Number.isNaN(t) ? 0 : Math.round((new Date(new Date(o.at).setHours(12, 0, 0, 0)).getTime() - new Date().setHours(12, 0, 0, 0)) / 864e5);
  const stage = useRef<HTMLDivElement>(null);
  return (
    <Panel bodyClassName="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Event" htmlFor="ev-n"><Input id="ev-n" value={o.name} maxLength={80} onChange={(e) => save({ ...o, name: e.target.value })} /></Field>
        <Field label="Date and time" htmlFor="ev-d"><Input id="ev-d" type="datetime-local" value={o.at} onChange={(e) => save({ ...o, at: e.target.value })} /></Field>
      </div>
      {Number.isNaN(t) ? <p className="text-center text-sm text-muted">Choose a date.</p> : (
        <div ref={stage} className={cn('space-y-5 py-4', STAGE)}>
          <p className="text-center text-xl font-semibold text-ink">{o.name || 'Event'}{ms < 0 ? ' was' : ''}</p>
          <div className="grid w-full max-w-2xl grid-cols-4 gap-2 sm:mx-auto" role="timer">
            {parts.map(([n, w]) => <div key={w} className="rounded-md border border-line bg-surface py-4 text-center"><span className="block font-mono text-3xl tabular-nums text-ink sm:text-5xl">{n}</span><span className="text-xs text-muted">{form(n, w)}</span></div>)}
          </div>
          <p className="text-center text-sm text-muted">{ms < 0 ? 'ago' : nights === 0 ? 'Today' : nights === 1 ? 'Tomorrow' : `${plural(nights, 'sleep')} to go`}, {new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      )}
      <Row><FullScreen target={stage} /></Row>
    </Panel>
  );
}

/* ---- Alarm ---- */
export function AlarmClock() {
  const [o, save] = useStored('alarm', { at: '07:00', name: '' });
  const [due, setDue] = useState(0);
  const [on, setOn] = useState(false);
  const quiet = useRef<() => void>(() => {});
  useTick(true, 500, () => { if (due && Date.now() >= due) { setDue(0); setOn(true); } });
  useEffect(() => { if (!on) return; const go = () => { quiet.current = ring(0, 5); }; go(); const id = setInterval(go, 5000); return () => { clearInterval(id); quiet.current(); }; }, [on]);
  useWake(due > 0 || on);
  const set = () => { audio(); const [h, m] = o.at.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); setDue(d.getTime()); };
  const left = due ? due - Date.now() : 0;
  useTitle(on ? `Alarm! ${o.name}` : due ? `${clock(left)} – Alarm` : null);
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big label="Time now">{new Date().toLocaleTimeString('en-GB')}</Big>
      {on ? <p role="alert" className="text-center text-2xl font-semibold text-danger">{o.name || 'Alarm'}: it is {o.at}.</p> : due ? <p role="status" className="text-center text-muted">Rings {new Date(due).toDateString() === new Date().toDateString() ? 'today' : 'tomorrow'} at {o.at}, in {clock(left)}.</p> : (
        <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
          <Field label="Alarm at" htmlFor="al-t"><Input id="al-t" type="time" value={o.at} onChange={(e) => e.target.value && save({ ...o, at: e.target.value })} /></Field>
          <Field label="For" htmlFor="al-n"><Input id="al-n" value={o.name} maxLength={60} placeholder="Wake up" onChange={(e) => save({ ...o, name: e.target.value })} /></Field>
        </div>
      )}
      <Row>
        {on ? (<><Button variant="primary" onClick={() => setOn(false)}>Stop</Button><Button onClick={() => { setOn(false); setDue(Date.now() + 5 * 60000); }}>5 more minutes</Button></>) : due ? <Button onClick={() => setDue(0)}>Switch off</Button> : <Button variant="primary" onClick={set}>Set alarm</Button>}
        {!on && <Button onClick={() => ring(0, 1)}>Test the sound</Button>}
      </Row>
      <Hint>Keep this tab open, the sound on and the computer awake.</Hint>
    </Panel>
  );
}

/* ---- Several timers ---- */
interface Kitchen { id: number; name: string; secs: number; end: number; left: number }
export function MultiTimer() {
  const [list, set] = useStored<Kitchen[]>('timers', [{ id: 1, name: 'Pasta', secs: 540, end: 0, left: 540000 }, { id: 2, name: 'Eggs', secs: 420, end: 0, left: 420000 }], (v) => Array.isArray(v) && v.every((x) => typeof x?.left === 'number'));
  const [f, setF] = useState({ name: '', min: '10' });
  useTick(list.some((t) => t.end), 200, () => { if (list.some((t) => t.end && Date.now() >= t.end)) { ring(0, 4); set(list.map((t) => (t.end && Date.now() >= t.end ? { ...t, end: 0, left: 0 } : t))); } });
  const put = (id: number, p: Partial<Kitchen>) => set(list.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const secs = Math.round(Number(f.min.replace(',', '.')) * 60);
  return (
    <Panel bodyClassName="space-y-5">
      <form className="grid grid-cols-[1fr_6rem_auto] items-end gap-2" onSubmit={(e) => { e.preventDefault(); audio(); if (secs > 0 && secs < 360000) { set([...list, { id: Date.now(), name: f.name.trim() || `Timer ${list.length + 1}`, secs, end: Date.now() + secs * 1000, left: 0 }]); setF({ name: '', min: f.min }); } }}>
        <Field label="Name" htmlFor="mt-n"><Input id="mt-n" value={f.name} maxLength={40} placeholder="Rice" onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Minutes" htmlFor="mt-m"><Input id="mt-m" inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></Field>
        <Button type="submit" variant="primary" disabled={!(secs > 0 && secs < 360000)}>Start</Button>
      </form>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((t) => {
          const left = t.end ? Math.max(0, t.end - Date.now()) : t.left;
          return (
            <li key={t.id} className={cn('rounded-md border p-4', !left ? 'border-danger bg-danger/10' : 'border-line bg-surface')}>
              <div className="flex items-center justify-between gap-2"><span className="truncate font-medium text-ink">{t.name}</span><IconButton size="sm" label={`Remove ${t.name}`} onClick={() => set(list.filter((x) => x.id !== t.id))}><X className="h-3.5 w-3.5" /></IconButton></div>
              <p className="my-2 font-mono text-4xl tabular-nums text-ink">{clock(Math.ceil(left / 1000) * 1000)}</p>
              <div className="flex gap-2">
                {left > 0 && <Button size="sm" onClick={() => { audio(); put(t.id, t.end ? { end: 0, left } : { end: Date.now() + left }); }}>{t.end ? 'Pause' : 'Start'}</Button>}
                <Button size="sm" onClick={() => put(t.id, { end: 0, left: t.secs * 1000 })}>Reset</Button>
                <Button size="sm" onClick={() => put(t.id, t.end ? { end: t.end + 60000 } : { left: left + 60000 })}>+1 min</Button>
              </div>
              {!left && <p role="alert" className="mt-2 text-sm font-medium text-danger">{t.name} is done.</p>}
            </li>
          );
        })}
      </ul>
      {!list.length && <Hint>No timers yet. Name one, set the minutes and start it.</Hint>}
    </Panel>
  );
}

/* ---- Breathing ---- */
const BREATH: Record<string, [string, number[]]> = { box: ['Box breathing 4-4-4-4', [4, 4, 4, 4]], '478': ['Relaxing 4-7-8', [4, 7, 8, 0]], coherent: ['Even, 5.5 breaths a minute', [5.5, 0, 5.5, 0]], long: ['Long out-breath 4-6', [4, 0, 6, 0]] };
export function Breathing() {
  const [k, setK] = useStored('breathing', 'box', (v) => String(v) in BREATH);
  const [from, setFrom] = useState(0);
  useTick(from > 0);
  useWake(from > 0);
  const p = BREATH[k][1];
  const cycle = p.reduce((a, b) => a + b, 0);
  const t = from ? (performance.now() - from) / 1000 : 0;
  let x = t % cycle;
  let i = 0;
  while (x >= p[i] && i < 3) x -= p[i++];
  const size = !from ? 0.45 : i === 0 ? 0.45 + 0.55 * (x / p[0]) : i === 1 ? 1 : i === 2 ? 1 - 0.55 * (x / p[2]) : 0.45;
  const word = from ? ['Breathe in', 'Hold', 'Breathe out', 'Hold'][i] : 'Ready';
  return (
    <Panel bodyClassName="space-y-6 py-6">
      <div className="flex justify-center"><Segmented label="Pattern" size="sm" value={k} onChange={(v) => { setK(v); setFrom(0); }} options={Object.keys(BREATH).map((v) => ({ value: v, label: v === 'box' ? 'Box' : v === '478' ? '4-7-8' : v === 'coherent' ? 'Even' : '4-6' }))} /></div>
      <div className="mx-auto flex aspect-square w-full max-w-xs items-center justify-center">
        <div className="flex h-full w-full items-center justify-center rounded-full bg-primary/20" style={{ transform: `scale(${size})` }}><div className="h-3/4 w-3/4 rounded-full bg-primary/40" /></div>
        <p className="absolute text-center text-xl font-semibold text-ink" aria-live="polite">{word}{from > 0 && <span aria-hidden="true" className="block font-mono text-3xl">{Math.ceil(p[i] - x)}</span>}</p>
      </div>
      <Row><Button variant="primary" onClick={() => setFrom(from ? 0 : performance.now())}>{from ? 'Stop' : 'Start'}</Button></Row>
      <Hint>{BREATH[k][0]}{from ? `. ${plural(Math.floor(t / cycle), 'breath')}, ${clock(t * 1000)}` : ''}</Hint>
    </Panel>
  );
}
