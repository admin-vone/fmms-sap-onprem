/**
 * OData V2 client for TYJ's S/4HANA — SERVER ONLY.
 *
 * Built against the metadata and payloads actually captured on 24 Jul 2026, not against a spec.
 * The transport is OData V2 over plain HTTP with Basic auth (RULES §2, §21 — HTTP is permitted for
 * the QAS sandbox only; production requires TLS or a written owner risk acceptance).
 *
 * ⚠️ NEVER write a SOAP/BAPI/RFC client here: superseded 15 Jul and contractually out of scope per
 * Annexure E §12.3.
 *
 * Every request runs through the outbound guard, so concurrency, spacing, the circuit breaker and
 * the never-retry-auth rule apply to all of it without any call site remembering to do so.
 */

import 'server-only'
import { SapError, toSapError } from './errors'
import { runGuarded } from './outbound-guard'
import type {
  SapClient,
  SapMaterialDocumentRef,
  SapODataCollection,
  SapOdataStockRow,
  SapProductValuation,
  SapStockFilters,
} from './types'
import type { SapConfig } from './config'
import { normalizeMaterialNumber, trimSapString } from './material-number'

/** Escape a value for an OData V2 string literal: single quotes are doubled. */
function odataLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

/**
 * Build an OData `$filter` for the configured scope.
 * TYJ explicitly instructed "use API Filter" so FMMS never pulls the whole catalogue.
 */
export function buildStockFilter(filters: SapStockFilters): string {
  const clauses: string[] = []

  if (filters.plant) {
    clauses.push(`Plant eq ${odataLiteral(filters.plant)}`)
  }

  const slocs = filters.storageLocations?.filter(Boolean) ?? []
  if (slocs.length === 1) {
    clauses.push(`StorageLocation eq ${odataLiteral(slocs[0]!)}`)
  } else if (slocs.length > 1) {
    clauses.push(`(${slocs.map((s) => `StorageLocation eq ${odataLiteral(s)}`).join(' or ')})`)
  }

  const materials = filters.materials?.filter(Boolean) ?? []
  if (materials.length === 1) {
    clauses.push(`Material eq ${odataLiteral(materials[0]!)}`)
  } else if (materials.length > 1) {
    clauses.push(`(${materials.map((m) => `Material eq ${odataLiteral(m)}`).join(' or ')})`)
  }

  return clauses.join(' and ')
}

export class ODataSapClient implements SapClient {
  private readonly config: SapConfig
  private firstCallDone = false

  constructor(config: SapConfig) {
    this.config = config
  }

  private authHeader(): string {
    const { username, password } = this.config.credentials
    return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
  }

