"use client"

import type { Dispatch, SetStateAction } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Search, Filter, X } from "lucide-react"

interface ShiftDetailsFiltersProps {
  searchTerm: string
  setSearchTerm: Dispatch<SetStateAction<string>>
  showFilters: boolean
  setShowFilters: Dispatch<SetStateAction<boolean>>
  hasActiveFilters: string | boolean
  clearFilters: () => void
  selectedStatus: string
  setSelectedStatus: Dispatch<SetStateAction<string>>
  selectedDepartment: string
  setSelectedDepartment: Dispatch<SetStateAction<string>>
  selectedShiftType: string
  setSelectedShiftType: Dispatch<SetStateAction<string>>
  selectedLocation: string
  isSuperAdmin: boolean
  user: any
  departments: any[]
  SHIFT_TYPES: { value: string; label: string }[]
}

export function ShiftDetailsFilters({
  searchTerm,
  setSearchTerm,
  showFilters,
  setShowFilters,
  hasActiveFilters,
  clearFilters,
  selectedStatus,
  setSelectedStatus,
  selectedDepartment,
  setSelectedDepartment,
  selectedShiftType,
  setSelectedShiftType,
  selectedLocation,
  isSuperAdmin,
  user,
  departments,
  SHIFT_TYPES,
}: ShiftDetailsFiltersProps) {
  return (
      <div className="space-y-4">
        {/* Search and Filter Toggle */}
        <div className="flex items-center space-x-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search employees..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <Button 
            variant="outline" 
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2"
          >
            <Filter className="h-4 w-4" />
            Filters
            {hasActiveFilters && <span className="bg-teal-500 text-white text-xs rounded-full px-2 py-0.5">
              {[searchTerm, selectedStatus !== "all", selectedDepartment !== "all", selectedShiftType !== "all", selectedLocation !== "all"].filter(Boolean).length}
            </span>}
          </Button>
          {hasActiveFilters && (
            <Button variant="ghost" onClick={clearFilters} className="flex items-center gap-2">
              <X className="h-4 w-4" />
              Clear
            </Button>
          )}
        </div>

        {/* Filter Section */}
        {showFilters && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Department</Label>
            <Select 
              value={selectedDepartment} 
              onValueChange={setSelectedDepartment}
              disabled={!isSuperAdmin}
            >
              <SelectTrigger>
                <SelectValue placeholder={isSuperAdmin ? "All departments" : user?.department || "Your department"} />
              </SelectTrigger>
              <SelectContent>
                {isSuperAdmin ? (
                  <>
                    <SelectItem value="all">All departments</SelectItem>
                    {departments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.name}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </>
                ) : (
                  <SelectItem value={user?.department || ""}>
                    {user?.department || "Your department"}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            {!isSuperAdmin && (
              <p className="text-xs text-muted-foreground">
                Showing only your department: {user?.department}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Shift Type</Label>
            <Select value={selectedShiftType} onValueChange={setSelectedShiftType}>
              <SelectTrigger>
                <SelectValue placeholder="All shift types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All shift types</SelectItem>
                {SHIFT_TYPES.map((shift) => (
                  <SelectItem key={shift.value} value={shift.value}>
                    {shift.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger>
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="on-leave">On Leave</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* <div className="space-y-2">
            <Label>Location</Label>
            <Select value={selectedLocation} onValueChange={setSelectedLocation}>
              <SelectTrigger>
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All locations</SelectItem>
                {uniqueLocations.map((loc) => (
                  <SelectItem key={loc} value={loc}>
                    {loc}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div> */}
        </div>
        )}
      </div>
  )
}
