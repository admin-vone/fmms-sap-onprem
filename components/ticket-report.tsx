"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog"
import { 
  FileText, 
  Printer
} from "lucide-react"
import type { Ticket } from "@/types/ticket"
import { calculateTicketDuration, formatTicketDuration } from "@/lib/ticket-time-utils"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface TicketReportProps {
  ticket: Ticket
  isOpen: boolean
  onClose: () => void
}

export function TicketReport({ ticket, isOpen, onClose }: TicketReportProps) {
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)

  // Format date and time
  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString)
    return {
      date: fmtDate(dateString),
      time: date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      })
    }
  }

  const formatDate = (dateString: string) => fmtDate(dateString)


  // Get active report types
  const getActiveReportTypes = () => {
    return Object.entries(ticket.reportType)
      .filter(([_, isActive]) => isActive)
      .map(([type, _]) => type.charAt(0).toUpperCase() + type.slice(1))
  }

  // Handle print
  const handlePrint = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  // Handle PDF download
  const handleDownloadPDF = async () => {
    setIsGeneratingPDF(true)
    
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

    
      setIsGeneratingPDF(false)
  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())

    const createdDateTime = formatDateTime(ticket.loggedDateTime)
    const activeReportTypes = getActiveReportTypes()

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
        <title>Service Ticket Report - ${ticket.ticketId}</title>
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
          <h1>SERVICE TICKET INDIVIDUAL REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
        </div>
        
        <!-- Section 1: Ticket Information -->
        <div class="section">
          <div class="section-title">Section 1: Ticket Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Ticket ID</strong></td>
              <td>${ticket.ticketId}</td>
            </tr>
            <tr>
              <td><strong>Priority</strong></td>
              <td>${getPriorityDisplay(ticket.priority)}</td>
            </tr>
            <tr>
              <td><strong>Status</strong></td>
              <td>${getStatusDisplay(ticket.status)}</td>
            </tr>
            <tr>
              <td><strong>Logged Date</strong></td>
              <td>${createdDateTime.date}</td>
            </tr>
            <tr>
              <td><strong>Logged Time</strong></td>
              <td>${createdDateTime.time}</td>
            </tr>
            <tr>
              <td><strong>Logged By</strong></td>
              <td>${ticket.loggedBy}</td>
            </tr>
            <tr>
              <td><strong>Reported Via</strong></td>
              <td>${ticket.reportedVia}</td>
            </tr>
            <tr>
              <td><strong>Company</strong></td>
              <td>${ticket.company}</td>
            </tr>
            <tr>
              <td><strong>Department</strong></td>
              <td>${ticket.department}</td>
            </tr>
            <tr>
              <td><strong>Area</strong></td>
              <td>${ticket.area}</td>
            </tr>
            <tr>
              <td><strong>In-Charge</strong></td>
              <td>${ticket.inCharge}</td>
            </tr>
            <tr>
              <td><strong>Attended By</strong></td>
              <td>${ticket.inCharge || 'N/A'}</td>
            </tr>
            ${ticket.asset ? `
            <tr>
              <td><strong>Equipment Name</strong></td>
              <td>${ticket.asset.name}</td>
            </tr>
            ` : ticket.equipmentId ? `
            <tr>
              <td><strong>Equipment Reference</strong></td>
              <td>${ticket.equipmentId}</td>
            </tr>
            ` : `
            <tr>
              <td><strong>Equipment</strong></td>
              <td>N/A</td>
            </tr>
            `}
          </table>
        </div>

        ${ticket.asset ? `
        <!-- Section 2: Linked Asset Information -->
        <div class="section">
          <div class="section-title">Section 2: Linked Asset Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Asset Name</strong></td>
              <td>${ticket.asset.name}</td>
            </tr>
            <tr>
              <td><strong>Asset Tag</strong></td>
              <td>${ticket.asset.assetTag || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Asset Type</strong></td>
              <td>${ticket.asset.type}</td>
            </tr>
            <tr>
              <td><strong>Location</strong></td>
              <td>${ticket.asset.location || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Status</strong></td>
              <td>${ticket.asset.status}</td>
            </tr>
            <tr>
              <td><strong>Department</strong></td>
              <td>${ticket.asset.department}</td>
            </tr>
          </table>
        </div>
        ` : ''}

        <!-- Section ${ticket.asset ? '3' : '2'}: Report Type & Access -->
        <div class="section">
          <div class="section-title">Section ${ticket.asset ? '3' : '2'}: Report Type & Access</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Report Type</strong></td>
              <td>${activeReportTypes.length > 0 ? activeReportTypes.join(', ') : 'No type selected'}</td>
            </tr>
            <tr>
              <td><strong>Assigned Departments</strong></td>
              <td>${ticket.assignedDepartments && ticket.assignedDepartments.length > 0
                ? ticket.assignedDepartments.join(', ')
                : 'None assigned'
              }</td>
            </tr>
            ${ticket.isOpenTicket ? `
            <tr>
              <td><strong>Ticket Visibility</strong></td>
              <td>Open Ticket (Visible to all departments)</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <!-- Section ${ticket.asset ? '4' : '3'}: Subject & Details -->
        <div class="section">
          <div class="section-title">Section ${ticket.asset ? '4' : '3'}: Subject & Details</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Subject</strong></td>
              <td>${ticket.subject}</td>
            </tr>
            <tr>
              <td><strong>Description</strong></td>
              <td>
                <div class="content-text">${ticket.description}</div>
              </td>
            </tr>
          </table>
        </div>
        
        <!-- Section ${ticket.asset ? '5' : '4'}: Solution & Timeline -->
        <div class="section">
          <div class="section-title">Section ${ticket.asset ? '5' : '4'}: Solution & Timeline</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Solution</strong></td>
              <td>
                <div class="content-text">${ticket.solution || 'No solution provided yet'}</div>
              </td>
            </tr>
            <tr>
              <td><strong>Start Time</strong></td>
              <td>${ticket.startTime || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>End Time</strong></td>
              <td>${ticket.endTime || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Duration</strong></td>
              <td>${(() => {
                if (ticket.duration || (ticket.startTime && ticket.endTime)) {
                  const duration = ticket.duration || (ticket.startTime && ticket.endTime ? 
                    calculateTicketDuration(ticket.startTime, ticket.endTime) : null);
                  if (duration) {
                    return formatTicketDuration(duration);
                  }
                }
                return ticket.totalTime ? `${ticket.totalTime} hours` : 'N/A';
              })()}</td>
            </tr>
            <tr>
              <td><strong>Work Type</strong></td>
              <td>${ticket.durationType ? (ticket.durationType === 'planned' ? 'Planned' : 'Unplanned') : 'N/A'}</td>
            </tr>
            ${ticket.ticketCloseDate ? `
            <tr>
              <td><strong>Closed Date</strong></td>
              <td>${formatDate(ticket.ticketCloseDate)}</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <!-- Section ${ticket.asset ? '6' : '5'}: Work Remarks -->
        ${ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0 ? `
        <div class="section">
          <div class="section-title">Section ${ticket.asset ? '6' : '5'}: Work Remarks</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Date</th>
              <th style="width: 15%;">Action</th>
              <th style="width: 65%;">Remarks</th>
            </tr>
            ${ticket.activityLog
              .filter(log => log.remarks && log.remarks.trim() !== '')
              .slice(-5)
              .map(log => `
                <tr>
                  <td>${log.date ? formatDate(log.date) : 'N/A'}</td>
                  <td>${log.action || 'N/A'}</td>
                  <td>${log.remarks || 'No remarks provided'}</td>
                </tr>
              `).join('')}
          </table>
        </div>
        ` : ''}

        <!-- Section ${(() => {
          let sectionNum = ticket.asset ? 7 : 6;
          if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
            sectionNum++;
          }
          return sectionNum;
        })()}: Ticket Images -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let sectionNum = ticket.asset ? 7 : 6;
            if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
              sectionNum++;
            }
            return sectionNum;
          })()}: Ticket Images</div>
          ${ticket.images && ticket.images.length > 0 ? `
          <table class="checkbox-table">
            <tr>
              <th style="width: 10%;">#</th>
              <th style="width: 90%;">Image URL</th>
            </tr>
            ${ticket.images.map((imageUrl, index) => `
              <tr>
                <td>${index + 1}</td>
                <td><a href="${imageUrl}" target="_blank" style="color: #000; text-decoration: underline;">${imageUrl}</a></td>
              </tr>
            `).join('')}
          </table>
          <p style="margin-top: 10px; font-size: 12px; color: #000;">Total: ${ticket.images.length} image${ticket.images.length > 1 ? 's' : ''}</p>
          ` : '<p style="font-size: 12px; color: #000;">No images attached to this ticket</p>'}
        </div>

        <!-- Section ${(() => {
          let sectionNum = ticket.asset ? 8 : 7;
          if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
            sectionNum++;
          }
          return sectionNum;
        })()}: Ticket Videos -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let sectionNum = ticket.asset ? 8 : 7;
            if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
              sectionNum++;
            }
            return sectionNum;
          })()}: Ticket Videos</div>
          ${ticket.videos && ticket.videos.length > 0 ? `
          <table class="checkbox-table">
            <tr>
              <th style="width: 10%;">#</th>
              <th style="width: 90%;">Video URL</th>
            </tr>
            ${ticket.videos.map((videoUrl, index) => `
              <tr>
                <td>${index + 1}</td>
                <td><a href="${videoUrl}" target="_blank" style="color: #000; text-decoration: underline;">${videoUrl}</a></td>
              </tr>
            `).join('')}
          </table>
          <p style="margin-top: 10px; font-size: 12px; color: #000;">Total: ${ticket.videos.length} video${ticket.videos.length > 1 ? 's' : ''}</p>
          ` : '<p style="font-size: 12px; color: #000;">No videos attached to this ticket</p>'}
        </div>

        ${ticket.activityLog && ticket.activityLog.length > 0 ? `
        <!-- Section ${(() => {
          let sectionNum = ticket.asset ? 9 : 8;
          if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
            sectionNum++;
          }
          return sectionNum;
        })()}: Activity Log -->
        <div class="section">
          <div class="section-title">Section ${(() => {
            let sectionNum = ticket.asset ? 9 : 8;
            if (ticket.activityLog && ticket.activityLog.filter(log => log.remarks && log.remarks.trim() !== '').length > 0) {
              sectionNum++;
            }
            return sectionNum;
          })()}: Activity Log</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Date</th>
              <th style="width: 15%;">Duration</th>
              <th style="width: 20%;">Logged By</th>
              <th style="width: 45%;">Remarks / Notes</th>
            </tr>
            ${ticket.activityLog.map(activity => `
              <tr>
                <td>${formatDate(activity.date)}</td>
                <td>${activity.duration ? `${activity.duration} min` : 'N/A'}</td>
                <td>${activity.loggedBy}</td>
                <td>${activity.remarks}</td>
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

  const activeReportTypes = getActiveReportTypes()

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <FileText className="h-6 w-6 text-primary" />
            <div>
              <h2 className="text-xl font-semibold">Service Ticket Report</h2>
              <p className="text-sm text-muted-foreground">Generate comprehensive ticket report</p>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="p-4 bg-teal-50 rounded-lg border border-teal-200">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0">
                <FileText className="h-8 w-8 text-teal-600" />
              </div>
              <div>
                <h3 className="font-semibold text-teal-900">Ticket ID: {ticket.ticketId}</h3>
                <p className="text-sm text-teal-700 whitespace-pre-wrap break-all">{ticket.subject}</p>
                <div className="flex items-center gap-4 mt-2 text-xs text-teal-600">
                  <span>Priority: {ticket.priority}</span>
                  <span>Status: {ticket.status}</span>
                  <span>Logged by: {ticket.loggedBy}</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-600">
            Generate a comprehensive service ticket report that includes all ticket information, 
            activity log, and technical details. The report will open in a new window with print functionality.
          </p>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="text-center p-3 bg-green-50 rounded-lg">
              <div className="font-semibold text-green-600">{ticket.department}</div>
              <div className="text-green-500">Department</div>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg">
              <div className="font-semibold text-orange-600">{ticket.area}</div>
              <div className="text-orange-500">Area</div>
            </div>
          </div>

          <div className="flex gap-2 pt-4">
            <Button onClick={handlePrint} className="flex-1">
              <Printer className="mr-2 h-4 w-4" />
              Generate Report
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}