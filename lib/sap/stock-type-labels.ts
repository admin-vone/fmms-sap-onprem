/**
 * SAP inventory stock-type labels — CLIENT-SAFE.
 *
 * Deliberately its own module rather than living in `types.ts`: everything else under `lib/sap/`
 * neighbours server-only code, and a client component importing this must never risk pulling a
 * server module (or a credential-reading one) into the browser bundle.
 *
 * TYJ's own POC sheet reports all three types as separate columns.
 */

export const STOCK_TYPE_UNRESTRICTED = '01'
export const STOCK_TYPE_QUALITY_INSPECTION = '02'
export const STOCK_TYPE_BLOCKED = '03'

export const STOCK_TYPE_LABELS: Record<string, string> = {
  [STOCK_TYPE_UNRESTRICTED]: 'Unrestricted',
  [STOCK_TYPE_QUALITY_INSPECTION]: 'Quality inspection',
  [STOCK_TYPE_BLOCKED]: 'Blocked',
}
