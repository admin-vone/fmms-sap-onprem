"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  FileText,
  Calendar,
  Users,
  Building2,
  CheckCircle,
  Clock3,
  Archive,
  BarChart3,
  TrendingUp,
  X,
  Download,
  Target,
  Clock,
  MapPin,
  Hash
} from "lucide-react"
import type { MeetingMinutes } from "@/types/meeting-minutes"
import { format } from 'date-fns'
import { formatDate, formatDateTime } from "@/lib/date-utils"
import { openPrintWindow } from "@/lib/report-shell"

interface MeetingMinutesOverallReportProps {
  meetingMinutes: MeetingMinutes[]
  isOpen: boolean
  onClose: () => void
}

export function MeetingMinutesOverallReport({ meetingMinutes, isOpen, onClose }: MeetingMinutesOverallReportProps) {
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)

  // Calculate summary statistics
  const totalMeetings = meetingMinutes.length
  const publishedMeetings = meetingMinutes.filter(mom => mom.status === "published")
  const draftMeetings = meetingMinutes.filter(mom => mom.status === "draft")
  const archivedMeetings = meetingMinutes.filter(mom => mom.status === "archived")

  // Group by department
  const meetingsByDepartment = meetingMinutes.reduce((acc, mom) => {
    if (!acc[mom.department]) {
      acc[mom.department] = []
    }
    acc[mom.department].push(mom)
    return acc
  }, {} as Record<string, MeetingMinutes[]>)

  // Group by status
  const meetingsByStatus = meetingMinutes.reduce((acc, mom) => {
    if (!acc[mom.status]) {
      acc[mom.status] = []
    }
    acc[mom.status].push(mom)
    return acc
  }, {} as Record<string, MeetingMinutes[]>)

  // Department analysis
  const departmentStats = Object.entries(meetingsByDepartment).map(([department, deptMeetings]) => ({
    department,
    count: deptMeetings.length,
    percentage: (deptMeetings.length / totalMeetings) * 100,
    publishedCount: deptMeetings.filter(mom => mom.status === "published").length,
    draftCount: deptMeetings.filter(mom => mom.status === "draft").length,
    archivedCount: deptMeetings.filter(mom => mom.status === "archived").length
  })).sort((a, b) => b.count - a.count)

  // Status analysis
  const statusStats = Object.entries(meetingsByStatus).map(([status, statusMeetings]) => ({
    status,
    count: statusMeetings.length,
    percentage: (statusMeetings.length / totalMeetings) * 100
  })).sort((a, b) => b.count - a.count)

  // Recent meetings (last 30 days)
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const recentMeetings = meetingMinutes
    .filter(mom => {
      const meetingDate = new Date(mom.meetingDateTime)
      return meetingDate >= thirtyDaysAgo
    })
    .sort((a, b) => {
      const aDate = new Date(a.meetingDateTime)
      const bDate = new Date(b.meetingDateTime)
      return bDate.getTime() - aDate.getTime()
    })
    .slice(0, 10)

  // Action items analysis
  const totalActionItems = meetingMinutes.reduce((sum, mom) => sum + mom.actionItems.length, 0)
  const completedActionItems = meetingMinutes.reduce((sum, mom) => 
    sum + mom.actionItems.filter(item => item.status === 'completed').length, 0
  )
  const pendingActionItems = meetingMinutes.reduce((sum, mom) => 
    sum + mom.actionItems.filter(item => item.status === 'pending').length, 0
  )
  const inProgressActionItems = meetingMinutes.reduce((sum, mom) => 
    sum + mom.actionItems.filter(item => item.status === 'in-progress').length, 0
  )

  const getStatusColor = (status: string) => {
    switch (status) {
      case "published": return "default"
      case "draft": return "secondary"
      case "archived": return "outline"
      default: return "secondary"
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "published": return "Published"
      case "draft": return "Draft"
      case "archived": return "Archived"
      default: return status
    }
  }

  const handleGenerateReport = () => {
    setIsGeneratingReport(true)

    // Generate the report HTML
    const reportHTML = generateReportHTML()

    // Open in new window
        openPrintWindow(reportHTML)


    setIsGeneratingReport(false)
  }

  const generateReportHTML = () => {
    const currentDate = new Date()

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Meeting Minutes Report - ${formatDate(currentDate)}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Times New Roman', Times, serif; color: #000; background: #fff; padding: 20px; max-width: 1000px; margin: 0 auto; line-height: 1.4; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .header h1 { font-size: 20px; text-transform: uppercase; margin-bottom: 5px; font-weight: bold; }
          .header p { font-size: 12px; }
          .section-title { font-size: 14px; font-weight: bold; text-transform: uppercase; margin-bottom: 10px; margin-top: 20px; border-bottom: 1px solid #000; padding-bottom: 3px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .info-table th, .info-table td { border: 1px solid #000; padding: 6px 8px; text-align: left; font-size: 11px; }
          .info-table th { background-color: #f0f0f0; font-weight: bold; text-transform: uppercase; width: 20%; }
          .info-table td { width: 30%; }
          .data-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 11px; }
          .data-table th, .data-table td { border: 1px solid #000; padding: 6px; text-align: left; }
          .data-table th { background-color: #f0f0f0; font-weight: bold; text-transform: uppercase; border-bottom: 2px solid #000; }
          .footer { margin-top: 30px; text-align: center; font-size: 10px; border-top: 1px solid #000; padding-top: 10px; }
          .controls { position: fixed; top: 20px; right: 20px; z-index: 1000; display: flex; gap: 10px; }
          .btn { padding: 8px 16px; border: 1px solid #000; background: #fff; color: #000; font-size: 12px; cursor: pointer; }
          .btn-primary { background: #000; color: #fff; }
          @media print { .controls { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="controls">
          <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
          <button class="btn" onclick="window.close()">✕ Close</button>
        </div>
        
        <div class="header">
          <h1>MEETING MINUTES OVERALL REPORT</h1>
          <p>Generated on ${formatDate(currentDate)}</p>
        </div>

        <div class="section-title">1. EXECUTIVE SUMMARY</div>
        <table class="info-table">
          <tr>
            <th>Total Meetings</th>
            <td style="font-weight: bold;">${totalMeetings}</td>
            <th>Total Action Items</th>
            <td style="font-weight: bold;">${totalActionItems}</td>
          </tr>
          <tr>
            <th>Published</th>
            <td>${publishedMeetings.length}</td>
            <th>Completed Actions</th>
            <td>${completedActionItems} (${totalActionItems > 0 ? Math.round((completedActionItems/totalActionItems)*100) : 0}%)</td>
          </tr>
          <tr>
            <th>Drafts</th>
            <td>${draftMeetings.length}</td>
            <th>Pending Actions</th>
            <td>${pendingActionItems}</td>
          </tr>
          <tr>
            <th>Archived</th>
            <td>${archivedMeetings.length}</td>
            <th>In Progress Actions</th>
            <td>${inProgressActionItems}</td>
          </tr>
        </table>

        <div class="section-title">2. DEPARTMENT ANALYSIS</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Department</th>
              <th>Total Meetings</th>
              <th>Published</th>
              <th>Drafts</th>
              <th>Archived</th>
              <th>Percentage</th>
            </tr>
          </thead>
          <tbody>
            ${departmentStats.map(stat => `
              <tr>
                <td style="font-weight: bold; text-transform: uppercase;">${stat.department}</td>
                <td>${stat.count}</td>
                <td>${stat.publishedCount}</td>
                <td>${stat.draftCount}</td>
                <td>${stat.archivedCount}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
              </tr>
            `).join('')}
            ${departmentStats.length === 0 ? '<tr><td colspan="6" style="text-align: center;">No department data available</td></tr>' : ''}
          </tbody>
        </table>

        ${recentMeetings.length > 0 ? `
        <div class="section-title">3. RECENT MEETINGS (LAST 30 DAYS)</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Title</th>
              <th>Department</th>
              <th>Created By</th>
              <th>Status</th>
              <th>Action Items</th>
            </tr>
          </thead>
          <tbody>
            ${recentMeetings.map(mom => {
              const actionItemsSummary = mom.actionItems.length === 0 ? 'None' : 
                `${mom.actionItems.filter(item => item.status === 'completed').length}/${mom.actionItems.length} completed`
              return `
                <tr>
                  <td style="white-space: nowrap;">${format(new Date(mom.meetingDateTime), 'MMM dd, yyyy')}</td>
                  <td style="font-weight: bold;">${mom.title}</td>
                  <td>${mom.department}</td>
                  <td>${mom.createdByName}</td>
                  <td style="text-transform: uppercase;">${mom.status}</td>
                  <td>${actionItemsSummary}</td>
                </tr>
              `
            }).join('')}
          </tbody>
        </table>
        ` : ''}

        <div class="section-title">${recentMeetings.length > 0 ? '4.' : '3.'} COMPLETE MEETINGS DIRECTORY</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Title</th>
              <th>Department</th>
              <th>Created By</th>
              <th>Status</th>
              <th>Actions</th>
              <th>Attendees</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            ${meetingMinutes.map(mom => {
              const actionItemsSummary = mom.actionItems.length === 0 ? 'None' : 
                `${mom.actionItems.filter(item => item.status === 'completed').length}/${mom.actionItems.length} completed`
              return `
                <tr>
                  <td style="white-space: nowrap;">${format(new Date(mom.meetingDateTime), 'MMM dd, yyyy')}</td>
                  <td style="font-weight: bold;">${mom.title}</td>
                  <td>${mom.department}</td>
                  <td>${mom.createdByName}</td>
                  <td style="text-transform: uppercase;">${mom.status}</td>
                  <td>${actionItemsSummary}</td>
                  <td>${mom.attendees.length}</td>
                  <td>${mom.location || 'N/A'}</td>
                </tr>
              `
            }).join('')}
            ${meetingMinutes.length === 0 ? '<tr><td colspan="8" style="text-align: center;">No meetings found</td></tr>' : ''}
          </tbody>
        </table>

        <div class="footer">
          <p>Meeting Minutes Management System | Report generated on ${formatDateTime(currentDate)}</p>
        </div>
      </body>
      </html>
    `
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Meeting Minutes Report
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateReport}
                disabled={isGeneratingReport}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                {isGeneratingReport ? 'Generating...' : 'Generate Report'}
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Summary Statistics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-teal-600">{totalMeetings}</div>
                <p className="text-sm text-muted-foreground">Total Meetings</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-green-600">{publishedMeetings.length}</div>
                <p className="text-sm text-muted-foreground">Published</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-yellow-600">{draftMeetings.length}</div>
                <p className="text-sm text-muted-foreground">Drafts</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-gray-600">{archivedMeetings.length}</div>
                <p className="text-sm text-muted-foreground">Archived</p>
              </CardContent>
            </Card>
          </div>

          {/* Action Items Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4" />
                Action Items Summary
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-teal-600">{totalActionItems}</div>
                  <p className="text-sm text-muted-foreground">Total</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">{completedActionItems}</div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{pendingActionItems}</div>
                  <p className="text-sm text-muted-foreground">Pending</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-yellow-600">{inProgressActionItems}</div>
                  <p className="text-sm text-muted-foreground">In Progress</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Detailed Analysis */}
          <Tabs defaultValue="departments" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="departments">Departments</TabsTrigger>
              <TabsTrigger value="status">Status</TabsTrigger>
            </TabsList>

            <TabsContent value="departments" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Department Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-4">
                      {departmentStats.map((stat) => (
                        <div key={stat.department} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{stat.department}</h4>
                            <p className="text-sm text-muted-foreground">
                              {stat.count} meetings ({stat.percentage.toFixed(1)}%)
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="default">{stat.publishedCount} Published</Badge>
                            <Badge variant="secondary">{stat.draftCount} Drafts</Badge>
                            <Badge variant="outline">{stat.archivedCount} Archived</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="status" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Status Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-4">
                      {statusStats.map((stat) => (
                        <div key={stat.status} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{getStatusLabel(stat.status)}</h4>
                            <p className="text-sm text-muted-foreground">
                              {stat.count} meetings ({stat.percentage.toFixed(1)}%)
                            </p>
                          </div>
                          <Badge variant={getStatusColor(stat.status)}>
                            {stat.count} meetings
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Recent Meetings */}
          {recentMeetings.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Recent Meetings (Last 30 Days)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[300px]">
                  <div className="space-y-3">
                    {recentMeetings.map((mom) => {
                      const actionItemsSummary = mom.actionItems.length === 0 ? 'None' : 
                        `${mom.actionItems.filter(item => item.status === 'completed').length}/${mom.actionItems.length} completed`
                      return (
                        <div key={mom.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center gap-3">
                            <div>
                              <h4 className="font-semibold">{mom.title}</h4>
                              <p className="text-sm text-muted-foreground">{mom.department}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{format(new Date(mom.meetingDateTime), 'MMM dd')}</Badge>
                            <Badge variant={getStatusColor(mom.status)}>{getStatusLabel(mom.status)}</Badge>
                            <Badge variant="secondary">{actionItemsSummary}</Badge>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