  /**
   * One authenticated GET. Never logs the URL with credentials, never uses verbose curl-style
   * dumps — the Authorization header must not reach any log (RULES §15, §16).
   */
  private async get<T>(servicePath: string, resource: string, query: Record<string, string>): Promise<T> {
    const url = new URL(`${this.config.baseUrl}${servicePath}${resource}`)
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value)
    }
    url.searchParams.set('$format', 'json')

    // A quiet sandbox app-server is slow on its first call, fast afterwards (RISKS §1).
    const timeoutMs = this.firstCallDone
      ? this.config.timing.timeoutMs
      : this.config.timing.firstCallTimeoutMs

    return runGuarded(async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)

      let response: Response
      try {
        response = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            Authorization: this.authHeader(),
            Accept: 'application/json',
          },
          signal: controller.signal,
          cache: 'no-store',
        })
      } catch (error) {
        throw toSapError(error, 'network')
      } finally {
        clearTimeout(timer)
        this.firstCallDone = true
      }

      // 401 = failed logon. Do NOT retry: repeated logon failures lock the SAP service user, which
      // blocks TYJ's own staff too (RULES §12). The guard latches on this kind.
      if (response.status === 401) {
        throw new SapError({
          kind: 'auth',
          message: 'SAP rejected the service account credentials',
          httpStatus: 401,
          detail: `HTTP 401 on ${servicePath}${resource}`,
        })
      }

      // 403 is AUTHORIZATION, not authentication — the logon succeeded and nothing is at risk of
      // being locked. Treating it as a credential failure permanently disabled the integration for
      // what is often a transient gateway or missing-authorization-object condition.
      if (response.status === 403) {
        throw new SapError({
          kind: 'forbidden',
          message: 'SAP refused the request for this service account',
          httpStatus: 403,
          detail: `HTTP 403 on ${servicePath}${resource}`,
        })
      }

      if (response.status === 404) {
        throw new SapError({
          kind: 'notFound',
          message: 'SAP service or entity set not found',
          httpStatus: 404,
          detail: `HTTP 404 on ${servicePath}${resource}`,
        })
      }

      const text = await response.text()

      if (!response.ok) {
        throw new SapError({
          kind: 'odata',
          message: 'SAP rejected the request',
          httpStatus: response.status,
          detail: extractODataError(text) ?? text.slice(0, 500),
        })
      }

      // An inactive ICF node answers with an HTML page and HTTP 200 — parse failure, not success.
      try {
        return JSON.parse(text) as T
      } catch {
        throw new SapError({
          kind: 'parse',
          message: 'SAP returned a response that was not JSON',
          detail: text.slice(0, 300),
        })
      }
    }, this.config.timing)
  }

  /**
   * Fetch every stock row in scope, paging with $top/$skip.
   *
   * Returns `truncated: true` when the page cap was reached with a full final page — meaning there
   * are almost certainly MORE rows in SAP that we did not fetch. That flag is load-bearing: the
   * caller must not sweep on a known-incomplete read, or every sync would delete the overflow.
   * Returning a bare array here (the previous shape) made truncation indistinguishable from a
   * natural end-of-data, which is exactly the silent-failure mode this module must not have.
   */
  async fetchStock(
    filters: SapStockFilters,
  ): Promise<{ rows: SapOdataStockRow[]; truncated: boolean; pagesFetched: number }> {
    const filter = buildStockFilter(filters)
    const rows: SapOdataStockRow[] = []
    const { pageSize, maxPages } = this.config.sync

    for (let page = 0; page < maxPages; page += 1) {
      const query: Record<string, string> = {
        $top: String(pageSize),
        $skip: String(page * pageSize),
      }
      if (filter) query.$filter = filter

      const payload = await this.get<SapODataCollection<SapOdataStockRow>>(
        this.config.services.stock,
        '/A_MatlStkInAcctMod',
        query,
      )

      const batch = payload.d?.results ?? []
      rows.push(...batch)
      // A short page is how OData paging terminates — that is a complete read.
      if (batch.length < pageSize) {
        return { rows, truncated: false, pagesFetched: page + 1 }
      }
    }

    return { rows, truncated: true, pagesFetched: maxPages }
  }

  /**
   * Valuation (moving price) per material, via A_ProductValuation.
   *
   * ⚠️ TYJ's field mapping names MBEW-VJVER, which is the PRIOR-YEAR price. The field carrying a
   * real current value in their system is MovingAveragePrice (= MBEW-VERPR, 206.10 SGD observed).
   * We use MovingAveragePrice and have flagged it to them — never silently "correct" a client.
   */
  async fetchValuations(materials: string[], valuationArea: string): Promise<SapProductValuation[]> {
    const out: SapProductValuation[] = []
    const unique = [...new Set(materials.filter(Boolean))]
    const CHUNK = 20

    for (let i = 0; i < unique.length; i += CHUNK) {
      const chunk = unique.slice(i, i + CHUNK)
      const filter = `(${chunk.map((m) => `Product eq ${odataLiteral(m)}`).join(' or ')}) and ValuationArea eq ${odataLiteral(valuationArea)}`

      try {
        const payload = await this.get<SapODataCollection<Record<string, unknown>>>(
          this.config.services.product,
          '/A_ProductValuation',
          { $filter: filter, $top: String(chunk.length * 2) },
        )

        for (const row of payload.d?.results ?? []) {
          out.push({
            product: normalizeMaterialNumber(String(row.Product ?? '')),
            valuationArea: trimSapString(String(row.ValuationArea ?? '')),
            movingPriceRaw: row.MovingAveragePrice == null ? null : String(row.MovingAveragePrice),
            priceUnitQtyRaw: row.PriceUnitQty == null ? null : String(row.PriceUnitQty),
            currency: row.Currency == null ? null : String(row.Currency),
          })
        }
      } catch (error) {
        // Valuation is enrichment, not the payload. Losing it must not lose the stock rows.
        if (error instanceof SapError && error.kind === 'auth') throw error
        return out
      }
    }

    return out
  }

  /**
   * Material descriptions via A_Product?$expand=to_Description.
   *
   * ⚠️ UNVERIFIED against TYJ's system — Session 1 never captured this call, and the mapping row
   * for MAKT-MAKTX is still open. Failure is swallowed on purpose: the module shows material codes
   * rather than breaking, and the caller reports how many resolved.
   */
  async fetchDescriptions(materials: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    const unique = [...new Set(materials.filter(Boolean))]
    const CHUNK = 20

    for (let i = 0; i < unique.length; i += CHUNK) {
      const chunk = unique.slice(i, i + CHUNK)
      const filter = `(${chunk.map((m) => `Product eq ${odataLiteral(m)}`).join(' or ')})`

      try {
        const payload = await this.get<SapODataCollection<Record<string, unknown>>>(
          this.config.services.product,
          '/A_Product',
          { $filter: filter, $expand: 'to_Description', $top: String(chunk.length) },
        )

        for (const row of payload.d?.results ?? []) {
          const product = normalizeMaterialNumber(String(row.Product ?? ''))
          const description = extractDescription(row.to_Description)
          if (product && description) result.set(product, description)
        }
      } catch (error) {
        if (error instanceof SapError && error.kind === 'auth') throw error
        return result
      }
    }

    return result
  }

  /** Cheap liveness probe — one metadata-free read, used by the connectivity smoke. */
  async ping(): Promise<boolean> {
    await this.get<SapODataCollection<SapOdataStockRow>>(
      this.config.services.stock,
      '/A_MatlStkInAcctMod',
      { $top: '1' },
    )
    return true
  }

  // ── Writes ────────────────────────────────────────────────────────────────────────────────
  // The status mapping below duplicates a few lines of `get()` ON PURPOSE. `get()` is the live read
  // path running on TYJ's server today; refactoring it to share code with a brand-new write path
  // would put a proven path at risk to save twenty lines. Duplication is the cheaper trade here.

  /**
   * OData V2 rejects any write without a CSRF token, so every post is preceded by a fetch of one.
   *
   * Deliberately NOT cached: a stale token fails the write, and a write that fails for an avoidable
   * reason is the one thing worth an extra round trip. Posts happen once per approval, not per page.
   */
  private async fetchCsrf(servicePath: string): Promise<{ token: string; cookie: string }> {
    return runGuarded(async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), this.config.timing.timeoutMs)
      let response: Response
      try {
        response = await fetch(`${this.config.baseUrl}${servicePath}/`, {
          method: 'GET',
          headers: {
            Authorization: this.authHeader(),
            Accept: 'application/json',
            'x-csrf-token': 'fetch',
          },
          signal: controller.signal,
          cache: 'no-store',
        })
      } catch (error) {
        throw toSapError(error, 'network')
      } finally {
        clearTimeout(timer)
      }

      if (response.status === 401) {
        throw new SapError({
          kind: 'auth',
          message: 'SAP rejected the service account credentials',
          httpStatus: 401,
          detail: `HTTP 401 fetching a CSRF token on ${servicePath}`,
        })
      }

      const token = response.headers.get('x-csrf-token')
      if (!token || token.toLowerCase() === 'required') {
        throw new SapError({
          kind: 'odata',
          message: 'SAP did not return a CSRF token, so no write can be attempted',
          httpStatus: response.status,
          detail: `x-csrf-token header was ${token ?? 'absent'}`,
        })
      }

      // getSetCookie keeps multiple cookies separate; SAP sends two.
      const cookies = response.headers.getSetCookie?.() ?? []
      const cookie = cookies.map((c) => c.split(';')[0]).join('; ')
      return { token, cookie }
    }, this.config.timing)
  }

  /**
   * One authenticated write.
   *
   * ⚠️ A timeout here is NOT a failure — SAP may have committed the document before the connection
   * dropped. `toSapError` maps an abort to kind `timeout`, and the caller MUST translate that to
   * `unknown` and reconcile rather than retry (RULES §8). Never add a retry to this method.
   */
  private async post<T>(
    servicePath: string,
    resource: string,
    body: unknown,
    query: Record<string, string> = {},
  ): Promise<T> {
    const { token, cookie } = await this.fetchCsrf(servicePath)

    const url = new URL(`${this.config.baseUrl}${servicePath}${resource}`)
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value)
    }
    // ⚠️ NO `$format` here — and no other `$` system query option either.
    //
    // OData V2 forbids system query options on a create/action request. Copying the `$format=json`
    // line from `get()` made TYJ's Gateway reject every posting before it looked at the payload:
    // "The Data Services Request contains SystemQueryOptions that are not allowed for this Request
    // Type" (confirmed against their QAS, 28 Jul 2026). JSON is negotiated by the Accept header below.

    return runGuarded(async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), this.config.timing.timeoutMs)

      let response: Response
      try {
        response = await fetch(url.toString(), {
          method: 'POST',
          headers: {
            Authorization: this.authHeader(),
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'x-csrf-token': token,
            ...(cookie ? { Cookie: cookie } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
          cache: 'no-store',
        })
      } catch (error) {
        throw toSapError(error, 'network')
      } finally {
        clearTimeout(timer)
        this.firstCallDone = true
      }

      if (response.status === 401) {
        throw new SapError({
          kind: 'auth',
          message: 'SAP rejected the service account credentials',
          httpStatus: 401,
          detail: `HTTP 401 on POST ${servicePath}${resource}`,
        })
      }
      if (response.status === 403) {
        throw new SapError({
          kind: 'forbidden',
          message: 'SAP refused the posting for this service account',
          httpStatus: 403,
          detail: `HTTP 403 on POST ${servicePath}${resource}`,
        })
      }

      const text = await response.text()

      if (!response.ok) {
        throw new SapError({
          kind: 'odata',
          message: 'SAP rejected the posting',
          httpStatus: response.status,
          detail: extractODataError(text) ?? text.slice(0, 500),
        })
      }

      try {
        return JSON.parse(text) as T
      } catch {
        throw new SapError({
          kind: 'parse',
          message: 'SAP returned a posting response that was not JSON',
          detail: text.slice(0, 300),
        })
      }
    }, this.config.timing)
  }

  /** Deep insert of one material document. Returns the document number SAP assigned. */
  async postGoodsMovement(payload: unknown): Promise<SapMaterialDocumentRef> {
    const result = await this.post<{ d?: Record<string, string> }>(
      this.config.services.materialDocument,
      '/A_MaterialDocumentHeader',
      payload,
    )
    const doc = result.d?.MaterialDocument
    const year = result.d?.MaterialDocumentYear
    // HTTP 2xx is not "posted" — a document number coming back is (RULES §10).
    if (!doc || !year) {
      throw new SapError({
        kind: 'odata',
        message: 'SAP accepted the request but returned no material document number',
        detail: JSON.stringify(result).slice(0, 300),
      })
    }
    return { materialDocument: doc, materialDocumentYear: year }
  }

  /**
   * Cancel a posted document. No movement type is involved — SAP derives the reversal itself
   * (PLAN §3 decision 8, confirmed from `$metadata`).
   */
  async cancelMaterialDocument(
    materialDocument: string,
    materialDocumentYear: string,
  ): Promise<SapMaterialDocumentRef> {
    const result = await this.post<{ d?: Record<string, string> }>(
      this.config.services.materialDocument,
      '/Cancel',
      undefined,
      {
        MaterialDocument: `'${materialDocument}'`,
        MaterialDocumentYear: `'${materialDocumentYear}'`,
      },
    )
    const doc = result.d?.MaterialDocument
    const year = result.d?.MaterialDocumentYear
    if (!doc || !year) {
      throw new SapError({
        kind: 'odata',
        message: 'SAP accepted the cancellation but returned no reversal document number',
        detail: JSON.stringify(result).slice(0, 300),
      })
    }
    return { materialDocument: doc, materialDocumentYear: year }
  }

  /**
   * Resolve an `unknown` outcome: did the document we may have posted actually land?
   *
   * This is the ONLY safe way out of a dropped-connection state — the alternative is re-posting,
   * and SAP does not deduplicate goods movements.
   */
  async findDocumentByReference(reference: string): Promise<SapMaterialDocumentRef | null> {
    const result = await this.get<SapODataCollection<Record<string, string>>>(
      this.config.services.materialDocument,
      '/A_MaterialDocumentHeader',
      { $filter: `MaterialDocumentHeaderText eq ${odataLiteral(reference)}`, $top: '2' },
    )
    const rows = result.d?.results ?? []
    const hit = rows.find((row) => row.MaterialDocumentHeaderText === reference)
    if (!hit?.MaterialDocument || !hit?.MaterialDocumentYear) return null
    return { materialDocument: hit.MaterialDocument, materialDocumentYear: hit.MaterialDocumentYear }
  }
}

/** OData V2 nests description rows under `to_Description.results[]`. */
function extractDescription(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null
  const results = (node as { results?: unknown }).results
  if (!Array.isArray(results)) return null
  for (const entry of results) {
    if (entry && typeof entry === 'object') {
      const value = (entry as { ProductDescription?: unknown }).ProductDescription
      if (typeof value === 'string' && value.trim() !== '') return value.trim()
    }
  }
  return null
}

/** Pull the human-readable part out of an OData error envelope, if there is one. */
function extractODataError(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: { value?: string } | string } }
    const message = parsed.error?.message
    if (typeof message === 'string') return message
    if (message && typeof message.value === 'string') return message.value
  } catch {
    // Not JSON — the caller falls back to the raw prefix.
  }
  return null
}
