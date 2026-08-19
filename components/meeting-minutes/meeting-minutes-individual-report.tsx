"use client"

import { format } from 'date-fns'
import { formatDate, formatDateTime } from "@/lib/date-utils"
import type { MeetingMinutes } from '@/types/meeting-minutes'
import { openPrintWindow } from "@/lib/report-shell"

interface GenerateIndividualMeetingMinutesReportProps {
  meetingMinutes: MeetingMinutes
}

export function generateIndividualMeetingMinutesReport({ meetingMinutes }: GenerateIndividualMeetingMinutesReportProps) {
  const generateReportHTML = () => {
    // Calculate action items summary
    const completed = meetingMinutes.actionItems.filter(item => item.status === 'completed').length
    const total = meetingMinutes.actionItems.length
    const actionItemsSummary = total === 0 ? 'No action items' : `${completed}/${total} completed`

    // Format meeting date and time
    const meetingDate = formatDate(new Date(meetingMinutes.meetingDateTime), 'EEE, MMM dd, yyyy')
    const meetingTime = format(new Date(meetingMinutes.meetingDateTime), 'h:mm a')
    const createdDate = formatDateTime(new Date(meetingMinutes.createdAt))
    const updatedDate = formatDateTime(new Date(meetingMinutes.updatedAt))

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Meeting Minutes Report - ${meetingMinutes.title}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Times New Roman', Times, serif; color: #000; background: #fff; padding: 20px; max-width: 1000px; margin: 0 auto; line-height: 1.4; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .header h1 { font-size: 20px; text-transform: uppercase; margin-bottom: 5px; font-weight: bold; }
          .header p { font-size: 12px; }
          .section-title { font-size: 14px; font-weight: bold; text-transform: uppercase; margin-bottom: 10px; margin-top: 20px; border-bottom: 1px solid #000; padding-bottom: 3px; }
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .info-table th, .info-table td { border: 1px solid #000; padding: 6px 8px; text-align: left; font-size: 11px; }
          .info-table th { background-color: #f0f0f0; font-weight: bold; text-transform: uppercase; width: 20%; }
          .info-table td { width: 30%; }
          .data-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 11px; }
          .data-table th, .data-table td { border: 1px solid #000; padding: 6px; text-align: left; }
          .data-table th { background-color: #f0f0f0; font-weight: bold; text-transform: uppercase; border-bottom: 2px solid #000; }
          .footer { margin-top: 30px; text-align: center; font-size: 10px; border-top: 1px solid #000; padding-top: 10px; }
          .controls { position: fixed; top: 20px; right: 20px; z-index: 1000; display: flex; gap: 10px; }
          .btn { padding: 8px 16px; border: 1px solid #000; background: #fff; color: #000; font-size: 12px; cursor: pointer; }
          .btn-primary { background: #000; color: #fff; }
          .text-content { white-space: pre-wrap; font-size: 11px; border: 1px solid #000; padding: 10px; margin-bottom: 15px; }
          @media print { .controls { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="controls">
          <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
          <button class="btn" onclick="window.close()">✕ Close</button>
        </div>
        
        <div class="header">
          <h1>MEETING MINUTES REPORT</h1>
          <p><strong>SUBJECT:</strong> <span style="text-transform: uppercase;">${meetingMinutes.title}</span></p>
          <p><strong>DEPARTMENT:</strong> ${meetingMinutes.department} | <strong>STATUS:</strong> ${meetingMinutes.status.toUpperCase()}</p>
        </div>

        <div class="section-title">1. MEETING DETAILS</div>
        <table class="info-table">
          <tr>
            <th>Date</th>
            <td style="font-weight: bold;">${meetingDate}</td>
            <th>Created By</th>
            <td>${meetingMinutes.createdByName}</td>
          </tr>
          <tr>
            <th>Time</th>
            <td>${meetingTime}</td>
            <th>Duration</th>
            <td>${meetingMinutes.duration ? meetingMinutes.duration + ' minutes' : 'N/A'}</td>
          </tr>
          <tr>
            <th>Location</th>
            <td>${meetingMinutes.location || 'N/A'}</td>
            <th>Meeting ID</th>
            <td>${meetingMinutes.id}</td>
          </tr>
          <tr>
            <th>Attendees (${meetingMinutes.attendees.length})</th>
            <td colspan="3">${meetingMinutes.attendees.join(', ') || 'None listed'}</td>
          </tr>
          ${meetingMinutes.tags.length > 0 ? `
          <tr>
            <th>Tags</th>
            <td colspan="3">${meetingMinutes.tags.join(', ')}</td>
          </tr>
          ` : ''}
        </table>

        <div class="section-title">2. PURPOSE</div>
        <div class="text-content">${meetingMinutes.purpose}</div>

        <div class="section-title">3. MINUTES / DISCUSSION</div>
        <div class="text-content">${meetingMinutes.minutes}</div>

        <div class="section-title">4. ACTION ITEMS (${actionItemsSummary})</div>
        ${meetingMinutes.actionItems.length === 0 ? `
        <div class="text-content" style="text-align: center; font-style: italic;">No action items assigned for this meeting</div>
        ` : `
        <table class="data-table">
          <thead>
            <tr>
              <th>Description</th>
              <th>Assigned To</th>
              <th>Due Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${meetingMinutes.actionItems.map(item => `
              <tr>
                <td>${item.description}</td>
                <td>${item.assignedTo}</td>
                <td>${format(new Date(item.dueDate), 'MMM dd, yyyy')}</td>
                <td style="text-transform: uppercase; font-weight: bold;">${item.status.replace('-', ' ')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        `}

        ${meetingMinutes.attachments && meetingMinutes.attachments.length > 0 ? `
        <div class="section-title">5. ATTACHMENTS (${meetingMinutes.attachments.length})</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Filename</th>
              <th>Uploaded Date</th>
              <th>Link</th>
            </tr>
          </thead>
          <tbody>
            ${meetingMinutes.attachments.map(attachment => `
              <tr>
                <td>${attachment.filename}</td>
                <td>${format(new Date(attachment.uploadedAt), 'MMM dd, yyyy')}</td>
                <td><a href="${attachment.url}" target="_blank" style="color: #000;">Download Attachment</a></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ` : ''}

        <div class="section-title">${(meetingMinutes.attachments && meetingMinutes.attachments.length > 0) ? '6.' : '5.'} AUDIT TRAIL</div>
        <table class="info-table">
          <tr>
            <th>Created At</th>
            <td>${createdDate}</td>
            <th>Last Updated</th>
            <td>${updatedDate}</td>
          </tr>
        </table>

        <div class="footer">
          <p>Meeting Minutes Management System | Report generated on ${formatDateTime(new Date())}</p>
        </div>
      </body>
      </html>
    `
  }

  // Generate and open the report
  const reportHTML = generateReportHTML()
    openPrintWindow(reportHTML)

}
