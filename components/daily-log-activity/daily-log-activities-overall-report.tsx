"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  Calendar,
  AlertTriangle, 
  CheckCircle, 
  Clock,
  BarChart3,
  Building,
  TrendingUp,
  X,
  Printer,
  Download,
  User,
  MapPin,
  Timer,
  Loader2
} from "lucide-react"
import type { DailyLogActivity } from "@/types/daily-log-activity"
import { formatDowntime, getDowntimeBadgeClasses } from '@/lib/downtime-utils'
import { format } from 'date-fns'
import { formatDateTime } from "@/lib/date-utils"
import { fetchAllActivitiesForReport } from '@/hooks/use-daily-log';
import { toast } from "sonner"
import { openPrintWindow } from "@/lib/report-shell"

interface DailyLogActivitiesOverallReportProps {
  isOpen: boolean
  onClose: () => void
  showDepartmentColumns?: boolean
  /** The page's live filters. `fetchAllActivitiesForReport` has always accepted them; nothing
   *  passed any, so a filtered table produced a report of every activity. */
  filters?: Record<string, unknown>
}

export function DailyLogActivitiesOverallReport({ isOpen, onClose, showDepartmentColumns = false, filters = {} }: DailyLogActivitiesOverallReportProps) {
  const [activeTab, setActiveTab] = useState("summary")
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  const [allActivities, setAllActivities] = useState<DailyLogActivity[]>([])
  const [isLoadingAllActivities, setIsLoadingAllActivities] = useState(false)
  const reportRef = useRef<HTMLDivElement>(null)
  

  // Fetch all activities when dialog opens
  useEffect(() => {
    // Refetch when the filters change too, not only on first open — otherwise the first report of
    // a session would be cached and every later filter change silently ignored.
    if (isOpen) {
      fetchAllActivitiesForReports()
    }
  }, [isOpen, JSON.stringify(filters)])

  const fetchAllActivitiesForReports = async () => {
    setIsLoadingAllActivities(true)
    try {
      const activities = await fetchAllActivitiesForReport(filters as any)
      setAllActivities(activities)
    } catch (error) {
      console.error('Failed to fetch all activities for report:', error)
      toast.error('Failed to load all activities for report')
    } finally {
      setIsLoadingAllActivities(false)
    }
  }

  // Use allActivities instead of passed activities prop
  const activities = allActivities

  // Calculate summary statistics
  const totalActivities = activities.length
  const openActivities = activities.filter(activity => activity.status === "open")
  const inProgressActivities = activities.filter(activity => activity.status === "in-progress")
  const completedActivities = activities.filter(activity => activity.status === "completed")
  const pendingVerificationActivities = activities.filter(activity => activity.status === "pending_verification")
  const verifiedActivities = activities.filter(activity => activity.status === "verified")
  const resolvedActivities = activities.filter(activity => activity.status === "resolved")

  // Calculate total downtime
  const totalDowntime = activities.reduce((sum, activity) => {
    if (activity.downtime !== null && activity.downtime !== undefined) {
      return sum + activity.downtime
    }
    return sum
  }, 0)

  // Group by department
  const activitiesByDepartment = activities.reduce((acc, activity) => {
    if (!acc[activity.departmentName]) {
      acc[activity.departmentName] = []
    }
    acc[activity.departmentName].push(activity)
    return acc
  }, {} as Record<string, DailyLogActivity[]>)

  // Group by priority
  const activitiesByPriority = activities.reduce((acc, activity) => {
    const priority = activity.priority || 'medium'
    if (!acc[priority]) {
      acc[priority] = []
    }
    acc[priority].push(activity)
    return acc
  }, {} as Record<string, DailyLogActivity[]>)

  // Group by area
  const activitiesByArea = activities.reduce((acc, activity) => {
    if (!acc[activity.area]) {
      acc[activity.area] = []
    }
    acc[activity.area].push(activity)
    return acc
  }, {} as Record<string, DailyLogActivity[]>)

  // Department analysis
  const departmentStats = Object.entries(activitiesByDepartment).map(([department, deptActivities]) => ({
    department,
    totalActivities: deptActivities.length,
    completedCount: deptActivities.filter(activity => activity.status === "completed" || activity.status === "verified").length,
    inProgressCount: deptActivities.filter(activity => activity.status === "in-progress").length,
    openCount: deptActivities.filter(activity => activity.status === "open").length,
    totalDowntime: deptActivities.reduce((sum, activity) => {
      if (activity.downtime !== null && activity.downtime !== undefined) {
        return sum + activity.downtime
      }
      return sum
    }, 0),
    completionRate: (deptActivities.filter(activity => activity.status === "completed" || activity.status === "verified").length / deptActivities.length) * 100
  })).sort((a, b) => b.totalActivities - a.totalActivities)

  // Priority analysis
  const priorityStats = Object.entries(activitiesByPriority).map(([priority, priorityActivities]) => ({
    priority,
    count: priorityActivities.length,
    percentage: (priorityActivities.length / totalActivities) * 100,
    completedCount: priorityActivities.filter(activity => activity.status === "completed" || activity.status === "verified").length,
    totalDowntime: priorityActivities.reduce((sum, activity) => {
      if (activity.downtime !== null && activity.downtime !== undefined) {
        return sum + activity.downtime
      }
      return sum
    }, 0)
  })).sort((a, b) => {
    const priorityOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 }
    return priorityOrder[a.priority as keyof typeof priorityOrder] - priorityOrder[b.priority as keyof typeof priorityOrder]
  })

  // Area analysis
  const areaStats = Object.entries(activitiesByArea).map(([area, areaActivities]) => ({
    area,
    count: areaActivities.length,
    percentage: (areaActivities.length / totalActivities) * 100,
    completedCount: areaActivities.filter(activity => activity.status === "completed" || activity.status === "verified").length,
    totalDowntime: areaActivities.reduce((sum, activity) => {
      if (activity.downtime !== null && activity.downtime !== undefined) {
        return sum + activity.downtime
      }
      return sum
    }, 0)
  })).sort((a, b) => b.count - a.count)

  // Recent activities (last 30 days)
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const recentActivities = activities
    .filter(activity => new Date(activity.date) >= thirtyDaysAgo)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10)

  const getStatusColor = (status: string) => {
    switch (status) {
      case "open": return "destructive"
      case "in-progress": return "secondary"
      case "completed": return "default"
      case "pending_verification": return "outline"
      case "verified": return "default"
      case "resolved": return "default"
      default: return "secondary"
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical": return "destructive"
      case "high": return "secondary"
      case "medium": return "default"
      case "low": return "outline"
      default: return "secondary"
    }
  }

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
    const currentDate = formatDateTime(new Date())
    
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Daily Log Activities Comprehensive Report</title>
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
          
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
            font-size: 12px;
          }
          
          th, td {
            border: 1px solid #000;
            padding: 8px 12px;
            text-align: left;
          }
          
          th {
            background: #f0f0f0;
            font-weight: bold;
            text-transform: uppercase;
          }
          
          td {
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
          <h1>DAILY LOG ACTIVITIES COMPREHENSIVE REPORT</h1>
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
              <td><strong>Total Activities</strong></td>
              <td>${totalActivities}</td>
            </tr>
            <tr>
              <td><strong>Completed Activities</strong></td>
              <td>${completedActivities.length + verifiedActivities.length}</td>
            </tr>
            <tr>
              <td><strong>In Progress Activities</strong></td>
              <td>${inProgressActivities.length}</td>
            </tr>
            <tr>
              <td><strong>Open Activities</strong></td>
              <td>${openActivities.length}</td>
            </tr>
            <tr>
              <td><strong>Pending Verification</strong></td>
              <td>${pendingVerificationActivities.length}</td>
            </tr>
            <tr>
              <td><strong>Verified Activities</strong></td>
              <td>${verifiedActivities.length}</td>
            </tr>
            <tr>
              <td><strong>Resolved Activities</strong></td>
              <td>${resolvedActivities.length}</td>
            </tr>
            <tr>
              <td><strong>Total Downtime</strong></td>
              <td>${formatDowntime(totalDowntime)}</td>
            </tr>
            <tr>
              <td><strong>Completion Rate</strong></td>
              <td>${totalActivities > 0 ? (((completedActivities.length + verifiedActivities.length) / totalActivities) * 100).toFixed(1) : 0}%</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 2: Department Analysis -->
        <div class="section">
          <div class="section-title">Section 2: Department Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Department</th>
              <th style="width: 12%;">Total Activities</th>
              <th style="width: 12%;">Completed</th>
              <th style="width: 12%;">In Progress</th>
              <th style="width: 12%;">Open</th>
              <th style="width: 16%;">Total Downtime</th>
              <th style="width: 16%;">Completion Rate</th>
            </tr>
            ${departmentStats.map(stat => `
              <tr>
                <td>${stat.department}</td>
                <td>${stat.totalActivities}</td>
                <td>${stat.completedCount}</td>
                <td>${stat.inProgressCount}</td>
                <td>${stat.openCount}</td>
                <td>${formatDowntime(stat.totalDowntime)}</td>
                <td>${stat.completionRate.toFixed(1)}%</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 3: Priority Analysis -->
        <div class="section">
          <div class="section-title">Section 3: Priority Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Priority</th>
              <th style="width: 15%;">Count</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 15%;">Completed</th>
              <th style="width: 35%;">Total Downtime</th>
            </tr>
            ${priorityStats.map(stat => `
              <tr>
                <td>${stat.priority.charAt(0).toUpperCase() + stat.priority.slice(1)}</td>
                <td>${stat.count}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
                <td>${stat.completedCount}</td>
                <td>${formatDowntime(stat.totalDowntime)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 4: Area Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Area Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Area</th>
              <th style="width: 15%;">Count</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 15%;">Completed</th>
              <th style="width: 30%;">Total Downtime</th>
            </tr>
            ${areaStats.map(stat => `
              <tr>
                <td>${stat.area}</td>
                <td>${stat.count}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
                <td>${stat.completedCount}</td>
                <td>${formatDowntime(stat.totalDowntime)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 5: Recent Activities (Last 30 Days) -->
        <div class="section">
          <div class="section-title">Section 5: Recent Activities (Last 30 Days)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 10%;">Date</th>
              <th style="width: 10%;">Area</th>
              <th style="width: 12%;">Asset</th>
              <th style="width: 15%;">Problem</th>
              <th style="width: 15%;">Solution</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 8%;">Priority</th>
              <th style="width: 10%;">Downtime</th>
              <th style="width: 10%;">Attended By</th>
              ${showDepartmentColumns ? '<th style="width: 10%;">Department</th>' : ''}
            </tr>
            ${recentActivities.map(activity => `
              <tr>
                <td>${format(new Date(activity.date), 'MMM dd, yyyy')}</td>
                <td>${activity.area}</td>
                <td>${activity.assetName}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${activity.natureOfProblem}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${activity.commentsOrSolution}</td>
                <td>${activity.status.replace('_', ' ')}</td>
                <td>${activity.priority.charAt(0).toUpperCase() + activity.priority.slice(1)}</td>
                <td>${activity.downtime !== null && activity.downtime !== undefined ? formatDowntime(activity.downtime) : 'N/A'}</td>
                <td>${Array.isArray(activity.attendedByName) ? activity.attendedByName.join(', ') : activity.attendedByName}</td>
                ${showDepartmentColumns ? `<td>${activity.departmentName}</td>` : ''}
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 6: Complete Activities List -->
        <div class="section">
          <div class="section-title">Section 6: Complete Activities List</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 8%;">Date</th>
              <th style="width: 8%;">Area</th>
              <th style="width: 10%;">Asset</th>
              <th style="width: 15%;">Problem</th>
              <th style="width: 15%;">Solution</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 8%;">Priority</th>
              ${showDepartmentColumns ? '<th style="width: 8%;">Department</th>' : ''}
              <th style="width: 10%;">Downtime</th>
              <th style="width: 8%;">Attended By</th>
            </tr>
            ${activities.map(activity => `
              <tr>
                <td>${format(new Date(activity.date), 'MMM dd, yyyy')}</td>
                <td>${activity.area}</td>
                <td>${activity.assetName}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${activity.natureOfProblem}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${activity.commentsOrSolution}</td>
                <td>${activity.status.replace('_', ' ')}</td>
                <td>${activity.priority.charAt(0).toUpperCase() + activity.priority.slice(1)}</td>
                ${showDepartmentColumns ? `<td>${activity.departmentName}</td>` : ''}
                <td>${activity.downtime !== null && activity.downtime !== undefined ? formatDowntime(activity.downtime) : 'N/A'}</td>
                <td>${Array.isArray(activity.attendedByName) ? activity.attendedByName.join(', ') : activity.attendedByName}</td>
              </tr>
            `).join('')}
          </table>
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
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Daily Log Activities Report
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="flex flex-col h-full">
          <div className="flex justify-between items-center mb-4">
            <div className="flex gap-2">
              <Button
                onClick={handlePrint}
                disabled={isGeneratingReport || isLoadingAllActivities}
                className="flex items-center gap-2"
              >
                <Printer className="h-4 w-4" />
                Generate Report
              </Button>
              <Button
                variant="outline"
                onClick={handleDownloadReport}
                disabled={isGeneratingReport || isLoadingAllActivities}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                {isGeneratingReport ? "Generating..." : "Download Report"}
              </Button>
            </div>
            
            {isLoadingAllActivities && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading all activities...
              </div>
            )}
            
            {!isLoadingAllActivities && activities.length > 0 && (
              <div className="text-sm text-muted-foreground">
                Report includes {activities.length} total activities
              </div>
            )}
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="summary">Summary</TabsTrigger>
              <TabsTrigger value="departments">Departments</TabsTrigger>
              <TabsTrigger value="priorities">Priorities</TabsTrigger>
              <TabsTrigger value="recent">Recent</TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1">
              {isLoadingAllActivities ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
                    <p className="text-muted-foreground">Loading all activities for comprehensive report...</p>
                    <p className="text-sm text-muted-foreground mt-2">This may take a moment if you have many activities.</p>
                  </div>
                </div>
              ) : activities.length === 0 ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <BarChart3 className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <h3 className="text-lg font-semibold mb-2">No Activities Found</h3>
                    <p className="text-muted-foreground">No activities match the current filters.</p>
                  </div>
                </div>
              ) : (
                <>
                  <TabsContent value="summary" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4" />
                      Summary Statistics
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                      <div className="text-center p-4 bg-teal-50 rounded-lg">
                        <div className="text-2xl font-bold text-teal-600">{totalActivities}</div>
                        <div className="text-sm text-teal-600">Total Activities</div>
                      </div>
                      <div className="text-center p-4 bg-green-50 rounded-lg">
                        <div className="text-2xl font-bold text-green-600">{completedActivities.length + verifiedActivities.length}</div>
                        <div className="text-sm text-green-600">Completed</div>
                      </div>
                      <div className="text-center p-4 bg-yellow-50 rounded-lg">
                        <div className="text-2xl font-bold text-yellow-600">{inProgressActivities.length}</div>
                        <div className="text-sm text-yellow-600">In Progress</div>
                      </div>
                      <div className="text-center p-4 bg-red-50 rounded-lg">
                        <div className="text-2xl font-bold text-red-600">{openActivities.length}</div>
                        <div className="text-sm text-red-600">Open</div>
                      </div>
                      <div className="text-center p-4 bg-purple-50 rounded-lg">
                        <div className="text-2xl font-bold text-purple-600">{formatDowntime(totalDowntime)}</div>
                        <div className="text-sm text-purple-600">Total Downtime</div>
                      </div>
                      <div className="text-center p-4 bg-teal-50 rounded-lg">
                        <div className="text-2xl font-bold text-teal-600">
                          {totalActivities > 0 ? (((completedActivities.length + verifiedActivities.length) / totalActivities) * 100).toFixed(1) : 0}%
                        </div>
                        <div className="text-sm text-teal-600">Completion Rate</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Building className="h-4 w-4" />
                      Department Overview
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {departmentStats.slice(0, 5).map((stat) => (
                        <div key={stat.department} className="flex items-center justify-between p-4 border rounded-lg">
                          <div>
                            <div className="font-semibold">{stat.department}</div>
                            <div className="text-sm text-muted-foreground">
                              {stat.totalActivities} activities • {stat.completionRate.toFixed(1)}% completion rate
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold">{formatDowntime(stat.totalDowntime)}</div>
                            <div className="text-sm text-muted-foreground">Total downtime</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="departments" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Building className="h-4 w-4" />
                      Department Analysis
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {departmentStats.map((stat) => (
                        <div key={stat.department} className="border rounded-lg p-4">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="font-semibold">{stat.department}</h3>
                            <Badge variant="outline">{stat.totalActivities} activities</Badge>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                              <div className="text-muted-foreground">Completed</div>
                              <div className="font-semibold">{stat.completedCount}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">In Progress</div>
                              <div className="font-semibold">{stat.inProgressCount}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Open</div>
                              <div className="font-semibold">{stat.openCount}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Total Downtime</div>
                              <div className="font-semibold">{formatDowntime(stat.totalDowntime)}</div>
                            </div>
                          </div>
                          <div className="mt-3">
                            <div className="flex items-center justify-between text-sm">
                              <span>Completion Rate</span>
                              <span className="font-semibold">{stat.completionRate.toFixed(1)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                              <div 
                                className="bg-teal-600 h-2 rounded-full" 
                                style={{ width: `${Math.min(stat.completionRate, 100)}%` }}
                              ></div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="priorities" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Priority Analysis
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {priorityStats.map((stat) => (
                        <div key={stat.priority} className="border rounded-lg p-4">
                          <div className="flex items-center justify-between mb-3">
                            <Badge variant={getPriorityColor(stat.priority) as any}>
                              {stat.priority}
                            </Badge>
                            <span className="text-sm text-muted-foreground">{stat.percentage.toFixed(1)}%</span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                            <div>
                              <div className="text-muted-foreground">Count</div>
                              <div className="font-semibold">{stat.count}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Completed</div>
                              <div className="font-semibold">{stat.completedCount}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Total Downtime</div>
                              <div className="font-semibold">{formatDowntime(stat.totalDowntime)}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="recent" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      Recent Activities (Last 30 Days)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {recentActivities.map((activity) => (
                        <div key={activity._id} className="border rounded-lg p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <div className="font-semibold">{activity.area} - {activity.assetName}</div>
                              <div className="text-sm text-muted-foreground">
                                {format(new Date(activity.date), 'MMM dd, yyyy')} • {activity.natureOfProblem}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Badge variant={getStatusColor(activity.status) as any}>
                                {activity.status.replace('_', ' ')}
                              </Badge>
                              <Badge variant={getPriorityColor(activity.priority) as any}>
                                {activity.priority}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <span>Department: {activity.departmentName}</span>
                            <span>Downtime: {activity.downtime !== null && activity.downtime !== undefined ? formatDowntime(activity.downtime) : 'N/A'}</span>
                            <span>Attended by: {Array.isArray(activity.attendedByName) ? activity.attendedByName.join(', ') : activity.attendedByName}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
                </>
              )}
            </ScrollArea>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  )
}
