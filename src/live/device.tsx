import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Circle, Square } from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { Button, Callout, Checkbox, CopyButton, Field, Input, KeyValueList, Panel, RangeInput, Select, cn, formatSize } from '../ui';
import { Big, FullScreen, Hint, Row, clock, mediaError, plural, stop, useKey, useStored, useTick, useWake } from './kit';
import { frameRate } from './logic';

/* ---- Camera and screen ---- */
export function WebcamTest() {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [err, setErr] = useState('');
  const [mirror, setMirror] = useStored('webcam-mirror', true);
  const [info, setInfo] = useState({ w: 0, h: 0, fps: 0 });
  const held = useRef<MediaStream | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(held.current); }; }, []);
  const open = async (id?: string) => {
    setErr('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      if (!alive.current) return stop(s);
      stop(held.current);
      held.current = s;
      setStream(s);
      setCams((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'));
    } catch (e) { setErr(mediaError(e, 'camera')); }
  };
  useEffect(() => {
    const v = video.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    // Real frames are counted, since the driver's own number is often only a wish.
    let [n, t0, id] = [0, performance.now(), 0];
    const each = () => { n++; const t = performance.now(); if (t - t0 > 1000) { setInfo({ w: v.videoWidth, h: v.videoHeight, fps: Math.round((n * 1000) / (t - t0)) }); n = 0; t0 = t; } id = v.requestVideoFrameCallback(each); };
    if ('requestVideoFrameCallback' in v) id = v.requestVideoFrameCallback(each);
    const size = () => setInfo((i) => ({ ...i, w: v.videoWidth, h: v.videoHeight }));
    v.addEventListener('loadedmetadata', size);
    return () => { if (id) v.cancelVideoFrameCallback(id); v.removeEventListener('loadedmetadata', size); };
  }, [stream]);
  const shot = () => {
    const v = video.current!;
    const c = document.createElement('canvas');
    [c.width, c.height] = [v.videoWidth, v.videoHeight];
    const g = c.getContext('2d')!;
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0);
    c.toBlob((b) => b && downloadBlob(b, 'photo.png'), 'image/png');
  };
  const track = stream?.getVideoTracks()[0];
  return (
    <Panel bodyClassName="space-y-5">
      {!stream ? <Row className="py-10"><Button variant="primary" icon={<Camera className="h-4 w-4" />} onClick={() => void open()}>Turn on the camera</Button></Row> : (
        <>
          <video ref={video} autoPlay playsInline muted className={cn('mx-auto max-h-[60vh] w-full rounded-md bg-black object-contain', mirror && '-scale-x-100')} />
          <Row><Button variant="primary" onClick={shot}>Save a photo</Button><Checkbox label="Mirror" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /><Button onClick={() => { stop(held.current); held.current = null; setStream(null); }}>Turn off</Button></Row>
          {cams.length > 1 && <Field label="Camera" htmlFor="wc-c"><Select id="wc-c" value={track?.getSettings().deviceId ?? ''} onChange={(e) => void open(e.target.value)}>{cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}</Select></Field>}
          <KeyValueList items={[{ label: 'Device', value: track?.label || 'Camera' }, { label: 'Resolution', value: info.w ? `${info.w} × ${info.h} (${((info.w * info.h) / 1e6).toFixed(1)} megapixels)` : '…' }, { label: 'Frames a second', value: info.fps ? String(info.fps) : 'counting …' }]} />
        </>
      )}
      {err && <Callout tone="error">{err}</Callout>}
      <Hint>The picture stays in this tab. Nothing is recorded or sent.</Hint>
    </Panel>
  );
}

