import { NextRequest, NextResponse } from 'next/server';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import Part from '@/models/Part';
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking';
import { syncPartToAssetBOMs } from '@/lib/asset-bom-db';
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { withAuth } from '@/lib/http/with-auth';


/**
 * Reference implementation for the withAuth migration (docs/ARCHITECTURE_PLAN.md Phase 5).
 * `withAuth` owns: auth -> 401, connectDB, try/catch -> 500. `scope()` owns the department rule,
 * so it has ONE definition instead of being hand-rolled per route.
 */
export const GET = withAuth(async ({ request, user, scope, canAccess }) => {
  {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 50);
    const search = searchParams.get('search') || '';
    const department = searchParams.get('department') || '';
    const category = searchParams.get('category') || '';
    const status = searchParams.get('status') || '';

    // Department-based access control: no-op for super_admin, own-department for everyone else.
    // A super_admin may additionally narrow by ?department=.
    let query: any = scope({});
    if (user.accessLevel === 'super_admin' && department) {
      query.department = department;
    }

    // Additional filters
    if (category) query.category = category;
    if (status) query.status = status;

    // Search functionality
    if (search) {
      query.$or = [
        { partNumber: { $regex: escapeRegex(search), $options: 'i' } },
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { sku: { $regex: escapeRegex(search), $options: 'i' } },
        { materialCode: { $regex: escapeRegex(search), $options: 'i' } },
        { supplier: { $regex: escapeRegex(search), $options: 'i' } },
        { location: { $regex: escapeRegex(search), $options: 'i' } },
        // Include new vendor fields in search
        { vendorName: { $regex: escapeRegex(search), $options: 'i' } },
        { purchaseOrderNumber: { $regex: escapeRegex(search), $options: 'i' } },
        { vendorContact: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }

    // Calculate skip for pagination
    const skip = (page - 1) * limit;

    // Execute query with pagination
    const [parts, total] = await Promise.all([
      Part.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Part.countDocuments(query)
    ]);

    // Transform parts to match frontend expectations
    const transformedParts = parts.map((part: any) => ({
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
      // Bound the per-row payload: the list shows at most 2 linked assets (+ a count). The full array
      // is served by GET /parts/[id]; edit/detail views fetch that so they never save back a truncated
      // array. Returning the whole (unbounded) array here is audit finding 3.2.
      linkedAssets: (part.linkedAssets || []).slice(0, 2),
      linkedAssetsCount: (part.linkedAssets || []).length,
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
    }));

    return NextResponse.json({
      success: true,
      data: {
        parts: transformedParts,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit),
          totalItems: total,
          itemsPerPage: limit
        }
      }
    }, { status: 200 });
  }
});

