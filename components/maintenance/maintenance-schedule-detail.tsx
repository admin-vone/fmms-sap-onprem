"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Separator } from "@/components/ui/separator"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  Settings, 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  AlertTriangle, 
  CheckCircle, 
  FileText,
  Wrench,
  Building2,
  Tag,
  Package,
  X,
  Printer,
  Download
} from "lucide-react"
import { useMaintenanceStore } from "@/stores/maintenance-store"
import { MaintenanceRecordForm } from "./maintenance-record-form"
import { formatDuration } from "@/lib/duration-utils"
import type { MaintenanceSchedule } from "@/types/maintenance"
import { getSchedulePriorityColor as getPriorityColor, getScheduleStatusColor as getStatusColor } from "@/lib/constants/status-colors"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface MaintenanceScheduleDetailProps {
  schedule: MaintenanceSchedule | null
  isOpen: boolean
  onClose: () => void
}

export function MaintenanceScheduleDetail({ 
  schedule, 
  isOpen, 
  onClose 
}: MaintenanceScheduleDetailProps) {
  const [activeTab, setActiveTab] = useState("overview")
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)

  if (!schedule) return null

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active": return <CheckCircle className="h-4 w-4" />
      case "completed": return <CheckCircle className="h-4 w-4" />
      case "overdue": return <AlertTriangle className="h-4 w-4" />
      case "inactive": return <Clock className="h-4 w-4" />
      default: return <Clock className="h-4 w-4" />
    }
  }

  const formatDate = (dateString: string) => fmtDate(dateString)

  const formatDateTime = (dateString: string) => fmtDateTime(dateString)

  const getDaysUntilDue = (dueDateString: string) => {
    const dueDate = new Date(dueDateString)
    const today = new Date()
    const diffTime = dueDate.getTime() - today.getTime()
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return diffDays
  }

  const isOverdue = (dueDateString: string) => {
    return new Date(dueDateString) < new Date()
  }

  const handleStartMaintenance = () => {}

  const handlePrint = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  const handleDownloadReport = async () => {
    setIsGeneratingReport(true)
    
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

    
      setIsGeneratingReport(false)
  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())

    const daysUntilDue = getDaysUntilDue(schedule.nextDueDate)
    const totalEstimatedTime = schedule.parts.reduce((total, part) => total + part.estimatedTime, 0)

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
        <title>Maintenance Schedule Detailed Report - ${schedule.title}</title>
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
          
          .content-text {
            /* No border, background or padding. This div is ALWAYS rendered inside an
               .info-table <td>, which already draws the cell border and its own padding —
               styling it as a box again printed a visible box inside a box. */
            white-space: pre-wrap;
            word-wrap: break-word;
            font-size: 12px;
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
          <h1>MAINTENANCE SCHEDULE INDIVIDUAL REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
        </div>
        
        <!-- Section 1: Schedule Information -->
        <div class="section">
          <div class="section-title">Section 1: Schedule Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Schedule Title</strong></td>
              <td>${schedule.title}</td>
            </tr>
            <tr>
              <td><strong>Asset Name</strong></td>
              <td>${schedule.assetName}</td>
            </tr>
            <tr>
              <td><strong>Asset Tag</strong></td>
              <td>${schedule.assetTag || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Asset Type</strong></td>
              <td>${schedule.assetType}</td>
            </tr>
            <tr>
              <td><strong>Location</strong></td>
              <td>${schedule.location}</td>
            </tr>
            <tr>
              <td><strong>Department</strong></td>
              <td>${schedule.department}</td>
            </tr>
            <tr>
              <td><strong>Status</strong></td>
              <td>${getStatusDisplay(schedule.status)}</td>
            </tr>
            <tr>
              <td><strong>Priority</strong></td>
              <td>${getPriorityDisplay(schedule.priority)}</td>
            </tr>
            <tr>
              <td><strong>Frequency</strong></td>
              <td>${schedule.frequency === "custom" 
                ? `Every ${schedule.customFrequencyDays} days`
                : schedule.frequency.charAt(0).toUpperCase() + schedule.frequency.slice(1)
              }</td>
            </tr>
            <tr>
              <td><strong>Next Due Date</strong></td>
              <td>${formatDate(schedule.nextDueDate)}${isOverdue(schedule.nextDueDate) 
                ? ` (OVERDUE by ${Math.abs(daysUntilDue)} days)`
                : daysUntilDue <= 7 
                ? ` (${daysUntilDue} days remaining)`
                : ''
              }</td>
            </tr>
            <tr>
              <td><strong>Start Date</strong></td>
              <td>${formatDate(schedule.startDate)}</td>
            </tr>
            <tr>
              <td><strong>Last Completed</strong></td>
              <td>${schedule.lastCompletedDate ? formatDate(schedule.lastCompletedDate) : 'Never'}</td>
            </tr>
            <tr>
              <td><strong>Estimated Duration</strong></td>
              <td>${schedule.estimatedDuration} hours</td>
            </tr>
            <tr>
              <td><strong>Total Estimated Time</strong></td>
              <td>${Math.round(totalEstimatedTime / 60)} hours</td>
            </tr>
            <tr>
              <td><strong>Assigned Technician</strong></td>
              <td>${schedule.assignedTechnician || 'Unassigned'}</td>
            </tr>
            <tr>
              <td><strong>Access Type</strong></td>
              <td>${schedule.isOpenTicket ? 'Open Access (All Departments)' : 'Department Only'}</td>
            </tr>
            ${!schedule.isOpenTicket && schedule.assignedDepartment ? `
            <tr>
              <td><strong>Assigned Department</strong></td>
              <td>${schedule.assignedDepartment}</td>
            </tr>
            ` : ''}
            ${!schedule.isOpenTicket && schedule.assignedUsers && schedule.assignedUsers.length > 0 ? `
            <tr>
              <td><strong>Assigned Users</strong></td>
              <td>${schedule.assignedUsers.join(', ')} (${schedule.assignedUsers.length} user${schedule.assignedUsers.length !== 1 ? 's' : ''})</td>
            </tr>
            ` : ''}
            <tr>
              <td><strong>Total Parts</strong></td>
              <td>${schedule.parts.length} parts</td>
            </tr>
            <tr>
              <td><strong>Created Date</strong></td>
              <td>${formatDateTime(schedule.createdAt)}</td>
            </tr>
            <tr>
              <td><strong>Last Updated</strong></td>
              <td>${formatDateTime(schedule.updatedAt)}</td>
            </tr>
          </table>
        </div>
        
        ${schedule.description ? `
        <!-- Section 2: Description -->
        <div class="section">
          <div class="section-title">Section 2: Description</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Description</strong></td>
              <td>
                <div class="content-text">${schedule.description}</div>
              </td>
            </tr>
          </table>
        </div>
        ` : ''}
        
        <!-- Section ${schedule.description ? '3' : '2'}: Parts Information -->
        <div class="section">
          <div class="section-title">Section ${schedule.description ? '3' : '2'}: Parts Information (${schedule.parts.length} parts)</div>
          ${schedule.parts.length === 0 ? `
            <p style="font-size: 12px; color: #000;">No parts defined for this maintenance schedule</p>
          ` : `
            <table class="checkbox-table">
              <tr>
                <th style="width: 5%;">#</th>
                <th style="width: 20%;">Part Name</th>
                <th style="width: 12%;">SKU</th>
                <th style="width: 10%;">Estimated Time (hours)</th>
                <th style="width: 12%;">Replacement Required</th>
                <th style="width: 12%;">Replacement Frequency</th>
                <th style="width: 12%;">Last Replacement</th>
                <th style="width: 17%;">Instructions</th>
              </tr>
              ${schedule.parts.map((part, partIndex) => `
                <tr>
                  <td>${partIndex + 1}</td>
                  <td>${part.partName}</td>
                  <td>${part.partSku}</td>
                  <td>${Math.round(part.estimatedTime / 60)}</td>
                  <td>${part.requiresReplacement ? 'Yes' : 'No'}</td>
                  <td>${part.replacementFrequency ? `Every ${part.replacementFrequency} cycles` : 'N/A'}</td>
                  <td>${part.lastReplacementDate ? formatDate(part.lastReplacementDate) : 'Never'}</td>
                  <td>${part.instructions || 'N/A'}</td>
                </tr>
              `).join('')}
            </table>
          `}
        </div>
        
        ${schedule.checklist && schedule.checklist.length > 0 ? `
        <!-- Section ${schedule.description ? '4' : '3'}: General Maintenance Checklist -->
        <div class="section">
          <div class="section-title">Section ${schedule.description ? '4' : '3'}: General Maintenance Checklist (${schedule.checklist.length} items)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 8%;">#</th>
              <th style="width: 50%;">Description</th>
              <th style="width: 12%;">Required</th>
              <th style="width: 12%;">Status</th>
              <th style="width: 18%;">Notes</th>
            </tr>
            ${schedule.checklist.map((item, itemIndex) => `
              <tr>
                <td>${itemIndex + 1}</td>
                <td>${item.description}</td>
                <td>${item.isRequired ? 'Yes' : 'No'}</td>
                <td>${item.status.charAt(0).toUpperCase() + item.status.slice(1)}</td>
                <td>${item.notes || 'N/A'}</td>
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

  const daysUntilDue = getDaysUntilDue(schedule.nextDueDate)
  const totalEstimatedTime = schedule.parts.reduce((total, part) => total + part.estimatedTime, 0)

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col">
          {/* No p-0 on DialogContent and no px-6 here: DialogHeader already carries `-mx-6 px-6`,
              which with p-0 pulled the header 24px OUTSIDE the dialog on each side. */}
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Settings className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-xl font-semibold">{schedule.title}</h2>
                  <p className="text-sm text-muted-foreground">{schedule.assetName} • {schedule.location}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* Action Buttons - Hidden when printing */}
                <div className="flex gap-2 print:hidden">
                  <Button variant="outline" onClick={handlePrint} size="sm">
                    <Printer className="h-4 w-4 mr-2" />
                    Print
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={handleDownloadReport}
                    disabled={isGeneratingReport}
                    size="sm"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    {isGeneratingReport ? "Generating..." : "Download Report"}
                  </Button>
                </div>
                <Button variant="ghost" size="sm" onClick={onClose} className="print:hidden">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-scroll">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col print:hidden">
              <div className="pt-1">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="parts">Parts & Checklist</TabsTrigger>
                  <TabsTrigger value="history">History</TabsTrigger>
                </TabsList>
              </div>

              <div className="flex-1 overflow-y-auto pb-6">
                <TabsContent value="overview" className="space-y-6 mt-4">
                  {/* Status and Actions */}
                  <Card className="glass-card"
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <Wrench className="h-5 w-5" />
                          Status & Schedule
                        </span>
                        {/* <Button onClick={handleStartMaintenance} className="ml-auto print:hidden">
                          <Settings className="h-4 w-4 mr-2" />
                          Start Maintenance
                        </Button> */}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-muted-foreground">Status</label>
                          <div className="flex items-center gap-2">
                            {getStatusIcon(schedule.status)}
                            <Badge variant={getStatusColor(schedule.status)} className="capitalize">
                              {schedule.status}
                            </Badge>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-muted-foreground">Priority</label>
                          <Badge variant={getPriorityColor(schedule.priority)} className="capitalize">
                            {schedule.priority}
                          </Badge>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-muted-foreground">Next Due</label>
                          <div>
                            <div className="text-sm font-medium">{formatDate(schedule.nextDueDate)}</div>
                            <div className={`text-xs ${
                              isOverdue(schedule.nextDueDate) ? 'text-red-600' : 
                              daysUntilDue <= 3 ? 'text-orange-600' : 
                              'text-muted-foreground'
                            }`}>
                              {isOverdue(schedule.nextDueDate) 
                                ? `${Math.abs(daysUntilDue)} days overdue`
                                : daysUntilDue === 0 
                                ? 'Due today'
                                : `${daysUntilDue} days remaining`
                              }
                            </div>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-muted-foreground">Est. Duration</label>
                          <div className="flex items-center gap-1">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{formatDuration(schedule.estimatedDuration, 'long')}</span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Asset Information */}
                  <Card className="glass-card"
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Building2 className="h-5 w-5" />
                        Asset Information
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Asset Name</label>
                            <p className="text-sm font-medium">{schedule.assetName}</p>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Asset Tag</label>
                            <p className="text-sm">{schedule.assetTag || "N/A"}</p>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Asset Type</label>
                            <p className="text-sm">{schedule.assetType}</p>
                          </div>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Location</label>
                            <div className="flex items-center gap-1">
                              <MapPin className="h-4 w-4 text-muted-foreground" />
                              <p className="text-sm">{schedule.location}</p>
                            </div>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Department</label>
                            <p className="text-sm">{schedule.department}</p>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Assigned Technician</label>
                            <div className="flex items-center gap-1">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <p className="text-sm">{schedule.assignedTechnician || "Unassigned"}</p>
                            </div>
                          </div>
                        </div>

                        {/* Assignment & Access Control Section */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 p-4 bg-slate-50 rounded-lg">
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Access Type</label>
                            <div className="flex items-center gap-2 mt-1">
                              {schedule.isOpenTicket ? (
                                <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50">
                                  🏢 Department Open
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-teal-600 border-teal-300 bg-teal-50">
                                  👥 User Specific
                                </Badge>
                              )}
                            </div>
                          </div>
                          {schedule.isOpenTicket && schedule.assignedDepartment && (
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Assigned Department</label>
                              <div className="flex items-center gap-1 mt-1">
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                                <p className="text-sm font-medium">{schedule.assignedDepartment}</p>
                              </div>
                            </div>
                          )}
                          {!schedule.isOpenTicket && schedule.assignedUsers && schedule.assignedUsers.length > 0 && (
                            <div className="md:col-span-2">
                              <label className="text-sm font-medium text-muted-foreground">Assigned Users</label>
                              <div className="flex flex-wrap gap-2 mt-1">
                                {schedule.assignedUsers.map((userName, index) => (
                                  <Badge key={index} variant="secondary" className="text-xs">
                                    <User className="h-3 w-3 mr-1" />
                                    {userName}
                                  </Badge>
                                ))}
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {schedule.assignedUsers.length} user{schedule.assignedUsers.length !== 1 ? 's' : ''} assigned
                              </p>
                            </div>
                          )}
                          {schedule.isOpenTicket && (
                            <div className="md:col-span-2">
                              <p className="text-sm text-muted-foreground">
                                🏢 This maintenance schedule is open to all users in the assigned department. Any technician from the assigned department can perform this maintenance.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Schedule Information */}
                  <Card className="glass-card"
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Schedule Information
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Frequency</label>
                            <Badge variant="outline" className="capitalize">
                              {schedule.frequency === "custom" 
                                ? `Every ${schedule.customFrequencyDays} days`
                                : schedule.frequency
                              }
                            </Badge>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Start Date</label>
                            <p className="text-sm">{formatDate(schedule.startDate)}</p>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Last Completed</label>
                            <p className="text-sm">
                              {schedule.lastCompletedDate ? formatDate(schedule.lastCompletedDate) : "Never"}
                            </p>
                          </div>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Total Parts</label>
                            <div className="flex items-center gap-1">
                              <Package className="h-4 w-4 text-muted-foreground" />
                              <p className="text-sm">{schedule.parts.length} parts</p>
                            </div>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Est. Total Time</label>
                            <div className="flex items-center gap-1">
                              <Clock className="h-4 w-4 text-muted-foreground" />
                              <p className="text-sm">{Math.round(totalEstimatedTime / 60)} hours</p>
                            </div>
                          </div>
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Created</label>
                            <p className="text-sm">{formatDateTime(schedule.createdAt)}</p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Description */}
                  {schedule.description && (
                    <Card className="glass-card"
                    >
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <FileText className="h-5 w-5" />
                          Description
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm whitespace-pre-wrap">{schedule.description}</p>
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                <TabsContent value="parts" className="space-y-4">
                  <Card className="glass-card"
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Package className="h-5 w-5" />
                        Parts & Maintenance Checklist
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {schedule.parts.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                          <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>No parts defined for this maintenance schedule</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {schedule.parts.map((part, partIndex) => (
                            <Card 
                              key={part.id} 
                              className="border-l-4 border-l-primary glass-card"
                            >
                              <CardHeader className="pb-3">
                                <div className="flex items-center justify-between">
                                  <CardTitle className="text-base">{part.partName}</CardTitle>
                                  <div className="flex items-center gap-2">
                                    <Badge variant="outline">SKU: {part.partSku}</Badge>
                                    <Badge variant="secondary">{Math.round(part.estimatedTime / 60)}h</Badge>
                                    {part.requiresReplacement && (
                                      <Badge variant="destructive" className="text-xs">
                                        Replacement Required
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                                {part.replacementFrequency && (
                                  <p className="text-sm text-muted-foreground">
                                    Replace every {part.replacementFrequency} cycles
                                    {part.lastReplacementDate && (
                                      <span> • Last replaced: {formatDate(part.lastReplacementDate)}</span>
                                    )}
                                  </p>
                                )}
                              </CardHeader>
                              <CardContent>
                                <div className="space-y-2">
                                  <h4 className="font-medium text-sm">Part Details:</h4>
                                  <div className="text-sm text-muted-foreground">
                                    <p><strong>Estimated Time:</strong> {Math.round(part.estimatedTime / 60)} hours</p>
                                    <p><strong>Replacement Required:</strong> {part.requiresReplacement ? 'Yes' : 'No'}</p>
                                    {part.replacementFrequency && (
                                      <p><strong>Replacement Frequency:</strong> Every {part.replacementFrequency} cycles</p>
                                    )}
                                    {part.lastReplacementDate && (
                                      <p><strong>Last Replacement:</strong> {formatDate(part.lastReplacementDate)}</p>
                                    )}
                                    {part.instructions && (
                                      <p className="mt-2"><strong>Instructions:</strong> {part.instructions}</p>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="history" className="space-y-4">
                  <Card className="glass-card"
                  >
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5" />
                        Maintenance History
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center py-8 text-muted-foreground">
                        <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>Maintenance history will be shown here</p>
                        <p className="text-xs mt-2">This feature will display past maintenance records for this schedule</p>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </div>
            </Tabs>
          </div>


        </DialogContent>
      </Dialog>

      {/* Create Record Dialog */}
      {schedule && (
        <MaintenanceRecordForm
          trigger={<div />}
          schedule={schedule}
        />
      )}
    </>
  )
}