export function ScreenRecorder() {
  const [o, save] = useStored('screen-recorder', { mic: false, sys: true });
  const [err, setErr] = useState('');
  const [from, setFrom] = useState(0);
  const [clip, setClip] = useState<{ url: string; blob: Blob; ext: string; secs: number } | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const all = useRef<MediaStream[]>([]);
  const url = useRef('');
  useTick(from > 0, 200);
  const off = () => { all.current.forEach(stop); all.current = []; };
  useEffect(() => () => { if (rec.current && rec.current.state !== 'inactive') { rec.current.onstop = null; rec.current.stop(); } off(); URL.revokeObjectURL(url.current); }, []);
  const can = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
  const start = async () => {
    setErr('');
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: o.sys });
      all.current = [screen];
      const tracks = [...screen.getVideoTracks()];
      const sounds = screen.getAudioTracks().length ? [screen] : [];
      if (o.mic) { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); all.current.push(m); sounds.push(m); }
      if (sounds.length === 1) tracks.push(...sounds[0].getAudioTracks());
      if (sounds.length > 1) { const { audio } = await import('./kit'); const c = audio(); const to = new MediaStreamAudioDestinationNode(c); sounds.forEach((s) => new MediaStreamAudioSourceNode(c, { mediaStream: s }).connect(to)); all.current.push(to.stream); tracks.push(...to.stream.getAudioTracks()); }
      const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
      const r = new MediaRecorder(new MediaStream(tracks), { ...(type && { mimeType: type }), videoBitsPerSecond: 6e6 });
      const parts: Blob[] = [];
      const t = performance.now();
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => { off(); rec.current = null; setFrom(0); const blob = new Blob(parts, { type: r.mimeType }); URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(blob); setClip({ url: url.current, blob, ext: /mp4/.test(r.mimeType) ? 'mp4' : 'webm', secs: (performance.now() - t) / 1000 }); };
      // The browser's own “Stop sharing” ends the recording too.
      screen.getVideoTracks()[0].addEventListener('ended', () => r.state !== 'inactive' && r.stop());
      r.start(1000);
      rec.current = r;
      setClip(null);
      setFrom(t);
    } catch (e) { off(); setErr((e as Error).name === 'NotAllowedError' ? 'Nothing was chosen, or the browser may not record the screen.' : mediaError(e, 'screen')); }
  };
  return (
    <Panel bodyClassName="space-y-5 py-6">
      {!can ? <Callout tone="error">This browser cannot record the screen. Phones have a recorder of their own.</Callout> : (
        <>
          <Big>{clock(from ? performance.now() - from : 0)}</Big>
          <Row>{from ? <Button variant="primary" icon={<Square className="h-4 w-4" />} onClick={() => rec.current?.stop()}>Stop</Button> : <Button variant="primary" icon={<Circle className="h-4 w-4" />} onClick={() => void start()}>Choose what to record</Button>}</Row>
          <Row className="gap-4"><Checkbox label="Sound of the tab or system" checked={o.sys} disabled={from > 0} onChange={(e) => save({ ...o, sys: e.target.checked })} /><Checkbox label="Microphone" checked={o.mic} disabled={from > 0} onChange={(e) => save({ ...o, mic: e.target.checked })} /></Row>
        </>
      )}
      {err && <Callout tone="error">{err}</Callout>}
      {clip && <div className="space-y-3"><video src={clip.url} controls playsInline className="max-h-[60vh] w-full rounded-md bg-black" /><Row><Button variant="primary" onClick={() => downloadBlob(clip.blob, `screen-recording.${clip.ext}`)}>Save {clip.ext.toUpperCase()} ({formatSize(clip.blob.size)})</Button><span className="text-sm text-muted">{clock(clip.secs * 1000)}</span></Row></div>}
      <Hint>The recording is kept in memory until you save it. Nothing is uploaded.</Hint>
    </Panel>
  );
}

export function ScreenResolution() {
  const [, again] = useState(0);
  useEffect(() => { const f = () => again((n) => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const s = window.screen;
  const r = window.devicePixelRatio;
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const [w, h] = [Math.round(s.width * r), Math.round(s.height * r)];
  const ratio = s.width / s.height;
  const known = ([[16 / 9, '16:9'], [16 / 10, '16:10'], [21 / 9, '21:9'], [4 / 3, '4:3'], [3 / 2, '3:2'], [5 / 4, '5:4'], [32 / 9, '32:9'], [9 / 16, '9:16'], [9 / 19.5, '9:19.5'], [9 / 20, '9:20'], [3 / 4, '3:4']] as [number, string][]).find(([v]) => Math.abs(v - ratio) < 0.012 * v)?.[1] ?? `${s.width / g(s.width, s.height)}:${s.height / g(s.width, s.height)}`;
  const items = [['Screen', `${s.width} × ${s.height}`], ['In device pixels', `${w} × ${h}`], ['Window (viewport)', `${innerWidth} × ${innerHeight}`], ['Browser window', `${outerWidth} × ${outerHeight}`], ['Usable screen', `${s.availWidth} × ${s.availHeight}`], ['Pixel ratio', String(Math.round(r * 1000) / 1000)], ['Shape', known], ['Orientation', s.orientation?.type.split('-')[0] ?? (ratio > 1 ? 'landscape' : 'portrait')], ['Colour depth', `${s.colorDepth} bits`], ['Wide colours (P3)', matchMedia('(color-gamut: p3)').matches ? 'yes' : 'no'], ['HDR', matchMedia('(dynamic-range: high)').matches ? 'yes' : 'no']] as const;
  return <Panel title="This screen" actions={<CopyButton text={items.map(([a, b]) => `${a}: ${b}`).join('\n')} />} bodyClassName="space-y-6"><Big className="!text-[clamp(2rem,9vw,5rem)]">{s.width} × {s.height}</Big><KeyValueList items={items.map(([label, value]) => ({ label, value }))} /></Panel>;
}

export function BrowserInfo() {
  const [more, setMore] = useState<[string, string][]>([]);
  useEffect(() => { let on = true; void (async () => { const out: [string, string][] = []; const ua = (navigator as unknown as { userAgentData?: { getHighEntropyValues: (k: string[]) => Promise<Record<string, string>> } }).userAgentData; try { const v = await ua?.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'model', 'uaFullVersion']); if (v) out.push(['Full version', v.uaFullVersion || 'unknown'], ['Processor', [v.architecture, v.bitness && `${v.bitness} bit`].filter(Boolean).join(', ') || 'unknown'], ['System version', v.platformVersion || 'unknown']); } catch { /* not offered */ } try { const e = await navigator.storage?.estimate(); if (e?.quota) out.push(['Storage for this site', `${formatSize(e.usage ?? 0)} of ${formatSize(e.quota)}`]); } catch { /* private window */ } if (on) setMore(out); })(); return () => { on = false; }; }, []);
  const ua = navigator.userAgent;
  const pick = ([[/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Microsoft Edge'], [/OPR\/([\d.]+)/, 'Opera'], [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'], [/(?:Firefox|FxiOS)\/([\d.]+)/, 'Firefox'], [/(?:Chrome|CriOS)\/([\d.]+)/, 'Chrome or a relative'], [/Version\/([\d.]+).*Safari/, 'Safari']] as [RegExp, string][]).find(([re]) => re.test(ua));
  const os = /iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iOS or iPadOS' : /Android/.test(ua) ? `Android ${/Android ([\d.]+)/.exec(ua)?.[1] ?? ''}`.trim() : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'unknown';
  const gl = useMemo(() => { try { const c = document.createElement('canvas').getContext('webgl'); const x = c?.getExtension('WEBGL_debug_renderer_info'); const v = c ? String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)) : 'none'; c?.getExtension('WEBGL_lose_context')?.loseContext(); return v; } catch { return 'none'; } }, []);
  const nav = navigator as Navigator & { deviceMemory?: number; globalPrivacyControl?: boolean };
  const q = (s: string) => matchMedia(s).matches;
  const items: [string, string][] = [['Browser', pick ? `${pick[1]} ${pick[0].exec(ua)![1]}` : 'unknown'], ['System', os], ...more, ['Languages', navigator.languages.join(', ')], ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone], ['Processor threads', String(navigator.hardwareConcurrency ?? 'unknown')], ['Memory', nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'not told'], ['Graphics', gl], ['Touch points', String(navigator.maxTouchPoints)], ['Dark mode', q('(prefers-color-scheme: dark)') ? 'on' : 'off'], ['Reduced motion', q('(prefers-reduced-motion: reduce)') ? 'on' : 'off'], ['Cookies', navigator.cookieEnabled ? 'allowed' : 'blocked'], ['Global Privacy Control', nav.globalPrivacyControl ? 'on' : 'off or not supported'], ['Online', navigator.onLine ? 'yes' : 'no'], ['User agent', ua]];
  return <Panel title="This browser" actions={<CopyButton text={items.map(([a, b]) => `${a}: ${b}`).join('\n')} />}><KeyValueList items={items.map(([label, value]) => ({ label, value }))} /></Panel>;
}

