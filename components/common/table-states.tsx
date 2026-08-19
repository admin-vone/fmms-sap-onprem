"use client"

import type { ReactNode } from "react"
import { TableCell, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * The loading and empty states for a data table.
 *
 * Both are copied from `components/stock-transactions/stock-transaction-list.tsx`, which was the best
 * existing implementation: the skeleton uses real <Skeleton> rows rather than a full-page spinner, and
 * the empty state is a row INSIDE the table, so the header stays mounted and the layout does not jump.
 *
 * `ticket-list-table.tsx` and `asset-list-table.tsx` had no loading state at all — they rendered an
 * empty table while fetching. They now show skeleton rows, which is a visible (and intended) change.
 */

export function TableSkeletonRows({
  rows = 5,
  colSpan,
}: {
  rows?: number
  colSpan: number
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRow key={i}>
          <TableCell colSpan={colSpan} className="py-3">
            <Skeleton className="h-10 w-full" />
          </TableCell>
        </TableRow>
      ))}
    </>
  )
}

export function TableEmptyRow({
  colSpan,
  icon,
  message,
  children,
}: {
  colSpan: number
  icon?: ReactNode
  message: string
  children?: ReactNode
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="text-center py-8">
        <div className="flex flex-col items-center gap-2">
          {icon}
          <p className="text-muted-foreground">{message}</p>
          {children}
        </div>
      </TableCell>
    </TableRow>
  )
}
