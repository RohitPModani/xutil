import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, X } from 'lucide-react';
import { escapeXml } from '../specs/engine';
import { downloadBlob } from '../utils/download';
import { Button, Checkbox, CopyButton, Field, IconButton, Input, Panel, RangeInput, Segmented, Select, TextArea, cn } from '../ui';
import { FullScreen, Hint, Key, Row, beep, clock, plural, useKey, useStored, useTick, useWake } from './kit';
import { bestMove, drop, four, fourMove, layMines, lifeStep, opened, pendulum, pendulumEnergy, slide, sortSteps, stuck, typing, winLine, type Dir, type Mark } from './logic';

/* ---- Reflexes ---- */
const CLICK_FOR = [1, 5, 10, 15, 30, 60];
function Counter({ keyOnly }: { keyOnly?: boolean }) {
  const id = keyOnly ? 'spacebar' : 'cps';
  const [secs, setSecs] = useStored(`${id}-secs`, 5, (v) => CLICK_FOR.includes(v as number));
  const [best, setBest] = useStored<Record<string, number>>(`${id}-best`, {});
  const [g, set] = useState({ n: 0, from: 0, done: false });
  const live = g.from > 0 && !g.done;
  const left = live ? Math.max(0, secs - (performance.now() - g.from) / 1000) : g.done ? 0 : secs;
  const end = () => { set((o) => ({ ...o, done: true })); setBest((b) => ({ ...b, [secs]: Math.max(b[secs] ?? 0, g.n / secs) })); };
  useTick(live, 0, () => { if (performance.now() - g.from >= secs * 1000) end(); });
  const hit = () => set((o) => (o.done ? o : o.from ? (performance.now() - o.from < secs * 1000 ? { ...o, n: o.n + 1 } : o) : { n: 1, from: performance.now(), done: false }));
  const reset = () => set({ n: 0, from: 0, done: false });
  useKey((e) => { if (e.key !== ' ' || !keyOnly) return; if (!e.repeat) hit(); return true; });
  const rate = g.done ? g.n / secs : live ? g.n / Math.max(0.5, (performance.now() - g.from) / 1000) : 0;
  return (
    <Panel bodyClassName="space-y-5">
      <div className="flex justify-center"><Segmented label="Time" size="sm" value={String(secs)} onChange={(v) => { setSecs(Number(v)); reset(); }} options={CLICK_FOR.map((s) => ({ value: String(s), label: `${s} s` }))} /></div>
      <button type="button" disabled={g.done} onPointerDown={hit} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && (!keyOnly || e.key === ' ')) hit(); } }} className="flex h-56 w-full touch-manipulation select-none flex-col items-center justify-center rounded-md border border-primary bg-primary/10 active:bg-primary/20 disabled:border-line disabled:bg-surface">
        <span className="font-mono text-6xl tabular-nums text-ink">{g.n}</span>
        <span className="mt-2 text-sm text-muted">{g.done ? 'Time is up' : live ? `${left.toFixed(1)} s left` : keyOnly ? 'Press the space bar to begin' : 'Click here to begin'}</span>
      </button>
      <p role="status" className="text-center text-sm text-ink">{g.done ? `${rate.toFixed(2)} ${keyOnly ? 'presses' : 'clicks'} a second. ` : ''}{best[secs] ? `Best in ${secs} s: ${best[secs].toFixed(2)}` : ''}</p>
      <Row><Button disabled={!g.n} onClick={reset}>Again</Button></Row>
    </Panel>
  );
}
export const ClickSpeed = () => <Counter />;
export const SpacebarCounter = () => <Counter keyOnly />;

export function ReactionTime() {
  const [s, set] = useState<{ at: 'idle' | 'wait' | 'go' | 'early' | 'shown'; from: number; ms: number }>({ at: 'idle', from: 0, ms: 0 });
  const [all, setAll] = useState<number[]>([]);
  const [best, setBest] = useStored('reaction-best', 0);
  useEffect(() => { if (s.at !== 'wait') return; const id = setTimeout(() => requestAnimationFrame(() => set({ at: 'go', from: performance.now(), ms: 0 })), 1200 + Math.random() * 3000); return () => clearTimeout(id); }, [s.at]);
  const hit = (t: number) => { if (s.at === 'wait') set({ ...s, at: 'early' }); else if (s.at === 'go') { const ms = Math.max(1, t - s.from); set({ at: 'shown', from: 0, ms }); setAll((a) => [...a, ms]); if (!best || ms < best) setBest(ms); } else set({ at: 'wait', from: 0, ms: 0 }); };
  useKey((e) => { if (e.key !== ' ') return; if (!e.repeat) hit(e.timeStamp); return true; });
  const avg = all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0;
  return (
    <Panel bodyClassName="space-y-5">
      <button type="button" onPointerDown={(e) => hit(e.timeStamp)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hit(e.timeStamp); } }} className={cn('flex h-72 w-full touch-manipulation select-none flex-col items-center justify-center rounded-md text-center text-white', s.at === 'go' ? 'bg-green-700' : s.at === 'wait' ? 'bg-red-700' : 'bg-sky-800')}>
        <span className="text-3xl font-semibold">{{ idle: 'Click to start', wait: 'Wait for green …', go: 'Now!', early: 'Too early', shown: `${Math.round(s.ms)} ms` }[s.at]}</span>
        <span className="mt-2 text-sm">{s.at === 'early' || s.at === 'shown' ? 'Click to go on' : s.at === 'idle' ? 'When red turns green, click as fast as you can' : ''}</span>
      </button>
      <p role="status" className="text-center text-sm text-ink">{all.length ? `Average of ${all.length}: ${Math.round(avg)} ms. ` : ''}{best ? `Best ever: ${Math.round(best)} ms.` : ''}</p>
      <Row><Button disabled={!all.length} onClick={() => { setAll([]); set({ at: 'idle', from: 0, ms: 0 }); }}>Start again</Button></Row>
    </Panel>
  );
}

const TEXTS = [
  'The harbour was quiet that morning. A single boat moved slowly past the lighthouse, and the gulls followed it as if they expected breakfast. Nobody on the pier spoke, because there was nothing to add.',
  'Good bread needs only flour, water, salt and time. The last of these is the one that people forget. If you let the dough rest overnight, it does most of the work while you sleep.',
  'Maps are never quite true. The world is round and paper is flat, so every map must stretch something. A careful reader asks what was stretched, and why the maker thought that it did not matter.',
  'When the train stopped between two stations, the passengers looked up from their books. After ten minutes they began to talk. After twenty, somebody shared a bag of oranges, and the delay was forgiven.',
  'A garden teaches patience better than any book. You plant a seed, you water the bare ground, and for days you see nothing at all. Then one morning there is a thin green line, and you feel oddly proud.',
  'The old clock in the hall ran seven minutes fast. Everyone in the house knew it and did the sum without thinking. Only visitors arrived early, and they were always given tea for their trouble.',
];
const WORDS = 'the of and to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world'.split(' ');
export function TypingSpeed() {
  const [mode, setMode] = useStored('typing-mode', 'text', (v) => v === 'text' || v === 'words' || v === 'own');
  const [own, setOwn] = useState('');
  const make = (m: string, o = own) => (m === 'own' ? o.trim().replace(/\s+/g, ' ').slice(0, 3000) : m === 'words' ? Array.from({ length: 50 }, () => WORDS[Math.floor(Math.random() * WORDS.length)]).join(' ') : TEXTS[Math.floor(Math.random() * TEXTS.length)]);
  const [goal, setGoal] = useState(() => make(mode));
  const [g, set] = useState({ typed: '', wrong: 0, from: 0, ms: 0 });
  const [best, setBest] = useStored('typing-best', 0);
  const box = useRef<HTMLTextAreaElement>(null);
  const done = g.ms > 0;
  useTick(g.from > 0 && !done, 200);
  const ms = done ? g.ms : g.from ? performance.now() - g.from : 0;
  const r = typing(goal, g.typed, g.wrong, ms);
  const fresh = (m = mode, o = own) => { setGoal(make(m, o)); set({ typed: '', wrong: 0, from: 0, ms: 0 }); setTimeout(() => box.current?.focus(), 0); };
  const input = (v: string) => {
    if (done || !goal) return;
    // Smart quotes and dashes of phone keyboards count as the plain ones.
    const t = v.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\n/g, ' ').slice(0, goal.length);
    const from = g.from || performance.now();
    let wrong = g.wrong;
    if (t.length > g.typed.length) for (let i = g.typed.length; i < t.length; i++) if (t[i] !== goal[i]) wrong++;
    const end = t.length === goal.length ? Math.max(1, performance.now() - from) : 0;
    set({ typed: t, wrong, from, ms: end });
    if (end) { const x = typing(goal, t, wrong, end); if (x.accuracy >= 90 && x.wpm > best) setBest(x.wpm); }
  };
  return (
    <Panel bodyClassName="space-y-5">
      <Row><Segmented label="Text" size="sm" value={mode} onChange={(m) => { setMode(m); fresh(m); }} options={[{ value: 'text', label: 'Sentences' }, { value: 'words', label: 'Common words' }, { value: 'own', label: 'Your text' }]} /></Row>
      {mode === 'own' && <Field label="Your text" htmlFor="ty-o"><TextArea id="ty-o" rows={3} mono={false} value={own} onChange={(e) => { setOwn(e.target.value); setGoal(make('own', e.target.value)); set({ typed: '', wrong: 0, from: 0, ms: 0 }); }} /></Field>}
      <div className="relative rounded-md border border-line bg-surface p-4 focus-within:border-primary" onClick={() => box.current?.focus()}>
        <p className="whitespace-pre-wrap break-words font-mono text-lg leading-relaxed" aria-label={goal}>{[...goal].map((c, i) => <span key={i} aria-hidden="true" className={cn(i < g.typed.length ? (g.typed[i] === c ? 'text-success' : 'bg-danger/25 text-danger') : 'text-muted', i === g.typed.length && !done && 'rounded bg-primary/30 text-ink')}>{c}</span>)}</p>
        <textarea ref={box} aria-label="Type the text here" value={g.typed} onChange={(e) => input(e.target.value)} onPaste={(e) => e.preventDefault()} autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} className="absolute inset-0 h-full w-full cursor-text resize-none opacity-0" />
      </div>
      <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">{([['Words a minute', Math.round(r.wpm)], ['Accuracy', `${r.accuracy.toFixed(1)}%`], ['Time', clock(ms, 1)], ['Best', best ? Math.round(best) : '–']] as const).map(([l, v]) => <div key={l} className="rounded-md border border-line py-2"><span className="block text-xs text-muted">{l}</span><span className="font-mono text-xl tabular-nums text-ink">{v}</span></div>)}</div>
      {done && <p role="status" className="text-center text-sm font-medium text-ink">Done: {Math.round(r.wpm)} words a minute with {r.accuracy.toFixed(1)}% accuracy.</p>}
      <Row><Button variant={done ? 'primary' : 'secondary'} onClick={() => fresh()}>{done ? 'Next text' : 'Another text'}</Button></Row>
      <Hint>Click the text and type. The time starts with the first letter.</Hint>
    </Panel>
  );
}

