"use client"
import React from 'react'
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Download, X, BarChart3, FileText, AlertTriangle, CheckCircle, Clock, User, Building, Calendar } from 'lucide-react'
import type { Ticket } from "@/types/ticket"
import { format } from 'date-fns'
import { formatDateTime } from "@/lib/date-utils"
import { 
  calculateTicketDuration, 
  formatTicketDuration, 
  getTicketDurationBadgeClasses, 
  getTicketDurationTypeBadgeClasses, 
  getTicketDurationTypeLabel 
} from "@/lib/ticket-time-utils"
import { openPrintWindow } from "@/lib/report-shell"

interface TicketsOverallReportProps {
  /** Already filtered and already paged through by the caller. */
  tickets: Ticket[]
  isOpen: boolean
  onClose: () => void
}

/**
 * The rows are supplied by the page, already filtered and already paged through
 * (`hooks/use-report-data.ts`). This component does NOT fetch.
 *
 * It used to. It ran its own `fetchAllPages` against a `filters` prop and overwrote whatever the
 * page passed — so there were two sources of truth and the component's one won. That prop carried
 * only search/status/priority/department/reportType/isOpenTicket, so the moment Work Type and the
 * date range were added they were silently dropped: the table showed 3 tickets and the report
 * counted 262. Status appeared to "work" purely because it happened to be on that list.
 *
 * Deleting the fetch is the fix. One source of truth means the next filter added to the page
 * reaches the report with no change here at all.
 */
