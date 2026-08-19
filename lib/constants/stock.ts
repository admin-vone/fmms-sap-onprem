/**
 * Single source of truth for stock-transaction enums.
 *
 * Historically these lists were re-declared inline in ~5 places with two
 * incompatible conventions ('transfer' vs 'transfer_in'/'transfer_out'), which
 * silently disabled transfer stock-validation. Every stock enum now lives here;
 * import it — never re-declare a local copy.
 */

// The transaction type as stored on a StockTransaction. A transfer is a single
// transaction of type 'transfer' (its two inventory legs are derived at posting time).
export const TRANSACTION_TYPES = ['receipt', 'issue', 'transfer', 'adjustment', 'scrap'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

// Types that remove stock from the acting department and therefore require a
// stock-availability check before approval. 'transfer' is outbound at its source leg.
export const OUTBOUND_TYPES = ['issue', 'transfer', 'scrap'] as const

// inventory_history rows record the LEG direction of a movement, so in addition
// to the transaction types they allow transfer_in / transfer_out.
export const HISTORY_TRANSACTION_TYPES = [
  'receipt',
  'issue',
  'transfer',
  'transfer_in',
  'transfer_out',
  'adjustment',
  'scrap',
] as const
export type HistoryTransactionType = (typeof HISTORY_TRANSACTION_TYPES)[number]

export const TRANSACTION_STATUSES = ['draft', 'pending', 'approved', 'completed', 'cancelled'] as const
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number]

/**
 * Statuses in which a transaction's inventory HAS BEEN APPLIED to `parts.quantity`.
 *
 * This is the hinge the whole stock lifecycle turns on: it decides when inventory is applied, when
 * it may be reversed, and — now — when the items may no longer be edited and the record may no
 * longer be deleted. It was declared privately inside the status route, so the other handlers that
 * needed the same rule had no way to ask; they guessed, and disagreed with it.
 */
/**
 * Width of the SAP material-document Reference field, where a goods receipt's vendor delivery note
 * or invoice number is stored. TYJ's SAP team named the field on 6 Aug 2026; the width is the SAP
 * standard for it and is NOT read back from their metadata, so it is capped rather than assumed
 * open-ended. One constant so the form, the API guard and the payload builder cannot drift.
 */
export const SAP_REFERENCE_MAX_LENGTH = 16

export const APPLIED_STATUSES = ['approved', 'completed'] as const

/** True once a transaction's quantities have moved real stock. */
export function isAppliedStatus(status: string | undefined | null): boolean {
  return (APPLIED_STATUSES as readonly string[]).includes(String(status))
}

/** True for transaction types that decrease stock at the source (need availability checks). */
export function isOutboundType(type: string): boolean {
  return (OUTBOUND_TYPES as readonly string[]).includes(type)
}

/**
 * The ONLY top-level fields a client may supply on a stock transaction. Everything the model
 * declares and this list omits is SERVER-CONTROLLED.
 *
 * Both handlers used to build their document by spreading `...body` and deleting a few keys, so the
 * omissions were the security boundary and every field nobody remembered to delete was writable:
 *
 *  - `status` performs the approval. A create could be POSTed straight in as `approved`, so the
 *    ledger recorded a goods movement that never passed through `[id]/status/route.ts` — meaning
 *    `applyInventoryForTransaction` never ran, `parts.quantity` never moved and no
 *    `inventory_history` row exists. The PUT deleted the four approval fields under the comment
 *    "Approval should be done through status update" while leaving `status` itself writable.
 *  - the `sap*` posting state is what the write path uses to decide whether a goods movement
 *    already reached SAP. A caller setting `sapPostStatus`/`sapMaterialDocumentNumber` fabricates a
 *    SAP material-document reference inside FMMS; setting `unknown` → `failed` is exactly the state
 *    `[id]/sap/route.ts` requires to permit re-posting, and SAP does not deduplicate goods
 *    movements.
 *  - `createdBy`/`createdByName`/`department` are overwritten by the create handler but were NOT by
 *    the update handler, so rewriting `department` moved a transaction out of the scope guarding it.
 *
 * ⚠️ `partSource` and the per-ITEM `sap*` snapshot fields ARE client-supplied and must stay that
 * way — the create handler validates them deliberately at the trust boundary and
 * `models/StockTransaction.ts:163-172` declares them on the item sub-document. This list governs
 * TOP-LEVEL fields only; stripping `sap*` wholesale would break every SAP transaction.
 *
 * ⚠️ `transferApprovedBy`/`transferApprovedByName` are deliberately ABSENT. They are declared on the
 * model but have no producer and no consumer anywhere (only `types/stock-transaction.ts` names
 * them), and an approval-shaped field a caller can write is the very thing this list exists to stop.
 */
export const CLIENT_WRITABLE_TRANSACTION_FIELDS = [
  // Core
  'transactionType', 'transactionDate', 'description', 'priority',
  // Procurement detail (receipt)
  'procurementType', 'procurementReason', 'receivedBy', 'receivedByName',
  'qualityChecked', 'qualityCheckedBy', 'qualityNotes',
  // Maintenance detail (issue)
  'maintenanceType', 'maintenanceReason', 'assetConditionBefore', 'assetConditionAfter',
  'replacementType', 'technician', 'technicianName', 'workOrderPriority',
  // Transfer detail
  'transferReason', 'transferType', 'expectedReturnDate',
  'sourceDepartment', 'destinationDepartment', 'transferNotes',
  // Vendor / procurement
  'materialCode', 'purchaseOrderNumber', 'vendorName', 'vendorContact',
  // Reference / source / destination
  'referenceNumber', 'sourceLocation', 'destinationLocation', 'supplier', 'recipient', 'recipientType',
  // Asset / work order
  'assetId', 'assetName', 'workOrderId', 'workOrderNumber',
  // Payload
  'items', 'partSource', 'totalAmount', 'currency', 'attachments', 'notes', 'internalNotes',
] as const

/**
 * Copy only the client-writable fields out of a request body. `undefined` values are skipped so a
 * PUT never blanks a stored field just by omitting it — the same convention
 * `app/api/parts/[id]/route.ts:170-174` already uses.
 */
export function pickClientWritableTransactionFields(body: Record<string, unknown>): Record<string, unknown> {
  const picked: Record<string, unknown> = {}
  for (const field of CLIENT_WRITABLE_TRANSACTION_FIELDS) {
    if (body?.[field] !== undefined) picked[field] = body[field]
  }
  return picked
}
