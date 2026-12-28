import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play, Square } from 'lucide-react';
import { pitch, toWav } from '../utils/sound';
import { Button, Callout, Checkbox, DownloadButton, Field, Input, Panel, RangeInput, Segmented, Select, TextArea, cn } from '../ui';
import { Big, Hint, Key, Row, audio, beep, clock, mediaError, plural, stop, useKey, useLatest, useStored, useTick } from './kit';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const hzOf = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
const noteName = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const Slider = ({ id, label, value, min, max, step = 1, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) => <Field label={label} htmlFor={id}><RangeInput id={id} label={label} min={min} max={max} step={step} value={value} onChange={onChange} /></Field>;

/** Sound that stops when the page is left. `make` builds it and returns how to end it. */
function usePlayer() {
  const end = useRef<(() => void) | null>(null);
  const [on, setOn] = useState(false);
  const halt = () => { end.current?.(); end.current = null; setOn(false); };
  useEffect(() => () => end.current?.(), []);
  return { on, halt, play(make: (c: AudioContext, out: GainNode) => () => void, volume: number) {
    end.current?.();
    const c = audio();
    const out = new GainNode(c, { gain: 0 });
    out.gain.setTargetAtTime(volume, c.currentTime, 0.02);
    out.connect(c.destination);
    const off = make(c, out);
    end.current = () => { out.gain.cancelScheduledValues(c.currentTime); out.gain.setTargetAtTime(0, c.currentTime, 0.015); setTimeout(() => { off(); out.disconnect(); }, 120); };
    setOn(true);
    return out;
  } };
}

/* ---- Metronome and drums: events handed to the sound card a little ahead ---- */
function useSequencer(stepSecs: number, play: (step: number, at: number) => void) {
  const [on, setOn] = useState(false);
  const [step, setStep] = useState(-1);
  const now = useLatest(play);
  const len = useRef(stepSecs);
  useEffect(() => { len.current = stepSecs; });
  useEffect(() => {
    if (!on) return;
    const c = audio();
    let [i, at] = [0, c.currentTime + 0.08];
    const shown: ReturnType<typeof setTimeout>[] = [];
    const fill = () => {
      // Hidden tabs wake once a second, so look further ahead there.
      const ahead = document.hidden ? 1.6 : 0.15;
      while (at < c.currentTime + ahead) {
        const k = i++;
        if (at > c.currentTime - 0.05) now(k, Math.max(0, at - c.currentTime));
        shown.push(setTimeout(() => setStep(k), Math.max(0, (at - c.currentTime) * 1000)));
        if (shown.length > 64) shown.splice(0, 32);
        at += len.current;
      }
    };
    fill();
    const id = setInterval(fill, 25);
    return () => { clearInterval(id); shown.forEach(clearTimeout); setStep(-1); };
  }, [on, now]);
  return { on, step, toggle: () => { audio(); setOn((v) => !v); } };
}
/** Taps to beats per minute, from the median gap, so that one slip does not count. */
export function tapTempo(taps: number[]): number | null {
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
  if (!gaps.length) return null;
  const mid = gaps[gaps.length >> 1];
  const good = gaps.filter((g) => Math.abs(g - mid) < mid * 0.25);
  return 60000 / (good.reduce((a, b) => a + b, 0) / good.length);
}
const TEMPI: [number, string][] = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [1e9, 'Prestissimo']];
const tempoName = (b: number) => TEMPI.find(([k]) => b < k)![1];

export function Metronome() {
  const [o, save] = useStored('metronome', { bpm: 100, beats: 4, sub: 1, accent: true });
  const seq = useSequencer(60 / o.bpm / o.sub, (i, at) => { const beat = i % (o.beats * o.sub); beep(beat === 0 && o.accent ? 1600 : beat % o.sub === 0 ? 1000 : 700, 0.04, at, beat % o.sub === 0 ? 0.4 : 0.18, 'triangle'); });
  const taps = useRef<number[]>([]);
  const set = (bpm: number) => save({ ...o, bpm: Math.min(300, Math.max(20, Math.round(bpm))) });
  const tap = () => { const t = performance.now(); if (t - (taps.current[taps.current.length - 1] ?? 0) > 2500) taps.current = []; taps.current = [...taps.current.slice(-8), t]; const b = tapTempo(taps.current); if (b) set(b); };
  useKey((e) => { if (e.key === ' ') seq.toggle(); else if (e.key === 'ArrowUp') set(o.bpm + 1); else if (e.key === 'ArrowDown') set(o.bpm - 1); else if (e.key.toLowerCase() === 't') tap(); else return; return true; });
  const beat = seq.step < 0 ? -1 : Math.floor(seq.step / o.sub) % o.beats;
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{o.bpm}</Big>
      <p className="text-center text-sm text-muted">beats per minute, {tempoName(o.bpm)}</p>
      <div className="flex flex-wrap justify-center gap-2" aria-hidden="true">{Array.from({ length: o.beats }, (_, i) => <span key={i} className={cn('h-4 w-4 rounded-full', i === beat ? (i === 0 ? 'bg-danger' : 'bg-primary') : 'bg-line')} />)}</div>
      <div className="mx-auto max-w-lg"><Slider id="me-b" label="Tempo" min={20} max={300} value={o.bpm} onChange={set} /></div>
      <Row>
        <Button onClick={() => set(o.bpm - 1)} aria-label="One slower">-1</Button>
        <Button variant="primary" onClick={seq.toggle} icon={seq.on ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{seq.on ? 'Stop' : 'Start'}</Button>
        <Button onClick={() => set(o.bpm + 1)} aria-label="One faster">+1</Button>
        <Button onClick={tap}>Tap the tempo</Button>
      </Row>
      <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Beats in a bar" htmlFor="me-n"><Select id="me-n" value={o.beats} onChange={(e) => save({ ...o, beats: Number(e.target.value) })}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
        <Field label="Between the beats" htmlFor="me-s"><Select id="me-s" value={o.sub} onChange={(e) => save({ ...o, sub: Number(e.target.value) })}><option value={1}>Nothing</option><option value={2}>Eighths</option><option value={3}>Triplets</option><option value={4}>Sixteenths</option></Select></Field>
        <div className="flex items-end pb-2"><Checkbox label="Stress the first" checked={o.accent} onChange={(e) => save({ ...o, accent: e.target.checked })} /></div>
      </div>
      <Hint><Key>Space</Key> start and stop, <Key>↑</Key> <Key>↓</Key> tempo, <Key>T</Key> tap</Hint>
    </Panel>
  );
}

