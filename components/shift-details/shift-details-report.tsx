"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog"
import { 
  FileText, 
  Printer,
  Clock,
  Users,
  MapPin,
  Calendar
} from "lucide-react"
import type { ShiftDetail } from "@/types/shift-detail"
import { shiftDetailsApi } from "@/lib/shift-details-api"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface ShiftDetailsReportProps {
  shiftDetails: ShiftDetail[]
  isOpen: boolean
  onClose: () => void
  filters?: {
    department?: string
    shiftType?: string
    location?: string
    status?: string
  }
}

export function ShiftDetailsReport({ 
  shiftDetails, 
  isOpen, 
  onClose,
  filters 
}: ShiftDetailsReportProps) {
  const [allShiftDetails, setAllShiftDetails] = useState<ShiftDetail[]>(shiftDetails)
  const [isLoadingAll, setIsLoadingAll] = useState(false)
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)

  // Update when prop changes
  useEffect(() => {
    setAllShiftDetails(shiftDetails)
  }, [shiftDetails])

  // Fetch all shift details when dialog opens
  useEffect(() => {
    const fetchAllShiftDetails = async () => {
      if (!isOpen) return
      
      setIsLoadingAll(true)
      try {
        // The report needs every record; the list endpoint caps page size, so page through.
        const allDetails = await fetchAllPages<ShiftDetail>(async (page, limit) => {
          const response = await shiftDetailsApi.getAll({ ...(filters || {}), page, limit })
          if (!response.success || !response.data?.shiftDetails) {
            throw new Error('Failed to fetch shift details')
          }
          return {
            items: response.data.shiftDetails,
            totalPages: (response.data as any).pagination?.totalPages ?? 1,
          }
        })

        setAllShiftDetails(allDetails)
        console.log('[Shift Details Report] Fetched all shift details:', allDetails.length)
      } catch (error) {
        console.error('[Shift Details Report] Error fetching all shift details:', error)
        // Fallback to prop data if fetch fails
        setAllShiftDetails(shiftDetails)
      } finally {
        setIsLoadingAll(false)
      }
    }
    
    fetchAllShiftDetails()
  }, [isOpen, JSON.stringify(filters)])

  // Format date and time
  const formatDateTime = (dateString: string) => {
    if (!dateString) return 'N/A'
    return fmtDateTime(dateString)
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A'
    return fmtDate(dateString)
  }

  // Get shift type badge styling
  const getShiftTypeStyling = (shiftType: string) => {
    switch (shiftType) {
      case 'day':
        return { color: 'text-teal-600', bgColor: 'bg-teal-50' }
      case 'night':
        return { color: 'text-purple-600', bgColor: 'bg-purple-50' }
      case 'rotating':
        return { color: 'text-orange-600', bgColor: 'bg-orange-50' }
      case 'on-call':
        return { color: 'text-green-600', bgColor: 'bg-green-50' }
      default:
        return { color: 'text-gray-600', bgColor: 'bg-gray-50' }
    }
  }

  // Get status badge styling
  const getStatusStyling = (status: string) => {
    switch (status) {
      case 'active':
        return { color: 'text-green-600', bgColor: 'bg-green-50' }
      case 'inactive':
        return { color: 'text-red-600', bgColor: 'bg-red-50' }
      case 'on-leave':
        return { color: 'text-yellow-600', bgColor: 'bg-yellow-50' }
      default:
        return { color: 'text-gray-600', bgColor: 'bg-gray-50' }
    }
  }

  // Group shift details by department
  const groupedByDepartment = allShiftDetails.reduce((acc, shift) => {
    const dept = shift.department
    if (!acc[dept]) {
      acc[dept] = []
    }
    acc[dept].push(shift)
    return acc
  }, {} as Record<string, ShiftDetail[]>)

  // Calculate statistics
  const stats = {
    totalEmployees: allShiftDetails.length,
    activeEmployees: allShiftDetails.filter(s => s.status === 'active').length,
    inactiveEmployees: allShiftDetails.filter(s => s.status === 'inactive').length,
    onLeave: allShiftDetails.filter(s => s.status === 'on-leave').length,
    dayShift: allShiftDetails.filter(s => s.shiftType === 'day').length,
    nightShift: allShiftDetails.filter(s => s.shiftType === 'night').length,
    rotatingShift: allShiftDetails.filter(s => s.shiftType === 'rotating').length,
    onCall: allShiftDetails.filter(s => s.shiftType === 'on-call').length,
    departments: Object.keys(groupedByDepartment).length,
    locations: [...new Set(allShiftDetails.map(s => s.location))].length
  }

  // Handle print
  const handlePrint = () => {
    const reportHTML = generateReportHTML()
        openPrintWindow(reportHTML)

  }

  // Handle PDF download
  const handleDownloadPDF = async () => {
    setIsGeneratingPDF(true)
    const reportHTML = generateReportHTML()
        openPrintWindow(reportHTML)

    setIsGeneratingPDF(false)
  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Shift Details Report</title>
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
          <h1>SHIFT DETAILS COMPREHENSIVE REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
          ${filters && Object.values(filters).some(v => v && v !== 'all') ? `
            <p class="date" style="margin-top: 5px;">
              Applied Filters: ${Object.entries(filters)
                .filter(([_, v]) => v && v !== 'all')
                .map(([k, v]) => `${k}: ${v}`)
                .join(' | ')}
            </p>
          ` : ''}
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
              <td>${stats.totalEmployees}</td>
            </tr>
            <tr>
              <td><strong>Active Employees</strong></td>
              <td>${stats.activeEmployees}</td>
            </tr>
            <tr>
              <td><strong>Inactive / On Leave</strong></td>
              <td>${stats.inactiveEmployees + stats.onLeave}</td>
            </tr>
            <tr>
              <td><strong>Total Departments</strong></td>
              <td>${stats.departments}</td>
            </tr>
            <tr>
              <td><strong>Total Locations</strong></td>
              <td>${stats.locations}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 2: Shift Type Distribution -->
        <div class="section">
          <div class="section-title">Section 2: Shift Type Distribution</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Shift Type</th>
              <th style="width: 25%;">Employee Count</th>
              <th style="width: 50%;">Percentage</th>
            </tr>
            <tr>
              <td>Day Shift</td>
              <td>${stats.dayShift}</td>
              <td>${stats.totalEmployees > 0 ? ((stats.dayShift / stats.totalEmployees) * 100).toFixed(1) : 0}%</td>
            </tr>
            <tr>
              <td>Night Shift</td>
              <td>${stats.nightShift}</td>
              <td>${stats.totalEmployees > 0 ? ((stats.nightShift / stats.totalEmployees) * 100).toFixed(1) : 0}%</td>
            </tr>
            <tr>
              <td>Rotating Shift</td>
              <td>${stats.rotatingShift}</td>
              <td>${stats.totalEmployees > 0 ? ((stats.rotatingShift / stats.totalEmployees) * 100).toFixed(1) : 0}%</td>
            </tr>
            <tr>
              <td>On-Call</td>
              <td>${stats.onCall}</td>
              <td>${stats.totalEmployees > 0 ? ((stats.onCall / stats.totalEmployees) * 100).toFixed(1) : 0}%</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 3: Complete Employee Roster -->
        <div class="section">
          <div class="section-title">Section 3: Complete Employee Roster (${allShiftDetails.length} Employees)</div>
          ${Object.entries(groupedByDepartment).map(([department, employees]) => `
            <div style="margin-top: 15px; margin-bottom: 5px; font-weight: bold; font-size: 13px;">DEPARTMENT: ${department.toUpperCase()}</div>
            <table class="checkbox-table" style="margin-bottom: 20px;">
              <tr>
                <th style="width: 20%;">Employee Name</th>
                <th style="width: 15%;">Role</th>
                <th style="width: 15%;">Shift Type</th>
                <th style="width: 15%;">Shift Timing</th>
                <th style="width: 15%;">Location</th>
                <th style="width: 10%;">Status</th>
                <th style="width: 10%;">Work Days</th>
              </tr>
              ${employees.map(employee => `
                <tr>
                  <td>${employee.employeeName}</td>
                  <td>${employee.role}</td>
                  <td style="text-transform: capitalize;">${employee.shiftType}</td>
                  <td>${employee.shiftStartTime || 'N/A'} - ${employee.shiftEndTime || 'N/A'}</td>
                  <td>${employee.location || 'N/A'}</td>
                  <td style="text-transform: capitalize;">${employee.status}</td>
                  <td>${employee.workDays && employee.workDays.length > 0 ? employee.workDays.map(d => d.slice(0,3)).join(', ') : 'N/A'}</td>
                </tr>
              `).join('')}
            </table>
          `).join('')}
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <FileText className="h-6 w-6 text-primary" />
            <div>
              <h2 className="text-xl font-semibold">Shift Details Report</h2>
              <p className="text-sm text-muted-foreground">Generate comprehensive shift management report</p>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="p-4 bg-teal-50 rounded-lg border border-teal-200">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0">
                <Users className="h-8 w-8 text-teal-600" />
              </div>
              <div>
                <h3 className="font-semibold text-teal-900">
                  {stats.totalEmployees} Total Employees
                </h3>
                <p className="text-sm text-teal-700">
                  {stats.activeEmployees} Active • {stats.onLeave} On Leave • {stats.inactiveEmployees} Inactive
                </p>
                <div className="flex items-center gap-4 mt-2 text-xs text-teal-600">
                  <span>📊 {stats.departments} Departments</span>
                  <span>📍 {stats.locations} Locations</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-600">
            Generate a comprehensive shift details report that includes all employee shift information, 
            department-wise breakdown, statistics, and complete roster. The report will open in a new window with print functionality.
          </p>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="text-center p-3 bg-green-50 rounded-lg">
              <div className="font-semibold text-green-600 text-lg">{stats.dayShift + stats.nightShift}</div>
              <div className="text-green-500">Fixed Shifts</div>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg">
              <div className="font-semibold text-orange-600 text-lg">{stats.rotatingShift + stats.onCall}</div>
              <div className="text-orange-500">Flexible Shifts</div>
            </div>
          </div>

          {filters && Object.values(filters).some(v => v && v !== 'all') && (
            <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
              <p className="text-xs font-semibold text-purple-900 mb-2">Applied Filters:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(filters)
                  .filter(([_, v]) => v && v !== 'all')
                  .map(([k, v]) => (
                    <span key={k} className="inline-flex items-center px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-medium">
                      {k}: {v}
                    </span>
                  ))}
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-4">
            <Button 
              onClick={handlePrint} 
              className="flex-1" 
              disabled={isGeneratingPDF || isLoadingAll || allShiftDetails.length === 0}
            >
              <Printer className="mr-2 h-4 w-4" />
              {isLoadingAll ? 'Loading All Data...' : isGeneratingPDF ? 'Generating...' : 'Generate Report'}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>

          {allShiftDetails.length === 0 && !isLoadingAll && (
            <p className="text-sm text-red-600 text-center">
              ⚠️ No shift details available to generate report
            </p>
          )}
          
          {isLoadingAll && (
            <p className="text-sm text-teal-600 text-center">
              Loading all shift details for comprehensive report...
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

