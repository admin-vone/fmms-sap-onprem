/**
 * Goods-movement payload construction — SERVER ONLY, pure, no I/O.
 *
 * Kept separate from the transport so the shape that reaches TYJ's system can be asserted in a test
 * without a network. Every movement type and account assignment comes from `movement-types.ts`
 * (RULES §12): no code here may contain a movement-type literal.
 *
 * Shapes follow the entities read back from TYJ's QAS on 24 Jul 2026. `A_MaterialDocumentHeader` is
 * creatable and `A_MaterialDocumentItem` is NOT, so items travel as a DEEP INSERT under
 * `to_MaterialDocumentItem` — one header with N items, which is also why a multi-item FMMS
 * transaction becomes exactly one SAP material document rather than N of them.
 */

import 'server-only'
import {
  GOODS_ISSUE,
  GOODS_RECEIPT,
  GOODS_ISSUE_COST_CENTER,
  GOODS_MOVEMENT_CODE_ISSUE,
  GOODS_MOVEMENT_CODE_RECEIPT,
  REF_DOC_TYPE_PURCHASE_ORDER,
  assertPostable,
} from './movement-types'
import { normalizeMaterialNumber } from './material-number'
import { SAP_REFERENCE_MAX_LENGTH } from '@/lib/constants/stock'
import { SapError } from './errors'

export interface SapMovementItem {
  material: string
  plant: string
  storageLocation: string
  /**
   * The unit the QUANTITY is expressed in. For a PO-referenced receipt this is the purchase
   * order line's order unit, which is not always the material's base unit — TYJ's own test PO
   * 4610002947 is ordered in PC. Sending the wrong unit misstates the client's stock.
   */
  entryUnit: string
  /** Verbatim decimal string. Never a float — SAP quantities are strings end to end (RULES §14). */
  quantity: string
  purchaseOrder?: string
  purchaseOrderItem?: string
}

export interface MaterialDocumentPayload {
  GoodsMovementCode: string
  MaterialDocumentHeaderText: string
  /**
   * The vendor's delivery note or invoice number, on a goods receipt only.
   *
   * ⚠️ This is a DIFFERENT field from `MaterialDocumentHeaderText`, which carries the FMMS
   * transaction number and is the key `reconcileTransaction` reads back to resolve a
   * dropped-after-post case (RULES §8). Never write one into the other.
   */
  ReferenceDocument?: string
  to_MaterialDocumentItem: { results: Record<string, string>[] }
}

/** Header text carries the FMMS transaction number — the key that resolves a dropped connection. */
const MAX_HEADER_TEXT = 25


function requireItems(items: SapMovementItem[]): void {
  if (items.length === 0) {
    throw new SapError({ kind: 'config', message: 'A goods movement needs at least one item' })
  }
  for (const item of items) {
    if (!item.material || !item.plant || !item.storageLocation) {
      throw new SapError({
        kind: 'config',
        message: 'Every goods-movement item needs a material, plant and storage location',
      })
    }
    if (!item.entryUnit) {
      throw new SapError({
        kind: 'config',
        message: `Missing unit of measure for material ${item.material} — refusing to guess one`,
      })
    }
    if (!item.quantity || Number(item.quantity) <= 0) {
      throw new SapError({
        kind: 'config',
        message: `Invalid quantity "${item.quantity}" for material ${item.material}`,
      })
    }
  }
}

function baseItem(item: SapMovementItem): Record<string, string> {
  return {
    Material: normalizeMaterialNumber(item.material),
    Plant: item.plant,
    StorageLocation: item.storageLocation,
    EntryUnit: item.entryUnit,
    QuantityInEntryUnit: item.quantity,
  }
}

/**
 * Goods issue to a cost centre — movement type 201, cost centre 20811401 (TYJ, in writing, 17 Jul).
 * `isLiveTarget` gates an unconfirmed movement type before any network call.
 */
export function buildGoodsIssue(
  reference: string,
  items: SapMovementItem[],
  isLiveTarget: boolean,
): MaterialDocumentPayload {
  assertPostable(GOODS_ISSUE, isLiveTarget)
  requireItems(items)

  return {
    GoodsMovementCode: GOODS_MOVEMENT_CODE_ISSUE,
    MaterialDocumentHeaderText: reference.slice(0, MAX_HEADER_TEXT),
    to_MaterialDocumentItem: {
      results: items.map((item) => ({
        ...baseItem(item),
        GoodsMovementType: GOODS_ISSUE.code,
        CostCenter: GOODS_ISSUE_COST_CENTER,
      })),
    },
  }
}

/**
 * Goods receipt against a purchase order — movement type 101, ref doc type B.
 * TYJ's receipts are ALWAYS PO-referenced, so a missing PO line is a hard error rather than a
 * silently unreferenced receipt, which would post to the wrong account assignment.
 */
export function buildGoodsReceipt(
  reference: string,
  items: SapMovementItem[],
  isLiveTarget: boolean,
  /** Vendor delivery note or invoice number. TYJ's AP team reads it to release payment. */
  referenceDocument?: string,
): MaterialDocumentPayload {
  assertPostable(GOODS_RECEIPT, isLiveTarget)
  requireItems(items)

  for (const item of items) {
    if (!item.purchaseOrder || !item.purchaseOrderItem) {
      throw new SapError({
        kind: 'config',
        message: `Material ${item.material} needs a purchase order and line item — TYJ's goods receipts are always PO-referenced`,
      })
    }
  }

  const vendorDocument = referenceDocument?.trim()
  // Refuse rather than truncate. This is the value TYJ's AP team searches on, so quietly shortening
  // it would leave FMMS and SAP holding different references with nothing to flag the divergence.
  // `config` is classified `failed` (never `unknown`), so the posting is safely retryable.
  if (vendorDocument && vendorDocument.length > SAP_REFERENCE_MAX_LENGTH) {
    throw new SapError({
      kind: 'config',
      message: `Vendor reference "${vendorDocument}" exceeds the ${SAP_REFERENCE_MAX_LENGTH} characters SAP stores — shorten it before posting`,
    })
  }

  return {
    GoodsMovementCode: GOODS_MOVEMENT_CODE_RECEIPT,
    MaterialDocumentHeaderText: reference.slice(0, MAX_HEADER_TEXT),
    // Omitted entirely when absent rather than sent as '' — an empty property is not the same thing
    // as no property to SAP, and every receipt posted before this field existed sent neither.
    ...(vendorDocument ? { ReferenceDocument: vendorDocument } : {}),
    to_MaterialDocumentItem: {
      results: items.map((item) => ({
        ...baseItem(item),
        GoodsMovementType: GOODS_RECEIPT.code,
        GoodsMovementRefDocType: REF_DOC_TYPE_PURCHASE_ORDER,
        PurchaseOrder: item.purchaseOrder!,
        // SAP returns '10', not '00010' — normalise on the unpadded form it actually uses.
        PurchaseOrderItem: String(Number(item.purchaseOrderItem)),
      })),
    },
  }
}
