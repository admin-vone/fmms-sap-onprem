"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus, Search, Filter, Shield, AlertTriangle, FileText, Activity, ChevronLeft, ChevronRight } from "lucide-react"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { FilterBar } from "@/components/common/filter-bar"
import { Label } from "@/components/ui/label"
import { SafetyInspectionStats } from "@/components/safety-inspection/safety-inspection-stats"
// Lazy: opened on user action, so it must not sit in this route's first-load bundle.
import { SafetyInspectionScheduleTable } from "@/components/safety-inspection/safety-inspection-schedule-table"
import { SafetyInspectionRecordTableEnhanced } from "@/components/safety-inspection/safety-inspection-record-table-enhanced"
import { SafetyInspectionSchedulesReport } from "@/components/safety-inspection/safety-inspection-schedules-report"
import { LogTrackingTab } from "@/components/common/log-tracking-tab"
import { useSafetyInspectionStore } from "@/stores/safety-inspection-store"
import {
  useSafetyInspectionSchedules,
  useSafetyInspectionRecords,
  useSafetyInspectionStats,
} from "@/hooks/use-safety-inspection"
import { filterSchedules, filterRecords, calculateStats } from "@/lib/domain/safety-inspection/filters"
import { useDebounce } from "@/hooks/use-debounce"
import { useAuthStore } from "@/stores/auth-store"

