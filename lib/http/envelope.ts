import { NextResponse } from 'next/server'

/**
 * THE response envelope: `{ success, data, message }`.
 *
 * Four shapes exist across the 111 routes today, plus a handful of bare `{ error }` returns that
 * no client can parse uniformly. New code uses these helpers; old routes are migrated module by
 * module (docs/ARCHITECTURE_PLAN.md Phase 4). The shape below is the one the browser layer
 * (`lib/api.ts`) already expects, so migrating a route to it is behavior-preserving.
 */
export function ok<T>(data: T, message = 'Success', status = 200) {
  return NextResponse.json({ success: true, data, message }, { status })
}

/**
 * `details` carries the actionable reason (e.g. "No part with material code X in department Y").
 * `lib/api.ts` appends it to the thrown Error message, so it reaches the user's toast.
 */
export function fail(
  message: string,
  status = 500,
  extra?: { code?: string; details?: string[] },
) {
  return NextResponse.json({ success: false, message, ...extra }, { status })
}

/** The canonical 401. 132 of the 194 existing auth failures already use this exact string. */
export function unauthorized(message = 'Authentication required') {
  return fail(message, 401)
}

/** The canonical 403. */
export function forbidden(message: string) {
  return fail(message, 403)
}
