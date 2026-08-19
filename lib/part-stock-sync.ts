/**
 * Part-Stock Synchronization helpers.
 *
 * This module used to also contain `createStockReceiptForNewPart` and
 * `autoApproveInitialStockTransaction`, which created and auto-approved a stock-receipt
 * transaction by calling the app's OWN API over HTTP (`fetch('/api/stock-transactions')`
 * then `fetch('/api/.../status')`). That path was DEAD — it ran only behind
 * `shouldCreateStockTransaction`, which is hard-disabled (see below) to prevent
 * quantity-doubling — so it never executed, and self-HTTP is the anti-pattern PLAYBOOK §3
 * forbids (a route calling itself over HTTP is the absence of a service call, not a pattern).
 * Both were removed (15 Jul). If auto-stock is ever revived, it must apply inventory through
 * `lib/inventory-db.ts` inside the approval transaction — NOT by fetching the app's own API.
 */

import type { Part } from '@/types/part';

export interface PartStockSyncData {
  partId: string;
  partNumber: string;
  partName: string;
  sku: string;
  materialCode: string;
  department: string;
  quantity: number;
  unitPrice: number;
  supplier: string;
  location?: string;
  purchaseOrderNumber?: string;
  vendorName?: string;
  vendorContact?: string;
  description?: string;
  createdBy: string;
  createdByName: string;
}

/**
 * Validate if part-stock sync is needed based on part data
 * CRITICAL FIX: Disable automatic stock transactions for initial part creation
 * to prevent quantity doubling. The part already has the correct quantity when created.
 */
export function shouldCreateStockTransaction(partData: Partial<Part>): boolean {
  // DISABLED: Automatic stock transaction creation causes quantity doubling
  // When a part is created with initial quantity, the quantity is already set correctly
  // Creating a stock receipt transaction then ADDS that same quantity again, causing doubling
  // For now, initial stock transactions should be created manually if needed

  return false;

  // Original logic (commented out to prevent doubling):
  // return !!(
  //   partData.quantity &&
  //   partData.quantity > 0 &&
  //   partData.isStockItem !== false &&
  //   partData.partNumber &&
  //   partData.name &&
  //   partData.department
  // );
}

/**
 * Extract sync data from part for stock transaction creation
 */
export function extractPartSyncData(
  part: Partial<Part>,
  userId: string,
  userName: string
): PartStockSyncData | null {
  if (!part.id || !part.partNumber || !part.name || !part.department) {
    return null;
  }

  return {
    partId: part.id,
    partNumber: part.partNumber,
    partName: part.name,
    sku: part.sku || '',
    materialCode: part.materialCode || '',
    department: part.department,
    quantity: part.quantity || 0,
    unitPrice: part.unitPrice || 0,
    supplier: part.supplier || '',
    location: part.location,
    purchaseOrderNumber: part.purchaseOrderNumber,
    vendorName: part.vendorName,
    vendorContact: part.vendorContact,
    description: part.description,
    createdBy: userId,
    createdByName: userName
  };
}
