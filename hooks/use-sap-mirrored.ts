'use client'

import { useQueries } from '@tanstack/react-query'
import { sapStockApi } from '@/lib/sap-stock-api'
import { sapKeys } from '@/hooks/use-sap-stock'
import { useSapEnabled } from '@/hooks/use-sap-stock'

/**
 * Which of these FMMS material codes exist in the SAP mirror.
 *
 * Feeds the OI-06 soft warning (owner decision 9, 19 Jul 2026): Transfer, Adjustment and Scrap move
 * stock in FMMS but never reach SAP, so for a SAP-mirrored part the next stock refresh silently
 * overwrites the change and the two systems diverge with no error.
 *
 * Read-only lookup on the confirmed match key (SAP `Material` <-> FMMS `materialCode`, PLAN.md §2).
 * It does NOT merge SAP data into the part record — that is IT-06 and still undecided.
 *
 * Fails closed: SAP disabled, mirror empty or request failed all yield "not mirrored", so the
 * notice simply does not appear rather than warning about something it cannot confirm.
 */
export function useSapMirrored(materialCodes: string[]): Set<string> {
  const { data: sapEnabled } = useSapEnabled()

  // Distinct, non-empty, and stable-ordered so the query keys do not churn on every keystroke.
  const codes = Array.from(new Set(materialCodes.filter((c) => c && c.trim()))).sort()

  const results = useQueries({
    queries: codes.map((code) => ({
      queryKey: sapKeys.list(`mirrored:${code}`),
      queryFn: async () => {
        const res = await sapStockApi.list(`material=${encodeURIComponent(code)}&limit=1`)
        return (res.rows?.length ?? 0) > 0
      },
      enabled: Boolean(sapEnabled),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  })

  const mirrored = new Set<string>()
  results.forEach((r, i) => {
    if (r.data === true) mirrored.add(codes[i]!)
  })
  return mirrored
}
