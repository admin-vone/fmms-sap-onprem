/**
 * OData row -> domain row.
 *
 * Property names below are the VERIFIED ones read from TYJ's live service on 24 Jul 2026, not the
 * SAP table-field names from their mapping email (`MARD-MATNR` etc. are table fields, not OData
 * properties — PLAN §2 RESULT E).
 */

import { createHash } from 'crypto'
import type { SapOdataStockRow, SapStockKey, SapStockRow } from './types'
import { normalizeMaterialNumber, parseSapDecimal, trimSapString } from './material-number'

/**
 * Deterministic identity for a stock row.
 *
 * All ELEVEN key properties participate. Using a hash rather than an 11-field compound index keeps
 * the unique index small and the upsert a single-field lookup. The separator cannot appear in the
 * values (SAP char fields are trimmed alphanumerics), so distinct keys cannot collide.
 */
export function buildRowKey(key: SapStockKey): string {
  const parts = [
    key.material,
    key.plant,
    key.storageLocation,
    key.batch,
    key.supplier,
    key.customer,
    key.wbsElementInternalID,
    key.sdDocument,
    key.sdDocumentItem,
    key.inventorySpecialStockType,
    key.inventoryStockType,
  ].map((part) => (part ?? '').trim().toUpperCase())

  return createHash('sha1').update(parts.join('')).digest('hex')
}

export interface MapStockRowContext {
  sourceSystem: string
  syncRunId: string
  syncedAt: Date
  departmentFor: (storageLocation: string) => string | undefined
}

/** Map one raw OData stock row into the mirror's shape. Enrichment is applied afterwards. */
export function mapStockRow(raw: SapOdataStockRow, ctx: MapStockRowContext): SapStockRow {
  const key: SapStockKey = {
    material: normalizeMaterialNumber(raw.Material),
    plant: trimSapString(raw.Plant),
    storageLocation: trimSapString(raw.StorageLocation),
    batch: trimSapString(raw.Batch),
    supplier: trimSapString(raw.Supplier),
    customer: trimSapString(raw.Customer),
    wbsElementInternalID: trimSapString(raw.WBSElementInternalID),
    sdDocument: trimSapString(raw.SDDocument),
    sdDocumentItem: trimSapString(raw.SDDocumentItem),
    inventorySpecialStockType: trimSapString(raw.InventorySpecialStockType),
    inventoryStockType: trimSapString(raw.InventoryStockType) || '01',
  }

  const quantityRaw = trimSapString(raw.MatlWrhsStkQtyInMatlBaseUnit)

  return {
    ...key,
    rowKey: buildRowKey(key),
    materialRaw: trimSapString(raw.Material),
    baseUnit: trimSapString(raw.MaterialBaseUnit),
    quantityRaw,
    quantity: parseSapDecimal(quantityRaw) ?? 0,
    description: null,
    movingPriceRaw: null,
    movingPrice: null,
    priceUnitQty: null,
    currency: null,
    stockValue: null,
    department: ctx.departmentFor(key.storageLocation) ?? null,
    sourceSystem: ctx.sourceSystem,
    syncRunId: ctx.syncRunId,
    syncedAt: ctx.syncedAt,
  }
}

/**
 * Value of a stock row, for DISPLAY only.
 *
 * `qty x price / priceUnitQty`. PriceUnitQty was 1 for the material we sampled but must never be
 * assumed — SAP prices are quoted "per N units". The result never flows back to SAP (RULES §14).
 * Rounded to 2dp because it is money being shown, not money being computed on.
 */
export function computeStockValue(
  quantity: number | null,
  movingPrice: number | null,
  priceUnitQty: number | null,
): number | null {
  if (quantity == null || movingPrice == null) return null
  const perUnit = priceUnitQty && priceUnitQty > 0 ? priceUnitQty : 1
  const value = (quantity * movingPrice) / perUnit
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100) / 100
}