export function BpmTapper() {
  const [taps, set] = useState<number[]>([]);
  const tap = () => { const t = performance.now(); set((l) => (t - (l[l.length - 1] ?? t) > 3000 ? [t] : [...l.slice(-31), t])); };
  useKey((e) => { if (e.key === 'Escape') set([]); else if (e.key.length === 1 && !e.repeat) tap(); else return; return true; });
  const bpm = tapTempo(taps);
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{bpm ? bpm.toFixed(1) : '–'}</Big>
      <p className="text-center text-sm text-muted" role="status">{bpm ? `beats per minute from ${plural(taps.length, 'tap')}, ${tempoName(bpm)}. Half ${(bpm / 2).toFixed(1)}, double ${(bpm * 2).toFixed(1)}` : taps.length ? 'Go on tapping' : 'Tap to the beat'}</p>
      <button type="button" onPointerDown={tap} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap(); } }} className="mx-auto flex h-40 w-full max-w-md touch-manipulation select-none items-center justify-center rounded-md border border-primary bg-primary/10 text-xl font-semibold text-ink active:bg-primary/25">Tap here</button>
      <Row><Button disabled={!taps.length} onClick={() => set([])}>Start again</Button></Row>
      <Hint>Any letter key works too. A pause of 3 seconds starts anew.</Hint>
    </Panel>
  );
}

/* ---- Tones ---- */
export function ToneGenerator() {
  const [o, save] = useStored('tone', { hz: 440, wave: 'sine', vol: 20, side: 0 });
  const p = usePlayer();
  const node = useRef<{ o: OscillatorNode; g: GainNode; p: StereoPannerNode } | null>(null);
  const start = () => { const g = p.play((c, out) => { const x = new OscillatorNode(c, { frequency: o.hz, type: o.wave as OscillatorType }); const pan = new StereoPannerNode(c, { pan: o.side }); x.connect(pan).connect(out); x.start(); node.current = { o: x, g: out, p: pan }; return () => { x.stop(); node.current = null; }; }, o.vol / 100); void g; };
  useEffect(() => { const n = node.current; if (!n) return; const t = audio().currentTime; n.o.frequency.setTargetAtTime(o.hz, t, 0.01); n.o.type = o.wave as OscillatorType; n.g.gain.setTargetAtTime(o.vol / 100, t, 0.02); n.p.pan.value = o.side; }, [o]);
  const midi = 69 + 12 * Math.log2(o.hz / 440);
  const cents = Math.round((midi - Math.round(midi)) * 100);
  const hz = (v: number) => save({ ...o, hz: Math.min(20000, Math.max(1, Math.round(v * 100) / 100)) });
  useKey((e) => { if (e.key === ' ') { if (p.on) p.halt(); else start(); } else if (e.key === 'ArrowUp') hz(o.hz + 1); else if (e.key === 'ArrowDown') hz(o.hz - 1); else return; return true; });
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{o.hz}<span className="text-[0.4em]"> Hz</span></Big>
      <p className="text-center text-sm text-muted">{o.hz >= 16 ? `${noteName(Math.round(midi))}${cents ? ` ${cents > 0 ? '+' : ''}${cents} cents` : ''}` : 'below hearing'}, wavelength {(343 / o.hz).toPrecision(3)} m in air</p>
      <div className="mx-auto max-w-xl space-y-4">
        <Slider id="tg-s" label="Pitch (even steps for the ear)" min={0} max={1000} value={Math.round((Math.log(o.hz / 20) / Math.log(1000)) * 1000)} onChange={(v) => hz(Math.round(20 * 1000 ** (v / 1000)))} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Hertz" htmlFor="tg-h"><Input id="tg-h" type="number" min={1} max={20000} step="any" value={o.hz} onChange={(e) => Number(e.target.value) > 0 && hz(Number(e.target.value))} /></Field>
          <Field label="Wave" htmlFor="tg-w"><Select id="tg-w" value={o.wave} onChange={(e) => save({ ...o, wave: e.target.value })}><option value="sine">Sine</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="sawtooth">Sawtooth</option></Select></Field>
          <Field label="Side" htmlFor="tg-p"><Select id="tg-p" value={o.side} onChange={(e) => save({ ...o, side: Number(e.target.value) })}><option value={0}>Both</option><option value={-1}>Left</option><option value={1}>Right</option></Select></Field>
          <Slider id="tg-v" label="Volume (%)" min={0} max={100} value={o.vol} onChange={(vol) => save({ ...o, vol })} />
        </div>
      </div>
      <Row><Button variant="primary" onClick={() => (p.on ? p.halt() : start())} icon={p.on ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{p.on ? 'Stop' : 'Play'}</Button></Row>
      <Row>{[50, 100, 250, 440, 528, 1000, 4000, 8000, 12000, 15000].map((v) => <Button key={v} size="sm" onClick={() => hz(v)}>{v >= 1000 ? `${v / 1000} kHz` : `${v} Hz`}</Button>)}</Row>
      <Hint>Begin quietly. High tones can be loud without seeming so.</Hint>
    </Panel>
  );
}

/** A few seconds of noise; each kind falls by its own number of dB per octave. */
export function noise(kind: string, n: number, rand: () => number = Math.random): Float32Array<ArrayBuffer> {
  const x = new Float32Array(n);
  let [b0, b1, b2, b3, b4, b5, b6, last, l2] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    if (kind === 'pink' || kind === 'blue') {
      // Paul Kellet's filter: -3 dB per octave within 0.05 dB.
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
      x[i] = kind === 'pink' ? v : v - last;
      last = v;
    } else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; x[i] = last; }
    else if (kind === 'violet') { x[i] = w - last; last = w; }
    else if (kind === 'rain') { last = last * 0.6 + w * 0.4; l2 = l2 * 0.97 + last * 0.03; x[i] = last - l2 + (rand() < 0.0006 ? (rand() - 0.5) * 3 : 0); }
    else x[i] = w;
  }
  let e = 0;
  for (const v of x) e += v * v;
  const k = 0.16 / Math.sqrt(e / n);
  return x.map((v) => Math.max(-1, Math.min(1, v * k)));
}
const NOISES: [string, string][] = [['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown'], ['blue', 'Blue'], ['violet', 'Violet'], ['rain', 'Rain-like']];
export function NoiseGenerator() {
  const [o, save] = useStored('noise', { kind: 'pink', vol: 40, waves: false, mins: 0 });
  const p = usePlayer();
  const gain = useRef<GainNode | null>(null);
  const [until, setUntil] = useState(0);
  const start = (k = o.kind, waves = o.waves) => {
    gain.current = p.play((c, out) => {
      const n = c.sampleRate * 8;
      const buffer = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: c.sampleRate });
      for (const ch of [0, 1]) {
        // The end runs over into the start, so that the loop has no click.
        const x = noise(k, n + 2048);
        for (let i = 0; i < 2048; i++) { const t = i / 2048; x[i] = x[i] * Math.sqrt(t) + x[n + i] * Math.sqrt(1 - t); }
        buffer.copyToChannel(x.subarray(0, n), ch);
      }
      const src = new AudioBufferSourceNode(c, { buffer, loop: true });
      const swell = new GainNode(c, { gain: waves ? 0.6 : 1 });
      const lfo = new OscillatorNode(c, { frequency: 0.1 });
      if (waves) { lfo.connect(new GainNode(c, { gain: 0.35 })).connect(swell.gain); lfo.start(); }
      src.connect(swell).connect(out);
      src.start();
      return () => { src.stop(); if (waves) lfo.stop(); };
    }, o.vol / 100);
    setUntil(o.mins ? Date.now() + o.mins * 60000 : 0);
  };
  useTick(p.on && until > 0, 500, () => { if (until && Date.now() >= until) { p.halt(); setUntil(0); } });
  const vol = (v: number) => { save({ ...o, vol: v }); if (p.on) gain.current?.gain.setTargetAtTime(v / 100, audio().currentTime, 0.03); };
  useKey((e) => { if (e.key !== ' ') return; if (p.on) p.halt(); else start(); return true; });
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Row>{NOISES.map(([k, l]) => <Button key={k} variant={o.kind === k ? 'primary' : 'secondary'} aria-pressed={o.kind === k} onClick={() => { save({ ...o, kind: k }); if (p.on) start(k); }}>{l}</Button>)}</Row>
      <Row><Button variant="primary" onClick={() => (p.on ? p.halt() : start())} icon={p.on ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{p.on ? 'Stop' : 'Play'}</Button></Row>
      <div className="mx-auto grid max-w-lg gap-4 sm:grid-cols-2">
        <Slider id="no-v" label="Volume (%)" min={0} max={100} value={o.vol} onChange={vol} />
        <Field label="Stop after" htmlFor="no-m"><Select id="no-m" value={o.mins} onChange={(e) => { const mins = Number(e.target.value); save({ ...o, mins }); if (p.on) setUntil(mins ? Date.now() + mins * 60000 : 0); }}><option value={0}>Never</option>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} minutes</option>)}</Select></Field>
      </div>
      <Row><Checkbox label="Swell like waves" checked={o.waves} onChange={(e) => { save({ ...o, waves: e.target.checked }); if (p.on) start(o.kind, e.target.checked); }} /></Row>
      <Hint>{p.on && until ? `Stops in ${clock(until - Date.now())}` : 'Space starts and stops'}</Hint>
    </Panel>
  );
}

