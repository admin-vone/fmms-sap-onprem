'use client'

/**
 * The SAP stock table.
 *
 * Two deliberate display rules:
 *  - Quantity and moving price render SAP's VERBATIM string, never a parsed number. OData V2
 *    sends decimals as strings ('2.00000', '206.10') and re-formatting them would misrepresent a
 *    client's stock figures. (Stock VALUE is different — it is computed by us, not sent by SAP,
 *    so it is formatted for readability via formatStockValue.)
 *  - The quantity header carries an "unrestricted" qualifier, because the blocked/QI semantics are
 *    still unresolved (TYJ's snapshot and the live read disagree for the N95 filter).
 */

import { memo } from 'react'
import { ArrowDown, ArrowUp, Boxes, Link2, Link2Off } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableEmptyRow, TableSkeletonRows } from '@/components/common/table-states'
import { STOCK_TYPE_LABELS } from '@/lib/sap/stock-type-labels'
import type { SapStockRowView } from '@/lib/sap-stock-api'
import type { SortKey } from '@/hooks/use-sap-parts-filters'

const COLUMN_COUNT = 8

/**
 * ONE money formatter for the module. The summary tile and the table row previously formatted the
 * same value two different ways, which makes eyeball-reconciliation against SAP harder — the exact
 * job this screen exists to do.
 */
export function formatStockValue(value: number): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

interface SapPartsTableProps {
  rows: SapStockRowView[]
  isLoading: boolean
  /** True while a new page/sort/filter is in flight but previous rows are still shown. */
  isRefreshing?: boolean
  /** Whether any filter is active — decides which empty message is honest. */
  isFiltered?: boolean
  sort: SortKey
  dir: 'asc' | 'desc'
  onSort: (key: SortKey) => void
  onRowClick: (row: SapStockRowView) => void
}

interface SortableHeadProps {
  label: string
  sortKey: SortKey
  active: SortKey
  dir: 'asc' | 'desc'
  onSort: (key: SortKey) => void
  className?: string
}

function SortableHead({ label, sortKey, active, dir, onSort, className }: SortableHeadProps) {
  const isActive = active === sortKey
  return (
    // aria-sort belongs on the columnheader (the <th>), not on a button inside it — ARIA ignores
    // it anywhere else, which left screen-reader users with no indication of sort state at all.
    <TableHead
      className={className}
      aria-sort={isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
        // The arrows are aria-hidden, so without this the button announces only its label.
        aria-label={`Sort by ${label}, currently ${isActive ? (dir === 'asc' ? 'ascending' : 'descending') : 'unsorted'}`}
      >
        {label}
        {isActive && (dir === 'asc'
          ? <ArrowUp className="h-3 w-3" aria-hidden />
          : <ArrowDown className="h-3 w-3" aria-hidden />)}
      </button>
    </TableHead>
  )
}

function SapPartsTableComponent({ rows, isLoading, isRefreshing = false, isFiltered = false, sort, dir, onSort, onRowClick }: SapPartsTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead label="Material" sortKey="material" active={sort} dir={dir} onSort={onSort} />
            <TableHead>Description</TableHead>
            <SortableHead label="Plant" sortKey="plant" active={sort} dir={dir} onSort={onSort} />
            <SortableHead label="Storage loc." sortKey="storageLocation" active={sort} dir={dir} onSort={onSort} />
            <TableHead>Stock type</TableHead>
            <SortableHead label="Unrestricted qty" sortKey="quantity" active={sort} dir={dir} onSort={onSort} className="text-right" />
            <SortableHead label="Value" sortKey="stockValue" active={sort} dir={dir} onSort={onSort} className="text-right" />
            <TableHead>FMMS part</TableHead>
          </TableRow>
        </TableHeader>

        {/* Dim + disable while a new page loads. With keepPreviousData, `isLoading` is false on
            every page change after the first, so without this the screen does not change at all
            when the user clicks page 2 — which reads as "the button didn't work". */}
        <TableBody className={isRefreshing ? 'pointer-events-none opacity-60' : undefined} aria-busy={isRefreshing}>
          {isLoading ? (
            <TableSkeletonRows rows={8} colSpan={COLUMN_COUNT} />
          ) : rows.length === 0 ? (
            <TableEmptyRow
              colSpan={COLUMN_COUNT}
              icon={<Boxes className="h-8 w-8 text-slate-300" />}
              message={isFiltered
                ? 'No SAP stock rows match these filters.'
                : 'No SAP stock has been synced yet.'}
            />
          ) : (
            rows.map((row) => (
              <TableRow key={row.rowKey}>
                {/*
                  The interactive element is a real <button> INSIDE the row, not an onClick on the
                  <tr>. A bare clickable <tr> is unreachable by keyboard (no tabIndex, no key
                  handler) and leaves document.activeElement as <body>, so closing the dialog
                  dumps focus to the top of the page instead of returning it here.
                */}
                <TableCell className="font-mono text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onRowClick(row)}
                    className="rounded underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                    aria-label={`View details for material ${row.material}`}
                  >
                    {row.material}
                  </button>
                </TableCell>
                <TableCell className="max-w-[260px] truncate text-foreground" title={row.description ?? undefined}>
                  {row.description ?? <span className="text-slate-400">—</span>}
                </TableCell>
                <TableCell>{row.plant}</TableCell>
                <TableCell>{row.storageLocation}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal">
                    {STOCK_TYPE_LABELS[row.stockType] ?? row.stockType}
                  </Badge>
                </TableCell>
                {/* Tabular numerals so quantity columns align; SAP's own string, unmodified. */}
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {row.quantity} <span className="text-muted-foreground">{row.baseUnit}</span>
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {row.stockValue === null
                    ? <span className="text-slate-400">—</span>
                    : <>{formatStockValue(row.stockValue)}{row.currency ? <span className="text-muted-foreground"> {row.currency}</span> : null}</>}
                </TableCell>
                <TableCell>
                  {row.linkedPart ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{row.linkedPart.partNumber}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                      <Link2Off className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Not in FMMS
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

export const SapPartsTable = memo(SapPartsTableComponent)
