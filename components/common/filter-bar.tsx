"use client"

import { useState, type ReactNode } from "react"
import { Filter, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/**
 * The one search + filter bar.
 *
 * Layout is lifted verbatim from `app/employees/page.tsx`, which the owner named as the correct
 * one: a search box on the left, a "Filters" toggle beside it, and the filter controls hidden in a
 * collapsible panel underneath. Every other module showed its filters permanently expanded in a
 * card, which is why the pages did not match each other.
 *
 * Note: consolidating filter cards was previously REJECTED (STATE.md P8) because the stated
 * justification — control heights — was false and it was pure dedup. This exists for a different
 * reason: the owner asked for one consistent layout, which dedup alone never justified.
 */
interface FilterBarProps {
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string
  /** Drives the badge on the Filters button and whether Clear shows. Caller counts what it means. */
  activeCount?: number
  onClear?: () => void
  /** The filter controls. Omit entirely and the Filters button is not rendered. */
  children?: ReactNode
  /** Column count for the panel grid; default suits 3 controls. */
  columns?: string
  /** Extra controls that belong on the search row rather than in the panel. */
  actions?: ReactNode
  className?: string
}

export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Search...",
  activeCount = 0,
  onClear,
  children,
  columns = "md:grid-cols-3",
  actions,
  className,
}: FilterBarProps) {
  const [open, setOpen] = useState(false)

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            placeholder={searchPlaceholder}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            className="pl-10"
          />
        </div>

        {children ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(!open)}
            className="flex items-center gap-2"
            aria-expanded={open}
          >
            <Filter className="h-4 w-4" aria-hidden />
            Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-teal-500 px-2 py-0.5 text-xs text-white">{activeCount}</span>
            )}
          </Button>
        ) : null}

        {onClear && activeCount > 0 ? (
          <Button type="button" variant="ghost" onClick={onClear} className="flex items-center gap-2">
            <X className="h-4 w-4" aria-hidden />
            Clear
          </Button>
        ) : null}

        {actions}
      </div>

      {open && children ? (
        <div className={cn("grid grid-cols-1 gap-4 rounded-lg border bg-muted/30 p-4", columns)}>
          {children}
        </div>
      ) : null}
    </div>
  )
}
