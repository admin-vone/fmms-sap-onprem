/**
 * SAP error taxonomy.
 *
 * Two audiences, deliberately separated:
 *   - `message`  — safe to show a user. Never contains a credential, a host, or a raw payload.
 *   - `detail`   — for the integration log only (RULES §15, credentials already stripped upstream).
 *
 * The `kind` drives behaviour, not just wording: `auth` opens the circuit and stops (SAP locks
 * service users after a few failed logons — RULES §12), `timeout` on a WRITE means UNKNOWN and must
 * never be blind-retried (RULES §8).
 */

export type SapErrorKind =
  | 'disabled'      // feature flag off
  | 'config'        // missing/invalid env
  | 'network'       // could not reach SAP
  | 'timeout'       // no response in time — on a write this means UNKNOWN, never "failed"
  | 'auth'          // 401 — a failed LOGON. Stop immediately: repeats lock the SAP service user
  | 'forbidden'     // 403 — authorization, NOT a failed logon. Counts as a normal failure
  | 'notFound'      // 404 — service not activated, or wrong path
  | 'odata'         // transport OK, application-level error in the payload
  | 'parse'         // response was not the shape we expect (e.g. an HTML error page)
  | 'circuitOpen'   // we are deliberately not calling SAP right now
  | 'rateLimited'   // our own guard refused
  | 'unconfirmed'   // a movement type not confirmed for this flow was used against a live target

export interface SapErrorOptions {
  kind: SapErrorKind
  message: string
  detail?: string
  httpStatus?: number
  correlationId?: string
  cause?: unknown
}

export class SapError extends Error {
  readonly kind: SapErrorKind
  readonly detail?: string
  readonly httpStatus?: number
  readonly correlationId?: string

  constructor(options: SapErrorOptions) {
    super(options.message)
    this.name = 'SapError'
    this.kind = options.kind
    this.detail = options.detail
    this.httpStatus = options.httpStatus
    this.correlationId = options.correlationId
    if (options.cause !== undefined) this.cause = options.cause
  }

  /** True when the same call could reasonably succeed later without human intervention. */
  get isRetryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'circuitOpen'
  }

  /** What the browser is allowed to see. */
  toUserMessage(): string {
    switch (this.kind) {
      case 'disabled':
        return 'The SAP integration is turned off.'
      case 'config':
        return 'The SAP integration is not configured on this server.'
      case 'network':
        return 'Could not reach SAP. Showing the last synced data.'
      case 'timeout':
        return 'SAP did not respond in time. Showing the last synced data.'
      case 'auth':
        return 'SAP rejected the service account credentials. An administrator needs to check them.'
      case 'forbidden':
        return 'The SAP service account is not permitted to perform this read.'
      case 'notFound':
        return 'The SAP service could not be found at the configured address.'
      case 'odata':
        return 'SAP rejected the request.'
      case 'parse':
        return 'SAP returned an unexpected response.'
      case 'circuitOpen':
        return 'SAP calls are paused after repeated failures. Showing the last synced data.'
      case 'rateLimited':
        return 'Too many refresh attempts. Please wait a moment and try again.'
      case 'unconfirmed':
        return 'This goods movement type has not been confirmed for this flow and cannot be posted.'
      default:
        return 'The SAP integration reported an error.'
    }
  }
}

/** Narrow an unknown thrown value to a SapError without losing the original. */
export function toSapError(error: unknown, fallbackKind: SapErrorKind = 'network'): SapError {
  if (error instanceof SapError) return error

  if (error instanceof Error) {
    const isAbort = error.name === 'AbortError' || error.name === 'TimeoutError'
    return new SapError({
      kind: isAbort ? 'timeout' : fallbackKind,
      message: isAbort ? 'SAP request timed out' : 'SAP request failed',
      detail: error.message,
      cause: error,
    })
  }

  return new SapError({
    kind: fallbackKind,
    message: 'SAP request failed',
    detail: typeof error === 'string' ? error : undefined,
    cause: error,
  })
}
