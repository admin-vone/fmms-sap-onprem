/**
 * The sync engine — the ONLY thing in FMMS that talks to SAP. SERVER ONLY.
 *
 * Reads never touch SAP: the API serves the Mongo mirror, and this runs behind it on a TTL or on an
 * explicit admin refresh.
 *
 * ⚠️ THE MOST DANGEROUS LINE IN THIS MODULE is the mark-and-sweep. Rows not written by the current
 * run are deleted — but ONLY when the run completed fully. Sweeping after a partial fetch would
 * delete good rows because SAP returned fewer, not because stock disappeared. That guard is why
 * `status` is computed before the sweep and checked at the sweep.
 */

import 'server-only'
import { randomUUID } from 'crypto'
import SapStockRowModel from '@/models/SapStockRow'
import SapSyncStateModel from '@/models/SapSyncState'
import SapIntegrationLogModel from '@/models/SapIntegrationLog'
import { departmentForStorageLocation, getSapConfig, isSapEnabled, type SapConfig } from './config'
import { ODataSapClient } from './odata-client'
import { SapError, toSapError } from './errors'
import { computeStockValue, mapStockRow } from './mapping'
import { normalizeMaterialNumber, parseSapDecimal } from './material-number'
import { getGuardSnapshot } from './outbound-guard'
import type { SapStockRow, SapSyncResult } from './types'

export function buildScopeKey(plant: string, storageLocations: string[]): string {
  return `${plant}:${[...storageLocations].sort().join('|')}`
}

/**
 * A sync that returns less than this fraction of what we already hold is treated as truncated, not
 * as a real shrink, and the sweep is skipped. Tunable, but the default is deliberately cautious:
 * keeping a stale row is recoverable, deleting a real one is not.
 */
function readSweepRatio(): number {
  const raw = process.env.SAP_SYNC_SWEEP_MIN_RATIO
  if (!raw) return 0.5
  const parsed = Number(raw)
  // FAIL CLOSED. An unvalidated Number() returns NaN for "0.5x" or "50%", and every comparison
  // against NaN is false — which would silently disable the only protection on the deleteMany,
  // permanently and invisibly. A bad value must never widen what we are allowed to delete.
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= 1) {
    console.error(
      `[sap] SAP_SYNC_SWEEP_MIN_RATIO must be a number between 0 and 1; got "${raw}". Using 0.5.`,
    )
    return 0.5
  }
  return parsed
}

const SWEEP_MIN_RATIO = readSweepRatio()

/**
 * In-flight dedupe. Ten concurrent readers on a stale scope must trigger ONE sync, not ten — the
 * difference between a refresh and a self-inflicted denial of service on TYJ's sandbox.
 */
const inFlight = new Map<string, Promise<SapSyncResult>>()

export function isSyncInFlight(scopeKey: string): boolean {
  return inFlight.has(scopeKey)
}

async function writeLog(entry: {
  correlationId: string
  operation: string
  endpoint: string
  ok: boolean
  durationMs: number
  error?: SapError
  summary?: string
}): Promise<void> {
  try {
    await SapIntegrationLogModel.create({
      correlationId: entry.correlationId,
      direction: 'outbound',
      operation: entry.operation,
      endpoint: entry.endpoint,
      httpStatus: entry.error?.httpStatus ?? null,
      ok: entry.ok,
      durationMs: entry.durationMs,
      errorKind: entry.error?.kind ?? null,
      errorMessage: entry.error?.message ?? null,
      requestSummary: entry.summary ?? null,
      responseSummary: null,
    })
  } catch {
    // The audit log must never be the reason a sync fails.
  }
}

/** Read the sync state for a scope, for the UI's freshness banner. */
export async function getSyncState(scopeKey: string) {
  return SapSyncStateModel.findOne({ scopeKey }).lean()
}

/** True when the scope has never synced, or its TTL has elapsed. */
export function isScopeStale(
  lastFinishedAt: Date | null | undefined,
  ttlSeconds: number,
): boolean {
  if (!lastFinishedAt) return true
  return Date.now() - new Date(lastFinishedAt).getTime() > ttlSeconds * 1000
}

/**
 * Run a full sync for the configured scope.
 *
 * Deduped per scope. Never throws for an expected SAP failure: it records the failure in
 * sap_sync_state and returns a `failed` result, so a read path can still serve mirrored rows.
 */
export function syncStock(config?: SapConfig, force = false): Promise<SapSyncResult> {
  if (!isSapEnabled()) {
    return Promise.reject(new SapError({ kind: 'disabled', message: 'SAP integration is disabled' }))
  }

  const cfg = config ?? getSapConfig()
  const scopeKey = buildScopeKey(cfg.scope.plant, cfg.scope.storageLocations)

  const existing = inFlight.get(scopeKey)
  if (existing) return existing

  const run = executeSync(cfg, scopeKey, force).finally(() => inFlight.delete(scopeKey))
  inFlight.set(scopeKey, run)
  return run
}

