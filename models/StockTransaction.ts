import mongoose, { Schema } from 'mongoose'
import Counter from './Counter'
import { TRANSACTION_TYPES, TRANSACTION_STATUSES } from '@/lib/constants/stock'

/**
 * Canonical StockTransaction model (Next tier).
 *
 * This is the SINGLE definition — previously the schema was re-declared inline in
 * the create route, the [id] route, and the status route with drifting fields and
 * enums. Because each used `mongoose.models.StockTransaction || mongoose.model(...)`,
 * whichever route registered first silently defined the schema for the whole process
 * (load-order roulette), which is how transfers lost their sourceDepartment/
 * destinationDepartment and never moved stock. Every route imports this now.
 *
 * The schema is a faithful superset of the old create-route schema (it keeps the
 * auto-numbering and business-rule hooks creation depends on) plus the fields other
 * routes read (priority, attachments, referenceNumber) and the full status set.
 */
const StockTransactionSchema = new Schema({
  transactionNumber: {
    type: String,
    unique: true,
    trim: true,
    maxlength: [20, 'Transaction number cannot exceed 20 characters'],
    index: true,
  },
  transactionType: {
    type: String,
    required: [true, 'Transaction type is required'],
    enum: {
      values: TRANSACTION_TYPES as unknown as string[],
      message: 'Invalid transaction type',
    },
  },
  transactionDate: {
    type: Date,
    required: [true, 'Transaction date is required'],
    validate: {
      validator: function (value: Date) {
        // The form submits a DATE-ONLY value (`format(data.transactionDate, 'yyyy-MM-dd')`),
        // which Mongoose casts to UTC MIDNIGHT of that calendar day. The old check compared that
        // instant against `new Date()`, so in any timezone ahead of UTC the user's own "today" was
        // in the future: in Singapore (UTC+8) NO stock transaction could be created between
        // 00:00 and 08:00 local — an 8-hour dead window, every single day.
        //
        // Compare CALENDAR DAYS rather than instants, allowing for the largest real UTC offset
        // (+14), so "today" is accepted wherever the user is while a genuinely future date is not.
        const MAX_UTC_OFFSET_MS = 14 * 60 * 60 * 1000
        const latest = new Date(Date.now() + MAX_UTC_OFFSET_MS)
        const entryDay = Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
        const latestDay = Date.UTC(latest.getUTCFullYear(), latest.getUTCMonth(), latest.getUTCDate())
        return entryDay <= latestDay
      },
      message: 'Transaction date cannot be in the future',
    },
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    minlength: [10, 'Description must be at least 10 characters'],
    maxlength: [500, 'Description cannot exceed 500 characters'],
  },

  // Enhanced procurement tracking for 'receipt' type
  procurementType: {
    type: String,
    enum: ['purchase', 'donation', 'return', 'initial_stock'],
  },
  procurementReason: { type: String, maxlength: [200, 'Procurement reason cannot exceed 200 characters'] },
  receivedBy: { type: String, maxlength: [100, 'Received by cannot exceed 100 characters'] },
  receivedByName: { type: String, maxlength: [100, 'Received by name cannot exceed 100 characters'] },
  qualityChecked: { type: Boolean, default: false },
  qualityCheckedBy: { type: String, maxlength: [100, 'Quality checked by cannot exceed 100 characters'] },
  qualityNotes: { type: String, maxlength: [500, 'Quality notes cannot exceed 500 characters'] },

  // Enhanced asset maintenance tracking for 'issue' type
  maintenanceType: {
    type: String,
    enum: ['preventive', 'corrective', 'emergency', 'upgrade'],
  },
  maintenanceReason: { type: String, maxlength: [200, 'Maintenance reason cannot exceed 200 characters'] },
  assetConditionBefore: {
    type: String,
    enum: ['good', 'fair', 'poor', 'critical'],
  },
  assetConditionAfter: {
    type: String,
    enum: ['good', 'fair', 'poor', 'critical'],
  },
  replacementType: {
    type: String,
    enum: ['scheduled', 'breakdown', 'upgrade', 'recall'],
  },
  technician: { type: String, maxlength: [100, 'Technician cannot exceed 100 characters'] },
  technicianName: { type: String, maxlength: [100, 'Technician name cannot exceed 100 characters'] },
  workOrderPriority: {
    type: String,
    enum: ['low', 'normal', 'high', 'critical'],
  },

  // Enhanced transfer tracking for 'transfer' type
  transferReason: {
    type: String,
    enum: ['rebalancing', 'project_need', 'emergency', 'reorganization'],
  },
  transferType: {
    type: String,
    enum: ['permanent', 'temporary', 'loan'],
  },
  expectedReturnDate: { type: Date },
  transferApprovedBy: { type: String, maxlength: [100, 'Transfer approved by cannot exceed 100 characters'] },
  transferApprovedByName: { type: String, maxlength: [100, 'Transfer approved by name cannot exceed 100 characters'] },
  sourceDepartment: { type: String, maxlength: [100, 'Source department cannot exceed 100 characters'] },
  destinationDepartment: { type: String, maxlength: [100, 'Destination department cannot exceed 100 characters'] },
  transferNotes: { type: String, maxlength: [500, 'Transfer notes cannot exceed 500 characters'] },

  // Vendor and procurement fields
  materialCode: { type: String, trim: true, maxlength: [50, 'Material code cannot exceed 50 characters'] },
  purchaseOrderNumber: { type: String, trim: true, maxlength: [50, 'Purchase order number cannot exceed 50 characters'] },
  vendorName: { type: String, trim: true, maxlength: [200, 'Vendor name cannot exceed 200 characters'] },
  vendorContact: { type: String, trim: true, maxlength: [100, 'Vendor contact cannot exceed 100 characters'] },

  // Reference / Source / Destination
  referenceNumber: { type: String, trim: true, maxlength: [50, 'Reference number cannot exceed 50 characters'] },
  sourceLocation: { type: String, maxlength: [200, 'Source location cannot exceed 200 characters'] },
  destinationLocation: { type: String, maxlength: [200, 'Destination location cannot exceed 200 characters'] },
  supplier: { type: String, maxlength: [200, 'Supplier name cannot exceed 200 characters'] },
  recipient: { type: String, maxlength: [200, 'Recipient name cannot exceed 200 characters'] },
  recipientType: {
    type: String,
    enum: {
      values: ['employee', 'department', 'work_order', 'asset', 'other'],
      message: 'Invalid recipient type',
    },
  },

  // Asset/Work Order References
  assetId: { type: String },
  assetName: { type: String, maxlength: [200, 'Asset name cannot exceed 200 characters'] },
  workOrderId: { type: String },
  workOrderNumber: { type: String, maxlength: [50, 'Work order number cannot exceed 50 characters'] },

  // Items in this transaction
  //
  // ⚠️ For a SAP-sourced transaction (`partSource: 'sap'`) `partId` holds the SAP mirror ROW KEY,
  // not an FMMS Part id — there is no FMMS part to point at. That is deliberate and safe: if such a
  // transaction were ever wrongly routed into applyInventoryForTransaction, `Part.findById(rowKey)`
  // raises a CastError and rolls back rather than silently touching the wrong part.
  items: [{
    partId: { type: String, required: [true, 'Part ID is required'] },
    partNumber: { type: String, required: [true, 'Part number is required'] },
    partName: { type: String, required: [true, 'Part name is required'] },
    quantity: { type: Number, required: [true, 'Quantity is required'], min: [0.01, 'Quantity must be greater than 0'] },
    unitCost: { type: Number, min: [0, 'Unit cost cannot be negative'] },
    totalCost: { type: Number, min: [0, 'Total cost cannot be negative'] },
    fromLocation: { type: String },
    toLocation: { type: String },
    notes: { type: String, maxlength: [500, 'Item notes cannot exceed 500 characters'] },

    // ─── SAP facts, SNAPSHOTTED when the item is picked ───────────────────────
    // Never re-derived at posting time: mark-and-sweep can delete the mirror row between creation
    // and approval, and the transaction must stay postable and auditable regardless.
    sapMaterial: { type: String, trim: true },
    sapPlant: { type: String, trim: true },
    sapStorageLocation: { type: String, trim: true },
    sapBaseUnit: { type: String, trim: true },
    // The unit the POSTED quantity is expressed in. Defaults to the base unit, but a PO-referenced
    // receipt must use the PO line's ORDER unit, which can differ (TYJ's PO 4610002947 is in PC).
    sapOrderUnit: { type: String, trim: true },
    // GR is always PO-referenced, and the payload needs the line item. SAP returns it unpadded
    // ('10', not '00010') — normalise on that form.
    sapPurchaseOrderItem: { type: String, trim: true, maxlength: [10, 'PO item cannot exceed 10 characters'] },
  }],

  // Financial Information
  totalAmount: { type: Number, min: [0, 'Total amount cannot be negative'] },
  currency: { type: String, default: 'SGD' },

  // Metadata
  createdBy: { type: String, required: [true, 'Created by is required'] },
  createdByName: { type: String, required: [true, 'Created by name is required'] },
  department: { type: String, required: [true, 'Department is required'] },
  approvedBy: { type: String },
  approvedByName: { type: String },
  approvedAt: { type: Date },

  // Status and workflow
  status: {
    type: String,
    required: [true, 'Status is required'],
    enum: {
      values: TRANSACTION_STATUSES as unknown as string[],
      message: 'Invalid status',
    },
    default: 'pending',
  },
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal',
  },

  // Additional Information
  attachments: [{
    filename: String,
    fileType: String,
    fileSize: Number,
    url: String,
    uploadedAt: Date,
  }],
  notes: { type: String, maxlength: [1000, 'Notes cannot exceed 1000 characters'] },
  internalNotes: { type: String, maxlength: [1000, 'Internal notes cannot exceed 1000 characters'] },

  // Computed fields
  totalItems: { type: Number, default: 0 },
  totalQuantity: { type: Number, default: 0 },

  // ─── SAP integration scaffold (Phase 0) ───────────────────────────────────
  // INERT: nothing reads or writes these yet. They exist so the schema is in place before the
  // posting hook is built, and every field is OPTIONAL so no existing document needs migrating.
  //
  // When the write path lands (Phase 3) it goes in the status route AFTER the atomic approval
  // transaction commits — never inside it, or a SAP failure would roll back a committed goods
  // movement (PLAN §3 decision 5).
  //
  // `sapPurchaseOrderItem` exists because TYJ's goods receipts are PO-REFERENCED: the payload needs
  // the PO number (already held above as `purchaseOrderNumber`) AND the line item. Note the real
  // API returns the item unpadded ('10', not '00010') — normalise on that form.
  sapPostStatus: {
    type: String,
    enum: ['pending', 'posted', 'failed', 'unknown', 'skipped'],
    default: undefined,
  },
  sapMaterialDocumentNumber: { type: String, trim: true },
  sapMaterialDocumentYear: { type: String, trim: true },
  sapPostAttempts: { type: Number, default: undefined },
  sapLastError: { type: String, maxlength: [1000, 'SAP error cannot exceed 1000 characters'] },
  // Correlation key for the drop-after-post case: written into MaterialDocumentHeaderText so an
  // `unknown` outcome can be resolved by reading the document back (RULES §8).
  sapIdempotencyKey: { type: String, trim: true },

  /**
   * Which catalogue the items came from. `fmms` is the default so every existing document and every
   * existing code path is unchanged.
   *
   * A transaction is one or the other, never both. `fmms` moves FMMS stock through the atomic
   * approval exactly as before and never contacts SAP. `sap` posts a goods movement and never calls
   * applyInventoryForTransaction — SAP holds that stock, there is no FMMS part to decrement.
   */
  partSource: {
    type: String,
    enum: ['fmms', 'sap'],
    default: 'fmms',
  },

  // Reversal is tracked SEPARATELY from the original posting so BOTH document numbers survive —
  // Annexure E acceptance test IT-11 requires it. Never overwrite sapMaterialDocumentNumber.
  sapReversalStatus: {
    type: String,
    enum: ['pending', 'reversed', 'failed', 'unknown'],
    default: undefined,
  },
  sapReversalDocumentNumber: { type: String, trim: true },
  sapReversalDocumentYear: { type: String, trim: true },
}, {
  timestamps: true,
  collection: 'stocktransactions',
})