export function AimTrainer() {
  const GOAL = 30;
  const [g, set] = useState({ n: 0, miss: 0, from: 0, ms: 0, x: 50, y: 50 });
  const [best, setBest] = useStored('aim-best', 0);
  const next = () => ({ x: 6 + Math.random() * 88, y: 10 + Math.random() * 80 });
  const live = g.from > 0 && !g.ms;
  useTick(live, 100);
  const hit = () => { if (g.ms) return; const n = g.from ? g.n + 1 : 0; const from = g.from || performance.now(); const ms = n >= GOAL ? performance.now() - from : 0; if (ms && (!best || ms / GOAL < best)) setBest(ms / GOAL); set({ ...g, n, from, ms, ...next() }); };
  return (
    <Panel bodyClassName="space-y-4">
      <div className="relative h-[50vh] min-h-72 cursor-crosshair touch-manipulation select-none overflow-hidden rounded-md border border-line bg-surface" onPointerDown={(e) => { if (live && e.target === e.currentTarget) set((o) => ({ ...o, miss: o.miss + 1 })); }}>
        {!g.ms ? <button type="button" aria-label="Target" onPointerDown={(e) => { e.stopPropagation(); hit(); }} onKeyDown={(e) => { if (e.key === 'Enter') hit(); }} className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-danger shadow" style={{ left: `${g.x}%`, top: `${g.y}%` }} /> : <div className="flex h-full flex-col items-center justify-center gap-2"><p role="status" className="text-2xl font-semibold text-ink">{Math.round(g.ms / GOAL)} ms a target</p><p className="text-sm text-muted">{((GOAL / (GOAL + g.miss)) * 100).toFixed(0)}% hits, {plural(g.miss, 'miss').replace('misss', 'misses')}</p><Button variant="primary" onClick={() => set({ n: 0, miss: 0, from: 0, ms: 0, x: 50, y: 50 })}>Again</Button></div>}
      </div>
      <p className="text-center text-sm text-muted">{g.from ? `${g.n} of ${GOAL}` : 'Hit the first target to begin'}{best ? `. Best: ${Math.round(best)} ms` : ''}</p>
    </Panel>
  );
}

export function NumberMemory() {
  const [g, set] = useState<{ len: number; num: string; at: 'idle' | 'show' | 'ask' | 'over'; said: string; from: number }>({ len: 1, num: '', at: 'idle', said: '', from: 0 });
  const [best, setBest] = useStored('memory-best', 0);
  const start = (len: number) => set({ len, num: Array.from({ length: len }, (_, i) => Math.floor(Math.random() * (i ? 10 : 9)) + (i ? 0 : 1)).join(''), at: 'show', said: '', from: performance.now() });
  const wait = 1000 + g.len * 700;
  useTick(g.at === 'show', 50, () => { if (performance.now() - g.from > wait) set((o) => ({ ...o, at: 'ask' })); });
  const answer = () => { if (g.said.trim() === g.num) { setBest(Math.max(best, g.len)); start(g.len + 1); } else set({ ...g, at: 'over' }); };
  return (
    <Panel bodyClassName="space-y-6 py-10 text-center">
      {g.at === 'show' && <><p className="break-all font-mono text-5xl tabular-nums text-ink">{g.num}</p><div className="mx-auto h-1.5 max-w-xs overflow-hidden rounded bg-surface"><div className="h-full bg-primary" style={{ width: `${100 - Math.min(100, ((performance.now() - g.from) / wait) * 100)}%` }} /></div></>}
      {g.at === 'ask' && <form className="mx-auto max-w-xs space-y-3" onSubmit={(e) => { e.preventDefault(); answer(); }}><Field label="Which number was it?" htmlFor="nm-a"><Input id="nm-a" mono autoFocus inputMode="numeric" autoComplete="off" value={g.said} onChange={(e) => set({ ...g, said: e.target.value.replace(/\D/g, '') })} /></Field><Button type="submit" variant="primary">Check</Button></form>}
      {g.at === 'over' && <div role="status" className="space-y-1 text-sm text-ink"><p>It was <strong className="font-mono">{g.num}</strong>, you wrote <strong className="font-mono">{g.said || 'nothing'}</strong>.</p><p>You remembered {plural(g.len - 1, 'digit')}.</p></div>}
      {(g.at === 'idle' || g.at === 'over') && <Row><Button variant="primary" onClick={() => start(1)}>{g.at === 'over' ? 'Again' : 'Start'}</Button></Row>}
      <Hint>{best ? `Best: ${plural(best, 'digit')}. ` : ''}Most people remember about seven.</Hint>
    </Panel>
  );
}

/* ---- Counting and noting ---- */
export function TallyCounter() {
  const [list, set] = useStored('tally', [{ id: 1, name: 'Count', n: 0 }], (v) => Array.isArray(v) && v.every((x) => typeof x?.n === 'number'));
  const [step, setStep] = useStored('tally-step', 1);
  const add = (id: number, d: number) => set((l) => l.map((x) => (x.id === id ? { ...x, n: x.n + d } : x)));
  useKey((e) => { if (!list[0]) return; if (e.key === ' ' || e.key === '+' || e.key === 'ArrowUp') add(list[0].id, step); else if (e.key === '-' || e.key === 'ArrowDown') add(list[0].id, -step); else return; return true; });
  return (
    <Panel bodyClassName="space-y-5">
      <ul className={cn('grid gap-3', list.length > 1 && 'sm:grid-cols-2')}>
        {list.map((x) => (
          <li key={x.id} className="rounded-md border border-line bg-surface p-3">
            <div className="flex items-center gap-2"><Input aria-label="Name" value={x.name} maxLength={40} onChange={(e) => set(list.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)))} />{list.length > 1 && <IconButton label={`Remove ${x.name}`} onClick={() => set(list.filter((y) => y.id !== x.id))}><X className="h-4 w-4" /></IconButton>}</div>
            <button type="button" onClick={() => add(x.id, step)} aria-label={`${x.name}: ${x.n}. Add ${step}.`} className="my-3 w-full touch-manipulation select-none rounded-md bg-panel py-6 font-mono text-6xl tabular-nums text-ink active:bg-primary/20">{x.n}</button>
            <Row><Button size="sm" icon={<Minus className="h-3.5 w-3.5" />} onClick={() => add(x.id, -step)}>{step}</Button><Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => add(x.id, step)}>{step}</Button><Button size="sm" onClick={() => set(list.map((y) => (y.id === x.id ? { ...y, n: 0 } : y)))}>Reset</Button></Row>
          </li>
        ))}
      </ul>
      <Row><Button onClick={() => set([...list, { id: Date.now(), name: `Count ${list.length + 1}`, n: 0 }])}>Add a counter</Button><label className="flex items-center gap-2 text-sm text-muted">Step <Input type="number" min={1} max={1000} value={step} className="!w-20" onChange={(e) => setStep(Math.min(1000, Math.max(1, Math.round(Number(e.target.value)) || 1)))} /></label><CopyButton text={list.map((x) => `${x.name}\t${x.n}`).join('\n')} /></Row>
      <Hint><Key>Space</Key> or <Key>+</Key> adds to the first counter, <Key>-</Key> takes away. {list.length > 1 && `All together: ${list.reduce((a, x) => a + x.n, 0)}.`}</Hint>
    </Panel>
  );
}

export function Scoreboard() {
  const [t, set] = useStored('scoreboard', [{ name: 'Home', n: 0 }, { name: 'Guests', n: 0 }], (v) => Array.isArray(v) && v.length > 1 && v.every((x) => typeof x?.n === 'number'));
  const [step, setStep] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const COL = ['bg-sky-800', 'bg-red-800', 'bg-green-800', 'bg-amber-800', 'bg-purple-800', 'bg-teal-800', 'bg-pink-800', 'bg-slate-700'];
  const add = (i: number, d: number) => set(t.map((x, k) => (k === i ? { ...x, n: Math.max(0, x.n + d) } : x)));
  return (
    <Panel bodyClassName="space-y-4">
      <div ref={stage} className={cn('grid gap-3 [&:fullscreen]:h-full [&:fullscreen]:bg-canvas [&:fullscreen]:p-4', t.length > 1 && 'grid-cols-2', t.length > 4 && 'sm:grid-cols-4')}>
        {t.map((x, i) => (
          <div key={i} className={cn('flex flex-col items-center justify-center rounded-md p-3 text-white', COL[i % 8])}>
            <input aria-label={`Name of team ${i + 1}`} value={x.name} maxLength={24} onChange={(e) => set(t.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)))} className="w-full bg-transparent text-center text-lg font-semibold" />
            <button type="button" onClick={() => add(i, step)} aria-label={`${x.name}: ${x.n}. Add ${step}.`} className="w-full touch-manipulation select-none py-4 font-mono text-[clamp(3.5rem,14vw,9rem)] leading-none tabular-nums">{x.n}</button>
            <div className="flex gap-2"><button type="button" aria-label={`Take ${step} from ${x.name}`} className="h-9 w-12 rounded bg-black/25 text-xl" onClick={() => add(i, -step)}>-</button><button type="button" aria-label={`Give ${step} to ${x.name}`} className="h-9 w-12 rounded bg-black/25 text-xl" onClick={() => add(i, step)}>+</button></div>
          </div>
        ))}
      </div>
      <Row><Segmented label="Points" size="sm" value={String(step)} onChange={(v) => setStep(Number(v))} options={['1', '2', '3', '5', '10'].map((v) => ({ value: v, label: v }))} /><Button onClick={() => set(t.map((x) => ({ ...x, n: 0 })))}>Back to 0</Button><Button disabled={t.length >= 8} onClick={() => set([...t, { name: `Team ${t.length + 1}`, n: 0 }])}>Add a team</Button><Button disabled={t.length <= 2} onClick={() => set(t.slice(0, -1))}>Remove the last</Button><Button onClick={() => set([...t].reverse())}>Swap sides</Button><FullScreen target={stage} /></Row>
    </Panel>
  );
}