export const POST = withAuth(async ({ request, user, canAccess, scope }) => {
  {

    const body = await request.json();

    // Validate required fields
    const requiredFields = ['partNumber', 'name', 'sku', 'materialCode', 'category', 'department', 'supplier'];
    const missingFields = requiredFields.filter(field => !body[field]);
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { success: false, message: `Missing required fields: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }


    // Check for duplicate part number or SKU
    const existingPart = await Part.findOne({
      $or: [
        { partNumber: body.partNumber },
        { sku: body.sku }
      ]
    });

    if (existingPart) {
      const duplicateField = existingPart.partNumber === body.partNumber ? 'Part Number' : 'SKU';
      return NextResponse.json(
        { success: false, message: `${duplicateField} already exists` },
        { status: 409 }
      );
    }

    // Department access control
    if (!canAccess(body.department)) {
      return NextResponse.json(
        { success: false, message: 'You can only create parts for your department' },
        { status: 403 }
      );
    }


    // Prepare part data
    const quantityValue = Number(body.quantity) || 0;
    const partData = {
      partNumber: body.partNumber,
      name: body.name,
      sku: body.sku,
      materialCode: body.materialCode,
      description: body.description || '',
      category: body.category,
      department: body.department,
      linkedAssets: body.linkedAssets || [],
      quantity: quantityValue,
      minStockLevel: Number(body.minStockLevel) || 0,
      unitPrice: Number(body.unitPrice) || 0,
      supplier: body.supplier,
      supplierCode: body.supplierCode || '',
      // New vendor and procurement fields
      purchaseOrderNumber: body.purchaseOrderNumber || '',
      vendorName: body.vendorName || '',
      vendorContact: body.vendorContact || '',
      location: body.location || '',
      place: body.place || '',
      alternativeLocations: body.alternativeLocations || [],
      totalConsumed: Number(body.totalConsumed) || 0,
      averageMonthlyUsage: Number(body.averageMonthlyUsage) || 0,
      status: body.status || 'active',
      isStockItem: body.isStockItem !== undefined ? body.isStockItem : true,
      isCritical: body.isCritical || false,
      departmentsServed: body.departmentsServed || [body.department],
      // Image field
      imageSrc: body.imageSrc || '',
      // External references
      hyperlink: body.hyperlink || ''
    };


    // Create the part
    const newPart = new Part(partData);
    
    const savedPart = await newPart.save();
    

    // Create log entry for part creation
    try {
      const clientIP = request.headers.get('x-forwarded-for') || 
                      request.headers.get('x-real-ip') || 
                      'unknown';
      const userAgent = request.headers.get('user-agent') || 'unknown';

      await createLogEntryServer(
        {
          module: 'parts',
          entityId: savedPart._id.toString(),
          entityName: savedPart.name,
          action: 'create',
          actionDescription: getActionDescription('create', savedPart.name, 'parts'),
          metadata: {
            partNumber: savedPart.partNumber,
            sku: savedPart.sku,
            category: savedPart.category,
            department: savedPart.department,
            initialQuantity: savedPart.quantity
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
      console.error('Failed to create log entry for part creation:', logError);
      // Don't fail the main operation if logging fails
    }

    // Transform the response to match frontend expectations
    const responseData = {
      id: savedPart._id.toString(),
      partNumber: savedPart.partNumber,
      name: savedPart.name,
      sku: savedPart.sku,
      materialCode: savedPart.materialCode,
      description: savedPart.description,
      category: savedPart.category,
      department: savedPart.department,
      // Image field
      imageSrc: savedPart.imageSrc || '',
      // External references
      hyperlink: savedPart.hyperlink || '',
      linkedAssets: savedPart.linkedAssets,
      quantity: savedPart.quantity,
      minStockLevel: savedPart.minStockLevel,
      unitPrice: savedPart.unitPrice,
      totalValue: savedPart.totalValue,
      supplier: savedPart.supplier,
      supplierCode: savedPart.supplierCode,
      // New vendor and procurement fields
      purchaseOrderNumber: savedPart.purchaseOrderNumber,
      vendorName: savedPart.vendorName,
      vendorContact: savedPart.vendorContact,
      location: savedPart.location,
      place: savedPart.place,
      alternativeLocations: savedPart.alternativeLocations,
      totalConsumed: savedPart.totalConsumed,
      averageMonthlyUsage: savedPart.averageMonthlyUsage,
      status: savedPart.status,
      isStockItem: savedPart.isStockItem,
      isCritical: savedPart.isCritical,
      stockStatus: savedPart.stockStatus,
      departmentsServed: savedPart.departmentsServed,
      createdAt: savedPart.createdAt,
      updatedAt: savedPart.updatedAt
    };

    // Auto-creating an initial stock-receipt transaction here is deliberately disabled
    // (`shouldCreateStockTransaction` returns false — it doubled quantities), and the code that
    // did it called the app's own API over HTTP, which was removed (see lib/part-stock-sync.ts).
    // The part is created with its correct quantity already, so no sync message is appended.
    const stockSyncMessage = '';

    // Mirror linked assets into their partsBOM arrays, server-side (the browser
    // used to do this with per-asset HTTP calls after the fact). Non-fatal: the
    // part is the source of truth for links; a failed mirror is reported and
    // repairable via the Sync button.
    let assetSyncMessage = '';
    if (Array.isArray(savedPart.linkedAssets) && savedPart.linkedAssets.length > 0) {
      try {
        const mirror = await syncPartToAssetBOMs(
          { partId: savedPart._id.toString(), partNumber: savedPart.partNumber, partName: savedPart.name },
          savedPart.linkedAssets,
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
      message: `Part created successfully${stockSyncMessage}${assetSyncMessage}`
    }, { status: 201 });

  }
});