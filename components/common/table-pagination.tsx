"use client"

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { cn } from "@/lib/utils"

/**
 * The one table pagination control.
 *
 * The 5-page sliding window is copied verbatim from `components/maintenance/maintenance-record-table.tsx`,
 * which 5 modules already share byte-for-byte, so they migrate with no visual change.
 *
 * It also fixes a real bug at the one site that did NOT have a window:
 * `stock-transaction-list.tsx` rendered `Array.from({ length: totalPages })` — one <PaginationLink> per
 * page with no cap. At SAP goods-movement volumes (40,000 transactions at 20/page = 2,000 pages) that is
 * 2,000 DOM nodes on a single row. The window bounds it to 5.
 */
export interface TablePaginationProps {
  currentPage: number
  totalPages: number
  hasPrevious?: boolean
  hasNext?: boolean
  onPageChange: (page: number) => void
  className?: string
}

/** The window: at most 5 page links, clamped near the start and end. */
export function getPageWindow(currentPage: number, totalPages: number): number[] {
  return Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
    if (totalPages <= 5) return i + 1
    if (currentPage <= 3) return i + 1
    if (currentPage >= totalPages - 2) return totalPages - 4 + i
    return currentPage - 2 + i
  })
}

export function TablePagination({
  currentPage,
  totalPages,
  hasPrevious = currentPage > 1,
  hasNext = currentPage < totalPages,
  onPageChange,
  className,
}: TablePaginationProps) {
  if (totalPages <= 1) return null

  return (
    <div className={cn("flex justify-center", className)}>
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={() => onPageChange(currentPage - 1)}
              className={cn(!hasPrevious && "pointer-events-none opacity-50")}
            />
          </PaginationItem>

          {getPageWindow(currentPage, totalPages).map((page) => (
            <PaginationItem key={page}>
              <PaginationLink
                onClick={() => onPageChange(page)}
                isActive={page === currentPage}
              >
                {page}
              </PaginationLink>
            </PaginationItem>
          ))}

          <PaginationItem>
            <PaginationNext
              onClick={() => onPageChange(currentPage + 1)}
              className={cn(!hasNext && "pointer-events-none opacity-50")}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