export function Notepad() {
  const [notes, set] = useStored('notes', [{ id: 1, text: '' }], (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x?.text === 'string'));
  const [id, setId] = useState(notes[0].id);
  const n = notes.find((x) => x.id === id) ?? notes[0];
  const title = (t: string) => t.trim().split('\n')[0].slice(0, 28) || 'Empty note';
  const words = n.text.trim() ? n.text.trim().split(/\s+/).length : 0;
  return (
    <Panel bodyClassName="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Notes">{notes.map((x) => <Button key={x.id} size="sm" variant={x.id === n.id ? 'primary' : 'secondary'} aria-pressed={x.id === n.id} onClick={() => setId(x.id)}>{title(x.text)}</Button>)}<Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { const k = Date.now(); set([...notes, { id: k, text: '' }]); setId(k); }}>New</Button></div>
      <TextArea aria-label="Note" rows={16} mono={false} value={n.text} placeholder="Write here. It is kept in this browser." onChange={(e) => set(notes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)))} />
      <Row className="justify-between"><span className="text-sm text-muted">{plural(words, 'word')}, {plural([...n.text].length, 'character')}</span><span className="flex flex-wrap gap-2"><CopyButton text={n.text} /><Button size="sm" disabled={!n.text} onClick={() => downloadBlob(n.text, `${title(n.text).replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'note'}.txt`)}>Save as file</Button><Button size="sm" variant="danger" disabled={!n.text && notes.length === 1} onClick={() => { if (n.text && !window.confirm('Delete this note?')) return; const l = notes.filter((x) => x.id !== n.id); const m = l.length ? l : [{ id: Date.now(), text: '' }]; set(m); setId(m[0].id); }}>Delete</Button></span></Row>
    </Panel>
  );
}

