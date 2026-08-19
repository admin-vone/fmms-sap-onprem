"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { 
  Users,
  UserCheck, 
  UserX,
  Building,
  Mail,
  Phone,
  Calendar,
  BarChart3,
  TrendingUp,
  X,
  Download,
  MapPin,
  Clock,
  Shield,
  Briefcase
} from "lucide-react"
import type { Employee } from "@/types/employee"
import { format } from 'date-fns'
import { formatDate, formatDateTime } from "@/lib/date-utils"
import { openPrintWindow } from "@/lib/report-shell"
import { renderPieChart, type ChartTheme } from "@/lib/reports/print-charts"
import { renderHorizontalBar } from "@/lib/reports/print-charts-advanced"

interface EmployeesOverallReportProps {
  employees: Employee[]
  isOpen: boolean
  onClose: () => void
}

export function EmployeesOverallReport({ employees, isOpen, onClose }: EmployeesOverallReportProps) {
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  /**
   * Colour or black-and-white, matching the choice the Reports and employee-performance builders
   * offer. `mono` swaps the palette for hatch patterns that survive a monochrome laser printer,
   * which a grey ramp alone does not.
   */
  const [reportTheme, setReportTheme] = useState<ChartTheme>('color')

  // Calculate summary statistics
  const totalEmployees = employees.length
  const activeEmployees = employees.filter(emp => emp.status === "active")
  const inactiveEmployees = employees.filter(emp => emp.status === "inactive")
  const onLeaveEmployees = employees.filter(emp => emp.status === "on-leave")

  // Group by department
  const employeesByDepartment = employees.reduce((acc, emp) => {
    if (!acc[emp.department]) {
      acc[emp.department] = []
    }
    acc[emp.department].push(emp)
    return acc
  }, {} as Record<string, Employee[]>)

  // Group by role
  const employeesByRole = employees.reduce((acc, emp) => {
    if (!acc[emp.role]) {
      acc[emp.role] = []
    }
    acc[emp.role].push(emp)
    return acc
  }, {} as Record<string, Employee[]>)

  // Group by access level
  const employeesByAccessLevel = employees.reduce((acc, emp) => {
    const accessLevel = (emp as any).accessLevel || 'normal_user'
    if (!acc[accessLevel]) {
      acc[accessLevel] = []
    }
    acc[accessLevel].push(emp)
    return acc
  }, {} as Record<string, Employee[]>)

  // Department analysis
  const departmentStats = Object.entries(employeesByDepartment).map(([department, deptEmployees]) => ({
    department,
    count: deptEmployees.length,
    percentage: (deptEmployees.length / totalEmployees) * 100,
    activeCount: deptEmployees.filter(emp => emp.status === "active").length,
    inactiveCount: deptEmployees.filter(emp => emp.status === "inactive").length,
    onLeaveCount: deptEmployees.filter(emp => emp.status === "on-leave").length
  })).sort((a, b) => b.count - a.count)

  // Role analysis
  const roleStats = Object.entries(employeesByRole).map(([role, roleEmployees]) => ({
    role,
    count: roleEmployees.length,
    percentage: (roleEmployees.length / totalEmployees) * 100,
    activeCount: roleEmployees.filter(emp => emp.status === "active").length,
    inactiveCount: roleEmployees.filter(emp => emp.status === "inactive").length,
    onLeaveCount: roleEmployees.filter(emp => emp.status === "on-leave").length
  })).sort((a, b) => b.count - a.count)

  // Access level analysis
  const accessLevelStats = Object.entries(employeesByAccessLevel).map(([level, levelEmployees]) => ({
    level,
    count: levelEmployees.length,
    percentage: (levelEmployees.length / totalEmployees) * 100,
    activeCount: levelEmployees.filter(emp => emp.status === "active").length,
    inactiveCount: levelEmployees.filter(emp => emp.status === "inactive").length,
    onLeaveCount: levelEmployees.filter(emp => emp.status === "on-leave").length
  })).sort((a, b) => b.count - a.count)

  // Recent employees (joined in last 30 days)
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const recentEmployees = employees
    .filter(emp => {
      const joinDate = emp.joinDate ? new Date(emp.joinDate) : null
      return joinDate && joinDate >= thirtyDaysAgo
    })
    .sort((a, b) => {
      const aDate = a.joinDate ? new Date(a.joinDate) : new Date(0)
      const bDate = b.joinDate ? new Date(b.joinDate) : new Date(0)
      return bDate.getTime() - aDate.getTime()
    })
    .slice(0, 10)

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "default"
      case "inactive": return "secondary"
      case "on-leave": return "outline"
      default: return "secondary"
    }
  }

  const getAccessLevelColor = (level: string) => {
    switch (level) {
      case "super_admin": return "destructive"
      case "department_admin": return "secondary"
      case "normal_user": return "default"
      default: return "outline"
    }
  }

  const getAccessLevelLabel = (level: string) => {
    switch (level) {
      case "super_admin": return "Super Admin"
      case "department_admin": return "Department Admin"
      case "normal_user": return "Normal User"
      default: return level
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
    const formattedDate = formatDateTime(currentDate)

    // Helper function to format status display (plain text, no badges)
    const getStatusDisplay = (status: string) => {
      return status === 'active' ? 'Active' : status === 'inactive' ? 'Inactive' : 'On Leave'
    }

    // Charts are rendered as SVG STRINGS (`lib/reports/print-charts`), so they need nothing mounted
    // on screen — this report has never had an on-screen chart to scrape, which is why it had none
    // in print either. They are inline `<svg>`, so they stay vector all the way to the paper.
    const headcountChart = renderHorizontalBar({
      id: 'emp-dept',
      theme: reportTheme,
      width: 660,
      caption: 'Headcount by department',
      data: departmentStats.map(stat => ({ label: stat.department, value: stat.count })),
      emptyMessage: 'No employees to chart',
    })

    const statusChart = renderPieChart({
      id: 'emp-status',
      theme: reportTheme,
      width: 660,
      donut: true,
      caption: 'Workforce status',
      data: [
        { label: 'Active', value: activeEmployees.length },
        { label: 'Inactive', value: inactiveEmployees.length },
        { label: 'On leave', value: onLeaveEmployees.length },
      ],
      emptyMessage: 'No employees to chart',
    })

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Employees Report - ${formatDate(currentDate)}</title>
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

          /* Added with the charts. This report's own rules are otherwise untouched — the print-CSS
             variants are deliberately not consolidated (STATE.md P8), because they are not
             byte-identical and folding them changes what TYJ actually prints. */
          .chart-container {
            text-align: center;
            margin: 16px 0;
            border: 1px solid #000;
            padding: 10px;
            page-break-inside: avoid;
          }

          .chart-container svg { max-width: 100%; height: auto; }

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
          <h1>EMPLOYEES COMPREHENSIVE REPORT</h1>
          <p class="date">Generated on ${formattedDate}</p>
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
              <td><strong>Total Employees</strong></td>
              <td>${totalEmployees}</td>
            </tr>
            <tr>
              <td><strong>Active Employees</strong></td>
              <td>${activeEmployees.length}</td>
            </tr>
            <tr>
              <td><strong>Inactive Employees</strong></td>
              <td>${inactiveEmployees.length}</td>
            </tr>
            <tr>
              <td><strong>On Leave</strong></td>
              <td>${onLeaveEmployees.length}</td>
            </tr>
            <tr>
              <td><strong>Total Departments</strong></td>
              <td>${Object.keys(employeesByDepartment).length}</td>
            </tr>
            <tr>
              <td><strong>Total Roles</strong></td>
              <td>${Object.keys(employeesByRole).length}</td>
            </tr>
            <tr>
              <td><strong>Total Access Levels</strong></td>
              <td>${Object.keys(employeesByAccessLevel).length}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 2: Department Analysis -->
        <div class="section">
          <div class="section-title">Section 2: Department Analysis</div>
          <div class="chart-container">${headcountChart}</div>
          <div class="chart-container">${statusChart}</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Department</th>
              <th style="width: 12%;">Total</th>
              <th style="width: 12%;">Active</th>
              <th style="width: 12%;">Inactive</th>
              <th style="width: 12%;">On Leave</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 12%;">Details</th>
            </tr>
            ${departmentStats.map(stat => `
              <tr>
                <td>${stat.department}</td>
                <td>${stat.count}</td>
                <td>${stat.activeCount}</td>
                <td>${stat.inactiveCount}</td>
                <td>${stat.onLeaveCount}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 3: Role Analysis -->
        <div class="section">
          <div class="section-title">Section 3: Role Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Role</th>
              <th style="width: 12%;">Total</th>
              <th style="width: 12%;">Active</th>
              <th style="width: 12%;">Inactive</th>
              <th style="width: 12%;">On Leave</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 12%;">Details</th>
            </tr>
            ${roleStats.map(stat => `
              <tr>
                <td>${stat.role}</td>
                <td>${stat.count}</td>
                <td>${stat.activeCount}</td>
                <td>${stat.inactiveCount}</td>
                <td>${stat.onLeaveCount}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 4: Access Level Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Access Level Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Access Level</th>
              <th style="width: 12%;">Total</th>
              <th style="width: 12%;">Active</th>
              <th style="width: 12%;">Inactive</th>
              <th style="width: 12%;">On Leave</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 12%;">Details</th>
            </tr>
            ${accessLevelStats.map(stat => `
              <tr>
                <td>${getAccessLevelLabel(stat.level)}</td>
                <td>${stat.count}</td>
                <td>${stat.activeCount}</td>
                <td>${stat.inactiveCount}</td>
                <td>${stat.onLeaveCount}</td>
                <td>${stat.percentage.toFixed(1)}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        ${recentEmployees.length > 0 ? `
        <!-- Section 5: Recent Employees (Last 30 Days) -->
        <div class="section">
          <div class="section-title">Section 5: Recent Employees (Last 30 Days)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 18%;">Name</th>
              <th style="width: 20%;">Email</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 15%;">Role</th>
              <th style="width: 12%;">Status</th>
              <th style="width: 12%;">Join Date</th>
              <th style="width: 8%;">Details</th>
            </tr>
            ${recentEmployees.map(emp => `
              <tr>
                <td>${emp.name}</td>
                <td>${emp.email}</td>
                <td>${emp.department}</td>
                <td>${emp.role}</td>
                <td>${getStatusDisplay(emp.status)}</td>
                <td>${emp.joinDate ? format(new Date(emp.joinDate), 'MMM dd, yyyy') : 'N/A'}</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section ${recentEmployees.length > 0 ? '6' : '5'}: Complete Employees Directory -->
        <div class="section">
          <div class="section-title">Section ${recentEmployees.length > 0 ? '6' : '5'}: Complete Employees Directory (${employees.length} Employees)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 12%;">Name</th>
              <th style="width: 15%;">Email</th>
              <th style="width: 10%;">Phone</th>
              <th style="width: 12%;">Department</th>
              <th style="width: 12%;">Role</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 12%;">Access Level</th>
              <th style="width: 12%;">Join Date</th>
              <th style="width: 5%;">Details</th>
            </tr>
            ${employees.map(emp => `
              <tr>
                <td>${emp.name}</td>
                <td>${emp.email}</td>
                <td>${emp.phone || 'N/A'}</td>
                <td>${emp.department}</td>
                <td>${emp.role}</td>
                <td>${getStatusDisplay(emp.status)}</td>
                <td>${getAccessLevelLabel((emp as any).accessLevel || 'normal_user')}</td>
                <td>${emp.joinDate ? format(new Date(emp.joinDate), 'MMM dd, yyyy') : 'N/A'}</td>
                <td>-</td>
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
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Employees Report
            </DialogTitle>
            <div className="flex items-center gap-2">
              {/* Colour vs black-and-white, the same choice the other report builders offer. It sits
                  beside Generate rather than behind a dialog because it is the only option here. */}
              <div className="flex items-center rounded-md border border-border p-0.5" role="group" aria-label="Chart appearance">
                {(['color', 'mono'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setReportTheme(choice)}
                    aria-pressed={reportTheme === choice}
                    className={
                      reportTheme === choice
                        ? 'rounded-sm bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground'
                        : 'rounded-sm px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    {choice === 'color' ? 'Colour' : 'B & W'}
                  </button>
                ))}
              </div>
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
                <div className="text-2xl font-bold text-teal-600">{totalEmployees}</div>
                <p className="text-sm text-muted-foreground">Total Employees</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-green-600">{activeEmployees.length}</div>
                <p className="text-sm text-muted-foreground">Active</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-red-600">{inactiveEmployees.length}</div>
                <p className="text-sm text-muted-foreground">Inactive</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-orange-600">{onLeaveEmployees.length}</div>
                <p className="text-sm text-muted-foreground">On Leave</p>
              </CardContent>
            </Card>
          </div>

          {/* Detailed Analysis */}
          <Tabs defaultValue="departments" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="departments">Departments</TabsTrigger>
              <TabsTrigger value="roles">Roles</TabsTrigger>
              <TabsTrigger value="access">Access Levels</TabsTrigger>
            </TabsList>

            <TabsContent value="departments" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building className="h-4 w-4" />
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
                              {stat.count} employees ({stat.percentage.toFixed(1)}%)
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="default">{stat.activeCount} Active</Badge>
                            <Badge variant="secondary">{stat.inactiveCount} Inactive</Badge>
                            <Badge variant="outline">{stat.onLeaveCount} On Leave</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="roles" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4" />
                    Role Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-4">
                      {roleStats.map((stat) => (
                        <div key={stat.role} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{stat.role}</h4>
                            <p className="text-sm text-muted-foreground">
                              {stat.count} employees ({stat.percentage.toFixed(1)}%)
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="default">{stat.activeCount} Active</Badge>
                            <Badge variant="secondary">{stat.inactiveCount} Inactive</Badge>
                            <Badge variant="outline">{stat.onLeaveCount} On Leave</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="access" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-4 w-4" />
                    Access Level Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-4">
                      {accessLevelStats.map((stat) => (
                        <div key={stat.level} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <h4 className="font-semibold">{getAccessLevelLabel(stat.level)}</h4>
                            <p className="text-sm text-muted-foreground">
                              {stat.count} employees ({stat.percentage.toFixed(1)}%)
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="default">{stat.activeCount} Active</Badge>
                            <Badge variant="secondary">{stat.inactiveCount} Inactive</Badge>
                            <Badge variant="outline">{stat.onLeaveCount} On Leave</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Recent Employees */}
          {recentEmployees.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Recent Employees (Last 30 Days)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[300px]">
                  <div className="space-y-3">
                    {recentEmployees.map((emp) => (
                      <div key={emp.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <div>
                            <h4 className="font-semibold">{emp.name}</h4>
                            <p className="text-sm text-muted-foreground">{emp.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{emp.department}</Badge>
                          <Badge variant={getStatusColor(emp.status)}>{emp.status}</Badge>
                        </div>
                      </div>
                    ))}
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
