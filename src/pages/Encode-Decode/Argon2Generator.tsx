import { useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, Field, GenerateButton, Input, KeyValueList, Output, Panel, Segmented, TextArea, TwoPane, cn } from '../../ui';
import useDebounce from '../../hooks/useDebounce';
import { useWorkerTask } from '../../hooks/useWorkerTask';
import { OWASP_DEFAULTS, paramsError, parsePhc, parseSalt, toB64, toHex, type Argon2Params, type Argon2Variant, type ParamField, type SaltEncoding } from '../../utils/argon2';
import type { Argon2Request, Argon2Response } from '../../utils/argon2.worker';
import { getErrorMessage } from '../../utils/errors';

type Mode = 'hash' | 'verify';
type SaltMode = 'random' | SaltEncoding;
type NumberField = Exclude<ParamField, 'salt'>;

const createWorker = () => new Worker(new URL('../../utils/argon2.worker.ts', import.meta.url), { type: 'module' });
const randomSalt = () => crypto.getRandomValues(new Uint8Array(16));

const VARIANTS: { value: Argon2Variant; label: string }[] = [
  { value: 'argon2id', label: 'Argon2id' },
  { value: 'argon2i', label: 'Argon2i' },
  { value: 'argon2d', label: 'Argon2d' },
];

const NUMBER_FIELDS: { key: NumberField; label: string; hint: (n: number) => string }[] = [
  { key: 'memory', label: 'Memory (KiB)', hint: (n) => `${(n / 1024).toLocaleString('en-GB', { maximumFractionDigits: 1 })} MiB.` },
  { key: 'iterations', label: 'Iterations', hint: () => 'Passes over memory (t).' },
  { key: 'parallelism', label: 'Parallelism', hint: () => 'Lanes (p). Computed one after another here.' },
  { key: 'hashLength', label: 'Hash length (bytes)', hint: () => '32 is usual.' },
];

const toText = (p: Argon2Params) => ({ memory: String(p.memory), iterations: String(p.iterations), parallelism: String(p.parallelism), hashLength: String(p.hashLength) });