export function TicketsOverallReport({ tickets, isOpen, onClose }: TicketsOverallReportProps) {
  const allTickets = tickets
  const generateReportHTML = () => {
    const currentDate = formatDateTime(new Date())
    
    // Calculate statistics
    const totalTickets = allTickets.length
    const openTickets = allTickets.filter(t => t.status === 'open').length
    const inProgressTickets = allTickets.filter(t => t.status === 'in-progress').length
    const completedTickets = allTickets.filter(t => t.status === 'completed').length
    const verifiedTickets = allTickets.filter(t => t.status === 'verified').length
    const cancelledTickets = allTickets.filter(t => t.status === 'cancelled').length
    
    const criticalTickets = allTickets.filter(t => t.priority === 'critical').length
    const highTickets = allTickets.filter(t => t.priority === 'high').length
    const mediumTickets = allTickets.filter(t => t.priority === 'medium').length
    const lowTickets = allTickets.filter(t => t.priority === 'low').length
    
    // Department analysis
    const departmentStats = allTickets.reduce((acc, ticket) => {
      acc[ticket.department] = (acc[ticket.department] || 0) + 1
      return acc
    }, {} as Record<string, number>)
    
    // Priority analysis
    const priorityStats = {
      critical: criticalTickets,
      high: highTickets,
      medium: mediumTickets,
      low: lowTickets
    }
    
    // Status analysis
    const statusStats = {
      open: openTickets,
      'in-progress': inProgressTickets,
      completed: completedTickets,
      verified: verifiedTickets,
      cancelled: cancelledTickets
    }
    
    // Recent tickets (last 10)
    const recentTickets = allTickets
      .sort((a, b) => new Date(b.loggedDateTime).getTime() - new Date(a.loggedDateTime).getTime())
      .slice(0, 10)
    
    // Report type analysis
    const reportTypeStats = allTickets.reduce((acc, ticket) => {
      Object.entries(ticket.reportType).forEach(([type, isActive]) => {
        if (isActive) {
          acc[type] = (acc[type] || 0) + 1
        }
      })
      return acc
    }, {} as Record<string, number>)

    // Helper function to get duration display for report
    const getDurationDisplay = (ticket: Ticket) => {
      // Priority 1: Show calculated duration if both start and end times are available
      if (ticket.endTime && ticket.startTime) {
        const calculatedDuration = calculateTicketDuration(ticket.startTime, ticket.endTime);
        if (calculatedDuration !== null) {
          return formatTicketDuration(calculatedDuration);
        }
      }
      
      // Priority 2: Show stored duration if available
      if (ticket.duration !== null && ticket.duration !== undefined) {
        return formatTicketDuration(ticket.duration);
      }
      
      // Priority 3: Show "N/A" for tickets without duration data
      return 'N/A';
    }

    // Helper function to get work type display
    const getWorkTypeDisplay = (ticket: Ticket) => {
      if (ticket.durationType) {
        return getTicketDurationTypeLabel(ticket.durationType);
      }
      return 'N/A';
    }

    // Work Type Analysis (Planned vs Unplanned)
    const plannedTickets = allTickets.filter(t => t.durationType === 'planned').length;
    const unplannedTickets = allTickets.filter(t => t.durationType === 'unplanned').length;
    const ticketsWithoutWorkType = allTickets.filter(t => !t.durationType).length;

    // Duration Analysis
    const ticketsWithDuration = allTickets.filter(t => {
      // Has calculated duration
      if (t.endTime && t.startTime) {
        const calculatedDuration = calculateTicketDuration(t.startTime, t.endTime);
        return calculatedDuration !== null && calculatedDuration > 0;
      }
      // Has stored duration
      return t.duration !== null && t.duration !== undefined && t.duration > 0;
    });

    const totalDurationMinutes = ticketsWithDuration.reduce((total, ticket) => {
      // Priority 1: Use calculated duration
      if (ticket.endTime && ticket.startTime) {
        const calculatedDuration = calculateTicketDuration(ticket.startTime, ticket.endTime);
        if (calculatedDuration !== null) {
          return total + calculatedDuration;
        }
      }
      // Priority 2: Use stored duration
      if (ticket.duration !== null && ticket.duration !== undefined) {
        return total + ticket.duration;
      }
      return total;
    }, 0);

    const averageWorkDuration = ticketsWithDuration.length > 0 
      ? Math.round(totalDurationMinutes / ticketsWithDuration.length) 
      : 0;

    // Planned vs Unplanned duration analysis
    const plannedDurationMinutes = allTickets
      .filter(t => t.durationType === 'planned')
      .reduce((total, ticket) => {
        if (ticket.endTime && ticket.startTime) {
          const calculatedDuration = calculateTicketDuration(ticket.startTime, ticket.endTime);
          if (calculatedDuration !== null) return total + calculatedDuration;
        }
        if (ticket.duration !== null && ticket.duration !== undefined) {
          return total + ticket.duration;
        }
        return total;
      }, 0);

    const unplannedDurationMinutes = allTickets
      .filter(t => t.durationType === 'unplanned')
      .reduce((total, ticket) => {
        if (ticket.endTime && ticket.startTime) {
          const calculatedDuration = calculateTicketDuration(ticket.startTime, ticket.endTime);
          if (calculatedDuration !== null) return total + calculatedDuration;
        }
        if (ticket.duration !== null && ticket.duration !== undefined) {
          return total + ticket.duration;
        }
        return total;
      }, 0);

    const averagePlannedDuration = plannedTickets > 0 
      ? Math.round(plannedDurationMinutes / plannedTickets) 
      : 0;

    const averageUnplannedDuration = unplannedTickets > 0 
      ? Math.round(unplannedDurationMinutes / unplannedTickets) 
      : 0;
    
    // Average resolution time (for completed tickets)
    const completedTicketsWithTime = allTickets.filter(t => 
      t.status === 'completed' && t.ticketCloseDate && t.loggedDateTime
    )
    
    const totalResolutionTime = completedTicketsWithTime.reduce((total, ticket) => {
      const logged = new Date(ticket.loggedDateTime)
      const closed = new Date(ticket.ticketCloseDate!)
      return total + (closed.getTime() - logged.getTime())
    }, 0)
    
    const averageResolutionTime = completedTicketsWithTime.length > 0 
      ? Math.round(totalResolutionTime / completedTicketsWithTime.length / (1000 * 60 * 60)) // hours
      : 0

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
        <title>Tickets Comprehensive Report</title>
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
          <h1>TICKETS COMPREHENSIVE REPORT</h1>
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
              <td><strong>Total Tickets</strong></td>
              <td>${totalTickets}</td>
            </tr>
            <tr>
              <td><strong>Open Tickets</strong></td>
              <td>${openTickets}</td>
            </tr>
            <tr>
              <td><strong>In Progress Tickets</strong></td>
              <td>${inProgressTickets}</td>
            </tr>
            <tr>
              <td><strong>Completed Tickets</strong></td>
              <td>${completedTickets}</td>
            </tr>
            <tr>
              <td><strong>Verified Tickets</strong></td>
              <td>${verifiedTickets}</td>
            </tr>
            <tr>
              <td><strong>Cancelled Tickets</strong></td>
              <td>${cancelledTickets}</td>
            </tr>
            <tr>
              <td><strong>Average Resolution Time</strong></td>
              <td>${averageResolutionTime} hours</td>
            </tr>
            <tr>
              <td><strong>Total Work Time</strong></td>
              <td>${formatTicketDuration(totalDurationMinutes)}</td>
            </tr>
            <tr>
              <td><strong>Average Work Duration</strong></td>
              <td>${formatTicketDuration(averageWorkDuration)}</td>
            </tr>
            <tr>
              <td><strong>Planned Work Tickets</strong></td>
              <td>${plannedTickets}</td>
            </tr>
            <tr>
              <td><strong>Unplanned Work Tickets</strong></td>
              <td>${unplannedTickets}</td>
            </tr>
            <tr>
              <td><strong>Tickets with Duration Data</strong></td>
              <td>${ticketsWithDuration.length}</td>
            </tr>
          </table>
        </div>

        <!-- Section 2: Priority Analysis -->
        <div class="section">
          <div class="section-title">Section 2: Priority Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Priority</th>
              <th style="width: 15%;">Count</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 50%;">Details</th>
            </tr>
            <tr>
              <td>Critical</td>
              <td>${criticalTickets}</td>
              <td>${totalTickets > 0 ? ((criticalTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>High</td>
              <td>${highTickets}</td>
              <td>${totalTickets > 0 ? ((highTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Medium</td>
              <td>${mediumTickets}</td>
              <td>${totalTickets > 0 ? ((mediumTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Low</td>
              <td>${lowTickets}</td>
              <td>${totalTickets > 0 ? ((lowTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
          </table>
        </div>

        <!-- Section 3: Status Analysis -->
        <div class="section">
          <div class="section-title">Section 3: Status Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Status</th>
              <th style="width: 15%;">Count</th>
              <th style="width: 15%;">Percentage</th>
              <th style="width: 50%;">Details</th>
            </tr>
            <tr>
              <td>Open</td>
              <td>${openTickets}</td>
              <td>${totalTickets > 0 ? ((openTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>In Progress</td>
              <td>${inProgressTickets}</td>
              <td>${totalTickets > 0 ? ((inProgressTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Completed</td>
              <td>${completedTickets}</td>
              <td>${totalTickets > 0 ? ((completedTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Verified</td>
              <td>${verifiedTickets}</td>
              <td>${totalTickets > 0 ? ((verifiedTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
            <tr>
              <td>Cancelled</td>
              <td>${cancelledTickets}</td>
              <td>${totalTickets > 0 ? ((cancelledTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
          </table>
        </div>

        <!-- Section 4: Department Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Department Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 30%;">Department</th>
              <th style="width: 20%;">Count</th>
              <th style="width: 20%;">Percentage</th>
              <th style="width: 30%;">Details</th>
            </tr>
            ${Object.entries(departmentStats).sort((a, b) => b[1] - a[1]).map(([dept, count]) => `
              <tr>
                <td>${dept}</td>
                <td>${count}</td>
                <td>${totalTickets > 0 ? ((count / totalTickets) * 100).toFixed(1) : 0}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>

        <!-- Section 5: Report Type Analysis -->
        <div class="section">
          <div class="section-title">Section 5: Report Type Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 30%;">Report Type</th>
              <th style="width: 20%;">Count</th>
              <th style="width: 20%;">Percentage</th>
              <th style="width: 30%;">Details</th>
            </tr>
            ${Object.entries(reportTypeStats).sort((a, b) => b[1] - a[1]).map(([type, count]) => `
              <tr>
                <td>${type.charAt(0).toUpperCase() + type.slice(1)}</td>
                <td>${count}</td>
                <td>${totalTickets > 0 ? ((count / totalTickets) * 100).toFixed(1) : 0}%</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>

        <!-- Section 6: Work Type Analysis -->
        <div class="section">
          <div class="section-title">Section 6: Work Type Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 30%;">Work Type</th>
              <th style="width: 20%;">Count</th>
              <th style="width: 20%;">Percentage</th>
              <th style="width: 30%;">Average Duration</th>
            </tr>
            <tr>
              <td>Planned Work</td>
              <td>${plannedTickets}</td>
              <td>${totalTickets > 0 ? ((plannedTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>${formatTicketDuration(averagePlannedDuration)}</td>
            </tr>
            <tr>
              <td>Unplanned Work</td>
              <td>${unplannedTickets}</td>
              <td>${totalTickets > 0 ? ((unplannedTickets / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>${formatTicketDuration(averageUnplannedDuration)}</td>
            </tr>
            <tr>
              <td>No Work Type</td>
              <td>${ticketsWithoutWorkType}</td>
              <td>${totalTickets > 0 ? ((ticketsWithoutWorkType / totalTickets) * 100).toFixed(1) : 0}%</td>
              <td>-</td>
            </tr>
          </table>
        </div>

        <!-- Section 7: Duration Analysis -->
        <div class="section">
          <div class="section-title">Section 7: Duration Analysis</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Total Work Time</strong></td>
              <td>${formatTicketDuration(totalDurationMinutes)}</td>
            </tr>
            <tr>
              <td><strong>Tickets with Duration Data</strong></td>
              <td>${ticketsWithDuration.length} (${totalTickets > 0 ? ((ticketsWithDuration.length / totalTickets) * 100).toFixed(1) : 0}%)</td>
            </tr>
            <tr>
              <td><strong>Average Work Duration</strong></td>
              <td>${formatTicketDuration(averageWorkDuration)}</td>
            </tr>
            <tr>
              <td><strong>Average Planned Duration</strong></td>
              <td>${formatTicketDuration(averagePlannedDuration)}</td>
            </tr>
            <tr>
              <td><strong>Average Unplanned Duration</strong></td>
              <td>${formatTicketDuration(averageUnplannedDuration)}</td>
            </tr>
          </table>
        </div>

        <!-- Section 8: Recent Tickets (Last 10) -->
        <div class="section">
          <div class="section-title">Section 8: Recent Tickets (Last 10)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 8%;">Ticket ID</th>
              <th style="width: 12%;">Subject/Problem</th>
              <th style="width: 12%;">Solution</th>
              <th style="width: 8%;">Department</th>
              <th style="width: 8%;">Area</th>
              <th style="width: 7%;">Priority</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 7%;">Duration</th>
              <th style="width: 8%;">Work Type</th>
              <th style="width: 7%;">Logged Date</th>
              <th style="width: 7%;">Logged By</th>
              <th style="width: 8%;">In Charge</th>
            </tr>
            ${recentTickets.map(ticket => `
              <tr>
                <td>${ticket.ticketId}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${ticket.subject}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${ticket.solution || 'Pending'}</td>
                <td>${ticket.department}</td>
                <td>${ticket.area}</td>
                <td>${getPriorityDisplay(ticket.priority)}</td>
                <td>${getStatusDisplay(ticket.status)}</td>
                <td>${getDurationDisplay(ticket)}</td>
                <td>${getWorkTypeDisplay(ticket)}</td>
                <td>${format(new Date(ticket.loggedDateTime), 'MMM dd, yyyy')}</td>
                <td>${ticket.loggedBy}</td>
                <td>${ticket.inCharge}</td>
              </tr>
            `).join('')}
          </table>
        </div>

        <!-- Section 9: Complete Tickets List -->
        <div class="section">
          <div class="section-title">Section 9: Complete Tickets List</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 7%;">Ticket ID</th>
              <th style="width: 12%;">Subject/Problem</th>
              <th style="width: 12%;">Solution</th>
              <th style="width: 8%;">Department</th>
              <th style="width: 8%;">Area</th>
              <th style="width: 7%;">Priority</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 7%;">Duration</th>
              <th style="width: 8%;">Work Type</th>
              <th style="width: 7%;">Logged Date</th>
              <th style="width: 8%;">Logged By</th>
              <th style="width: 8%;">In Charge</th>
            </tr>
            ${allTickets.map(ticket => `
              <tr>
                <td>${ticket.ticketId}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${ticket.subject}</td>
                <td style="max-width: 200px; word-wrap: break-word; white-space: normal;">${ticket.solution || 'Pending'}</td>
                <td>${ticket.department}</td>
                <td>${ticket.area}</td>
                <td>${getPriorityDisplay(ticket.priority)}</td>
                <td>${getStatusDisplay(ticket.status)}</td>
                <td>${getDurationDisplay(ticket)}</td>
                <td>${getWorkTypeDisplay(ticket)}</td>
                <td>${format(new Date(ticket.loggedDateTime), 'MMM dd, yyyy')}</td>
                <td>${ticket.loggedBy}</td>
                <td>${ticket.inCharge}</td>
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

  const handleGenerateReport = () => {
    const reportHTML = generateReportHTML()
        openPrintWindow(reportHTML)

  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Generate Tickets Report
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Summary */}
          <div className="bg-gray-50 rounded-lg p-4">
            <h3 className="font-semibold text-lg mb-3">Report Summary</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600">Total Tickets:</span>
                <span className="font-medium ml-2">{allTickets.length}</span>
              </div>
              <div>
                <span className="text-gray-600">Open Tickets:</span>
                <span className="font-medium ml-2">{allTickets.filter(t => t.status === 'open').length}</span>
              </div>
              <div>
                <span className="text-gray-600">Completed:</span>
                <span className="font-medium ml-2">{allTickets.filter(t => t.status === 'completed').length}</span>
              </div>
              <div>
                <span className="text-gray-600">Verified:</span>
                <span className="font-medium ml-2">{allTickets.filter(t => t.status === 'verified').length}</span>
              </div>
            </div>
          </div>

          {/* Report Actions */}
          <div className="flex gap-3">
            <Button
              onClick={handleGenerateReport}
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Generate Report
            </Button>
            <Button
              variant="outline"
              onClick={onClose}
            >
              Cancel
            </Button>
          </div>

          {/* Report Preview Info */}
          <div className="bg-teal-50 border border-teal-200 rounded-lg p-4">
            <h4 className="font-semibold text-teal-900 mb-2">Report Includes:</h4>
            <ul className="text-sm text-teal-800 space-y-1">
              <li>• Summary statistics and key metrics</li>
              <li>• Priority and status distribution analysis</li>
              <li>• Department-wise ticket breakdown</li>
              <li>• Report type analysis</li>
              <li>• Recent tickets overview</li>
              <li>• Complete tickets list with details</li>
              <li>• Average resolution time analysis</li>
              <li>• Professional formatting for printing/PDF</li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