export default function SafetyInspectionPage() {
  const { user } = useAuthStore()
  const {
    searchTerm,
    statusFilter,
    priorityFilter,
    riskLevelFilter,
    frequencyFilter,
    complianceFilter,
    currentPage,
    setSearchTerm,
    setStatusFilter,
    setPriorityFilter,
    setRiskLevelFilter,
    setFrequencyFilter,
    setComplianceFilter,
    setCurrentPage,
    setScheduleDialogOpen,
    setSelectedSchedule,
    clearFilters,
  } = useSafetyInspectionStore()

  const [activeTab, setActiveTab] = useState("schedules")
  const [isReportOpen, setIsReportOpen] = useState(false)
  const isAdmin = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'

  // The search term is debounced before it reaches the query key — the old code fired the fetch from
  // a bare setTimeout(300) on every keystroke, which raced itself.
  const debouncedSearchTerm = useDebounce(searchTerm, 300)

  // The API filters server-side; the query key carries the terms, so no imperative fetch is needed.
  const { schedules, isLoading: isLoadingSchedules, pagination } = useSafetyInspectionSchedules({
    page: currentPage,
    search: debouncedSearchTerm,
    status: statusFilter,
    priority: priorityFilter,
    riskLevel: riskLevelFilter,
    frequency: frequencyFilter,
  })

  const { records, isLoading: isLoadingRecords } = useSafetyInspectionRecords()
  const { data: statsData } = useSafetyInspectionStats()

  const isLoading = isLoadingSchedules || isLoadingRecords
  const stats = statsData ?? calculateStats(schedules, records)

  // Derived, never stored.
  const filteredSchedules = useMemo(
    () =>
      filterSchedules(schedules, {
        searchTerm,
        statusFilter,
        priorityFilter,
        riskLevelFilter,
        frequencyFilter,
      }),
    [schedules, searchTerm, statusFilter, priorityFilter, riskLevelFilter, frequencyFilter]
  )

  const filteredRecords = useMemo(
    () => filterRecords(records, { searchTerm, statusFilter, complianceFilter }),
    [records, searchTerm, statusFilter, complianceFilter]
  )

  // Pagination handlers
  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
  };

  const handlePreviousPage = () => {
    if (pagination.hasPrev) {
      handlePageChange(pagination.currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (pagination.hasNext) {
      handlePageChange(pagination.currentPage + 1);
    }
  };

  // Updated filter handlers to trigger API calls
  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  const handleStatusFilter = (value: string) => {
    setStatusFilter(value);
  };

  const handlePriorityFilter = (value: string) => {
    setPriorityFilter(value);
  };

  const handleRiskLevelFilter = (value: string) => {
    setRiskLevelFilter(value);
  };

  const handleFrequencyFilter = (value: string) => {
    setFrequencyFilter(value);
  };

  const getScheduleStatusOptions = () => {
    return ["active", "overdue", "completed", "inactive"]
  }

  const getRecordStatusOptions = () => {
    return ["completed", "in_progress", "failed"]
  }

  const getComplianceOptions = () => {
    return ["compliant", "non_compliant", "requires_attention"]
  }

  return (
    <PageLayout>
      {/* PageHeader must sit OUTSIDE PageContent — that is what keeps it fixed while the list
          scrolls, matching /tickets and /maintenance. */}
      <PageHeader>
        <div className="flex mt-4 items-center gap-3">
          <Shield className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Safety Inspection</h1>
            <p className="text-muted-foreground">Manage safety inspection schedules and track compliance records</p>
          </div>
        </div>
      </PageHeader>

      <PageContent>
      <div className="space-y-6">
        {/* Stats */}
        <SafetyInspectionStats stats={stats} isLoading={isLoading} />

        {/* Filters — shared FilterBar so the layout matches /employees */}
        <FilterBar
          search={searchTerm}
          onSearchChange={handleSearch}
          searchPlaceholder="Search inspections..."
          activeCount={[
            searchTerm !== "",
            statusFilter !== "all",
            priorityFilter !== "all",
            riskLevelFilter !== "all",
            complianceFilter !== "all",
            frequencyFilter !== "all",
          ].filter(Boolean).length}
          onClear={clearFilters}
          columns="md:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-2">
            <Label className="text-sm font-medium">Status</Label>
            <Select value={statusFilter} onValueChange={handleStatusFilter}>
              <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(activeTab === "schedules" ? getScheduleStatusOptions() : getRecordStatusOptions()).map((status) => (
                  <SelectItem key={status} value={status} className="capitalize">
                    {status.replace("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Priority</Label>
            <Select value={priorityFilter} onValueChange={handlePriorityFilter}>
              <SelectTrigger><SelectValue placeholder="All priorities" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All priorities</SelectItem>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">
              {activeTab === "schedules" ? "Risk Level" : "Compliance"}
            </Label>
            {activeTab === "schedules" ? (
              <Select value={riskLevelFilter} onValueChange={handleRiskLevelFilter}>
                <SelectTrigger><SelectValue placeholder="All risk levels" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All risk levels</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Select value={complianceFilter} onValueChange={setComplianceFilter}>
                <SelectTrigger><SelectValue placeholder="All compliance" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All compliance</SelectItem>
                  {getComplianceOptions().map((compliance) => (
                    <SelectItem key={compliance} value={compliance} className="capitalize">
                      {compliance.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {activeTab === "schedules" && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">Frequency</Label>
              <Select value={frequencyFilter} onValueChange={handleFrequencyFilter}>
                <SelectTrigger><SelectValue placeholder="All frequencies" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All frequencies</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annually">Annually</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </FilterBar>

        {/* Main Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="schedules" className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                Schedules ({filteredSchedules.length})
              </TabsTrigger>
              <TabsTrigger value="records" className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Records ({filteredRecords.length})
              </TabsTrigger>
              <TabsTrigger value="activity-log" className="flex items-center gap-2">
                <Activity className="h-4 w-4" />
                Activity Log
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-3">
              {activeTab === "schedules" && (
                <Button 
                  onClick={() => setIsReportOpen(true)}
                  variant="outline"
                  disabled={filteredSchedules.length === 0}
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Generate Report
                </Button>
              )}
              {isAdmin && activeTab === "schedules" && (
                // Just the BUTTON — the form itself is mounted once, by the schedule table.
                //
                // It used to be mounted here as well, and both copies were bound to the single
                // store flag `isScheduleDialogOpen`, so opening either rendered BOTH: this one with
                // no `schedule` prop (titled "Create") and the table's with `selectedSchedule`
                // (titled "Edit"), stacked on top of each other. Worse, `selectedSchedule` was never
                // cleared when an edit closed — so clicking "Create Schedule" afterwards surfaced
                // the still-bound Edit dialog and submitted a PUT. The user thought they were adding
                // a schedule and silently overwrote an existing one.
                //
                // One mount, one flag, and clearing the selection here makes it open for create.
                <Button
                  onClick={() => {
                    setSelectedSchedule(null)
                    setScheduleDialogOpen(true)
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Schedule
                </Button>
              )}
            </div>
          </div>

          {/* Content Tabs */}
          <TabsContent value="schedules" className="space-y-6">
            <SafetyInspectionScheduleTable 
              schedules={filteredSchedules}
              isLoading={isLoading}
              isAdmin={isAdmin}
            />
            
            {/* Pagination Controls */}
            {pagination.totalPages > 1 && filteredSchedules.length > 0 && (
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground">
                  Showing {((pagination.currentPage - 1) * 50) + 1} to {Math.min(pagination.currentPage * 50, pagination.totalCount)} of {pagination.totalCount} schedules
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePreviousPage}
                    disabled={!pagination.hasPrev}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  
                  <div className="flex items-center space-x-1">
                    {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                      const pageNum = Math.max(1, Math.min(pagination.totalPages - 4, pagination.currentPage - 2)) + i;
                      if (pageNum > pagination.totalPages) return null;
                      
                      return (
                        <Button
                          key={pageNum}
                          variant={pageNum === pagination.currentPage ? "default" : "outline"}
                          size="sm"
                          onClick={() => handlePageChange(pageNum)}
                          className="w-8 h-8 p-0"
                        >
                          {pageNum}
                        </Button>
                      );
                    })}
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleNextPage}
                    disabled={!pagination.hasNext}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="records" className="space-y-6">
            <SafetyInspectionRecordTableEnhanced 
              records={filteredRecords}
              schedules={filteredSchedules}
              isLoading={isLoading}
              isAdmin={isAdmin}
            />
          </TabsContent>

          <TabsContent value="activity-log" className="space-y-6">
            <LogTrackingTab module="safety-inspection" className="mt-4" />
          </TabsContent>
        </Tabs>

        {/* Safety Inspection Schedules Report */}
        {isReportOpen && (
          <SafetyInspectionSchedulesReport
            onClose={() => setIsReportOpen(false)}
            filters={{ searchTerm, statusFilter, priorityFilter, riskLevelFilter, frequencyFilter }}
          />
        )}
      </div>
      </PageContent>
    </PageLayout>
  )
}