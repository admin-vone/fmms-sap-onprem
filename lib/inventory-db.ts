/**
 * Direct-database inventory application.
 *
 * Replaces the old server-side self-HTTP pattern (route handlers fetch()ing their
 * own /api/parts/[id]/inventory) with direct model access, so an entire approval —
 * every part quantity change + every history row + the transaction status flip — runs
 * inside ONE Mongo transaction and is all-or-nothing.
 *
 * Authorization is the CALLER's responsibility. These helpers do not re-check per-part
 * department ownership: a transaction approver may legitimately move stock across
 * departments (a transfer's two legs touch parts in two departments). The standalone
 * POST /api/parts/[id]/inventory endpoint keeps its own per-part guard before calling in.
 */

import type { ClientSession } from 'mongoose'
import Part from '@/models/Part'
import InventoryHistory from '@/models/InventoryHistory'
import type { StockTransaction } from '@/types/stock-transaction'

export interface AppliedInventoryChange {
  partId: string
  partNumber: string
  partName: string
  previousQuantity: number
  newQuantity: number
  quantityChange: number
}

interface ActingUser {
  id: string
  name: string
}

interface ApplyChangeInput {
  partId: string
  quantityChange: number
  reason: string
  changeType?: 'transaction' | 'adjustment' | 'correction' | 'initial'
  // History transactionType — leg direction for transfers (transfer_in/transfer_out),
  // otherwise the transaction type itself.
  transactionType?: string
  transactionId?: string
  transactionNumber?: string
  location?: string
  notes?: string
  cost?: number
}

/**
 * Signed quantity delta for a NON-transfer transaction type.
 * Transfers are handled leg-by-leg in applyInventoryForTransaction.
 */
export function quantityDeltaForType(transactionType: string, quantity: number): number {
  switch (transactionType) {
    case 'receipt':
      return Math.abs(quantity)
    case 'issue':
    case 'scrap':
      return -Math.abs(quantity)
    case 'adjustment':
      return quantity // already signed
    default:
      throw new Error(`Unsupported transaction type for inventory: ${transactionType}`)
  }
}

/**
 * Apply one part's quantity change and write its audit row, in the given session.
 * Throws (rolling back the caller's transaction) if the part is missing or the change
 * would drive stock below zero.
 */
export async function applyInventoryChange(
  input: ApplyChangeInput,
  user: ActingUser,
  session: ClientSession,
): Promise<AppliedInventoryChange> {
  const part = await Part.findById(input.partId).session(session)
  if (!part) {
    throw new Error(`Part not found: ${input.partId}`)
  }

  const previousQuantity = part.quantity || 0
  const newQuantity = previousQuantity + input.quantityChange
  if (newQuantity < 0) {
    throw new Error(
      `Insufficient stock for ${part.partNumber}: available ${previousQuantity}, requested change ${input.quantityChange}`,
    )
  }

  const updateData: Record<string, unknown> = {
    quantity: newQuantity,
    totalValue: newQuantity * (part.unitPrice || 0),
    updatedAt: new Date(),
  }

  if (input.quantityChange < 0) {
    const totalConsumed = (part.totalConsumed || 0) + Math.abs(input.quantityChange)
    updateData.totalConsumed = totalConsumed
    updateData.lastUsedDate = new Date()
    const monthsActive = Math.max(
      1,
      Math.floor((Date.now() - new Date(part.createdAt).getTime()) / (30 * 24 * 60 * 60 * 1000)),
    )
    updateData.averageMonthlyUsage = totalConsumed / monthsActive
  }

  if (newQuantity === 0) {
    updateData.stockStatus = 'out_of_stock'
  } else if (newQuantity <= (part.minStockLevel || 0)) {
    updateData.stockStatus = 'low_stock'
  } else {
    updateData.stockStatus = 'in_stock'
  }

  await Part.findByIdAndUpdate(input.partId, updateData, { session, new: true, runValidators: true })

  await InventoryHistory.create([{
    partId: part._id.toString(),
    partNumber: part.partNumber,
    partName: part.name,
    changeType: input.changeType || (input.transactionId ? 'transaction' : 'adjustment'),
    transactionType: input.transactionType || null,
    transactionId: input.transactionId || null,
    transactionNumber: input.transactionNumber || null,
    previousQuantity,
    quantityChange: input.quantityChange,
    newQuantity,
    reason: input.reason,
    location: input.location || part.location,
    department: part.department,
    performedBy: user.id,
    performedByName: user.name,
    performedAt: new Date(),
    notes: input.notes || null,
    cost: input.cost ?? null,
  }], { session })

  return {
    partId: part._id.toString(),
    partNumber: part.partNumber,
    partName: part.name,
    previousQuantity,
    newQuantity,
    quantityChange: input.quantityChange,
  }
}

/**
 * Apply every inventory effect of an approved transaction, in one session.
 *
 * - receipt / issue / adjustment / scrap: one signed change per item on the referenced part.
 * - transfer: two legs per item — OUT of the referenced (source-department) part, and IN to
 *   the part with the same materialCode in the destination department. Fails if that
 *   destination part does not exist (transfers never auto-create parts).
 *
 * Returns every applied change. Throws on the first failure so the caller rolls back.
 */