interface Todo { id: number; text: string; done: boolean }
export function TodoList() {
  const [list, set] = useStored<Todo[]>('todo', [], (v) => Array.isArray(v) && v.every((x) => typeof x?.text === 'string'));
  const [t, setT] = useState('');
  const [show, setShow] = useState('all');
  const add = (text: string) => { const l = text.split('\n').map((s) => s.trim()).filter(Boolean); if (l.length) set([...list, ...l.map((x, i) => ({ id: Date.now() + i, text: x.slice(0, 500), done: false }))]); setT(''); };
  const move = (i: number, d: number) => { const l = [...list]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x); set(l); };
  const open = list.filter((x) => !x.done).length;
  return (
    <Panel bodyClassName="space-y-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(t); }}><Input aria-label="New task" value={t} placeholder="What is to be done?" onChange={(e) => setT(e.target.value)} onPaste={(e) => { const x = e.clipboardData.getData('text'); if (x.includes('\n')) { e.preventDefault(); add(x); } }} /><Button type="submit" variant="primary" disabled={!t.trim()}>Add</Button></form>
      <Row className="justify-between"><span role="status" className="text-sm text-muted">{open} to do, {list.length - open} done</span><Segmented label="Show" size="sm" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'To do' }, { value: 'done', label: 'Done' }]} /></Row>
      <ul className="divide-y divide-line">{list.map((x, i) => (show === 'all' || (show === 'done') === x.done) && <li key={x.id} className="flex items-center gap-2 py-2"><Checkbox label={<span className={cn('break-words', x.done && 'text-muted line-through')}>{x.text}</span>} checked={x.done} onChange={() => set(list.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))} /><span className="ml-auto flex shrink-0">{show === 'all' && <><IconButton size="sm" label={`Move up: ${x.text}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconButton><IconButton size="sm" label={`Move down: ${x.text}`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconButton></>}<IconButton size="sm" label={`Delete: ${x.text}`} onClick={() => set(list.filter((y) => y.id !== x.id))}><X className="h-3.5 w-3.5" /></IconButton></span></li>)}</ul>
      {list.length > 0 ? <Row><CopyButton text={list.map((x) => `- [${x.done ? 'x' : ' '}] ${x.text}`).join('\n')} label="Copy as Markdown" /><Button size="sm" disabled={open === list.length} onClick={() => set(list.filter((x) => !x.done))}>Remove what is done</Button></Row> : <Hint>Paste a list with one task on each line to add them all.</Hint>}
    </Panel>
  );
}

export function Flashcards() {
  const [src, setSrc] = useStored('flashcards', 'Capital of Japan;Tokyo\nChemical symbol of gold;Au\n7 × 8;56\nWater boils at;100 °C (212 °F)');
  const cards = useMemo(() => src.split('\n').map((l) => { const m = /^(.*?)(?:\t|;| - | = )(.*)$/.exec(l.trim()); return m && m[1].trim() && m[2].trim() ? [m[1].trim(), m[2].trim()] : null; }).filter((c): c is string[] => Boolean(c)), [src]);
  const [g, set] = useState<{ todo: number[]; again: number[]; back: boolean; ok: number; round: number } | null>(null);
  const [flip, setFlip] = useState(false);
  const mix = (n: number[]) => { const a = [...n]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const start = () => set({ todo: mix(cards.map((_, i) => i)), again: [], back: false, ok: 0, round: 1 });
  const say = (ok: boolean) => { if (!g?.back) return; const [now, ...rest] = g.todo; const again = ok ? g.again : [...g.again, now]; if (rest.length) set({ ...g, todo: rest, again, back: false, ok: g.ok + Number(ok) }); else set({ todo: mix(again), again: [], back: false, ok: g.ok + Number(ok), round: g.round + 1 }); };
  useKey((e) => { if (!g || !g.todo.length) return; if (e.key === ' ') set({ ...g, back: !g.back }); else if (e.key === 'ArrowRight') say(true); else if (e.key === 'ArrowLeft') say(false); else return; return true; });
  const c = g?.todo.length ? cards[g.todo[0]] : null;
  return (
    <Panel bodyClassName="space-y-5">
      {!g ? (
        <><Field label="Cards, one on each line" htmlFor="fc-s" hint="Question and answer, separated by a semicolon, a tab or “ - ”."><TextArea id="fc-s" rows={10} mono={false} value={src} onChange={(e) => setSrc(e.target.value)} /></Field><Row><Button variant="primary" disabled={!cards.length} onClick={start}>Learn {plural(cards.length, 'card')}</Button><Checkbox label="Ask for the question" checked={flip} onChange={(e) => setFlip(e.target.checked)} /></Row></>
      ) : c ? (
        <>
          <p className="text-center text-sm text-muted">Round {g.round}: {g.todo.length} left, {g.ok} of {cards.length} known</p>
          <button type="button" onClick={() => set({ ...g, back: !g.back })} className="flex min-h-56 w-full flex-col items-center justify-center rounded-md border border-line bg-surface p-6 text-center"><span className="text-xs text-muted">{g.back ? 'Answer' : 'Question'}</span><span className="mt-2 text-2xl font-semibold text-ink">{c[Number(g.back !== flip)]}</span></button>
          <Row>{g.back ? <><Button onClick={() => say(false)}>Ask again</Button><Button variant="primary" onClick={() => say(true)}>I knew it</Button></> : <Button variant="primary" onClick={() => set({ ...g, back: true })}>Show the answer</Button>}<Button variant="ghost" onClick={() => set(null)}>Edit the cards</Button></Row>
          <Hint><Key>Space</Key> turns the card, <Key>→</Key> known, <Key>←</Key> again</Hint>
        </>
      ) : <div className="space-y-4 py-8 text-center"><p role="status" className="text-lg font-semibold text-ink">All {cards.length} known after {plural(g.round - 1, 'round')}.</p><Row><Button variant="primary" onClick={start}>Again</Button><Button onClick={() => set(null)}>Edit the cards</Button></Row></div>}
    </Panel>
  );
}

export function Teleprompter() {
  const [t, setT] = useStored('teleprompter', 'Welcome, and thank you for coming.\n\nPaste your own speech here. Set the size and the speed, then press Start and read along.\n\nThe line in the middle shows where to look.');
  const [o, save] = useStored('teleprompter-look', { size: 48, speed: 40, mirror: false });
  const [on, setOn] = useState(false);
  const [show, setShow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const last = useRef(0);
  useWake(show);
  useTick(on, 0, () => { const b = box.current; if (!b) return; const now = performance.now(); pos.current += (o.speed * Math.min(100, now - (last.current || now))) / 1000; last.current = now; b.scrollTop = pos.current; if (b.scrollTop + b.clientHeight >= b.scrollHeight - 1) setOn(false); });
  const toggle = () => { last.current = 0; pos.current = box.current?.scrollTop ?? 0; setOn(!on); };
  useKey((e) => { if (!show) return; if (e.key === ' ') toggle(); else if (e.key === 'ArrowUp') save({ ...o, speed: Math.min(300, o.speed + 5) }); else if (e.key === 'ArrowDown') save({ ...o, speed: Math.max(5, o.speed - 5) }); else return; return true; });
  const words = t.trim() ? t.trim().split(/\s+/).length : 0;
  return (
    <Panel bodyClassName="space-y-4">
      {!show ? <Field label="Your text" htmlFor="tp-t" hint={`${plural(words, 'word')}, about ${clock((words / 140) * 60000)} at a calm pace.`}><TextArea id="tp-t" rows={12} mono={false} value={t} onChange={(e) => setT(e.target.value)} /></Field> : (
        <div ref={stage} className="relative h-[60vh] overflow-hidden rounded-md bg-black text-white [&:fullscreen]:h-full"><div ref={box} className={cn('h-full overflow-y-auto px-[6%]', o.mirror && '-scale-x-100')} onClick={toggle}><div className="whitespace-pre-wrap break-words py-[28vh] font-semibold leading-snug" style={{ fontSize: o.size }}>{t}</div></div><span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/40" /></div>
      )}
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Size" htmlFor="tp-s"><RangeInput id="tp-s" label="Size" min={20} max={140} value={o.size} onChange={(size) => save({ ...o, size })} /></Field><Field label="Speed" htmlFor="tp-v"><RangeInput id="tp-v" label="Speed" min={5} max={300} value={o.speed} onChange={(speed) => save({ ...o, speed })} /></Field></div>
      <Row>{show ? <><Button variant="primary" onClick={toggle}>{on ? 'Pause' : 'Go on'}</Button><Button onClick={() => { pos.current = 0; if (box.current) box.current.scrollTop = 0; }}>To the top</Button><Button onClick={() => { setOn(false); setShow(false); }}>Edit</Button><FullScreen target={stage} /></> : <Button variant="primary" disabled={!t.trim()} onClick={() => { setShow(true); pos.current = 0; last.current = 0; setOn(true); }}>Start</Button>}<Checkbox label="Mirror (for a glass prompter)" checked={o.mirror} onChange={(e) => save({ ...o, mirror: e.target.checked })} /></Row>
      <Hint><Key>Space</Key> pauses, <Key>↑</Key> <Key>↓</Key> change the speed</Hint>
    </Panel>
  );
}

/* ---- Drawing ---- */
interface Line { c: string; w: number; p: [number, number][] }
/** A smooth path through points: curves between their middles. */
const pathOf = (p: [number, number][]) => (p.length === 1 ? `M${p[0]}l0.01 0` : `M${p[0]}${p.slice(1, -1).map(([x, y], i) => `Q${x} ${y} ${(x + p[i + 2][0]) / 2} ${(y + p[i + 2][1]) / 2}`).join('')}L${p[p.length - 1]}`);
const f1 = (n: number) => Math.round(n * 10) / 10;
function useDraw(c: string, w: number) {
  const [lines, set] = useState<Line[]>([]);
  const [undone, setUndone] = useState<Line[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState([800, 400]);
  useEffect(() => { const r = new ResizeObserver(([e]) => setBox([Math.round(e.contentRect.width), Math.round(e.contentRect.height)])); r.observe(svg.current!); return () => r.disconnect(); }, []);
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const b = svg.current!.getBoundingClientRect(); return [f1(e.clientX - b.left), f1(e.clientY - b.top)]; };
  const on = useRef(false);
  const bind = {
    onPointerDown: (e: React.PointerEvent) => { if (e.button) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ } on.current = true; const p = at(e); set((l) => [...l, { c, w, p: [p] }]); setUndone([]); },
    onPointerMove: (e: React.PointerEvent) => { if (!on.current) return; const n = e.nativeEvent; const pts = ('getCoalescedEvents' in n && n.getCoalescedEvents().length ? n.getCoalescedEvents() : [n]).map(at); set((l) => { const x = l[l.length - 1]; return x ? [...l.slice(0, -1), { ...x, p: [...x.p, ...pts] }] : l; }); },
    onPointerUp: () => { on.current = false; }, onPointerCancel: () => { on.current = false; },
  };
  const undo = () => { if (lines.length) { setUndone([...undone, lines[lines.length - 1]]); set(lines.slice(0, -1)); } };
  const redo = () => { if (undone.length) { set([...lines, undone[undone.length - 1]]); setUndone(undone.slice(0, -1)); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement).closest('input, textarea')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const body = lines.map((l, i) => <path key={i} d={pathOf(l.p)} stroke={l.c} strokeWidth={l.w} fill="none" strokeLinecap="round" strokeLinejoin="round" />);
  /** The drawing as a file; `trim` cuts it to what was drawn. */
  const source = (bg: string, trim: boolean) => { let [x, y, W, H] = [0, 0, box[0], box[1]]; if (trim && lines.length) { const all = lines.flatMap((l) => l.p.map(([a, b]) => [a, b, l.w / 2 + 4])); x = Math.min(...all.map((q) => q[0] - q[2])); y = Math.min(...all.map((q) => q[1] - q[2])); W = Math.max(...all.map((q) => q[0] + q[2])) - x; H = Math.max(...all.map((q) => q[1] + q[2])) - y; } return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${f1(W)}" height="${f1(H)}" viewBox="${f1(x)} ${f1(y)} ${f1(W)} ${f1(H)}">${bg ? `<rect x="${f1(x)}" y="${f1(y)}" width="100%" height="100%" fill="${escapeXml(bg)}"/>` : ''}${lines.map((l) => `<path d="${pathOf(l.p)}" stroke="${escapeXml(l.c)}" stroke-width="${l.w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>` }; };
  const png = async (name: string, bg: string, trim: boolean) => { const s = source(bg, trim); const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}`; await img.decode(); const k = 3; const cv = document.createElement('canvas'); [cv.width, cv.height] = [Math.ceil(s.W * k), Math.ceil(s.H * k)]; cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height); cv.toBlob((b) => b && downloadBlob(b, name), 'image/png'); };
  return { lines, set, undone, svg, bind, body, undo, redo, source, png, clear: () => { set([]); setUndone([]); } };
}
export function DrawingBoard() {
  const [c, setC] = useState('#111827');
  const [w, setW] = useState(4);
  const [bg, setBg] = useState('#ffffff');
  const d = useDraw(c, w);
  const stage = useRef<HTMLDivElement>(null);
  return (
    <Panel bodyClassName="space-y-4">
      <div ref={stage} className="[&:fullscreen]:h-full"><svg ref={d.svg} {...d.bind} role="img" aria-label="Drawing area" className="h-[60vh] w-full cursor-crosshair touch-none rounded-md border border-line" style={{ background: bg, ...(document.fullscreenElement ? { height: '100%' } : {}) }}>{d.body}</svg></div>
      <Row>{['#111827', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0284c7', '#7c3aed', '#db2777', '#ffffff'].map((x) => <button key={x} type="button" aria-label={`Colour ${x}`} aria-pressed={c === x} onClick={() => setC(x)} className={cn('h-8 w-8 rounded-full border', c === x ? 'border-ink ring-2 ring-primary' : 'border-control')} style={{ background: x }} />)}<input type="color" aria-label="Your own colour" value={c} onChange={(e) => setC(e.target.value)} className="h-8 w-10 rounded border border-line" /><Button size="sm" aria-pressed={c === bg} onClick={() => { setC(bg); setW(Math.max(w, 20)); }}>Eraser</Button></Row>
      <div className="mx-auto max-w-sm"><Field label="Width of the pen" htmlFor="db-w"><RangeInput id="db-w" label="Width of the pen" min={1} max={60} value={w} onChange={setW} /></Field></div>
      <Row><Button disabled={!d.lines.length} onClick={d.undo}>Undo</Button><Button disabled={!d.undone.length} onClick={d.redo}>Redo</Button><Button disabled={!d.lines.length} onClick={d.clear}>Clear</Button><Button variant="primary" disabled={!d.lines.length} onClick={() => void d.png('drawing.png', bg, false)}>Save PNG</Button><Button disabled={!d.lines.length} onClick={() => downloadBlob(d.source(bg, false).svg, 'drawing.svg', 'image/svg+xml')}>Save SVG</Button><label className="flex items-center gap-2 text-sm text-muted">Paper <input type="color" aria-label="Colour of the paper" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-10 rounded border border-line" /></label><FullScreen target={stage} /></Row>
    </Panel>
  );
}
export function SignaturePad() {
  const [c, setC] = useState('#0b1f4b');
  const [w, setW] = useState(3);
  const d = useDraw(c, w);
  return (
    <Panel bodyClassName="space-y-4">
      <svg ref={d.svg} {...d.bind} role="img" aria-label="Sign here" className="h-56 w-full cursor-crosshair touch-none rounded-md border border-line bg-white">{!d.lines.length && <text x="50%" y="50%" textAnchor="middle" fill="#6b7280" fontSize="16">Sign here</text>}{d.body}</svg>
      <Row><Segmented label="Ink" size="sm" value={c} onChange={setC} options={[{ value: '#0b1f4b', label: 'Blue' }, { value: '#111111', label: 'Black' }]} /><Segmented label="Pen" size="sm" value={String(w)} onChange={(v) => setW(Number(v))} options={[{ value: '2', label: 'Fine' }, { value: '3', label: 'Medium' }, { value: '5', label: 'Broad' }]} /></Row>
      <Row><Button disabled={!d.lines.length} onClick={d.undo}>Undo</Button><Button disabled={!d.lines.length} onClick={d.clear}>Clear</Button><Button variant="primary" disabled={!d.lines.length} onClick={() => void d.png('signature.png', '', true)}>Save PNG</Button><Button disabled={!d.lines.length} onClick={() => downloadBlob(d.source('', true).svg, 'signature.svg', 'image/svg+xml')}>Save SVG</Button></Row>
      <Hint>Saved without background and cut to the signature. It never leaves this page.</Hint>
    </Panel>
  );
}

/* ---- Games ---- */
export function TicTacToe() {
  const [b, set] = useState<Mark[]>(Array(9).fill(''));
  const [vs, setVs] = useStored('ttt-vs', 'hard', (v) => ['hard', 'easy', 'two'].includes(String(v)));
  const [first, setFirst] = useState<Mark>('X');
  const [score, setScore] = useState({ X: 0, O: 0, tie: 0 });
  const n = b.filter(Boolean).length;
  const line = winLine(b);
  const over = Boolean(line) || n === 9;
  const turn: Mark = n % 2 ? (first === 'X' ? 'O' : 'X') : first;
  const put = (g: Mark[], i: number, m: Mark) => { const x = g.map((v, k) => (k === i ? m : v)); const l = winLine(x); if (l || x.every(Boolean)) setScore((s) => (l ? { ...s, [m]: s[m as 'X' | 'O'] + 1 } : { ...s, tie: s.tie + 1 })); set(x); return x; };
  useEffect(() => { if (over || vs === 'two' || turn !== 'O') return; const id = setTimeout(() => { const free = b.flatMap((v, i) => (v ? [] : [i])); put(b, vs === 'hard' || Math.random() < 0.35 ? (free.length === 9 ? [0, 2, 4, 6, 8][Math.floor(Math.random() * 5)] : bestMove(b, 'O')) : free[Math.floor(Math.random() * free.length)], 'O'); }, 250); return () => clearTimeout(id); });
  return (
    <Panel bodyClassName="space-y-5">
      <div className="flex justify-center"><Segmented label="Play against" size="sm" value={vs} onChange={(v) => { setVs(v); set(Array(9).fill('')); setScore({ X: 0, O: 0, tie: 0 }); setFirst('X'); }} options={[{ value: 'easy', label: 'Easy' }, { value: 'hard', label: 'Perfect' }, { value: 'two', label: 'Two players' }]} /></div>
      <p role="status" className="text-center text-sm font-medium text-ink">{line ? `${b[line[0]]} wins` : over ? 'A draw' : `${turn} to move`}</p>
      <div className="mx-auto grid max-w-xs grid-cols-3 gap-2">{b.map((v, i) => <button key={i} type="button" disabled={Boolean(v) || over || (vs !== 'two' && turn === 'O')} aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${v || 'empty'}`} onClick={() => put(b, i, turn)} className={cn('aspect-square rounded-md border text-5xl font-semibold', line?.includes(i) ? 'border-success bg-success/20' : 'border-line bg-surface enabled:hover:border-control', v === 'X' ? 'text-link' : 'text-danger')}>{v}</button>)}</div>
      <p className="text-center text-sm text-muted">X {score.X}, O {score.O}, draws {score.tie}</p>
      <Row><Button variant={over ? 'primary' : 'secondary'} onClick={() => { set(Array(9).fill('')); setFirst(first === 'X' ? 'O' : 'X'); }}>{over ? 'Next game' : 'New game'}</Button></Row>
    </Panel>
  );
}

