"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Separator } from "@/components/ui/separator"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  Shield, 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  AlertTriangle, 
  CheckCircle, 
  FileText,
  Target,
  Building2,
  Tag,
  Settings,
  X,
  Download,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Minus,
  ThumbsUp,
  ThumbsDown
} from "lucide-react"
import type { SafetyInspectionRecord, SafetyChecklistRecord, SafetyChecklistCategoryRecord } from "@/types/safety-inspection"
import { format } from "date-fns"
import { apiClient } from "@/lib/api"
import { getRiskLevelColor } from "@/lib/constants/status-colors"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface SafetyInspectionRecordDetailProps {
  record: SafetyInspectionRecord | null
  isOpen: boolean
  onClose: () => void
}

export function SafetyInspectionRecordDetail({ 
  record, 
  isOpen, 
  onClose 
}: SafetyInspectionRecordDetailProps) {
  const [activeTab, setActiveTab] = useState("overview")
  const [historyRecords, setHistoryRecords] = useState<SafetyInspectionRecord[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)

  // Fetch history records when history tab is accessed
  useEffect(() => {
    if (record && activeTab === "history") {
      fetchHistoryRecords()
    }
  }, [record, activeTab])

  const fetchHistoryRecords = async () => {
    if (!record) return
    
    setIsLoadingHistory(true)
    try {
      console.log('🔍 Fetching history for record:', { 
        recordId: record.id, 
        scheduleId: record.scheduleId, 
        assetName: record.assetName 
      })

      // Get auth token from localStorage
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null;
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      // Add Authorization header if token exists
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      // Either source may fail on its own; a failure of one must not discard the other.
      const [scheduleResult, allRecordsResult] = await Promise.allSettled([
        // First try to get records by scheduleId
        apiClient.get<any>(`/safety-inspection/records/schedule/${record.scheduleId}?limit=50&sortBy=completedDate&sortOrder=desc`),
        // Also get all records and filter by assetName to catch records from different schedules of the same asset
        apiClient.get<any>(`/safety-inspection/records?limit=100&sortBy=completedDate&sortOrder=desc`),
      ])

      const scheduleData = scheduleResult.status === 'fulfilled' ? scheduleResult.value : { success: false }
      const allRecordsData = allRecordsResult.status === 'fulfilled' ? allRecordsResult.value : { success: false }

      console.log('📊 API responses:', {
        scheduleRecords: scheduleData.success ? scheduleData.data.records?.length : 0,
        allRecords: allRecordsData.success ? allRecordsData.data.records?.length : 0
      })
      
      let allRelatedRecords: SafetyInspectionRecord[] = []
      
      // Combine records from scheduleId and assetName
      if (scheduleData.success) {
        allRelatedRecords = [...(scheduleData.data.records || [])]
      }
      
      if (allRecordsData.success) {
        const assetRecords = (allRecordsData.data.records || []).filter((r: SafetyInspectionRecord) => 
          r.assetName === record.assetName && !allRelatedRecords.find(existing => existing.id === r.id)
        )
        console.log('🔗 Asset records found:', assetRecords.length, 'for asset:', record.assetName)
        allRelatedRecords = [...allRelatedRecords, ...assetRecords]
      }
      
      // Filter out the current record and sort by date
      const otherRecords = allRelatedRecords
        .filter((r: SafetyInspectionRecord) => r.id !== record.id)
        .sort((a, b) => new Date(b.completedDate).getTime() - new Date(a.completedDate).getTime())
      
      console.log('📋 Final history records:', otherRecords.length)
      setHistoryRecords(otherRecords)
    } catch (error) {
      console.error('Error fetching history records:', error)
      setHistoryRecords([])
    } finally {
      setIsLoadingHistory(false)
    }
  }

  if (!record) return null

  const getComplianceStatusColor = (status: string) => {
    switch (status) {
      case "compliant": return "bg-green-100 text-green-800"
      case "non_compliant": return "bg-red-100 text-red-800"
      case "requires_attention": return "bg-yellow-100 text-yellow-800"
      default: return "bg-gray-100 text-gray-800"
    }
  }

  const getChecklistStatusIcon = (status: string, completed: boolean) => {
    if (!completed) {
      return <XCircle className="h-4 w-4 text-red-500" />
    }
    
    switch (status) {
      case "compliant": return <CheckCircle2 className="h-4 w-4 text-green-500" />
      case "non_compliant": return <XCircle className="h-4 w-4 text-red-500" />
      case "requires_attention": return <AlertCircle className="h-4 w-4 text-yellow-500" />
      case "not_applicable": return <Minus className="h-4 w-4 text-gray-500" />
      default: return <Clock className="h-4 w-4 text-gray-500" />
    }
  }

  const getChecklistStatusColor = (status: string, completed: boolean) => {
    if (!completed) {
      return "bg-red-50 border-red-200"
    }
    
    switch (status) {
      case "compliant": return "bg-green-50 border-green-200"
      case "non_compliant": return "bg-red-50 border-red-200"
      case "requires_attention": return "bg-yellow-50 border-yellow-200"
      case "not_applicable": return "bg-gray-50 border-gray-200"
      default: return "bg-gray-50 border-gray-200"
    }
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A'
    return fmtDate(dateString)
  }

  const formatDateTime = (dateString: string) => {
    if (!dateString) return 'N/A'
    return fmtDateTime(dateString)
  }

  const formatTime = (timeString: string) => {
    if (!timeString) return 'N/A'
    try {
      const date = new Date(timeString)
      if (isNaN(date.getTime())) {
        return 'Invalid time'
      }
      return format(date, 'p')
    } catch (error) {
      return 'Invalid time'
    }
  }

  const calculateCompletedItems = () => {
    let total = 0
    let completed = 0
    
    record.categoryResults.forEach(category => {
      category.checklistItems.forEach(item => {
        total++
        if (item.completed) completed++
      })
    })
    
    return { completed, total, percentage: total > 0 ? Math.round((completed / total) * 100) : 0 }
  }

  const completionStats = calculateCompletedItems()

  const handleExportReport = async () => {
    // Fetch history records if not already loaded
    if (historyRecords.length === 0 && activeTab !== "history") {
      await fetchHistoryRecords()
    }
    
    // Generate individual inspection record report
    const reportHTML = generateRecordReportHTML()
    
    openPrintWindow(reportHTML)
  }

  const generateRecordReportHTML = () => {
    if (!record) return ''
    
    const currentDate = fmtDate(new Date())
    const currentTime = new Date().toLocaleTimeString()
    
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Safety Inspection Record Report - ${record.assetName}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.4; color: #000; background: #fff; padding: 20px; max-width: 1200px; margin: 0 auto; }
          .report-container { width: 100%; max-width: none; margin: 0; padding: 20px; }
          .header { text-align: center; margin-bottom: 30px; padding-bottom: 15px; border-bottom: 2px solid #000; }
          .header h1 { font-size: 24px; color: #000; margin-bottom: 8px; text-transform: uppercase; font-weight: bold; }
          .header p { font-size: 14px; color: #000; margin-bottom: 5px; }
          .header .generated-info { font-size: 12px; color: #000; }
          
          .section { margin-bottom: 20px; page-break-inside: avoid; }
          .section-title { font-size: 16px; font-weight: bold; color: #000; margin-bottom: 10px; padding-bottom: 5px; border-bottom: 1px solid #000; text-transform: uppercase; }
          
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
          .info-table th, .info-table td { padding: 8px 12px; text-align: left; border: 1px solid #000; font-size: 12px; }
          .info-table th { background: #f0f0f0; font-weight: bold; text-transform: uppercase; }
          .info-table td { background: #fff; }
          
          .checkbox-table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 16px; }
          .checkbox-table th, .checkbox-table td { padding: 6px 8px; text-align: left; border: 1px solid #000; font-size: 11px; }
          .checkbox-table th { background: #f0f0f0; font-weight: bold; text-transform: uppercase; }
          .checkbox-table td { background: #fff; }
          
          .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #000; text-align: center; color: #000; font-size: 11px; }

          @media print {
            .print-controls { display: none !important; }
            .report-container { max-width: none; margin: 0; padding: 10px; }
            body { padding: 0; }
            .header h1 { font-size: 20px; }
          }
        </style>
      </head>
      <body>
        <div class="print-controls" style="position: fixed; top: 20px; right: 20px; display: flex; gap: 10px; z-index: 1000;">
          <div style="background: #000; color: white; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-family: Arial, sans-serif; font-size: 11px; font-weight: bold; border: 1px solid #000; display: flex; align-items: center; gap: 8px;" onclick="window.print()">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect width="12" height="8" x="6" y="14"></rect></svg>
            Print / Save as PDF
          </div>
          <div style="background: #fff; color: #000; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-family: Arial, sans-serif; font-size: 11px; border: 1px solid #000; display: flex; align-items: center; gap: 8px;" onclick="window.close()">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            Close
          </div>
        </div>
        
        <div class="report-container">
          <div class="header">
            <h1>SAFETY INSPECTION RECORD</h1>
            <p>${record.assetName} - ${formatDate(record.completedDate)}</p>
            <div class="generated-info">Generated on ${currentDate} at ${currentTime}</div>
          </div>
          
          <div class="section">
            <div class="section-title">SECTION 1: INSPECTION OVERVIEW</div>
            <table class="info-table">
              <tr><th style="width: 30%;">Field</th><th style="width: 70%;">Value</th></tr>
              <tr><td><strong>Asset</strong></td><td>${record.assetName}</td></tr>
              <tr><td><strong>Department</strong></td><td>${record.department}</td></tr>
              <tr><td><strong>Inspector</strong></td><td>${record.inspector}</td></tr>
              <tr><td><strong>Completed Date</strong></td><td>${formatDateTime(record.completedDate)}</td></tr>
              <tr><td><strong>Start Time</strong></td><td>${formatTime(record.startTime)}</td></tr>
              <tr><td><strong>End Time</strong></td><td>${formatTime(record.endTime)}</td></tr>
              <tr><td><strong>Status</strong></td><td>${record.complianceStatus.replace('_', ' ').toUpperCase()}</td></tr>
              <tr><td><strong>Compliance Score</strong></td><td>${record.overallComplianceScore}%</td></tr>
              <tr><td><strong>Completion Rate</strong></td><td>${completionStats.percentage}% (${completionStats.completed}/${completionStats.total} items)</td></tr>
              <tr><td><strong>Admin Verified</strong></td><td>${record.adminVerified ? `Yes (by ${record.adminVerifiedByName || record.adminVerifiedBy || 'N/A'}) - ${record.adminVerifiedAt ? formatDateTime(record.adminVerifiedAt) : 'N/A'}` : 'No'}</td></tr>
              ${record.reasonForDue ? `<tr><td><strong>Overdue Reason</strong></td><td style="color: #b91c1c; font-weight: bold;">${record.reasonForDue}</td></tr>` : ''}
              ${record.notes ? `<tr><td><strong>Inspection Notes</strong></td><td>${record.notes}</td></tr>` : ''}
              ${record.adminVerified && record.adminNotes ? `<tr><td><strong>Verification Notes</strong></td><td>${record.adminNotes}</td></tr>` : ''}
            </table>
          </div>
          
          <div class="section">
            <div class="section-title">SECTION 2: DETAILED CHECKLIST RESULTS</div>
            ${record.categoryResults.map(category => `
              <div style="margin-bottom: 8px; font-weight: bold; font-size: 13px; text-transform: uppercase;">
                ${category.categoryName} (Score: ${category.categoryComplianceScore}%)
              </div>
              <table class="checkbox-table">
                <tr>
                  <th style="width: 40%;">Description</th>
                  <th style="width: 15%;">Standard</th>
                  <th style="width: 15%;">Risk Level</th>
                  <th style="width: 15%;">Status</th>
                  <th style="width: 15%;">Notes / Action</th>
                </tr>
                ${category.checklistItems.map(item => `
                  <tr>
                    <td>${item.description}</td>
                    <td>${item.safetyStandard || 'N/A'}</td>
                    <td>${item.riskLevel.toUpperCase()}</td>
                    <td>${item.completed ? item.status.replace('_', ' ').toUpperCase() : 'NOT COMPLETED'}</td>
                    <td>${item.notes || '-'}${item.correctiveAction ? `<br><b>Action:</b> ${item.correctiveAction}` : ''}</td>
                  </tr>
                `).join('')}
              </table>
            `).join('')}
          </div>
          
          ${record.violations.length > 0 ? `
          <div class="section">
            <div class="section-title">SECTION 3: SAFETY VIOLATIONS FOUND</div>
            <table class="checkbox-table">
              <tr>
                <th style="width: 25%;">Description</th>
                <th style="width: 10%;">Risk Level</th>
                <th style="width: 15%;">Location</th>
                <th style="width: 10%;">Priority</th>
                <th style="width: 15%;">Assigned To</th>
                <th style="width: 25%;">Action / Status</th>
              </tr>
              ${record.violations.map(violation => `
                <tr>
                  <td>${violation.description}</td>
                  <td>${violation.riskLevel.toUpperCase()}</td>
                  <td>${violation.location}</td>
                  <td>${violation.priority}</td>
                  <td>${violation.assignedTo || 'Unassigned'}</td>
                  <td><strong>Status:</strong> ${violation.status}<br><strong>Action:</strong> ${violation.correctiveAction || 'None'}</td>
                </tr>
              `).join('')}
            </table>
          </div>
          ` : ''}
          
          ${historyRecords.length > 0 ? `
          <div class="section">
            <div class="section-title">SECTION ${record.violations.length > 0 ? '4' : '3'}: INSPECTION HISTORY (${historyRecords.length} PREVIOUS RECORDS)</div>
            ${historyRecords.slice(0, 10).map(historyRecord => `
              <div style="margin-bottom: 20px; page-break-inside: avoid; border: 1px solid #000;">
                <table class="info-table" style="margin-bottom: 0; border: none;">
                  <tr>
                    <th colspan="4" style="background: #e5e5e5; font-size: 13px; border: none; border-bottom: 1px solid #000;">
                       ${formatDateTime(historyRecord.completedDate)} - ${historyRecord.complianceStatus.replace('_', ' ').toUpperCase()} (${historyRecord.overallComplianceScore}% Compliance)
                    </th>
                  </tr>
                  <tr>
                    <td style="width: 25%; border: none; border-bottom: 1px solid #000; border-right: 1px solid #000;"><strong>Inspector:</strong><br>${historyRecord.inspector}</td>
                    <td style="width: 25%; border: none; border-bottom: 1px solid #000; border-right: 1px solid #000;"><strong>Duration:</strong><br>${historyRecord.actualDuration} hours</td>
                    <td style="width: 25%; border: none; border-bottom: 1px solid #000; border-right: 1px solid #000;"><strong>Violations:</strong><br>${historyRecord.violations.length} found</td>
                    <td style="width: 25%; border: none; border-bottom: 1px solid #000;"><strong>Admin Verified:</strong><br>${historyRecord.adminVerified ? 'Yes' : 'Pending'}</td>
                  </tr>
                </table>
                
                ${historyRecord.adminVerified ? `
                <table class="info-table" style="margin-bottom: 0; border: none; border-top: none;">
                  <tr>
                    <td style="border: none; border-bottom: 1px solid #000;">
                      <strong>Admin Verification:</strong> Verified by ${historyRecord.adminVerifiedByName || historyRecord.adminVerifiedBy || 'N/A'} at ${historyRecord.adminVerifiedAt ? formatDateTime(historyRecord.adminVerifiedAt) : 'N/A'}
                      ${historyRecord.adminNotes ? `<br><strong>Notes:</strong> ${historyRecord.adminNotes}` : ''}
                    </td>
                  </tr>
                </table>
                ` : ''}

                ${historyRecord.notes ? `
                <table class="info-table" style="margin-bottom: 0; border: none; border-top: none;">
                  <tr>
                    <td style="border: none; border-bottom: 1px solid #000;">
                      <strong>Inspection Notes:</strong><br>${historyRecord.notes}
                    </td>
                  </tr>
                </table>
                ` : ''}

                <table class="info-table" style="margin-bottom: 0; border: none; border-top: none;">
                  <tr>
                    <td style="border: none; padding: 0;">
                      <table style="width: 100%; border-collapse: collapse;">
                        <tr><td colspan="2" style="padding: 6px 12px; font-weight: bold; background: #f9f9f9; border-bottom: 1px solid #000;">Checklist Summary:</td></tr>
                        ${historyRecord.categoryResults.map(category => {
                          const completedItems = category.checklistItems.filter(item => item.completed).length
                          const totalItems = category.checklistItems.length
                          const completionPercentage = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0
                          return `
                          <tr>
                            <td style="padding: 6px 12px; border-bottom: 1px solid #eee; width: 70%;">${category.categoryName}</td>
                            <td style="padding: 6px 12px; text-align: right; border-bottom: 1px solid #eee; width: 30%;">${completedItems}/${totalItems} items (<strong>${completionPercentage}%</strong>)</td>
                          </tr>
                          `
                        }).join('')}
                      </table>
                    </td>
                  </tr>
                </table>
              </div>
            `).join('')}
            ${historyRecords.length > 10 ? `
            <div style="font-size: 11px; text-align: center; margin-top: 8px;">
              Showing latest 10 inspections of ${historyRecords.length} total records
            </div>
            ` : ''}
          </div>
          ` : `
          <div class="section">
            <div class="section-title">SECTION ${record.violations.length > 0 ? '4' : '3'}: INSPECTION HISTORY</div>
            <p style="font-size: 12px; font-style: italic;">No inspection history available for this schedule.</p>
          </div>
          `}
          
          <div class="footer">
            <p>FMMS 360 Dashboard System - Safety Inspection Management</p>
            <p>Report generated on ${currentDate} for ${record.assetName}</p>
          </div>
        </div>
      </body>
      </html>
    `
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Safety Inspection Record - {record.assetName}
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                onClick={handleExportReport}
                variant="outline"
                size="sm"
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Export Report
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={onClose}
                className="h-6 w-6 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0 overflow-hidden mt-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="checklist">Completed Checklist</TabsTrigger>
            <TabsTrigger value="violations">Violations</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>

          <ScrollArea className="flex-1 min-h-0 mt-4 pr-4">
            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="glass-card"
                >
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-bold text-green-600">{completionStats.percentage}%</div>
                    <div className="text-sm text-muted-foreground">Completion Rate</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {completionStats.completed}/{completionStats.total} items
                    </div>
                  </CardContent>
                </Card>
                <Card className="glass-card"
                >
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-bold text-teal-600">{record.overallComplianceScore}%</div>
                    <div className="text-sm text-muted-foreground">Compliance Score</div>
                  </CardContent>
                </Card>
                <Card className="glass-card"
                >
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-bold text-purple-600">{record.actualDuration}h</div>
                    <div className="text-sm text-muted-foreground">Duration</div>
                  </CardContent>
                </Card>
                <Card className="glass-card"
                >
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-bold text-red-600">{record.violations.length}</div>
                    <div className="text-sm text-muted-foreground">Violations</div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Inspection Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Asset:</span>
                      <span className="text-sm">{record.assetName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Tag className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Department:</span>
                      <span className="text-sm">{record.department}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Inspector:</span>
                      <span className="text-sm">{record.inspector}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Completed Date:</span>
                      <span className="text-sm">{formatDate(record.completedDate)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Time:</span>
                      <span className="text-sm">{formatTime(record.startTime)} - {formatTime(record.endTime)}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-4 w-4" />
                      Status & Compliance
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Compliance Status:</span>
                      <Badge className={getComplianceStatusColor(record.complianceStatus)}>
                        {record.complianceStatus.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Admin Verified:</span>
                      <Badge variant={record.adminVerified ? "default" : "secondary"}>
                        {record.adminVerified ? "Yes" : "No"}
                      </Badge>
                    </div>
                    {record.adminVerified && (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Verified By:</span>
                          <span className="text-sm">{record.adminVerifiedByName || record.adminVerifiedBy || 'N/A'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Verified At:</span>
                          <span className="text-sm">{record.adminVerifiedAt ? formatDateTime(record.adminVerifiedAt) : 'N/A'}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Corrective Actions Required:</span>
                      <Badge variant={record.correctiveActionsRequired ? "destructive" : "secondary"}>
                        {record.correctiveActionsRequired ? "Yes" : "No"}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {record.reasonForDue && (
                <Card
                  style={{
                    background: 'linear-gradient(135deg, rgba(255, 241, 242, 0.95) 0%, rgba(254, 226, 226, 0.95) 100%)',
                    borderRadius: "1rem",
                    border: "1px solid rgba(252, 165, 165, 0.6)",
                  }}
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-red-700">
                      <AlertCircle className="h-4 w-4" />
                      Reason for Delay
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-red-800 whitespace-pre-wrap font-medium">{record.reasonForDue}</p>
                  </CardContent>
                </Card>
              )}

              {record.notes && (
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Inspection Notes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{record.notes}</p>
                  </CardContent>
                </Card>
              )}

              {record.adminVerified && record.adminNotes && (
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Shield className="h-4 w-4" />
                      Admin Verification Notes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{record.adminNotes}</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="checklist" className="space-y-4">
              <div className="space-y-6">
                {record.categoryResults.map((category) => (
                  <Card 
                    key={category.categoryId} 
                    className="border-l-4 border-l-primary glass-card"
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                          <Settings className="h-4 w-4" />
                          {category.categoryName}
                        </CardTitle>
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>Score: <strong>{category.categoryComplianceScore}%</strong></span>
                          <span>Weight: <strong>{category.weight}%</strong></span>
                          <span>Time: <strong>{category.timeSpent}m</strong></span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {category.checklistItems.map((item) => (
                          <div 
                            key={item.itemId} 
                            className={`flex items-start gap-3 p-4 border rounded-lg ${getChecklistStatusColor(item.status, item.completed)}`}
                          >
                            <div className="flex-shrink-0">
                              {getChecklistStatusIcon(item.status, item.completed)}
                            </div>
                            <div className="flex-1 space-y-2">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{item.description}</span>
                                <Badge className={getRiskLevelColor(item.riskLevel)} variant="outline">
                                  {item.riskLevel}
                                </Badge>
                              </div>
                              {item.safetyStandard && (
                                <p className="text-xs text-muted-foreground">
                                  Standard: {item.safetyStandard}
                                </p>
                              )}
                              <div className="flex items-center gap-2">
                                <Badge 
                                  variant={item.completed ? "default" : "destructive"}
                                  className="text-xs"
                                >
                                  {item.completed ? item.status.replace('_', ' ') : 'Not Completed'}
                                </Badge>
                              </div>
                              {item.notes && (
                                <div className="bg-teal-50 border border-teal-200 rounded p-2">
                                  <p className="text-xs text-teal-800">
                                    <strong>Notes:</strong> {item.notes}
                                  </p>
                                </div>
                              )}
                              {item.correctiveAction && (
                                <div className="bg-yellow-50 border border-yellow-200 rounded p-2">
                                  <p className="text-xs text-yellow-800">
                                    <strong>Corrective Action:</strong> {item.correctiveAction}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="violations" className="space-y-4">
              {record.violations.length > 0 ? (
                <div className="space-y-4">
                  {record.violations.map((violation) => (
                    <Card 
                      key={violation.id} 
                      className="border-l-4 border-l-red-500 glass-card"
                    >
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <CardTitle className="flex items-center gap-2 text-red-700">
                            <AlertTriangle className="h-4 w-4" />
                            {violation.description}
                          </CardTitle>
                          <Badge className={getRiskLevelColor(violation.riskLevel)}>
                            {violation.riskLevel}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="font-medium">Location:</span>
                            <span className="ml-2">{violation.location}</span>
                          </div>
                          <div>
                            <span className="font-medium">Priority:</span>
                            <Badge variant="outline" className="ml-2">
                              {violation.priority}
                            </Badge>
                          </div>
                          <div>
                            <span className="font-medium">Status:</span>
                            <Badge variant="outline" className="ml-2">
                              {violation.status}
                            </Badge>
                          </div>
                          {violation.assignedTo && (
                            <div>
                              <span className="font-medium">Assigned To:</span>
                              <span className="ml-2">{violation.assignedTo}</span>
                            </div>
                          )}
                          {violation.dueDate && (
                            <div>
                              <span className="font-medium">Due Date:</span>
                              <span className="ml-2">{formatDate(violation.dueDate)}</span>
                            </div>
                          )}
                          {violation.safetyStandard && (
                            <div>
                              <span className="font-medium">Standard:</span>
                              <span className="ml-2">{violation.safetyStandard}</span>
                            </div>
                          )}
                        </div>
                        <div className="bg-red-50 border border-red-200 rounded p-3">
                          <h4 className="font-medium text-red-800 mb-2">Corrective Action Required:</h4>
                          <p className="text-sm text-red-700">{violation.correctiveAction}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="glass-card"
                >
                  <CardContent className="text-center py-8">
                    <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500" />
                    <h3 className="text-lg font-semibold text-green-700 mb-2">No Violations Found</h3>
                    <p className="text-muted-foreground">This inspection found no safety violations.</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="history" className="space-y-4">
              {isLoadingHistory ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                  <p className="text-muted-foreground">Loading inspection history...</p>
                </div>
              ) : historyRecords.length > 0 ? (
                <div className="space-y-4">
                  {historyRecords.map((historyRecord, index) => (
                    <Card 
                      key={historyRecord.id} 
                      className="border-l-2 border-l-primary glass-card"
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <Badge 
                              variant={historyRecord.status === 'completed' ? 'default' : 'secondary'}
                              className="capitalize"
                            >
                              {historyRecord.status.replace('_', ' ')}
                            </Badge>
                            <Badge 
                              className={getComplianceStatusColor(historyRecord.complianceStatus)}
                            >
                              {historyRecord.complianceStatus.replace('_', ' ')}
                            </Badge>
                            <span className="text-sm font-medium">{historyRecord.overallComplianceScore}% compliance</span>
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {formatDateTime(historyRecord.completedDate)}
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3 text-sm">
                          <div>
                            <span className="font-medium text-muted-foreground">Inspector:</span>
                            <p>{historyRecord.inspector}</p>
                          </div>
                          <div>
                            <span className="font-medium text-muted-foreground">Duration:</span>
                            <p>{historyRecord.actualDuration} hours</p>
                          </div>
                          <div>
                            <span className="font-medium text-muted-foreground">Violations:</span>
                            <p className={historyRecord.violations.length > 0 ? 'text-red-600 font-medium' : 'text-green-600'}>
                              {historyRecord.violations.length} found
                            </p>
                          </div>
                          <div>
                            <span className="font-medium text-muted-foreground">Admin Verified:</span>
                            <p className={historyRecord.adminVerified ? 'text-green-600' : 'text-yellow-600'}>
                              {historyRecord.adminVerified ? 'Yes' : 'Pending'}
                            </p>
                          </div>
                        </div>

                        {historyRecord.adminVerified && (
                          <div className="bg-teal-50 border border-teal-200 rounded p-3 mb-3">
                            <div className="flex items-center gap-2 mb-1">
                              <CheckCircle className="h-4 w-4 text-teal-600" />
                              <span className="text-sm font-medium text-teal-800">Admin Verification</span>
                            </div>
                            <div className="text-sm text-teal-700">
                              <p><strong>Verified by:</strong> {historyRecord.adminVerifiedByName || historyRecord.adminVerifiedBy || 'N/A'}</p>
                              <p><strong>Verified at:</strong> {historyRecord.adminVerifiedAt ? formatDateTime(historyRecord.adminVerifiedAt) : 'N/A'}</p>
                              {historyRecord.adminNotes && (
                                <p className="mt-1"><strong>Notes:</strong> {historyRecord.adminNotes}</p>
                              )}
                            </div>
                          </div>
                        )}

                        {historyRecord.notes && (
                          <div className="bg-gray-50 border border-gray-200 rounded p-3 mb-3">
                            <h4 className="text-sm font-medium text-gray-800 mb-1">Inspection Notes:</h4>
                            <p className="text-sm text-gray-700">{historyRecord.notes}</p>
                          </div>
                        )}

                        {/* Checklist Summary */}
                        <div className="border-t pt-3">
                          <h4 className="text-sm font-medium mb-2">Checklist Summary:</h4>
                          <div className="space-y-2">
                            {historyRecord.categoryResults.map((category) => {
                              const completedItems = category.checklistItems.filter(item => item.completed).length
                              const totalItems = category.checklistItems.length
                              const completionPercentage = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0
                              
                              return (
                                <div key={category.categoryId} className="flex items-center justify-between text-sm">
                                  <span className="font-medium">{category.categoryName}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-muted-foreground">
                                      {completedItems}/{totalItems} items
                                    </span>
                                    <Badge 
                                      variant="outline" 
                                      className={
                                        completionPercentage === 100 ? 'border-green-500 text-green-700' :
                                        completionPercentage >= 80 ? 'border-yellow-500 text-yellow-700' :
                                        'border-red-500 text-red-700'
                                      }
                                    >
                                      {completionPercentage}%
                                    </Badge>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>

                        {historyRecord.violations.length > 0 && (
                          <div className="border-t pt-3 mt-3">
                            <h4 className="text-sm font-medium text-red-700 mb-2">
                              Safety Violations ({historyRecord.violations.length}):
                            </h4>
                            <div className="space-y-2">
                              {historyRecord.violations.slice(0, 3).map((violation) => (
                                <div key={violation.id} className="bg-red-50 border border-red-200 rounded p-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium text-red-800">{violation.description}</span>
                                    <Badge className={getRiskLevelColor(violation.riskLevel)}>
                                      {violation.riskLevel}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-red-700 mt-1">{violation.location}</p>
                                </div>
                              ))}
                              {historyRecord.violations.length > 3 && (
                                <p className="text-xs text-muted-foreground">
                                  +{historyRecord.violations.length - 3} more violations
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="glass-card"
                >
                  <CardContent className="text-center py-8">
                    <Clock className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                    <h3 className="text-lg font-semibold text-gray-700 mb-2">No Inspection History</h3>
                    <p className="text-muted-foreground">No previous inspections found for this schedule.</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
