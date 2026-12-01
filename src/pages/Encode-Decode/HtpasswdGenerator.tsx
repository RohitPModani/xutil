import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, Field, GenerateButton, IconButton, Input, Output, Panel, RangeInput, Segmented, TwoPane, cn } from '../../ui';
import useDebounce from '../../hooks/useDebounce';
import { detectFormat, FORMAT_NAMES, hashFor, parsePairs, splitLine, userError, verifyHtpasswd, type HtpasswdFormat } from '../../utils/htpasswd';
import { getErrorMessage } from '../../utils/errors';
import { plural } from '../../utils/text';

type Mode = 'generate' | 'verify';

interface Row {
  id: number;
  user: string;
  password: string;
}

const SERVERS: Record<HtpasswdFormat, string> = {
  bcrypt: 'Apache 2.4 reads it. Nginx passes it to the system crypt(), so it works only where that supports bcrypt.',
  apr1: 'Apache’s default, and Nginx reads it too.',
  sha1: 'Apache and Nginx both read it.',
};

const WEAK: Partial<Record<HtpasswdFormat, string>> = {
  apr1: 'Apache MD5 is weak: 1,000 rounds of MD5 are fast to brute-force on a GPU. Use bcrypt where the server supports it.',
  sha1: 'SHA-1 is weak: it is unsalted and fast, so equal passwords give equal lines and guessing is cheap. Use bcrypt where the server supports it.',
};

const utf8Length = (s: string) => new TextEncoder().encode(s).length;