export function ConnectFour() {
  const [b, set] = useState<number[]>(Array(42).fill(0));
  const [vs, setVs] = useStored('c4-vs', '6', (v) => ['0', '2', '6'].includes(String(v)));
  const n = b.filter(Boolean).length;
  const line = four(b);
  const over = Boolean(line) || n === 42;
  const turn = (n % 2) + 1;
  const put = (col: number) => { const at = drop(b, col); if (at >= 0 && !over) set(b.map((v, i) => (i === at ? turn : v))); };
  useEffect(() => { if (over || vs === '0' || turn !== 2) return; const id = setTimeout(() => put(fourMove(b, Number(vs))), 200); return () => clearTimeout(id); });
  const wait = vs !== '0' && turn === 2;
  useKey((e) => { const c = Number(e.key) - 1; if (!(c >= 0 && c < 7) || wait) return; put(c); return true; });
  const name = (p: number) => (p === 1 ? 'Red' : 'Yellow');
  return (
    <Panel bodyClassName="space-y-5">
      <div className="flex justify-center"><Segmented label="Play against" size="sm" value={vs} onChange={(v) => { setVs(v); set(Array(42).fill(0)); }} options={[{ value: '2', label: 'Easy' }, { value: '6', label: 'Strong' }, { value: '0', label: 'Two players' }]} /></div>
      <p role="status" className="text-center text-sm font-medium text-ink">{line ? `${name(b[line[0]])} wins` : over ? 'A draw' : `${name(turn)} to move`}</p>
      <div className="mx-auto grid max-w-md grid-cols-7 gap-1 rounded-md bg-sky-800 p-2">{Array.from({ length: 7 }, (_, c) => <button key={c} type="button" disabled={over || wait || drop(b, c) < 0} aria-label={`Column ${c + 1}`} onClick={() => put(c)} className="flex flex-col gap-1 rounded enabled:hover:bg-white/15">{Array.from({ length: 6 }, (_, r) => { const i = (5 - r) * 7 + c; return <span key={r} className={cn('block aspect-square w-full rounded-full', b[i] === 1 ? 'bg-red-500' : b[i] === 2 ? 'bg-yellow-300' : 'bg-sky-950', line?.includes(i) && 'ring-4 ring-white')} />; })}</button>)}</div>
      <Row><Button variant={over ? 'primary' : 'secondary'} onClick={() => set(Array(42).fill(0))}>New game</Button></Row>
      <Hint>Click a column or press <Key>1</Key> to <Key>7</Key>.</Hint>
    </Panel>
  );
}

const TILE: Record<number, string> = { 2: 'bg-slate-200 text-slate-900', 4: 'bg-slate-300 text-slate-900', 8: 'bg-amber-300 text-slate-900', 16: 'bg-amber-400 text-slate-900', 32: 'bg-orange-400 text-slate-900', 64: 'bg-orange-600 text-white', 128: 'bg-red-600 text-white', 256: 'bg-red-800 text-white', 512: 'bg-purple-700 text-white', 1024: 'bg-indigo-700 text-white', 2048: 'bg-green-700 text-white' };
const spawn = (c: number[]) => { const free = c.flatMap((v, i) => (v ? [] : [i])); const at = free[Math.floor(Math.random() * free.length)]; return c.map((v, i) => (i === at ? (Math.random() < 0.9 ? 2 : 4) : v)); };
export function Game2048() {
  const [g, set] = useStored('2048', { cells: Array(16).fill(0) as number[], score: 0 }, (v) => (v as { cells?: unknown[] }).cells?.length === 16);
  const [best, setBest] = useStored('2048-best', 0);
  const [old, setOld] = useState<typeof g | null>(null);
  const fresh = () => { set({ cells: spawn(spawn(Array(16).fill(0))), score: 0 }); setOld(null); };
  const empty = g.cells.every((v) => !v);
  const move = (d: Dir) => { if (empty) return fresh(); const r = slide(g.cells, d); if (!r.moved) return; setOld(g); set({ cells: spawn(r.cells), score: g.score + r.gain }); setBest(Math.max(best, g.score + r.gain)); };
  useKey((e) => { const d = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, Dir>)[e.key]; if (!d) return; move(d); return true; });
  const from = useRef<[number, number] | null>(null);
  const over = !empty && stuck(g.cells);
  return (
    <Panel bodyClassName="space-y-5">
      <p role="status" className="text-center text-sm text-ink">Score <strong className="tabular-nums">{g.score}</strong>, best <strong className="tabular-nums">{best}</strong>{over ? '. No move is left.' : g.cells.includes(2048) ? '. You reached 2048.' : ''}</p>
      <div className="mx-auto grid max-w-sm touch-none select-none grid-cols-4 gap-2 rounded-md bg-surface p-2" onPointerDown={(e) => { from.current = [e.clientX, e.clientY]; }} onPointerUp={(e) => { if (!from.current) return; const [x, y] = [e.clientX - from.current[0], e.clientY - from.current[1]]; from.current = null; if (Math.max(Math.abs(x), Math.abs(y)) > 24) move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'); }}>{g.cells.map((v, i) => <span key={i} className={cn('flex aspect-square items-center justify-center rounded font-semibold tabular-nums', v ? TILE[v] ?? 'bg-black text-white' : 'bg-line/60', v > 999 ? 'text-xl' : 'text-3xl')}>{v || ''}</span>)}</div>
      <Row>{([['left', ArrowLeft], ['up', ArrowUp], ['down', ArrowDown], ['right', ArrowRight]] as const).map(([d, I]) => <IconButton key={d} label={`Move ${d}`} onClick={() => move(d)}><I className="h-4 w-4" /></IconButton>)}<Button variant={empty || over ? 'primary' : 'secondary'} onClick={fresh}>{empty ? 'Start' : 'New game'}</Button><Button disabled={!old} onClick={() => { if (old) { set(old); setOld(null); } }}>Undo</Button></Row>
      <Hint>Arrow keys or swipe. Equal tiles join.</Hint>
    </Panel>
  );
}

const LEVEL: Record<string, [number, number, number]> = { easy: [9, 9, 10], medium: [16, 16, 40], hard: [30, 16, 99] };
export function Minesweeper() {
  const [lv, setLv] = useStored('mines-level', 'easy', (v) => String(v) in LEVEL);
  const [w, h, m] = LEVEL[lv];
  const blank = (k = lv) => { const n = LEVEL[k][0] * LEVEL[k][1]; return { mine: null as boolean[] | null, open: Array<boolean>(n).fill(false), flag: Array<boolean>(n).fill(false), from: 0, end: 0 }; };
  const [g, set] = useState(() => blank());
  const [mark, setMark] = useState(false);
  const [best, setBest] = useStored<Record<string, number>>('mines-best', {});
  const lost = Boolean(g.mine && g.open.some((o, i) => o && g.mine![i]));
  const won = !lost && Boolean(g.mine) && g.open.filter(Boolean).length === w * h - m;
  const over = lost || won;
  useTick(g.from > 0 && !over, 500);
  const near = useMemo(() => (g.mine ? g.mine.map((_, i) => { let n = 0; const [x, y] = [i % w, Math.floor(i / w)]; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h && g.mine![(y + b) * w + x + a]) n++; return n; }) : []), [g.mine, w, h]);
  const flag = (i: number) => { if (!over && !g.open[i]) set({ ...g, flag: g.flag.map((v, k) => (k === i ? !v : v)) }); };
  const dig = (i: number) => {
    if (over || g.flag[i]) return;
    const mine = g.mine ?? layMines(w, h, m, i);
    const from = g.from || Date.now();
    let open = g.open;
    // On an open number whose flags are all set, open the rest around it.
    if (open[i]) { const list = Array.from({ length: 9 }, (_, k) => [(i % w) + (k % 3) - 1, Math.floor(i / w) + Math.floor(k / 3) - 1]).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h).map(([x, y]) => y * w + x); if (list.filter((k) => g.flag[k]).length !== near[i]) return; for (const k of list) open = opened(mine, open, g.flag, w, h, k); } else open = opened(mine, open, g.flag, w, h, i);
    const win = !open.some((o, k) => o && mine[k]) && open.filter(Boolean).length === w * h - m;
    const boom = open.some((o, k) => o && mine[k]);
    const ms = Date.now() - from;
    if (win && (!best[lv] || ms < best[lv])) setBest({ ...best, [lv]: ms });
    set({ ...g, mine, open, from, end: win || boom ? ms : 0 });
  };
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  const COL = ['', 'text-blue-600 dark:text-blue-400', 'text-green-700 dark:text-green-400', 'text-red-600 dark:text-red-400', 'text-purple-700 dark:text-purple-400', 'text-amber-800 dark:text-amber-400', 'text-teal-700 dark:text-teal-400', 'text-ink', 'text-muted'];
  return (
    <Panel bodyClassName="space-y-4">
      <Row><Segmented label="Level" size="sm" value={lv} onChange={(v) => { setLv(v); set(blank(v)); }} options={[{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }]} /><Button size="sm" aria-pressed={mark} variant={mark ? 'primary' : 'secondary'} onClick={() => setMark(!mark)}>Set flags</Button><Button size="sm" onClick={() => set(blank())}>New game</Button></Row>
      <p role="status" className="text-center text-sm text-ink">{lost ? 'That was a mine.' : won ? `Solved in ${clock(g.end)}.` : `${m - g.flag.filter(Boolean).length} mines left, ${clock(g.from ? Date.now() - g.from : 0)}`}{best[lv] ? ` Best: ${clock(best[lv])}` : ''}</p>
      <div className="overflow-x-auto pb-1"><div className="mx-auto grid w-max touch-manipulation select-none gap-px" style={{ gridTemplateColumns: `repeat(${w}, 1.75rem)` }} onContextMenu={(e) => e.preventDefault()}>
        {g.open.map((o, i) => { const mine = over && g.mine?.[i]; return <button key={i} type="button" aria-label={`Row ${Math.floor(i / w) + 1}, column ${(i % w) + 1}: ${o ? (g.mine?.[i] ? 'mine' : near[i] || 'empty') : g.flag[i] ? 'flag' : 'closed'}`} onClick={() => { if (held.current) { held.current = false; return; } if (mark && !o) flag(i); else dig(i); }} onContextMenu={(e) => { e.preventDefault(); if (!held.current) flag(i); }} onTouchStart={() => { held.current = false; hold.current = setTimeout(() => { held.current = true; flag(i); }, 400); }} onTouchEnd={() => clearTimeout(hold.current)} onTouchMove={() => clearTimeout(hold.current)} className={cn('h-7 w-7 rounded-sm text-sm font-bold', o ? (g.mine?.[i] ? 'bg-danger text-white' : 'bg-surface') : 'bg-control/50 hover:bg-control/70', o && !g.mine?.[i] && COL[near[i]])}>{mine ? '●' : o ? near[i] || '' : g.flag[i] ? '⚑' : ''}</button>; })}
      </div></div>
      <Hint>Click opens, right click or a long press sets a flag. The first click is always safe.</Hint>
    </Panel>
  );
}

