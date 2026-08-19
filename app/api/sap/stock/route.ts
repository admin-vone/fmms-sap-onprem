import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { escapeRegex } from '@/lib/escape-regex'
import { buildPagination } from '@/lib/pagination'
import SapStockRowModel from '@/models/SapStockRow'
import PartModel from '@/models/Part'
import { getSapConfig, isSapEnabled, type SapConfig } from '@/lib/sap/config'
import { normalizeMaterialNumber } from '@/lib/sap/material-number'
import { parseStockQuery, SORT_FIELDS, type StockQuery } from '@/lib/sap/query-schema'
import { buildScopeKey, getSyncState, isScopeStale, isSyncInFlight, revalidateIfStale } from '@/lib/sap/stock-sync'
import { getGuardSnapshot } from '@/lib/sap/outbound-guard'

/**
 * GET /api/sap/stock — the SAP Parts module's read endpoint.
 *
 * Serves the MONGO MIRROR, never SAP: a user's page load must not inherit SAP's latency or its
 * downtime. If the scope is stale a background refresh is fired and the current rows are returned
 * immediately (stale-while-revalidate).
 *
 * Access: any authenticated user may READ (owner decision, 25 Jul). Refreshing is admin-only and
 * lives in ./sync.
 */

/** Only the fields shapeRow actually returns — keeps the payload and the index working set small. */
const ROW_PROJECTION = {
  rowKey: 1, material: 1, description: 1, plant: 1, storageLocation: 1, batch: 1,
  inventoryStockType: 1, baseUnit: 1, quantityRaw: 1, quantity: 1,
  movingPriceRaw: 1, currency: 1, stockValue: 1, department: 1, syncedAt: 1,
} as const

