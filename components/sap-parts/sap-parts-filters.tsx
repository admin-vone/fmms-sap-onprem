'use client'

/**
 * Filters for the SAP Parts module.
 *
 * Modelled on `components/parts/parts-filters.tsx`, the canonical filter idiom in this repo
 * (extracted component, glass-card, titled header, explicit Clear Filters) so this module reads as
 * native rather than bolted on.
 *
 * The maxLength / inputMode bounds here mirror the server's zod schema. They are UX, not security —
 * the server is the real gate.
 */

import { memo } from 'react'
import { Search, X } from 'lucide-react'
import { FilterBar } from '@/components/common/filter-bar'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  MAX_QUANTITY_INPUT_LENGTH,
  MAX_SEARCH_LENGTH,
  type SapPartsFilters as SapPartsFiltersState,
} from '@/hooks/use-sap-parts-filters'

interface SapPartsFiltersProps {
  filters: SapPartsFiltersState
  isFiltered: boolean
  onSearchChange: (value: string) => void
  onQtyMinChange: (value: string) => void
  onQtyMaxChange: (value: string) => void
  onFilterChange: <K extends keyof SapPartsFiltersState>(key: K, value: SapPartsFiltersState[K]) => void
  onReset: () => void
}

function SapPartsFiltersComponent({
  filters,
  isFiltered,
  onSearchChange,
  onQtyMinChange,
  onQtyMaxChange,
  onFilterChange,
  onReset,
}: SapPartsFiltersProps) {
  return (
    <FilterBar
      search={filters.search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Search material or description..."
      activeCount={isFiltered ? 1 : 0}
      onClear={onReset}
      columns="md:grid-cols-2 lg:grid-cols-3"
    >
          <div className="space-y-1.5">
            <Label htmlFor="sap-stock-type">Stock type</Label>
            <Select
              value={filters.stockType}
              onValueChange={(value) => onFilterChange('stockType', value)}
            >
              <SelectTrigger id="sap-stock-type" className="h-8">
                <SelectValue placeholder="All stock types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stock types</SelectItem>
                <SelectItem value="01">Unrestricted</SelectItem>
                <SelectItem value="02">Quality inspection</SelectItem>
                <SelectItem value="03">Blocked</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sap-linked">FMMS part</Label>
            <Select
              value={filters.linked}
              onValueChange={(value) => onFilterChange('linked', value as SapPartsFiltersState['linked'])}
            >
              <SelectTrigger id="sap-linked" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All materials</SelectItem>
                <SelectItem value="linked">Linked to FMMS</SelectItem>
                <SelectItem value="unlinked">Not in FMMS</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sap-zero">Stock level</Label>
            <Select
              value={filters.zeroStock}
              onValueChange={(value) => onFilterChange('zeroStock', value as SapPartsFiltersState['zeroStock'])}
            >
              <SelectTrigger id="sap-zero" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any quantity</SelectItem>
                <SelectItem value="hide">In stock only</SelectItem>
                <SelectItem value="only">Zero stock only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sap-qty-min">Minimum quantity</Label>
            <Input
              id="sap-qty-min"
              value={filters.qtyMin}
              onChange={(event) => onQtyMinChange(event.target.value)}
              placeholder="0"
              inputMode="decimal"
              maxLength={MAX_QUANTITY_INPUT_LENGTH}
              className="h-8"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sap-qty-max">Maximum quantity</Label>
            <Input
              id="sap-qty-max"
              value={filters.qtyMax}
              onChange={(event) => onQtyMaxChange(event.target.value)}
              placeholder="No limit"
              inputMode="decimal"
              maxLength={MAX_QUANTITY_INPUT_LENGTH}
              className="h-8"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sap-page-size">Rows per page</Label>
            <Select
              value={String(filters.limit)}
              onValueChange={(value) => onFilterChange('limit', Number(value))}
            >
              <SelectTrigger id="sap-page-size" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>
    </FilterBar>
  )
}

export const SapPartsFilters = memo(SapPartsFiltersComponent)