interface Battery extends EventTarget { charging: boolean; level: number; chargingTime: number; dischargingTime: number }
export function BatteryStatus() {
  const [b, setB] = useState<Battery | null | undefined>();
  const [, again] = useState(0);
  const first = useRef<{ t: number; level: number } | null>(null);
  useEffect(() => { let on = true; const get = (navigator as unknown as { getBattery?: () => Promise<Battery> }).getBattery; if (!get) { setB(null); return; } const f = () => again((n) => n + 1); const names = ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']; let held: Battery | undefined; get.call(navigator).then((x) => { if (!on) return; held = x; first.current = { t: Date.now(), level: x.level }; setB(x); names.forEach((n) => x.addEventListener(n, f)); }, () => on && setB(null)); return () => { on = false; names.forEach((n) => held?.removeEventListener(n, f)); }; }, []);
  const time = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : 'not known yet');
  const f = first.current;
  const rate = b && f && Date.now() - f.t > 60000 && b.level !== f.level ? ((b.level - f.level) * 100) / ((Date.now() - f.t) / 3600000) : null;
  if (b === null) return <Panel><Callout tone="info">This browser does not tell websites about the battery. Chrome, Edge and Opera do.</Callout></Panel>;
  return (
    <Panel bodyClassName="space-y-6 py-6">
      <Big>{b ? `${Math.round(b.level * 100)}%` : '…'}</Big>
      <div className="mx-auto h-4 max-w-md overflow-hidden rounded bg-surface" aria-hidden="true"><div className={cn('h-full', (b?.level ?? 1) < 0.2 ? 'bg-danger' : 'bg-success')} style={{ width: `${(b?.level ?? 0) * 100}%` }} /></div>
      {b && <KeyValueList items={[{ label: 'State', value: b.charging ? (b.level === 1 ? 'full, plugged in' : 'charging') : 'on battery' }, ...(b.charging ? (b.level < 1 ? [{ label: 'Full in', value: time(b.chargingTime) }] : []) : [{ label: 'Empty in', value: time(b.dischargingTime) }]), ...(rate !== null ? [{ label: 'Change since you opened the page', value: `${rate > 0 ? '+' : ''}${rate.toFixed(1)}% an hour` }] : [])]} />}
      <Hint>A desktop computer without a battery shows 100% and charging.</Hint>
    </Panel>
  );
}

/* ---- Keyboard, mouse, touch, gamepad ---- */
const ROWS: [string, string, number?][][] = [
  [['Escape', 'Esc'], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`] as [string, string]), ['PrintScreen', 'Prt'], ['ScrollLock', 'Scr'], ['Pause', 'Pau']],
  [['Backquote', '`'], ...'1234567890'.split('').map((d) => [`Digit${d}`, d] as [string, string]), ['Minus', '-'], ['Equal', '='], ['Backspace', '⌫', 2], ['Insert', 'Ins'], ['Home', 'Hm'], ['PageUp', 'PU']],
  [['Tab', 'Tab', 1.5], ...'QWERTYUIOP'.split('').map((d) => [`Key${d}`, d] as [string, string]), ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5], ['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PD']],
  [['CapsLock', 'Caps', 1.75], ...'ASDFGHJKL'.split('').map((d) => [`Key${d}`, d] as [string, string]), ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter', 2.25]],
  [['ShiftLeft', 'Shift', 1.25], ['IntlBackslash', '<'], ...'ZXCVBNM'.split('').map((d) => [`Key${d}`, d] as [string, string]), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', 2.75], ['ArrowUp', '↑']],
  [['ControlLeft', 'Ctrl', 1.25], ['MetaLeft', 'Meta', 1.25], ['AltLeft', 'Alt', 1.25], ['Space', 'Space', 5.5], ['AltRight', 'Alt', 1.25], ['MetaRight', 'Meta', 1.25], ['ContextMenu', 'Menu'], ['ControlRight', 'Ctrl', 1.25], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
  [['NumLock', 'Num'], ['NumpadDivide', '÷'], ['NumpadMultiply', '×'], ['NumpadSubtract', '−'], ...'7894561230'.split('').map((d) => [`Numpad${d}`, d] as [string, string]), ['NumpadDecimal', '.'], ['NumpadAdd', '+'], ['NumpadEnter', '↵']],
];
export function KeyboardTester() {
  const [down, setDown] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<Record<string, number>>({});
  const [last, setLast] = useState<{ key: string; code: string; keyCode: number; loc: string } | null>(null);
  const [most, setMost] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const held = useRef(new Set<string>());
  const press = (e: React.KeyboardEvent, isDown: boolean) => {
    // Tab must still lead out of the field, so only Tab with nothing else is let through twice.
    if (!(e.key === 'Escape' && held.current.has('Escape'))) e.preventDefault();
    const code = e.code || e.key;
    if (isDown) { held.current.add(code); if (!e.repeat) setSeen((s) => ({ ...s, [code]: (s[code] ?? 0) + 1 })); setLast({ key: e.key === ' ' ? 'Space' : e.key, code, keyCode: e.keyCode, loc: ['standard', 'left', 'right', 'number pad'][e.location] ?? '' }); } else { held.current.delete(code); if (code.startsWith('Meta')) held.current.clear(); if (code === 'PrintScreen') setSeen((s) => ({ ...s, [code]: s[code] ?? 1 })); }
    setDown(new Set(held.current));
    setMost((m) => Math.max(m, held.current.size));
  };
  const extra = Object.keys(seen).filter((c) => !ROWS.flat().some(([k]) => k === c));
  const total = ROWS.flat().length;
  return (
    <Panel bodyClassName="space-y-5">
      <div ref={box} tabIndex={0} role="application" aria-label="Keyboard test area. Click it, then press keys." onFocus={() => setOn(true)} onBlur={() => { setOn(false); held.current.clear(); setDown(new Set()); }} onKeyDown={(e) => press(e, true)} onKeyUp={(e) => press(e, false)} className={cn('overflow-x-auto rounded-md border p-3', on ? 'border-primary' : 'border-line')}>
        <div className="min-w-[40rem] space-y-1.5">{ROWS.map((r, i) => <div key={i} className={cn('flex gap-1', i === 6 && 'pt-2')}>{r.map(([c, l, w]) => <span key={c} data-code={c} style={{ flex: `${w ?? 1} 1 0` }} className={cn('flex h-9 min-w-0 items-center justify-center rounded border text-xs', down.has(c) ? 'border-primary bg-primary text-on-primary' : seen[c] ? 'border-success bg-success/15 text-ink' : 'border-line bg-surface text-muted')}>{l}</span>)}</div>)}</div>
      </div>
      <p role="status" className="text-center text-sm text-ink">{!on ? 'Click the keyboard, then press every key once.' : last ? <>Key <strong>{last.key}</strong>, code <code>{last.code}</code>, number {last.keyCode}, {last.loc}</> : 'Press any key.'}</p>
      <KeyValueList items={[{ label: 'Keys that worked', value: `${Object.keys(seen).length - extra.length} of ${total}` }, { label: 'Most at the same time', value: String(most) }, ...(extra.length ? [{ label: 'Other keys', value: extra.join(', ') }] : [])]} />
      <Row><Button disabled={!last} onClick={() => { setSeen({}); setLast(null); setMost(0); }}>Start again</Button></Row>
      <Hint>Leave the field with a click outside it. The system keeps some keys for itself, such as the media keys.</Hint>
    </Panel>
  );
}

export function MouseTester() {
  const [s, set] = useState({ n: [0, 0, 0, 0, 0], up: 0, down: 0, dbl: 0, quick: 0, held: -1 });
  const [rate, setRate] = useState({ now: 0, max: 0 });
  const last = useRef(0);
  const moves = useRef<number[]>([]);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = area.current!;
    // Listeners of React cannot stop the page from scrolling here.
    const wheel = (e: WheelEvent) => { e.preventDefault(); set((o) => ({ ...o, up: o.up + Number(e.deltaY < 0), down: o.down + Number(e.deltaY > 0) })); };
    const move = (e: PointerEvent) => { const list = 'getCoalescedEvents' in e ? e.getCoalescedEvents() : [e]; const now = performance.now(); moves.current.push(...list.map(() => now)); };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointermove', move);
    const id = setInterval(() => { const now = performance.now(); moves.current = moves.current.filter((t) => now - t < 500); setRate((r) => { const v = moves.current.length * 2; return v === r.now && v <= r.max ? r : { now: v, max: Math.max(r.max, v) }; }); }, 250);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('pointermove', move); clearInterval(id); };
  }, []);
  const names = ['Left', 'Middle', 'Right', 'Back', 'Forward'];
  return (
    <Panel bodyClassName="space-y-5">
      <div ref={area} className="flex h-56 cursor-crosshair touch-none select-none items-center justify-center rounded-md border-2 border-dashed border-control bg-surface text-center text-sm text-muted" onContextMenu={(e) => e.preventDefault()} onAuxClick={(e) => e.preventDefault()}
        onMouseDown={(e) => { e.preventDefault(); const t = performance.now(); const quick = e.button === 0 && t - last.current < 80; if (e.button === 0) last.current = t; set((o) => ({ ...o, held: e.button, n: o.n.map((v, i) => (i === e.button ? v + 1 : v)), quick: o.quick + Number(quick) })); }} onMouseUp={(e) => { e.preventDefault(); set((o) => ({ ...o, held: -1 })); }} onMouseLeave={() => set((o) => ({ ...o, held: -1 }))} onDoubleClick={() => set((o) => ({ ...o, dbl: o.dbl + 1 }))}>
        Click here with every button, scroll and move the mouse quickly
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[...names.map((l, i) => [l, s.n[i], s.held === i] as const), ['Wheel up', s.up, false] as const, ['Wheel down', s.down, false] as const, ['Double clicks', s.dbl, false] as const].map(([l, n, h]) => <div key={l} className={cn('rounded-md border px-3 py-2 text-center', h ? 'border-primary bg-primary/20' : n ? 'border-success bg-success/10' : 'border-line')}><span className="block text-xs text-muted">{l}</span><span className="text-lg font-semibold tabular-nums text-ink">{n}</span></div>)}</div>
      <KeyValueList items={[{ label: 'Reports a second', value: `${rate.now} now, ${rate.max} at most` }, { label: 'Clicks within 80 ms', value: s.quick ? `${s.quick}: the switch may be worn` : 'none, good' }]} />
      <Row><Button onClick={() => { set({ n: [0, 0, 0, 0, 0], up: 0, down: 0, dbl: 0, quick: 0, held: -1 }); setRate({ now: 0, max: 0 }); }}>Start again</Button></Row>
    </Panel>
  );
}