export function BinauralBeats() {
  const [o, save] = useStored('binaural', { hz: 200, beat: 10, vol: 25 });
  const p = usePlayer();
  const n = useRef<{ l: OscillatorNode; r: OscillatorNode; g: GainNode } | null>(null);
  const start = () => p.play((c, out) => { const m = new ChannelMergerNode(c, { numberOfInputs: 2 }); const [l, r] = [new OscillatorNode(c, { frequency: o.hz }), new OscillatorNode(c, { frequency: o.hz + o.beat })]; l.connect(m, 0, 0); r.connect(m, 0, 1); m.connect(out); l.start(); r.start(); n.current = { l, r, g: out }; return () => { l.stop(); r.stop(); n.current = null; }; }, o.vol / 100);
  useEffect(() => { const x = n.current; if (!x) return; const t = audio().currentTime; x.l.frequency.setTargetAtTime(o.hz, t, 0.02); x.r.frequency.setTargetAtTime(o.hz + o.beat, t, 0.02); x.g.gain.setTargetAtTime(o.vol / 100, t, 0.03); }, [o]);
  const band = o.beat < 4 ? 'delta, deep sleep' : o.beat < 8 ? 'theta, drowsiness' : o.beat < 13 ? 'alpha, calm' : o.beat < 30 ? 'beta, alertness' : 'gamma';
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{o.beat}<span className="text-[0.4em]"> Hz</span></Big>
      <p className="text-center text-sm text-muted">In the range of {band}. Left {o.hz} Hz, right {Math.round((o.hz + o.beat) * 10) / 10} Hz.</p>
      <div className="mx-auto grid max-w-xl gap-4 sm:grid-cols-3"><Slider id="bi-b" label="Beat (Hz)" min={0.5} max={40} step={0.5} value={o.beat} onChange={(beat) => save({ ...o, beat })} /><Slider id="bi-h" label="Tone (Hz)" min={60} max={500} value={o.hz} onChange={(hz) => save({ ...o, hz })} /><Slider id="bi-v" label="Volume (%)" min={0} max={100} value={o.vol} onChange={(vol) => save({ ...o, vol })} /></div>
      <Row><Button variant="primary" onClick={() => (p.on ? p.halt() : void start())} icon={p.on ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{p.on ? 'Stop' : 'Play'}</Button></Row>
      <Hint>Use headphones. Through loudspeakers you hear an ordinary beat instead.</Hint>
    </Panel>
  );
}

export function SpeakerTest() {
  const p = usePlayer();
  const [what, setWhat] = useState('');
  const run = (name: string, pan: number, sweep?: [number, number, number]) => { setWhat(name); p.play((c, out) => { const o = new OscillatorNode(c, { frequency: sweep?.[0] ?? 440 }); const s = new StereoPannerNode(c, { pan }); const t = c.currentTime; const secs = sweep?.[2] ?? 1.6; if (sweep) o.frequency.exponentialRampToValueAtTime(sweep[1], t + secs); else { const g = new GainNode(c, { gain: 1 }); for (let i = 0; i < 4; i++) { g.gain.setValueAtTime(1, t + i * 0.4); g.gain.setValueAtTime(0, t + i * 0.4 + 0.25); } o.connect(g).connect(s).connect(out); } if (sweep) o.connect(s).connect(out); o.start(); o.stop(t + secs); o.onended = () => setWhat((w) => (w === name ? '' : w)); return () => { try { o.stop(); } catch { /* ended */ } }; }, 0.25); };
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <div className="mx-auto grid max-w-xl grid-cols-3 gap-3">{([['Left', -1], ['Both', 0], ['Right', 1]] as const).map(([l, pan]) => <button key={l} type="button" onClick={() => run(l, pan)} className={cn('rounded-md border py-10 text-lg font-semibold text-ink', what === l ? 'border-primary bg-primary/20' : 'border-line bg-surface hover:border-control')}>{l}</button>)}</div>
      <Row><Button onClick={() => run('Bass', 0, [20, 200, 10])}>Bass, 20 to 200 Hz</Button><Button onClick={() => run('Sweep', 0, [20, 20000, 20])}>Sweep, 20 Hz to 20 kHz</Button><Button onClick={() => run('Treble', 0, [8000, 20000, 10])}>Treble, 8 to 20 kHz</Button><Button disabled={!p.on} onClick={() => { p.halt(); setWhat(''); }}>Stop</Button></Row>
      <p role="status" className="text-center text-sm text-muted">{what ? `Playing: ${what}` : 'Press a side and listen where the tone comes from.'}</p>
    </Panel>
  );
}

