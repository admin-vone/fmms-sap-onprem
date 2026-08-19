import mongoose, { Document, Schema } from 'mongoose';

/**
 * Mirrored SAP stock — the durable cache behind the SAP Parts module.
 *
 * Identity is `rowKey`, a hash of SAP's ELEVEN-part composite key. Keying on material alone would
 * silently collapse rows: one material legitimately appears in several storage locations, batches
 * and stock types, and TYJ explicitly asked for them shown separately, never summed.
 *
 * ⚠️ There is deliberately NO TTL index here. A TTL index deletes rows, which would leave the page
 * empty exactly when SAP is unreachable — the opposite of why this mirror exists. Rows are removed
 * only by mark-and-sweep after a FULLY successful sync (see lib/sap/stock-sync.ts).
 */
export interface ISapStockRow extends Document {
  rowKey: string;

  // --- SAP's composite key, kept whole ---
  material: string;
  materialRaw: string;
  plant: string;
  storageLocation: string;
  batch: string;
  supplier: string;
  customer: string;
  wbsElementInternalID: string;
  sdDocument: string;
  sdDocumentItem: string;
  inventorySpecialStockType: string;
  inventoryStockType: string;

  // --- Measures. Raw strings are what get displayed; numbers are for sort/filter only. ---
  baseUnit: string;
  quantityRaw: string;
  quantity: number;

  description: string | null;
  movingPriceRaw: string | null;
  movingPrice: number | null;
  priceUnitQty: number | null;
  currency: string | null;
  stockValue: number | null;

  department: string | null;
  sourceSystem: string;
  syncRunId: string;
  syncedAt: Date;
}

const SapStockRowSchema = new Schema<ISapStockRow>(
  {
    rowKey: { type: String, required: true, unique: true, index: true },

    material: { type: String, required: true, trim: true },
    materialRaw: { type: String, required: true },
    plant: { type: String, required: true, trim: true },
    storageLocation: { type: String, required: true, trim: true },
    batch: { type: String, default: '' },
    supplier: { type: String, default: '' },
    customer: { type: String, default: '' },
    wbsElementInternalID: { type: String, default: '' },
    sdDocument: { type: String, default: '' },
    sdDocumentItem: { type: String, default: '' },
    inventorySpecialStockType: { type: String, default: '' },
    inventoryStockType: { type: String, required: true, default: '01' },

    baseUnit: { type: String, required: true },
    quantityRaw: { type: String, required: true },
    quantity: { type: Number, required: true, default: 0 },

    description: { type: String, default: null },
    movingPriceRaw: { type: String, default: null },
    movingPrice: { type: Number, default: null },
    priceUnitQty: { type: Number, default: null },
    currency: { type: String, default: null },
    stockValue: { type: Number, default: null },

    department: { type: String, default: null },
    sourceSystem: { type: String, required: true },
    syncRunId: { type: String, required: true },
    syncedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true, collection: 'sap_stock_rows' },
);

// Every index backs a filter the API actually exposes — no speculative indexes.
SapStockRowSchema.index({ plant: 1, storageLocation: 1, material: 1 });
SapStockRowSchema.index({ material: 1 });
// NOT indexed on syncRunId alone: the sweep queries it as `$ne`, a negation the planner applies as
// a residual filter after an IXSCAN on plant/storageLocation — so a lone {syncRunId:1} index is
// never read, yet is rewritten on every sync. This compound form lets the residual run on index
// keys instead of fetched documents.
SapStockRowSchema.index({ plant: 1, storageLocation: 1, syncRunId: 1 });
SapStockRowSchema.index({ syncedAt: -1 });
// plant FIRST: `?plant=` is a supported filter on its own, and inventoryStockType has cardinality
// 3, so leading with it eliminates only ~2/3 of the collection.
SapStockRowSchema.index({ plant: 1, inventoryStockType: 1 });
SapStockRowSchema.index({ quantity: 1 });
// Backs `sort=stockValue`, which the API exposes but had no index for (measured COLLSCAN).
SapStockRowSchema.index({ stockValue: -1 });
// Backs `sort=storageLocation`, likewise exposed without support.
SapStockRowSchema.index({ storageLocation: 1 });

export default (mongoose.models.SapStockRow as mongoose.Model<ISapStockRow>) ||
  mongoose.model<ISapStockRow>('SapStockRow', SapStockRowSchema);