export function SnakeGame() {
  const N = 20;
  const start = () => ({ body: [[8, 10], [7, 10], [6, 10]], dir: [1, 0], turns: [] as number[][], food: [14, 10], at: 'idle' as 'idle' | 'on' | 'pause' | 'over' });
  const [g, set] = useState(start);
  const [best, setBest] = useStored('snake-best', 0);
  const n = g.body.length - 3;
  const turn = (x: number, y: number) => set((o) => { const last = o.turns[o.turns.length - 1] ?? o.dir; if (o.at === 'over') return o; if (last[0] === -x && last[1] === -y) return o; return { ...o, at: 'on', turns: last[0] === x && last[1] === y ? o.turns : [...o.turns.slice(-2), [x, y]] }; });
  useKey((e) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] } as Record<string, number[]>)[e.key]; if (d) turn(d[0], d[1]); else if (e.key === ' ') set((o) => (o.at === 'over' ? start() : { ...o, at: o.at === 'on' ? 'pause' : 'on' })); else return; return true; });
  useEffect(() => { setBest((b) => Math.max(b, n)); }, [n, setBest]);
  useEffect(() => {
    if (g.at !== 'on') return;
    const id = setInterval(() => set((o) => {
      if (o.at !== 'on') return o;
      const [dir, ...turns] = o.turns.length ? o.turns : [o.dir];
      const head = [o.body[0][0] + dir[0], o.body[0][1] + dir[1]];
      const eat = head[0] === o.food[0] && head[1] === o.food[1];
      const rest = eat ? o.body : o.body.slice(0, -1);
      if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || rest.some(([x, y]) => x === head[0] && y === head[1])) return { ...o, at: 'over' };
      const body = [head, ...rest];
      let food = o.food;
      if (eat) { const free = Array.from({ length: N * N }, (_, i) => [i % N, Math.floor(i / N)]).filter(([x, y]) => !body.some(([a, b]) => a === x && b === y)); if (!free.length) return { ...o, body, at: 'over' }; food = free[Math.floor(Math.random() * free.length)]; }
      return { ...o, body, dir, turns, food };
    }), Math.max(60, 150 - n * 3));
    return () => clearInterval(id);
  }, [g.at, n]);
  const from = useRef<[number, number] | null>(null);
  return (
    <Panel bodyClassName="space-y-4">
      <p role="status" className="text-center text-sm text-ink">{g.at === 'over' ? 'The end. ' : g.at === 'pause' ? 'Paused. ' : ''}Points <strong>{n}</strong>, best <strong>{best}</strong></p>
      <svg viewBox={`0 0 ${N} ${N}`} role="img" aria-label={`Snake, ${n} points`} className="mx-auto block w-full max-w-md touch-none rounded-md border border-line bg-surface" onPointerDown={(e) => { from.current = [e.clientX, e.clientY]; }} onPointerUp={(e) => { if (!from.current) return; const [x, y] = [e.clientX - from.current[0], e.clientY - from.current[1]]; if (Math.max(Math.abs(x), Math.abs(y)) > 20) { if (Math.abs(x) > Math.abs(y)) turn(Math.sign(x), 0); else turn(0, Math.sign(y)); } }}>
        <circle cx={g.food[0] + 0.5} cy={g.food[1] + 0.5} r="0.42" className="fill-danger" />
        {g.body.map(([x, y], i) => <rect key={i} x={x + 0.04} y={y + 0.04} width="0.92" height="0.92" rx="0.2" className={i ? 'fill-success' : 'fill-primary'} />)}
      </svg>
      <Row><Button variant="primary" onClick={() => set(g.at === 'over' ? { ...start(), at: 'on' } : { ...g, at: g.at === 'on' ? 'pause' : 'on' })}>{g.at === 'on' ? 'Pause' : g.at === 'over' ? 'Again' : 'Play'}</Button>{([['left', -1, 0, ArrowLeft], ['up', 0, -1, ArrowUp], ['down', 0, 1, ArrowDown], ['right', 1, 0, ArrowRight]] as const).map(([l, x, y, I]) => <IconButton key={l} label={`Turn ${l}`} onClick={() => turn(x, y)}><I className="h-4 w-4" /></IconButton>)}</Row>
      <Hint>Arrow keys or swipe. <Key>Space</Key> pauses.</Hint>
    </Panel>
  );
}

const PAIRS = ['🍎', '🍋', '🍇', '🥕', '🌽', '🍄', '🐢', '🐙', '🦊', '🐝', '🌙', '⚡', '🔑', '🎈', '🚲', '⛵', '🎲', '🎸'];
export function MemoryMatch() {
  const [size, setSize] = useStored('pairs-size', 8, (v) => [6, 8, 18].includes(v as number));
  const deal = (k: number) => { const pick = [...PAIRS].sort(() => Math.random() - 0.5).slice(0, k); const a = [...pick, ...pick]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return { cards: a, up: [] as number[], found: [] as number[], moves: 0, from: 0, ms: 0 }; };
  const [g, set] = useState(() => deal(size));
  useTick(g.from > 0 && !g.ms, 500);
  useEffect(() => { if (g.up.length < 2) return; const id = setTimeout(() => set((o) => ({ ...o, up: [] })), 800); return () => clearTimeout(id); }, [g.up]);
  const turn = (i: number) => set((o) => { const up = o.up.length === 2 ? [] : o.up; if (up.includes(i) || o.found.includes(i)) return o; const from = o.from || Date.now(); const now = [...up, i]; if (now.length < 2) return { ...o, up: now, from }; const hit = o.cards[now[0]] === o.cards[now[1]]; const found = hit ? [...o.found, ...now] : o.found; return { ...o, up: hit ? [] : now, found, from, moves: o.moves + 1, ms: found.length === o.cards.length ? Date.now() - from : 0 }; });
  const again = (k = size) => set(deal(k));
  return (
    <Panel bodyClassName="space-y-5">
      <Row><Segmented label="Pairs" size="sm" value={String(size)} onChange={(v) => { setSize(Number(v)); again(Number(v)); }} options={['6', '8', '18'].map((v) => ({ value: v, label: `${v} pairs` }))} /><Button size="sm" onClick={() => again()}>New game</Button></Row>
      <p role="status" className="text-center text-sm text-ink">{g.ms ? `All found in ${plural(g.moves, 'move')} and ${clock(g.ms)}.` : `${plural(g.moves, 'move')}, ${g.found.length / 2} of ${size} found, ${clock(g.from ? Date.now() - g.from : 0)}`}</p>
      <div className={cn('mx-auto grid max-w-md gap-2', size === 18 ? 'grid-cols-6' : 'grid-cols-4')}>{g.cards.map((c, i) => { const open = g.up.includes(i) || g.found.includes(i); return <button key={i} type="button" onClick={() => turn(i)} aria-label={`Card ${i + 1}${open ? `: ${c}` : ', face down'}`} className={cn('flex aspect-square items-center justify-center rounded-md border text-3xl', g.found.includes(i) ? 'border-success bg-success/15' : open ? 'border-primary bg-panel' : 'border-line bg-primary/70')}>{open ? c : ''}</button>; })}</div>
    </Panel>
  );
}

export function WheelSpinner() {
  const [src, setSrc] = useStored('wheel', 'Pizza\nCurry\nSushi\nSalad\nTacos\nPasta');
  const names = useMemo(() => src.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 100), [src]);
  const [deg, setDeg] = useState(0);
  const [spin, setSpin] = useState(false);
  const [won, setWon] = useState('');
  const [out, setOut] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const n = names.length;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = () => {
    if (spin || n < 2) return;
    // The winner is drawn first, evenly, and the wheel is then turned to it.
    const max = Math.floor(2 ** 32 / n) * n;
    let r = max;
    while (r >= max) r = crypto.getRandomValues(new Uint32Array(1))[0];
    const k = r % n;
    const at = 360 - ((k + 0.15 + Math.random() * 0.7) * 360) / n;
    setWon('');
    setSpin(true);
    setDeg((d) => d - (d % 360) + 360 * 6 + at);
    timer.current = setTimeout(() => { setSpin(false); setWon(names[k]); setLog((l) => [names[k], ...l].slice(0, 20)); beep(880, 0.2); if (out) setSrc(names.filter((_, i) => i !== k).join('\n')); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 4000);
  };
  const p = (a: number, r: number) => `${100 + r * Math.sin((a * Math.PI) / 180)} ${100 - r * Math.cos((a * Math.PI) / 180)}`;
  const COL = ['#0369a1', '#b91c1c', '#15803d', '#a16207', '#7e22ce', '#0f766e', '#be185d', '#4338ca'];
  return (
    <Panel bodyClassName="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <div className="relative mx-auto max-w-md">
          <svg viewBox="0 0 200 200" role="img" aria-label={`Wheel with ${n} entries`} className="block w-full" style={{ transform: `rotate(${deg}deg)`, transition: spin ? 'transform 4s cubic-bezier(0.12, 0.7, 0.1, 1)' : 'none' }}>
            {n === 1 ? <circle cx="100" cy="100" r="98" fill={COL[0]} /> : names.map((s, i) => { const [a, b] = [(i * 360) / n, ((i + 1) * 360) / n]; return <path key={i} d={`M100 100L${p(a, 98)}A98 98 0 ${b - a > 180 ? 1 : 0} 1 ${p(b, 98)}Z`} fill={COL[i === n - 1 && i % 8 === 0 && n > 1 ? 3 : i % 8]} stroke="#fff" strokeWidth={n > 40 ? 0.2 : 0.8}><title>{s}</title></path>; })}
            {n <= 40 && names.map((s, i) => <text key={i} x="190" y="100" fill="#fff" textAnchor="end" dominantBaseline="middle" fontSize={Math.min(11, 220 / n + 2, 130 / Math.max(6, Math.min(18, s.length)))} transform={`rotate(${((i + 0.5) * 360) / n - 90} 100 100)`}>{s.length > 18 ? `${s.slice(0, 17)}…` : s}</text>)}
          </svg>
          <span aria-hidden="true" className="absolute left-1/2 top-[-6px] h-0 w-0 -translate-x-1/2 border-x-[12px] border-t-[22px] border-x-transparent border-t-ink" />
        </div>
        <p role="status" className="min-h-8 text-center text-2xl font-semibold text-ink">{won}</p>
        <Row><Button variant="primary" disabled={spin || n < 2} onClick={go}>{spin ? 'Turning …' : 'Spin'}</Button></Row>
      </div>
      <div className="space-y-4"><Field label="Entries, one on each line" htmlFor="wh-e" hint={n < 2 ? 'Enter at least two.' : `${n} entries, each with ${(100 / n).toFixed(1)}%`}><TextArea id="wh-e" rows={10} mono={false} value={src} onChange={(e) => setSrc(e.target.value)} /></Field><Checkbox label="Remove the winner" checked={out} onChange={(e) => setOut(e.target.checked)} />{log.length > 0 && <p className="text-sm text-muted">So far: {log.join(', ')}</p>}</div>
    </Panel>
  );
}