async function executeSync(cfg: SapConfig, scopeKey: string, force: boolean): Promise<SapSyncResult> {
  const runId = randomUUID()
  const startedAt = new Date()
  const client = new ODataSapClient(cfg)

  let rowsFetched = 0
  let rowsUpserted = 0
  let rowsSwept = 0
  let descriptionsResolved = 0
  let pagesFetched = 0
  let truncated = false
  let status: SapSyncResult['status'] = 'failed'
  let errorMessage: string | undefined
  let sweepSkippedReason: string | undefined

  await SapSyncStateModel.updateOne(
    { scopeKey },
    {
      $set: {
        scopeKey,
        plant: cfg.scope.plant,
        storageLocations: cfg.scope.storageLocations,
        lastRunId: runId,
        lastStartedAt: startedAt,
      },
    },
    { upsert: true },
  )

  try {
    // Count what we hold BEFORE anything is written. Measuring after the upsert would count only
    // the non-overlapping remainder (total - fetched), which makes the sweep guard below trip at
    // one THIRD instead of the one half it documents — i.e. a read returning 40% of the stock
    // would still delete 60% of the mirror.
    const priorCount = await SapStockRowModel.countDocuments({
      plant: cfg.scope.plant,
      storageLocation: { $in: cfg.scope.storageLocations },
    })

    const fetchStarted = Date.now()
    const { rows: rawRows, truncated: pageCapHit, pagesFetched: pages } = await client.fetchStock({
      plant: cfg.scope.plant,
      storageLocations: cfg.scope.storageLocations,
    })
    rowsFetched = rawRows.length
    pagesFetched = pages
    truncated = pageCapHit

    await writeLog({
      correlationId: runId,
      operation: 'fetchStock',
      endpoint: `${cfg.services.stock}/A_MatlStkInAcctMod`,
      ok: true,
      durationMs: Date.now() - fetchStarted,
      summary: `plant=${cfg.scope.plant} slocs=${cfg.scope.storageLocations.join(',')} rows=${rowsFetched}`,
    })

    const syncedAt = new Date()
    const mapped: SapStockRow[] = rawRows.map((raw) =>
      mapStockRow(raw, {
        sourceSystem: cfg.sourceSystem,
        syncRunId: runId,
        syncedAt,
        departmentFor: (sloc) => departmentForStorageLocation(cfg, sloc),
      }),
    )

    const materials = [...new Set(mapped.map((row) => row.material).filter(Boolean))]

    // --- Enrichment. Both are best-effort: losing them must not lose the stock rows. ---
    const valuations = await client.fetchValuations(materials, cfg.scope.plant)
    const priceByMaterial = new Map(
      valuations.map((v) => [
        normalizeMaterialNumber(v.product),
        {
          movingPriceRaw: v.movingPriceRaw,
          movingPrice: parseSapDecimal(v.movingPriceRaw),
          priceUnitQty: parseSapDecimal(v.priceUnitQtyRaw),
          currency: v.currency,
        },
      ]),
    )

    let descriptions = new Map<string, string>()
    if (cfg.sync.fetchDescriptions) {
      descriptions = await client.fetchDescriptions(materials)
      descriptionsResolved = descriptions.size
    }

    // --- Upsert. Idempotent on rowKey, so a repeated sync cannot duplicate a row. ---
    //
    // ⚠️ ENRICHMENT IS SET ONLY WHEN RESOLVED. Writing the whole row unconditionally meant that a
    // single timed-out enrichment chunk — or simply SAP_FETCH_DESCRIPTIONS=false — overwrote the
    // stored price, currency, value and description of every unresolved material with null. The
    // stock rows survived, but the enrichment was silently destroyed and the inventory appeared to
    // be worth nothing. Omitting a field from $set leaves the stored value intact.
    if (mapped.length > 0) {
      const operations = mapped.map((row) => {
        const { movingPriceRaw, movingPrice, priceUnitQty, currency, stockValue, description, ...core } = row
        const $set: Record<string, unknown> = { ...core }

        const price = priceByMaterial.get(row.material)
        if (price) {
          $set.movingPriceRaw = price.movingPriceRaw
          $set.movingPrice = price.movingPrice
          $set.priceUnitQty = price.priceUnitQty
          $set.currency = price.currency
          $set.stockValue = computeStockValue(row.quantity, price.movingPrice, price.priceUnitQty)
        }

        const resolvedDescription = descriptions.get(row.material)
        if (resolvedDescription) $set.description = resolvedDescription

        return { updateOne: { filter: { rowKey: row.rowKey }, update: { $set }, upsert: true } }
      })

      // Chunked so Mongoose's cast pass and the peak request size stay bounded on a large scope.
      const BATCH = 1_000
      for (let i = 0; i < operations.length; i += BATCH) {
        const result = await SapStockRowModel.bulkWrite(operations.slice(i, i + BATCH), { ordered: false })
        rowsUpserted += (result.upsertedCount ?? 0) + (result.modifiedCount ?? 0)
      }
    }

    // Enrichment shortfalls are reported, not hidden: a run that resolved prices for a fraction of
    // its materials is not a clean success.
    if (materials.length > 0 && priceByMaterial.size < materials.length) {
      await writeLog({
        correlationId: runId,
        operation: 'fetchValuations',
        endpoint: `${cfg.services.product}/A_ProductValuation`,
        ok: false,
        durationMs: 0,
        summary: `resolved ${priceByMaterial.size} of ${materials.length} materials`,
      })
    }

    // --- SWEEP SAFETY. Read this before changing anything below. ---
    //
    // A truncated SAP response is INDISTINGUISHABLE from a legitimate shrink at the protocol level:
    // a short page is also how paging terminates. So "fetched fewer rows than we hold" cannot be
    // trusted as "stock disappeared" — proven the hard way in testing, where a mock returning 2 of
    // 11 rows caused 9 good rows to be deleted.
    //
    // Two guards, both fail-safe (keep data, never delete on doubt):
    //   1. zero rows      -> never sweep. Also what a silently-broken filter looks like.
    //   2. a large drop   -> never sweep. A genuine collapse is rare; a truncated read is not.
    // An administrator can still force a sweep explicitly once they have confirmed the drop is real.
    // Compared against priorCount (measured before the upsert), so this means what it says.
    const droppedTooMuch =
      priorCount > 0 && rowsFetched > 0 && rowsFetched < priorCount * SWEEP_MIN_RATIO

    if (rowsFetched === 0) {
      status = 'partial'
      sweepSkippedReason = 'SAP returned no rows — existing data kept'
    } else if (truncated && !force) {
      // The page cap was hit, so rows beyond it were never fetched and would be swept as
      // "missing". Never sweep on a known-incomplete read.
      status = 'partial'
      sweepSkippedReason =
        `SAP returned more rows than the ${cfg.sync.maxPages}-page limit allows ` +
        `(${rowsFetched} fetched); nothing was removed. Raise SAP_SYNC_MAX_PAGES.`
    } else if (droppedTooMuch && !force) {
      status = 'partial'
      sweepSkippedReason =
        `SAP returned ${rowsFetched} rows but ${priorCount} were held; ` +
        'this looks like a truncated read, so nothing was removed'
    } else {
      status = 'success'
    }

    // --- MARK-AND-SWEEP. Only when the guards above pass. ---
    if (status === 'success') {
      const sweep = await SapStockRowModel.deleteMany({
        plant: cfg.scope.plant,
        storageLocation: { $in: cfg.scope.storageLocations },
        syncRunId: { $ne: runId },
      })
      rowsSwept = sweep.deletedCount ?? 0
    }
  } catch (error) {
    const sapError = toSapError(error)
    status = 'failed'
    errorMessage = sapError.message
    await writeLog({
      correlationId: runId,
      operation: 'syncStock',
      endpoint: `${cfg.services.stock}/A_MatlStkInAcctMod`,
      ok: false,
      durationMs: Date.now() - startedAt.getTime(),
      error: sapError,
    })
  }

  const finishedAt = new Date()
  const durationMs = finishedAt.getTime() - startedAt.getTime()

  await SapSyncStateModel.updateOne(
    { scopeKey },
    {
      $set: {
        lastFinishedAt: finishedAt,
        lastStatus: status,
        rowsFetched,
        rowsUpserted,
        rowsSwept,
        pagesFetched,
        truncated,
        descriptionsResolved,
        durationMs,
        lastError: errorMessage ?? sweepSkippedReason ?? null,
      },
    },
    { upsert: true },
  )

  return {
    runId,
    scope: { plant: cfg.scope.plant, storageLocations: cfg.scope.storageLocations },
    status,
    rowsFetched,
    rowsUpserted,
    rowsSwept,
    pagesFetched,
    truncated,
    descriptionsResolved,
    durationMs,
    startedAt,
    finishedAt,
    error: errorMessage,
    sweepSkippedReason,
  }
}

/**
 * Fire a background refresh if the scope is stale — stale-while-revalidate.
 * Never awaited by a read path: the user gets current mirror data immediately.
 */
export function revalidateIfStale(cfg: SapConfig, lastFinishedAt: Date | null | undefined): void {
  if (!isScopeStale(lastFinishedAt, cfg.sync.ttlSeconds)) return

  const guard = getGuardSnapshot()
  if (guard.circuit === 'open' || guard.credentialsSuspect) return

  const scopeKey = buildScopeKey(cfg.scope.plant, cfg.scope.storageLocations)
  if (inFlight.has(scopeKey)) return

  void syncStock(cfg).catch(() => {
    // Failure is already recorded in sap_sync_state; a background refresh must never surface here.
  })
}