export async function applyInventoryForTransaction(
  tx: StockTransaction,
  user: ActingUser,
  session: ClientSession,
): Promise<AppliedInventoryChange[]> {
  const applied: AppliedInventoryChange[] = []

  if (tx.transactionType === 'transfer') {
    if (!tx.sourceDepartment || !tx.destinationDepartment) {
      throw new Error('Transfer requires both source and destination departments')
    }
    if (tx.sourceDepartment === tx.destinationDepartment) {
      throw new Error('Transfer source and destination departments must be different')
    }

    for (const item of tx.items) {
      // OUT leg — decrement the referenced source-department part.
      const sourcePart = await Part.findById(item.partId).session(session)
      if (!sourcePart) {
        throw new Error(`Transfer source part not found: ${item.partNumber}`)
      }

      // IN leg target — same material code, destination department.
      const destPart = await Part.findOne({
        materialCode: sourcePart.materialCode,
        department: tx.destinationDepartment,
      }).session(session)
      if (!destPart) {
        throw new Error(
          `No part with material code ${sourcePart.materialCode} exists in destination department ${tx.destinationDepartment}. Create it before transferring.`,
        )
      }

      applied.push(await applyInventoryChange({
        partId: sourcePart._id.toString(),
        quantityChange: -Math.abs(item.quantity),
        reason: `DEPARTMENT TRANSFER (OUT → ${tx.destinationDepartment}): ${tx.description}`,
        transactionType: 'transfer_out',
        transactionId: tx.id,
        transactionNumber: tx.transactionNumber,
        location: tx.sourceLocation || item.fromLocation,
        notes: item.notes,
        cost: item.totalCost,
      }, user, session))

      applied.push(await applyInventoryChange({
        partId: destPart._id.toString(),
        quantityChange: Math.abs(item.quantity),
        reason: `DEPARTMENT TRANSFER (IN ← ${tx.sourceDepartment}): ${tx.description}`,
        transactionType: 'transfer_in',
        transactionId: tx.id,
        transactionNumber: tx.transactionNumber,
        location: tx.destinationLocation || item.toLocation,
        notes: item.notes,
        cost: item.totalCost,
      }, user, session))
    }

    return applied
  }

  // Non-transfer types: one signed change per item on the referenced part.
  for (const item of tx.items) {
    const delta = quantityDeltaForType(tx.transactionType, item.quantity)
    applied.push(await applyInventoryChange({
      partId: item.partId as string,
      quantityChange: delta,
      reason: `${tx.transactionType.toUpperCase()}: ${tx.description}`,
      transactionType: tx.transactionType,
      transactionId: tx.id,
      transactionNumber: tx.transactionNumber,
      location: tx.destinationLocation || tx.sourceLocation,
      notes: item.notes || tx.notes,
      cost: item.totalCost,
    }, user, session))
  }

  return applied
}

/**
 * Reverse every inventory effect of a previously-approved transaction (cancellation),
 * in one session. Negates each leg; for transfers this returns stock to the source and
 * removes it from the destination.
 */
export async function reverseInventoryForTransaction(
  tx: StockTransaction,
  user: ActingUser,
  session: ClientSession,
): Promise<AppliedInventoryChange[]> {
  const applied: AppliedInventoryChange[] = []

  if (tx.transactionType === 'transfer') {
    if (!tx.sourceDepartment || !tx.destinationDepartment) {
      throw new Error('Transfer requires both source and destination departments')
    }
    for (const item of tx.items) {
      const sourcePart = await Part.findById(item.partId).session(session)
      if (!sourcePart) {
        throw new Error(`Transfer source part not found: ${item.partNumber}`)
      }
      const destPart = await Part.findOne({
        materialCode: sourcePart.materialCode,
        department: tx.destinationDepartment,
      }).session(session)
      if (!destPart) {
        throw new Error(`No destination part to reverse for material code ${sourcePart.materialCode}`)
      }

      // Reverse: add back to source, remove from destination.
      applied.push(await applyInventoryChange({
        partId: sourcePart._id.toString(),
        quantityChange: Math.abs(item.quantity),
        reason: `REVERSAL — TRANSFER (OUT): ${tx.description}`,
        transactionType: 'transfer_in',
        transactionId: tx.id,
        transactionNumber: tx.transactionNumber,
        location: tx.sourceLocation || item.fromLocation,
        notes: `Reversal of transaction ${tx.transactionNumber}`,
        cost: item.totalCost,
      }, user, session))

      applied.push(await applyInventoryChange({
        partId: destPart._id.toString(),
        quantityChange: -Math.abs(item.quantity),
        reason: `REVERSAL — TRANSFER (IN): ${tx.description}`,
        transactionType: 'transfer_out',
        transactionId: tx.id,
        transactionNumber: tx.transactionNumber,
        location: tx.destinationLocation || item.toLocation,
        notes: `Reversal of transaction ${tx.transactionNumber}`,
        cost: item.totalCost,
      }, user, session))
    }
    return applied
  }

  for (const item of tx.items) {
    const delta = -quantityDeltaForType(tx.transactionType, item.quantity)
    applied.push(await applyInventoryChange({
      partId: item.partId as string,
      quantityChange: delta,
      reason: `REVERSAL — ${tx.transactionType.toUpperCase()}: ${tx.description}`,
      transactionType: 'adjustment',
      transactionId: tx.id,
      transactionNumber: tx.transactionNumber,
      location: tx.destinationLocation || tx.sourceLocation,
      notes: `Reversal of transaction ${tx.transactionNumber}`,
      cost: item.totalCost,
    }, user, session))
  }

  return applied
}
