import { NextRequest, NextResponse } from "next/server"
import { withAuth } from '@/lib/http/with-auth';
import { connectToDatabase } from "@/lib/mongodb"
import { getUserContext } from "@/lib/auth-helpers"

/**
 * Per-user notification state: which derived alerts this user has read or dismissed.
 *
 * Alerts themselves are recomputed from live data on every request, so this document is the ONLY
 * place a user's interaction with them survives. Both arrays are keyed by the alert id built in
 * `critical-alerts/route.ts`.
 */
interface UserNotificationState {
  userId: string
  userEmail: string
  lastDismissedAt?: Date
  /** Alert ids the user has read. */
  readNotifications: string[]
  /** Alert ids the user has dismissed. Previously session-only Zustand state, so a dismissed row
   *  came straight back on reload — the Trash button made a promise it could not keep. */
  dismissedNotifications: string[]
  lastLoginAt: Date
  createdAt: Date
  updatedAt: Date
}

/** An id list that is de-duplicated and bounded. Both arrays are appended to on every interaction
 *  and nothing ever pruned them, so they grew without limit for the life of the account. */
function cleanIds(value: unknown, cap = 500): string[] {
  if (!Array.isArray(value)) return []
  const ids = value.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200)
  return [...new Set(ids)].slice(-cap)
}

export const GET = withAuth(async ({ request, user }) => {
  {

    const { db } = await connectToDatabase()

    const userState = await db.collection("userNotificationStates").findOne({
      userId: user.id
    })

    return NextResponse.json({
      success: true,
      data: userState || {
        userId: user.id,
        userEmail: user.email,
        readNotifications: [],
        dismissedNotifications: [],
        lastLoginAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      }
    })

  }
});

export const POST = withAuth(async ({ request, user }) => {
  {

    const body = await request.json()
    const { db } = await connectToDatabase()

    // Only these two fields are client-writable.
    //
    // This used to be `{ userId: user.id, userEmail: user.email, ...body, updatedAt }` — the spread
    // came AFTER the identity fields, so a caller could set `userId` in the request body and
    // overwrite whose state document this is. Same shape as the stock-transaction `...body` leak
    // (T1-1). Identity now comes from the token only and is written after everything else.
    const updateData: Record<string, unknown> = { updatedAt: new Date() }

    if ('readNotifications' in body) {
      updateData.readNotifications = cleanIds(body.readNotifications)
    }
    if ('dismissedNotifications' in body) {
      updateData.dismissedNotifications = cleanIds(body.dismissedNotifications)
    }
    if ('lastDismissedAt' in body) {
      const parsed = new Date(body.lastDismissedAt)
      if (!isNaN(parsed.getTime())) updateData.lastDismissedAt = parsed
    }

    updateData.userId = user.id
    updateData.userEmail = user.email

    await db.collection("userNotificationStates").updateOne(
      { userId: user.id },
      {
        $set: updateData,
        $setOnInsert: {
          createdAt: new Date()
        }
      },
      { upsert: true }
    )

    const saved = await db.collection("userNotificationStates").findOne({ userId: user.id })

    return NextResponse.json({
      success: true,
      data: saved
    })

  }
});