export function TouchTest() {
  const [pts, setPts] = useState<Record<number, { x: number; y: number; r: number }>>({});
  const [most, setMost] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const COLS = ['#0ea5e9', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#84cc16', '#f97316', '#6366f1'];
  const at = (e: React.PointerEvent) => { const b = canvas.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, r: Math.max(18, e.width / 2) }; };
  const fit = () => { const c = canvas.current!; const b = c.getBoundingClientRect(); if (c.width !== Math.round(b.width) || c.height !== Math.round(b.height)) { [c.width, c.height] = [Math.round(b.width), Math.round(b.height)]; } };
  useEffect(() => { fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, []);
  const mark = (e: React.PointerEvent) => { const p = at(e); const g = canvas.current!.getContext('2d')!; g.fillStyle = COLS[e.pointerId % 10]; g.globalAlpha = 0.5; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.fill(); setPts((o) => { const n = { ...o, [e.pointerId]: p }; setMost((m) => Math.max(m, Object.keys(n).length)); return n; }); };
  const gone = (e: React.PointerEvent) => setPts((o) => { const n = { ...o }; delete n[e.pointerId]; return n; });
  return (
    <Panel bodyClassName="space-y-4">
      <div ref={stage} className="relative h-[55vh] touch-none select-none overflow-hidden rounded-md border border-line bg-surface [&:fullscreen]:h-full" onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ } mark(e); }} onPointerMove={(e) => e.buttons > 0 && mark(e)} onPointerUp={gone} onPointerCancel={gone}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label="Touch area" role="img" />
        {Object.entries(pts).map(([id, p]) => <span key={id} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4" style={{ left: p.x, top: p.y, width: p.r * 4, height: p.r * 4, borderColor: COLS[Number(id) % 10] }} />)}
        <p className="pointer-events-none absolute left-3 top-3 rounded bg-panel/80 px-2 py-1 text-sm text-ink" role="status">Fingers now {Object.keys(pts).length}, at most {most}</p>
      </div>
      <Row><Button onClick={() => { const c = canvas.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setMost(0); }}>Clear</Button><FullScreen target={stage} /></Row>
      <Hint>Paint the whole area. Places that stay empty do not react. This device reports up to {plural(navigator.maxTouchPoints, 'touch point')}.</Hint>
    </Panel>
  );
}

