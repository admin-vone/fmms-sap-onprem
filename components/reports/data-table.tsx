'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * The one table shape the Reports tabs use for their supporting lists.
 *
 * Five tabs each hand-rolled a list — three as `<table>`, two as stacks of flex rows, with different
 * empty states and two of them rendering `undefined` into a cell when a field was absent. This gives
 * them one shape, one skeleton and one empty state, and it never prints the word "undefined".
 */

export interface DataColumn {
  key: string
  label: string
  align?: 'left' | 'right'
  /** Returns a colour for the cell text — used to carry status/condition meaning. */
  tone?: (value: unknown, row: any) => string
  /** Formats the cell; defaults to a locale number or the raw string. */
  format?: (value: unknown, row: any) => string
}

interface DataTableProps {
  title: string
  description?: string
  rows: any[]
  columns: DataColumn[]
  loading?: boolean
  emptyMessage?: string
  /** Caps very long lists; the caption then says what was withheld rather than silently truncating. */
  maxRows?: number
  className?: string
}

/** `0` and `false` are real values and must survive; only absence becomes a dash. */
function display(value: unknown, column: DataColumn, row: any): string {
  if (column.format) return column.format(value, row)
  if (value === null || value === undefined || String(value).trim() === '') return '—'
  if (typeof value === 'number') return value.toLocaleString()
  return String(value)
}

export function DataTable({
  title,
  description,
  rows,
  columns,
  loading = false,
  emptyMessage = 'Nothing recorded for this period',
  maxRows = 8,
  className,
}: DataTableProps) {
  const shown = rows.slice(0, maxRows)
  const withheld = rows.length - shown.length

  return (
    <section className={cn('glass-card rounded-xl border border-border', className)}>
      <header className="px-4 pt-4 pb-3">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </header>

      <div className="px-2 pb-3">
        {loading ? (
          <div className="space-y-2 px-2 pb-2" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                {columns.map((col) => (
                  <div
                    key={col.key}
                    className="h-8 flex-1 animate-pulse rounded bg-muted"
                    style={{ animationDelay: `${i * 70}ms` }}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="flex min-h-[132px] items-center justify-center rounded-lg border border-dashed border-border/70 bg-muted/20 px-6 text-center">
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={cn(
                        'px-2 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground',
                        col.align === 'right' ? 'text-right' : 'text-left',
                      )}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={row.id ?? i} className="border-b border-border/50 last:border-0 hover:bg-muted/40">
                    {columns.map((col) => {
                      const value = row?.[col.key]
                      const tone = col.tone?.(value, row)
                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'px-2 py-2.5 tabular-nums',
                            col.align === 'right' ? 'text-right' : 'text-left',
                            !tone && 'text-foreground',
                          )}
                          style={tone ? { color: tone } : undefined}
                        >
                          {display(value, col, row)}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {withheld > 0 && (
              <p className="px-2 pt-2 text-xs text-muted-foreground">
                Showing {shown.length} of {rows.length}. The full list is in the generated report.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
