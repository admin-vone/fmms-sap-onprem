import { NextRequest, NextResponse } from 'next/server'
import { getUserContext, canAccessDepartment, getDepartmentFilter, type UserContext } from '@/lib/auth-helpers'
import connectDB from '@/lib/mongodb'
import { isTrialLocked, TRIAL_ENDED_MESSAGE } from '@/lib/trial'

/**
 * Methods the trial lock refuses. Reads are deliberately NOT here.
 *
 * Gating reads was considered and rejected on measurement: the Dashboard — the one page that stays
 * open once the trial ends — is fed by `/api/tickets`, `/api/assets`, `/api/employees` and
 * `/api/maintenance` (see `hooks/use-dashboard.ts`), the very endpoints the locked pages use. No
 * path allowlist separates "dashboard data" from "parts data", so gating reads either breaks the
 * Dashboard or achieves nothing. Blocking writes needs no allowlist and is the commercially
 * meaningful half: an expired trial can be looked at, not worked in.
 */
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * The route preamble, written ONCE.
 *
 * Today all 111 routes copy-paste the same block: fetch the user, 401 if absent, connectDB(),
 * wrap in try/catch, hand-roll a 500. That duplication is why the 12 Jul security hole existed in
 * 25 of them at once (an `if (!user) {}` that returned nothing), and why the department rule has
 * drifted into 8 syntactic variants across 210 sites.
 *
 * Usage — the handler only runs for an authenticated user:
 *
 *   export const GET = withAuth(async ({ user, request, scope }) => {
 *     const query = scope({})                       // department-scoped for non-super-admins
 *     const parts = await Part.find(query)
 *     return NextResponse.json({ success: true, data: parts, message: 'OK' })
 *   })
 *
 * For dynamic routes, the Next 15 context (with its `params` Promise) is passed straight through:
 *
 *   export const GET = withAuth(async ({ user, context }) => {
 *     const { id } = await context.params
 *   })
 */

export interface AuthedHandlerArgs<C = unknown> {
  request: NextRequest
  user: UserContext
  context: C
  /**
   * Department-scope a Mongo filter: a no-op for super_admin, `{ [field]: department }` for everyone
   * else. `field` defaults to `department`; a few collections name the column `departmentName`
   * (calendar, dashboard), which is why it is a parameter rather than a hardcoded key.
   */
  scope: <T extends Record<string, unknown>>(filter: T, field?: string) => T & Record<string, unknown>
  /**
   * Department-scope the query string of a route that PROXIES to Express.
   *
   * `scope()` builds a Mongo filter and is therefore useless to the ~52 proxy routes, which never
   * touch a model — they forward a query string. Those routes must force the department param, not
   * default it: `if (!params.has('department')) params.set(...)` leaves `?department=Other` intact,
   * which is how a Production normal_user could read Maintenance employee records.
   */
  scopeParams: (params: URLSearchParams) => URLSearchParams
  /**
   * True if this user may touch rows belonging to `targetDepartment`.
   * `undefined` is accepted (several call sites reach through optional chaining) and is denied for
   * everyone except a super_admin — matching the `x.department !== user.department` it replaces.
   */
  canAccess: (targetDepartment: string | undefined) => boolean
}

export function withAuth<C = unknown>(
  handler: (args: AuthedHandlerArgs<C>) => Promise<NextResponse>,
  options: { connect?: boolean } = {},
) {
  const { connect = true } = options

  return async (request: NextRequest, context: C): Promise<NextResponse> => {
    try {
      const user = await getUserContext(request)
      if (!user) {
        return NextResponse.json(
          { success: false, message: 'Authentication required' },
          { status: 401 },
        )
      }

      // Trial lock, after authentication so the bypass is keyed on a VERIFIED identity rather than
      // anything the caller supplied. Placed before connectDB so a locked write costs no DB work.
      if (MUTATING_METHODS.has(request.method) && (await isTrialLocked(user.email))) {
        return NextResponse.json(
          { success: false, message: TRIAL_ENDED_MESSAGE },
          { status: 403 },
        )
      }

      if (connect) {
        await connectDB()
      }

      const departments = getDepartmentFilter(user)
      const scope = <T extends Record<string, unknown>>(filter: T, field = 'department') =>
        departments.length === 0 ? filter : { ...filter, [field]: departments[0] }

      const scopeParams = (params: URLSearchParams) => {
        // Empty filter = super_admin = may ask for any department (or all of them).
        if (departments.length === 0) return params
        params.set('department', departments[0]!)
        return params
      }

      return await handler({
        request,
        user,
        context,
        scope,
        scopeParams,
        canAccess: (target: string | undefined) => canAccessDepartment(user, target as string),
      })
    } catch (error: any) {
      // Mongoose error mapping, written ONCE.
      //
      // Every route used to hand-roll this in its own catch (10 mapped ValidationError -> 400,
      // 7 mapped duplicate-key -> 409). Now that withAuth owns the try/catch, that mapping has to
      // live here or a validation failure would surface as a 500 — which is exactly what happened
      // the first time this was migrated. The `details` array is load-bearing: lib/api.ts unwraps
      // it so the UI can show WHY a save was rejected instead of "HTTP error! status: 400".
      if (error?.name === 'ValidationError') {
        const details = Object.values(error.errors || {}).map((e: any) => e.message)
        return NextResponse.json(
          {
            success: false,
            message: `Validation failed: ${details.join(', ')}`,
            error: 'VALIDATION_ERROR',
            details,
          },
          { status: 400 },
        )
      }

      if (error?.code === 11000) {
        const fields = Object.keys(error.keyPattern || error.keyValue || {})
        return NextResponse.json(
          {
            success: false,
            message: fields.length ? `${fields.join(', ')} already exists` : 'Duplicate value',
            error: 'DUPLICATE_ERROR',
          },
          { status: 409 },
        )
      }

      console.error(`Unhandled error in ${request.method} ${request.nextUrl.pathname}:`, error)
      return NextResponse.json(
        { success: false, message: 'Internal server error' },
        { status: 500 },
      )
    }
  }
}
