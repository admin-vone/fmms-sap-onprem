import mongoose, { Schema } from 'mongoose'
import { HISTORY_TRANSACTION_TYPES } from '@/lib/constants/stock'

/**
 * Immutable audit row for every inventory quantity change. Written in the same
 * MongoDB transaction as the Part quantity update, so a history row exists if and
 * only if the corresponding quantity change committed.
 */
const InventoryHistorySchema = new Schema({
  partId: { type: String, required: true, index: true },
  partNumber: { type: String, required: true },
  partName: { type: String, required: true },

  // Change details
  changeType: {
    type: String,
    required: true,
    enum: ['transaction', 'adjustment', 'correction', 'initial'],
  },
  transactionType: {
    type: String,
    enum: HISTORY_TRANSACTION_TYPES as unknown as string[],
  },
  transactionId: String,
  transactionNumber: String,

  // Quantity changes
  previousQuantity: { type: Number, required: true },
  quantityChange: { type: Number, required: true }, // can be negative
  newQuantity: { type: Number, required: true },

  // Context
  reason: { type: String, required: true },
  location: String,
  department: { type: String, required: true },

  // User tracking
  performedBy: { type: String, required: true },
  performedByName: { type: String, required: true },
  performedAt: { type: Date, default: Date.now },

  // Additional metadata
  notes: String,
  cost: Number,
}, {
  collection: 'inventory_history',
  timestamps: true,
})

const InventoryHistory = (mongoose.models.InventoryHistory ||
  mongoose.model('InventoryHistory', InventoryHistorySchema)) as mongoose.Model<any>

export default InventoryHistory
