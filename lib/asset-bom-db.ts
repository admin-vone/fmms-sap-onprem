/**
 * Direct-database asset-BOM ↔ parts synchronization.
 *
 * Replaces the browser-orchestrated `lib/asset-part-sync.ts` loop (per-item HTTP
 * calls after the asset had already committed — no atomicity, no recovery, and the
 * creation flow always passed assetId 'unknown'). All functions here take a caller
 * session so an entire sync commits or rolls back as one Mongo transaction; the
 * asset routes orchestrate (Express still owns the asset write itself).
 *
 * Auto-create behavior is deliberately IDENTICAL to the old sync (owner decision,
 * 11 Jul 2026): an unknown BOM part number creates an inventory part with quantity 0
 * and fabricated `MAT-`/`SKU-` codes. Those codes are already flagged for cleanup at
 * SAP onboarding — do not "improve" this here without an owner decision.
 */

import mongoose, { type ClientSession } from 'mongoose'
import Part from '@/models/Part'

// Assets are owned by the Express tier (no mongoose model here); the mirror-direction
// helpers below touch ONLY the denormalized `partsBOM` array via the mongoose
// connection's native handle, so sessions from this connection apply.
function assetsCollection() {
  const db = mongoose.connection.db
  if (!db) throw new Error('Mongo connection not ready')
  return db.collection('assets')
}

export interface BOMItemInput {
  partName: string
  partNumber: string
  quantity: number
  unitCost?: number
  supplier?: string
}

export interface BOMSyncResult {
  syncedItems: number
  createdParts: string[]
  linkedParts: string[]
  unlinkedParts: string[]
  skippedItems: string[]
}

interface AssetRef {
  assetId: string
  assetName: string
  department: string
}

/**
 * Make the parts inventory reflect an asset's BOM, atomically.
 * - BOM item matches an existing part (by globally-unique partNumber): upsert this
 *   asset's entry in the part's `linkedAssets` (targeted $set — never a full-object
 *   update, which once raced the edit flow into dropping fields).
 * - BOM item is unknown: auto-create the part (same defaults as the old sync).
 * - Part linked to this asset but no longer in the BOM: remove the stale link.
 * Throws on any failure so the caller's transaction rolls back.
 */
export async function syncBOMToParts(
  asset: AssetRef,
  bomItems: BOMItemInput[],
  session: ClientSession,
): Promise<BOMSyncResult> {
  const result: BOMSyncResult = {
    syncedItems: 0,
    createdParts: [],
    linkedParts: [],
    unlinkedParts: [],
    skippedItems: [],
  }

  const keptPartNumbers: string[] = []

  for (const item of bomItems || []) {
    if (!item.partNumber || !item.partName) {
      result.skippedItems.push(item.partNumber || item.partName || '(missing part number and name)')
      continue
    }
    keptPartNumbers.push(item.partNumber)

    const existing = await Part.findOne({ partNumber: item.partNumber }).session(session)

    if (existing) {
      // Positional-$ update of the matching link's fields — never replace the whole
      // array element (spreading a Mongoose subdocument copies internal document
      // machinery, not the schema fields).
      const updated = await Part.updateOne(
        { _id: existing._id, 'linkedAssets.assetId': asset.assetId },
        {
          $set: {
            'linkedAssets.$.assetName': asset.assetName,
            'linkedAssets.$.assetDepartment': asset.department,
            'linkedAssets.$.quantityInAsset': item.quantity,
          },
        },
        { session },
      )
      if (updated.matchedCount === 0) {
        await Part.updateOne(
          { _id: existing._id },
          {
            $push: {
              linkedAssets: {
                assetId: asset.assetId,
                assetName: asset.assetName,
                assetDepartment: asset.department,
                quantityInAsset: item.quantity,
              },
            },
          },
          { session },
        )
      }
      result.linkedParts.push(item.partNumber)
      result.syncedItems++
    } else {
      // Same defaults as the old createPartFromBOM (see header note on MAT-/SKU-).
      await Part.create([{
        partNumber: item.partNumber,
        name: item.partName,
        sku: `SKU-${item.partNumber}`,
        materialCode: `MAT-${item.partNumber}`,
        description: `Auto-created from asset ${asset.assetName} BOM`,
        category: 'General',
        department: asset.department,
        linkedAssets: [{
          assetId: asset.assetId,
          assetName: asset.assetName,
          assetDepartment: asset.department,
          quantityInAsset: item.quantity,
        }],
        quantity: 0,
        minStockLevel: Math.max(1, Math.floor(item.quantity * 0.2)),
        unitPrice: item.unitCost || 0,
        supplier: item.supplier || 'Unknown',
        location: 'Warehouse',
        isStockItem: true,
        isCritical: false,
        status: 'active',
      }], { session })
      result.createdParts.push(item.partNumber)
      result.syncedItems++
    }
  }

  // Remove this asset's link from parts no longer in the BOM (removals were never
  // synced before — divergence class N5).
  const stale = await Part.find({
    'linkedAssets.assetId': asset.assetId,
    partNumber: { $nin: keptPartNumbers },
  }).session(session)

  if (stale.length > 0) {
    await Part.updateMany(
      { 'linkedAssets.assetId': asset.assetId, partNumber: { $nin: keptPartNumbers } },
      { $pull: { linkedAssets: { assetId: asset.assetId } } },
      { session },
    )
    result.unlinkedParts.push(...stale.map(p => p.partNumber as string))
  }

  return result
}

