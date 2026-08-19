'use client'

import { useCallback, useState } from 'react'
import { fetchAllListPages } from '@/lib/fetch-all-pages'

/**
 * The rows a report should contain: everything the user's CURRENT FILTERS select, across every
 * page — not the page they happen to be looking at, and not the whole collection.
 *
 * Reports were wrong in three different ways before this existed:
 *  - most were handed the page's own `rows` state, so the document held 20 of 76 matches;
 *  - locations and employees DID walk every page, but called `fetchAllListPages` with an EMPTY
 *    `URLSearchParams`, so every filter was silently discarded and the report covered the whole
 *    collection regardless of what the table showed;
 *  - three fetched their own data and never saw the filters at all.
 *
 * One hook so the rule lives in one place. The paging itself is `lib/fetch-all-pages.ts`, which
 * already existed and already attaches the auth header.
 */
export interface ReportData<T> {
  rows: T[]
  /** How many rows the report covers. Rendered in the document so a truncated one is disclosed. */
  count: number
  isLoading: boolean
  error: string | null
  /**
   * Fetch now — call this when the report dialog opens, not on every filter keystroke.
   * Resolves to `null` if the fetch failed, so a caller can say so instead of opening a report
   * that is empty for a reason the reader cannot see. `error` is state and is not yet updated in
   * the same tick, which is why the outcome is in the return value.
   */
  load: () => Promise<T[] | null>
}

export function useReportData<T = any>(
  path: string,
  buildParams: () => URLSearchParams,
  itemsKey: string,
): ReportData<T> {
  const [rows, setRows] = useState<T[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const envelope = await fetchAllListPages(path, buildParams(), itemsKey, { method: 'GET' })
      const data = envelope?.data ?? envelope
      const items: T[] = data?.[itemsKey] ?? (Array.isArray(data) ? data : [])
      setRows(items)
      return items
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to load report data'
      setError(message)
      // Deliberately NOT falling back to the on-screen page. A report that silently covers less
      // than it claims is worse than one that fails loudly — the reader cannot tell the difference.
      setRows([])
      return null
    } finally {
      setIsLoading(false)
    }
  }, [path, buildParams, itemsKey])

  return { rows, count: rows.length, isLoading, error, load }
}

/**
 * Drop empty values so `?status=&priority=` never reaches the API — several list endpoints treat an
 * empty string as a real filter value and match nothing.
 */
export function toReportParams(filters: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === 'all') continue
    params.set(key, String(value))
  }
  return params
}
