/**
 * Outbound protection for TYJ's SAP system — SERVER ONLY.
 *
 * This module exists because the failure modes here are the client's problem, not ours:
 *  - SAP locks a service user after a few failed logons, so an auth failure must STOP, never loop
 *    (RULES §12, RISKS §2). One bad password plus a retry loop can lock the account in a minute and
 *    block everybody, including TYJ's own staff.
 *  - A stale cache plus a busy page must not turn into a request storm against their sandbox.
 *
 * Three controls: a concurrency cap, minimum spacing between calls, and a circuit breaker.
 * Deliberately in-process: this app runs one Next instance per deployment, and a distributed
 * limiter would add infrastructure for no gain at this scale.
 */

import 'server-only'
import { SapError } from './errors'

export type CircuitState = 'closed' | 'open' | 'halfOpen'

interface GuardState {
  active: number
  queue: Array<() => void>
  lastStartedAt: number
  consecutiveFailures: number
  circuit: CircuitState
  openedAt: number
  /** Set when SAP rejects our credentials — only an operator should clear this. */
  credentialsSuspect: boolean
  lastError: string | null
}

const FAILURE_THRESHOLD = 5
const OPEN_DURATION_MS = 60_000

const state: GuardState = {
  active: 0,
  queue: [],
  lastStartedAt: 0,
  consecutiveFailures: 0,
  circuit: 'closed',
  openedAt: 0,
  credentialsSuspect: false,
  lastError: null,
}

export interface GuardOptions {
  maxConcurrent: number
  minSpacingMs: number
}

export interface GuardSnapshot {
  circuit: CircuitState
  consecutiveFailures: number
  credentialsSuspect: boolean
  active: number
  lastError: string | null
}

export function getGuardSnapshot(): GuardSnapshot {
  refreshCircuit()
  return {
    circuit: state.circuit,
    consecutiveFailures: state.consecutiveFailures,
    credentialsSuspect: state.credentialsSuspect,
    active: state.active,
    lastError: state.lastError,
  }
}

/** Move open -> halfOpen once the cool-down has elapsed, so one probe may through. */
function refreshCircuit(): void {
  if (state.circuit === 'open' && Date.now() - state.openedAt >= OPEN_DURATION_MS) {
    state.circuit = 'halfOpen'
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function acquireSlot(options: GuardOptions): Promise<void> {
  if (state.active >= options.maxConcurrent) {
    await new Promise<void>((resolve) => state.queue.push(resolve))
  }
  state.active += 1

  const sinceLast = Date.now() - state.lastStartedAt
  if (sinceLast < options.minSpacingMs) {
    await sleep(options.minSpacingMs - sinceLast)
  }
  state.lastStartedAt = Date.now()
}

function releaseSlot(): void {
  state.active = Math.max(0, state.active - 1)
  const next = state.queue.shift()
  if (next) next()
}

function recordSuccess(): void {
  state.consecutiveFailures = 0
  state.circuit = 'closed'
  state.lastError = null
}

function recordFailure(error: SapError): void {
  state.lastError = error.message

  // A failed LOGON (401) is categorically different: retrying it is what locks the SAP service
  // user, which blocks TYJ's own staff too. Open the circuit and latch.
  //
  // ⚠️ ONLY 401. A 403 is authorization — the logon SUCCEEDED, so nothing can be locked by it, and
  // it is frequently transient (gateway, a missing authorization object on one entity set).
  // Latching on 403 disabled the whole integration until someone restarted the container.
  if (error.kind === 'auth') {
    state.credentialsSuspect = true
    state.circuit = 'open'
    state.openedAt = Date.now()
    state.consecutiveFailures = FAILURE_THRESHOLD
    return
  }

  state.consecutiveFailures += 1
  if (state.circuit === 'halfOpen' || state.consecutiveFailures >= FAILURE_THRESHOLD) {
    state.circuit = 'open'
    state.openedAt = Date.now()
  }
}

/**
 * Run one SAP call under all three controls.
 *
 * Throws `circuitOpen` WITHOUT calling SAP when the breaker is open — callers are expected to fall
 * back to mirrored data rather than surfacing an error page.
 */
export async function runGuarded<T>(fn: () => Promise<T>, options: GuardOptions): Promise<T> {
  refreshCircuit()

  if (state.credentialsSuspect) {
    throw new SapError({
      kind: 'auth',
      message: 'SAP credentials were rejected earlier; refusing further attempts',
      detail: 'credentialsSuspect latch is set — an administrator must verify the service user, then restart',
    })
  }

  if (state.circuit === 'open') {
    throw new SapError({
      kind: 'circuitOpen',
      message: 'SAP calls are paused after repeated failures',
      detail: `circuit open, ${state.consecutiveFailures} consecutive failures, last: ${state.lastError ?? 'unknown'}`,
    })
  }

  await acquireSlot(options)
  try {
    const result = await fn()
    recordSuccess()
    return result
  } catch (error) {
    recordFailure(error instanceof SapError ? error : new SapError({ kind: 'network', message: 'SAP call failed' }))
    throw error
  } finally {
    releaseSlot()
  }
}

/**
 * Clear the breaker and the credential latch.
 *
 * This is the ONLY way out of the `credentialsSuspect` latch, so it must be reachable by an
 * operator — it is exposed at `POST /api/sap/connection/reset` (super_admin only). Without that,
 * recovering from a single bad SAP response meant restarting the container.
 *
 * Never call this automatically on failure: auto-clearing would re-enable the retry loop that the
 * latch exists to prevent, and that loop is what locks the SAP service user.
 */
export function resetGuard(): void {
  state.consecutiveFailures = 0
  state.circuit = 'closed'
  state.openedAt = 0
  state.credentialsSuspect = false
  state.lastError = null
}
