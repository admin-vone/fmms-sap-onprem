"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RefreshCw, FileText, Printer, LayoutDashboard, Boxes, Wrench, Warehouse, Package, ArrowLeftRight } from "lucide-react"
import { OverviewTab } from "@/components/reports/overview-tab"
import { AssetsTab } from "@/components/reports/assets-tab"
import { MaintenanceTab } from "@/components/reports/maintenance-tab"
import { InventoryTab } from "@/components/reports/inventory-tab"
import { PartsTab } from "@/components/reports/parts-tab"
import { TransactionsTab } from "@/components/reports/transactions-tab"
import { apiClient, ApiError } from "@/lib/api"
import { toast } from "sonner"
import { openPrintWindow, writeSanitizedReport } from "@/lib/report-shell"
import { buildReportsHtml, type ReportSectionKey } from "@/components/reports/reports-export"
import { ReportBuilderDialog, type ReportBuildOptions } from "@/components/reports/report-builder-dialog"
import { useAuthStore } from "@/stores/auth-store"

/**
 * Reports.
 *
 * The page owns the period, the fetch and the print action; each tab owns its own charts and nothing
 * else. It used to own ten hardcoded datasets, six duplicated print buttons and a hand-rolled root
 * `div` that skipped `PageContent` — which is why the header scrolled away and no two tabs lined up.
 */

const TABS: Array<{ value: ReportSectionKey; label: string; short: string; icon: typeof LayoutDashboard }> = [
  { value: 'overview', label: 'Overview', short: 'Over', icon: LayoutDashboard },
  { value: 'assets', label: 'Assets', short: 'Assets', icon: Boxes },
  { value: 'maintenance', label: 'Maintenance', short: 'Maint', icon: Wrench },
  { value: 'inventory', label: 'Inventory', short: 'Inv', icon: Warehouse },
  { value: 'parts', label: 'Parts', short: 'Parts', icon: Package },
  { value: 'transactions', label: 'Transactions', short: 'Stock', icon: ArrowLeftRight },
]

const PERIODS = [
  { value: 'realtime', label: 'Last 24 hours' },
  { value: 'week', label: 'Last week' },
  { value: 'month', label: 'Last month' },
  { value: 'quarter', label: 'Last quarter' },
  { value: '6months', label: 'Last 6 months' },
  { value: 'year', label: 'Last year' },
]

