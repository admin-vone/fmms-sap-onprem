import { NextResponse } from 'next/server';
import { escapeRegex } from '@/lib/escape-regex';
import { withAuth } from '@/lib/http/with-auth';
import {
  CHECKLIST_MAX_TEXT,
  CHECKLIST_MODULES,
  isChecklistModule,
} from '@/lib/constants/checklists';
import Checklist from '@/models/Checklist';

/**
 * ponytail: a department's library is tens of lines, so the whole list ships in one response and the
 * picker filters it in the browser. Upgrade path if a department ever passes this: page the library
 * screen and give the picker a server-side `?search=`, which this route already accepts.
 */
const MAX_ROWS = 500;

/** Upper bound on one harvest. A maintenance schedule sends its whole checklist; a safety schedule
 *  sends every item across every category. Real ones are tens of lines. */
const MAX_ITEMS_PER_REQUEST = 200;

export const GET = withAuth(async ({ request, user, scope }) => {
  const { searchParams } = new URL(request.url);
  const moduleParam = searchParams.get('module') || '';
  const department = searchParams.get('department') || '';
  const search = searchParams.get('search') || '';

  if (moduleParam && !isChecklistModule(moduleParam)) {
    return NextResponse.json(
      { success: false, message: `module must be one of: ${CHECKLIST_MODULES.join(', ')}` },
      { status: 400 },
    );
  }

  // scope() is a no-op for a super_admin and pins everyone else to their own department, so the
  // explicit ?department= below can only NARROW a super admin's view — it can never widen anyone's.
  const query: Record<string, unknown> = scope(moduleParam ? { module: moduleParam } : {});
  if (user.accessLevel === 'super_admin' && department) {
    query.department = department;
  }
  if (search) {
    query.text = { $regex: escapeRegex(search), $options: 'i' };
  }

  // No .lean() — it silently defeats the model's toJSON transform, which is what maps _id to id.
  // That exact combination produced the notice-board id bug (HANDOFF.md §8).
  const items = await Checklist.find(query).sort({ text: 1 }).limit(MAX_ROWS);

  return NextResponse.json({
    success: true,
    data: {
      checklists: items.map((item: any) => item.toJSON()),
      total: items.length,
      // Never truncate silently: the library page says so when it is showing a capped list.
      capped: items.length === MAX_ROWS,
    },
    message: 'Checklist library retrieved successfully',
  });
});

/**
 * Add lines to the library. Called two ways, deliberately with the same handler:
 *  - the harvest, when a maintenance or safety schedule saves, with everything the user typed;
 *  - the library page's own "Add line" control.
 *
 * Any authenticated user may add — that cumulative build-up is the point of the module — but only
 * for a department they can actually reach, which is why this checks `canAccess` on the DEPARTMENT
 * IN THE BODY rather than trusting the caller's own. A super admin creating a schedule for ASRS
 * must write to ASRS's library, not their own.
 */
export const POST = withAuth(async ({ request, user, canAccess }) => {
  const body = await request.json();
  const moduleParam = String(body?.module ?? '');
  const department = String(body?.department ?? '').trim();
  const rawItems = body?.items;

  if (!isChecklistModule(moduleParam)) {
    return NextResponse.json(
      { success: false, message: `module must be one of: ${CHECKLIST_MODULES.join(', ')}` },
      { status: 400 },
    );
  }
  if (!department) {
    return NextResponse.json({ success: false, message: 'Department is required' }, { status: 400 });
  }
  if (!Array.isArray(rawItems)) {
    return NextResponse.json({ success: false, message: 'items must be an array of strings' }, { status: 400 });
  }
  if (!canAccess(department)) {
    return NextResponse.json(
      { success: false, message: 'You cannot add checklist items for another department' },
      { status: 403 },
    );
  }

  // Cap the batch. The two forms send tens of lines; anything near this is a client bug or abuse,
  // and an uncapped array is one bulkWrite per element (measured: 5,000 items = 5,000 rows in 2.8s).
  if (rawItems.length > MAX_ITEMS_PER_REQUEST) {
    return NextResponse.json(
      { success: false, message: `Cannot add more than ${MAX_ITEMS_PER_REQUEST} checklist items at once` },
      { status: 400 },
    );
  }

  // Drop blanks and over-long lines, and dedupe WITHIN the request: two identical lines in one
  // payload would otherwise be two upserts against the same unique key inside one bulkWrite.
  //
  // Non-strings are REJECTED, not coerced. `String(raw)` turned {a:1} into the literal text
  // "[object Object]" and 42 into "42", both of which were stored as real library lines.
  const seen = new Set<string>();
  const texts: string[] = [];
  for (const raw of rawItems) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim();
    if (!text || text.length > CHECKLIST_MAX_TEXT) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    texts.push(text);
  }

  if (texts.length === 0) {
    return NextResponse.json({
      success: true,
      data: { added: 0 },
      message: 'No checklist items to add',
    });
  }

  // `module`, `department` and `key` are supplied by the filter, so an insert derives them from it —
  // repeating them in $setOnInsert would be a path conflict.
  const result = await Checklist.bulkWrite(
    texts.map((text) => ({
      updateOne: {
        filter: { department, module: moduleParam, key: text.toLowerCase() },
        update: { $setOnInsert: { text, createdBy: user.email || user.name || '' } },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  const added = result.upsertedCount ?? 0;

  return NextResponse.json({
    success: true,
    data: { added, submitted: texts.length },
    message: added > 0
      ? `${added} new checklist item${added === 1 ? '' : 's'} added to the library`
      : 'All of those checklist items were already in the library',
  });
});