// Auto-generate transaction number + compute totals before saving.
StockTransactionSchema.pre('save', async function (next) {
  if (!this.transactionNumber) {
    const now = new Date()
    const year = now.getFullYear().toString().substr(-2)
    const month = (now.getMonth() + 1).toString().padStart(2, '0')

    // Atomic counter, not read-highest-then-increment. The old form read the largest existing
    // number and added one, OUTSIDE any transaction, against a `unique` index — so two creates in
    // the same month raced, the loser hit E11000, and `withAuth` turned that into a 409 the user
    // could do nothing about. Same fix `Ticket.ts:323` already uses; `Counter` exists for this.
    const counter = await Counter.findOneAndUpdate(
      { _id: `stock_transaction_${year}${month}` },
      { $inc: { sequence: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )

    this.transactionNumber = `ST${year}${month}${String(counter.sequence).padStart(4, '0')}`
  }

  this.totalItems = this.items.length
  this.totalQuantity = this.items.reduce((sum: number, item: any) => sum + item.quantity, 0)
  this.totalAmount = this.items.reduce((sum: number, item: any) => sum + (item.totalCost || 0), 0)

  next()
})

// Business-rule validation (unchanged from the original create-route behavior).
StockTransactionSchema.pre('validate', function (next) {
  if (this.transactionType === 'receipt' && !this.supplier) {
    this.invalidate('supplier', 'Supplier is required for receipt transactions')
  }

  if (this.transactionType === 'issue' && !this.recipient && !this.destinationLocation) {
    this.invalidate('recipient', 'Recipient or destination location is required for issue transactions')
  }

  next()
})

const StockTransaction = (mongoose.models.StockTransaction ||
  mongoose.model('StockTransaction', StockTransactionSchema)) as mongoose.Model<any>

export default StockTransaction
