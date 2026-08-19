"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Download, BarChart3 } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useMaintenanceStore } from "@/stores/maintenance-store"
import {
  useMaintenanceSchedules,
  useMaintenanceRecords,
  useMaintenanceStats,
} from "@/hooks/use-maintenance"
import { filterRecords, filterSchedules, calculateStats } from "@/lib/domain/maintenance/filters"
import type { MaintenanceSchedule, MaintenanceRecord, MaintenanceStats } from "@/types/maintenance"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface MaintenanceOverallReportProps {
  isOpen: boolean
  onClose: () => void
}

export function MaintenanceOverallReport({ 
  isOpen, 
  onClose 
}: MaintenanceOverallReportProps) {
  const { searchTerm, statusFilter, priorityFilter, frequencyFilter, dateFilter } = useMaintenanceStore()

  const { data: schedulesData } = useMaintenanceSchedules()
  const { data: statsData } = useMaintenanceStats()

  // The report needs EVERY record, not the current page — this query pages through. It only runs
  // while the dialog is open. (The old code awaited the store's fetch and then read the stale
  // `records` closure, so the first open always reported the previous data.)
  const { data: allRecordsData, isLoading: isLoadingAllRecords } = useMaintenanceRecords({
    fetchAll: true,
    includeAllTime: true,
    enabled: isOpen,
  })

  // The RECORDS half already honoured the store's filters; the SCHEDULES half did not, so a
  // filtered table produced a report whose two sections disagreed with each other.
  const allSchedules: MaintenanceSchedule[] = schedulesData?.data?.schedules ?? []
  const schedules: MaintenanceSchedule[] = filterSchedules(allSchedules, {
    searchTerm, statusFilter, priorityFilter, frequencyFilter,
  })
  const allRecords: MaintenanceRecord[] = allRecordsData?.data?.records ?? []
  const records = allRecords
  const stats = statsData?.data ?? calculateStats(schedules, allRecords)

  const filteredRecords = useMemo(
    () => filterRecords(allRecords, { searchTerm, statusFilter, dateFilter }),
    [allRecords, searchTerm, statusFilter, dateFilter]
  )

  const handleExportReport = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  const formatDate = (dateString: string) => fmtDate(dateString)

  const getOverdueSchedules = () => {
    const today = new Date()
    return schedules.filter(schedule => new Date(schedule.nextDueDate) < today)
  }

  const getUpcomingSchedules = () => {
    const today = new Date()
    const oneWeekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
    return schedules.filter(schedule => {
      const dueDate = new Date(schedule.nextDueDate)
      return dueDate >= today && dueDate <= oneWeekFromNow
    })
  }

  const getRecentRecords = () => {
    // Use all records for comprehensive report
    const recordsToUse = allRecords.length > 0 ? allRecords : records
    return [...recordsToUse]
      .sort((a, b) => new Date(b.completedDate).getTime() - new Date(a.completedDate).getTime())
  }

  const getDateRangeDescription = () => {
    switch (dateFilter) {
      case "yesterday": return "Yesterday"
      case "7days": return "Last 7 Days"
      case "30days": return "Last 30 Days"
      case "2months": return "Last 2 Months"
      case "6months": return "Last 6 Months"
      case "1year": return "Last Year"
      case "all": return "All Time"
      default: return "Last 30 Days"
    }
  }

  const getDepartmentStats = () => {
    const departmentCounts: Record<string, { total: number; overdue: number; completed: number }> = {}
    
    // Process schedules
    schedules.forEach(schedule => {
      const department = schedule.department || 'General' // Default to 'General' if undefined
      if (!departmentCounts[department]) {
        departmentCounts[department] = { total: 0, overdue: 0, completed: 0 }
      }
      departmentCounts[department].total++
      
      if (schedule.status === 'overdue') {
        departmentCounts[department].overdue++
      } else if (schedule.status === 'completed') {
        departmentCounts[department].completed++
      }
    })
    
    // Process records to get completion data
    records.forEach(record => {
      const department = record.department || 'General' // Default to 'General' if undefined
      if (!departmentCounts[department]) {
        departmentCounts[department] = { total: 0, overdue: 0, completed: 0 }
      }
      
      // Count completed records
      if (record.status === 'completed') {
        departmentCounts[department].completed++
      }
    })
    
    return Object.entries(departmentCounts).map(([department, stats]) => ({
      department,
      ...stats,
      completionRate: stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0
    }))
  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())

    const overdueSchedules = getOverdueSchedules()
    const upcomingSchedules = getUpcomingSchedules()
    const recentRecords = getRecentRecords()
    const departmentStats = getDepartmentStats()

    // Helper functions for plain text display (no badges)
    const getStatusDisplay = (status: string) => {
      return status.replace('-', ' ').replace('_', ' ')
    }

    const getPriorityDisplay = (priority: string) => {
      return priority.charAt(0).toUpperCase() + priority.slice(1)
    }

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Maintenance Overall Report - FMMS Dashboard</title>
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            line-height: 1.4;
            color: #000;
            background: #fff;
            padding: 20px;
            max-width: 1200px;
            margin: 0 auto;
          }
          
          .header {
            text-align: center;
            margin-bottom: 30px;
            padding-bottom: 15px;
            border-bottom: 2px solid #000;
          }
          
          .header h1 {
            font-size: 24px;
            color: #000;
            margin-bottom: 8px;
            text-transform: uppercase;
            font-weight: bold;
          }
          
          .header .date {
            font-size: 12px;
            color: #000;
          }
          
          .section {
            margin-bottom: 20px;
            page-break-inside: avoid;
          }
          
          .section-title {
            font-size: 16px;
            font-weight: bold;
            color: #000;
            margin-bottom: 10px;
            padding-bottom: 5px;
            border-bottom: 1px solid #000;
            text-transform: uppercase;
          }
          
          .info-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
          }
          
          .info-table th,
          .info-table td {
            padding: 8px 12px;
            text-align: left;
            border: 1px solid #000;
            font-size: 12px;
          }
          
          .info-table th {
            background: #f0f0f0;
            font-weight: bold;
            text-transform: uppercase;
          }
          
          .info-table td {
            background: #fff;
          }
          
          .checkbox-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
          }
          
          .checkbox-table th,
          .checkbox-table td {
            padding: 6px 8px;
            text-align: left;
            border: 1px solid #000;
            font-size: 11px;
          }
          
          .checkbox-table th {
            background: #f0f0f0;
            font-weight: bold;
          }
          
          .checkbox-table td {
            background: #fff;
          }
          
          .controls {
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 1000;
            display: flex;
            gap: 10px;
          }
          
          .btn {
            padding: 8px 16px;
            border: 1px solid #000;
            background: #fff;
            color: #000;
            font-size: 12px;
            cursor: pointer;
            font-family: 'Times New Roman', serif;
          }
          
          .btn:hover {
            background: #f0f0f0;
          }
          
          .btn-primary {
            background: #000;
            color: #fff;
          }
          
          .btn-primary:hover {
            background: #333;
          }
          
          @media print {
            .controls { display: none; }
            body { padding: 10px; }
            .header h1 { font-size: 20px; }
            .section-title { font-size: 14px; }
          }
        </style>
      </head>
      <body>
        <div class="controls">
          <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
          <button class="btn" onclick="window.close()">✕ Close</button>
        </div>
        
        <div class="header">
          <h1>MAINTENANCE COMPREHENSIVE REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
        </div>
        
        <!-- Section 1: Summary Overview -->
        <div class="section">
          <div class="section-title">Section 1: Summary Overview</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Total Schedules</strong></td>
              <td>${stats?.totalSchedules || schedules.length}</td>
            </tr>
            <tr>
              <td><strong>Overdue Schedules</strong></td>
              <td>${overdueSchedules.length}</td>
            </tr>
            <tr>
              <td><strong>Due This Week</strong></td>
              <td>${upcomingSchedules.length}</td>
            </tr>
            <tr>
              <td><strong>Completed This Month</strong></td>
              <td>${stats?.completedThisMonth || 0}</td>
            </tr>
            <tr>
              <td><strong>Total Records</strong></td>
              <td>${allRecords.length > 0 ? allRecords.length : records.length}</td>
            </tr>
            <tr>
              <td><strong>Date Range</strong></td>
              <td>${getDateRangeDescription()}</td>
            </tr>
          </table>
        </div>
        
        ${overdueSchedules.length > 0 ? `
        <!-- Section 2: Critical Issues - Overdue Schedules -->
        <div class="section">
          <div class="section-title">Section 2: Critical Issues - Overdue Schedules</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Schedule Title</th>
              <th style="width: 15%;">Asset</th>
              <th style="width: 12%;">Location</th>
              <th style="width: 12%;">Department</th>
              <th style="width: 10%;">Priority</th>
              <th style="width: 12%;">Due Date</th>
              <th style="width: 12%;">Days Overdue</th>
              <th style="width: 7%;">Details</th>
            </tr>
            ${overdueSchedules.map(schedule => {
              const dueDate = new Date(schedule.nextDueDate)
              const today = new Date()
              const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))
              return `
                <tr>
                  <td>${schedule.title}</td>
                  <td>${schedule.assetName || 'N/A'}</td>
                  <td>${schedule.location || 'N/A'}</td>
                  <td>${schedule.department || 'N/A'}</td>
                  <td>${getPriorityDisplay(schedule.priority)}</td>
                  <td>${formatDate(schedule.nextDueDate)}</td>
                  <td>${daysOverdue} days</td>
                  <td>-</td>
                </tr>
              `
            }).join('')}
          </table>
        </div>
        ` : ''}
        
        ${upcomingSchedules.length > 0 ? `
        <!-- Section ${overdueSchedules.length > 0 ? '3' : '2'}: Upcoming Maintenance (This Week) -->
        <div class="section">
          <div class="section-title">Section ${overdueSchedules.length > 0 ? '3' : '2'}: Upcoming Maintenance (This Week)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Schedule Title</th>
              <th style="width: 15%;">Asset</th>
              <th style="width: 12%;">Location</th>
              <th style="width: 12%;">Department</th>
              <th style="width: 10%;">Priority</th>
              <th style="width: 12%;">Due Date</th>
              <th style="width: 12%;">Frequency</th>
              <th style="width: 7%;">Details</th>
            </tr>
            ${upcomingSchedules.map(schedule => `
              <tr>
                <td>${schedule.title}</td>
                <td>${schedule.assetName || 'N/A'}</td>
                <td>${schedule.location || 'N/A'}</td>
                <td>${schedule.department || 'N/A'}</td>
                <td>${getPriorityDisplay(schedule.priority)}</td>
                <td>${formatDate(schedule.nextDueDate)}</td>
                <td>${schedule.frequency.charAt(0).toUpperCase() + schedule.frequency.slice(1)}</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section ${(() => {
          let num = 2;
          if (overdueSchedules.length > 0) num++;
          if (upcomingSchedules.length > 0) num++;
          return num;
        })()}: All Maintenance Schedules -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let num = 2;
            if (overdueSchedules.length > 0) num++;
            if (upcomingSchedules.length > 0) num++;
            return num;
          })()}: All Maintenance Schedules</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Title</th>
              <th style="width: 12%;">Asset</th>
              <th style="width: 10%;">Location</th>
              <th style="width: 10%;">Department</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 8%;">Priority</th>
              <th style="width: 8%;">Frequency</th>
              <th style="width: 10%;">Next Due</th>
              <th style="width: 12%;">Assigned Technician</th>
              <th style="width: 7%;">Access Type</th>
            </tr>
            ${schedules.map(schedule => `
              <tr>
                <td>${schedule.title}</td>
                <td>${schedule.assetName || 'N/A'}</td>
                <td>${schedule.location || 'N/A'}</td>
                <td>${schedule.department || 'N/A'}</td>
                <td>${getStatusDisplay(schedule.status)}</td>
                <td>${getPriorityDisplay(schedule.priority)}</td>
                <td>${schedule.frequency.charAt(0).toUpperCase() + schedule.frequency.slice(1)}</td>
                <td>${formatDate(schedule.nextDueDate)}</td>
                <td>${schedule.assignedTechnician || 'Unassigned'}</td>
                <td>${schedule.isOpenTicket ? 'Open Access' : 'Department Only'}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        ${recentRecords.length > 0 ? `
        <!-- Section ${(() => {
          let num = 3;
          if (overdueSchedules.length > 0) num++;
          if (upcomingSchedules.length > 0) num++;
          return num;
        })()}: Recent Maintenance Records -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let num = 3;
            if (overdueSchedules.length > 0) num++;
            if (upcomingSchedules.length > 0) num++;
            return num;
          })()}: Recent Maintenance Records (${getDateRangeDescription()})</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Asset</th>
              <th style="width: 12%;">Department</th>
              <th style="width: 12%;">Technician</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 12%;">Overall Condition</th>
              <th style="width: 12%;">Completed Date</th>
              <th style="width: 12%;">Duration (hours)</th>
              <th style="width: 5%;">Details</th>
            </tr>
            ${recentRecords.map(record => `
              <tr>
                <td>${record.assetName}</td>
                <td>${record.department || 'N/A'}</td>
                <td>${record.technician || 'N/A'}</td>
                <td>${getStatusDisplay(record.status)}</td>
                <td>${record.overallCondition.charAt(0).toUpperCase() + record.overallCondition.slice(1)}</td>
                <td>${formatDate(record.completedDate)}</td>
                <td>${record.actualDuration || 'N/A'}</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        ${departmentStats.length > 0 ? `
        <!-- Section ${(() => {
          let num = 4;
          if (overdueSchedules.length > 0) num++;
          if (upcomingSchedules.length > 0) num++;
          if (recentRecords.length > 0) num++;
          return num;
        })()}: Department Performance -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let num = 4;
            if (overdueSchedules.length > 0) num++;
            if (upcomingSchedules.length > 0) num++;
            if (recentRecords.length > 0) num++;
            return num;
          })()}: Department Performance</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Department</th>
              <th style="width: 15%;">Total</th>
              <th style="width: 15%;">Completed</th>
              <th style="width: 15%;">Overdue</th>
              <th style="width: 15%;">Completion Rate %</th>
              <th style="width: 15%;">Details</th>
            </tr>
            ${departmentStats.map(dept => `
              <tr>
                <td>${dept.department}</td>
                <td>${dept.total}</td>
                <td>${dept.completed}</td>
                <td>${dept.overdue}</td>
                <td>${dept.completionRate}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <script>
          setTimeout(() => {
            if (!window.closed) {
              window.close()
            }
          }, 300000);
        </script>
      </body>
      </html>
    `
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-primary" />
            <div>
              <h2 className="text-xl font-semibold">Maintenance Report</h2>
              <p className="text-sm text-muted-foreground">Generate comprehensive maintenance report</p>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Generate a comprehensive maintenance report that includes overview statistics, critical issues, upcoming schedules, and department performance. The report will open in a new window with print functionality.
          </p>
          
          <div className="bg-teal-50 border border-teal-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-teal-900 mb-2">Report Scope</h4>
            <div className="space-y-1 text-xs text-teal-800">
              <div><strong>Total Schedules:</strong> {schedules.length}</div>
              <div><strong>Records for {getDateRangeDescription()}:</strong> {isLoadingAllRecords ? 'Loading...' : `${allRecords.length > 0 ? allRecords.length : records.length} total records`}</div>
              <div><strong>Report Date:</strong> {formatDate(new Date().toISOString())}</div>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="text-center p-3 bg-teal-50 rounded-lg">
              <div className="font-semibold text-teal-600">{schedules.length}</div>
              <div className="text-teal-500">Total Schedules</div>
            </div>
            <div className="text-center p-3 bg-green-50 rounded-lg">
              <div className="font-semibold text-green-600">{records.length}</div>
              <div className="text-green-500">Total Records</div>
            </div>
          </div>
          
          <div className="flex gap-2 pt-4">
            <Button 
              onClick={handleExportReport} 
              className="flex-1"
              disabled={isLoadingAllRecords}
            >
              <Download className="mr-2 h-4 w-4" />
              {isLoadingAllRecords ? 'Loading Data...' : 'Generate Report'}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}