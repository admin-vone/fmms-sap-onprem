"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { FilterBar } from "@/components/common/filter-bar"
import { Label } from "@/components/ui/label"
import { Plus, Search, Calendar, Clock, AlertTriangle, CheckCircle, Users, TrendingUp, FileBarChart, Activity } from "lucide-react"
import { useMaintenanceStore } from "@/stores/maintenance-store"
import {
  useMaintenanceSchedules,
  useMaintenanceRecords,
  useMaintenanceStats,
} from "@/hooks/use-maintenance"
import { filterSchedules, filterRecords, calculateStats } from "@/lib/domain/maintenance/filters"
import type { MaintenanceSchedule, MaintenanceRecord } from "@/types/maintenance"
import { useAuthStore } from "@/stores/auth-store"
import { MaintenanceScheduleForm } from "@/components/maintenance/maintenance-schedule-form"
import { MaintenanceRecordForm } from "@/components/maintenance/maintenance-record-form"
import { MaintenanceScheduleTable } from "@/components/maintenance/maintenance-schedule-table"
import { MaintenanceRecordTable } from "@/components/maintenance/maintenance-record-table"
import { MaintenanceStats } from "@/components/maintenance/maintenance-stats"
import { MaintenanceOverallReport } from "@/components/maintenance/maintenance-overall-report"
import { MaintenanceDateFilter } from "@/components/maintenance/maintenance-date-filter"
import { LogTrackingTab } from "@/components/common/log-tracking-tab"

export default function MaintenancePage() {
  const {
    searchTerm,
    statusFilter,
    priorityFilter,
    frequencyFilter,
    dateFilter,
    setSearchTerm,
    setStatusFilter,
    setPriorityFilter,
    setFrequencyFilter,
    setDateFilter,
  } = useMaintenanceStore()

  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState("schedules")
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false)
  const [recordsCurrentPage, setRecordsCurrentPage] = useState(1)

  const { data: schedulesData, isLoading: isLoadingSchedules } = useMaintenanceSchedules()
  const { data: recordsData, isLoading: isLoadingRecords } = useMaintenanceRecords({
    page: recordsCurrentPage,
    limit: 50,
    dateFilter,
  })
  const { data: statsData } = useMaintenanceStats()

  const schedules: MaintenanceSchedule[] = schedulesData?.data?.schedules ?? []
  const records: MaintenanceRecord[] = recordsData?.data?.records ?? []
  const isLoading = isLoadingSchedules || isLoadingRecords

  const recordsPagination = recordsData?.data?.pagination ?? {
    currentPage: 1,
    totalPages: 1,
    totalCount: records.length,
    hasNext: false,
    hasPrevious: false,
  }

  // The API owns the stats; the local calculation is the fallback it always was.
  const stats = statsData?.data ?? calculateStats(schedules, records)

  // Derived, never stored. The store used to keep `filteredSchedules`/`filteredRecords` and refresh
  // them from inside a set() recipe, where the write was discarded — the page only got away with it
  // by re-running the filter from an effect. A useMemo cannot have that bug.
  const filteredSchedules = useMemo(
    () => filterSchedules(schedules, { searchTerm, statusFilter, priorityFilter, frequencyFilter }),
    [schedules, searchTerm, statusFilter, priorityFilter, frequencyFilter]
  )

  const filteredRecords = useMemo(
    () => filterRecords(records, { searchTerm, statusFilter, dateFilter }),
    [records, searchTerm, statusFilter, dateFilter]
  )

  // Apply filters when tab changes
  useEffect(() => {
    if (activeTab === "schedules") {
      // Reset record-specific filters when switching to schedules
      if (statusFilter === "verified" || statusFilter === "pending" || statusFilter === "in_progress") {
        setStatusFilter("all")
      }
    } else {
      // Reset schedule-specific filters when switching to records
      if (statusFilter === "active" || statusFilter === "overdue" || statusFilter === "paused") {
        setStatusFilter("all")
      }
    }
  }, [activeTab, statusFilter, setStatusFilter])

  const isAdmin = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'

  // Pagination handlers
  const handleRecordsPageChange = (page: number) => {
    setRecordsCurrentPage(page)
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex mt-4 justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Maintenance Schedules</h1>
            <p className="text-muted-foreground">
              Manage maintenance schedules and track completion records
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsReportDialogOpen(true)}>
              <FileBarChart className="mr-2 h-4 w-4" />
              Generate Report
            </Button>
            {isAdmin && (
              <MaintenanceScheduleForm
                trigger={
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Schedule Maintenance
                  </Button>
                }
              />
            )}
          </div>
        </div>

      </PageHeader>

      <PageContent>
        {/* Stats and filters scroll WITH the table. They used to live in PageHeader, which is
            the fixed region — so on this module alone the whole block stayed pinned and only the
            table moved, unlike every other list page. Only the title stays fixed. */}
        {/* Stats Cards */}
        <MaintenanceStats stats={stats} />

        {/* Search and Filters — shared FilterBar so the layout matches /employees */}
        <FilterBar
          search={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by title, description, asset..."
          activeCount={[
            searchTerm !== "",
            statusFilter !== "all",
            priorityFilter !== "all",
            frequencyFilter !== "all",
            dateFilter !== "all",
          ].filter(Boolean).length}
          onClear={() => {
            setSearchTerm("")
            setStatusFilter("all")
            setPriorityFilter("all")
            setFrequencyFilter("all")
            setDateFilter("all")
          }}
          columns="md:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-2">
            <Label className="text-sm font-medium">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {activeTab === "schedules" ? (
                  <>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                  </>
                ) : (
                  <>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="pending">Pending Verification</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>

          {activeTab === "schedules" && (
            <>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Priority</Label>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger><SelectValue placeholder="Priority" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priority</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Frequency</Label>
                <Select value={frequencyFilter} onValueChange={setFrequencyFilter}>
                  <SelectTrigger><SelectValue placeholder="Frequency" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Frequencies</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="annually">Annually</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          {activeTab === "records" && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">Date</Label>
              <MaintenanceDateFilter value={dateFilter} onChange={setDateFilter} />
            </div>
          )}
        </FilterBar>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="schedules" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Schedules ({filteredSchedules.length})
            </TabsTrigger>
            <TabsTrigger value="records" className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Records ({filteredRecords.length})
            </TabsTrigger>
            <TabsTrigger value="activity-log" className="flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Activity Log
            </TabsTrigger>
          </TabsList>

          <TabsContent value="schedules" className="space-y-4">
            <MaintenanceScheduleTable
              schedules={filteredSchedules}
              isLoading={isLoading}
              isAdmin={isAdmin}
            />
          </TabsContent>

          <TabsContent value="records" className="space-y-4">
            <MaintenanceRecordTable
              records={filteredRecords}
              isLoading={isLoading}
              isAdmin={isAdmin}
              pagination={recordsPagination}
              onPageChange={handleRecordsPageChange}
            />
          </TabsContent>

          <TabsContent value="activity-log" className="space-y-4">
            <LogTrackingTab 
              module="maintenance"
              className="mt-4"
            />
          </TabsContent>
        </Tabs>

        {/* Overall Maintenance Report Dialog */}
        <MaintenanceOverallReport
          isOpen={isReportDialogOpen}
          onClose={() => setIsReportDialogOpen(false)}
        />
      </PageContent>
    </PageLayout>
  )
} 