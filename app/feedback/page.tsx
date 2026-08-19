"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
// The 16 survey sections were extracted to components/feedback/sections/ (P8 god-file split);
// the controls/icons they used (Input, Textarea, Separator, Building2, Package, …) moved with them.
import { Eye, CheckCircle2, Loader2, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { useAuthStore } from "@/stores/auth-store"
import { useRouter } from "next/navigation"
import type { FeedbackFormData } from "@/types/feedback"
import { apiClient, ApiError } from "@/lib/api"
import { Section1 } from "@/components/feedback/sections/section-01"
import { Section2 } from "@/components/feedback/sections/section-02"
import { Section3 } from "@/components/feedback/sections/section-03"
import { Section4 } from "@/components/feedback/sections/section-04"
import { Section5 } from "@/components/feedback/sections/section-05"
import { Section6 } from "@/components/feedback/sections/section-06"
import { Section7 } from "@/components/feedback/sections/section-07"
import { Section8 } from "@/components/feedback/sections/section-08"
import { Section9 } from "@/components/feedback/sections/section-09"
import { Section10 } from "@/components/feedback/sections/section-10"
import { Section11 } from "@/components/feedback/sections/section-11"
import { Section12 } from "@/components/feedback/sections/section-12"
import { Section13 } from "@/components/feedback/sections/section-13"
import { Section14 } from "@/components/feedback/sections/section-14"
import { Section15 } from "@/components/feedback/sections/section-15"
import { Section16 } from "@/components/feedback/sections/section-16"

// Hardcoded admin email - Only this user can access feedback module
const ADMIN_EMAIL = 'tyjdemo@tyjfood.com'

export default function FeedbackPage() {
  const { user } = useAuthStore()
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // Check if current user is admin
  const isAdmin = user?.email === ADMIN_EMAIL
  
  // Redirect unauthorized users
  useEffect(() => {
    if (user && !isAdmin) {
      toast.error('Access Denied', {
        description: 'You do not have permission to access this page.'
      })
      router.push('/')
    }
  }, [user, isAdmin, router])

  // Form state
  const [formData, setFormData] = useState<Partial<FeedbackFormData>>({
    // Section 1
    companyName: '',
    industryType: [],
    industryTypeOther: '',
    address: '',
    contactPersonName: '',
    designation: '',
    emailId: '',
    phoneNumber: '',
    numberOfEmployees: '',
    numberOfFMMSUsers: '',
    peakConcurrentUsers: '',
    
    // Section 2
    logDailyMaintenanceTasks: false,
    workOrderCreationTracking: false,
    taskAssignmentToTechnicians: false,
    taskStatusUpdates: false,
    realTimeNotifications: false,
    attachImagesVideos: false,
    
    // Section 3
    logMeetingMinutes: false,
    teamDiscussionThreads: false,
    actionItemsAssignment: false,
    alertsForMeetings: false,
    
    // Section 4
    maintainAssetRegister: false,
    assetLocationTracking: false,
    assetHistoryLogs: false,
    assetLifecycleTracking: false,
    assetCategorization: false,
    
    // Section 5
    pmScheduling: false,
    autoRemindersForPM: false,
    pmChecklistsTemplates: false,
    pmReportsCompliance: false,
    
    // Section 6
    safetyInspectionChecklists: false,
    incidentReportingFollowUp: false,
    complianceAuditLogs: false,
    correctivePreventiveActions: false,
    
    // Section 7
    sparePartMasterList: false,
    stockLevelsReorderAlerts: false,
    partsTransactionLogs: false,
    supplierVendorTracking: false,
    barcodeQRCodeIntegration: false,
    
    // Section 8
    employeeShiftsRoster: false,
    technicianAssignmentPerformance: false,
    userRolesPermissions: false,
    
    // Section 9
    downtimeAnalysis: false,
    breakdownHistory: false,
    costTracking: false,
    technicianPerformanceReports: false,
    sparePartUsageReports: false,
    customDashboardsKPIs: false,
    exportReports: false,
    
    // Section 10
    workOrderStatusUpdates: false,
    pmReminders: false,
    safetyInspectionAlerts: false,
    stockReorderAlerts: false,
    pushNotifications: false,
    
    // Section 11
    bannerDisplay: false,
    noticeBoard: false,
    graphsChartsKPIs: false,
    dashboardManagementOverview: false,
    
    // Section 12
    assetMaintenanceHistory: false,
    workOrderLogsHistory: false,
    pmCompletionHistory: false,
    partsTransactionHistory: false,
    auditLogsCompliance: false,
    
    // Section 13
    disasterRecoveryRequired: false,
    backupFrequency: '',
    
    // Section 14
    deploymentType: [],
    
    // Section 15
    maintainAssetList: false,
    canProvideAssetList: false,
    maintainSparePartsList: false,
    canProvideSparePartsList: false,
    haveBarcodeQRInfo: false,
  })

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleCheckboxChange = (field: string, checked: boolean) => {
    setFormData(prev => ({ ...prev, [field]: checked }))
  }

  const handleIndustryTypeChange = (type: string, checked: boolean) => {
    setFormData(prev => ({
      ...prev,
      industryType: checked 
        ? [...(prev.industryType || []), type]
        : (prev.industryType || []).filter(t => t !== type)
    }))
  }

  // (handleDeploymentTypeChange was dead — Section 14 toggles deploymentType inline via
  // handleInputChange — so it was removed with the section extraction.)

  const handleSubmit = async () => {
    // Validate required fields
    if (!formData.companyName || !formData.address || !formData.contactPersonName || 
        !formData.designation || !formData.emailId || !formData.phoneNumber) {
      toast.error('Please fill in all required fields in Section 1')
      return
    }

    if (!formData.industryType || formData.industryType.length === 0) {
      toast.error('Please select at least one industry type')
      return
    }

    setIsSubmitting(true)

    try {
      // Get auth token from localStorage
      const token = localStorage.getItem('auth-token')
      
      if (!token) {
        toast.error('Authentication required. Please log in again.')
        router.push('/login')
        setIsSubmitting(false)
        return
      }

      const result = await apiClient.post<any>('/feedback', formData)

      if (result.success) {
        toast.success('Feedback submitted successfully! Thank you for your input.')
        // Reset form to initial state
        setFormData({
          companyName: '',
          industryType: [],
          address: '',
          contactPersonName: '',
          designation: '',
          emailId: '',
          phoneNumber: '',
          numberOfEmployees: '',
          numberOfFMMSUsers: '',
          peakConcurrentUsers: '',
          logDailyMaintenanceTasks: false,
          workOrderCreationTracking: false,
          taskAssignmentToTechnicians: false,
          taskStatusUpdates: false,
          realTimeNotifications: false,
          attachImagesVideos: false,
          logMeetingMinutes: false,
          teamDiscussionThreads: false,
          actionItemsAssignment: false,
          alertsForMeetings: false,
          maintainAssetRegister: false,
          assetLocationTracking: false,
          assetHistoryLogs: false,
          assetLifecycleTracking: false,
          assetCategorization: false,
          pmScheduling: false,
          autoRemindersForPM: false,
          pmChecklistsTemplates: false,
          pmReportsCompliance: false,
          safetyInspectionChecklists: false,
          incidentReportingFollowUp: false,
          complianceAuditLogs: false,
          correctivePreventiveActions: false,
          sparePartMasterList: false,
          stockLevelsReorderAlerts: false,
          partsTransactionLogs: false,
          supplierVendorTracking: false,
          barcodeQRCodeIntegration: false,
          employeeShiftsRoster: false,
          technicianAssignmentPerformance: false,
          userRolesPermissions: false,
          downtimeAnalysis: false,
          breakdownHistory: false,
          costTracking: false,
          technicianPerformanceReports: false,
          sparePartUsageReports: false,
          customDashboardsKPIs: false,
          exportReports: false,
          workOrderStatusUpdates: false,
          pmReminders: false,
          safetyInspectionAlerts: false,
          stockReorderAlerts: false,
          pushNotifications: false,
          bannerDisplay: false,
          noticeBoard: false,
          graphsChartsKPIs: false,
          dashboardManagementOverview: false,
          assetMaintenanceHistory: false,
          workOrderLogsHistory: false,
          pmCompletionHistory: false,
          partsTransactionHistory: false,
          auditLogsCompliance: false,
          disasterRecoveryRequired: false,
          deploymentType: [],
          maintainAssetList: false,
          canProvideAssetList: false,
          maintainSparePartsList: false,
          canProvideSparePartsList: false,
          haveBarcodeQRInfo: false,
          confirmInformation: false,
        })
        // Redirect to dashboard after successful submission
        setTimeout(() => {
          router.push('/')
        }, 1500)
      } else {
        toast.error(result.message || 'Failed to submit feedback')
      }
    } catch (error) {
      console.error('Error submitting feedback:', error)
      toast.error(error instanceof ApiError
        ? (error.body?.message || 'Failed to submit feedback')
        : 'Failed to submit feedback. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">FMMS Feedback & Requirements</h1>
            <p className="text-muted-foreground">V-One FMMS Feature & Cloud Input Questionnaire</p>
          </div>
          <div className="flex gap-2">
            {isAdmin && (
              <Button 
                variant="outline" 
                onClick={() => router.push('/feedback/responses')} 
                size="lg"
              >
                <Eye className="mr-2 h-4 w-4" />
                View All Responses
              </Button>
            )}
            <Button onClick={handleSubmit} disabled={isSubmitting} size="lg">
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Submit Feedback
                </>
              )}
            </Button>
          </div>
        </div>
      </PageHeader>

      <PageContent>
        <div className="space-y-6">
          <Section1 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} handleIndustryTypeChange={handleIndustryTypeChange} />
          <Section2 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section3 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section4 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section5 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section6 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section7 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section8 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section9 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section10 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section11 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section12 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section13 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section14 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section15 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />
          <Section16 formData={formData} handleInputChange={handleInputChange} handleCheckboxChange={handleCheckboxChange} />

          {/* Confirmation Section */}
          <Card className="border-2 border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-primary">
                <ShieldCheck className="h-5 w-5" />
                Confirmation
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start space-x-3 p-4 bg-background rounded-lg border-2 border-primary/30">
                <Checkbox
                  id="confirmInformation"
                  checked={formData.confirmInformation || false}
                  onCheckedChange={(checked) => handleCheckboxChange('confirmInformation', checked as boolean)}
                  className="mt-1"
                />
                <div className="flex-1">
                  <Label 
                    htmlFor="confirmInformation" 
                    className="cursor-pointer font-semibold text-base leading-relaxed"
                  >
                    I confirm that the above information is correct.
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    By checking this box, you verify that all information provided is accurate and complete.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Submit Button */}
          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={() => router.push('/')}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmit} 
              disabled={isSubmitting || !formData.confirmInformation} 
              size="lg"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  {!formData.confirmInformation ? 'Confirm to Submit' : 'Submit Feedback'}
                </>
              )}
            </Button>
          </div>
        </div>
      </PageContent>
    </PageLayout>
  )
}

