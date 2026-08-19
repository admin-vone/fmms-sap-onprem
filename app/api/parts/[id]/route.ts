import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import Part from '@/models/Part';
import { ObjectId } from 'mongodb';
import mongoose from 'mongoose';
import { createLogEntryServer, generateFieldChanges, getActionDescription } from '@/lib/log-tracking';
import { syncPartToAssetBOMs, removePartFromAssetBOMs } from '@/lib/asset-bom-db';
import { applyInventoryChange } from '@/lib/inventory-db';

export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;
    

    // Validate ObjectId format
    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid part ID format' },
        { status: 400 }
      );
    }


    // Find the part
    const part = await Part.findById(id).lean() as any;

    if (!part) {
      return NextResponse.json(
        { success: false, message: 'Part not found' },
        { status: 404 }
      );
    }

    // Department access control
    if (!canAccess(part.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied to this department' },
        { status: 403 }
      );
    }

    // Transform the response to match frontend expectations
    const responseData = {
      id: part._id.toString(),
      partNumber: part.partNumber,
      name: part.name,
      sku: part.sku,
      materialCode: part.materialCode,
      description: part.description,
      category: part.category,
      department: part.department,
      // Image field
      imageSrc: part.imageSrc || '',
      // External references
      hyperlink: part.hyperlink || '',
      linkedAssets: part.linkedAssets || [],
      quantity: part.quantity,
      minStockLevel: part.minStockLevel,
      unitPrice: part.unitPrice,
      totalValue: part.totalValue,
      supplier: part.supplier,
      supplierCode: part.supplierCode,
      // New vendor and procurement fields
      purchaseOrderNumber: part.purchaseOrderNumber || '',
      vendorName: part.vendorName || '',
      vendorContact: part.vendorContact || '',
      location: part.location || '',
      place: part.place || '',
      alternativeLocations: part.alternativeLocations || [],
      totalConsumed: part.totalConsumed,
      averageMonthlyUsage: part.averageMonthlyUsage,
      status: part.status,
      isStockItem: part.isStockItem,
      isCritical: part.isCritical,
      stockStatus: part.stockStatus,
      departmentsServed: part.departmentsServed || [],
      createdAt: part.createdAt,
      updatedAt: part.updatedAt
    };

    return NextResponse.json({
      success: true,
      data: responseData
    }, { status: 200 });

  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;
    

    // Validate ObjectId format
    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid part ID format' },
        { status: 400 }
      );
    }

    const body = await request.json();


    // Find the existing part
    const existingPart = await Part.findById(id);

    if (!existingPart) {
      return NextResponse.json(
        { success: false, message: 'Part not found' },
        { status: 404 }
      );
    }

    // Department access control
    if (!canAccess(existingPart.department)) {
      return NextResponse.json(
        { success: false, message: 'You can only edit parts for your department' },
        { status: 403 }
      );
    }

    // Editing a part is an administrative act, exactly like deleting one — the DELETE in this file
    // has carried this gate all along and the PUT did not, even though `allowedFields` below lets a
    // caller rewrite `quantity`, `unitPrice`, `totalConsumed` and `averageMonthlyUsage`. `canAccess`
    // is not a substitute: it grants ANY member of the part's department, so a normal_user could
    // rewrite their own department's stock levels.
    //
    // Matches the UI, which already hides the whole Actions column from non-admins
    // (`hooks/use-parts-page.tsx:50` → `components/parts/parts-table.tsx:201`).
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'You do not have permission to edit parts' },
        { status: 403 }
      );
    }

    // A caller may not move a part into a department they cannot access.
    {
      if (body.department && !canAccess(body.department)) {
        return NextResponse.json(
          { success: false, message: 'You can only edit parts for your own department' },
          { status: 403 }
        );
      }
      // Pin the department to the caller's own — for NON-super-admins only.
      //
      // ⚠️ This line had no guard, so it ran for everyone. A super admin editing another
      // department's part silently reassigned it to their own: measured 2 Aug 2026 — GET returned
      // `Facility`, PUTting that identical payload straight back stored `ASRS`, because the caller
      // was an ASRS super admin. The part then vanished from Facility's list and looked deleted to
      // the people who own it. The comment already said "for non-super admins"; the code did not.
      //
      // A super admin keeps whatever `body.department` holds — `canAccess` above passed, so the move
      // is deliberate — and when the field is absent the allowlist below skips it
      // (`body[field] !== undefined`), leaving the stored value untouched.
      if (user.accessLevel !== 'super_admin') {
        body.department = user.department;
      }
    }

    // Check for duplicate part number or SKU (excluding current part)
    if (body.partNumber || body.sku) {
      const duplicateQuery: any = {
        _id: { $ne: id },
        $or: []
      };

      if (body.partNumber) {
        duplicateQuery.$or.push({ partNumber: body.partNumber });
      }
      if (body.sku) {
        duplicateQuery.$or.push({ sku: body.sku });
      }

      const duplicatePart = await Part.findOne(duplicateQuery);

      if (duplicatePart) {
        const duplicateField = duplicatePart.partNumber === body.partNumber ? 'Part Number' : 'SKU';
        return NextResponse.json(
          { success: false, message: `${duplicateField} already exists` },
          { status: 409 }
        );
      }
    }

    // Prepare update data
    const updateData: any = {};
    const allowedFields = [
      'partNumber', 'name', 'sku', 'materialCode', 'description', 'category', 
      'department', 'linkedAssets', 'quantity', 'minStockLevel', 'unitPrice',
      'supplier', 'supplierCode', 'purchaseOrderNumber', 'vendorName', 'vendorContact',
      'location', 'place', 'alternativeLocations', 'totalConsumed', 'averageMonthlyUsage', 
      'status', 'isStockItem', 'isCritical', 'departmentsServed', 'imageSrc', 'hyperlink'
    ];

    allowedFields.forEach(field => {
      if (body[field] !== undefined) {
        updateData[field] = body[field];
      }
    });


    // Store original quantity for stock sync comparison
    const originalQuantity = existingPart.quantity || 0;

    // Debug logging for quantity updates
    console.log('[PART UPDATE DEBUG] Request body keys:', Object.keys(body));
    console.log('[PART UPDATE DEBUG] Original quantity:', originalQuantity);
    console.log('[PART UPDATE DEBUG] New quantity from request:', body.quantity);

    // CRITICAL SAFEGUARD: Only preserve quantity for pure asset sync operations
    // A pure sync operation has exactly linkedAssets and maybe quantity, but no other part fields
    const isPureAssetSync = Object.keys(body).length <= 2 && 
                           body.linkedAssets && 
                           !body.name && !body.partNumber && !body.sku && 
                           !body.description && !body.category && !body.unitPrice;
    
    // Quantity is STOCK, and every stock movement owes the ledger a row. This route used to write
    // `parts.quantity` directly, so an edit through the part form moved stock with NO
    // `inventory_history` entry — the quantity and the ledger diverged with nothing in the audit
    // trail to explain it. The delta is applied below through the same `applyInventoryChange`
    // primitive the standalone inventory endpoint uses, which writes the history row.
    delete updateData.quantity;
    delete updateData.totalConsumed;
    delete updateData.averageMonthlyUsage;

    // A pure asset-BOM sync must never move stock — it only relinks. Preserved verbatim.
    const quantityRequested =
      !isPureAssetSync && body.quantity !== undefined ? Number(body.quantity) : undefined;
    const quantityDelta =
      quantityRequested === undefined || Number.isNaN(quantityRequested)
        ? 0
        : quantityRequested - originalQuantity;

    // Store original data for change tracking
    const originalData = existingPart.toObject();

    // Debug logging before database update
    console.log('[PART UPDATE DEBUG] Database update fields:', Object.keys(updateData));

    // Update the part — use explicit $set to bypass Mongoose strict-mode schema
    // path stripping (which causes 'place' to return undefined if the registered
    // model schema is from a different module that loaded first without the field)
    let updatedPart;
    if (quantityDelta !== 0) {
      // Field edit and stock movement commit together or not at all: a history row beside an
      // unchanged quantity, or a moved quantity with no row, are both worse than failing.
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await Part.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: false, strict: false, session }
          );
          await applyInventoryChange({
            partId: id,
            quantityChange: quantityDelta,
            reason: `Manual stock correction via part edit by ${user.name || user.email}`,
            changeType: 'correction',
          }, { id: user.id?.toString() || 'unknown', name: user.name || 'Unknown User' }, session);
        });
      } finally {
        await session.endSession();
      }
      updatedPart = await Part.findById(id);
    } else {
      updatedPart = await Part.findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: false, strict: false }
      );
    }

    // Debug logging after database update
    console.log('[PART UPDATE DEBUG] Updated part quantity after DB save:', updatedPart?.quantity);
    console.log('[PART UPDATE DEBUG] Updated part PLACE after DB save:', JSON.stringify(updatedPart?.place));
    console.log('[PART UPDATE DEBUG] updateData.place value sent:', JSON.stringify(updateData.place));

    if (!updatedPart) {
      return NextResponse.json(
        { success: false, message: 'Failed to update part' },
        { status: 500 }
      );
    }

    // Create log entry for part update
    try {
      const fieldsChanged = generateFieldChanges(originalData, updatedPart.toObject(), {
        partNumber: 'Part Number',
        name: 'Name',
        sku: 'SKU',
        materialCode: 'Material Code',
        description: 'Description',
        category: 'Category',
        department: 'Department',
        quantity: 'Quantity',
        minStockLevel: 'Min Stock Level',
        unitPrice: 'Unit Price',
        supplier: 'Supplier',
        supplierCode: 'Supplier Code',
        purchaseOrderNumber: 'Purchase Order',
        vendorName: 'Vendor Name',
        vendorContact: 'Vendor Contact',
        location: 'Location',
        place: 'Exact Location',
        status: 'Status',
        isStockItem: 'Stock Item',
        isCritical: 'Critical Item',
        imageSrc: 'Image'
      });

      if (fieldsChanged.length > 0) {
        const clientIP = request.headers.get('x-forwarded-for') || 
                        request.headers.get('x-real-ip') || 
                        'unknown';
        const userAgent = request.headers.get('user-agent') || 'unknown';

        await createLogEntryServer(
          {
            module: 'parts',
            entityId: updatedPart._id.toString(),
            entityName: updatedPart.name,
            action: 'update',
            actionDescription: getActionDescription('update', updatedPart.name, 'parts', fieldsChanged),
            fieldsChanged,
            metadata: {
              partNumber: updatedPart.partNumber,
              sku: updatedPart.sku,
              category: updatedPart.category,
              department: updatedPart.department,
              quantityChanged: originalQuantity !== updatedPart.quantity
            }
          },
          {
            id: user.id,
            name: user.name,
            email: user.email,
            department: user.department,
            accessLevel: user.accessLevel
          },
          {
            ipAddress: clientIP,
            userAgent: userAgent
          }
        );
      }
    } catch (logError) {
      console.error('Failed to create log entry for part update:', logError);
      // Don't fail the main operation if logging fails
    }

    // Transform the response to match frontend expectations
    const responseData = {
      id: updatedPart._id.toString(),
      partNumber: updatedPart.partNumber,
      name: updatedPart.name,
      sku: updatedPart.sku,
      materialCode: updatedPart.materialCode,
      description: updatedPart.description,
      category: updatedPart.category,
      department: updatedPart.department,
      // Image field
      imageSrc: updatedPart.imageSrc || '',
      // External references
      hyperlink: updatedPart.hyperlink || '',
      linkedAssets: updatedPart.linkedAssets || [],
      quantity: updatedPart.quantity,
      minStockLevel: updatedPart.minStockLevel,
      unitPrice: updatedPart.unitPrice,
      totalValue: updatedPart.totalValue,
      supplier: updatedPart.supplier,
      supplierCode: updatedPart.supplierCode,
      // New vendor and procurement fields
      purchaseOrderNumber: updatedPart.purchaseOrderNumber || '',
      vendorName: updatedPart.vendorName || '',
      vendorContact: updatedPart.vendorContact || '',
      location: updatedPart.location || '',
      place: updatedPart.place || '',
      alternativeLocations: updatedPart.alternativeLocations || [],
      totalConsumed: updatedPart.totalConsumed,
      averageMonthlyUsage: updatedPart.averageMonthlyUsage,
      status: updatedPart.status,
      isStockItem: updatedPart.isStockItem,
      isCritical: updatedPart.isCritical,
      stockStatus: updatedPart.stockStatus,
      departmentsServed: updatedPart.departmentsServed || [],
      createdAt: updatedPart.createdAt,
      updatedAt: updatedPart.updatedAt
    };

    let stockSyncMessage = '';
    
    // CRITICAL FIX: Disable automatic stock transaction creation for direct part quantity edits
    // The issue was that when a user directly edits a part quantity from 6 to 2, the system:
    // 1. Updates the part quantity to 2 in the database (correct)
    // 2. Detects a quantity change and creates a "stock adjustment transaction" for +4
    // 3. The inventory service processes this transaction and adds 4 back to the part (2+4=6)
    // This resulted in the quantity reverting to the original value after refresh.
    //
    // SOLUTION: Stock transactions should only be created for actual physical stock movements
    // (receipts from suppliers, issues to assets, transfers between departments), NOT for
    // direct administrative quantity edits in the parts management interface.
    
    console.log('[PART UPDATE DEBUG] Stock transaction creation DISABLED for direct part edits');
    console.log('[PART UPDATE DEBUG] This prevents quantity double-accounting issues');
    
    // Note: If stock transaction creation is needed in the future for specific use cases,
    // it should be explicitly requested via a separate API endpoint or toggle, not automatic.

    // Mirror linked assets into their partsBOM arrays, server-side (replaces the
    // old browser-side per-asset sync). Non-fatal — repairable via the Sync button.
    let assetSyncMessage = '';
    if (body.linkedAssets !== undefined && Array.isArray(updatedPart.linkedAssets) && updatedPart.linkedAssets.length > 0) {
      try {
        const mirror = await syncPartToAssetBOMs(
          { partId: updatedPart._id.toString(), partNumber: updatedPart.partNumber, partName: updatedPart.name },
          updatedPart.linkedAssets,
        );
        if (mirror.skippedItems.length > 0) {
          assetSyncMessage = ` Linked-asset sync: ${mirror.syncedItems} updated, skipped: ${mirror.skippedItems.join('; ')}`;
        }
      } catch (mirrorError) {
        console.error('[PART API] Failed to mirror linked assets into BOMs:', mirrorError);
        assetSyncMessage = ' Note: linked-asset BOM sync failed — use the Sync button to retry';
      }
    }

    return NextResponse.json({
      success: true,
      data: responseData,
      message: `Part updated successfully${stockSyncMessage}${assetSyncMessage}`
    }, { status: 200 });

  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess}) => {
  {
    const { id } = await context.params;
    

    // Validate ObjectId format
    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid part ID format' },
        { status: 400 }
      );
    }


    // Find the part first to check permissions and get part data
    const partToDelete = await Part.findById(id);

    if (!partToDelete) {
      return NextResponse.json(
        { success: false, message: 'Part not found' },
        { status: 404 }
      );
    }

    // Department access control - only super admin and department admin can delete
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'You do not have permission to delete parts' },
        { status: 403 }
      );
    }

    // Non-super admin users can only delete parts from their department
    if (!canAccess(partToDelete.department)) {
      return NextResponse.json(
        { success: false, message: 'You can only delete parts from your department' },
        { status: 403 }
      );
    }

    // Delete the part
    const deletedPart = await Part.findByIdAndDelete(id);

    if (!deletedPart) {
      return NextResponse.json(
        { success: false, message: 'Failed to delete part' },
        { status: 500 }
      );
    }

    // Remove the deleted part from every asset's BOM (replaces the old browser-side
    // deletion sync; matches by partNumber across ALL assets so it also heals rows
    // the old sync missed). Non-fatal: stale BOM rows don't affect inventory.
    try {
      const cleaned = await removePartFromAssetBOMs(deletedPart.partNumber);
      if (cleaned > 0) {
        console.log(`[PART DELETE] Removed part ${deletedPart.partNumber} from ${cleaned} asset BOM(s)`);
      }
    } catch (cleanupError) {
      console.error('[PART DELETE] Failed to remove part from asset BOMs:', cleanupError);
    }

    // Create log entry for part deletion
    try {
      const clientIP = request.headers.get('x-forwarded-for') || 
                      request.headers.get('x-real-ip') || 
                      'unknown';
      const userAgent = request.headers.get('user-agent') || 'unknown';

      await createLogEntryServer(
        {
          module: 'parts',
          entityId: deletedPart._id.toString(),
          entityName: deletedPart.name,
          action: 'delete',
          actionDescription: getActionDescription('delete', deletedPart.name, 'parts'),
          metadata: {
            partNumber: deletedPart.partNumber,
            sku: deletedPart.sku,
            category: deletedPart.category,
            department: deletedPart.department,
            deletedQuantity: deletedPart.quantity,
            reason: 'Part permanently deleted'
          }
        },
        {
          id: user.id,
          name: user.name,
          email: user.email,
          department: user.department,
          accessLevel: user.accessLevel
        },
        {
          ipAddress: clientIP,
          userAgent: userAgent
        }
      );
    } catch (logError) {
      console.error('Failed to create log entry for part deletion:', logError);
      // Don't fail the main operation if logging fails
    }

    // Log successful deletion
    console.log(`Part deleted successfully: ${deletedPart.partNumber} (${deletedPart.name}) by user ${user.name}`);

    return NextResponse.json({
      success: true,
      message: 'Part deleted successfully'
    }, { status: 200 });

  }
});