const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];
export function GamepadTester() {
  const [any, setAny] = useState(false);
  useEffect(() => { const f = () => setAny(true); addEventListener('gamepadconnected', f); if (navigator.getGamepads?.().some(Boolean)) setAny(true); return () => removeEventListener('gamepadconnected', f); }, []);
  useTick(any);
  const pads = any ? [...navigator.getGamepads()].filter((p): p is Gamepad => Boolean(p)) : [];
  if (!pads.length) return <Panel><p className="py-10 text-center text-sm text-muted" role="status">Connect a controller by cable or Bluetooth and press any button on it.</p></Panel>;
  return (
    <div className="space-y-4">{pads.map((p) => (
      <Panel key={p.index} title={p.id} bodyClassName="space-y-5">
        <div className="flex flex-wrap gap-2">{p.buttons.map((b, i) => <span key={i} className={cn('relative min-w-[3.25rem] overflow-hidden rounded border px-2 py-1.5 text-center text-sm', b.pressed ? 'border-primary text-ink' : 'border-line text-muted')}><span className="absolute inset-0 origin-left bg-primary/40" style={{ transform: `scaleX(${b.value})` }} /><span className="relative">{p.mapping === 'standard' ? PAD[i] ?? i : i}<span className="block text-[10px] tabular-nums">{b.value.toFixed(2)}</span></span></span>)}</div>
        <div className="flex flex-wrap gap-6">{Array.from({ length: Math.ceil(p.axes.length / 2) }, (_, k) => { const [x, y] = [p.axes[2 * k], p.axes[2 * k + 1] ?? 0]; return <figure key={k} className="text-center text-xs text-muted"><div className="relative h-28 w-28 rounded-full border border-control bg-surface"><span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ left: `${50 + x * 44}%`, top: `${50 + y * 44}%` }} /></div><figcaption className="mt-1 tabular-nums">{x.toFixed(3)}, {y.toFixed(3)}{Math.hypot(x, y) > 0.08 && Math.hypot(x, y) < 0.3 ? ' (drift?)' : ''}</figcaption></figure>; })}</div>
        {'vibrationActuator' in p && p.vibrationActuator && <Button size="sm" onClick={() => void p.vibrationActuator.playEffect('dual-rumble', { duration: 500, strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {})}>Vibrate</Button>}
      </Panel>
    ))}</div>
  );
}