export function HearingTest() {
  const [run, set] = useState({ dir: 0, from: 0 });
  const [heard, setHeard] = useState<{ hi?: number; lo?: number }>({});
  const p = usePlayer();
  const SECS = 30;
  // From 20 kHz down until it is heard, and from 10 Hz up.
  const at = () => { const t = Math.min(1, (performance.now() - run.from) / 1000 / SECS); return run.dir < 0 ? 20000 * (2000 / 20000) ** t : 10 * (200 / 10) ** t; };
  useTick(run.dir !== 0, 0, () => { if (performance.now() - run.from > SECS * 1000) { p.halt(); set({ dir: 0, from: 0 }); } });
  const go = (dir: number) => { p.play((c, out) => { const o = new OscillatorNode(c, { frequency: dir < 0 ? 20000 : 10 }); o.frequency.exponentialRampToValueAtTime(dir < 0 ? 2000 : 200, c.currentTime + SECS); o.connect(out); o.start(); return () => o.stop(); }, 0.2); set({ dir, from: performance.now() }); };
  const hear = () => { const f = Math.round(at()); setHeard((h) => (run.dir < 0 ? { ...h, hi: f } : { ...h, lo: f })); p.halt(); set({ dir: 0, from: 0 }); };
  const age = heard.hi ? (heard.hi >= 17500 ? 'typical below about 25 years' : heard.hi >= 15500 ? 'typical for 25 to 40' : heard.hi >= 13500 ? 'typical for 40 to 50' : heard.hi >= 11000 ? 'typical for 50 to 60' : 'typical above 60') : '';
  useKey((e) => { if (e.key !== ' ' || !run.dir) return; hear(); return true; });
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{run.dir ? `${Math.round(at())}` : heard.hi ?? heard.lo ?? '–'}<span className="text-[0.4em]"> Hz</span></Big>
      <Row>{run.dir ? <Button variant="primary" onClick={hear}>I hear it now</Button> : (<><Button variant="primary" onClick={() => go(-1)}>Highest tone</Button><Button onClick={() => go(1)}>Lowest tone</Button><Button onClick={() => beep(1000, 1, 0, 0.2)}>Set the volume</Button></>)}</Row>
      {(heard.hi || heard.lo) && !run.dir ? <div role="status" className="text-center text-sm text-ink">{heard.hi && <p>Highest: {heard.hi} Hz, {age}.</p>}{heard.lo && <p>Lowest: {heard.lo} Hz.</p>}</div> : null}
      <Hint>{run.dir ? 'Press the button or the space bar as soon as you hear a tone.' : 'Use headphones in a quiet room, at a comfortable volume. Do not turn it up to hear more.'}</Hint>
    </Panel>
  );
}

/* ---- Speech ---- */
export function TextToSpeech() {
  const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [text, setText] = useState('The quick brown fox jumps over the lazy dog. Type or paste your own text here.');
  const [o, save] = useStored('speech', { voice: '', rate: 1, pitch: 1, online: false });
  const [at, setAt] = useState<[number, number] | null>(null);
  const [state, setState] = useState<'idle' | 'on' | 'paused'>('idle');
  const run = useRef(0);
  useEffect(() => { if (!synth) return; const f = () => setVoices(synth.getVoices()); f(); synth.addEventListener('voiceschanged', f); return () => { synth.removeEventListener('voiceschanged', f); run.current++; synth.cancel(); }; }, [synth]);
  // Voices that are not on the device send the text to a server of the browser's maker.
  const list = voices.filter((v) => v.localService || o.online).sort((a, b) => Number(b.lang.startsWith('en')) - Number(a.lang.startsWith('en')) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  const voice = list.find((v) => v.voiceURI === o.voice) ?? list.find((v) => v.default) ?? list[0];
  const speak = () => {
    if (!synth || !text.trim()) return;
    synth.cancel();
    const id = ++run.current;
    // Some browsers stop after 15 seconds of one text, so sentences go one by one.
    const parts = [...text.matchAll(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g)].flatMap((m) => { const out: [string, number][] = []; for (let i = 0; i < m[0].length; i += 200) out.push([m[0].slice(i, i + 200), m.index + i]); return out; }).filter(([s]) => s.trim());
    const next = (i: number) => {
      if (id !== run.current) return;
      if (i >= parts.length) { setState('idle'); setAt(null); return; }
      const [s, from] = parts[i];
      const u = new SpeechSynthesisUtterance(s);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = o.rate;
      u.pitch = o.pitch;
      setAt([from, from + s.length]);
      u.onboundary = (e) => { if (id === run.current && e.name === 'word') { const w = /^\S+/.exec(s.slice(e.charIndex))?.[0].length ?? 0; setAt([from + e.charIndex, from + e.charIndex + w]); } };
      u.onend = () => next(i + 1);
      u.onerror = (e) => { if (id === run.current && e.error !== 'canceled' && e.error !== 'interrupted') { setState('idle'); setAt(null); } };
      synth.speak(u);
    };
    setState('on');
    next(0);
  };
  const halt = () => { run.current++; synth?.cancel(); setState('idle'); setAt(null); };
  if (!synth) return <Panel><Callout tone="error">This browser cannot speak text.</Callout></Panel>;
  return (
    <Panel bodyClassName="space-y-5">
      {state === 'idle' ? <Field label="Text" htmlFor="ts-t"><TextArea id="ts-t" value={text} rows={8} onChange={(e) => setText(e.target.value)} mono={false} /></Field> : <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-surface p-3 text-sm leading-relaxed text-ink">{text.slice(0, at?.[0] ?? 0)}<mark className="rounded bg-primary/30 text-ink">{at ? text.slice(...at) : ''}</mark>{text.slice(at?.[1] ?? 0)}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Voice" htmlFor="ts-v" hint={list.length ? undefined : 'No voice is installed on this device.'}><Select id="ts-v" value={voice?.voiceURI ?? ''} onChange={(e) => save({ ...o, voice: e.target.value })}>{list.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang}{v.localService ? '' : ', online'})</option>)}</Select></Field>
        <Slider id="ts-r" label="Speed" min={0.5} max={3} step={0.1} value={o.rate} onChange={(rate) => save({ ...o, rate })} />
        <Slider id="ts-p" label="Pitch" min={0} max={2} step={0.1} value={o.pitch} onChange={(pitch) => save({ ...o, pitch })} />
      </div>
      <Row>
        {state === 'idle' ? <Button variant="primary" disabled={!text.trim() || !list.length} onClick={speak} icon={<Play className="h-4 w-4" />}>Read aloud</Button> : (<><Button variant="primary" onClick={() => { if (state === 'on') { synth.pause(); setState('paused'); } else { synth.resume(); setState('on'); } }}>{state === 'on' ? 'Pause' : 'Go on'}</Button><Button onClick={halt} icon={<Square className="h-4 w-4" />}>Stop</Button></>)}
        {voices.some((v) => !v.localService) && <Checkbox label="Also show voices that need the internet" checked={o.online} onChange={(e) => save({ ...o, online: e.target.checked })} />}
      </Row>
    </Panel>
  );
}

