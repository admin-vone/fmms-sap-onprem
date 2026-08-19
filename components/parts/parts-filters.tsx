import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command"
import { ScrollArea } from "@/components/ui/scroll-area"
import { FilterBar } from "@/components/common/filter-bar"
import { Search } from "lucide-react"
import { useState, type Dispatch, type SetStateAction } from "react"

/**
 * The parts inventory filter bar.
 *
 * Built on the shared `FilterBar` so it matches /employees: search on the left, a Filters toggle
 * beside it, controls hidden in a collapsible panel. It used to be an always-open card with the
 * search box buried inside as just another grid cell.
 */
interface PartsFiltersProps {
  searchTerm: string
  setSearchTerm: Dispatch<SetStateAction<string>>
  departmentFilter: string
  setDepartmentFilter: Dispatch<SetStateAction<string>>
  uniqueDepartments: string[]
  categoryFilter: string
  setCategoryFilter: Dispatch<SetStateAction<string>>
  uniqueCategories: string[]
  locationFilter: string
  setLocationFilter: Dispatch<SetStateAction<string>>
  uniqueLocations: string[]
  /** Server-side search for the location list — see the combobox below. */
  locationSearch: string
  setLocationSearch: Dispatch<SetStateAction<string>>
  stockFilter: string
  setStockFilter: Dispatch<SetStateAction<string>>
  showVendorColumns: boolean
  setShowVendorColumns: Dispatch<SetStateAction<boolean>>
}

export function PartsFilters({
  searchTerm, setSearchTerm,
  departmentFilter, setDepartmentFilter, uniqueDepartments,
  categoryFilter, setCategoryFilter, uniqueCategories,
  locationFilter, setLocationFilter, uniqueLocations,
  locationSearch, setLocationSearch,
  stockFilter, setStockFilter,
  showVendorColumns, setShowVendorColumns,
}: PartsFiltersProps) {
  const [locationOpen, setLocationOpen] = useState(false)

  const activeCount = [
    searchTerm !== "",
    departmentFilter !== "all",
    categoryFilter !== "all",
    locationFilter !== "all",
    stockFilter !== "all",
  ].filter(Boolean).length

  const clearAll = () => {
    setSearchTerm("")
    setDepartmentFilter("all")
    setCategoryFilter("all")
    setLocationFilter("all")
    // Also clear the location combobox's own search box — leaving text in it keeps the option list
    // filtered after "Clear" says everything was cleared.
    setLocationSearch("")
    setStockFilter("all")
  }

  return (
    <FilterBar
      className="mb-6"
      search={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search parts, locations..."
      activeCount={activeCount}
      onClear={clearAll}
      columns="md:grid-cols-2 lg:grid-cols-4"
    >
      <div className="space-y-2">
        <Label className="text-sm font-medium">Department</Label>
        <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
          <SelectTrigger><SelectValue placeholder="All departments" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {uniqueDepartments.map((dept) => (
              <SelectItem key={dept} value={dept}>{dept}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-medium">Category</Label>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {uniqueCategories.map((cat) => (
              <SelectItem key={cat} value={cat}>{cat}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-medium">Location</Label>
        {/* Searchable rather than a plain Select: options come from the locations master, which can
            grow well past what a dropdown can usefully list. Typing queries the server, so the list
            stays complete however many locations exist. */}
        <Popover open={locationOpen} onOpenChange={setLocationOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
              {locationFilter === "all"
                ? "All Locations"
                : locationFilter === "no_location"
                  ? "No Location Assigned"
                  : locationFilter}
              <Search className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[260px] p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                placeholder="Search locations..."
                value={locationSearch}
                onValueChange={setLocationSearch}
              />
              <CommandEmpty>No locations found.</CommandEmpty>
              <CommandGroup>
                <ScrollArea className="h-[220px]">
                  <CommandItem onSelect={() => { setLocationFilter("all"); setLocationOpen(false) }}>
                    All Locations
                  </CommandItem>
                  <CommandItem onSelect={() => { setLocationFilter("no_location"); setLocationOpen(false) }}>
                    No Location Assigned
                  </CommandItem>
                  {uniqueLocations.map((location) => (
                    <CommandItem
                      key={location}
                      onSelect={() => { setLocationFilter(location); setLocationOpen(false) }}
                    >
                      {location}
                    </CommandItem>
                  ))}
                </ScrollArea>
              </CommandGroup>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-medium">Stock Level</Label>
        <Select value={stockFilter} onValueChange={setStockFilter}>
          <SelectTrigger><SelectValue placeholder="All stock levels" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Stock Levels</SelectItem>
            <SelectItem value="low">Low Stock Only</SelectItem>
            <SelectItem value="normal">Normal Stock</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Not a filter — a column toggle. Kept in the panel so the search row stays as sparse as
          /employees, which is the layout being matched. */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Vendor Columns</Label>
        <Button
          variant={showVendorColumns ? "default" : "outline"}
          className="w-full"
          onClick={() => setShowVendorColumns(!showVendorColumns)}
        >
          {showVendorColumns ? "Hide Vendor" : "Show Vendor"}
        </Button>
      </div>
    </FilterBar>
  )
}
