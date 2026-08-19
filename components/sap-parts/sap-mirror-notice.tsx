'use client'

/**
 * OI-06 soft warning (owner decision 9, 19 Jul 2026).
 *
 * FMMS has five stock transaction types but only Issue and Receipt are mirrored to SAP. Transfer,
 * Adjustment and Scrap move stock in FMMS, never reach SAP, and are silently overwritten at the
 * next stock refresh — the two systems diverge with no error raised.
 *
 * The DEMO stance is to warn, not to block: those flows keep working exactly as they do today. The
 * PRODUCTION ruling (block / warn / split) is TYJ's OI-06 decision and is deliberately not
 * pre-empted here.
 *
 * Renders nothing unless the part is actually SAP-mirrored, so non-SAP parts see no change at all.
 */

import { memo } from 'react'
import { Info } from 'lucide-react'

interface SapMirrorNoticeProps {
  /** True when this part exists in SAP (matched on materialCode). */
  isSapMirrored: boolean
  /** Transfer / Adjustment / Scrap — the three types with no SAP posting. */
  transactionType: string
  className?: string
}

const UNSYNCED_TYPES = new Set(['transfer', 'adjustment', 'scrap'])

function SapMirrorNoticeComponent({ isSapMirrored, transactionType, className }: SapMirrorNoticeProps) {
  if (!isSapMirrored || !UNSYNCED_TYPES.has(transactionType)) return null

  return (
    <div
      className={`flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900 ${className ?? ''}`}
      role="note"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        This part is mirrored from SAP. This change stays in FMMS and will be overwritten at the next
        SAP refresh.
      </p>
    </div>
  )
}

export const SapMirrorNotice = memo(SapMirrorNoticeComponent)