/* ---- Microphone ---- */
function useMic() {
  const [err, setErr] = useState('');
  const [m, setM] = useState<{ stream: MediaStream; an: AnalyserNode; name: string } | null>(null);
  const held = useRef<MediaStream | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(held.current); }; }, []);
  const open = async (raw = true) => {
    setErr('');
    try {
      const c = audio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true });
      if (!alive.current) return stop(stream);
      stop(held.current);
      held.current = stream;
      const an = new AnalyserNode(c, { fftSize: 4096, smoothingTimeConstant: 0 });
      new MediaStreamAudioSourceNode(c, { mediaStream: stream }).connect(an);
      setM({ stream, an, name: stream.getAudioTracks()[0]?.label ?? '' });
    } catch (e) { setErr(mediaError(e, 'microphone')); }
  };
  const close = () => { stop(held.current); held.current = null; setM(null); };
  return { m, err, open, close };
}
const level = (an: AnalyserNode, buf: Float32Array<ArrayBuffer>) => { an.getFloatTimeDomainData(buf); let [e, pk] = [0, 0]; for (const x of buf) { e += x * x; pk = Math.max(pk, Math.abs(x)); } return { rms: Math.sqrt(e / buf.length), pk }; };
const LOCAL_MIC = <Hint>The sound stays in this tab. Nothing is recorded or sent.</Hint>;

function Scope({ an }: { an: AnalyserNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const buf = useMemo(() => new Float32Array(an.fftSize), [an]);
  useTick(true, 0, () => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    an.getFloatTimeDomainData(buf);
    g.clearRect(0, 0, c.width, c.height);
    g.strokeStyle = getComputedStyle(c).color;
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < c.width; x += 2) g.lineTo(x, c.height / 2 - buf[Math.floor((x / c.width) * 2048)] * c.height * 0.9);
    g.stroke();
  });
  return <canvas ref={ref} width={800} height={160} className="h-32 w-full rounded-md border border-line bg-surface text-primary" role="img" aria-label="Wave of the sound" />;
}
const Meter = ({ db, hold }: { db: number; hold?: number }) => <div className="relative h-4 w-full overflow-hidden rounded bg-surface" role="meter" aria-label="Level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(Math.max(-60, db))}><div className={cn('h-full', db > -3 ? 'bg-danger' : 'bg-success')} style={{ width: `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%` }} />{hold !== undefined && <span className="absolute top-0 h-full w-0.5 bg-ink" style={{ left: `${Math.max(0, Math.min(99.5, ((hold + 60) / 60) * 100))}%` }} />}</div>;

export function MicTest() {
  const mic = useMic();
  const best = useRef(-99);
  const buf = useMemo(() => new Float32Array(4096), []);
  const [db, setDb] = useState(-99);
  useTick(Boolean(mic.m), 50, () => { const d = 20 * Math.log10(level(mic.m!.an, buf).pk + 1e-9); best.current = Math.max(best.current, d); setDb(d); });
  const [clip, setClip] = useState('');
  const rec = async () => { if (!mic.m) return; setClip('rec'); const r = new MediaRecorder(mic.m.stream); const parts: Blob[] = []; r.ondataavailable = (e) => parts.push(e.data); r.onstop = () => setClip(URL.createObjectURL(new Blob(parts, { type: r.mimeType }))); r.start(); setTimeout(() => r.state !== 'inactive' && r.stop(), 4000); };
  useEffect(() => () => { if (clip.startsWith('blob:')) URL.revokeObjectURL(clip); }, [clip]);
  const set = mic.m?.stream.getAudioTracks()[0]?.getSettings();
  return (
    <Panel bodyClassName="space-y-5">
      {!mic.m ? <Row className="py-8"><Button variant="primary" icon={<Mic className="h-4 w-4" />} onClick={() => { best.current = -99; void mic.open(false); }}>Test the microphone</Button></Row> : (
        <>
          <p className="text-sm text-ink"><span className="text-muted">Device: </span>{mic.m.name || 'Microphone'}{set?.sampleRate ? `, ${set.sampleRate} Hz` : ''}</p>
          <Scope an={mic.m.an} />
          <Meter db={db} hold={best.current} />
          <p role="status" className="text-center text-sm font-medium text-ink">{best.current > -35 ? 'It works: the microphone hears you.' : 'Say something. Nothing is heard yet.'}</p>
          <Row><Button onClick={rec} disabled={clip === 'rec'}>{clip === 'rec' ? 'Recording for 4 seconds …' : 'Record and hear yourself'}</Button><Button onClick={mic.close}>Stop</Button></Row>
          {clip.startsWith('blob:') && <audio src={clip} controls autoPlay className="mx-auto" />}
        </>
      )}
      {mic.err && <Callout tone="error">{mic.err}</Callout>}
      {LOCAL_MIC}
    </Panel>
  );
}

export function SoundMeter() {
  const mic = useMic();
  const [cal, setCal] = useStored('sound-meter', 94);
  const buf = useMemo(() => new Float32Array(4096), []);
  const [v, set] = useState({ now: 0, avg: 0, max: 0, e: 0, n: 0, hist: [] as number[] });
  useTick(Boolean(mic.m), 125, () => { const r = level(mic.m!.an, buf).rms; const d = Math.max(0, 20 * Math.log10(r + 1e-9) + cal); set((o) => { const [e, n] = [o.e + 10 ** (d / 10), o.n + 1]; return { now: d, max: Math.max(o.max, d), e, n, avg: 10 * Math.log10(e / n), hist: [...o.hist.slice(-159), d] }; }); });
  const like = v.now < 30 ? 'a whisper' : v.now < 45 ? 'a quiet room' : v.now < 60 ? 'an office' : v.now < 70 ? 'talking' : v.now < 85 ? 'a busy street' : v.now < 100 ? 'a lawn mower: harmful after some hours' : 'a concert: harmful after minutes';
  return (
    <Panel bodyClassName="space-y-5">
      {!mic.m ? <Row className="py-8"><Button variant="primary" icon={<Mic className="h-4 w-4" />} onClick={() => { set({ now: 0, avg: 0, max: 0, e: 0, n: 0, hist: [] }); void mic.open(); }}>Measure</Button></Row> : (
        <>
          <Big>{Math.round(v.now)}<span className="text-[0.4em]"> dB</span></Big>
          <p className="text-center text-sm text-muted">About like {like}</p>
          <svg viewBox="0 0 160 60" preserveAspectRatio="none" className="h-28 w-full rounded-md border border-line bg-surface text-primary" role="img" aria-label="Level over the last 20 seconds"><polyline fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" points={v.hist.map((d, i) => `${i},${60 - Math.min(120, d) / 2}`).join(' ')} /></svg>
          <div className="grid grid-cols-2 gap-3 text-center text-sm"><p className="rounded-md border border-line py-2">Average <strong className="tabular-nums text-ink">{Math.round(v.avg)} dB</strong></p><p className="rounded-md border border-line py-2">Loudest <strong className="tabular-nums text-ink">{Math.round(v.max)} dB</strong></p></div>
          <Row><Button onClick={() => set({ now: 0, avg: 0, max: 0, e: 0, n: 0, hist: [] })}>Start anew</Button><Button onClick={mic.close}>Stop</Button></Row>
        </>
      )}
      <Field label="Correction" htmlFor="sm-c" hint="Compare with a real meter and move this until both show the same."><RangeInput id="sm-c" label="Correction" min={60} max={130} value={cal} onChange={setCal} /></Field>
      {mic.err && <Callout tone="error">{mic.err}</Callout>}
      {LOCAL_MIC}
    </Panel>
  );
}

