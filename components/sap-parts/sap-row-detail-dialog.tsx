'use client'

/**
 * Full detail for one SAP stock row, including the ELEVEN-part composite key.
 *
 * The key is shown in full on purpose: it is the reason a material can appear more than once, and
 * during the demo it is the fastest way to answer "why are there two rows for this material?".
 */

import { memo } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/date-utils'
import { STOCK_TYPE_LABELS } from '@/lib/sap/stock-type-labels'
import type { SapStockRowView } from '@/lib/sap-stock-api'

interface SapRowDetailDialogProps {
  row: SapStockRowView | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={`truncate text-sm text-foreground ${mono ? 'font-mono text-xs' : ''}`}>
        {value === '' ? <span className="text-slate-400">—</span> : value}
      </dd>
    </div>
  )
}

function SapRowDetailDialogComponent({ row, open, onOpenChange }: SapRowDetailDialogProps) {
  if (!row) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{row.material}</DialogTitle>
          <DialogDescription>
            {row.description ?? 'No description available from SAP for this material.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Stock</h4>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Quantity" value={`${row.quantity} ${row.baseUnit}`} mono />
              <Field label="Moving price" value={row.movingPrice ? `${row.movingPrice} ${row.currency ?? ''}` : ''} mono />
              <Field
                label="Value"
                value={row.stockValue === null ? '' : `${row.stockValue.toFixed(2)} ${row.currency ?? ''}`}
                mono
              />
            </dl>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              SAP composite key
            </h4>
            <p className="mb-2 text-xs text-muted-foreground">
              SAP identifies a stock row by all of these together, which is why one material can
              appear on more than one row.
            </p>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Material" value={row.material} mono />
              <Field label="Plant" value={row.plant} />
              <Field label="Storage location" value={row.storageLocation} />
              <Field label="Batch" value={row.batch} mono />
              <Field label="Stock type" value={STOCK_TYPE_LABELS[row.stockType] ?? row.stockType} />
              <Field label="FMMS department" value={row.department ?? ''} />
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            {row.linkedPart ? (
              <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                Linked to FMMS part {row.linkedPart.partNumber}
              </Badge>
            ) : (
              <Badge variant="outline">Not present in FMMS</Badge>
            )}
            <span className="text-xs text-slate-400">
              Synced {formatDateTime(row.syncedAt)}
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export const SapRowDetailDialog = memo(SapRowDetailDialogComponent)
