/**
 * Inbound rate limiting for the SAP sync endpoint — SERVER ONLY.
 *
 * ⚠️ This is a DELIBERATE, NARROW exception to the repo's "rate limiting lives at nginx only" rule
 * (PLAYBOOK §5). The justification: nginx can throttle a path, but it cannot tell WHICH
 * authenticated user triggered an expensive outbound sync against TYJ's SAP sandbox — and that is
 * exactly the thing that needs limiting. It applies to one endpoint, nothing else.
 *
 * An nginx `location = /api/sap/stock/sync` with a tighter zone is still recommended alongside this,
 * for defence in depth.
 */

import 'server-only'

interface Bucket {
  timestamps: number[]
}

/**
 * Budgets, tunable without a rebuild.
 *
 * Sized against what a refresh actually costs TYJ's SAP: for the POC scope that is three small
 * OData reads. The earlier defaults (1 per 30s per user, 20 per HOUR globally) were far tighter
 * than that cost justifies — a handful of people clicking Refresh during a demo could exhaust the
 * shared hourly budget in minutes and lock refresh out for everyone, which looks like a fault.
 *
 * The real protection against hammering SAP is elsewhere and unchanged: the in-flight dedupe
 * (N concurrent refreshes collapse into ONE sync), the outbound concurrency cap and spacing, and
 * the circuit breaker. This limiter is the outermost, cheapest layer.
 */
function readLimit(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    console.error(`[sap] ${name} must be an integer between ${min} and ${max}; got "${raw}". Using ${fallback}.`)
    return fallback
  }
  return parsed
}

const PER_USER_WINDOW_MS = readLimit('SAP_SYNC_MIN_INTERVAL_SECONDS', 10, 1, 3600) * 1000
const PER_USER_LIMIT = 1
const GLOBAL_WINDOW_MS = 60 * 60 * 1000
const GLOBAL_LIMIT = readLimit('SAP_SYNC_MAX_PER_HOUR', 200, 1, 10_000)
/** Stop the map growing without bound on a long-running server. */
const MAX_TRACKED_USERS = 500

const perUser = new Map<string, Bucket>()
const globalBucket: Bucket = { timestamps: [] }

function prune(bucket: Bucket, windowMs: number, now: number): void {
  const cutoff = now - windowMs
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff)
}

export interface RateLimitResult {
  allowed: boolean
  /** Seconds until the caller may retry — for the Retry-After header. */
  retryAfterSeconds: number
  reason?: 'user' | 'global'
}

/**
 * Consume one sync token for `userId`. Call once per request, and only after authorization has
 * passed — an unauthorized caller should not be able to exhaust a legitimate user's budget.
 */
export function consumeSyncToken(userId: string): RateLimitResult {
  const now = Date.now()

  prune(globalBucket, GLOBAL_WINDOW_MS, now)
  if (globalBucket.timestamps.length >= GLOBAL_LIMIT) {
    const oldest = globalBucket.timestamps[0] ?? now
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + GLOBAL_WINDOW_MS - now) / 1000)),
      reason: 'global',
    }
  }

  let bucket = perUser.get(userId)
  if (!bucket) {
    if (perUser.size >= MAX_TRACKED_USERS) {
      // Evict the least recently active tracked user rather than grow forever.
      let oldestKey: string | null = null
      let oldestTime = Infinity
      for (const [key, value] of perUser) {
        const last = value.timestamps[value.timestamps.length - 1] ?? 0
        if (last < oldestTime) {
          oldestTime = last
          oldestKey = key
        }
      }
      if (oldestKey) perUser.delete(oldestKey)
    }
    bucket = { timestamps: [] }
    perUser.set(userId, bucket)
  }

  prune(bucket, PER_USER_WINDOW_MS, now)
  if (bucket.timestamps.length >= PER_USER_LIMIT) {
    const oldest = bucket.timestamps[0] ?? now
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + PER_USER_WINDOW_MS - now) / 1000)),
      reason: 'user',
    }
  }

  bucket.timestamps.push(now)
  globalBucket.timestamps.push(now)
  return { allowed: true, retryAfterSeconds: 0 }
}

/** Test-only reset. Never call from request handling. */
export function resetSyncRateLimit(): void {
  perUser.clear()
  globalBucket.timestamps = []
}
