import { useMemo, useState } from 'react';
import { continents, getCountryDataList, getEmojiFlag } from 'countries-list';
import ToolPage from '../../components/ToolPage';
import { ClearButton, CopyButton, EmptyState, Field, Input, Panel } from '../../ui';

interface CountryRow {
  flag: string;
  name: string;
  /** Name in the country's own language, when it differs from the English one. */
  native: string;
  alpha2: string;
  alpha3: string;
  /** Dialling codes with the leading plus: "+91". */
  dial: string[];
  capital: string;
  continent: string;
  currencies: string[];
  /** ISO 3166-1 user-assigned code, not an official entry (Kosovo, XK). */
  userAssigned: boolean;
  /** Lower-cased text of every column, for the filter. */
  search: string;
}

/** One row per entry in the countries-list package, sorted by English name. Nothing here is typed by hand. */
function countryRows(): CountryRow[] {
  return getCountryDataList()
    .map((c) => {
      const dial = c.phone.map((p) => `+${p}`);
      const continent = continents[c.continent];
      return {
        flag: getEmojiFlag(c.iso2),
        name: c.name,
        native: c.native === c.name ? '' : c.native,
        alpha2: c.iso2,
        alpha3: c.iso3,
        dial,
        capital: c.capital,
        continent,
        currencies: c.currency,
        userAssigned: Boolean(c.userAssigned),
        search: [c.name, c.native, ...(c.alias ?? []), c.iso2, c.iso3, ...dial, c.capital, continent, ...c.currency].join(' ').toLowerCase(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** Every word of the query must appear in the row. An exact code match (IN, IND, +91) is listed first. */
function filterCountries(rows: CountryRow[], query: string): CountryRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  const words = q.split(/\s+/);
  const exact = (r: CountryRow) =>
    r.alpha2.toLowerCase() === q || r.alpha3.toLowerCase() === q || r.dial.includes(q.replace(/^\+?/, '+')) ? 0 : 1;
  return rows.filter((r) => words.every((w) => r.search.includes(w))).sort((a, b) => exact(a) - exact(b));
}

const TH = 'bg-panel px-3 py-2 font-medium';
const CODE = 'my-0.5 mr-1 min-w-[5.25rem] justify-start font-mono';

export default function CountryCodes() {
  const [filter, setFilter] = useState('');
  const all = useMemo(countryRows, []);
  const rows = useMemo(() => filterCountries(all, filter), [all, filter]);

  return (
    <ToolPage id="country_codes">
      <Panel title="Find" actions={<ClearButton onClick={() => setFilter('')} disabled={!filter} />}>
        <Field
          label="Filter"
          htmlFor="country-filter"
          hint="Matches the name, either ISO code, the dialling code, capital, continent or currency. Click a code to copy it."
          actions={
            <span role="status" className="font-mono text-[11px] tabular-nums text-muted">
              {rows.length === all.length ? `${rows.length} countries` : `${rows.length} of ${all.length} countries`}
            </span>
          }
        >
          <Input
            id="country-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
            placeholder="India, DE, GBR, +81, EUR, Oceania"
            autoFocus
          />
        </Field>
      </Panel>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState>No countries match “{filter}”</EmptyState>
        </Panel>
      ) : (
        <Panel title="Countries and territories" bodyClassName="thin-scroll overflow-x-auto p-0">
          <table className="w-full min-w-[54rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className={TH}>Country</th>
                <th scope="col" className={TH}>Alpha-2</th>
                <th scope="col" className={TH}>Alpha-3</th>
                <th scope="col" className={TH}>Dialling code</th>
                <th scope="col" className={TH}>Capital</th>
                <th scope="col" className={TH}>Continent</th>
                <th scope="col" className={TH}>Currency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {rows.map((r) => (
                <tr key={r.alpha2}>
                  <th scope="row" className="px-3 py-1 text-left font-medium text-ink">
                    <div className="flex items-start gap-2">
                      <span className="text-lg leading-5" aria-hidden="true">{r.flag}</span>
                      <div>
                        {r.name}
                        {r.userAssigned && (
                          <span className="ml-1.5 inline-block rounded border border-line px-1 align-middle text-[10px] font-medium uppercase tracking-wide text-muted">
                            user-assigned
                          </span>
                        )}
                        {r.native && <div className="text-xs font-normal text-muted">{r.native}</div>}
                      </div>
                    </div>
                  </th>
                  <td className="px-2 py-1"><CopyButton text={r.alpha2} label={r.alpha2} variant="secondary" className={CODE} /></td>
                  <td className="px-2 py-1"><CopyButton text={r.alpha3} label={r.alpha3} variant="secondary" className={CODE} /></td>
                  <td className="px-2 py-1">
                    {r.dial.length ? r.dial.map((d) => <CopyButton key={d} text={d} label={d} variant="secondary" className={CODE} />) : <Dash />}
                  </td>
                  <td className="px-3 py-1 text-ink">{r.capital || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-1 text-muted">{r.continent}</td>
                  <td className="px-2 py-1">
                    {r.currencies.length ? r.currencies.map((c) => <CopyButton key={c} text={c} label={c} variant="secondary" className={CODE} />) : <Dash />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </ToolPage>
  );
}

function Dash() {
  return <span className="px-2.5 text-muted">—</span>;
}
