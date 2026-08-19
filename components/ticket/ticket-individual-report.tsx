import React from 'react'
import type { Ticket } from "@/types/ticket"
import { format } from 'date-fns'
import { formatDate, formatDateTime } from "@/lib/date-utils"
import { openPrintWindow, formatNumberedList, orNA } from "@/lib/report-shell"

interface GenerateIndividualTicketReportProps {
  ticket: Ticket
}

export function generateIndividualTicketReport({ ticket }: GenerateIndividualTicketReportProps) {
  console.log('🎫 [Individual Report] Generating report for ticket:', ticket.ticketId);
  console.log('🎫 [Individual Report] Complete ticket data:', ticket);
  console.log('🖼️ [Individual Report] Ticket images specifically:', ticket.images);
  
  const generateReportHTML = () => {
    // Helper functions for plain text display (no badges)
    const getStatusDisplay = (status: string) => {
      return status.replace('-', ' ').replace('_', ' ')
    }

    const getPriorityDisplay = (priority: string) => {
      return priority.charAt(0).toUpperCase() + priority.slice(1)
    }

    const formatReportTypes = () => {
      const activeTypes = Object.entries(ticket.reportType)
        .filter(([_, isActive]) => isActive)
        .map(([type, _]) => type.charAt(0).toUpperCase() + type.slice(1))
      
      if (activeTypes.length === 0) {
        return 'N/A'
      }
      
      return activeTypes.join(', ')
    }

    const formatImages = () => {
      if (!ticket.images || ticket.images.length === 0) {
        return '<p style="font-size: 12px; color: #000;">No images attached to this ticket</p>'
      }

      return `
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
      `
    }

    const formatVideos = () => {
      if (!ticket.videos || ticket.videos.length === 0) {
        return '<p style="font-size: 12px; color: #000;">No videos attached to this ticket</p>'
      }

      return `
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
      `
    }

    const formatActivityLog = () => {
      if (!ticket.activityLog || ticket.activityLog.length === 0) {
        return '<p style="font-size: 12px; color: #000;">No activity log entries available</p>'
      }

      return `
        <table class="checkbox-table">
          <tr>
            <th style="width: 20%;">Date</th>
            <th style="width: 15%;">Duration</th>
            <th style="width: 20%;">Logged By</th>
            <th style="width: 45%;">Remarks / Notes</th>
          </tr>
          ${ticket.activityLog.map(entry => `
            <tr>
              <td>${format(new Date(entry.date), 'MMM dd, yyyy')}</td>
              <td>${entry.duration ? `${entry.duration} min` : 'N/A'}</td>
              <td>${entry.loggedBy}</td>
              <td>${entry.remarks}</td>
            </tr>
          `).join('')}
        </table>
      `
    }

    const formatActivityHistory = () => {
      if (!ticket.activityHistory || ticket.activityHistory.length === 0) {
        return '<p style="font-size: 12px; color: #000;">No activity history available</p>'
      }

      return `
        <table class="checkbox-table">
          <tr>
            <th style="width: 20%;">Timestamp</th>
            <th style="width: 15%;">Action</th>
            <th style="width: 20%;">Performed By</th>
            <th style="width: 45%;">Details</th>
          </tr>
          ${ticket.activityHistory.map(entry => `
            <tr>
              <td>${formatDateTime(new Date(entry.timestamp))}</td>
              <td>${entry.action.replace('_', ' ')}</td>
              <td>${entry.performedByName}</td>
              <td>${entry.details}</td>
            </tr>
          `).join('')}
        </table>
      `
    }

    // Calculate resolution time
    const resolutionTime = ticket.ticketCloseDate && ticket.loggedDateTime 
      ? Math.round((new Date(ticket.ticketCloseDate).getTime() - new Date(ticket.loggedDateTime).getTime()) / (1000 * 60 * 60))
      : null

    const currentDate = formatDateTime(new Date())

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Ticket Individual Report - ${ticket.ticketId}</title>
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
          <h1>TICKET INDIVIDUAL REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
        </div>
        <!-- Section 1: Ticket Overview -->
        <div class="section">
          <div class="section-title">Section 1: Ticket Overview</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Ticket ID</strong></td>
              <td>${orNA(ticket.ticketId)}</td>
            </tr>
            <tr>
              <td><strong>Subject</strong></td>
              <td>${orNA(ticket.subject)}</td>
            </tr>
            <tr>
              <td><strong>Department</strong></td>
              <td>${orNA(ticket.department)}</td>
            </tr>
            <tr>
              <td><strong>Area</strong></td>
              <td>${orNA(ticket.area)}</td>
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
              <td>${formatDate(new Date(ticket.loggedDateTime))}</td>
            </tr>
            <tr>
              <td><strong>Reported Via</strong></td>
              <td>${orNA(ticket.reportedVia)}</td>
            </tr>
            <tr>
              <td><strong>Company</strong></td>
              <td>${orNA(ticket.company)}</td>
            </tr>
            <tr>
              <td><strong>In Charge</strong></td>
              <td>${orNA(ticket.inCharge)}</td>
            </tr>
            ${ticket.asset ? `
            <tr>
              <td><strong>Equipment Name</strong></td>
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
            ` : ticket.equipmentId ? `
            <tr>
              <td><strong>Equipment Reference</strong></td>
              <td>${orNA(ticket.equipmentId)}</td>
            </tr>
            ` : ''}
            ${resolutionTime !== null ? `
            <tr>
              <td><strong>Resolution Time</strong></td>
              <td>${resolutionTime} hours</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <!-- Section 2: Problem & Solution -->
        <div class="section">
          <div class="section-title">Section 2: Problem & Solution</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Description</strong></td>
              <td>
                <div class="content-text">${formatNumberedList(ticket.description)}</div>
              </td>
            </tr>
            ${ticket.solution ? `
            <tr>
              <td><strong>Solution</strong></td>
              <td>
                <div class="content-text">${formatNumberedList(ticket.solution)}</div>
              </td>
            </tr>
            ` : ''}
          </table>
        </div>

        ${ticket.adminNotes && ticket.adminVerified ? `
        <!-- Section 3: Admin Verification Notes -->
        <div class="section">
          <div class="section-title">Section 3: Admin Verification Notes</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Admin Notes</strong></td>
              <td>
                <div class="content-text">${formatNumberedList(ticket.adminNotes)}</div>
              </td>
            </tr>
            ${ticket.verifiedAt ? `
            <tr>
              <td><strong>Verified At</strong></td>
              <td>${formatDateTime(new Date(ticket.verifiedAt))}</td>
            </tr>
            ` : ''}
          </table>
        </div>
        ` : ''}

        <!-- Section 4: Personnel & Verification -->
        <div class="section">
          <div class="section-title">Section 4: Personnel & Verification</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Logged By</strong></td>
              <td>${orNA(ticket.loggedBy)}</td>
            </tr>
            ${ticket.verifiedByName || ticket.reviewedBy ? `
            <tr>
              <td><strong>Reviewed By</strong></td>
              <td>${ticket.verifiedByName || ticket.reviewedBy}</td>
            </tr>
            ` : ''}
            ${ticket.createdByName ? `
            <tr>
              <td><strong>Created By</strong></td>
              <td>${orNA(ticket.createdByName)}</td>
            </tr>
            ` : ''}
            ${ticket.attendedByName ? `
            <tr>
              <td><strong>Attended By</strong></td>
              <td>${orNA(ticket.attendedByName)}</td>
            </tr>
            ` : ''}
            ${ticket.verifiedByName ? `
            <tr>
              <td><strong>Verified By</strong></td>
              <td>${orNA(ticket.verifiedByName)}</td>
            </tr>
            ` : ''}
            ${ticket.verifiedAt ? `
            <tr>
              <td><strong>Verification Date</strong></td>
              <td>${formatDateTime(new Date(ticket.verifiedAt))}</td>
            </tr>
            ` : ''}
            <tr>
              <td><strong>Report Type</strong></td>
              <td>${formatReportTypes()}</td>
            </tr>
            <tr>
              <td><strong>Assigned Departments</strong></td>
              <td>${ticket.assignedDepartments && ticket.assignedDepartments.length > 0 
                ? ticket.assignedDepartments.join(', ')
                : 'ALL DEPARTMENTS'
              }</td>
            </tr>
          </table>
        </div>

        <!-- Section 5: Ticket Images -->
        <div class="section">
          <div class="section-title">Section 5: Ticket Images</div>
          ${formatImages()}
        </div>

        <!-- Section 6: Ticket Videos -->
        <div class="section">
          <div class="section-title">Section 6: Ticket Videos</div>
          ${formatVideos()}
        </div>

        <!-- Section 7: Ticket Statistics -->
        <div class="section">
          <div class="section-title">Section 7: Ticket Statistics</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Activity Log Entries</strong></td>
              <td>${ticket.activityLog ? ticket.activityLog.length : 0}</td>
            </tr>
            <tr>
              <td><strong>History Entries</strong></td>
              <td>${ticket.activityHistory ? ticket.activityHistory.length : 0}</td>
            </tr>
            <tr>
              <td><strong>Images Attached</strong></td>
              <td>${ticket.images ? ticket.images.length : 0}</td>
            </tr>
            <tr>
              <td><strong>Assigned Departments</strong></td>
              <td>${ticket.assignedDepartments ? ticket.assignedDepartments.length : 0}</td>
            </tr>
          </table>
        </div>

        <!-- Section 8: Activity Log -->
        <div class="section">
          <div class="section-title">Section 8: Activity Log</div>
          ${formatActivityLog()}
        </div>

        <!-- Section 9: Activity History -->
        <div class="section">
          <div class="section-title">Section 9: Activity History</div>
          ${formatActivityHistory()}
        </div>

        <!-- Section 10: Ticket History -->
        <div class="section">
          <div class="section-title">Section 10: Ticket History</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Created At</strong></td>
              <td>${formatDateTime(new Date(ticket.createdAt))}</td>
            </tr>
            <tr>
              <td><strong>Last Updated</strong></td>
              <td>${formatDateTime(new Date(ticket.updatedAt))}</td>
            </tr>
            ${ticket.ticketCloseDate ? `
            <tr>
              <td><strong>Closed Date</strong></td>
              <td>${formatDateTime(new Date(ticket.ticketCloseDate))}</td>
            </tr>
            ` : ''}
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

  // Generate and open the report
  const reportHTML = generateReportHTML()
    openPrintWindow(reportHTML)

}