/**
 * Remove an asset's link from every part (asset deletion cleanup — previously
 * nothing did this, leaving dangling linkedAssets forever).
 */
export async function removeAllBOMLinks(
  assetId: string,
  session?: ClientSession,
): Promise<number> {
  const res = await Part.updateMany(
    { 'linkedAssets.assetId': assetId },
    { $pull: { linkedAssets: { assetId } } },
    session ? { session } : {},
  )
  return res.modifiedCount
}

export interface PartLinkInput {
  assetId: string
  assetName?: string
  quantityInAsset?: number
}

export interface PartMirrorSyncResult {
  syncedItems: number
  skippedItems: string[]
}

/**
 * Mirror a part's `linkedAssets` into each asset's denormalized `partsBOM` array
 * (the parts→assets direction). Missing or invalid assets are SKIPPED, not fatal —
 * a stale link must not block saving the part; the Sync button repairs stragglers.
 */
export async function syncPartToAssetBOMs(
  part: { partId: string; partNumber: string; partName: string },
  links: PartLinkInput[],
  session?: ClientSession,
): Promise<PartMirrorSyncResult> {
  const assets = assetsCollection()
  const opts = session ? { session } : {}
  const result: PartMirrorSyncResult = { syncedItems: 0, skippedItems: [] }

  for (const link of links || []) {
    if (!link.assetId || !mongoose.Types.ObjectId.isValid(link.assetId)) {
      result.skippedItems.push(`${link.assetName || link.assetId || '(no asset id)'}: invalid asset id`)
      continue
    }
    const assetId = new mongoose.Types.ObjectId(link.assetId)
    const asset = await assets.findOne({ _id: assetId }, opts)
    if (!asset) {
      result.skippedItems.push(`${link.assetName || link.assetId}: asset not found`)
      continue
    }

    const bom: any[] = Array.isArray(asset.partsBOM) ? asset.partsBOM : []
    const idx = bom.findIndex(item => item && item.partNumber === part.partNumber)
    const entry = {
      id: idx >= 0 ? bom[idx].id : `bom_${part.partId}_${Date.now()}`,
      partName: part.partName,
      partNumber: part.partNumber,
      quantity: link.quantityInAsset ?? (idx >= 0 ? bom[idx].quantity : 1),
      unitCost: idx >= 0 ? (bom[idx].unitCost ?? 0) : 0,
      supplier: idx >= 0 ? (bom[idx].supplier ?? '') : '',
    }
    const updatedBOM = idx >= 0
      ? bom.map((item, i) => (i === idx ? { ...item, ...entry } : item))
      : [...bom, entry]

    await assets.updateOne({ _id: assetId }, { $set: { partsBOM: updatedBOM } }, opts)
    result.syncedItems++
  }

  return result
}

/**
 * Remove a deleted part from every asset's `partsBOM` (parts→assets deletion sync).
 * Matches by partNumber across ALL assets — not just the part's recorded links — so
 * it also heals BOM rows the old sync left behind.
 */
export async function removePartFromAssetBOMs(
  partNumber: string,
  session?: ClientSession,
): Promise<number> {
  const assets = assetsCollection()
  const res = await assets.updateMany(
    { 'partsBOM.partNumber': partNumber },
    { $pull: { partsBOM: { partNumber } } as any },
    session ? { session } : {},
  )
  return res.modifiedCount
}
