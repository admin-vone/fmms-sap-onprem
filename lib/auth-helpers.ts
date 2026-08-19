import { NextRequest } from 'next/server'
import jwt from 'jsonwebtoken'
import connectDB from '@/lib/mongodb'
import Employee from '@/models/Employee'

export interface UserContext {
  id: string
  email: string
  department: string
  role: string // Authorization role (admin/manager/technician) 
  jobTitle?: string // Display job title (Senior Technician, etc.)
  name: string
  accessLevel: 'super_admin' | 'department_admin' | 'normal_user'
}

/**
 * Short-TTL cache of the employee lookup every authenticated request used to do.
 *
 * The lookup is not redundant — it is what revokes a DELETED employee, since tokens
 * live 7 days and carry `department`/`accessLevel` as claims. Caching for 30s keeps
 * that revocation (and any role/department change) bounded to one TTL while removing
 * the query from every request in a burst. Do not raise the TTL without accepting a
 * longer window where a removed or demoted user still passes authorization.
 */
const AUTH_CACHE_TTL_MS = 30_000
const AUTH_CACHE_MAX_ENTRIES = 5_000

type CachedUser = { context: UserContext | null; expiresAt: number }

const authCache = new Map<string, CachedUser>()

function getCachedUser(userId: string): CachedUser | undefined {
  const hit = authCache.get(userId)
  if (!hit) return undefined
  if (hit.expiresAt <= Date.now()) {
    authCache.delete(userId)
    return undefined
  }
  return hit
}

function setCachedUser(userId: string, context: UserContext | null): void {
  // Bounded: drop the oldest entry (Map preserves insertion order) instead of growing forever.
  if (authCache.size >= AUTH_CACHE_MAX_ENTRIES) {
    const oldest = authCache.keys().next().value
    if (oldest !== undefined) authCache.delete(oldest)
  }
  authCache.set(userId, { context, expiresAt: Date.now() + AUTH_CACHE_TTL_MS })
}

/** Drop a user's cached authorization immediately (use after changing their record). */
export function invalidateAuthCache(userId: string): void {
  authCache.delete(userId)
}

/**
 * Get user context from NextAuth session (DEPRECATED - use JWT instead)
 * Used for routes that rely on OAuth authentication
 */
export async function getUserFromSession(): Promise<UserContext | null> {
  // This function is deprecated - use getUserFromToken instead
  return null
}

/**
 * Get user context from JWT token
 * Used for routes that use custom JWT authentication
 */
export async function getUserFromToken(request: NextRequest): Promise<UserContext | null> {
  try {
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value

    if (!token) {
      return null
    }

    if (!process.env.JWT_SECRET) {
      return null
    }

    // Use the same JWT_SECRET validation as authMiddleware
    const JWT_SECRET = process.env.JWT_SECRET;
    if (JWT_SECRET.length < 32) {
      console.error('JWT_SECRET must be at least 32 characters long');
      return null;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as any

    const cached = getCachedUser(String(decoded.userId))
    if (cached) {
      return cached.context
    }

    await connectDB()

    const employee = await Employee.findById(decoded.userId).select('-password')

    if (!employee) {
      // Cache the negative result too — a deleted employee's token would otherwise
      // hit the DB on every request until it expires.
      setCachedUser(String(decoded.userId), null)
      return null
    }

    // A DEACTIVATED employee keeps a valid token for its full 7-day life, so checking only at login
    // would leave someone offboarded on day 1 with full access all week — the Deactivate button in
    // the UI would look like it did nothing. Checking here makes it bite within the 30s auth-cache
    // TTL. `on-leave` is deliberately still allowed (owner ruling): being on leave is not
    // offboarding, and locking out a supervisor mid-leave breaks approvals.
    if (employee.status === 'inactive') {
      setCachedUser(String(decoded.userId), null)
      return null
    }

    const userContext = {
      id: employee._id.toString(),
      email: employee.email,
      department: employee.department,
      role: decoded.role || employee.role, // Use JWT role (admin/manager/technician) for authorization
      jobTitle: decoded.jobTitle || employee.role, // Use jobTitle for display, fallback to employee.role
      name: employee.name,
      accessLevel: employee.accessLevel || 'normal_user'
    }
    setCachedUser(userContext.id, userContext)
    return userContext
  } catch (error) {
    console.error('❌ [AUTH-HELPERS] Error getting user from token:', error)
    return null
  }
}

/**
 * Get user context from either session or token
 * Tries both authentication methods
 */
export async function getUserContext(request?: NextRequest): Promise<UserContext | null> {
  // Try token first if request is provided (JWT from custom auth)
  if (request) {
    const userFromToken = await getUserFromToken(request)
    if (userFromToken) {
      return userFromToken
    }
  }

  return null
}

/**
 * Check if user has permission to access specific department data
 * Admins can access all departments, others only their own
 */
export function canAccessDepartment(user: UserContext, targetDepartment: string): boolean {
  // Super admins can access all departments
  if (user.accessLevel === 'super_admin') {
    return true
  }

  // Other users can only access their own department
  return user.department === targetDepartment
}

/**
 * Get departments filter for user
 * Returns array of departments the user can access
 */
export function getDepartmentFilter(user: UserContext): string[] {
  if (user.accessLevel === 'super_admin') {
    // Super admins can see all departments
    return []
  }

  // Other users can only see their own department
  return [user.department]
} 