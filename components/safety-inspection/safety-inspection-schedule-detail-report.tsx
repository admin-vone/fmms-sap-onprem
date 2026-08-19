"use client"

import React from 'react'
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Download, FileText, Shield } from 'lucide-react'
import type { SafetyInspectionSchedule, SafetyInspectionRecord } from "@/types/safety-inspection"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface SafetyInspectionScheduleDetailReportProps {
  schedule: SafetyInspectionSchedule
  historyRecords: SafetyInspectionRecord[]
  onClose: () => void
}

export function SafetyInspectionScheduleDetailReport({ schedule, historyRecords, onClose }: SafetyInspectionScheduleDetailReportProps) {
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

    // Calculate days until due
    const getDaysUntilDue = (dueDateString: string) => {
      const dueDate = new Date(dueDateString)
      const today = new Date()
      const diffTime = dueDate.getTime() - today.getTime()
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    }
    
    const daysUntilDue = getDaysUntilDue(schedule.nextDueDate)
    
    // Format dates
    const formatDate = (dateString: string) => fmtDate(dateString)

    const formatDateTime = (dateString: string) => {
      if (!dateString) return 'N/A'
      return fmtDateTime(dateString)
    }
    
    // Calculate checklist statistics
    const totalCategories = schedule.checklistCategories.length
    const requiredCategories = schedule.checklistCategories.filter(cat => cat.required).length
    const totalItems = schedule.checklistCategories.reduce((sum, cat) => sum + cat.checklistItems.length, 0)
    const requiredItems = schedule.checklistCategories.reduce((sum, cat) => 
      sum + cat.checklistItems.filter(item => item.isRequired).length, 0
    )
    
    // Risk analysis
    const riskDistribution = schedule.checklistCategories.reduce((acc, cat) => {
      cat.checklistItems.forEach(item => {
        if (!acc[item.riskLevel]) acc[item.riskLevel] = 0
        acc[item.riskLevel]++
      })
      return acc
    }, {} as Record<string, number>)

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Safety Inspection Schedule Report - ${schedule.title}</title>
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
          
          .timeline-box {
            border: 1px solid #000;
            padding: 10px;
            margin-bottom: 10px;
          }
          
          .timeline-header {
            font-weight: bold;
            font-size: 12px;
            border-bottom: 1px dashed #000;
            padding-bottom: 5px;
            margin-bottom: 5px;
            display: flex;
            justify-content: space-between;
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
          <h1>SAFETY INSPECTION SCHEDULE DETAILS</h1>
          <h2>SCHEDULE ID: ${schedule.id}</h2>
          <p class="date">Generated on ${currentDate} at ${currentTime}</p>
        </div>

        <div class="section">
          <div class="section-title">Section 1: Schedule Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Title</th>
              <td style="width: 30%; font-weight: bold;">${schedule.title}</td>
              <th style="width: 20%;">Status</th>
              <td style="width: 30%; text-transform: uppercase; font-weight: bold;">${schedule.status}</td>
            </tr>
            <tr>
              <th>Asset</th>
              <td>${schedule.assetName}</td>
              <th>Priority</th>
              <td style="text-transform: uppercase;">${schedule.priority}</td>
            </tr>
            <tr>
              <th>Location</th>
              <td>${schedule.location}</td>
              <th>Risk Level</th>
              <td style="text-transform: uppercase;">${schedule.riskLevel}</td>
            </tr>
            <tr>
              <th>Department</th>
              <td>${schedule.department || (schedule as any).departmentName || (schedule as any).assetDepartment || 'Unknown'}</td>
              <th>Assigned Inspector</th>
              <td>${schedule.assignedInspector || 'Unassigned'}</td>
            </tr>
          </table>
          
          <table class="info-table" style="margin-top: -15px;">
            <tr>
              <th style="width: 20%;">Description</th>
              <td style="width: 80%;">${schedule.description || 'N/A'}</td>
            </tr>
            <tr>
              <th style="width: 20%;">Safety Standards</th>
              <td style="width: 80%;">${schedule.safetyStandards.join(', ') || 'N/A'}</td>
            </tr>
          </table>
        </div>

        <div class="section">
          <div class="section-title">Section 2: Timing & Deadlines</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Frequency</th>
              <td style="width: 30%; text-transform: capitalize;">${schedule.frequency === "custom" ? `Every ${schedule.customFrequencyDays} days` : schedule.frequency}</td>
              <th style="width: 20%;">Start Date</th>
              <td style="width: 30%;">${formatDate(schedule.startDate)}</td>
            </tr>
            <tr>
              <th>Next Due Date</th>
              <td style="font-weight: bold;">${formatDate(schedule.nextDueDate)}</td>
              <th>Estimated Duration</th>
              <td>${schedule.estimatedDuration} hours</td>
            </tr>
            <tr>
              <th>Days Until Due</th>
              <td style="font-weight: bold;">${daysUntilDue < 0 ? Math.abs(daysUntilDue) + ' days overdue' : daysUntilDue === 0 ? 'Due today' : daysUntilDue + ' days remaining'}</td>
              <th>Last Completed</th>
              <td>${schedule.lastCompletedDate ? formatDate(schedule.lastCompletedDate) : 'Never'}</td>
            </tr>
          </table>
        </div>

        <div class="section">
          <div class="section-title">Section 3: Risk & Checklist Statistics</div>
          <table class="info-table">
            <tr>
              <th style="text-align: center;" colspan="4">Checklist Summary</th>
            </tr>
            <tr>
              <th style="width: 25%;">Total Categories</th>
              <td style="width: 25%;">${totalCategories}</td>
              <th style="width: 25%;">Total Items</th>
              <td style="width: 25%;">${totalItems}</td>
            </tr>
            <tr>
              <th>Required Categories</th>
              <td>${requiredCategories}</td>
              <th>Required Items</th>
              <td>${requiredItems}</td>
            </tr>
          </table>
          
          <table class="checkbox-table">
            <tr>
              <th style="text-align: center;" colspan="4">Risk Analysis Distribution</th>
            </tr>
            <tr>
              <th style="text-align: center;">Low Risk</th>
              <th style="text-align: center;">Medium Risk</th>
              <th style="text-align: center;">High Risk</th>
              <th style="text-align: center;">Critical Risk</th>
            </tr>
            <tr>
              <td style="text-align: center;">${riskDistribution['low'] || 0} items</td>
              <td style="text-align: center;">${riskDistribution['medium'] || 0} items</td>
              <td style="text-align: center;">${riskDistribution['high'] || 0} items</td>
              <td style="text-align: center;">${riskDistribution['critical'] || 0} items</td>
            </tr>
          </table>
        </div>

        <div class="section">
          <div class="section-title">Section 4: Checklist Categories</div>
          ${schedule.checklistCategories.length === 0 ? `<p style="font-size: 12px;">No checklist categories defined</p>` : ``}
          ${schedule.checklistCategories.map(category => `
          <div class="timeline-box">
            <div class="timeline-header">
              <span>${category.categoryName.toUpperCase()}</span>
              <span>Weight: ${category.weight}% | ${category.required ? 'REQUIRED' : 'OPTIONAL'}</span>
            </div>
            ${category.description ? `<p style="font-size: 11px; margin-bottom: 5px;">${category.description}</p>` : ''}
            <div style="font-size: 11px;">
              <strong>Items:</strong> ${category.checklistItems.length} total (${category.checklistItems.filter((i: any) => i.isRequired).length} required)
            </div>
          </div>
          `).join('')}
        </div>

        <div class="section">
          <div class="section-title">Section 5: Inspection History</div>
          ${historyRecords.length === 0 ? `<p style="font-size: 12px;">No inspection history available for this schedule</p>` : ``}
          ${historyRecords.map(record => `
          <div class="timeline-box">
            <div class="timeline-header">
              <span>COMPLETED: ${formatDate(record.completedDate)}</span>
              <span>COMPLIANCE: ${record.overallComplianceScore}% (${record.complianceStatus.replace('_', ' ').toUpperCase()})</span>
            </div>
            <table class="checkbox-table" style="margin-top: 5px; margin-bottom: 5px;">
              <tr>
                <th style="width: 25%;">Inspector</th>
                <td style="width: 25%;">${record.inspector}</td>
                <th style="width: 25%;">Duration</th>
                <td style="width: 25%;">${record.actualDuration} hours</td>
              </tr>
              <tr>
                <th>Admin Verified</th>
                <td>${record.adminVerified ? 'YES' : 'NO'}</td>
                <th>Violations Found</th>
                <td>${record.violations.length}</td>
              </tr>
            </table>
            
            ${record.adminVerified ? `
            <div style="padding: 5px; border: 1px dotted #000; margin-bottom: 5px; font-size: 11px;">
              <strong>Admin Verification:</strong> Verified by ${record.adminVerifiedByName || record.adminVerifiedBy || 'N/A'} at ${record.adminVerifiedAt ? formatDateTime(record.adminVerifiedAt) : 'N/A'}
              ${record.adminNotes ? `<br><strong>Notes:</strong> ${record.adminNotes}` : ''}
            </div>
            ` : ''}
            
            ${record.violations.length > 0 ? `
            <div style="margin-top: 8px;">
              <strong style="font-size: 11px;">Violations:</strong>
              <ul style="font-size: 11px; padding-left: 20px; margin-top: 2px;">
                ${record.violations.map((v: any) => `
                  <li>[${v.riskLevel.toUpperCase()}] ${v.description} (Location: ${v.location})</li>
                `).join('')}
              </ul>
            </div>
            ` : ''}
            
            ${record.notes ? `
            <div style="margin-top: 5px; font-size: 11px;">
              <strong>Inspector Notes:</strong> ${record.notes}
            </div>
            ` : ''}
          </div>
          `).join('')}
        </div>

        <div class="section">
          <div class="section-title">Section 6: System Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 15%;">Created By</th>
              <td style="width: 35%;">${schedule.createdBy || 'System'}</td>
              <th style="width: 15%;">Created At</th>
              <td style="width: 35%;">${formatDateTime(schedule.createdAt)}</td>
            </tr>
            <tr>
              <th>Last Updated</th>
              <td colspan="3">${formatDateTime(schedule.updatedAt)}</td>
            </tr>
          </table>
        </div>

        <div class="report-footer">
          <p>Safety Inspection Schedule Report | ID: ${schedule.id}</p>
          <p>Generated on ${currentDate} at ${currentTime}</p>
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
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-0">
        <div className="bg-white rounded-lg w-full">
          <div className="p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-4">
              <FileText className="h-6 w-6 text-teal-600" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Safety Inspection Details Report
            </h3>
            <p className="text-sm text-gray-600 mb-6">
              Generate a detailed safety report for <strong>{schedule.title}</strong> that opens in a new window with B&W print functionality.
            </p>
            
            <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-lg text-left">
              <h4 className="font-medium text-gray-900 mb-2">Report includes:</h4>
              <ul className="text-sm text-gray-700 space-y-1">
                <li>• Complete schedule & timing information</li>
                <li>• Risk analysis & checklist breakdown</li>
                <li>• Complete history of past inspections</li>
                <li>• Compliance scores & validation notes</li>
                <li>• Records of safety violations</li>
              </ul>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-3">
              <Button 
                onClick={handleExportReport}
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Download className="h-4 w-4 mr-2" />
                Generate Report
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
      </DialogContent>
    </Dialog>
  )
}