/* ---- Screen ---- */
const PIXELS: [string, string][] = [['#ff0000', 'Red'], ['#00ff00', 'Green'], ['#0000ff', 'Blue'], ['#ffffff', 'White'], ['#000000', 'Black'], ['#808080', 'Grey'], ['linear-gradient(90deg,#000,#fff)', 'Grey ramp'], ['repeating-linear-gradient(90deg,#000 0 1px,#fff 1px 2px)', 'Fine lines'], ['repeating-conic-gradient(#000 0 25%,#fff 0 50%) 0 0/40px 40px', 'Checks']];
export function DeadPixelTest() {
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLButtonElement>(null);
  useEffect(() => { const f = () => setFull(document.fullscreenElement === stage.current); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const go = (d: number) => setI((n) => (n + d + PIXELS.length) % PIXELS.length);
  useKey((e) => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else return; return true; });
  return (
    <Panel bodyClassName="space-y-5">
      <button ref={stage} type="button" onClick={() => go(1)} aria-label={`${PIXELS[i][1]}. Click for the next picture.`} className={cn('block w-full rounded-md border border-line', full ? 'h-full cursor-none border-0' : 'h-56')} style={{ background: PIXELS[i][0] }} />
      <Row>{PIXELS.map(([, l], k) => <Button key={l} size="sm" variant={k === i ? 'primary' : 'secondary'} aria-pressed={k === i} onClick={() => setI(k)}>{l}</Button>)}</Row>
      <Row><FullScreen target={stage} /></Row>
      <Hint>In full screen, click or use the arrow keys for the next picture, and Esc to leave.</Hint>
    </Panel>
  );
}

export function ScreenLight() {
  const [o, save] = useStored('screen-light', { c: '#ffffff', b: 100 });
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => { const f = () => setFull(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  useWake(full);
  const cols: [string, string][] = [['#ffffff', 'White'], ['#ffd9a0', 'Warm'], ['#ffb46b', 'Candle'], ['#cfe4ff', 'Cool'], ['#ff0000', 'Red'], ['#00ff00', 'Green'], ['#0000ff', 'Blue'], ['#ff69b4', 'Pink'], ['#000000', 'Black']];
  return (
    <Panel bodyClassName="space-y-5">
      <div ref={stage} onClick={() => full && void document.exitFullscreen()} className="h-56 rounded-md border border-line [&:fullscreen]:h-full [&:fullscreen]:cursor-none" style={{ background: o.c, filter: `brightness(${o.b}%)` }} />
      <Row>{cols.map(([c, l]) => <Button key={c} size="sm" variant={o.c === c ? 'primary' : 'secondary'} aria-pressed={o.c === c} onClick={() => save({ ...o, c })}>{l}</Button>)}<input type="color" aria-label="Your own colour" value={o.c} onChange={(e) => save({ ...o, c: e.target.value })} className="h-8 w-10 rounded border border-line" /></Row>
      <div className="mx-auto max-w-sm"><Field label="Brightness (%)" htmlFor="sl-b"><RangeInput id="sl-b" label="Brightness" min={5} max={100} value={o.b} onChange={(b) => save({ ...o, b })} /></Field></div>
      <Row><FullScreen target={stage} /></Row>
      <Hint>Set the brightness of the screen itself to its highest for the most light. Click or press Esc to leave.</Hint>
    </Panel>
  );
}

export function RefreshRate() {
  const [hz, setHz] = useState<number | null>(null);
  const [slow, setSlow] = useState(0);
  const gaps = useRef<number[]>([]);
  const last = useRef(0);
  const x = useRef(0);
  const n = useRef(0);
  useTick(true, 0, () => {
    const t = performance.now();
    if (last.current && t - last.current < 500) { gaps.current = [...gaps.current.slice(-239), t - last.current]; }
    last.current = t;
    x.current = (t * 0.5) % 1000;
    if (++n.current % 30 === 0) { const f = frameRate(gaps.current); setHz(f); if (f) setSlow(gaps.current.filter((g) => g > 1500 / f).length); }
  });
  const near = hz ? [30, 48, 50, 60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 360, 480].reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a)) : 0;
  return (
    <Panel bodyClassName="space-y-6 py-8">
      <Big>{hz ? hz.toFixed(1) : '…'}<span className="text-[0.4em]"> Hz</span></Big>
      <p role="status" className="text-center text-sm text-muted">{hz ? `${Math.abs(near - hz) < near * 0.03 ? `This is a ${near} Hz setting. ` : ''}A new picture every ${(1000 / hz).toFixed(2)} ms. ${slow ? `${slow} of the last ${gaps.current.length} came late.` : 'No picture came late.'}` : 'Measuring …'}</p>
      <div className="relative h-16 overflow-hidden rounded-md border border-line bg-surface" aria-hidden="true"><span className="absolute top-3 h-10 w-10 rounded bg-primary" style={{ left: `calc(${x.current / 10}% - ${x.current / 25}px)` }} /></div>
      <Hint>Follow the square with your eyes. The higher the rate, the sharper it looks.</Hint>
    </Panel>
  );
}

export function ScreenRuler() {
  const [ppmm, setPpmm] = useStored('ruler', 96 / 25.4);
  const [unit, setUnit] = useStored('ruler-unit', 'cm');
  const [cal, setCal] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [m, setM] = useState([20, 120]);
  useEffect(() => { const el = box.current!; const r = new ResizeObserver(() => setW(el.clientWidth)); r.observe(el); return () => r.disconnect(); }, []);
  const step = unit === 'cm' ? ppmm : (ppmm * 25.4) / 16;
  const big = unit === 'cm' ? 10 : 16;
  const n = Math.min(2000, Math.floor((w - 8) / step));
  const dist = Math.abs(m[1] - m[0]) / ppmm;
  const drag = (k: number) => (e: React.PointerEvent) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); const b = box.current!.getBoundingClientRect(); const move = (v: PointerEvent) => setM((o) => o.map((x, i) => (i === k ? Math.min(w, Math.max(0, v.clientX - b.left)) : x))); const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); }; el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); };
  return (
    <Panel bodyClassName="space-y-5">
      <div ref={box} className="relative h-36 touch-none select-none overflow-hidden rounded-md border border-line bg-surface">
        <svg width={w} height="144" className="text-ink" aria-hidden="true">{Array.from({ length: n + 1 }, (_, i) => { const x = 0.5 + i * step; const h = i % big === 0 ? 40 : i % (big / 2) === 0 ? 28 : unit === 'cm' ? 16 : i % 4 === 0 ? 21 : i % 2 === 0 ? 15 : 9; return <g key={i}><line x1={x} x2={x} y1="0" y2={h} stroke="currentColor" />{i % big === 0 && <text x={x + 3} y="54" fontSize="13" fill="currentColor">{i / big}</text>}</g>; })}</svg>
        {m.map((x, k) => <span key={k} role="slider" tabIndex={0} aria-label={`Mark ${k + 1}`} aria-valuenow={Math.round(x / ppmm)} onPointerDown={drag(k)} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setM((o) => o.map((v, i) => (i === k ? Math.min(w, Math.max(0, v + d)) : v))); } }} className="absolute inset-y-0 w-6 -translate-x-1/2 cursor-ew-resize" style={{ left: x }}><span className="mx-auto block h-full w-0.5 bg-primary" /></span>)}
      </div>
      <p className="text-center text-sm text-ink" role="status">Between the marks: <strong className="tabular-nums">{(dist / 10).toFixed(2)} cm</strong>, {(dist / 25.4).toFixed(2)} in</p>
      <Row><Button size="sm" onClick={() => setUnit(unit === 'cm' ? 'in' : 'cm')}>Show {unit === 'cm' ? 'inches' : 'centimetres'}</Button><Button size="sm" onClick={() => setCal(!cal)}>{cal ? 'Done' : 'Set the size with a card'}</Button></Row>
      {cal && <div className="space-y-3"><p className="text-sm text-muted">Hold a bank card against the screen and move the slider until the box is exactly as wide (85.6 mm).</p><div className="rounded-lg border-2 border-primary bg-primary/10" style={{ width: 85.6 * ppmm, height: 53.98 * ppmm, maxWidth: '100%' }} /><RangeInput label="Size of the card" min={2} max={10} step={0.01} value={ppmm} onChange={setPpmm} /></div>}
      <Hint>Screens do not tell their real size, so set it once with a card. It is kept in this browser.</Hint>
    </Panel>
  );
}