/* ---- Things to watch ---- */
function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ref.current; const g = c?.getContext('2d'); if (c && g) draw(g, c.width, c.height); }, deps);
  return ref;
}
const LIFE: Record<string, string> = { Glider: '.x.|..x|xxx', 'Gosper gun': '........................x...........|......................x.x...........|............xx......xx............xx|...........x...x....xx............xx|xx........x.....x...xx..............|xx........x...x.xx....x.x...........|..........x.....x.......x...........|...........x...x....................|............xx......................', Pulsar: '..xxx...xxx..|.............|x....x.x....x|x....x.x....x|x....x.x....x|..xxx...xxx..|.............|..xxx...xxx..|x....x.x....x|x....x.x....x|x....x.x....x|.............|..xxx...xxx..', 'R-pentomino': '.xx|xx.|.x.', Acorn: '.x.....|...x...|xx..xxx', Spaceship: '.x..x|x....|x...x|xxxx.' };
const LW = 80;
const LH = 50;
const stamp = (k: string) => { const rows = LIFE[k].split('|'); const c = new Uint8Array(LW * LH); const [x0, y0] = k === 'Gosper gun' ? [2, 4] : [Math.floor((LW - rows[0].length) / 2), Math.floor((LH - rows.length) / 2)]; rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === 'x') c[(y + y0) * LW + x + x0] = 1; })); return c; };
export function GameOfLife() {
  const [g, set] = useState(() => ({ c: stamp('Gosper gun'), n: 0 }));
  const [on, setOn] = useState(false);
  const [fps, setFps] = useState(12);
  const step = () => set((o) => ({ c: lifeStep(o.c, LW, LH), n: o.n + 1 }));
  useEffect(() => { if (!on) return; const id = setInterval(step, 1000 / fps); return () => clearInterval(id); }, [on, fps]);
  const ref = useCanvas((x, w, h) => { const css = getComputedStyle(x.canvas); x.clearRect(0, 0, w, h); x.fillStyle = css.color; g.c.forEach((v, i) => { if (v) x.fillRect((i % LW) * 10 + 0.5, Math.floor(i / LW) * 10 + 0.5, 9, 9); }); }, [g]);
  const pen = useRef(1);
  const put = (e: React.PointerEvent, first = false) => { const b = e.currentTarget.getBoundingClientRect(); const [x, y] = [Math.floor(((e.clientX - b.left) / b.width) * LW), Math.floor(((e.clientY - b.top) / b.height) * LH)]; if (x < 0 || y < 0 || x >= LW || y >= LH) return; const i = y * LW + x; if (first) pen.current = 1 - g.c[i]; set((o) => { const c = o.c.slice(); c[i] = pen.current; return { ...o, c }; }); };
  useKey((e) => { if (e.key === ' ') setOn(!on); else if (e.key === 'n') step(); else return; return true; });
  return (
    <Panel bodyClassName="space-y-4">
      <canvas ref={ref} width={LW * 10} height={LH * 10} role="img" aria-label={`Generation ${g.n}`} className="w-full cursor-crosshair touch-none rounded-md border border-line bg-surface text-primary" onPointerDown={(e) => put(e, true)} onPointerMove={(e) => e.buttons > 0 && put(e)} />
      <p role="status" className="text-center text-sm text-muted">Generation {g.n}, {g.c.reduce((a, v) => a + v, 0)} alive</p>
      <Row><Button variant="primary" onClick={() => setOn(!on)}>{on ? 'Stop' : 'Run'}</Button><Button disabled={on} onClick={step}>One step</Button><Button onClick={() => { setOn(false); set({ c: new Uint8Array(LW * LH), n: 0 }); }}>Clear</Button><Button onClick={() => set({ c: Uint8Array.from({ length: LW * LH }, () => Number(Math.random() < 0.25)), n: 0 })}>Random</Button><Select aria-label="Pattern" value="" className="!w-auto" onChange={(e) => { if (e.target.value) set({ c: stamp(e.target.value), n: 0 }); }}><option value="">Patterns …</option>{Object.keys(LIFE).map((k) => <option key={k}>{k}</option>)}</Select></Row>
      <div className="mx-auto max-w-sm"><Field label="Generations a second" htmlFor="gl-f"><RangeInput id="gl-f" label="Generations a second" min={1} max={60} value={fps} onChange={setFps} /></Field></div>
      <Hint>Draw cells with the mouse or a finger. The edges join up.</Hint>
    </Panel>
  );
}

const palette = (t: number) => [Math.round(127 + 127 * Math.cos(6.283 * (t + 0.55))), Math.round(127 + 127 * Math.cos(6.283 * (t + 0.7))), Math.round(127 + 127 * Math.cos(6.283 * (t + 0.85)))];
export function FractalExplorer() {
  const HOME = { x: -0.6, y: 0, w: 3.2 };
  const [v, set] = useState(HOME);
  const [kind, setKind] = useState('m');
  const [c, setC] = useState({ x: -0.8, y: 0.156 });
  const [ms, setMs] = useState(0);
  const job = useRef(0);
  const [W, H] = [800, 500];
  const max = Math.round(120 + 60 * Math.max(0, Math.log2(3.2 / v.w)));
  const ref = useCanvas((g) => {
    const id = ++job.current;
    const t0 = performance.now();
    const img = g.createImageData(W, H);
    let y = 0;
    const row = () => {
      const end = performance.now() + 24;
      while (y < H && performance.now() < end) {
        for (let x = 0; x < W; x++) {
          const [px, py] = [v.x + (x / W - 0.5) * v.w, v.y - ((y - H / 2) / W) * v.w];
          let [a, b] = kind === 'm' ? [0, 0] : [px, py];
          const [p, q] = kind === 'm' ? [px, py] : [c.x, c.y];
          let [n, aa, bb] = [0, a * a, b * b];
          while (n < max && aa + bb < 256) { const t = aa - bb + p; b = kind === 'b' ? Math.abs(2 * a * b) + q : 2 * a * b + q; a = t; aa = a * a; bb = b * b; n++; }
          const i = (y * W + x) * 4;
          if (n < max) { const s = n + 1 - Math.log2(Math.log2(aa + bb) / 2); const [r, gg, bl] = palette(Math.sqrt(Math.max(0, s)) / 6); img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = bl; }
          img.data[i + 3] = 255;
        }
        y++;
      }
      if (id !== job.current) return;
      g.putImageData(img, 0, 0);
      if (y < H) requestAnimationFrame(row); else setMs(performance.now() - t0);
    };
    row();
  }, [v, kind, c]);
  useEffect(() => () => { job.current++; }, []);
  const zoom = (k: number, fx = 0, fy = 0) => set((o) => { const w = Math.min(8, Math.max(2e-13, o.w * k)); return { x: o.x + fx * (o.w - w), y: o.y - fy * (o.w - w), w }; });
  const spot = (e: React.MouseEvent) => { const b = e.currentTarget.getBoundingClientRect(); return [(e.clientX - b.left) / b.width - 0.5, ((e.clientY - b.top) / b.height - 0.5) * (H / W)] as const; };
  return (
    <Panel bodyClassName="space-y-4">
      <Row><Segmented label="Fractal" size="sm" value={kind} onChange={(k) => { setKind(k); set(k === 'j' ? { x: 0, y: 0, w: 3.6 } : HOME); }} options={[{ value: 'm', label: 'Mandelbrot' }, { value: 'j', label: 'Julia' }]} />{kind === 'j' && ([[-0.8, 0.156], [-0.4, 0.6], [0.285, 0.01], [-0.7269, 0.1889], [-0.123, 0.745]] as const).map(([x, y]) => <Button key={x} size="sm" onClick={() => setC({ x, y })}>{x}{y < 0 ? '' : '+'}{y}i</Button>)}</Row>
      <canvas ref={ref} width={W} height={H} role="img" aria-label={kind === 'm' ? 'Mandelbrot set' : 'Julia set'} className="w-full cursor-zoom-in rounded-md border border-line" onClick={(e) => { const [x, y] = spot(e); zoom(0.35, x, y); }} onContextMenu={(e) => { e.preventDefault(); const [x, y] = spot(e); zoom(1 / 0.35, x, y); }} />
      <p role="status" className="break-words text-center text-xs tabular-nums text-muted">Centre {v.x.toPrecision(12)}{v.y < 0 ? '' : '+'}{v.y.toPrecision(12)}i, enlarged {(3.2 / v.w).toPrecision(3)} times, up to {max} steps, {Math.round(ms)} ms</p>
      <Row><Button onClick={() => zoom(0.5)}>Closer</Button><Button onClick={() => zoom(2)}>Further</Button>{([['left', -0.2, 0, ArrowLeft], ['up', 0, 0.2, ArrowUp], ['down', 0, -0.2, ArrowDown], ['right', 0.2, 0, ArrowRight]] as const).map(([l, x, y, I]) => <IconButton key={l} label={`Go ${l}`} onClick={() => set((o) => ({ ...o, x: o.x + x * o.w, y: o.y + y * o.w }))}><I className="h-4 w-4" /></IconButton>)}<Button onClick={() => set(kind === 'j' ? { x: 0, y: 0, w: 3.6 } : HOME)}>Whole picture</Button><Button onClick={() => ref.current?.toBlob((b) => b && downloadBlob(b, 'fractal.png'))}>Save PNG</Button></Row>
      <Hint>Click to go closer, right click to go back.{v.w < 1e-12 ? ' Ordinary numbers end here, so the picture turns blocky.' : ''}</Hint>
    </Panel>
  );
}

