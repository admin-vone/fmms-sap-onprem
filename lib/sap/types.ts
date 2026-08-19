/**
 * SAP domain types and the adapter interface.
 *
 * Shapes here mirror what TYJ's S/4HANA QAS actually returned on 24 Jul 2026 (recon archive), not
 * what a spec says. Two consequences that drive the whole design:
 *
 *  1. A stock row's identity is an ELEVEN-part composite key. One material legitimately produces
 *     many rows (per storage location, per batch, per stock type). Keying on material alone would
 *     silently collapse rows and under-report stock.
 *  2. OData V2 serialises Edm.Decimal as a STRING, inconsistently formatted ('1', '2.00000',
 *     '206.10'). Raw strings are preserved for display; parsed numbers exist only for sort/filter.
 */

/** The 11 properties that form A_MatlStkInAcctMod's key, in SAP's own order. */
export interface SapStockKey {
  material: string
  plant: string
  storageLocation: string
  batch: string
  supplier: string
  customer: string
  wbsElementInternalID: string
  sdDocument: string
  sdDocumentItem: string
  inventorySpecialStockType: string
  inventoryStockType: string
}

/** SAP inventory stock types. TYJ's own POC sheet reports all three separately. */
export const STOCK_TYPE_UNRESTRICTED = '01'
export const STOCK_TYPE_QUALITY_INSPECTION = '02'
export const STOCK_TYPE_BLOCKED = '03'

export const STOCK_TYPE_LABELS: Record<string, string> = {
  [STOCK_TYPE_UNRESTRICTED]: 'Unrestricted',
  [STOCK_TYPE_QUALITY_INSPECTION]: 'Quality inspection',
  [STOCK_TYPE_BLOCKED]: 'Blocked',
}

/** One mirrored stock row, after mapping. */
export interface SapStockRow extends SapStockKey {
  /** sha1 of the normalised composite key — the mirror's unique index. */
  rowKey: string
  /** Material exactly as SAP sent it, before normalisation. */
  materialRaw: string

  baseUnit: string
  /** Verbatim SAP decimal string — this is what gets displayed. */
  quantityRaw: string
  /** Parsed form — sorting and filtering ONLY, never displayed. */
  quantity: number

  description: string | null
  movingPriceRaw: string | null
  movingPrice: number | null
  priceUnitQty: number | null
  currency: string | null
  /** qty x price / priceUnitQty. Derived for display; never sent back to SAP (RULES §14). */
  stockValue: number | null

  /** FMMS department mapped from the storage location; undefined until TYJ supplies the mapping. */
  department: string | null
  sourceSystem: string
  syncRunId: string
  syncedAt: Date
}

export interface SapProductValuation {
  product: string
  valuationArea: string
  movingPriceRaw: string | null
  priceUnitQtyRaw: string | null
  currency: string | null
}

/** What a sync run did. Persisted to sap_sync_state and surfaced in the UI. */
export interface SapSyncResult {
  runId: string
  scope: { plant: string; storageLocations: string[] }
  status: 'success' | 'partial' | 'failed'
  rowsFetched: number
  rowsUpserted: number
  rowsSwept: number
  pagesFetched: number
  truncated: boolean
  descriptionsResolved: number
  durationMs: number
  startedAt: Date
  finishedAt: Date
  error?: string
  /** Set when the mark-and-sweep was deliberately skipped to avoid deleting good rows. */
  sweepSkippedReason?: string
}

export interface SapStockFilters {
  plant?: string
  storageLocations?: string[]
  materials?: string[]
}

/**
 * The adapter. The implementation behind it is OData V2 (SOAP/BAPI/RFC are contractually out of
 * scope per Annexure E §12.3 — never write a SOAP client). Swapping transport changes only this.
 */
export interface SapClient {
  fetchStock(
    filters: SapStockFilters,
  ): Promise<{ rows: SapOdataStockRow[]; truncated: boolean; pagesFetched: number }>
  fetchValuations(materials: string[], valuationArea: string): Promise<SapProductValuation[]>
  fetchDescriptions(materials: string[]): Promise<Map<string, string>>
  ping(): Promise<boolean>

  /** Deep insert of one material document. Resolves only when SAP returns a document number. */
  postGoodsMovement(payload: unknown): Promise<SapMaterialDocumentRef>
  /** Cancel a posted document — no movement type; SAP derives the reversal. */
  cancelMaterialDocument(
    materialDocument: string,
    materialDocumentYear: string,
  ): Promise<SapMaterialDocumentRef>
  /** Resolve an `unknown` post by looking for the reference we wrote into the header text. */
  findDocumentByReference(reference: string): Promise<SapMaterialDocumentRef | null>
}

/** A posted document, identified the way SAP identifies one: number AND year. */
export interface SapMaterialDocumentRef {
  materialDocument: string
  materialDocumentYear: string
}

/** Raw OData shape as returned by A_MatlStkInAcctMod — strings throughout, exactly as SAP sends. */
export interface SapOdataStockRow {
  Material: string
  Plant: string
  StorageLocation: string
  Batch: string
  Supplier: string
  Customer: string
  WBSElementInternalID: string
  SDDocument: string
  SDDocumentItem: string
  InventorySpecialStockType: string
  InventoryStockType: string
  MaterialBaseUnit: string
  MatlWrhsStkQtyInMatlBaseUnit: string
}

/** OData V2 collection envelope: { d: { results: [...] } }. */
export interface SapODataCollection<T> {
  d?: { results?: T[] }
}

/** OData V2 single-entity envelope: { d: {...} }. */
export interface SapODataEntity<T> {
  d?: T
}
