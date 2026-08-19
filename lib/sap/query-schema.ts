/**
 * The API boundary contract for the SAP module.
 *
 * This is the security boundary, not a convenience. Three rules it enforces:
 *
 *  1. **Only scalars cross it.** Every value is validated to a primitive before it is placed, by
 *     hand, into a field we name. No request-derived object ever reaches a Mongo query, so an
 *     operator-injection payload (`{"$ne":null}`, `{"$where":"..."}`) cannot become a query operator.
 *     This is the NoSQL analogue of SQL injection and it is closed structurally, not by escaping.
 *  2. **Sort fields are an allowlist**, mapped to fixed internal field names — an arbitrary string
 *     can never become a Mongo sort key.
 *  3. **Everything is length- AND range-bounded**, so a 1,000-digit number or a 5,000-character
 *     search term is rejected at the door rather than compiled into a regex or a $gte.
 */

import { z } from 'zod'

/** Longest search term we will compile into a RegExp. Bounded to make ReDoS impossible. */
export const MAX_SEARCH_LENGTH = 60
/** SAP MATNR is 40 chars in S/4HANA. */
export const MAX_MATERIAL_LENGTH = 40
/** Repo-wide page-size cap. */
export const MAX_PAGE_SIZE = 100
/** Anything beyond this is an enumeration attempt, not a user paging. */
export const MAX_PAGE = 10_000
/** Quantities cannot be larger than this, and the string form cannot be longer than 15 chars. */
export const MAX_QUANTITY = 1e12
const MAX_NUMERIC_INPUT_LENGTH = 15

/** Sort keys the client may ask for -> the mirror field each maps to. */
export const SORT_FIELDS = {
  material: 'material',
  plant: 'plant',
  storageLocation: 'storageLocation',
  quantity: 'quantity',
  stockValue: 'stockValue',
  syncedAt: 'syncedAt',
} as const

export type SortKey = keyof typeof SORT_FIELDS

/**
 * Reject control characters outright — they belong in no legitimate SAP identifier or search
 * term, and they are the payload shape used for log injection. Written with explicit \u escapes:
 * literal control bytes in source are invisible and easy to get wrong.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const noControlChars = (value: string) => !CONTROL_CHARS.test(value)

const searchSchema = z
  .string()
  .trim()
  .min(1, 'Search term cannot be empty')
  .max(MAX_SEARCH_LENGTH, `Search term cannot exceed ${MAX_SEARCH_LENGTH} characters`)
  .refine(noControlChars, 'Search term contains invalid characters')

const materialSchema = z
  .string()
  .trim()
  .max(MAX_MATERIAL_LENGTH, `Material code cannot exceed ${MAX_MATERIAL_LENGTH} characters`)
  .regex(/^[A-Za-z0-9._/-]*$/, 'Material code contains invalid characters')

const plantSchema = z
  .string()
  .trim()
  .length(4, 'Plant must be exactly 4 characters')
  .regex(/^[A-Za-z0-9]+$/, 'Plant must be alphanumeric')

const storageLocationSchema = z
  .string()
  .trim()
  .length(4, 'Storage location must be exactly 4 characters')
  .regex(/^[A-Za-z0-9]+$/, 'Storage location must be alphanumeric')

/**
 * Bounded numeric input. Length is checked BEFORE parsing so a 1,000-digit string is rejected as
 * malformed rather than silently becoming Infinity.
 */
const boundedNumber = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(MAX_NUMERIC_INPUT_LENGTH, `${label} is too long`)
    .refine((v) => /^-?\d+(\.\d+)?$/.test(v), `${label} must be a number`)
    .transform((v) => Number(v))
    .refine((n) => Number.isFinite(n), `${label} must be a finite number`)
    .refine((n) => n >= 0 && n <= max, `${label} must be between 0 and ${max}`)

const intInRange = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .max(MAX_NUMERIC_INPUT_LENGTH, `${label} is too long`)
    .refine((v) => /^\d+$/.test(v), `${label} must be a whole number`)
    .transform((v) => Number.parseInt(v, 10))
    .refine((n) => Number.isFinite(n) && n >= min && n <= max, `${label} must be between ${min} and ${max}`)

export const stockQuerySchema = z
  .object({
    search: searchSchema.optional(),
    material: materialSchema.optional(),
    plant: plantSchema.optional(),
    storageLocation: storageLocationSchema.optional(),
    stockType: z.enum(['01', '02', '03']).optional(),
    linked: z.enum(['all', 'linked', 'unlinked']).default('all'),
    zeroStock: z.enum(['all', 'hide', 'only']).default('all'),
    qtyMin: boundedNumber(MAX_QUANTITY, 'Minimum quantity').optional(),
    qtyMax: boundedNumber(MAX_QUANTITY, 'Maximum quantity').optional(),
    sort: z.enum(['material', 'plant', 'storageLocation', 'quantity', 'stockValue', 'syncedAt']).default('material'),
    dir: z.enum(['asc', 'desc']).default('asc'),
    // Defaults are the INPUT (string) form: these schemas parse a string then transform it to a
    // number, so the default has to sit on the string side of that transform.
    page: intInRange(1, MAX_PAGE, 'Page').default('1'),
    limit: intInRange(1, MAX_PAGE_SIZE, 'Limit').default('25'),
  })
  .strict()
  .refine(
    (v) => v.qtyMin === undefined || v.qtyMax === undefined || v.qtyMin <= v.qtyMax,
    { message: 'Minimum quantity cannot be greater than maximum quantity', path: ['qtyMin'] },
  )

export type StockQuery = z.infer<typeof stockQuerySchema>

/**
 * Parse URLSearchParams safely.
 *
 * Repeated params (`?sort=a&sort=b`) collapse to the FIRST value rather than becoming an array —
 * an array reaching a scalar field is exactly the shape an injection attempt takes, and `.strict()`
 * additionally rejects any parameter we do not know about.
 */
export function parseStockQuery(searchParams: URLSearchParams):
  | { success: true; data: StockQuery }
  | { success: false; errors: string[] } {
  const raw: Record<string, string> = {}
  for (const key of new Set(searchParams.keys())) {
    const value = searchParams.get(key)
    if (value !== null && value !== '') raw[key] = value
  }

  const parsed = stockQuerySchema.safeParse(raw)
  if (parsed.success) return { success: true, data: parsed.data }

  return {
    success: false,
    errors: parsed.error.issues.map((issue) =>
      issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    ),
  }
}
