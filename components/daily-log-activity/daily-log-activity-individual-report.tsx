import React from 'react'
import type { DailyLogActivity } from "@/types/daily-log-activity"
import { formatDowntime, getDowntimeBadgeClasses, getDowntimeTypeBadgeClasses, getDowntimeTypeLabel } from '@/lib/downtime-utils'
import { formatDate, formatDateTime } from "@/lib/date-utils"
import { openPrintWindow, formatNumberedList } from "@/lib/report-shell"

interface GenerateIndividualReportProps {
  activity: DailyLogActivity
}

export function generateIndividualReport({ activity }: GenerateIndividualReportProps) {
  const generateReportHTML = () => {
    const statusColors = {
      'open': 'bg-red-100 text-red-800 border-red-200',
      'in-progress': 'bg-yellow-100 text-yellow-800 border-yellow-200',
      'completed': 'bg-blue-100 text-blue-800 border-blue-200',
      'pending_verification': 'bg-orange-100 text-orange-800 border-orange-200',
      'verified': 'bg-green-100 text-green-800 border-green-200',
      'resolved': 'bg-green-100 text-green-800 border-green-200',
    }

    const priorityColors = {
      'low': 'bg-gray-100 text-gray-800 border-gray-200',
      'medium': 'bg-blue-100 text-blue-800 border-blue-200',
      'high': 'bg-orange-100 text-orange-800 border-orange-200',
      'critical': 'bg-red-100 text-red-800 border-red-200',
    }

    // Helper functions for plain text display (no badges)
    const getStatusDisplay = (status: string) => {
      return status.replace('_', ' ').replace('-', ' ')
    }

    const getPriorityDisplay = (priority: string) => {
      return priority.charAt(0).toUpperCase() + priority.slice(1)
    }

    const formatAttendees = () => {
      if (Array.isArray(activity.attendedByName)) {
        return activity.attendedByName.join(', ')
      }
      return activity.attendedByName || 'N/A'
    }

    const formatImages = () => {
      if (!activity.images || activity.images.length === 0) {
        return '<p style="font-size: 12px; color: #000;">No images attached</p>'
      }

      return `
        <table class="checkbox-table">
          <tr>
            <th style="width: 10%;">#</th>
            <th style="width: 90%;">Image URL</th>
          </tr>
          ${activity.images.map((imageUrl, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><a href="${imageUrl}" target="_blank" style="color: #000; text-decoration: underline;">${imageUrl}</a></td>
            </tr>
          `).join('')}
        </table>
        <p style="margin-top: 10px; font-size: 12px; color: #000;">Total: ${activity.images.length} image${activity.images.length > 1 ? 's' : ''}</p>
      `
    }

    const currentDate = formatDateTime(new Date())

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Daily Log Activity Report - ${activity.assetName}</title>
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
          <h1>DAILY LOG ACTIVITY INDIVIDUAL REPORT</h1>
          <p class="date">Generated on ${currentDate}</p>
        </div>

        <!-- Section 1: Activity Information -->
        <div class="section">
          <div class="section-title">Section 1: Activity Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Asset</strong></td>
              <td>${activity.assetName}</td>
            </tr>
            <tr>
              <td><strong>Area</strong></td>
              <td>${activity.area || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Date</strong></td>
              <td>${formatDate(new Date(activity.date))}</td>
            </tr>
            <tr>
              <td><strong>Start Time</strong></td>
              <td>${activity.startTime}</td>
            </tr>
            <tr>
              <td><strong>End Time</strong></td>
              <td>${activity.endTime || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Status</strong></td>
              <td>${getStatusDisplay(activity.status)}</td>
            </tr>
            <tr>
              <td><strong>Priority</strong></td>
              <td>${getPriorityDisplay(activity.priority)}</td>
            </tr>
            <tr>
              <td><strong>Department</strong></td>
              <td>${activity.departmentName}</td>
            </tr>
            <tr>
              <td><strong>Downtime</strong></td>
              <td>${activity.downtime ? formatDowntime(activity.downtime) : 'N/A'}</td>
            </tr>
            ${activity.downtimeType ? `
            <tr>
              <td><strong>Downtime Type</strong></td>
              <td>${getDowntimeTypeLabel(activity.downtimeType)}</td>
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
              <td><strong>Nature of Problem</strong></td>
              <td>
                <div class="content-text">${formatNumberedList(activity.natureOfProblem) || 'N/A'}</div>
              </td>
            </tr>
            <tr>
              <td><strong>Comments & Solution</strong></td>
              <td>
                <div class="content-text">${formatNumberedList(activity.commentsOrSolution) || 'N/A'}</div>
              </td>
            </tr>
          </table>
        </div>

        <!-- Section 3: Personnel & Verification -->
        <div class="section">
          <div class="section-title">Section 3: Personnel & Verification</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Created By</strong></td>
              <td>${activity.createdByName || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Attended By</strong></td>
              <td>${formatAttendees()}</td>
            </tr>
            ${activity.adminVerifiedByName ? `
            <tr>
              <td><strong>Verified By</strong></td>
              <td>${activity.adminVerifiedByName}</td>
            </tr>
            ` : ''}
            ${activity.adminVerifiedAt ? `
            <tr>
              <td><strong>Verified At</strong></td>
              <td>${formatDateTime(new Date(activity.adminVerifiedAt))}</td>
            </tr>
            ` : ''}
          </table>
        </div>

        <!-- Section 4: Activity Images -->
        <div class="section">
          <div class="section-title">Section 4: Activity Images</div>
          ${formatImages()}
        </div>

        <!-- Section 5: Activity Statistics -->
        <div class="section">
          <div class="section-title">Section 5: Activity Statistics</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Hours of Downtime</strong></td>
              <td>${activity.downtime ? Math.floor(activity.downtime / 60) : 0}</td>
            </tr>
            <tr>
              <td><strong>Minutes of Downtime</strong></td>
              <td>${activity.downtime ? activity.downtime % 60 : 0}</td>
            </tr>
            <tr>
              <td><strong>Personnel Involved</strong></td>
              <td>${Array.isArray(activity.attendedByName) ? activity.attendedByName.length : 1}</td>
            </tr>
            <tr>
              <td><strong>Images Attached</strong></td>
              <td>${activity.images ? activity.images.length : 0}</td>
            </tr>
          </table>
        </div>

        <!-- Section 6: Activity History -->
        <div class="section">
          <div class="section-title">Section 6: Activity History</div>
          <table class="info-table">
            <tr>
              <th style="width: 30%;">Field</th>
              <th style="width: 70%;">Value</th>
            </tr>
            <tr>
              <td><strong>Created At</strong></td>
              <td>${formatDateTime(new Date(activity.createdAt))}</td>
            </tr>
            <tr>
              <td><strong>Last Updated</strong></td>
              <td>${formatDateTime(new Date(activity.updatedAt))}</td>
            </tr>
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
  
  // Open in new window
    openPrintWindow(reportHTML)

}
