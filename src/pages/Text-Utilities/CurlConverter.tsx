import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, Field, Output, Panel, Segmented, Select, TextArea, TwoPane } from '../../ui';
import { getErrorMessage } from '../../utils/errors';
import { parseCurl, toAxios, toFetch, toPython, type CurlRequest } from '../../utils/curl';
import { plural } from '../../utils/text';
import type { Shell } from '../../utils/shellWords';

type Target = 'fetch' | 'axios' | 'python';

const TARGETS: Record<Target, { label: string; file: string; mime: string; print: (request: CurlRequest) => string }> = {
  fetch: { label: 'fetch', file: 'request.js', mime: 'text/javascript', print: toFetch },
  axios: { label: 'axios', file: 'request.js', mime: 'text/javascript', print: toAxios },
  python: { label: 'Python requests', file: 'request.py', mime: 'text/x-python', print: toPython },
};

const SHELL_NAMES: Record<Shell, string> = { bash: 'bash', cmd: 'Windows cmd' };

export default function CurlConverter() {
  const [input, setInput] = useState('');
  const [target, setTarget] = useState<Target>('fetch');
  const [shell, setShell] = useState<Shell | 'auto'>('auto');
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { parsed: null, error: '' };
    try {
      return { parsed: parseCurl(deferred, shell), error: '' };
    } catch (e) {
      return { parsed: null, error: getErrorMessage(e, 'Could not read this command.') };
    }
  }, [deferred, shell]);

  const { parsed } = result;
  const code = useMemo(() => (parsed ? TARGETS[target].print(parsed.request) : ''), [parsed, target]);

  return (
    <ToolPage id="curl_converter">
      <Panel
        title="Convert"
        actions={
          <>
            <Segmented
              size="sm"
              label="Output language"
              value={target}
              onChange={setTarget}
              options={(Object.keys(TARGETS) as Target[]).map((value) => ({ value, label: TARGETS[value].label }))}
            />
            <Select aria-label="Shell the command was written for" className="w-auto" value={shell} onChange={(e) => setShell(e.target.value as Shell | 'auto')}>
              <option value="auto">Detect shell</option>
              <option value="bash">bash / zsh</option>
              <option value="cmd">Windows cmd</option>
            </Select>
            <ClearButton onClick={() => setInput('')} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field
            label="curl command"
            htmlFor="curl-input"
            error={result.error || undefined}
            hint={
              parsed
                ? `Read as ${SHELL_NAMES[parsed.shell]}: ${parsed.request.method} with ${plural(parsed.request.headers.length, 'header')}.`
                : 'Paste a command, or "Copy as cURL" from the browser’s network tab.'
            }
          >
            <TextArea
              id="curl-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={"curl https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\":\"Ada\"}'"}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
          </Field>
          <Output label={TARGETS[target].label} value={code} rows={12} wrap={false} fileName={TARGETS[target].file} mime={TARGETS[target].mime} />
        </TwoPane>
        {parsed && parsed.ignored.length > 0 && (
          <Callout className="mt-4">
            <p className="font-medium">Not carried into the code</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-muted">
              {parsed.ignored.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
