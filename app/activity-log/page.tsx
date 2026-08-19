"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { TableEmptyRow, TableSkeletonRows } from "@/components/common/table-states"
import { TablePagination } from "@/components/common/table-pagination"
import {
  AuditLogFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditLogFilterState,
} from "@/components/activity-log/audit-log-filters"
import { getLogEntries } from "@/lib/log-tracking-client"
import type { LogTrackingAction, LogTrackingModule } from "@/types/log-tracking"
import { useAuthStore } from "@/stores/auth-store"
import { useDepartments } from "@/hooks/use-departments"
import { formatDateTime } from "@/lib/date-utils"
import { RefreshCw, ScrollText, ShieldAlert } from "lucide-react"
import { toast } from "sonner"

const COLS = 6
const PER_PAGE = 20

/** Denials and failed sign-ins are what an incident looks like — they get the destructive tone. */
const TONE: Record<string, string> = {
  login_failed: "border-red-300 text-red-700",
  access_denied: "border-red-300 text-red-700",
  delete: "border-red-300 text-red-700",
  login_success: "border-green-300 text-green-700",
  create: "border-green-300 text-green-700",
  approve: "border-green-300 text-green-700",
}

const label = (v: string) => v.replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase())

export default function ActivityLogPage() {
  const user = useAuthStore(s => s.user)
  const isSuperAdmin = user?.accessLevel === "super_admin"
  const { data: departmentsData } = useDepartments()

  const [logs, setLogs] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [filters, setFilters] = useState<AuditLogFilterState>(EMPTY_AUDIT_FILTERS)

  const departments: string[] = useMemo(() => {
    const list = (departmentsData as any)?.data?.departments ?? (departmentsData as any)?.data ?? []
    return Array.isArray(list) ? list.map((d: any) => d.name).filter(Boolean) : []
  }, [departmentsData])

  const load = useCallback(async (targetPage: number) => {
    try {
      const res = await getLogEntries(
        filters.module === "all" ? undefined : (filters.module as LogTrackingModule),
        undefined,
        {
          page: targetPage,
          limit: PER_PAGE,
          sortBy: "createdAt",
          sortOrder: "desc",
          ...(filters.action !== "all" && { action: filters.action as LogTrackingAction }),
          // Sent only by a super admin. The API pins everyone else to their own department
          // regardless, so these can never widen a scope.
          ...(isSuperAdmin && filters.department !== "all" && { department: filters.department }),
          ...(isSuperAdmin &&
            filters.userAccessLevel !== "all" && { userAccessLevel: filters.userAccessLevel }),
          ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
          ...(filters.dateTo && { dateTo: filters.dateTo }),
        }
      )
      if (!res.success) throw new Error(res.message || "Failed to load the activity log")
      setLogs(res.data?.logs ?? [])
      setTotalPages(res.data?.pagination.totalPages ?? 1)
      setTotalCount(res.data?.pagination.totalCount ?? 0)
      setPage(res.data?.pagination.currentPage ?? targetPage)
    } catch (error: any) {
      toast.error(error?.message || "Could not load the activity log")
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [filters, isSuperAdmin])

  useEffect(() => {
    setIsLoading(true)
    load(1)
  }, [load])

  const scopeNote = isSuperAdmin
    ? "All departments"
    : `${user?.department ?? "Your department"} only`

  return (
      <PageLayout>
        <PageHeader>
          <div className="flex mt-4 justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Activity Log</h1>
              <p className="text-muted-foreground">
                Sign-ins, permission denials and record changes — {scopeNote}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setIsRefreshing(true); load(page) }}
                disabled={isRefreshing}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </PageHeader>

        <PageContent>
          <div className="space-y-4">
            <AuditLogFilters
              filters={filters}
              onChange={setFilters}
              onClear={() => setFilters(EMPTY_AUDIT_FILTERS)}
              departments={departments}
              isSuperAdmin={!!isSuperAdmin}
            />

            <p className="text-sm text-muted-foreground">
              {isLoading ? "Loading…" : `${totalCount} entr${totalCount === 1 ? "y" : "ies"}`}
            </p>

            <Card className="glass-card">
              <CardContent className="p-0">
                <div className="glass-table overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>Who</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Action</TableHead>
                        <TableHead>Module</TableHead>
                        <TableHead>Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoading ? (
                        <TableSkeletonRows rows={8} colSpan={COLS} />
                      ) : logs.length === 0 ? (
                        <TableEmptyRow
                          colSpan={COLS}
                          icon={<ScrollText className="h-8 w-8 text-muted-foreground" />}
                          message="No activity matches these filters"
                        />
                      ) : (
                        logs.map((log: any) => (
                          <TableRow key={log.id || log._id}>
                            <TableCell className="whitespace-nowrap text-sm">
                              {formatDateTime(log.createdAt)}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{log.userName}</div>
                              <div className="text-xs text-muted-foreground">{log.userEmail}</div>
                            </TableCell>
                            <TableCell className="text-sm">{log.userDepartment}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`w-fit ${TONE[log.action] ?? "border-border"}`}
                              >
                                {log.action === "access_denied" && (
                                  <ShieldAlert className="mr-1 h-3 w-3" />
                                )}
                                {label(log.action)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm">{label(log.module)}</TableCell>
                            <TableCell className="max-w-md">
                              <div className="text-sm">{log.actionDescription}</div>
                              {log.metadata?.ipAddress && log.metadata.ipAddress !== "unknown" && (
                                <div className="text-xs text-muted-foreground">
                                  IP {log.metadata.ipAddress}
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {totalPages > 1 && (
              <TablePagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={p => { setIsLoading(true); load(p) }}
              />
            )}
          </div>
        </PageContent>
      </PageLayout>
  )
}
