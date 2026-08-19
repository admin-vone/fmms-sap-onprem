/**
 * The one place the product's currency is named.
 *
 * FMMS is deployed on-premise for a Singapore client and every figure it shows — part prices, stock
 * values, maintenance cost, asset valuation — is in Singapore dollars. Before this file the app said
 * `USD` in 15 places and prefixed a bare `$` in ~40 more, none of which agreed with the SAP side,
 * which returns SGD verbatim.
 *
 * Two forms, used deliberately:
 *   SYMBOL — inline beside a figure (`S$1,234.56`). Short enough for a dense table column.
 *   CODE   — where a currency is named as a value in its own right (a "Currency" field, a SAP row).
 *
 * ⚠️ This does NOT govern SAP-sourced values. `lib/sap/*` and the `sap-parts` module echo whatever
 * currency SAP returns, verbatim, per `docs/sap-integration/RULES.md` §14 — never reformat those.
 */
export const CURRENCY_CODE = 'SGD'
export const CURRENCY_SYMBOL = 'S$'

/** `1234.5` -> `S$1,234.50`. Thousands separators, always two decimals. */
export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return `${CURRENCY_SYMBOL}${value.toLocaleString('en-SG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}