export const GET = withAuth(async ({ request, user }) => {
  if (!isSapEnabled()) {
    return NextResponse.json(
      { success: true, data: { rows: [], pagination: buildPagination(1, 25, 0), sync: { enabled: false } }, message: 'SAP integration is disabled' },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  const parsed = parseStockQuery(request.nextUrl.searchParams)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, message: `Invalid query: ${parsed.errors.join('; ')}`, error: 'VALIDATION_ERROR', details: parsed.errors },
      { status: 400 },
    )
  }
  const query = parsed.data

  // A misconfigured server must not 500 the page — it must say so and still render the shell.
  // The message is a CONSTANT: getSapConfig()'s errors embed raw env values (the SAP host), and
  // this response goes to every authenticated user.
  let config: SapConfig
  try {
    config = getSapConfig()
  } catch (error) {
    console.error('[sap] configuration error on /api/sap/stock:', error)
    return NextResponse.json(
      {
        success: true,
        data: {
          rows: [],
          pagination: buildPagination(1, query.limit, 0),
          sync: { enabled: true, misconfigured: true, message: 'SAP is enabled but not fully configured on this server.' },
        },
        message: 'SAP integration is not configured on this server',
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  const scopeKey = buildScopeKey(config.scope.plant, config.scope.storageLocations)
  const state = await getSyncState(scopeKey)

  // Fire-and-forget: never awaited, so the response is not blocked on SAP.
  revalidateIfStale(config, state?.lastFinishedAt ?? null)

  // ONE query serves both the linked/unlinked constraint and the per-row link badge, so the two
  // cannot disagree (they previously normalised material codes differently) and we avoid running a
  // `distinct` plus a `find` against `parts` on every request.
  const needsLinkage = query.linked !== 'all'
  const fmmsParts = await loadFmmsMaterialIndex()

  const filter = buildMirrorFilter(query, config, needsLinkage ? fmmsParts : null)
  const sortField = SORT_FIELDS[query.sort]
  const sortOrder = query.dir === 'desc' ? -1 : 1

  const [totalCount, rows] = await Promise.all([
    countRows(filter),
    SapStockRowModel.find(filter)
      // NOTE: no `_id` tiebreaker. Adding one makes the sort pattern `{field:1,_id:1}`, which is not
      // a prefix of any declared index, so Mongo discards the index and does a COLLSCAN + blocking
      // sort — measured at 50,000 docs examined instead of 25. Ties may reorder between pages;
      // that is the correct trade against scanning the collection on every page view.
      .sort({ [sortField]: sortOrder })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .select(ROW_PROJECTION)
      .lean(),
  ])

  const shaped = rows.map((row) => shapeRow(row, fmmsParts))
  const guard = getGuardSnapshot()

  return NextResponse.json(
    {
      success: true,
      data: {
        rows: shaped,
        pagination: buildPagination(query.page, query.limit, totalCount),
        sync: {
          enabled: true,
          scope: { plant: config.scope.plant, storageLocations: config.scope.storageLocations },
          lastFinishedAt: state?.lastFinishedAt ?? null,
          lastStatus: state?.lastStatus ?? null,
          lastError: state?.lastError ?? null,
          rowsSwept: state?.rowsSwept ?? 0,
          truncated: state?.truncated ?? false,
          isStale: isScopeStale(state?.lastFinishedAt ?? null, config.sync.ttlSeconds),
          isSyncing: isSyncInFlight(scopeKey),
          circuit: guard.circuit,
          credentialsSuspect: guard.credentialsSuspect,
          canRefresh: user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin',
        },
      },
      message: 'SAP stock retrieved',
    },
    { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
  )
})

/**
 * Count for pagination.
 *
 * `countDocuments` is a $match+$group scan, not an O(1) metadata read. For the very common
 * unfiltered case `estimatedDocumentCount` reads collection metadata instead — but it ignores any
 * filter, so it may only be used when there is none.
 */
async function countRows(filter: Record<string, unknown>): Promise<number> {
  if (Object.keys(filter).length === 0) {
    return SapStockRowModel.estimatedDocumentCount()
  }
  return SapStockRowModel.countDocuments(filter)
}

/**
 * Build the Mongo filter from VALIDATED scalars only.
 *
 * Nothing here is spread from the request. Every value is zod-validated to a primitive, then placed
 * by hand into a field we name, so a `$`-prefixed operator can never enter the query.
 */
function buildMirrorFilter(
  query: StockQuery,
  config: SapConfig,
  fmmsParts: FmmsMaterialIndex | null,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {}

  // Base the query on the CONFIGURED scope. Without this, rows orphaned by a scope change (e.g.
  // moving from storage location 5009 to 5011) are outside every future sweep but inside every
  // read — served forever, under a freshness banner that knows nothing about them.
  filter.plant = query.plant ?? config.scope.plant
  filter.storageLocation = query.storageLocation
    ? query.storageLocation
    : { $in: config.scope.storageLocations }

  if (query.stockType) filter.inventoryStockType = query.stockType

  // Material constraints COMBINE. Assigning `filter.material` twice silently dropped whichever came
  // first, so `?material=X&linked=linked` returned every linked material instead of just X.
  const materialClauses: Record<string, unknown>[] = []
  if (query.material) {
    materialClauses.push({ material: normalizeMaterialNumber(query.material) })
  }
  if (fmmsParts) {
    const codes = [...fmmsParts.keys()]
    materialClauses.push({ material: query.linked === 'linked' ? { $in: codes } : { $nin: codes } })
  }
  if (materialClauses.length === 1) {
    Object.assign(filter, materialClauses[0])
  } else if (materialClauses.length > 1) {
    filter.$and = materialClauses
  }

  if (query.search) {
    // escapeRegex + the 60-char cap in the schema make a catastrophic pattern impossible to build.
    const safe = escapeRegex(query.search)
    filter.$or = [
      { material: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
    ]
  }

  const quantity: Record<string, number> = {}
  if (query.qtyMin !== undefined) quantity.$gte = query.qtyMin
  if (query.qtyMax !== undefined) quantity.$lte = query.qtyMax
  if (query.zeroStock === 'hide') quantity.$gt = 0
  if (query.zeroStock === 'only') {
    filter.quantity = 0
  } else if (Object.keys(quantity).length > 0) {
    filter.quantity = quantity
  }

  return filter
}

/** normalised materialCode -> the FMMS part that owns it. */
type FmmsMaterialIndex = Map<string, { id: string; partNumber: string }>

/**
 * Every FMMS part that carries a materialCode, keyed by its NORMALISED code.
 *
 * Normalisation happens in JS on both sides because `Part.materialCode` is stored raw (trimmed
 * only) while the mirror stores the normalised form. Comparing them directly in Mongo was
 * case-sensitive, so a part saved as `5as13cs00001` counted as linked in the filter but rendered
 * "Not in FMMS" in its row — the table contradicting its own filter.
 */
async function loadFmmsMaterialIndex(): Promise<FmmsMaterialIndex> {
  const parts = await PartModel.find({ materialCode: { $nin: [null, ''] } })
    .select({ materialCode: 1, partNumber: 1 })
    .lean()

  const map: FmmsMaterialIndex = new Map()
  for (const part of parts as Array<{ _id: unknown; materialCode?: string; partNumber?: string }>) {
    const code = normalizeMaterialNumber(part.materialCode)
    if (code) map.set(code, { id: String(part._id), partNumber: part.partNumber ?? '' })
  }
  return map
}

interface ShapedRow {
  rowKey: string
  material: string
  description: string | null
  plant: string
  storageLocation: string
  batch: string
  stockType: string
  baseUnit: string
  quantity: string
  quantityValue: number
  movingPrice: string | null
  currency: string | null
  stockValue: number | null
  department: string | null
  syncedAt: Date
  linkedPart: { id: string; partNumber: string } | null
}

function shapeRow(row: Record<string, unknown>, linkage: FmmsMaterialIndex): ShapedRow {
  const material = String(row.material ?? '')
  return {
    rowKey: String(row.rowKey ?? ''),
    material,
    description: (row.description as string | null) ?? null,
    plant: String(row.plant ?? ''),
    storageLocation: String(row.storageLocation ?? ''),
    batch: String(row.batch ?? ''),
    stockType: String(row.inventoryStockType ?? ''),
    baseUnit: String(row.baseUnit ?? ''),
    // The verbatim SAP string is what gets displayed — never the parsed number.
    quantity: String(row.quantityRaw ?? ''),
    quantityValue: Number(row.quantity ?? 0),
    movingPrice: (row.movingPriceRaw as string | null) ?? null,
    currency: (row.currency as string | null) ?? null,
    stockValue: (row.stockValue as number | null) ?? null,
    department: (row.department as string | null) ?? null,
    syncedAt: row.syncedAt as Date,
    linkedPart: linkage.get(material) ?? null,
  }
}
