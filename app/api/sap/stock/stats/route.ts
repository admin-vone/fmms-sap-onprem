import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import SapStockRowModel from '@/models/SapStockRow'
import { getSapConfig, isSapEnabled } from '@/lib/sap/config'
import { buildScopeKey, getSyncState } from '@/lib/sap/stock-sync'
import { STOCK_TYPE_UNRESTRICTED } from '@/lib/sap/types'

const EMPTY_STATS = {
  totalRows: 0,
  distinctMaterials: 0,
  unrestrictedRows: 0,
  zeroStockRows: 0,
  valueByCurrency: [] as Array<{ currency: string; value: number }>,
  lastFinishedAt: null as Date | null,
}

/**
 * GET /api/sap/stock/stats — summary tiles for the SAP Parts module.
 *
 * One `$facet` round trip rather than five queries. Reads the mirror only; no user-supplied value
 * enters the pipeline, so there is no injection surface here at all.
 */
export const GET = withAuth(async () => {
  if (!isSapEnabled()) {
    return NextResponse.json(
      { success: true, data: { ...EMPTY_STATS, enabled: false }, message: 'SAP integration is disabled' },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  let config
  try {
    config = getSapConfig()
  } catch {
    return NextResponse.json(
      { success: true, data: { ...EMPTY_STATS, enabled: true, misconfigured: true }, message: 'SAP is not configured' },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  const scopeKey = buildScopeKey(config.scope.plant, config.scope.storageLocations)

  // Scope every tile to the CONFIGURED plant/storage locations, so the numbers describe the same
  // dataset as the "synced N minutes ago" banner beside them. Without this, rows orphaned by a
  // scope change are counted while the banner reports the new scope's freshness.
  const scopeMatch = {
    plant: config.scope.plant,
    storageLocation: { $in: config.scope.storageLocations },
  }

  // Five index-servable operations in parallel, NOT one $facet.
  //
  // $facet sub-pipelines consume a single document stream and cannot use indexes even when they
  // start with $match — measured as a 62 ms full collection scan at 50k rows. The round trip a
  // $facet saves is ~0.2 ms on a loopback socket, so it optimised the wrong cost. These counts hit
  // {inventoryStockType:1,plant:1} and {quantity:1}, which existed but were unreachable.
  const [state, totalRows, distinctMaterials, unrestrictedRows, zeroStockRows, valueRows] =
    await Promise.all([
      getSyncState(scopeKey),
      SapStockRowModel.countDocuments(scopeMatch),
      SapStockRowModel.distinct('material', scopeMatch).then((codes) => codes.length),
      SapStockRowModel.countDocuments({ ...scopeMatch, inventoryStockType: STOCK_TYPE_UNRESTRICTED }),
      SapStockRowModel.countDocuments({ ...scopeMatch, quantity: 0 }),
      SapStockRowModel.aggregate([
        { $match: { ...scopeMatch, stockValue: { $ne: null }, currency: { $ne: null } } },
        { $group: { _id: '$currency', value: { $sum: '$stockValue' } } },
      ]),
    ])

  return NextResponse.json(
    {
      success: true,
      data: {
        enabled: true,
        totalRows,
        distinctMaterials,
        unrestrictedRows,
        zeroStockRows,
        valueByCurrency: valueRows.map((row: { _id?: unknown; value?: unknown }) => ({
          currency: String(row._id ?? ''),
          // Money is rounded for display only; the stored per-row values are untouched.
          value: Math.round(Number(row.value ?? 0) * 100) / 100,
        })),
        lastFinishedAt: state?.lastFinishedAt ?? null,
      },
      message: 'SAP stock statistics retrieved',
    },
    { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
  )
})
