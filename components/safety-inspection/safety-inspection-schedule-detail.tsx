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
  Download
} from "lucide-react"
import { useSafetyInspectionStore } from "@/stores/safety-inspection-store"
import { useAuthStore } from "@/stores/auth-store"
import { SafetyInspectionRecordForm } from "./safety-inspection-record-form"
import { SafetyInspectionScheduleDetailReport } from "./safety-inspection-schedule-detail-report"
import type { SafetyInspectionSchedule, SafetyInspectionRecord } from "@/types/safety-inspection"
import { apiClient } from "@/lib/api"
import { getRiskLevelColor, getSchedulePriorityColor as getPriorityColor, getScheduleStatusColor as getStatusColor } from "@/lib/constants/status-colors"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface SafetyInspectionScheduleDetailProps {
  schedule: SafetyInspectionSchedule | null
  isOpen: boolean
  onClose: () => void
}

export function SafetyInspectionScheduleDetail({ 
  schedule, 
  isOpen, 
  onClose 
}: SafetyInspectionScheduleDetailProps) {
  const { setSelectedSchedule, setRecordDialogOpen } = useSafetyInspectionStore()
  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState("overview")
  const [historyRecords, setHistoryRecords] = useState<SafetyInspectionRecord[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)

  // Fetch history records when schedule changes or history tab is accessed
  useEffect(() => {
    if (schedule && activeTab === "history") {
      fetchHistoryRecords()
    }
  }, [schedule, activeTab])

  const fetchHistoryRecords = async () => {
    if (!schedule) return
    
    setIsLoadingHistory(true)
    try {
      const data = await apiClient.get<any>(`/safety-inspection/records/schedule/${schedule.id}?limit=50&sortBy=completedDate&sortOrder=desc`)

      if (data.success) {
        setHistoryRecords(data.data.records || [])
      } else {
        console.error('Failed to fetch history records:', data.message)
        setHistoryRecords([])
      }
    } catch (error) {
      console.error('Error fetching history records:', error)
      setHistoryRecords([])
    } finally {
      setIsLoadingHistory(false)
    }
  }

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

  const handleStartInspection = () => {
    setSelectedSchedule(schedule)
    setRecordDialogOpen(true)
  }

  const handleExportReport = async () => {
    setIsGeneratingReport(true)
    // Fetch history records if not already loaded
    if (historyRecords.length === 0) {
      await fetchHistoryRecords()
    }
    setIsGeneratingReport(false)
    setIsReportOpen(true)
  }


  const daysUntilDue = getDaysUntilDue(schedule.nextDueDate)

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-scroll">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Shield className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-xl font-semibold">{schedule.title}</h2>
                  <p className="text-sm text-muted-foreground">{schedule.assetName} • {schedule.location}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExportReport}>
                  <Download className="h-4 w-4 mr-2" />
                  Export Report
                </Button>
                <Button variant="ghost" size="sm" onClick={onClose}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </DialogTitle>
            </DialogHeader>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 overflow-y-scroll">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="checklist">Checklist</TabsTrigger>
              {/* <TabsTrigger value="history">History</TabsTrigger> */}
            </TabsList>

            <ScrollArea className="flex-1 mt-4 overflow-scroll">
              <TabsContent value="overview" className="space-y-6">
                {/* Status and Actions */}
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <Target className="h-5 w-5" />
                        Status & Actions
                      </span>
                      {/* <Button onClick={handleStartInspection} className="ml-auto">
                        <Shield className="h-4 w-4 mr-2" />
                        Start Inspection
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
                        <label className="text-sm font-medium text-muted-foreground">Risk Level</label>
                        <Badge className={getRiskLevelColor(schedule.riskLevel)}>
                          {schedule.riskLevel}
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-muted-foreground">Next Due</label>
                        <div>
                          <div className="text-sm font-medium">{formatDate(schedule.nextDueDate)}</div>
                          <div className={`text-xs ${
                            daysUntilDue < 0 ? 'text-red-600' : 
                            daysUntilDue <= 3 ? 'text-orange-600' : 
                            'text-muted-foreground'
                          }`}>
                            {daysUntilDue < 0 
                              ? `${Math.abs(daysUntilDue)} days overdue`
                              : daysUntilDue === 0 
                              ? 'Due today'
                              : `${daysUntilDue} days remaining`
                            }
                          </div>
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
                          <p className="text-sm">{schedule.department || user?.department || 'Unknown'}</p>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-muted-foreground">Assigned Inspector</label>
                          <div className="flex items-center gap-1">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <p className="text-sm">{schedule.assignedInspector || "Unassigned"}</p>
                          </div>
                        </div>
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
                          <label className="text-sm font-medium text-muted-foreground">Estimated Duration</label>
                          <div className="flex items-center gap-1">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <p className="text-sm">{schedule.estimatedDuration} hours</p>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm font-medium text-muted-foreground">Last Completed</label>
                          <p className="text-sm">
                            {schedule.lastCompletedDate ? formatDate(schedule.lastCompletedDate) : "Never"}
                          </p>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-muted-foreground">Created</label>
                          <p className="text-sm">{formatDateTime(schedule.createdAt)}</p>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-muted-foreground">Last Updated</label>
                          <p className="text-sm">{formatDateTime(schedule.updatedAt)}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Description and Standards */}
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Description & Standards
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {schedule.description && (
                      <div>
                        <label className="text-sm font-medium text-muted-foreground">Description</label>
                        <p className="text-sm mt-1 whitespace-pre-wrap">{schedule.description}</p>
                      </div>
                    )}
                    <Separator />
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Safety Standards</label>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {schedule.safetyStandards.map((standard) => (
                          <Badge key={standard} variant="secondary" className="text-xs">
                            <Tag className="h-3 w-3 mr-1" />
                            {standard}
                          </Badge>
                        ))}
                        {schedule.safetyStandards.length === 0 && (
                          <p className="text-sm text-muted-foreground">No safety standards specified</p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="checklist" className="space-y-4">
                <Card className="glass-card"
                >
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Settings className="h-5 w-5" />
                      Safety Checklist Categories
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {schedule.checklistCategories.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Settings className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No checklist categories defined</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {schedule.checklistCategories.map((category, categoryIndex) => (
                          <Card 
                            key={category.id} 
                            className="border-l-4 border-l-primary glass-card"
                          >
                            <CardHeader className="pb-3">
                              <div className="flex items-center justify-between">
                                <CardTitle className="text-base">{category.categoryName}</CardTitle>
                                <div className="flex items-center gap-2">
                                  <Badge variant={category.required ? "default" : "secondary"}>
                                    {category.required ? "Required" : "Optional"}
                                  </Badge>
                                  <Badge variant="outline">{category.weight}% weight</Badge>
                                </div>
                              </div>
                              {category.description && (
                                <p className="text-sm text-muted-foreground">{category.description}</p>
                              )}
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-2">
                                {category.checklistItems.map((item, itemIndex) => (
                                  <div key={item.id} className="flex items-start gap-3 p-3 border rounded-lg">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-1">
                                        <span className="text-sm font-medium">{item.description}</span>
                                        {item.isRequired && (
                                          <Badge variant="destructive" className="text-xs">Required</Badge>
                                        )}
                                      </div>
                                      {item.safetyStandard && (
                                        <p className="text-xs text-muted-foreground">
                                          Standard: {item.safetyStandard}
                                        </p>
                                      )}
                                      {item.notes && (
                                        <p className="text-xs text-muted-foreground mt-1">{item.notes}</p>
                                      )}
                                    </div>
                                    <div className="text-right">
                                      <Badge className={getRiskLevelColor(item.riskLevel)}>
                                        {item.riskLevel}
                                      </Badge>
                                    </div>
                                  </div>
                                ))}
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
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="h-5 w-5" />
                      Inspection History
                      {historyRecords.length > 0 && (
                        <Badge variant="secondary" className="ml-2">
                          {historyRecords.length} records
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {isLoadingHistory ? (
                      <div className="text-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                        <p className="text-muted-foreground">Loading inspection history...</p>
                      </div>
                    ) : historyRecords.length > 0 ? (
                      <div className="space-y-4">
                        {historyRecords.map((record, index) => (
                          <Card 
                            key={record.id} 
                            className="border-l-2 border-l-primary glass-card"
                          >
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <Badge 
                                    variant={record.status === 'completed' ? 'default' : 'secondary'}
                                    className="capitalize"
                                  >
                                    {record.status.replace('_', ' ')}
                                  </Badge>
                                  <Badge 
                                    className={
                                      record.complianceStatus === 'compliant' ? 'bg-green-100 text-green-800' :
                                      record.complianceStatus === 'non_compliant' ? 'bg-red-100 text-red-800' :
                                      'bg-yellow-100 text-yellow-800'
                                    }
                                  >
                                    {record.complianceStatus.replace('_', ' ')}
                                  </Badge>
                                  <span className="text-sm font-medium">{record.overallComplianceScore}% compliance</span>
                                </div>
                                <span className="text-sm text-muted-foreground">
                                  {formatDateTime(record.completedDate)}
                                </span>
                              </div>
                              
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3 text-sm">
                                <div>
                                  <span className="font-medium text-muted-foreground">Inspector:</span>
                                  <p>{record.inspector}</p>
                                </div>
                                <div>
                                  <span className="font-medium text-muted-foreground">Duration:</span>
                                  <p>{record.actualDuration} hours</p>
                                </div>
                                <div>
                                  <span className="font-medium text-muted-foreground">Violations:</span>
                                  <p className={record.violations.length > 0 ? 'text-red-600 font-medium' : 'text-green-600'}>
                                    {record.violations.length} found
                                  </p>
                                </div>
                                <div>
                                  <span className="font-medium text-muted-foreground">Admin Verified:</span>
                                  <p className={record.adminVerified ? 'text-green-600' : 'text-yellow-600'}>
                                    {record.adminVerified ? 'Yes' : 'Pending'}
                                  </p>
                                </div>
                              </div>

                              {record.adminVerified && (
                                <div className="bg-teal-50 border border-teal-200 rounded p-3 mb-3">
                                  <div className="flex items-center gap-2 mb-1">
                                    <CheckCircle className="h-4 w-4 text-teal-600" />
                                    <span className="text-sm font-medium text-teal-800">Admin Verification</span>
                                  </div>
                                  <div className="text-sm text-teal-700">
                                    <p><strong>Verified by:</strong> {record.adminVerifiedByName || record.adminVerifiedBy || 'N/A'}</p>
                                    <p><strong>Verified at:</strong> {record.adminVerifiedAt ? formatDateTime(record.adminVerifiedAt) : 'N/A'}</p>
                                    {record.adminNotes && (
                                      <p className="mt-1"><strong>Notes:</strong> {record.adminNotes}</p>
                                    )}
                                  </div>
                                </div>
                              )}

                              {record.notes && (
                                <div className="bg-muted/40 border border-border rounded p-3 mb-3">
                                  <h4 className="text-sm font-medium text-foreground mb-1">Inspection Notes:</h4>
                                  <p className="text-sm text-foreground">{record.notes}</p>
                                </div>
                              )}

                              {/* Checklist Summary */}
                              <div className="border-t pt-3">
                                <h4 className="text-sm font-medium mb-2">Checklist Summary:</h4>
                                <div className="space-y-2">
                                  {record.categoryResults.map((category) => {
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

                              {record.violations.length > 0 && (
                                <div className="border-t pt-3 mt-3">
                                  <h4 className="text-sm font-medium text-red-700 mb-2">
                                    Safety Violations ({record.violations.length}):
                                  </h4>
                                  <div className="space-y-2">
                                    {record.violations.slice(0, 3).map((violation) => (
                                      <div key={violation.id} className="bg-red-50 border border-red-200 rounded p-2">
                                        <div className="flex items-center justify-between">
                                          <span className="text-sm font-medium text-red-800">{violation.description}</span>
                                          <Badge 
                                            className={
                                              violation.riskLevel === 'critical' ? 'bg-red-100 text-red-800' :
                                              violation.riskLevel === 'high' ? 'bg-orange-100 text-orange-800' :
                                              violation.riskLevel === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                                              'bg-green-100 text-green-800'
                                            }
                                          >
                                            {violation.riskLevel}
                                          </Badge>
                                        </div>
                                        <p className="text-xs text-red-700 mt-1">{violation.location}</p>
                                      </div>
                                    ))}
                                    {record.violations.length > 3 && (
                                      <p className="text-xs text-muted-foreground">
                                        +{record.violations.length - 3} more violations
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
                      <div className="text-center py-8 text-muted-foreground">
                        <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No inspection history found</p>
                        <p className="text-xs mt-2">This schedule has no completed inspection records yet</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Create Record Dialog */}
      <SafetyInspectionRecordForm
        trigger={<div />}
        schedule={schedule}
      />

      {isReportOpen && (
        <SafetyInspectionScheduleDetailReport 
          schedule={schedule}
          historyRecords={historyRecords}
          onClose={() => setIsReportOpen(false)}
        />
      )}
    </>
  )
}