export default function Argon2Generator() {
  const [mode, setMode] = useState<Mode>('hash');
  const [password, setPassword] = useState('');
  const [variant, setVariant] = useState<Argon2Variant>(OWASP_DEFAULTS.variant);
  const [numbers, setNumbers] = useState<Record<NumberField, string>>(toText(OWASP_DEFAULTS));
  const [saltMode, setSaltMode] = useState<SaltMode>('random');
  const [random, setRandom] = useState(randomSalt);
  const [saltText, setSaltText] = useState('');
  const [phc, setPhc] = useState('');
  const { result, error: workerError, busy, run } = useWorkerTask<Argon2Request, Argon2Response>(createWorker, 120_000);

  const salt = useMemo(() => {
    if (saltMode === 'random') return { bytes: random, error: '' };
    try {
      return { bytes: parseSalt(saltText, saltMode), error: '' };
    } catch (e) {
      return { bytes: null, error: getErrorMessage(e, 'Could not read the salt.') };
    }
  }, [saltMode, random, saltText]);

  const params: Argon2Params = useMemo(
    () => ({ variant, memory: Number(numbers.memory), iterations: Number(numbers.iterations), parallelism: Number(numbers.parallelism), hashLength: Number(numbers.hashLength) }),
    [variant, numbers]
  );
  const invalid = numbers.memory === '' || numbers.iterations === '' || numbers.parallelism === '' || numbers.hashLength === '' ? null : paramsError(params, salt.bytes?.length ?? 8);
  const fieldError = (f: ParamField) => (invalid?.field === f ? invalid.message : undefined);
  const emptyField = (Object.keys(numbers) as NumberField[]).find((k) => numbers[k].trim() === '');

  const parsed = useMemo(() => {
    if (!phc.trim()) return null;
    try {
      return { value: parsePhc(phc), error: '' };
    } catch (e) {
      return { value: null, error: getErrorMessage(e, 'Not an Argon2 PHC string.') };
    }
  }, [phc]);

  const request = useMemo((): Argon2Request | null => {
    if (!password) return null;
    if (mode === 'verify') return parsed?.value ? { op: 'verify', phc: phc.trim(), password } : null;
    if (!salt.bytes || invalid || emptyField) return null;
    return { op: 'hash', params, password, salt: salt.bytes };
  }, [mode, password, parsed, phc, salt.bytes, invalid, emptyField, params]);

  // Argon2 at high memory takes seconds; wait for typing to stop, then run in the worker.
  const debounced = useDebounce(request, 400);
  useEffect(() => run(debounced), [debounced, run]);

  const pending = busy || debounced !== request;
  const current = result && result.op === mode && !pending ? result : null;
  const hashResult = mode === 'hash' && request ? current : null;

  const changeSaltMode = (next: SaltMode) => {
    // Carry the salt in use across, so switching to Hex shows the random salt to edit.
    if (salt.bytes && next === 'hex') setSaltText(toHex(salt.bytes));
    else if (salt.bytes && next === 'base64') setSaltText(toB64(salt.bytes));
    else if (next === 'text') setSaltText('');
    setSaltMode(next);
  };

  const clear = () => {
    setPassword('');
    setPhc('');
  };

  const breakdown = parsed?.value
    ? [
        { label: 'Variant', value: parsed.value.params.variant },
        { label: 'Memory', value: `${parsed.value.params.memory} KiB` },
        { label: 'Iterations', value: String(parsed.value.params.iterations) },
        { label: 'Parallelism', value: String(parsed.value.params.parallelism) },
        { label: 'Salt', value: `${parsed.value.salt.length} bytes` },
        { label: 'Hash', value: `${parsed.value.hash.length} bytes` },
      ]
    : [];

  return (
    <ToolPage id="argon2">
      <Panel
        title={mode === 'hash' ? 'Hash' : 'Verify'}
        actions={
          <>
            <Segmented
              size="sm"
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'hash', label: 'Hash' },
                { value: 'verify', label: 'Verify' },
              ]}
            />
            <ClearButton onClick={clear} disabled={!password && !phc} />
          </>
        }
      >
        <TwoPane>
          <div className="space-y-4">
            <Field label="Password" htmlFor="argon2-password">
              <Input id="argon2-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="correct horse battery staple" autoComplete="off" autoFocus />
            </Field>
            {mode === 'hash' ? (
              <>
                <div>
                  <p className="mb-1.5 flex min-h-7 items-center text-xs font-medium text-muted">Variant</p>
                  <Segmented label="Variant" value={variant} onChange={setVariant} options={VARIANTS} />
                  <p className="mt-1.5 text-xs text-muted">Argon2id is the recommended choice for passwords.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {NUMBER_FIELDS.map(({ key, label, hint }) => (
                    <Field key={key} label={label} htmlFor={`argon2-${key}`} error={fieldError(key) ?? (emptyField === key ? 'Enter a number.' : undefined)} hint={hint(Number(numbers[key]))}>
                      <Input
                        id={`argon2-${key}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={numbers[key]}
                        onChange={(e) => setNumbers((n) => ({ ...n, [key]: e.target.value }))}
                      />
                    </Field>
                  ))}
                </div>
                <Button size="sm" variant="ghost" onClick={() => setNumbers(toText(OWASP_DEFAULTS))}>
                  Reset to OWASP defaults
                </Button>
                <Field
                  label="Salt"
                  htmlFor="argon2-salt"
                  error={salt.error || fieldError('salt')}
                  hint={saltMode === 'random' ? '16 random bytes, shown in hex. A new salt gives a different hash.' : `${salt.bytes?.length ?? 0} bytes.`}
                  actions={
                    <Segmented
                      size="sm"
                      label="Salt input"
                      value={saltMode}
                      onChange={changeSaltMode}
                      options={[
                        { value: 'random', label: 'Random' },
                        { value: 'text', label: 'Text' },
                        { value: 'hex', label: 'Hex' },
                        { value: 'base64', label: 'Base64' },
                      ]}
                    />
                  }
                >
                  {saltMode === 'random' ? (
                    <div className="flex items-center gap-2">
                      <Input id="argon2-salt" value={toHex(random)} readOnly className="min-w-0 flex-1" />
                      <GenerateButton variant="secondary" label="New salt" onClick={() => setRandom(randomSalt())} />
                    </div>
                  ) : (
                    <Input id="argon2-salt" value={saltText} onChange={(e) => setSaltText(e.target.value)} placeholder={saltMode === 'text' ? 'somesalt' : saltMode === 'hex' ? '736f6d6573616c74' : 'c29tZXNhbHQ'} autoComplete="off" />
                  )}
                </Field>
              </>
            ) : (
              <Field label="PHC string" htmlFor="argon2-phc" error={parsed?.error || undefined} hint="The stored hash, starting $argon2id$, $argon2i$ or $argon2d$.">
                <TextArea id="argon2-phc" value={phc} onChange={(e) => setPhc(e.target.value)} placeholder="$argon2id$v=19$m=19456,t=2,p=1$..." rows={3} autoSize={false} />
              </Field>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {workerError && <Callout tone="error">{workerError}</Callout>}
            {current?.error && <Callout tone="error">{current.error}</Callout>}
            {mode === 'hash' ? (
              <div aria-busy={pending || undefined} className={cn('space-y-4 transition-opacity duration-150', pending && request && 'opacity-50')}>
                <Output label="PHC string" value={hashResult?.phc ?? ''} rows={3} placeholder={pending && request ? 'Hashing…' : 'Enter a password to hash it.'} />
                <Output label="Raw hash (hex)" value={hashResult?.hex ?? ''} rows={3} />
                <p className="text-xs text-muted">{hashResult ? `Took ${hashResult.ms.toLocaleString('en-GB')} ms in a background worker.` : 'Hashing runs in a background worker, so the page stays responsive.'}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div aria-live="polite">
                  {current && !current.error && request && (current.ok ? <Callout tone="success">Match. The password produces this hash.</Callout> : <Callout tone="error">No match. The password does not produce this hash.</Callout>)}
                  {!(current && request) && <p className="px-3 py-6 text-center text-sm text-muted">{pending && request ? 'Checking…' : 'Paste a PHC string and type a password.'}</p>}
                </div>
                {breakdown.length > 0 && (
                  <Output label="Parameters" copyText={phc.trim()}>
                    <KeyValueList items={breakdown} />
                  </Output>
                )}
              </div>
            )}
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
