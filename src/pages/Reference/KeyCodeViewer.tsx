import { useState, type KeyboardEvent } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, EmptyState, KeyValueList, Output, Panel, cn, type KeyValueItem } from '../../ui';

/* ---- Reading a keyboard event ------------------------------------------ */

/** The fields of a keydown event this page reports. Both DOM and React events fit. */
interface KeyLike {
  key: string;
  code: string;
  keyCode: number;
  which: number;
  location: number;
  repeat: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

interface KeyInfo {
  key: string;
  code: string;
  keyCode: number;
  which: number;
  location: number;
  repeat: boolean;
  /** Names of the modifier properties that were true: `ctrlKey`, `shiftKey`. */
  modifiers: string[];
}

/** `KeyboardEvent.location` values 0 to 3, as named by the DOM_KEY_LOCATION_* constants. */
const LOCATION_NAMES = ['Standard', 'Left', 'Right', 'Numpad'];
const MODIFIER_KEYS = ['ctrlKey', 'shiftKey', 'altKey', 'metaKey'] as const;

function describeKey(e: KeyLike): KeyInfo {
  return {
    key: e.key,
    code: e.code,
    keyCode: e.keyCode,
    which: e.which,
    location: e.location,
    repeat: e.repeat,
    modifiers: MODIFIER_KEYS.filter((m) => e[m]),
  };
}

/** `event.key` for display: a space would otherwise be invisible. */
const keyLabel = (key: string) => (key === ' ' ? '(space)' : key || '(empty)');

/** Tab and Escape are reported but never blocked, so the capture area cannot trap keyboard focus. */
const leavesCapture = (key: string) => key === 'Tab' || key === 'Escape';

function keyRows(k: KeyInfo): KeyValueItem[] {
  return [
    { label: 'event.key', value: keyLabel(k.key), copy: k.key },
    { label: 'event.code', value: k.code },
    { label: 'event.keyCode (deprecated)', value: String(k.keyCode) },
    { label: 'event.which (deprecated)', value: String(k.which) },
    { label: 'event.location', value: `${k.location} (${LOCATION_NAMES[k.location] ?? 'Unknown'})`, copy: String(k.location) },
    { label: 'Modifiers', value: k.modifiers.join(', ') || 'none' },
    { label: 'event.repeat', value: String(k.repeat) },
  ];
}

/* ---- Common keys ------------------------------------------------------- */

interface CommonKey {
  name: string;
  key: string;
  code: string;
  keyCode: string;
  note?: string;
}

/** Values for a US layout. `key` and `code` are the standard ones; `keyCode` is what Chrome, Edge and Safari report. */
const COMMON_KEYS: CommonKey[] = [
  { name: 'Backspace', key: 'Backspace', code: 'Backspace', keyCode: '8' },
  { name: 'Tab', key: 'Tab', code: 'Tab', keyCode: '9' },
  { name: 'Enter', key: 'Enter', code: 'Enter', keyCode: '13', note: 'The number pad key has code NumpadEnter and the same keyCode.' },
  { name: 'Shift', key: 'Shift', code: 'ShiftLeft, ShiftRight', keyCode: '16' },
  { name: 'Ctrl', key: 'Control', code: 'ControlLeft, ControlRight', keyCode: '17' },
  { name: 'Alt (Option on a Mac)', key: 'Alt', code: 'AltLeft, AltRight', keyCode: '18' },
  { name: 'Pause', key: 'Pause', code: 'Pause', keyCode: '19' },
  { name: 'Caps Lock', key: 'CapsLock', code: 'CapsLock', keyCode: '20' },
  { name: 'Escape', key: 'Escape', code: 'Escape', keyCode: '27' },
  { name: 'Space', key: '" " (a space)', code: 'Space', keyCode: '32' },
  { name: 'Page Up', key: 'PageUp', code: 'PageUp', keyCode: '33' },
  { name: 'Page Down', key: 'PageDown', code: 'PageDown', keyCode: '34' },
  { name: 'End', key: 'End', code: 'End', keyCode: '35' },
  { name: 'Home', key: 'Home', code: 'Home', keyCode: '36' },
  { name: 'Left arrow', key: 'ArrowLeft', code: 'ArrowLeft', keyCode: '37' },
  { name: 'Up arrow', key: 'ArrowUp', code: 'ArrowUp', keyCode: '38' },
  { name: 'Right arrow', key: 'ArrowRight', code: 'ArrowRight', keyCode: '39' },
  { name: 'Down arrow', key: 'ArrowDown', code: 'ArrowDown', keyCode: '40' },
  { name: 'Print Screen', key: 'PrintScreen', code: 'PrintScreen', keyCode: '44' },
  { name: 'Insert', key: 'Insert', code: 'Insert', keyCode: '45' },
  { name: 'Delete', key: 'Delete', code: 'Delete', keyCode: '46' },
  { name: '0 to 9', key: '0 to 9', code: 'Digit0 to Digit9', keyCode: '48 to 57' },
  { name: 'A to Z', key: 'a to z', code: 'KeyA to KeyZ', keyCode: '65 to 90', note: 'key is the capital letter with Shift or Caps Lock; keyCode stays the same.' },
  { name: 'Windows or Command', key: 'Meta', code: 'MetaLeft, MetaRight', keyCode: '91', note: 'For the left key. The right key, and Firefox on a Mac, report other values.' },
  { name: 'Context menu', key: 'ContextMenu', code: 'ContextMenu', keyCode: '93' },
  { name: 'Number pad 0 to 9', key: '0 to 9', code: 'Numpad0 to Numpad9', keyCode: '96 to 105', note: 'With Num Lock on.' },
  { name: 'Number pad *', key: '*', code: 'NumpadMultiply', keyCode: '106' },
  { name: 'Number pad +', key: '+', code: 'NumpadAdd', keyCode: '107' },
  { name: 'Number pad -', key: '-', code: 'NumpadSubtract', keyCode: '109' },
  { name: 'Number pad .', key: '.', code: 'NumpadDecimal', keyCode: '110' },
  { name: 'Number pad /', key: '/', code: 'NumpadDivide', keyCode: '111' },
  { name: 'F1 to F12', key: 'F1 to F12', code: 'F1 to F12', keyCode: '112 to 123' },
  { name: 'Num Lock', key: 'NumLock', code: 'NumLock', keyCode: '144' },
  { name: 'Scroll Lock', key: 'ScrollLock', code: 'ScrollLock', keyCode: '145' },
  { name: 'Semicolon', key: ';', code: 'Semicolon', keyCode: '186', note: '59 in Firefox.' },
  { name: 'Equals', key: '=', code: 'Equal', keyCode: '187', note: '61 in Firefox.' },
  { name: 'Comma', key: ',', code: 'Comma', keyCode: '188' },
  { name: 'Minus', key: '-', code: 'Minus', keyCode: '189', note: '173 in Firefox.' },
  { name: 'Full stop', key: '.', code: 'Period', keyCode: '190' },
  { name: 'Slash', key: '/', code: 'Slash', keyCode: '191' },
  { name: 'Backtick', key: '`', code: 'Backquote', keyCode: '192' },
  { name: 'Left bracket', key: '[', code: 'BracketLeft', keyCode: '219' },
  { name: 'Backslash', key: '\\', code: 'Backslash', keyCode: '220' },
  { name: 'Right bracket', key: ']', code: 'BracketRight', keyCode: '221' },
  { name: 'Apostrophe', key: "'", code: 'Quote', keyCode: '222' },
];

const HISTORY_LENGTH = 10;
const TH = 'bg-panel px-3 py-2 font-medium';
const TD = 'px-3 py-1 font-mono text-[13px] text-ink';

export default function KeyCodeViewer() {
  const [current, setCurrent] = useState<KeyInfo | null>(null);
  const [history, setHistory] = useState<KeyInfo[]>([]);
  const [listening, setListening] = useState(false);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const info = describeKey(e);
    setCurrent(info);
    // A held key repeats many times a second; the history keeps the first press only.
    if (!e.repeat) setHistory((h) => [info, ...h].slice(0, HISTORY_LENGTH));
    if (e.key === 'Escape') e.currentTarget.blur();
    if (!leavesCapture(e.key)) e.preventDefault();
  };

