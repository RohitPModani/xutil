import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, CopyButton, EmptyState, Field, Input, Panel, Segmented } from '../../ui';
import { HEADER_CATEGORIES, HTTP_HEADERS, type HeaderDirection, type HttpHeader } from '../../data/httpHeaders';

type View = 'all' | 'request' | 'response';

const TH = 'bg-panel px-3 py-2 font-medium';
const DIRECTION_LABEL: Record<HeaderDirection, string> = { request: 'Request', response: 'Response', both: 'Request and response' };

/** Every word of the query must appear somewhere in the row. A direction view keeps headers sent both ways. */
function filterHeaders(rows: HttpHeader[], query: string, view: View): HttpHeader[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((h) => {
    if (view !== 'all' && h.direction !== view && h.direction !== 'both') return false;
    const hay = [h.name, DIRECTION_LABEL[h.direction], h.category, h.meaning, h.example, h.spec, h.deprecated ? 'deprecated' : '']
      .join(' ')
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export default function HttpHeaders() {
  const [filter, setFilter] = useState('');
  const [view, setView] = useState<View>('all');

  const rows = useMemo(() => filterHeaders(HTTP_HEADERS, filter, view), [filter, view]);
  const groups = useMemo(
    () => HEADER_CATEGORIES.map((name) => ({ name, rows: rows.filter((h) => h.category === name) })).filter((g) => g.rows.length > 0),
    [rows]
  );

  return (
    <ToolPage id="http_headers">
      <Panel title="Find" actions={<ClearButton onClick={() => setFilter('')} disabled={!filter} />}>
        <Field
          label="Filter"
          htmlFor="header-filter"
          hint="Matches the header name, meaning, example value, category or spec."
          actions={
            <span role="status" className="font-mono text-[11px] tabular-nums text-muted">
              {rows.length === HTTP_HEADERS.length ? `${rows.length} headers` : `${rows.length} of ${HTTP_HEADERS.length} headers`}
            </span>
          }
        >
          <Input
            id="header-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
            placeholder="cache, cors, sec-fetch, deprecated"
            autoFocus
          />
        </Field>
        <Segmented
          className="mt-3"
          label="Direction"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'All' },
            { value: 'request', label: 'Request' },
            { value: 'response', label: 'Response' },
          ]}
        />
      </Panel>

      {groups.length === 0 && (
        <Panel>
          <EmptyState>No headers match “{filter}”</EmptyState>
        </Panel>
      )}

      {groups.map((g) => (
        <Panel key={g.name} title={g.name} bodyClassName="thin-scroll relative overflow-x-auto p-0">
          <table className="w-full min-w-[42rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className={TH}>Header</th>
                <th scope="col" className={TH}>Meaning and example</th>
                <th scope="col" className={TH}>Sent in</th>
                <th scope="col" className={TH}>Spec</th>
                <th scope="col" className={TH}><span className="sr-only">Copy</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {g.rows.map((h) => (
                <tr key={h.name}>
                  <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left align-top font-mono text-[13px] font-semibold text-ink">
                    {h.name}
                  </th>
                  <td className="px-3 py-1.5 align-top">
                    <div className={h.deprecated ? 'text-muted' : 'text-ink'}>
                      {h.meaning}
                      {h.deprecated && <Tag>deprecated</Tag>}
                    </div>
                    <code className="mt-0.5 block break-all font-mono text-xs text-muted">
                      {h.name}: {h.example}
                    </code>
                  </td>
                  <td className="px-3 py-1.5 align-top text-xs text-muted">{DIRECTION_LABEL[h.direction]}</td>
                  <td className="px-3 py-1.5 align-top font-mono text-xs text-muted">{h.spec}</td>
                  <td className="px-1 py-0.5 text-right align-top">
                    <CopyButton text={h.name} label={`Copy ${h.name}`} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ))}
    </ToolPage>
  );
}

function Tag({ children }: { children: string }) {
  return (
    <span className="ml-1.5 inline-block rounded border border-line px-1 align-middle text-[10px] font-medium uppercase tracking-wide text-muted">
      {children}
    </span>
  );
}
