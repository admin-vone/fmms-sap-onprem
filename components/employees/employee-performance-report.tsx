"use client"

import { useCallback, useEffect, useState } from "react"
import { openPrintWindow } from "@/lib/report-shell"
import { buildEmployeePerformanceReportHtml } from "@/lib/reports/employee-report-html"
import {
  EmployeeReportBuilderDialog,
  type EmployeeReportOptions,
} from "./employee-report-builder-dialog"
import { employeesApi } from "@/lib/employees-api"
import type { EmployeeAnalyticsData } from "@/lib/domain/employee-analytics"
import type { EmployeeDetail, WorkHistoryEntry } from "@/types/employee"
import { toast } from "sonner"

/**
 * The employee performance report.
 *
 * Two things changed structurally, and both were defects rather than preferences:
 *
 * 1. THE REPORT NEVER CONTAINED A CHART. It obtained them by scraping the DOM —
 *    `captureAllCharts(['monthly-activity-chart', …])` looked those ids up with
 *    `document.getElementById`, and no component has ever rendered them. Every capture returned an
 *    empty string, so all three chart sections printed a grey "…Chart" placeholder box, always.
 *    Charts are now rendered to SVG strings by `lib/reports/employee-print-charts.ts`.
 *
 * 2. THE WINDOW NO LONGER HAS TO BE OPENED BY HAND. The old code could not use `openPrintWindow`
 *    because it `await`ed the (futile) capture before it had any HTML, and a window opened after an
 *    await is outside the user gesture, so browsers block it. Data is now fetched while the builder
 *    is open, so Generate is synchronous and this report goes through the same helper as the other
 *    25 call sites — including its popup-blocked toast, which the hand-rolled version had too.
 */

interface EmployeePerformanceReportProps {
  employee: EmployeeDetail
  onClose: () => void
}

/** Presets map straight onto `periodFromQuery`; `custom` sends explicit dates instead. */
type PeriodRequest = { period: string; from: string; to: string }

const INITIAL_PERIOD: PeriodRequest = { period: 'year', from: '', to: '' }

export function EmployeePerformanceReport({ employee, onClose }: EmployeePerformanceReportProps) {
  const [analytics, setAnalytics] = useState<EmployeeAnalyticsData | null>(null)
  const [workHistory, setWorkHistory] = useState<WorkHistoryEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)

  const load = useCallback(async (next: PeriodRequest) => {
    // A custom range is only fetched once both ends are set, otherwise every keystroke in the date
    // field fires a request for a half-specified window.
    if (next.period === 'custom' && (!next.from || !next.to)) return

    setIsLoading(true)
    try {
      const params =
        next.period === 'custom'
          ? { from: next.from, to: next.to }
          : { timeRange: next.period }

      const response = await employeesApi.getEmployeeAnalytics(employee.id, params)
      if (!response.success) throw new Error(response.message || 'Analytics could not be loaded')
      setAnalytics(response.data)

      // The work-history section is scoped to the SAME window the figures are, so a reader cannot
      // find a row in the table that no chart bucket accounts for.
      const history = await employeesApi.getEmployeeWorkHistory(employee.id, {
        startDate: response.data.period.startDate,
        endDate: response.data.period.endDate,
        limit: 100,
      })
      setWorkHistory(history.success ? (history.data.items ?? []) : [])
    } catch (error) {
      setAnalytics(null)
      toast.error('Could not load report data', {
        description: error instanceof Error ? error.message : 'Please try again.',
      })
    } finally {
      setIsLoading(false)
    }
  }, [employee.id])

  useEffect(() => {
    load(INITIAL_PERIOD)
  }, [load])

  const handleGenerate = (options: EmployeeReportOptions) => {
    if (!analytics) {
      toast.error('Report data is not loaded', { description: 'Wait for the period to load, then try again.' })
      return
    }

    setIsGenerating(true)
    try {
      const html = buildEmployeePerformanceReportHtml({ employee, analytics, workHistory, options })
      // Synchronous, so the window still belongs to the click that opened it.
      if (openPrintWindow(html)) onClose()
    } catch (error) {
      toast.error('Could not generate the report', {
        description: error instanceof Error ? error.message : 'Please try again.',
      })
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <EmployeeReportBuilderDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      subject={employee.name}
      isGenerating={isGenerating}
      isLoadingData={isLoading}
      onGenerate={handleGenerate}
      onPeriodChange={(next) => load({ period: next.period, from: next.from, to: next.to })}
    />
  )
}