const TUNINGS: Record<string, [string, number[]]> = { all: ['Any note', []], guitar: ['Guitar', [40, 45, 50, 55, 59, 64]], dropd: ['Guitar, drop D', [38, 45, 50, 55, 59, 64]], bass: ['Bass', [28, 33, 38, 43]], ukulele: ['Ukulele', [67, 60, 64, 69]], violin: ['Violin', [55, 62, 69, 76]], viola: ['Viola', [48, 55, 62, 69]], cello: ['Cello', [36, 43, 50, 57]], mandolin: ['Mandolin', [55, 62, 69, 76]], banjo: ['Banjo', [67, 50, 55, 59, 62]] };
export function Tuner() {
  const mic = useMic();
  const [o, save] = useStored('tuner', { a4: 440, set: 'guitar' });
  const buf = useMemo(() => new Float32Array(4096), []);
  const [hz, setHz] = useState<number | null>(null);
  const last = useRef<number[]>([]);
  useTick(Boolean(mic.m), 60, () => {
    mic.m!.an.getFloatTimeDomainData(buf);
    const f = pitch(buf, mic.m!.an.context.sampleRate, 27, 1500);
    last.current = f ? [...last.current.slice(-4), f] : last.current.slice(1);
    // The middle of the last few, so that a single wrong octave does not flash up.
    setHz(last.current.length > 2 ? [...last.current].sort((a, b) => a - b)[last.current.length >> 1] : null);
  });
  const strings = TUNINGS[o.set]?.[1] ?? [];
  const m = hz ? 69 + 12 * Math.log2(hz / o.a4) : 0;
  const goal = strings.length ? strings.reduce((a, s) => (Math.abs(s - m) < Math.abs(a - m) ? s : a)) : Math.round(m);
  const cents = Math.max(-50, Math.min(50, (m - goal) * 100));
  const good = hz !== null && Math.abs(m - goal) * 100 < 5;
  return (
    <Panel bodyClassName="space-y-6">
      <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
        <Field label="Instrument" htmlFor="tu-i"><Select id="tu-i" value={o.set} onChange={(e) => save({ ...o, set: e.target.value })}>{Object.entries(TUNINGS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="A4 (Hz)" htmlFor="tu-a"><Input id="tu-a" type="number" min={400} max={480} value={o.a4} onChange={(e) => { const v = Number(e.target.value); if (v > 0) save({ ...o, a4: v }); }} /></Field>
      </div>
      <Big className={cn(good && 'text-success')}>{mic.m && hz ? noteName(goal) : '–'}</Big>
      <div className="relative mx-auto h-10 max-w-lg rounded-md border border-line bg-surface" aria-hidden="true"><span className="absolute inset-y-0 left-1/2 w-px bg-control" />{hz && <span className={cn('absolute inset-y-1 w-1.5 -translate-x-1/2 rounded', good ? 'bg-success' : 'bg-danger')} style={{ left: `${50 + cents * 0.96}%` }} />}</div>
      <p role="status" className="text-center text-sm text-ink">{!mic.m ? 'Turn on the microphone and play a string.' : hz === null ? 'Play one string.' : `${hz.toFixed(1)} Hz: ${good ? 'in tune' : m > goal ? 'too high, loosen' : 'too low, tighten'}`}</p>
      <Row>{mic.m ? <Button onClick={() => { mic.close(); setHz(null); last.current = []; }}>Stop</Button> : <Button variant="primary" icon={<Mic className="h-4 w-4" />} onClick={() => void mic.open()}>Use the microphone</Button>}</Row>
      {strings.length > 0 && <Row>{strings.map((s, i) => <Button key={i} size="sm" onClick={() => beep(hzOf(s, o.a4), 2, 0, 0.3, 'triangle')}>Hear {noteName(s)}</Button>)}</Row>}
      {mic.err && <Callout tone="error">{mic.err}</Callout>}
      {LOCAL_MIC}
    </Panel>
  );
}

interface Take { id: number; url: string; blob: Blob; secs: number; ext: string }
export function VoiceRecorder() {
  const mic = useMic();
  const [list, set] = useState<Take[]>([]);
  const [from, setFrom] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const buf = useMemo(() => new Float32Array(4096), []);
  const [db, setDb] = useState(-99);
  const [err, setErr] = useState('');
  const [clean, setClean] = useStored('recorder-clean', true);
  useTick(Boolean(mic.m), 60, () => setDb(20 * Math.log10(level(mic.m!.an, buf).pk + 1e-9)));
  const urls = useRef<string[]>([]);
  useEffect(() => () => { if (rec.current?.state !== 'inactive') rec.current?.stop(); urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  useEffect(() => {
    if (!mic.m || rec.current) return;
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const r = new MediaRecorder(mic.m.stream, type ? { mimeType: type } : {});
    const parts: Blob[] = [];
    const t = performance.now();
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { rec.current = null; const blob = new Blob(parts, { type: r.mimeType }); const url = URL.createObjectURL(blob); urls.current.push(url); set((l) => [{ id: Date.now(), url, blob, secs: (performance.now() - t) / 1000, ext: /mp4/.test(r.mimeType) ? 'm4a' : /ogg/.test(r.mimeType) ? 'ogg' : 'webm' }, ...l]); mic.close(); setFrom(0); };
    r.start(1000);
    rec.current = r;
    setFrom(t);
  }, [mic]);
  const wav = async (t: Take) => { setErr(''); try { const a = await audio().decodeAudioData(await t.blob.arrayBuffer()); const { downloadBlob } = await import('../utils/download'); downloadBlob(new Blob([toWav({ rate: a.sampleRate, channels: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i) as Float32Array<ArrayBuffer>) })], { type: 'audio/wav' }), `recording-${t.id}.wav`); } catch { setErr('This recording could not be turned into WAV.'); } };
  return (
    <Panel bodyClassName="space-y-5">
      <Big label="Length">{clock(from ? performance.now() - from : 0, 1)}</Big>
      {mic.m && <Meter db={db} />}
      <Row>{mic.m ? <Button variant="primary" onClick={() => rec.current?.stop()} icon={<Square className="h-4 w-4" />}>Stop</Button> : <Button variant="primary" onClick={() => void mic.open(!clean)} icon={<Mic className="h-4 w-4" />}>Record</Button>}<Checkbox label="Reduce noise (for speech)" checked={clean} disabled={Boolean(mic.m)} onChange={(e) => setClean(e.target.checked)} /></Row>
      {(mic.err || err) && <Callout tone="error">{mic.err || err}</Callout>}
      <ul className="space-y-3">{list.map((t, i) => <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-md border border-line p-3"><span className="text-sm text-ink">Recording {list.length - i}, {clock(t.secs * 1000)}</span><audio src={t.url} controls className="h-9 min-w-0 flex-1 basis-56" /><DownloadButton content={t.blob} fileName={`recording-${t.id}.${t.ext}`} mime={t.blob.type} label={t.ext.toUpperCase()} /><Button size="sm" variant="ghost" onClick={() => void wav(t)}>WAV</Button></li>)}</ul>
      <Hint>Recordings stay in this tab until you save them. Closing the page deletes them.</Hint>
    </Panel>
  );
}

/* ---- Instruments ---- */
const KEYS = 'awsedftgyhujkolp';
function pluck(midi: number, wave: string, len = 1.4) {
  const c = audio();
  const t = c.currentTime;
  const g = new GainNode(c, { gain: 0 });
  g.gain.linearRampToValueAtTime(0.28, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(c.destination);
  const f = hzOf(midi);
  const add = (type: OscillatorType, k: number, v: number) => { const o = new OscillatorNode(c, { type, frequency: f * k }); o.connect(new GainNode(c, { gain: v })).connect(g); o.start(t); o.stop(t + len); };
  if (wave === 'piano') { add('triangle', 1, 0.8); add('sine', 2, 0.3); add('sine', 3, 0.12); } else if (wave === 'organ') { add('sine', 1, 0.6); add('sine', 2, 0.4); add('sine', 4, 0.2); } else add('sawtooth', 1, 0.35);
}
export function Piano() {
  const [o, save] = useStored('piano', { oct: 4, wave: 'piano', names: true });
  const [down, setDown] = useState<number[]>([]);
  const base = (o.oct + 1) * 12;
  const hit = (m: number) => { pluck(m, o.wave, o.wave === 'organ' ? 0.8 : 1.6); setDown((d) => [...d, m]); setTimeout(() => setDown((d) => { const i = d.indexOf(m); return i < 0 ? d : d.filter((_, k) => k !== i); }), 180); };
  useKey((e) => { const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0) { if (!e.repeat) hit(base + i); return true; } if (e.key === 'z') save({ ...o, oct: Math.max(1, o.oct - 1) }); else if (e.key === 'x') save({ ...o, oct: Math.min(7, o.oct + 1) }); else return; return true; });
  const whites = Array.from({ length: 24 }, (_, i) => i).filter((i) => ![1, 3, 6, 8, 10].includes(i % 12));
  return (
    <Panel bodyClassName="space-y-5">
      <div className="overflow-x-auto pb-1">
        <div className="relative flex h-48 min-w-[42rem] touch-manipulation select-none">
          {whites.map((i) => <button key={i} type="button" onPointerDown={() => hit(base + i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hit(base + i); } }} aria-label={noteName(base + i)} className={cn('flex flex-1 items-end justify-center rounded-b border border-neutral-400 pb-2 text-xs text-neutral-600', down.includes(base + i) ? 'bg-sky-200' : 'bg-white')}>{o.names && (KEYS[i] ? `${noteName(base + i)} ${KEYS[i].toUpperCase()}` : noteName(base + i))}</button>)}
          {Array.from({ length: 24 }, (_, i) => i).filter((i) => !whites.includes(i)).map((i) => <button key={i} type="button" onPointerDown={() => hit(base + i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hit(base + i); } }} aria-label={noteName(base + i)} style={{ left: `${(whites.filter((w) => w < i).length / 14) * 100}%` }} className={cn('absolute top-0 flex h-28 w-[4.6%] -translate-x-1/2 items-end justify-center rounded-b border border-black pb-1 text-[10px] text-white', down.includes(base + i) ? 'bg-sky-700' : 'bg-neutral-900')}>{o.names && KEYS[i]?.toUpperCase()}</button>)}
        </div>
      </div>
      <Row>
        <Button onClick={() => save({ ...o, oct: Math.max(1, o.oct - 1) })}>Lower</Button><span className="text-sm text-muted">Octave {o.oct}</span><Button onClick={() => save({ ...o, oct: Math.min(7, o.oct + 1) })}>Higher</Button>
        <Segmented label="Sound" size="sm" value={o.wave} onChange={(wave) => save({ ...o, wave })} options={[{ value: 'piano', label: 'Piano' }, { value: 'organ', label: 'Organ' }, { value: 'synth', label: 'Synth' }]} />
        <Checkbox label="Names" checked={o.names} onChange={(e) => save({ ...o, names: e.target.checked })} />
      </Row>
      <Hint>Play with the keys <Key>A</Key> to <Key>P</Key>. <Key>Z</Key> and <Key>X</Key> change the octave.</Hint>
    </Panel>
  );
}

const DRUMS = ['Kick', 'Snare', 'Clap', 'Closed hat', 'Open hat', 'Tom', 'Cowbell'];
let hiss: AudioBuffer | undefined;
function drum(k: number, at: number) {
  const c = audio();
  const t = c.currentTime + at;
  if (!hiss) { hiss = new AudioBuffer({ length: c.sampleRate, sampleRate: c.sampleRate, numberOfChannels: 1 }); hiss.copyToChannel(Float32Array.from({ length: c.sampleRate }, () => Math.random() * 2 - 1), 0); }
  const env = (v: number, len: number) => { const g = new GainNode(c, { gain: 0 }); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); g.connect(c.destination); return g; };
  const osc = (f0: number, f1: number, len: number, v: number, type: OscillatorType = 'sine') => { const o = new OscillatorNode(c, { type, frequency: f0 }); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.5); o.connect(env(v, len)); o.start(t); o.stop(t + len); };
  const shh = (type: BiquadFilterType, f: number, len: number, v: number, off = 0) => { const s = new AudioBufferSourceNode(c, { buffer: hiss }); const g = env(v, len); s.connect(new BiquadFilterNode(c, { type, frequency: f })).connect(g); s.start(t + off, Math.random() * 0.5, len); };
  if (k === 0) osc(150, 45, 0.4, 0.9);
  if (k === 1) { osc(220, 160, 0.14, 0.35, 'triangle'); shh('highpass', 1500, 0.18, 0.4); }
  if (k === 2) { shh('bandpass', 1300, 0.2, 0.7); shh('bandpass', 1300, 0.2, 0.4, 0.012); }
  if (k === 3) shh('highpass', 8000, 0.05, 0.25);
  if (k === 4) shh('highpass', 7500, 0.35, 0.25);
  if (k === 5) osc(180, 90, 0.3, 0.6);
  if (k === 6) { osc(560, 555, 0.18, 0.12, 'square'); osc(845, 840, 0.18, 0.12, 'square'); }
}
const BEATS: Record<string, string[]> = { Rock: ['x.......x.x.....', '....x.......x...', '', 'x.x.x.x.x.x.x.x.'], House: ['x...x...x...x...', '', '....x.......x...', '', '..x...x...x...x.'], 'Hip hop': ['x..x......x.....', '....x.......x...', '', 'x.x.x.xxx.x.x.x.'], 'Bossa nova': ['x..xx..xx..xx..x', '', '', 'xxxxxxxxxxxxxxxx', '', '', 'x..x..x...x..x..'], Empty: [] };
const grid = (name: string) => DRUMS.map((_, r) => Array.from({ length: 16 }, (_, i) => BEATS[name][r]?.[i] === 'x'));
export function DrumMachine() {
  const [o, save] = useStored('drums', { bpm: 110, swing: 0, g: grid('Rock') }, (v) => Array.isArray((v as { g?: unknown }).g) && (v as { g: unknown[] }).g.length === DRUMS.length);
  const step = 60 / o.bpm / 4;
  const seq = useSequencer(step, (i, at) => o.g.forEach((row, r) => { if (row[i % 16]) drum(r, at + (i % 2 ? (step * o.swing) / 150 : 0)); }));
  useKey((e) => { if (e.key !== ' ') return; seq.toggle(); return true; });
  return (
    <Panel bodyClassName="space-y-5">
      <Row><Button variant="primary" onClick={seq.toggle} icon={seq.on ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}>{seq.on ? 'Stop' : 'Play'}</Button>{Object.keys(BEATS).map((b) => <Button key={b} size="sm" onClick={() => save({ ...o, g: grid(b) })}>{b}</Button>)}</Row>
      <div className="overflow-x-auto">
        <table className="mx-auto border-separate border-spacing-1"><tbody>
          {DRUMS.map((d, r) => <tr key={d}><th scope="row" className="whitespace-nowrap pr-2 text-left text-xs font-medium text-muted"><button type="button" className="hover:text-ink" onClick={() => drum(r, 0)}>{d}</button></th>{o.g[r].map((on, i) => <td key={i} className="p-0"><button type="button" aria-label={`${d}, step ${i + 1}`} aria-pressed={on} onClick={() => save({ ...o, g: o.g.map((row, y) => (y === r ? row.map((v, x) => (x === i ? !v : v)) : row)) })} className={cn('h-8 w-7 rounded border', on ? 'border-primary bg-primary' : i % 8 < 4 ? 'border-line bg-surface' : 'border-line bg-line', seq.step >= 0 && seq.step % 16 === i && 'ring-2 ring-ink/40')} /></td>)}</tr>)}
        </tbody></table>
      </div>
      <div className="mx-auto grid max-w-lg gap-4 sm:grid-cols-2"><Slider id="dm-b" label="Tempo (BPM)" min={40} max={220} value={o.bpm} onChange={(bpm) => save({ ...o, bpm })} /><Slider id="dm-s" label="Swing (%)" min={0} max={50} value={o.swing} onChange={(swing) => save({ ...o, swing })} /></div>
    </Panel>
  );
}

