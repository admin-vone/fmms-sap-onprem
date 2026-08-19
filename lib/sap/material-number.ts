/**
 * The ONE material-number normalisation helper (RULES §13).
 *
 * Every material-code comparison and every outbound payload goes through this. Never compare raw
 * strings: a mismatch here does not throw, it silently fails to merge a part on the parts page.
 *
 * Two real behaviours from TYJ's system this must respect:
 *  - Their materials are alphanumeric (`5AS13CS00001`) and come back exactly as stored — no padding.
 *  - Purely numeric SAP material numbers ARE zero-padded internally (`000000000000123456`), so a
 *    numeric code must compare equal whether padded or not.
 * Related: `PurchaseOrderItem` came back as `10`, NOT `00010` — see stripLeadingZeros.
 */

/**
 * Canonical form for comparison and storage: trimmed, uppercased, and — for purely numeric codes —
 * stripped of leading zeros so `000000000000123456` and `123456` are the same material.
 * Alphanumeric codes keep their leading characters untouched.
 */
export function normalizeMaterialNumber(raw: string | null | undefined): string {
  if (raw == null) return ''
  const trimmed = String(raw).trim().toUpperCase()
  if (trimmed === '') return ''
  // Only pure digits are zero-padded by SAP; never strip from something like '0AS13...'.
  if (/^\d+$/.test(trimmed)) {
    const stripped = trimmed.replace(/^0+/, '')
    return stripped === '' ? '0' : stripped
  }
  return trimmed
}

/** True when two material codes refer to the same material, whatever their formatting. */
export function materialNumbersMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeMaterialNumber(a)
  return left !== '' && left === normalizeMaterialNumber(b)
}

/**
 * Leading-zero strip for numeric SAP fields that are NOT material numbers — purchase-order items
 * in particular. TYJ's email wrote item `00010`; the API returns `10`. Normalise on the API form.
 */
export function stripLeadingZeros(raw: string | null | undefined): string {
  if (raw == null) return ''
  const trimmed = String(raw).trim()
  if (!/^\d+$/.test(trimmed)) return trimmed
  const stripped = trimmed.replace(/^0+/, '')
  return stripped === '' ? '0' : stripped
}

/**
 * Trim a fixed-width SAP char field. SAP pads to the column width, so trailing spaces are an
 * artefact of storage, never data (RISKS §5).
 */
export function trimSapString(raw: string | null | undefined): string {
  return raw == null ? '' : String(raw).trim()
}

/**
 * Parse an OData V2 decimal STRING into a number for sorting/filtering only.
 *
 * OData V2 serialises Edm.Decimal as a string and TYJ's system is inconsistent about format
 * ('1', '2.00000', '206.10'). The raw string is what gets displayed — this parsed value must never
 * be rendered or sent back to SAP, or a price acquires float error.
 */
export function parseSapDecimal(raw: string | null | undefined): number | null {
  if (raw == null) return null
  const trimmed = String(raw).trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}