export function DoublePendulum() {
  const [o, save] = useState({ a: 120, b: -10, many: false, g: 9.81 });
  const [on, setOn] = useState(true);
  const state = useRef<number[][]>([]);
  const trail = useRef<[number, number][]>([]);
  const e0 = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [info, setInfo] = useState('');
  const reset = () => { state.current = Array.from({ length: o.many ? 30 : 1 }, (_, i) => [((o.a + i * 0.001) * Math.PI) / 180, (o.b * Math.PI) / 180, 0, 0]); trail.current = []; e0.current = pendulumEnergy(state.current[0], o.g); };
  useEffect(reset, [o]);
  const n = useRef(0);
  const paint = () => {
    const c = canvas.current; const x = c?.getContext('2d'); if (!c || !x || !state.current.length) return;
    x.clearRect(0, 0, 600, 600);
    const col = getComputedStyle(c).color;
    const L = 135;
    if (!o.many) { x.lineWidth = 1.5; trail.current.forEach((p, i) => { if (!i) return; x.strokeStyle = `hsl(${200 + (i / trail.current.length) * 120} 80% 50% / ${i / trail.current.length})`; x.beginPath(); x.moveTo(...trail.current[i - 1]); x.lineTo(...p); x.stroke(); }); }
    state.current.forEach((s, i) => { const [x1, y1] = [300 + L * Math.sin(s[0]), 300 + L * Math.cos(s[0])]; const [x2, y2] = [x1 + L * Math.sin(s[1]), y1 + L * Math.cos(s[1])]; x.strokeStyle = o.many ? `hsl(${i * 12} 80% 50%)` : col; x.lineWidth = o.many ? 1.5 : 3; x.beginPath(); x.moveTo(300, 300); x.lineTo(x1, y1); x.lineTo(x2, y2); x.stroke(); x.fillStyle = x.strokeStyle; for (const [a, b] of [[x1, y1], [x2, y2]]) { x.beginPath(); x.arc(a, b, o.many ? 4 : 10, 0, 7); x.fill(); } if (!i && !o.many) { trail.current.push([x2, y2]); if (trail.current.length > 500) trail.current.shift(); } });
  };
  useTick(on, 0, () => { for (let k = 0; k < 16; k++) state.current = state.current.map((s) => pendulum(s, 1 / 960, o.g)); paint(); if (n.current++ % 20 === 0 && state.current[0]) { const e = pendulumEnergy(state.current[0], o.g); setInfo(`Energy has changed by ${(Math.abs(e - e0.current) / (3 * o.g) * 100).toExponential(1)}% through rounding`); } });
  return (
    <Panel bodyClassName="space-y-4">
      <canvas ref={canvas} width={600} height={600} role="img" aria-label="Double pendulum" className="mx-auto block w-full max-w-md rounded-md border border-line bg-surface text-ink" />
      <div className="grid gap-4 sm:grid-cols-3"><Field label={`Upper angle: ${o.a}°`} htmlFor="dp-a"><RangeInput id="dp-a" label="Upper angle" min={-180} max={180} value={o.a} onChange={(a) => save({ ...o, a })} /></Field><Field label={`Lower angle: ${o.b}°`} htmlFor="dp-b"><RangeInput id="dp-b" label="Lower angle" min={-180} max={180} value={o.b} onChange={(b) => save({ ...o, b })} /></Field><Field label="Gravity" htmlFor="dp-g"><Select id="dp-g" value={o.g} onChange={(e) => save({ ...o, g: Number(e.target.value) })}><option value={9.81}>Earth, 9.81 m/s²</option><option value={1.62}>Moon, 1.62 m/s²</option><option value={3.71}>Mars, 3.71 m/s²</option><option value={24.79}>Jupiter, 24.79 m/s²</option></Select></Field></div>
      <Row><Button variant="primary" onClick={() => setOn(!on)}>{on ? 'Stop' : 'Go on'}</Button><Button onClick={() => { reset(); paint(); }}>From the start</Button><Checkbox label="30 pendulums, 0.001° apart" checked={o.many} onChange={(e) => save({ ...o, many: e.target.checked })} /></Row>
      <Hint>{info || 'Two rods of one metre with equal weights, without friction'}</Hint>
    </Panel>
  );
}

const SORTS: Record<string, [string, string]> = { quick: ['Quicksort', 'n log n on average, n² at worst'], heap: ['Heapsort', 'n log n always'], shell: ['Shellsort', 'about n^1.3 to n^1.5'], insertion: ['Insertion sort', 'n², but fast when nearly sorted'], selection: ['Selection sort', 'n², with the fewest swaps'], bubble: ['Bubble sort', 'n²'] };
export function SortingVisualizer() {
  const [kind, setKind] = useState('quick');
  const [n, setN] = useState(60);
  const [order, setOrder] = useState('random');
  const [speed, setSpeed] = useState(4);
  const [sound, setSound] = useState(false);
  const make = (k = n, o = order) => { const a = Array.from({ length: k }, (_, i) => i + 1); if (o === 'reverse') return a.reverse(); if (o === 'nearly') { for (let i = 0; i < k / 10; i++) { const x = Math.floor(Math.random() * (k - 1)); [a[x], a[x + 1]] = [a[x + 1], a[x]]; } return a; } if (o === 'few') return a.map(() => Math.ceil((Math.ceil(Math.random() * 5) * k) / 5)); for (let i = k - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const [g, set] = useState(() => { const x = make(); return { x, src: x, at: 0, cmp: 0, swp: 0, hot: [] as number[] }; });
  const steps = useMemo(() => sortSteps(kind, g.src), [kind, g.src]);
  const [on, setOn] = useState(false);
  const fresh = (x = make()) => { setOn(false); set({ x, src: x, at: 0, cmp: 0, swp: 0, hot: [] }); };
  const go = (k: number) => set((o) => { const x = [...o.x]; let { at, cmp, swp } = o; let hot: number[] = []; for (let i = 0; i < k && at < steps.length; i++, at++) { const s = steps[at]; if (s.swap) { [x[s.a], x[s.b]] = [x[s.b], x[s.a]]; swp++; } else cmp++; hot = [s.a, s.b]; } return { ...o, x, at, cmp, swp, hot: at < steps.length ? hot : [] }; });
  const frame = useRef(0);
  useTick(on, 0, () => { frame.current++; const k = speed <= 3 ? (frame.current % (2 ** (4 - speed)) ? 0 : 1) : 2 ** (speed - 4); if (k) { go(k); if (sound && g.hot.length && frame.current % 4 === 0) beep(200 + (g.x[g.hot[0]] / n) * 900, 0.04, 0, 0.08, 'triangle'); } });
  const done = g.at >= steps.length;
  useEffect(() => { if (done) setOn(false); }, [done]);
  return (
    <Panel bodyClassName="space-y-4">
      <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" role="img" aria-label={done ? 'Sorted' : `Sorting, step ${g.at} of ${steps.length}`} className="h-64 w-full rounded-md border border-line bg-surface">{g.x.map((v, i) => <rect key={i} x={i + 0.06} width="0.88" y={100 - (v / n) * 97} height={(v / n) * 97} className={g.hot.includes(i) ? 'fill-danger' : done ? 'fill-success' : 'fill-primary'} />)}</svg>
      <p role="status" className="text-center text-sm tabular-nums text-ink">{plural(g.cmp, 'comparison')}, {plural(g.swp, 'swap')}{done ? '. Sorted.' : ` (step ${g.at} of ${steps.length})`}</p>
      <div className="grid gap-3 sm:grid-cols-4"><Field label="Method" htmlFor="sv-k"><Select id="sv-k" value={kind} onChange={(e) => { setKind(e.target.value); fresh(g.src); }}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select></Field><Field label="Start" htmlFor="sv-o"><Select id="sv-o" value={order} onChange={(e) => { setOrder(e.target.value); fresh(make(n, e.target.value)); }}><option value="random">Mixed</option><option value="nearly">Nearly sorted</option><option value="reverse">Backwards</option><option value="few">Few values</option></Select></Field><Field label={`Bars: ${n}`} htmlFor="sv-n"><RangeInput id="sv-n" label="Bars" min={5} max={200} value={n} onChange={(k) => { setN(k); fresh(make(k)); }} /></Field><Field label="Speed" htmlFor="sv-s"><RangeInput id="sv-s" label="Speed" min={1} max={10} value={speed} onChange={setSpeed} /></Field></div>
      <Row><Button variant="primary" disabled={done} onClick={() => setOn(!on)}>{on ? 'Stop' : 'Sort'}</Button><Button disabled={on || done} onClick={() => go(1)}>One step</Button><Button onClick={() => fresh(g.src)}>Same bars again</Button><Button onClick={() => fresh()}>New bars</Button><Checkbox label="Sound" checked={sound} onChange={(e) => setSound(e.target.checked)} /></Row>
      <Hint>{SORTS[kind][0]}: {SORTS[kind][1]}. n is the number of bars.</Hint>
    </Panel>
  );
}

export function Spirograph() {
  const [o, save] = useState({ R: 96, r: 36, d: 28, out: false, c: '#0284c7', w: 1.2 });
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const turns = o.r / g(o.R, o.r);
  const k = o.out ? o.R + o.r : o.R - o.r;
  const size = Math.abs(k) + o.d + 3;
  const path = useMemo(() => { const n = Math.min(20000, turns * 360); const s = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * turns * 2 * Math.PI; const q = (k / o.r) * t; return `${(k * Math.cos(t) + (o.out ? -1 : 1) * o.d * Math.cos(q)).toFixed(2)} ${(k * Math.sin(t) - o.d * Math.sin(q)).toFixed(2)}`; }); return `M${s.join('L')}Z`; }, [o.d, o.out, o.r, turns, k]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-size} ${-size} ${2 * size} ${2 * size}" width="800" height="800"><path d="${path}" fill="none" stroke="${o.c}" stroke-width="${o.w}"/></svg>`;
  const range = (key: 'R' | 'r' | 'd', label: string, min: number, max: number) => <Field label={`${label}: ${o[key]}`} htmlFor={`sp-${key}`}><RangeInput id={`sp-${key}`} label={label} min={min} max={max} value={o[key]} onChange={(v) => save({ ...o, [key]: v })} /></Field>;
  return (
    <Panel bodyClassName="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <svg viewBox={`${-size} ${-size} ${2 * size} ${2 * size}`} role="img" aria-label={`Spirograph with ${o.R / g(o.R, o.r)} points`} className="mx-auto w-full max-w-lg rounded-md border border-line bg-white"><path d={path} fill="none" stroke={o.c} strokeWidth={o.w} /></svg>
      <div className="space-y-4">
        {range('R', 'Teeth of the ring', 20, 200)}{range('r', 'Teeth of the wheel', 5, 150)}{range('d', 'Hole of the pen', 1, 150)}
        <Checkbox label="Wheel runs outside" checked={o.out} onChange={(e) => save({ ...o, out: e.target.checked })} />
        <Row className="justify-start"><input type="color" aria-label="Colour" value={o.c} onChange={(e) => save({ ...o, c: e.target.value })} className="h-9 w-12 rounded border border-line" /><Button size="sm" onClick={() => save({ ...o, R: 40 + Math.floor(Math.random() * 120), r: 11 + Math.floor(Math.random() * 70), d: 5 + Math.floor(Math.random() * 70), out: Math.random() < 0.3, c: `#${Math.floor(Math.random() * 0xaaaaaa).toString(16).padStart(6, '0')}` })}>Surprise me</Button></Row>
        <p role="status" className="text-sm text-muted">{plural(o.R / g(o.R, o.r), 'point')}, closed after {plural(turns, 'turn')}</p>
        <Row className="justify-start"><Button size="sm" variant="primary" onClick={() => downloadBlob(svg, 'spirograph.svg', 'image/svg+xml')}>Save SVG</Button><CopyButton text={svg} label="Copy SVG" /></Row>
      </div>
    </Panel>
  );
}