export function SpiritLevel() {
  const [a, setA] = useState<{ b: number; g: number } | null>(null);
  const [zero, setZero] = useStored('level-zero', { b: 0, g: 0 });
  const [state, setState] = useState<'idle' | 'on' | 'none' | 'no'>('idle');
  useEffect(() => { if (state !== 'on') return; const f = (e: DeviceOrientationEvent) => { if (e.beta !== null && e.gamma !== null) setA({ b: e.beta, g: e.gamma }); }; addEventListener('deviceorientation', f); const id = setTimeout(() => setA((v) => { if (!v) setState('none'); return v; }), 1500); return () => { removeEventListener('deviceorientation', f); clearTimeout(id); }; }, [state]);
  const start = async () => { const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined; if (!D) return setState('none'); try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') return setState('no'); setState('on'); } catch { setState('no'); } };
  const [x, y] = a ? [a.g - zero.g, a.b - zero.b] : [0, 0];
  const flat = Math.hypot(x, y) < 0.5;
  const lim = (v: number) => Math.max(-42, Math.min(42, v * 2.5));
  return (
    <Panel bodyClassName="space-y-5 py-6">
      {!a ? <Row className="py-8">{state === 'none' ? <p role="status" className="text-center text-sm text-muted">This device has no tilt sensor. Open this page on a phone or tablet.</p> : <Button variant="primary" onClick={() => void start()}>{state === 'on' ? 'Waiting for the sensor …' : 'Start'}</Button>}</Row> : (
        <>
          <div className={cn('relative mx-auto h-64 w-64 rounded-full border-4', flat ? 'border-success bg-success/10' : 'border-control bg-surface')}><span className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-control" /><span className={cn('absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full', flat ? 'bg-success' : 'bg-primary')} style={{ left: `${50 - lim(x)}%`, top: `${50 - lim(y)}%` }} /></div>
          <p role="status" className="text-center font-mono text-2xl tabular-nums text-ink">{Math.abs(x).toFixed(1)}° {x > 0 ? 'right' : 'left'}, {Math.abs(y).toFixed(1)}° {y > 0 ? 'up' : 'down'}</p>
          <Row><Button size="sm" onClick={() => setZero(a)}>This is level</Button><Button size="sm" onClick={() => setZero({ b: 0, g: 0 })}>Reset</Button></Row>
        </>
      )}
      {state === 'no' && <Callout tone="error">The browser may not read the tilt sensor. Allow it in the settings of the browser.</Callout>}
      <Hint>Lay the phone flat with the screen up. Take off a thick case.</Hint>
    </Panel>
  );
}

export function KeepAwake() {
  const [on, setOn] = useState(false);
  const [from, setFrom] = useState(0);
  const [mins, setMins] = useState('0');
  const held = useWake(on);
  const can = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const limit = Number(mins) * 60000;
  useTick(on, 500, () => { if (limit && Date.now() - from >= limit) setOn(false); });
  return (
    <Panel bodyClassName="space-y-6 py-8">
      {!can ? <Callout tone="error">This browser cannot keep the screen on.</Callout> : (
        <>
          <Big>{on ? clock(limit ? limit - (Date.now() - from) : Date.now() - from) : 'Off'}</Big>
          <p role="status" className="text-center text-sm text-ink">{!on ? 'The screen turns off as usual.' : held ? 'The screen stays on.' : 'Not held now. The browser lets go when the tab is hidden or the battery is low.'}</p>
          <Row><Button variant="primary" onClick={() => { setFrom(Date.now()); setOn(!on); }}>{on ? 'Let it sleep' : 'Keep the screen on'}</Button><Select aria-label="For how long" value={mins} disabled={on} onChange={(e) => setMins(e.target.value)} className="!w-auto"><option value="0">Until I stop it</option>{[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>For {m} minutes</option>)}</Select></Row>
        </>
      )}
    </Panel>
  );
}

export function VibrationTest() {
  const [p, setP] = useState('200, 100, 200');
  const list = p.split(/[\s,;]+/).filter(Boolean).map(Number);
  const ok = list.length > 0 && list.every((n) => Number.isInteger(n) && n >= 0 && n <= 10000) && list.length <= 99;
  const can = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  return (
    <Panel bodyClassName="space-y-5">
      {!can && <Callout tone="info">This browser cannot vibrate. Chrome on Android can; iPhones and computers cannot.</Callout>}
      <Field label="Pattern in milliseconds" htmlFor="vb-p" hint="On, off, on, off and so on." error={ok ? undefined : 'Enter whole numbers from 0 to 10,000, separated by commas.'}><Input id="vb-p" mono value={p} onChange={(e) => setP(e.target.value)} /></Field>
      <div className="flex h-8 overflow-hidden rounded border border-line" aria-hidden="true">{ok && list.map((n, i) => <span key={i} style={{ flexGrow: n }} className={i % 2 ? 'bg-surface' : 'bg-primary'} />)}</div>
      <Row><Button variant="primary" disabled={!ok || !can} onClick={() => navigator.vibrate(list)}>Vibrate</Button><Button disabled={!can} onClick={() => navigator.vibrate(0)}>Stop</Button><CopyButton text={`navigator.vibrate([${list.join(', ')}]);`} label="Copy the code" /></Row>
      <Row>{([['Short', '50'], ['Double', '100, 80, 100'], ['Heartbeat', '80, 120, 80, 700, 80, 120, 80'], ['SOS', '100, 100, 100, 100, 100, 300, 300, 100, 300, 100, 300, 300, 100, 100, 100, 100, 100'], ['Phone', '800, 400, 800, 400, 800']] as const).map(([l, v]) => <Button key={l} size="sm" onClick={() => { setP(v); if (can) navigator.vibrate(v.split(', ').map(Number)); }}>{l}</Button>)}</Row>
    </Panel>
  );
}