  const clear = () => {
    setCurrent(null);
    setHistory([]);
  };

  const rows = current ? keyRows(current) : [];

  return (
    <ToolPage id="keycode">
      <Panel title="Capture" actions={<ClearButton onClick={clear} disabled={!current} />}>
        <div
          role="application"
          tabIndex={0}
          aria-label="Key capture area"
          aria-describedby="keycode-hint"
          onKeyDown={onKeyDown}
          onFocus={() => setListening(true)}
          onBlur={() => setListening(false)}
          className={cn(
            'flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-5 text-center transition-colors duration-150',
            listening ? 'border-primary bg-surface' : 'border-control'
          )}
        >
          {current ? (
            <>
              <span className="font-mono text-4xl font-medium tabular-nums text-ink">{current.keyCode}</span>
              <span className="break-all font-mono text-sm text-ink">
                {keyLabel(current.key)} · {current.code || '(no code)'}
              </span>
            </>
          ) : (
            <span className="text-sm font-medium text-ink">Key capture area</span>
          )}
          <span className="text-xs text-muted">{listening ? 'Listening. Press any key.' : 'Not listening. Click here, or Tab to it, to start.'}</span>
        </div>
        <p id="keycode-hint" className="mt-2 text-xs text-muted">
          Keys are read only while this area has focus. Tab and Shift+Tab move on to the next control and Escape lets go of the area; all three are
          shown but never blocked. Other keys are kept from scrolling or triggering page shortcuts while you are here. Some system shortcuts never
          reach the page.
        </p>
        <span className="sr-only" aria-live="polite">
          {current ? `key ${keyLabel(current.key)}, code ${current.code}, key code ${current.keyCode}` : ''}
        </span>

        <Output label="Last key" copyText={rows.map((r) => `${r.label}: ${r.copy ?? r.value}`).join('\n')} className="mt-4">
          {current ? <KeyValueList items={rows} className="sm:[&_dt]:w-52" /> : <EmptyState>Press a key in the capture area</EmptyState>}
        </Output>
      </Panel>

      <Panel title="Recent keys" bodyClassName="thin-scroll overflow-x-auto p-0">
        {history.length === 0 ? (
          <EmptyState>The last {HISTORY_LENGTH} keys you press are listed here</EmptyState>
        ) : (
          <table className="w-full min-w-[28rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className={TH}>key</th>
                <th scope="col" className={TH}>code</th>
                <th scope="col" className={TH}>keyCode</th>
                <th scope="col" className={TH}>Modifiers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {history.map((k, i) => (
                <tr key={history.length - i}>
                  <td className={TD}>{keyLabel(k.key)}</td>
                  <td className={TD}>{k.code}</td>
                  <td className={`${TD} tabular-nums`}>{k.keyCode}</td>
                  <td className={TD}>{k.modifiers.join(', ') || <span className="text-muted">none</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title="Common keys" bodyClassName="thin-scroll overflow-x-auto p-0">
        <p className="px-4 py-2.5 text-sm text-muted">
          Values for a US keyboard layout. <code>key</code> and <code>code</code> are the same in every current browser; <code>keyCode</code> is
          deprecated and differs for a few keys.
        </p>
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className={TH}>Key</th>
              <th scope="col" className={TH}>event.key</th>
              <th scope="col" className={TH}>event.code</th>
              <th scope="col" className={TH}>keyCode</th>
              <th scope="col" className={TH}>Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {COMMON_KEYS.map((k) => (
              <tr key={k.name}>
                <th scope="row" className="whitespace-nowrap px-3 py-1 text-left font-medium text-ink">{k.name}</th>
                <td className={TD}>{k.key}</td>
                <td className={TD}>{k.code}</td>
                <td className={`${TD} tabular-nums`}>{k.keyCode}</td>
                <td className="px-3 py-1 text-xs text-muted">{k.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </ToolPage>
  );
}
