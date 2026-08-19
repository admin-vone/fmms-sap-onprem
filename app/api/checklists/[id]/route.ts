import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { withAuth } from '@/lib/http/with-auth';
import { CHECKLIST_MODULES, isChecklistModule } from '@/lib/constants/checklists';
import Checklist from '@/models/Checklist';

type Context = { params: Promise<{ id: string }> };

/**
 * Renaming and deleting are ADMIN-only, while adding is open to everyone (see the POST in
 * ../route.ts). The library is shared, so one person must not be able to delete lines their
 * colleagues' schedules are built from.
 */
function requireAdmin(accessLevel: string) {
  return accessLevel === 'super_admin' || accessLevel === 'department_admin';
}

const FORBIDDEN = NextResponse.json(
  { success: false, message: 'Only administrators can edit or delete library checklist items' },
  { status: 403 },
);

export const PUT = withAuth<Context>(async ({ request, user, context, canAccess }) => {
  if (!requireAdmin(user.accessLevel)) return FORBIDDEN;

  const { id } = await context.params;
  // Guard the cast: withAuth maps ValidationError and duplicate-key, but a CastError from a
  // non-ObjectId id would fall through to a 500.
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ success: false, message: 'Invalid checklist item id' }, { status: 400 });
  }

  const item = await Checklist.findById(id);
  if (!item) {
    return NextResponse.json({ success: false, message: 'Checklist item not found' }, { status: 404 });
  }
  if (!canAccess(item.department)) return FORBIDDEN;

  const body = await request.json();
  const text = String(body?.text ?? '').trim();
  if (!text) {
    return NextResponse.json({ success: false, message: 'Checklist text is required' }, { status: 400 });
  }

  // `module` is optional and MOVES the line between the maintenance and safety pools. Without it an
  // item created under the wrong module could only be deleted and retyped.
  const nextModule = body?.module === undefined ? item.module : String(body.module);
  if (!isChecklistModule(nextModule)) {
    return NextResponse.json(
      { success: false, message: `module must be one of: ${CHECKLIST_MODULES.join(', ')}` },
      { status: 400 },
    );
  }

  const key = text.toLowerCase();

  // Check the collision explicitly rather than leaning on the unique index alone.
  //
  // The index is the concurrency guard and it stays, but it is NOT guaranteed to exist at the moment
  // of this write: Mongoose builds it lazily on first model use, so a collection created (or
  // dropped) after the process started has no index until a restart. Measured — after a harness
  // reseed this route returned 200 and created a duplicate. The harvest path is unaffected because
  // it dedupes through its upsert FILTER, not through the index; only this rename relied on it.
  const clash = await Checklist.findOne({
    department: item.department,
    module: nextModule,
    key,
    _id: { $ne: item._id },
  });
  if (clash) {
    return NextResponse.json(
      { success: false, message: 'That checklist item already exists in this library', error: 'DUPLICATE_ERROR' },
      { status: 409 },
    );
  }

  item.text = text;
  item.key = key;
  item.module = nextModule;
  // Belt and braces: if the index DOES exist, a concurrent rename still trips 11000, which withAuth
  // maps to 409 — the same answer the check above gives.
  await item.save();

  return NextResponse.json({
    success: true,
    data: item.toJSON(),
    message: 'Checklist item updated successfully',
  });
});

export const DELETE = withAuth<Context>(async ({ user, context, canAccess }) => {
  if (!requireAdmin(user.accessLevel)) return FORBIDDEN;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ success: false, message: 'Invalid checklist item id' }, { status: 400 });
  }

  const item = await Checklist.findById(id);
  if (!item) {
    return NextResponse.json({ success: false, message: 'Checklist item not found' }, { status: 404 });
  }
  if (!canAccess(item.department)) return FORBIDDEN;

  await item.deleteOne();

  // Removing a line from the library never touches schedules that already used it — the text was
  // copied into the schedule when it was picked, not referenced.
  return NextResponse.json({
    success: true,
    data: { id },
    message: 'Checklist item removed from the library',
  });
});