const DTMF: Record<string, [number, number]> = Object.fromEntries('123A456B789C*0#D'.split('').map((k, i) => [k, [[697, 770, 852, 941][i >> 2], [1209, 1336, 1477, 1633][i % 4]]]));
export function DtmfTones() {
  const [s, set] = useState('');
  const press = (k: string, at = 0, len = 0.18) => DTMF[k].forEach((f) => beep(f, len, at, 0.18));
  useKey((e) => { const k = e.key.toUpperCase(); if (k in DTMF && !e.repeat) { press(k); set((x) => x + k); return true; } if (e.key === 'Backspace') { set((x) => x.slice(0, -1)); return true; } });
  const clean = [...s.toUpperCase()].filter((c) => c in DTMF || c === ',');
  return (
    <Panel bodyClassName="space-y-5">
      <div className="mx-auto grid max-w-xs grid-cols-4 gap-2">{Object.keys(DTMF).sort((a, b) => '123A456B789C*0#D'.indexOf(a) - '123A456B789C*0#D'.indexOf(b)).map((k) => <button key={k} type="button" onClick={() => { press(k); set((x) => x + k); }} className="rounded-md border border-line bg-surface py-3 hover:border-control active:bg-primary/20"><span className="block text-xl font-semibold text-ink">{k}</span><span className="text-[10px] text-muted">{DTMF[k].join(' + ')}</span></button>)}</div>
      <Field label="Number" htmlFor="dt-n" hint="A comma is a pause of one second."><Input id="dt-n" mono value={s} maxLength={200} onChange={(e) => set(e.target.value)} /></Field>
      <Row><Button variant="primary" disabled={!clean.length} onClick={() => { let t = 0.05; for (const k of clean) { if (k === ',') { t += 1; continue; } press(k, t, 0.1); t += 0.18; } }}>Play the number</Button><Button disabled={!s} onClick={() => set('')}>Clear</Button></Row>
    </Panel>
  );
}

