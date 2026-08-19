"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Filter } from "lucide-react"

export interface AuditLogFilterState {
  module: string
  action: string
  department: string
  userAccessLevel: string
  dateFrom: string
  dateTo: string
}

export const EMPTY_AUDIT_FILTERS: AuditLogFilterState = {
  module: "all",
  action: "all",
  department: "all",
  userAccessLevel: "all",
  dateFrom: "",
  dateTo: "",
}

const MODULES = [
  "auth", "parts", "assets", "tickets", "employees", "locations", "departments",
  "maintenance", "safety-inspection", "daily-log-activities", "meeting-minutes",
  "stock-transactions",
]

const ACTIONS = [
  "login_success", "login_failed", "logout", "access_denied",
  "create", "update", "delete", "status_change", "assign", "unassign",
  "approve", "reject", "complete", "cancel",
]

const label = (v: string) => v.replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase())

/**
 * Canonical filter shape per DESIGN.md §2.3: extracted component, titled glass-card, one responsive
 * grid, explicit Clear.
 *
 * The department and access-level controls render for a super admin only — everyone else is pinned
 * to their own department by the API, so showing the controls would offer a filter that cannot do
 * anything. The API enforces the pin regardless of what this sends.
 */
export function AuditLogFilters({
  filters,
  onChange,
  onClear,
  departments,
  isSuperAdmin,
}: {
  filters: AuditLogFilterState
  onChange: (next: AuditLogFilterState) => void
  onClear: () => void
  departments: string[]
  isSuperAdmin: boolean
}) {
  const set = (k: keyof AuditLogFilterState, v: string) => onChange({ ...filters, [k]: v })

  return (
    <Card className="glass-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Filter className="h-4 w-4" />
          Filters
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1.5">
            <Label className="text-xs">Module</Label>
            <Select value={filters.module} onValueChange={v => set("module", v)}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All modules</SelectItem>
                {MODULES.map(m => <SelectItem key={m} value={m}>{label(m)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Action</Label>
            <Select value={filters.action} onValueChange={v => set("action", v)}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                {ACTIONS.map(a => <SelectItem key={a} value={a}>{label(a)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {isSuperAdmin && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Department</Label>
                <Select value={filters.department} onValueChange={v => set("department", v)}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    {departments.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Access level</Label>
                <Select
                  value={filters.userAccessLevel}
                  onValueChange={v => set("userAccessLevel", v)}
                >
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All access levels</SelectItem>
                    <SelectItem value="super_admin">Super Admin</SelectItem>
                    <SelectItem value="department_admin">Department Admin</SelectItem>
                    <SelectItem value="normal_user">Normal User</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs">From</Label>
            <Input
              type="date"
              className="h-8"
              value={filters.dateFrom}
              onChange={e => set("dateFrom", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">To</Label>
            <Input
              type="date"
              className="h-8"
              value={filters.dateTo}
              onChange={e => set("dateTo", e.target.value)}
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <Button variant="outline" size="sm" onClick={onClear}>
            Clear Filters
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