export default function ReportsPage() {
  const { user } = useAuthStore()
  // "Last year" by default: TYJ's newest maintenance record is Nov 2025, so a 6-month window
  // opens the module on empty states even though the data is there.
  const [timeRange, setTimeRange] = useState("year")
  const [reportData, setReportData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState<ReportSectionKey>('overview')
  const [loadedTabs, setLoadedTabs] = useState<Set<string>>(new Set(['overview']))
  const [builderOpen, setBuilderOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)

  const fetchReportsData = useCallback(async (selectedTimeRange: string) => {
    try {
      setIsRefreshing(true)
      const data = await apiClient.get<any>(`/reports?timeRange=${selectedTimeRange}&type=overview`)
      if (!data.success) throw new Error(data.message || 'Invalid response format')
      setReportData(data.data)
      // A period change invalidates every tab's cached section, not just the visible one.
      setLoadedTabs(new Set(['overview']))
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        toast.error("Session expired", { description: "Please log in again to view reports." })
        return
      }
      console.error('Error fetching reports data:', error)
      toast.error("Could not load reports", { description: "The report data is unavailable. Try refreshing." })
      setReportData(EMPTY_REPORT)
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  const fetchTabData = useCallback(async (tabType: string, range: string) => {
    try {
      const data = await apiClient.get<any>(`/reports?timeRange=${range}&type=${tabType}`)
      if (!data.success) throw new Error(data.message || 'Invalid response format')
      setReportData((prev: any) => ({ ...prev, [tabType]: data.data }))
      setLoadedTabs((prev) => new Set(prev).add(tabType))
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        toast.error("Session expired", { description: "Please log in again to view reports." })
        return
      }
      console.error(`Error fetching ${tabType} data:`, error)
      toast.error(`Could not load ${tabType}`, { description: "That section is unavailable. Try refreshing." })
      // Mark it loaded anyway: a permanently spinning skeleton is worse than an empty state.
      setLoadedTabs((prev) => new Set(prev).add(tabType))
    }
  }, [])

  useEffect(() => {
    fetchReportsData(timeRange)
  }, [timeRange, fetchReportsData])

  // Fetch a section the first time it is opened, and again after a period change cleared the cache.
  useEffect(() => {
    if (activeTab !== 'overview' && !loadedTabs.has(activeTab) && !isLoading) {
      fetchTabData(activeTab, timeRange)
    }
  }, [activeTab, loadedTabs, isLoading, timeRange, fetchTabData])

  const reportScope = user?.accessLevel === 'super_admin' ? 'All departments' : user?.department

  /** Print the section currently on screen, from the data already fetched for it. */
  const printSection = useCallback(
    (section: ReportSectionKey, displayName: string) => {
      if (!reportData) {
        toast.error("Report not ready", { description: "Still loading. Try again in a moment." })
        return
      }
      openPrintWindow(
        buildReportsHtml({
          reportData,
          only: section,
          periodLabel: reportData?.period?.label,
          generatedBy: user?.name,
          department: reportScope,
          title: `FMMS 360 — ${displayName}`,
        }),
      )
    },
    [reportData, user?.name, reportScope],
  )

  /**
   * Build a multi-section report from the dialog.
   * The window opens SYNCHRONOUSLY, before the fetch — a window opened after an `await` is outside
   * the user gesture and browsers block it.
   */
  const handleGenerate = async (options: ReportBuildOptions) => {
    const win = window.open('about:blank', '_blank')
    if (!win) {
      toast.error('Popup blocked', { description: 'Allow popups for this site to open the report.' })
      return
    }

    setIsGenerating(true)
    win.document.write(
      '<!DOCTYPE html><title>Preparing report…</title><p style="font:14px system-ui;padding:24px;color:#444">Preparing report…</p>',
    )

    try {
      const query = new URLSearchParams({ type: 'all' })
      if (options.period === 'custom') {
        query.set('from', options.from)
        query.set('to', options.to)
      } else {
        query.set('timeRange', options.period)
      }

      const response = await apiClient.get<any>(`/reports?${query.toString()}`)
      if (!response.success) throw new Error(response.message || 'Invalid response format')

      // `document.write` APPENDS to an open document — without this reset the placeholder above
      // stays at the top of the printed page.
      win.document.open()
      writeSanitizedReport(
        win,
        buildReportsHtml({
          reportData: response.data,
          sections: options.sections,
          theme: options.theme,
          orientation: options.orientation,
          includeCharts: options.includeCharts,
          includeTables: options.includeTables,
          includeStats: options.includeStats,
          periodLabel: response.data?.period?.label,
          generatedBy: user?.name,
          department: reportScope,
        }),
      )
      setBuilderOpen(false)
    } catch (error) {
      win.close()
      if (error instanceof ApiError && error.status === 401) {
        toast.error('Session expired', { description: 'Please log in again to generate reports.' })
      } else {
        console.error('Error generating report:', error)
        toast.error('Report failed', { description: 'The report data could not be loaded. Please try again.' })
      }
    } finally {
      setIsGenerating(false)
    }
  }

  const periodLabel = reportData?.period?.label as string | undefined
  const sectionLoading = isLoading || (activeTab !== 'overview' && !loadedTabs.has(activeTab))

  const tabProps = useMemo(
    () => ({ reportData, loading: sectionLoading, periodLabel }),
    [reportData, sectionLoading, periodLabel],
  )

  const activeTabMeta = TABS.find((t) => t.value === activeTab)!

  return (
    <PageLayout className="px-4 sm:px-6">
      <PageHeader>
        <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
            <p className="text-muted-foreground">
              {periodLabel ? (
                <>
                  Maintenance performance for <span className="font-medium text-foreground">{periodLabel}</span>
                  {reportScope && <span className="text-muted-foreground"> · {reportScope}</span>}
                </>
              ) : (
                'Analyse maintenance data and generate reports'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Select value={timeRange} onValueChange={setTimeRange} disabled={isRefreshing}>
              <SelectTrigger className="w-[168px]" aria-label="Reporting period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="icon"
              onClick={() => fetchReportsData(timeRange)}
              disabled={isRefreshing}
              aria-label="Refresh report data"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </Button>

            <Button onClick={() => setBuilderOpen(true)} className="gap-2">
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">Generate Report</span>
              <span className="sm:hidden">Report</span>
            </Button>
          </div>
        </div>
      </PageHeader>

      <PageContent className="pt-0">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReportSectionKey)} className="w-full pb-8">
          <TabsList className="mb-4 grid h-auto w-full grid-cols-3 lg:grid-cols-6">
            {TABS.map(({ value, label, short, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="gap-1.5 text-xs sm:text-sm">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {/*
            ONE print control for the visible section, owned by the page.
            Each tab used to render its own — six buttons, six positions, all doing the same thing.
          */}
          <div className="mb-3 flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-2 text-muted-foreground hover:text-foreground"
              onClick={() => printSection(activeTab, activeTabMeta.label)}
              disabled={sectionLoading || !reportData}
            >
              <Printer className="h-3.5 w-3.5" />
              Print {activeTabMeta.label}
            </Button>
          </div>

          <TabsContent value="overview" className="mt-0 focus-visible:outline-none">
            <OverviewTab {...tabProps} />
          </TabsContent>
          <TabsContent value="assets" className="mt-0 focus-visible:outline-none">
            <AssetsTab {...tabProps} />
          </TabsContent>
          <TabsContent value="maintenance" className="mt-0 focus-visible:outline-none">
            <MaintenanceTab {...tabProps} />
          </TabsContent>
          <TabsContent value="inventory" className="mt-0 focus-visible:outline-none">
            <InventoryTab {...tabProps} />
          </TabsContent>
          <TabsContent value="parts" className="mt-0 focus-visible:outline-none">
            <PartsTab {...tabProps} />
          </TabsContent>
          <TabsContent value="transactions" className="mt-0 focus-visible:outline-none">
            <TransactionsTab {...tabProps} />
          </TabsContent>
        </Tabs>
      </PageContent>

      <ReportBuilderDialog
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        onGenerate={handleGenerate}
        isGenerating={isGenerating}
      />
    </PageLayout>
  )
}

/** Zeros and empty arrays only — an empty state is not a fiction. */
const EMPTY_REPORT = {
  overview: {
    maintenanceCosts: 0, completionRate: 0, assetUptime: 0,
    totalAssets: 0, totalTickets: 0, totalMaintenanceRecords: 0,
  },
  charts: { costTrend: [], completionRate: [], uptime: [], maintenanceTypes: [], activity: [], workOrderStatus: [] },
}
