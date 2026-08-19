"use client"

import dynamic from 'next/dynamic'
import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Separator } from "@/components/ui/separator"
import { 
  ArrowLeft, 
  User, 
  Mail, 
  Phone, 
  Calendar, 
  MapPin, 
  Briefcase, 
  Clock,
  TrendingUp,
  Activity,
  FileText,
  Settings,
  Download,
  BarChart3,
  PieChart,
  Users,
  Wrench,
  AlertTriangle,
  CheckCircle,
  Target,
  Award,
  Loader2,
} from "lucide-react"
import { PageLayout, PageHeader } from "@/components/page-layout"
import { employeesApi } from "@/lib/employees-api"
import { performanceApi } from "@/lib/performance-api"
import type { EmployeeDetail } from "@/types/employee"
import type { EmployeeAnalyticsData } from "@/lib/domain/employee-analytics"
import { StatTile } from "@/components/reports/charts/chart-primitives"
import { EmployeeAnalyticsCharts } from "@/components/employees/employee-analytics-charts"
import { EmployeePerformanceReport } from "../../../components/employees/employee-performance-report"
import { TrialBanner } from "@/components/trial-banner"
import { toast } from "sonner"
import { useAuthStore } from "@/stores/auth-store"
import { apiClient } from "@/lib/api"
import { formatDate as fmtDate } from "@/lib/date-utils"

