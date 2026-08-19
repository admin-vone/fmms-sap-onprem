'use client'

/**
 * Filter state for the SAP Parts module.
 *
 * Two things this gets right that the rest of the codebase currently does inconsistently:
 *  - ONE debounce delay (300ms). There are 200/300/500ms variants across 13 sites today for no
 *    reason; this module standardises and exports the constant.
 *  - Page resets on ANY filter change. Otherwise a user filtering while on page 7 lands on an empty
 *    page and reads it as "no results".
 *
 * Client-side bounds mirror the server's zod schema exactly — but the SERVER is the real gate. These
 * exist so the user gets immediate feedback, never as a security control.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

export const SEARCH_DEBOUNCE_MS = 300
export const MAX_SEARCH_LENGTH = 60
export const MAX_QUANTITY_INPUT_LENGTH = 15

export type LinkedFilter = 'all' | 'linked' | 'unlinked'
export type ZeroStockFilter = 'all' | 'hide' | 'only'
export type SortKey = 'material' | 'plant' | 'storageLocation' | 'quantity' | 'stockValue' | 'syncedAt'

export interface SapPartsFilters {
  search: string
  stockType: string
  linked: LinkedFilter
  zeroStock: ZeroStockFilter
  qtyMin: string
  qtyMax: string
  sort: SortKey
  dir: 'asc' | 'desc'
  page: number
  limit: number
}

const INITIAL: SapPartsFilters = {
  search: '',
  stockType: 'all',
  linked: 'all',
  zeroStock: 'all',
  qtyMin: '',
  qtyMax: '',
  sort: 'material',
  dir: 'asc',
  page: 1,
  limit: 25,
}

/** Only digits and at most one dot — stops a thousand-digit paste before it is ever sent. */
function sanitizeNumericInput(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  const joined = rest.length > 0 ? `${whole}.${rest.join('')}` : whole
  return joined.slice(0, MAX_QUANTITY_INPUT_LENGTH)
}

/** A complete, server-acceptable number. Mirrors the server's zod rule exactly. */
const COMPLETE_NUMBER = /^\d+(\.\d+)?$/

export function useSapPartsFilters() {
  const [filters, setFilters] = useState<SapPartsFilters>(INITIAL)
  /**
   * Debounced snapshot of the free-text inputs.
   *
   * All THREE are debounced, not just search. The quantity fields pass through states that are
   * legitimately mid-typing but not yet a valid number — "1." on the way to "1.5" — and firing a
   * request on those returns 400, which blanks the table and the refresh banner. Debouncing plus
   * the validity gate in `queryString` means an incomplete number is simply not sent.
   */
  const [applied, setApplied] = useState({ search: '', qtyMin: '', qtyMax: '' })

  useEffect(() => {
    const timer = setTimeout(() => {
      setApplied({
        search: filters.search.trim(),
        qtyMin: filters.qtyMin.trim(),
        qtyMax: filters.qtyMax.trim(),
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [filters.search, filters.qtyMin, filters.qtyMax])

  /**
   * Reset to page 1 when a DEBOUNCED filter actually lands.
   *
   * Resetting the page on the first keystroke instead would change the query string immediately
   * while the search term is still 300ms away — firing one wasted request that renders page 1 of
   * the UNFILTERED list, then a second with the real term. The user sees the table lurch twice.
   */
  useEffect(() => {
    setFilters((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }))
  }, [applied])

  /** Non-debounced filters reset the page immediately; explicit page changes do not. */
  const update = useCallback(<K extends keyof SapPartsFilters>(key: K, value: SapPartsFilters[K]) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? (value as number) : 1,
    }))
  }, [])

  /** Text inputs must NOT reset the page here — that is the debounced effect's job (see above). */
  const updateText = useCallback((key: 'search' | 'qtyMin' | 'qtyMax', value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }, [])

  const setSearch = useCallback((value: string) => {
    updateText('search', value.slice(0, MAX_SEARCH_LENGTH))
  }, [updateText])

  const setQtyMin = useCallback((value: string) => {
    updateText('qtyMin', sanitizeNumericInput(value))
  }, [updateText])

  const setQtyMax = useCallback((value: string) => {
    updateText('qtyMax', sanitizeNumericInput(value))
  }, [updateText])

  const setPage = useCallback((page: number) => update('page', page), [update])

  const toggleSort = useCallback((key: SortKey) => {
    setFilters((prev) => ({
      ...prev,
      sort: key,
      dir: prev.sort === key && prev.dir === 'asc' ? 'desc' : 'asc',
      page: 1,
    }))
  }, [])

  /**
   * Clear Filters clears exactly what `isFiltered` counts as a filter — NOT the sort order or the
   * page size. Those are view preferences the user set deliberately; silently resetting them is a
   * surprise, and neither one makes the button appear in the first place.
   */
  const reset = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      search: '',
      stockType: 'all',
      linked: 'all',
      zeroStock: 'all',
      qtyMin: '',
      qtyMax: '',
      page: 1,
    }))
    setApplied({ search: '', qtyMin: '', qtyMax: '' })
  }, [])

  const isFiltered = useMemo(
    () =>
      filters.search !== '' ||
      filters.stockType !== 'all' ||
      filters.linked !== 'all' ||
      filters.zeroStock !== 'all' ||
      filters.qtyMin !== '' ||
      filters.qtyMax !== '',
    [filters],
  )

  /**
   * The query string sent to our API. Empty values are omitted so the server's `.strict()` schema
   * stays happy, and INCOMPLETE numbers are omitted so a mid-typing "1." never becomes a 400 that
   * blanks the page.
   */
  const queryString = useMemo(() => {
    const params = new URLSearchParams()
    if (applied.search) params.set('search', applied.search)
    if (filters.stockType !== 'all') params.set('stockType', filters.stockType)
    if (filters.linked !== 'all') params.set('linked', filters.linked)
    if (filters.zeroStock !== 'all') params.set('zeroStock', filters.zeroStock)
    if (COMPLETE_NUMBER.test(applied.qtyMin)) params.set('qtyMin', applied.qtyMin)
    if (COMPLETE_NUMBER.test(applied.qtyMax)) params.set('qtyMax', applied.qtyMax)
    params.set('sort', filters.sort)
    params.set('dir', filters.dir)
    params.set('page', String(filters.page))
    params.set('limit', String(filters.limit))
    return params.toString()
  }, [applied, filters])

  return {
    filters,
    queryString,
    isFiltered,
    setSearch,
    setQtyMin,
    setQtyMax,
    setPage,
    toggleSort,
    update,
    reset,
  }
}
