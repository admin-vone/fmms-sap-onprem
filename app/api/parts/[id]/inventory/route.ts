import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import mongoose from 'mongoose';
import Part from '@/models/Part';
import InventoryHistory from '@/models/InventoryHistory';
import { applyInventoryChange } from '@/lib/inventory-db';
import { HISTORY_TRANSACTION_TYPES } from '@/lib/constants/stock';

/**
 * POST /api/parts/[id]/inventory
 * Update a single part's inventory quantity with an audit trail, atomically.
 * Standalone endpoint: it enforces its own per-part department authorization.
 * (The transaction-approval flow applies inventory via lib/inventory-db directly,
 * inside its own transaction, and authorizes at the transaction level instead.)
 */
export const POST = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {

    const { id: partId } = await context.params;
    const body = await request.json();

    const {
      quantityChange,
      transactionType,
      transactionId,
      transactionNumber,
      reason,
      location,
      notes,
      cost
    } = body;

    // Validate required fields
    if (typeof quantityChange !== 'number' || isNaN(quantityChange)) {
      return NextResponse.json(
        { success: false, message: 'Invalid quantity change - must be a number' },
        { status: 400 }
      );
    }

    if (!reason || reason.trim() === '') {
      return NextResponse.json(
        { success: false, message: 'Reason is required for inventory changes' },
        { status: 400 }
      );
    }

    if (transactionType && !(HISTORY_TRANSACTION_TYPES as readonly string[]).includes(transactionType)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction type' },
        { status: 400 }
      );
    }


    // Moving stock is an administrative act. This file consulted `accessLevel` nowhere, so any
    // authenticated member of the part's department could adjust its quantity — `canAccess` below
    // checks WHICH department, never WHETHER the caller may move stock at all.
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'You do not have permission to adjust inventory' },
        { status: 403 }
      );
    }

    // Per-part department authorization (this standalone endpoint's own guard).
    const existingPart = await Part.findById(partId).lean() as any;
    if (!existingPart) {
      return NextResponse.json(
        { success: false, message: 'Part not found' },
        { status: 404 }
      );
    }
    if (!canAccess(existingPart.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied to this part' },
        { status: 403 }
      );
    }

    // Apply the quantity change and write the history row in one transaction.
    const session = await mongoose.startSession();
    let applied;
    try {
      await session.withTransaction(async () => {
        applied = await applyInventoryChange({
          partId,
          quantityChange,
          reason: reason.trim(),
          transactionType: transactionType || undefined,
          transactionId: transactionId || undefined,
          transactionNumber: transactionNumber || undefined,
          location,
          notes: notes ? notes.trim() : undefined,
          cost,
        }, { id: user.id, name: user.name }, session);
      });
    } finally {
      await session.endSession();
    }

    const updatedPart = await Part.findById(partId).lean() as any;

    return NextResponse.json({
      success: true,
      data: {
        id: updatedPart._id.toString(),
        partNumber: updatedPart.partNumber,
        name: updatedPart.name,
        quantity: updatedPart.quantity,
        stockStatus: updatedPart.stockStatus,
        totalValue: updatedPart.totalValue,
        updatedAt: updatedPart.updatedAt
      },
      message: `Inventory updated successfully. New quantity: ${updatedPart.quantity}`
    }, { status: 200 });

  }
});

/**
 * GET /api/parts/[id]/inventory/history
 * Get inventory change history for a specific part
 */
export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {

    const { id: partId } = await context.params;
    const { searchParams } = new URL(request.url);

    // Pagination parameters
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;


    // Check if part exists and user has access
    const part = await Part.findById(partId).lean() as any;
    if (!part) {
      return NextResponse.json(
        { success: false, message: 'Part not found' },
        { status: 404 }
      );
    }

    // Department-based access control
    if (!canAccess(part.department)) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Access denied to this part history' },
        { status: 403 }
      );
    }

    // Fetch inventory history with pagination
    const [history, totalCount] = await Promise.all([
      InventoryHistory
        .find({ partId })
        .sort({ performedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      InventoryHistory.countDocuments({ partId })
    ]);

    // Format response
    const formattedHistory = (history as any[]).map(record => ({
      id: record._id.toString(),
      changeType: record.changeType,
      transactionType: record.transactionType,
      transactionId: record.transactionId,
      transactionNumber: record.transactionNumber,
      previousQuantity: record.previousQuantity,
      quantityChange: record.quantityChange,
      newQuantity: record.newQuantity,
      reason: record.reason,
      location: record.location,
      performedBy: record.performedByName,
      performedAt: record.performedAt,
      notes: record.notes,
      cost: record.cost
    }));

    const response = {
      success: true,
      data: {
        part: {
          id: part._id.toString(),
          partNumber: part.partNumber,
          name: part.name,
          currentQuantity: part.quantity
        },
        history: formattedHistory,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalCount / limit),
          totalCount,
          hasNext: page < Math.ceil(totalCount / limit),
          hasPrevious: page > 1,
          limit
        }
      },
      message: `Found ${totalCount} inventory history record${totalCount === 1 ? '' : 's'}`
    };

    return NextResponse.json(response, { status: 200 });

  }
});
