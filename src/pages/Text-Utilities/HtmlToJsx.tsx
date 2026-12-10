import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, ClearButton, Field, FileDrop, Output, Panel, TextArea, TwoPane } from '../../ui';
import { useSourceText } from '../../hooks/useSourceText';
import { parseFragment, toJsx } from '../../utils/jsx';

export default function HtmlToJsx() {
  const { text: input, setText: setInput, file, fileBase, loadFile, clear: clearSource } = useSourceText();
  const [comments, setComments] = useState(true);
  const deferred = useDeferredValue(input);

  const result = useMemo(() => {
    if (!deferred.trim()) return { code: '', notes: [] as string[] };
    return toJsx(parseFragment(deferred).childNodes, { comments });
  }, [deferred, comments]);

  return (
    <ToolPage id="html_jsx">
      <Panel
        title="Convert"
        actions={
          <>
            <Checkbox label="Keep comments" checked={comments} onChange={(e) => setComments(e.target.checked)} className="px-2" />
            <ClearButton onClick={clearSource} disabled={!input} />
          </>
        }
      >
        <TwoPane>
          <Field label="HTML" htmlFor="html-input">
            <TextArea
              id="html-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sample
              placeholder={'<label for="email" class="field">Email</label>\n<input id="email" type="email" tabindex="1" required>\n<button onclick="send()" style="margin-top: 8px">Send</button>'}
              rows={12}
              stats
              autoFocus
              autoSize={input.length < 200_000}
            />
            <FileDrop className="mt-3" accept=".html,.htm,text/html" label="Load a file" file={file} onFile={loadFile} onClear={clearSource} />
          </Field>
          <Output label="JSX" value={result.code} rows={12} wrap={false} fileName={`${fileBase || 'markup'}.jsx`} mime="text/plain" />
        </TwoPane>
        {result.notes.length > 0 && (
          <Callout className="mt-4">
            <ul className="space-y-0.5">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
