"use client"

import React, { useState, useEffect } from 'react'
import { Button } from "@/components/ui/button"
import { Download, FileText, Shield, Loader2 } from 'lucide-react'
import type { SafetyInspectionSchedule } from "@/types/safety-inspection"
import { fetchAllSchedulesForReport } from "@/hooks/use-safety-inspection"
import { filterSchedules, type ScheduleFilters } from "@/lib/domain/safety-inspection/filters"
import { useAuthStore } from "@/stores/auth-store"
import { toast } from "sonner"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface SafetyInspectionSchedulesReportProps {
  /** The page's live filters, in the SAME shape the table's own predicate takes. */
  filters?: Partial<ScheduleFilters>
  onClose: () => void
}

export function SafetyInspectionSchedulesReport({ onClose, filters = {} }: SafetyInspectionSchedulesReportProps) {
  const [allSchedules, setAllSchedules] = useState<SafetyInspectionSchedule[]>([])
  const [isLoadingAllSchedules, setIsLoadingAllSchedules] = useState(false)
  const { user } = useAuthStore()

  // Fetch all schedules when component opens
  useEffect(() => {
    const loadAllSchedules = async () => {
      setIsLoadingAllSchedules(true)
      try {
        // Fetch UNFILTERED, then apply the table's own predicate.
        //
        // Filtering server-side here was wrong: `status` on this module is DERIVED — an `active`
        // schedule past its next due date reads as `overdue` in the table (`withDerivedStatus`),
        // while the database still stores `active`. A server-side `status=overdue` therefore
        // returned nothing while the table showed rows. Running the one predicate both surfaces
        // share makes them agree by construction, and fixes the overdue COUNT below for the same
        // reason.
        const schedules = await fetchAllSchedulesForReport()
        setAllSchedules(filterSchedules(schedules, {
          searchTerm: filters.searchTerm ?? '',
          statusFilter: filters.statusFilter ?? 'all',
          priorityFilter: filters.priorityFilter ?? 'all',
          riskLevelFilter: filters.riskLevelFilter ?? 'all',
          frequencyFilter: filters.frequencyFilter ?? 'all',
        }))
      } catch (error) {
        console.error('Error loading all schedules for report:', error)
        toast.error('Failed to load all schedules for report')
      } finally {
        setIsLoadingAllSchedules(false)
      }
    }

    loadAllSchedules()
  }, [JSON.stringify(filters)])

  const handleExportReport = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())
    const currentTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
    
    // Calculate summary statistics
    const totalSchedules = allSchedules.length
    const activeSchedules = allSchedules.filter(s => s.status === 'active')
    const overdueSchedules = allSchedules.filter(s => s.status === 'overdue')
    const completedSchedules = allSchedules.filter(s => s.status === 'completed')
    const inactiveSchedules = allSchedules.filter(s => s.status === 'inactive')
    
    // Group by priority
    const priorityGroups = allSchedules.reduce((acc, schedule) => {
      const priority = schedule.priority || 'medium'
      if (!acc[priority]) {
        acc[priority] = { count: 0, schedules: [] }
      }
      acc[priority].count++
      acc[priority].schedules.push(schedule)
      return acc
    }, {} as Record<string, any>)
    
    // Group by risk level
    const riskLevelGroups = allSchedules.reduce((acc, schedule) => {
      const risk = schedule.riskLevel || 'medium'
      if (!acc[risk]) {
        acc[risk] = { count: 0, schedules: [] }
      }
      acc[risk].count++
      acc[risk].schedules.push(schedule)
      return acc
    }, {} as Record<string, any>)
    
    // Group by department
    const departmentGroups = allSchedules.reduce((acc, schedule) => {
      const dept = schedule.department || (schedule as any).departmentName || (schedule as any).assetDepartment || user?.department || 'Unknown'
      if (!acc[dept]) {
        acc[dept] = { count: 0, active: 0, overdue: 0, completed: 0 }
      }
      acc[dept].count++
      if (schedule.status === 'active') acc[dept].active++
      if (schedule.status === 'overdue') acc[dept].overdue++
      if (schedule.status === 'completed') acc[dept].completed++
      return acc
    }, {} as Record<string, any>)
    
    const departmentStats = Object.entries(departmentGroups).map(([department, data]) => ({
      department,
      totalSchedules: data.count,
      active: data.active,
      overdue: data.overdue,
      completed: data.completed,
      compliance: data.count > 0 ? ((data.completed / data.count) * 100).toFixed(1) : '0.0'
    })).sort((a, b) => b.totalSchedules - a.totalSchedules)
    
    // Critical schedules (high priority or high risk)
    const criticalSchedules = allSchedules.filter(s => 
      s.priority === 'high' || s.priority === 'critical' || 
      s.riskLevel === 'high' || s.riskLevel === 'critical'
    ).slice(0, 10)
    
    // Overdue schedules
    const overdueItems = allSchedules.filter(s => s.status === 'overdue').slice(0, 15)
    
    // Frequency analysis
    const frequencyGroups = allSchedules.reduce((acc, schedule) => {
      const freq = schedule.frequency || 'monthly'
      if (!acc[freq]) {
        acc[freq] = 0
      }
      acc[freq]++
      return acc
    }, {} as Record<string, number>)
    
    const frequencyStats = Object.entries(frequencyGroups).map(([frequency, count]) => ({
      frequency: frequency.charAt(0).toUpperCase() + frequency.slice(1),
      count,
      percentage: ((count / totalSchedules) * 100).toFixed(1)
    })).sort((a, b) => b.count - a.count)

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Safety Inspection Schedules Report</title>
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
          
          .header h2 {
            font-size: 16px;
            color: #000;
            margin-bottom: 8px;
            text-transform: uppercase;
            font-weight: normal;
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
          
          .report-footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 2px solid #000;
            text-align: center;
            font-size: 11px;
            color: #000;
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
          <h1>SAFETY INSPECTION SCHEDULES REPORT</h1>
          <h2>COMPREHENSIVE SAFETY COMPLIANCE & SCHEDULING ANALYSIS</h2>
          <p class="date">Generated on ${currentDate} at ${currentTime}</p>
        </div>
        
        <div class="section">
          <div class="section-title">Section 1: Executive Summary</div>
          <table class="info-table">
            <tr>
              <th style="width: 25%;">Total Schedules</th>
              <td style="width: 25%;">${totalSchedules}</td>
              <th style="width: 25%;">Completion Rate</th>
              <td style="width: 25%;">${totalSchedules > 0 ? ((completedSchedules.length / totalSchedules) * 100).toFixed(1) : 0}%</td>
            </tr>
            <tr>
              <th>Active Schedules</th>
              <td>${activeSchedules.length} (${totalSchedules > 0 ? ((activeSchedules.length / totalSchedules) * 100).toFixed(1) : 0}%)</td>
              <th>Overdue Schedules</th>
              <td>${overdueSchedules.length}</td>
            </tr>
            <tr>
              <th>Critical Risk Items</th>
              <td>${criticalSchedules.length}</td>
              <th>Departments</th>
              <td>${Object.keys(departmentGroups).length}</td>
            </tr>
          </table>
        </div>
        
        ${overdueItems.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 2: Overdue Safety Inspections (${overdueItems.length} Items)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Inspection Title</th>
              <th style="width: 15%;">Asset</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 10%;">Priority</th>
              <th style="width: 10%;">Risk Level</th>
              <th style="width: 10%;">Due Date</th>
              <th style="width: 10%;">Inspector</th>
              <th style="width: 10%;">Standards</th>
            </tr>
            ${overdueItems.map(schedule => `
              <tr>
                <td style="font-weight: bold;">${schedule.title}</td>
                <td>${schedule.assetName}</td>
                <td>${schedule.department || (schedule as any).departmentName || (schedule as any).assetDepartment || user?.department || 'N/A'}</td>
                <td style="text-transform: uppercase;">${schedule.priority}</td>
                <td style="text-transform: uppercase;">${schedule.riskLevel}</td>
                <td style="font-weight: bold;">${fmtDate(new Date(schedule.nextDueDate))}</td>
                <td>${schedule.assignedInspector || 'Unassigned'}</td>
                <td>${schedule.safetyStandards.join(', ')}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <div class="section">
          <div class="section-title">Section 3: Department Performance Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Department</th>
              <th style="width: 12%;">Total Schedules</th>
              <th style="width: 12%;">Active</th>
              <th style="width: 12%;">Overdue</th>
              <th style="width: 12%;">Completed</th>
              <th style="width: 16%;">Compliance Rate</th>
              <th style="width: 16%;">Performance</th>
            </tr>
            ${departmentStats.map(stat => {
              const complianceNum = parseFloat(stat.compliance)
              return `
                <tr>
                  <td style="font-weight: bold;">${stat.department}</td>
                  <td>${stat.totalSchedules}</td>
                  <td>${stat.active}</td>
                  <td>${stat.overdue}</td>
                  <td>${stat.completed}</td>
                  <td>${stat.compliance}%</td>
                  <td style="font-weight: bold;">
                    ${complianceNum >= 90 ? 'Excellent' : 
                      complianceNum >= 75 ? 'Good' : 
                      complianceNum >= 50 ? 'Fair' : 'Poor'}
                  </td>
                </tr>
              `
            }).join('')}
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Section 4: Priority & Risk Analysis</div>
          <table class="info-table" style="margin-bottom: 20px;">
            <tr>
              <th colspan="3" style="text-align: center;">Priority Distribution</th>
            </tr>
            <tr>
              <th style="width: 33%;">Priority Level</th>
              <th style="width: 33%;">Count</th>
              <th style="width: 33%;">Percentage</th>
            </tr>
            ${Object.entries(priorityGroups).map(([priority, data]) => `
              <tr>
                <td style="text-transform: uppercase; font-weight: bold;">${priority}</td>
                <td>${data.count}</td>
                <td>${((data.count / totalSchedules) * 100).toFixed(1)}%</td>
              </tr>
            `).join('')}
          </table>
          <table class="info-table">
            <tr>
              <th colspan="3" style="text-align: center;">Risk Level Distribution</th>
            </tr>
            <tr>
              <th style="width: 33%;">Risk Level</th>
              <th style="width: 33%;">Count</th>
              <th style="width: 33%;">Percentage</th>
            </tr>
            ${Object.entries(riskLevelGroups).map(([risk, data]) => `
              <tr>
                <td style="text-transform: uppercase; font-weight: bold;">${risk}</td>
                <td>${data.count}</td>
                <td>${((data.count / totalSchedules) * 100).toFixed(1)}%</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Section 5: Frequency Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Frequency</th>
              <th style="width: 25%;">Schedule Count</th>
              <th style="width: 25%;">Percentage</th>
              <th style="width: 25%;">Workload Impact</th>
            </tr>
            ${frequencyStats.map(stat => `
              <tr>
                <td style="font-weight: bold;">${stat.frequency}</td>
                <td>${stat.count}</td>
                <td>${stat.percentage}%</td>
                <td>
                  ${stat.frequency.toLowerCase() === 'daily' ? 'Very High' : 
                    stat.frequency.toLowerCase() === 'weekly' ? 'High' : 
                    stat.frequency.toLowerCase() === 'monthly' ? 'Medium' : 
                    stat.frequency.toLowerCase() === 'quarterly' ? 'Low' : 'Very Low'}
                </td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        ${criticalSchedules.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 6: Critical Safety Schedules (Top ${criticalSchedules.length})</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Inspection Title</th>
              <th style="width: 15%;">Asset</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 10%;">Priority</th>
              <th style="width: 10%;">Risk Level</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 10%;">Next Due</th>
              <th style="width: 10%;">Inspector</th>
            </tr>
            ${criticalSchedules.map(schedule => `
              <tr>
                <td style="font-weight: bold;">${schedule.title}</td>
                <td>${schedule.assetName}</td>
                <td>${schedule.department || (schedule as any).departmentName || (schedule as any).assetDepartment || user?.department || 'N/A'}</td>
                <td style="text-transform: uppercase;">${schedule.priority}</td>
                <td style="text-transform: uppercase;">${schedule.riskLevel}</td>
                <td style="text-transform: uppercase;">${schedule.status.replace('_', ' ')}</td>
                <td>${fmtDate(new Date(schedule.nextDueDate))}</td>
                <td>${schedule.assignedInspector || 'Unassigned'}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <div class="section">
          <div class="section-title">Section 7: Complete Schedule Registry (${allSchedules.length} Schedules)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Inspection Title</th>
              <th style="width: 15%;">Asset</th>
              <th style="width: 10%;">Department</th>
              <th style="width: 8%;">Priority</th>
              <th style="width: 8%;">Risk Level</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 8%;">Frequency</th>
              <th style="width: 8%;">Next Due</th>
              <th style="width: 10%;">Inspector</th>
              <th style="width: 10%;">Standards</th>
            </tr>
            ${allSchedules.map(schedule => `
              <tr>
                <td style="font-weight: bold;">${schedule.title}</td>
                <td>${schedule.assetName}</td>
                <td>${schedule.department || (schedule as any).departmentName || (schedule as any).assetDepartment || user?.department || 'N/A'}</td>
                <td style="text-transform: capitalize;">${schedule.priority}</td>
                <td style="text-transform: capitalize;">${schedule.riskLevel}</td>
                <td style="text-transform: capitalize;">${schedule.status.replace('_', ' ')}</td>
                <td style="text-transform: capitalize;">${schedule.frequency}</td>
                <td>${fmtDate(new Date(schedule.nextDueDate))}</td>
                <td>${schedule.assignedInspector || 'Unassigned'}</td>
                <td>${schedule.safetyStandards.slice(0, 2).join(', ')}${schedule.safetyStandards.length > 2 ? '...' : ''}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <div class="report-footer">
          <p>This report contains ${allSchedules.length} safety inspection schedules across ${Object.keys(departmentGroups).length} departments</p>
          <p>Compliance Overview: ${activeSchedules.length} active • ${overdueSchedules.length} overdue • ${completedSchedules.length} completed • ${criticalSchedules.length} critical risk</p>
        </div>
        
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
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mt-20">
        <div className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-4">
            <Shield className="h-6 w-6 text-teal-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Safety Inspection Schedules Report
          </h3>
          <p className="text-sm text-gray-600 mb-6">
            Generate a comprehensive safety compliance report for <strong>{allSchedules.length} schedules</strong> that opens in a new window with print functionality.
          </p>
          
          <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-lg text-left">
            <h4 className="font-medium text-gray-900 mb-2">Report includes:</h4>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>• Executive summary with compliance metrics</li>
              <li>• Overdue inspections requiring attention</li>
              <li>• Department performance analysis</li>
              <li>• Priority and risk level breakdowns</li>
              <li>• Frequency and workload analysis</li>
              <li>• Complete schedule registry</li>
            </ul>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            <Button 
              onClick={handleExportReport}
              disabled={isLoadingAllSchedules}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
            >
              {isLoadingAllSchedules ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Loading All Schedules...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Generate Report
                </>
              )}
            </Button>
            <Button 
              onClick={onClose}
              variant="outline"
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
