import { createLogEntryServer } from '@/lib/log-tracking';

/**
 * Auth and authorization events into the existing audit trail.
 *
 * A thin wrapper over `createLogEntryServer` (the same writer the 35 entity-change call sites use) —
 * there is deliberately no second audit collection. Everything lands in `logtrackings` under
 * `module: 'auth'`, which is the only module the TTL index in `models/LogTracking.ts` expires.
 *
 * ⚠️ NEVER pass a password or a token in `reason`. These rows are readable by every department admin
 * for their own department.
 */

export type AuthAuditAction =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'access_denied';

/** Request headers carry the real client address; `request.ip` is the proxy hop behind Docker/nginx. */
function clientMeta(request?: Request) {
  if (!request) return {};
  const h = request.headers;
  const fwd = h.get('x-forwarded-for');
  return {
    ipAddress:
      h.get('x-real-ip') || (fwd ? fwd.split(',')[0]!.trim() : '') || undefined,
    userAgent: h.get('user-agent') || undefined,
  };
}

/**
 * Records one auth event. NEVER throws and never rejects: an audit write must not be able to fail the
 * request it describes — a login that works must not start failing because Mongo hiccuped.
 */
export async function recordAuthEvent(input: {
  action: AuthAuditAction;
  /** The address used. On a failure this is the ATTEMPTED email, which may not be a real account —
   *  that is the point: it is what makes a brute-force pattern readable. */
  email: string;
  /** Absent on a failed login against a non-existent account. */
  userId?: string;
  userName?: string;
  department?: string;
  accessLevel?: string;
  /** Short, non-sensitive: 'invalid password', 'no such user', 'cross-department write'. */
  reason?: string;
  request?: Request;
}): Promise<void> {
  const {
    action,
    email,
    userId,
    userName,
    department,
    accessLevel,
    reason,
    request,
  } = input;

  const description: Record<AuthAuditAction, string> = {
    login_success: `${email} signed in`,
    login_failed: `Failed sign-in attempt for ${email}${reason ? ` (${reason})` : ''}`,
    logout: `${email} signed out`,
    access_denied: `${email} was denied access${reason ? ` (${reason})` : ''}`,
  };

  try {
    await createLogEntryServer(
      {
        module: 'auth',
        // No entity is involved, so the account being acted on IS the subject. Keeps the row
        // filterable by the same `entityId` index the entity modules use.
        entityId: userId || email,
        entityName: email,
        action,
        actionDescription: description[action],
        // `reason` belongs on logData, not the metadata argument — `createLogEntryServer` reads it
        // from `logData.reason` (lib/log-tracking.ts:158) and the metadata arg only carries
        // ipAddress/userAgent/sessionId.
        ...(reason ? { reason } : {}),
      },
      {
        id: userId || 'unknown',
        name: userName || email,
        email,
        // Department drives the read hierarchy. Without one (a failed login against an unknown
        // account) the row is visible to super admins only, which is the safe default.
        department: department || 'unknown',
        accessLevel: accessLevel || 'normal_user',
      },
      clientMeta(request)
    );
  } catch (error) {
    // Swallowed on purpose. Log it so a broken audit path is visible in the server log rather than
    // silently losing events.
    console.error('[audit] failed to record auth event', action, error);
  }
}