export default function EmployeeDetailPage() {
  const params = useParams()  
  const router = useRouter()
  const employeeId = params.id as string
  const { user } = useAuthStore()

  const [employee, setEmployee] = useState<EmployeeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("overview")
  const [isReportOpen, setIsReportOpen] = useState(false)
  /**
   * The figures shown on Overview and Performance, from the SAME endpoint and the SAME period the
   * Analytics tab draws. Previously each tab read a different source, so the three disagreed.
   */
  const [metrics, setMetrics] = useState<EmployeeAnalyticsData | null>(null)

  // Check access permissions
  useEffect(() => {
    if (user?.accessLevel === 'normal_user') {
      toast.error("You don't have access to that page", {
        description: "Only administrators can view individual employee details",
        duration: 4000,
        style: {
          backgroundColor: '#dc2626',
          color: 'white',
          border: '1px solid #b91c1c'
        }
      })
      // Redirect back to employees list after showing error
      setTimeout(() => {
        router.push('/employees')
      }, 2000)
      return
    }
  }, [user, router])

  useEffect(() => {
    // Only fetch data if user has permission
    if (user?.accessLevel !== 'normal_user') {
      fetchEmployeeDetails()
      fetchMetrics()
    }
  }, [employeeId, user])

  /**
   * `year` matches the Analytics tab's default and the report builder's, so all three describe the
   * same window. The card states the window rather than implying an all-time figure.
   */
  const fetchMetrics = async () => {
    try {
      const response = await employeesApi.getEmployeeAnalytics(employeeId, { timeRange: 'year' })
      setMetrics(response.success ? response.data : null)
    } catch {
      // A metrics failure must not blank the profile — the tiles show "—" and the page still works.
      setMetrics(null)
    }
  }

  const fetchEmployeeDetails = async (forceRefresh = false) => {
    try {
      setIsLoading(true)
      setError(null)
      // ONE source for this page's record.
      //
      // This used to try five in order — a hardcoded sample for one employee id, the stored
      // `performances` document, a `?refresh=true` recalculation, the employee-details API, and a
      // synthetic all-zeros row from shift-details — and whichever answered first won. Each computed
      // its figures differently and at a different time, which is why the Overview card could show
      // 85% next to a rating that no formula in the codebase relates to 85%. The displayed metrics
      // now come from `/employees/:id/analytics`, recomputed on read from work history, and the
      // employee-details API supplies only the record itself.
      const response = await employeesApi.getEmployeeDetails(employeeId)
      
      if (response.success) {
        setEmployee(response.data)
        
        // If we fetched employee details successfully but no performance record exists, create one
        try {
          const existingPerformance = await performanceApi.getByEmployeeId(employeeId);
        } catch (performanceNotFoundError: any) {
          if (performanceNotFoundError?.message?.includes('Performance record not found')) {
            try {
              await performanceApi.initializeEmployeePerformance({
                employeeId: employeeId,
                employeeName: response.data.name,
                employeeEmail: response.data.email || `${response.data.name.toLowerCase().replace(/\s+/g, '.')}@company.com`,
                department: response.data.department || 'General',
                role: response.data.role || 'Employee'
              });
            } catch (createError) {
              console.warn('⚠️ Failed to create initial performance record:', createError);
            }
          }
        }
      } else {
        // If employee not found in main database, try shift details
        try {
          const shiftData = await apiClient.get<any>(`/shift-details?employeeId=${employeeId}&limit=1`)

          if (shiftData.success && shiftData.data?.shiftDetails?.length > 0) {
            const shiftDetail = shiftData.data.shiftDetails[0]

            // Create a synthetic employee record from shift details
            const syntheticEmployee: EmployeeDetail = {
              id: employeeId,
              name: shiftDetail.employeeName,
              email: shiftDetail.email,
              phone: shiftDetail.phone,
              department: shiftDetail.department,
              role: shiftDetail.role || 'Employee',
              status: shiftDetail.status === 'active' ? 'active' : 'inactive',
              avatar: '/placeholder-user.jpg',
              employeeId: shiftDetail.employeeId?.toString() || employeeId,
              joinDate: shiftDetail.joinDate || '',
              supervisor: shiftDetail.supervisor || '',
              accessLevel: 'normal_user',
              workShift: shiftDetail.shiftType || 'Day',
              workHistory: [],
              assetAssignments: [],
              currentAssignments: [],
              performanceMetrics: {
                totalTasksCompleted: 0,
                ticketsResolved: 0,
                maintenanceCompleted: 0,
                safetyInspectionsCompleted: 0,
                dailyLogEntries: 0,
                efficiency: 0,
                averageCompletionTime: 0
              },
              totalWorkHours: 0,
              productivityScore: 0,
              reliabilityScore: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }

            setEmployee(syntheticEmployee)

            // Show a notification that this is limited data from shift details
            toast.info('Displaying limited information from shift details. Complete employee profile not found.')
            return
          }
        } catch (shiftError) {
          // No shift details found
        }
        
        setError(response.message || 'Failed to fetch employee details')
        toast.error('Failed to load employee details')
      }
    } catch (error) {
      console.error('Error fetching employee details:', error)
      setError('Failed to load employee details')
      toast.error('Failed to load employee details')
    } finally {
      setIsLoading(false)
    }
  }

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A'
    return fmtDate(dateString)
  }

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active': return 'default'
      case 'inactive': return 'secondary'
      default: return 'outline'
    }
  }

  const getWorkTypeIcon = (type: string) => {
    switch (type) {
      case 'ticket': return <FileText className="h-4 w-4" />
      case 'maintenance': return <Wrench className="h-4 w-4" />
      case 'daily-log': return <Activity className="h-4 w-4" />
      case 'safety-inspection': return <AlertTriangle className="h-4 w-4" />
      default: return <FileText className="h-4 w-4" />
    }
  }

  if (isLoading) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </PageLayout>
    )
  }

  // Show access denied message for normal users
  if (user?.accessLevel === 'normal_user') {
    return (
      <PageLayout>
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-red-600">Access Denied</h2>
            <p className="text-muted-foreground mt-2">You don't have permission to view individual employee details.</p>
            <p className="text-sm text-muted-foreground mt-1">Only administrators can access this page.</p>
          </div>
          <Button onClick={() => router.push('/employees')} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Employees
          </Button>
        </div>
      </PageLayout>
    )
  }

  if (error || !employee) {
    return (
      <PageLayout>
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
          <div className="text-center">
            <h2 className="text-2xl font-bold">Employee Not Found</h2>
            <p className="text-muted-foreground mt-2">{error || 'The requested employee could not be found.'}</p>
          </div>
          <Button onClick={() => router.push('/employees')} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Employees
          </Button>
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mt-2">
          {/* Left side - Back button and employee info */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full lg:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/employees')}
              className="shrink-0"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
            
            <div className="flex items-center gap-4 min-w-0">
              <Avatar className="h-14 w-14 shrink-0">
                <AvatarImage src={employee.avatar} alt={employee.name} />
                <AvatarFallback className="text-lg font-semibold">
                  {employee.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                </AvatarFallback>
              </Avatar>
              
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-bold tracking-tight text-foreground mb-2">
                  {employee.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant={getStatusColor(employee.status)} className="text-xs px-2 py-1">
                    {employee.status}
                  </Badge>
                  <span className="text-gray-400">•</span>
                  <span className="text-muted-foreground font-medium">{employee.role}</span>
                  <span className="text-gray-400">•</span>
                  <span className="text-muted-foreground">{employee.department}</span>
                  {/* A "Live Performance Data" badge used to appear here when the page had loaded the
                      STORED `performances` document — i.e. it announced live data at exactly the
                      moment the figures were stale. There is one source now, so there is nothing to
                      distinguish. */}
                </div>
              </div>
            </div>
          </div>

          {/* Right side - Action buttons */}
          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto lg:shrink-0">
            <Button 
              onClick={() => setIsReportOpen(true)}
              variant="outline"
              size="sm"
            >
              <Download className="mr-2 h-4 w-4" />
              Export Report
            </Button>
            {/* <Button variant="outline" size="sm">
              <Settings className="mr-2 h-4 w-4" />
              Edit Employee
            </Button> */}
          </div>
        </div>
      </PageHeader>

      {/* Trial Banner */}
      {/* <TrialBanner variant="card" /> */}

      <div className="space-y-6 mt-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 h-12">
            <TabsTrigger value="overview" className="text-sm font-medium">
              <User className="mr-2 h-4 w-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="work-history" className="text-sm font-medium">
              <Activity className="mr-2 h-4 w-4" />
              Work History
            </TabsTrigger>
            <TabsTrigger value="performance" className="text-sm font-medium">
              <TrendingUp className="mr-2 h-4 w-4" />
              Performance
            </TabsTrigger>
            <TabsTrigger value="analytics" className="text-sm font-medium">
              <BarChart3 className="mr-2 h-4 w-4" />
              Analytics
            </TabsTrigger>
          </TabsList>

          {/*
            OVERVIEW — restructured 1 Aug 2026.

            What it was: three equal cards in `lg:grid-cols-3`, stretched to the tallest. Basic
            Information held four short rows and ~500px of dead space, Performance ~400px, while the
            only column with real content truncated the very field that identifies a row ("Lift LRC
            for conveyor F…") and repeated the same date five times underneath it. Three same-size
            icon-plus-heading boxes is a framework default, not a hierarchy: an email address carried
            exactly the weight of the 208-work-item figure.

            What it is: the figures lead as a full-width band (the same `StatTile` vocabulary the
            Analytics tab uses, so the two tabs read as one module), then a 2:1 split giving activity
            the width to show whole titles and folding contact, shift, skills, certifications and
            emergency contact into one compact reference column instead of three more full-width
            cards. `items-start` is load-bearing — it is what stops a short card being stretched to
            a tall neighbour, which was the original defect.
          */}
          <TabsContent value="overview" className="space-y-6">
            <section aria-labelledby="overview-performance" className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="overview-performance" className="text-sm font-semibold tracking-tight text-foreground">
                  Performance
                </h2>
                {/* The window is stated, not implied. These are not all-time figures. */}
                <p className="text-xs text-muted-foreground">{metrics?.period.label ?? 'Last 12 months'}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile
                  label="Work items"
                  value={metrics?.metrics.totalActivities ?? null}
                  hint="Tickets, maintenance, logs, inspections"
                  icon={<Activity className="h-3.5 w-3.5" aria-hidden />}
                />
                <StatTile
                  label="Completed"
                  value={metrics?.metrics.tasksCompleted ?? null}
                  hint="Marked completed, resolved or closed"
                  icon={<CheckCircle className="h-3.5 w-3.5" aria-hidden />}
                />
                <StatTile
                  label="Completion rate"
                  value={metrics?.metrics.completionRate ?? null}
                  unit="%"
                  hint="Share of this period's work closed out"
                  icon={<TrendingUp className="h-3.5 w-3.5" aria-hidden />}
                  emphasis
                />
                <StatTile
                  label="Avg. duration"
                  value={metrics?.metrics.avgDurationHours ?? null}
                  unit="h"
                  precision={1}
                  hint={
                    metrics?.metrics.durationSamples
                      ? `From ${metrics.metrics.durationSamples} timed ${metrics.metrics.durationSamples === 1 ? 'record' : 'records'}`
                      : 'No record carries a duration'
                  }
                  icon={<Clock className="h-3.5 w-3.5" aria-hidden />}
                />
              </div>
            </section>

            <div className="grid items-start gap-6 lg:grid-cols-3">
              <Card className="glass-card border-0 shadow-sm lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <Activity className="h-4 w-4 text-muted-foreground" />
                    Recent activity
                  </CardTitle>
                  <CardDescription>The eight most recent items, newest first</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  {employee.workHistory.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border/70 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
                      No work has been recorded for this employee yet.
                    </p>
                  ) : (
                    /*
                      A divided list, not five bordered boxes — and the date is a group heading rather
                      than a line under every row, because five rows logged the same day printed
                      "Nov 10, 2025" five times. Titles wrap to two lines instead of truncating: the
                      title is the only thing that identifies the item, so it is the last thing that
                      should be cut.
                    */
                    <dl className="divide-y divide-border">
                      {Object.entries(
                        employee.workHistory.slice(0, 8).reduce<Record<string, typeof employee.workHistory>>(
                          (groups, item) => {
                            const day = formatDate(item.completedDate || item.date)
                            ;(groups[day] ??= []).push(item)
                            return groups
                          },
                          {},
                        ),
                      ).map(([day, items]) => (
                        <div key={day} className="py-3 first:pt-0 last:pb-0">
                          <dt className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {day}
                          </dt>
                          <dd className="space-y-2">
                            {items.map((item, index) => (
                              <div key={`${day}-${index}`} className="flex items-start gap-3">
                                <span className="mt-0.5 shrink-0 rounded-md bg-muted p-1.5 text-muted-foreground">
                                  {getWorkTypeIcon(item.type)}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-medium leading-snug text-foreground">
                                    {item.title}
                                  </span>
                                  <span className="mt-0.5 block text-xs text-muted-foreground">
                                    <span className="capitalize">{item.type.replace('-', ' ')}</span>
                                    {item.assetName && item.assetName !== 'N/A' ? ` · ${item.assetName}` : ''}
                                  </span>
                                </span>
                                <Badge variant="outline" className="shrink-0 border-border text-xs capitalize text-muted-foreground">
                                  {item.status}
                                </Badge>
                              </div>
                            ))}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </CardContent>
              </Card>

              {/*
                One reference column. Contact, shift, skills, certifications and emergency contact
                used to be a column plus three more full-width cards below the fold — five containers
                for what is a single answer to "who is this person".
              */}
              <Card className="glass-card border-0 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <User className="h-4 w-4 text-muted-foreground" />
                    Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 pt-0">
                  <dl className="space-y-3">
                    <DetailRow icon={<Mail className="h-4 w-4" aria-hidden />} label="Email" value={employee.email} />
                    <DetailRow icon={<Phone className="h-4 w-4" aria-hidden />} label="Phone" value={employee.phone} />
                    <DetailRow
                      icon={<Calendar className="h-4 w-4" aria-hidden />}
                      label="Joined"
                      value={employee.joinDate ? formatDate(employee.joinDate) : 'Not recorded'}
                    />
                    <DetailRow
                      icon={<Briefcase className="h-4 w-4" aria-hidden />}
                      label="Shift"
                      value={`${employee.workShift || 'Day'} shift`}
                    />
                    {employee.supervisor && (
                      <DetailRow icon={<Users className="h-4 w-4" aria-hidden />} label="Supervisor" value={employee.supervisor} />
                    )}
                  </dl>

                  {employee.skills && employee.skills.length > 0 && (
                    <div className="border-t border-border pt-4">
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Skills</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {employee.skills.map((skill, index) => (
                          <Badge key={index} variant="secondary" className="text-xs font-normal">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {employee.certifications && employee.certifications.length > 0 && (
                    <div className="border-t border-border pt-4">
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Certifications
                      </h3>
                      <ul className="space-y-2">
                        {employee.certifications.map((cert, index) => (
                          <li key={index} className="flex items-start gap-2 text-sm text-foreground">
                            <Award className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                            <span>{cert}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/*
                    Guarded on CONTENT, not on the object. `emergencyContact` is stored as
                    `{name:"", relationship:"", phone:""}` for 21 of TYJ's 23 employees, so a
                    truthiness check on the object passes and renders a heading with nothing under
                    it. The previous layout had the same bug at a larger scale — it produced an
                    entire empty "Emergency Contact" card on those 21 pages.
                  */}
                  {(employee.emergencyContact?.name?.trim() || employee.emergencyContact?.phone?.trim()) && (
                    <div className="border-t border-border pt-4">
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Emergency contact
                      </h3>
                      {employee.emergencyContact.name?.trim() && (
                        <p className="text-sm font-medium text-foreground">
                          {employee.emergencyContact.name}
                          {employee.emergencyContact.relationship?.trim() && (
                            <span className="font-normal text-muted-foreground"> · {employee.emergencyContact.relationship}</span>
                          )}
                        </p>
                      )}
                      {employee.emergencyContact.phone?.trim() && (
                        <p className="mt-0.5 text-sm text-muted-foreground">{employee.emergencyContact.phone}</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="work-history" className="space-y-6">
            <Card className="glass-card"
            >
              <CardHeader>
                <CardTitle>Work History</CardTitle>
                <CardDescription>
                  Complete history of tasks, tickets, maintenance, and inspections
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="glass-table overflow-x-auto rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Asset</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Duration</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {employee.workHistory.map((item, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            {getWorkTypeIcon(item.type)}
                            <span className="capitalize">{item.type.replace('-', ' ')}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{item.title}</p>
                            {item.description && (
                              <p className="text-sm text-muted-foreground truncate max-w-xs">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {item.assetName || 'N/A'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.status}</Badge>
                        </TableCell>
                        <TableCell>{formatDate(item.date)}</TableCell>
                        <TableCell>
                          {item.duration ? `${item.duration}h` : 'N/A'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="performance" className="space-y-6">
            {/*
              Every figure on this tab now comes from the same payload the Overview card and the
              Analytics tab read, over the same window. The three used to disagree because each read
              a different source: this tab showed a stored `performances` document, Overview showed
              whichever of five fallbacks answered first, and Analytics recomputed from work history.
            */}
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {(metrics?.typeProfile ?? [] as EmployeeAnalyticsData['typeProfile']).map((stream) => (
                <Card key={stream.type} className="glass-card">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">{stream.label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold tabular-nums">{stream.count}</div>
                    <p className="text-xs text-muted-foreground">
                      {stream.count > 0 ? `${stream.rate}% completed` : 'None in this period'}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="glass-card">
              <CardHeader>
                <CardTitle>Performance overview</CardTitle>
                <CardDescription>{metrics?.period.label ?? 'Last 12 months'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-6 md:grid-cols-3">
                  <div className="rounded-lg border p-4 text-center">
                    <div className="mb-2 text-3xl font-bold tabular-nums text-foreground">
                      {metrics?.metrics.completionRate === null || !metrics
                        ? '—'
                        : `${metrics.metrics.completionRate}%`}
                    </div>
                    <div className="text-sm text-muted-foreground">Completion rate</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Share of this period's work closed out
                    </div>
                  </div>
                  <div className="rounded-lg border p-4 text-center">
                    <div className="mb-2 text-3xl font-bold tabular-nums text-foreground">
                      {!metrics || metrics.metrics.avgDurationHours === null ? (
                        <span className="text-xl font-medium text-muted-foreground">Not recorded</span>
                      ) : (
                        `${metrics.metrics.avgDurationHours}h`
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">Avg. duration</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {metrics?.metrics.durationSamples
                        ? `From ${metrics.metrics.durationSamples} timed record${metrics.metrics.durationSamples === 1 ? '' : 's'}`
                        : 'No record carries a duration'}
                    </div>
                  </div>
                  <div className="rounded-lg border p-4 text-center">
                    <div className="mb-2 text-3xl font-bold tabular-nums text-foreground">
                      {metrics?.metrics.busiest ? metrics.metrics.busiest.count : '—'}
                    </div>
                    <div className="text-sm text-muted-foreground">Busiest period</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {metrics?.metrics.busiest ? metrics.metrics.busiest.label : 'No activity in this period'}
                    </div>
                  </div>
                </div>

                {metrics?.metrics.lastActivity && (
                  <div className="border-t pt-4">
                    <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span>Last activity: {formatDate(metrics.metrics.lastActivity)}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            <EmployeeAnalyticsCharts employeeId={employeeId} />
          </TabsContent>

          <TabsContent value="assets" className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <Card className="glass-card"
              >
                <CardHeader>
                  <CardTitle>Current Asset Assignments</CardTitle>
                  <CardDescription>
                    Assets currently assigned to this employee
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {employee.currentAssignments.length > 0 ? (
                    <div className="space-y-2">
                      {employee.currentAssignments.map((assetId, index) => (
                        <div key={index} className="flex items-center space-x-2 p-2 rounded-lg border">
                          <Target className="h-4 w-4 text-teal-600" />
                          <span className="text-sm">Asset Assigned</span>
                          <Badge variant="outline">Active</Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No current asset assignments</p>
                  )}
                </CardContent>
              </Card>

              <Card className="glass-card"
              >
                <CardHeader>
                  <CardTitle>Assignment History</CardTitle>
                  <CardDescription>
                    Historical asset assignments
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {employee.assetAssignments.length > 0 ? (
                    <div className="space-y-2">
                      {employee.assetAssignments.slice(0, 5).map((assignment, index) => (
                        <div key={index} className="flex items-center justify-between p-2 rounded-lg border">
                          <div className="flex items-center space-x-2">
                            <Target className="h-4 w-4 text-green-600" />
                            <div>
                              <p className="text-sm font-medium">{assignment.assetName}</p>
                              <p className="text-xs text-muted-foreground">
                                {formatDate(assignment.assignedDate)}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <Badge variant="outline">{assignment.status}</Badge>
                            <p className="text-xs text-muted-foreground mt-1">{assignment.role}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No assignment history available</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {isReportOpen && (
        <EmployeePerformanceReport 
          employee={employee}
          onClose={() => setIsReportOpen(false)}
        />
      )}

    </PageLayout>
  )
}

/**
 * A labelled reference fact in the Details column.
 *
 * The label is carried in text rather than left to the icon alone: the old version showed a bare
 * phone glyph beside a number and a calendar glyph beside a date, which reads fine for `+65…` and
 * ambiguously for everything else. An icon narrows the guess; it does not name the field.
 */
function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="break-words text-sm text-foreground">{value}</dd>
      </span>
    </div>
  )
}