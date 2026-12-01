import { useMemo, useState } from 'react';
import { getCountryDataList, type ICurrency } from 'countries-list';
import { currencies as isoCurrencies } from 'countries-list/currencies';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, CopyButton, EmptyState, Field, Input, Panel } from '../../ui';

interface CurrencyRow {
  code: string;
  name: string;
  /** Narrow symbol in English formatting; equal to the code when the currency has no symbol of its own. */
  symbol: string;
  /** Decimal places the browser uses when formatting an amount. */
  decimals: number;
  /** The ISO 4217 minor unit, set only where it differs from `decimals`. */
  isoDecimals?: number;
  /** English names of the countries and territories that list the currency. */
  countries: string[];
  search: string;
}

/** The ISO 4217 codes this browser knows, or null where `Intl.supportedValuesOf` does not exist. */
function supportedCurrencies(): string[] | null {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
  return typeof intl.supportedValuesOf === 'function' ? intl.supportedValuesOf('currency') : null;
}

/**
 * Name, symbol and decimals from `Intl`; countries from the countries-list
 * package. Browsers format a few currencies with fewer decimals than ISO 4217
 * defines (the Iraqi dinar has three, and is formatted with none), so the
 * package's ISO minor unit is kept where the two disagree. Nothing here is
 * typed by hand.
 */
function currencyRows(codes: string[]): CurrencyRow[] {
  const names = new Intl.DisplayNames(['en'], { type: 'currency' });
  const users = new Map<string, string[]>();
  for (const c of getCountryDataList()) for (const code of c.currency) users.set(code, [...(users.get(code) ?? []), c.name]);

  return codes.map((code) => {
    const format = new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' });
    const symbol = format.formatToParts(0).find((p) => p.type === 'currency')?.value ?? code;
    const name = names.of(code) ?? code;
    const countries = (users.get(code) ?? []).sort((a, b) => a.localeCompare(b, 'en'));
    const decimals = format.resolvedOptions().maximumFractionDigits ?? 2;
    const iso = (isoCurrencies as Record<string, ICurrency | undefined>)[code]?.decimals;
    return {
      code,
      name,
      symbol,
      decimals,
      isoDecimals: iso === undefined || iso === decimals ? undefined : iso,
      countries,
      search: [code, name, symbol, ...countries].join(' ').toLowerCase(),
    };
  });
}

/** Every word of the query must appear in the row. An exact code match is listed first. */
function filterCurrencies(rows: CurrencyRow[], query: string): CurrencyRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  const words = q.split(/\s+/);
  const exact = (r: CurrencyRow) => (r.code.toLowerCase() === q ? 0 : 1);
  return rows.filter((r) => words.every((w) => r.search.includes(w))).sort((a, b) => exact(a) - exact(b));
}

const TH = 'bg-panel px-3 py-2 font-medium';

export default function CurrencyCodes() {
  const [filter, setFilter] = useState('');
  const all = useMemo(() => {
    const codes = supportedCurrencies();
    return codes && currencyRows(codes);
  }, []);
  const rows = useMemo(() => (all ? filterCurrencies(all, filter) : []), [all, filter]);

  if (!all) {
    return (
      <ToolPage id="currency_codes">
        <Callout tone="error">
          This browser cannot list currencies: <code>Intl.supportedValuesOf</code> is missing. The table needs a current version of Chrome, Edge,
          Firefox or Safari.
        </Callout>
      </ToolPage>
    );
  }

  return (
    <ToolPage id="currency_codes">
      <Panel title="Find" actions={<ClearButton onClick={() => setFilter('')} disabled={!filter} />}>
        <Field
          label="Filter"
          htmlFor="currency-filter"
          hint="Matches the code, the currency name, the symbol or a country that uses it. Click a code to copy it."
          actions={
            <span role="status" className="font-mono text-[11px] tabular-nums text-muted">
              {rows.length === all.length ? `${rows.length} currencies` : `${rows.length} of ${all.length} currencies`}
            </span>
          }
        >
          <Input
            id="currency-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
            placeholder="EUR, yen, $, Switzerland"
            autoFocus
          />
        </Field>
      </Panel>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState>No currencies match “{filter}”</EmptyState>
        </Panel>
      ) : (
        <Panel title="ISO 4217 codes known to this browser" bodyClassName="thin-scroll overflow-x-auto p-0">
          <p className="px-4 py-2.5 text-sm text-muted">
            Names, symbols and decimals are the ones this browser uses when it formats money. Where ISO 4217 defines a different number of
            decimals, that is shown underneath.
          </p>
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className={TH}>Code</th>
                <th scope="col" className={TH}>Currency</th>
                <th scope="col" className={TH}>Symbol</th>
                <th scope="col" className={TH}>Decimals</th>
                <th scope="col" className={TH}>Used in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className="px-2 py-1 align-top">
                    <CopyButton text={r.code} label={r.code} variant="secondary" className="min-w-[5.25rem] justify-start font-mono" />
                  </td>
                  <th scope="row" className="px-3 py-1.5 text-left align-top font-medium text-ink">{r.name}</th>
                  <td className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-[13px] text-ink">
                    {r.symbol === r.code ? <span className="text-muted">—</span> : r.symbol}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-[13px] tabular-nums text-ink">
                    {r.decimals}
                    {r.isoDecimals !== undefined && <div className="font-sans text-xs text-muted">ISO 4217: {r.isoDecimals}</div>}
                  </td>
                  <td className="px-3 py-1.5 align-top text-xs text-muted">{r.countries.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </ToolPage>
  );
}