export default function HtpasswdGenerator() {
  const [mode, setMode] = useState<Mode>('generate');
  const nextId = useRef(1);
  const [rows, setRows] = useState<Row[]>([{ id: 0, user: '', password: '' }]);
  const [format, setFormat] = useState<HtpasswdFormat>('bcrypt');
  const [cost, setCost] = useState(10);
  const [tick, setTick] = useState(0);
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState('');
  const [password, setPassword] = useState('');
  const [match, setMatch] = useState<{ ok: boolean } | { error: string } | null>(null);

  const debouncedRows = useDebounce(rows, 400);
  const debouncedCost = useDebounce(cost, 400);
  const debouncedLine = useDebounce(line, 300);
  const debouncedPassword = useDebounce(password, 300);

  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.user, (counts.get(r.user) ?? 0) + 1);
  /** What is wrong with a row, and which of its two fields it is about. */
  const rowError = (r: Row): { field: 'user' | 'password'; message: string } | null => {
    if (!r.user) return r.password ? { field: 'user', message: 'Enter a user name.' } : null;
    if (userError(r.user)) return { field: 'user', message: userError(r.user) };
    if ((counts.get(r.user) ?? 0) > 1) return { field: 'user', message: 'This user name appears more than once.' };
    if (format === 'bcrypt' && utf8Length(r.password) > 72) return { field: 'password', message: 'bcrypt reads only the first 72 bytes of this password; the rest does not change the hash.' };
    return null;
  };

  // Every line is hashed again when anything changes: each one gets a fresh salt.
  useEffect(() => {
    const ready = debouncedRows.filter((r) => r.user && r.password && !userError(r.user));
    if (mode !== 'generate' || !ready.length) {
      setFile('');
      setBusy(false);
      return;
    }
    let live = true;
    setBusy(true);
    Promise.all(ready.map(async (r) => `${r.user}:${await hashFor(format, r.password, debouncedCost)}`)).then((lines) => {
      if (!live) return;
      setFile(lines.join('\n') + '\n');
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [mode, debouncedRows, debouncedCost, format, tick]);

  const { user: lineUser, hash } = splitLine(line);
  const lineFormat = detectFormat(hash);
  const lineError = line.trim() && !lineFormat ? 'Not a bcrypt, $apr1$ or {SHA} hash. Plain crypt, $1$, $5$, $6$ and {SSHA} lines are not supported.' : '';

  useEffect(() => {
    const target = splitLine(debouncedLine).hash;
    if (mode !== 'verify' || !debouncedPassword || !detectFormat(target)) {
      setMatch(null);
      return;
    }
    let live = true;
    verifyHtpasswd(target, debouncedPassword).then(
      (ok) => live && setMatch({ ok }),
      (e) => live && setMatch({ error: getErrorMessage(e, 'Could not check this line.') })
    );
    return () => {
      live = false;
    };
  }, [mode, debouncedLine, debouncedPassword]);

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { id: nextId.current++, user: '', password: '' }]);
  const removeRow = (id: number) => setRows((rs) => rs.filter((r) => r.id !== id));

  // `user:password` lines pasted into a user name field become one row each.
  const onPaste = (id: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/[\n:]/.test(text.trim())) return;
    e.preventDefault();
    const pasted = parsePairs(text).map((p) => ({ id: nextId.current++, ...p }));
    setRows((rs) => rs.flatMap((r) => (r.id === id ? pasted : [r])));
  };

  const clear = () => {
    setRows([{ id: nextId.current++, user: '', password: '' }]);
    setLine('');
    setPassword('');
  };

  const pending = busy || debouncedRows !== rows || debouncedCost !== cost;
  const userCount = file ? file.trimEnd().split('\n').length : 0;
  const checking = mode === 'verify' && !!password && !!lineFormat && (debouncedLine !== line || debouncedPassword !== password || match === null);

  return (
    <ToolPage id="htpasswd">
      <Panel
        title={mode === 'generate' ? 'Generate' : 'Verify'}
        actions={
          <>
            <Segmented
              size="sm"
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'generate', label: 'Generate' },
                { value: 'verify', label: 'Verify' },
              ]}
            />
            <ClearButton onClick={clear} disabled={!rows.some((r) => r.user || r.password) && !line && !password} />
          </>
        }
      >
        {mode === 'generate' ? (
          <>
            <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="min-w-0">
                <p className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Format</p>
                <Segmented
                  label="Hash format"
                  value={format}
                  onChange={setFormat}
                  options={(Object.keys(FORMAT_NAMES) as HtpasswdFormat[]).map((value) => ({ value, label: FORMAT_NAMES[value] }))}
                />
                <p className="mt-1.5 text-xs text-muted">{SERVERS[format]}</p>
              </div>
              {format === 'bcrypt' && (
                <Field label="Cost factor" htmlFor="htpasswd-cost" hint={`2^${cost} rounds. Apache’s htpasswd -B uses 5 unless told otherwise; 10 or more is safer.`}>
                  <RangeInput id="htpasswd-cost" label="Cost factor" min={4} max={16} value={cost} onChange={setCost} />
                </Field>
              )}
            </div>
            {WEAK[format] && <Callout className="mb-4">{WEAK[format]}</Callout>}
            <TwoPane>
              <div className="min-w-0">
                <div className="mb-1.5 grid min-h-7 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1.75rem] items-center gap-2 text-xs font-medium text-muted" aria-hidden="true">
                  <span>User name</span>
                  <span>Password</span>
                </div>
                <ul className="space-y-2">
                  {rows.map((r, i) => {
                    const error = rowError(r);
                    const errorId = `htpasswd-row-${r.id}-error`;
                    return (
                      <li key={r.id}>
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1.75rem] items-center gap-2">
                          <Input
                            aria-label={`User name ${i + 1}`}
                            value={r.user}
                            onChange={(e) => update(r.id, { user: e.target.value })}
                            onPaste={onPaste(r.id)}
                            placeholder="alice"
                            autoComplete="off"
                            autoFocus={i === 0}
                            aria-invalid={error?.field === 'user' || undefined}
                            aria-describedby={error?.field === 'user' ? errorId : undefined}
                          />
                          <Input
                            aria-label={`Password ${i + 1}`}
                            value={r.password}
                            onChange={(e) => update(r.id, { password: e.target.value })}
                            placeholder="password"
                            autoComplete="off"
                            aria-invalid={error?.field === 'password' || undefined}
                            aria-describedby={error?.field === 'password' ? errorId : undefined}
                          />
                          <IconButton label={`Remove user ${i + 1}`} size="sm" onClick={() => removeRow(r.id)} disabled={rows.length === 1}>
                            <X className="h-4 w-4" aria-hidden="true" />
                          </IconButton>
                        </div>
                        {error && (
                          <p id={errorId} className="mt-1 text-xs text-danger">
                            {error.message}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <Button size="sm" className="mt-3" onClick={addRow} icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}>
                  Add user
                </Button>
                <p className="mt-2 text-xs text-muted">To add many users at once, paste user:password lines into a user name field.</p>
              </div>
              <div className="min-w-0">
                <Output
                  label={userCount ? `.htpasswd · ${plural(userCount, 'user')}` : '.htpasswd'}
                  value={file}
                  rows={8}
                  wrap={false}
                  fileName=".htpasswd"
                  className={cn('transition-opacity duration-150', pending && file && 'opacity-50')}
                  actions={
                    format !== 'sha1' && (
                      <GenerateButton size="sm" variant="ghost" label="New salts" loading={pending && !!file} disabled={!file} onClick={() => setTick((t) => t + 1)} />
                    )
                  }
                />
              </div>
            </TwoPane>
          </>
        ) : (
          <TwoPane>
            <div className="space-y-4">
              <Field label="Line from .htpasswd" htmlFor="htpasswd-line" error={lineError} hint={lineFormat ? `${lineUser ? `User ${lineUser}, ` : ''}${FORMAT_NAMES[lineFormat]} hash.` : 'user:hash, or the hash on its own.'}>
                <Input id="htpasswd-line" value={line} onChange={(e) => setLine(e.target.value)} placeholder="alice:$apr1$..." autoComplete="off" autoFocus />
              </Field>
              <Field label="Password" htmlFor="htpasswd-password">
                <Input id="htpasswd-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" autoComplete="off" />
              </Field>
            </div>
            <div aria-live="polite">
              {match && 'ok' in match && !checking && (match.ok ? <Callout tone="success">Match. The password produces this line.</Callout> : <Callout tone="error">No match. The password does not produce this line.</Callout>)}
              {match && 'error' in match && <Callout tone="error">{match.error}</Callout>}
              {(!match || checking) && <p className="px-3 py-6 text-center text-sm text-muted">{checking ? 'Checking…' : 'Paste a line and type a password.'}</p>}
            </div>
          </TwoPane>
        )}
      </Panel>
    </ToolPage>
  );
}