const STEPS = ['Unison', 'Minor second', 'Major second', 'Minor third', 'Major third', 'Fourth', 'Tritone', 'Fifth', 'Minor sixth', 'Major sixth', 'Minor seventh', 'Major seventh', 'Octave'];
const LEVELS: Record<string, number[]> = { easy: [4, 7, 12], medium: [2, 3, 4, 5, 7, 9, 12], hard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
export function EarTraining() {
  const [lv, setLv] = useStored('ear', 'easy', (v) => String(v) in LEVELS);
  const [mode, setMode] = useState('up');
  const [q, setQ] = useState<{ base: number; step: number } | null>(null);
  const [said, setSaid] = useState<number | null>(null);
  const [score, setScore] = useState({ ok: 0, n: 0 });
  const play = (x: { base: number; step: number }) => { const [a, b] = mode === 'down' ? [x.base + x.step, x.base] : [x.base, x.base + x.step]; beep(hzOf(a), 0.7, 0.05, 0.25, 'triangle'); beep(hzOf(b), 0.9, mode === 'both' ? 0.05 : 0.75, 0.25, 'triangle'); };
  const next = () => { const list = LEVELS[lv]; const x = { base: 52 + Math.floor(Math.random() * 16), step: list[Math.floor(Math.random() * list.length)] }; setQ(x); setSaid(null); play(x); };
  return (
    <Panel bodyClassName="space-y-6 py-6">
      <Row><Segmented label="Level" size="sm" value={lv} onChange={(v) => { setLv(v); setQ(null); setSaid(null); setScore({ ok: 0, n: 0 }); }} options={[{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'All' }]} /><Segmented label="Notes" size="sm" value={mode} onChange={setMode} options={[{ value: 'up', label: 'Up' }, { value: 'down', label: 'Down' }, { value: 'both', label: 'Together' }]} /></Row>
      <Row><Button variant="primary" onClick={next}>{q ? 'Next' : 'Start'}</Button><Button disabled={!q} onClick={() => q && play(q)}>Hear it again</Button></Row>
      <div className="mx-auto grid max-w-xl grid-cols-2 gap-2 sm:grid-cols-3">{LEVELS[lv].map((s) => <Button key={s} disabled={!q || said !== null} className={cn(said !== null && s === q?.step && 'border-success text-success', said === s && s !== q?.step && 'border-danger text-danger')} onClick={() => { setSaid(s); setScore((x) => ({ ok: x.ok + Number(s === q!.step), n: x.n + 1 })); }}>{STEPS[s]}</Button>)}</div>
      <p role="status" className="text-center text-sm text-ink">{said === null ? (q ? 'Which interval is it?' : 'You hear two notes and name the distance.') : said === q!.step ? 'Right.' : `It was a ${STEPS[q!.step].toLowerCase()} (${plural(q!.step, 'semitone')}).`}{score.n > 0 && ` ${score.ok} of ${score.n} right.`}</p>
    </Panel>
  );
}
