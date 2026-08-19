"use client"

import React, { useState, useEffect } from 'react'
import { Button } from "@/components/ui/button"
import { Download, Package, Activity } from 'lucide-react'
import type { AssetDetail } from "@/types/asset"
import type { ActivityLogEntry } from "@/types/activity-log"
import { activityLogApi } from "@/lib/activity-log-api"
import { fetchAllPages } from "@/lib/fetch-all-pages"
import { calculateActivityDowntime, formatActivityDowntime, calculateUptimePercentage } from '@/lib/activity-downtime-utils'
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate, formatDateTime as fmtDateTime } from "@/lib/date-utils"

interface AssetIndividualReportProps {
  asset: AssetDetail
  onClose: () => void
}

export function AssetIndividualReport({ asset, onClose }: AssetIndividualReportProps) {
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([])
  const [loadingLogs, setLoadingLogs] = useState(true)
  const [logError, setLogError] = useState<string | null>(null)

  // Fetch activity logs when component mounts
  useEffect(() => {
    const fetchActivityLogs = async () => {
      try {
        setLoadingLogs(true)
        setLogError(null)
        // The report needs every log for this asset; the endpoint caps page size.
        const logs = await fetchAllPages<any>(async (page, limit) => {
          const response = await activityLogApi.getAll({ assetId: asset.id, page, limit })
          if (!response.success || !response.data) {
            throw new Error(response.error || 'Failed to fetch activity logs')
          }
          return {
            items: response.data.logs || [],
            totalPages: response.data.pagination?.totalPages ?? 1,
          }
        })

        setActivityLogs(logs)
      } catch (error) {
        setLogError(error instanceof Error ? error.message : 'Unknown error')
        console.error('❌ [Asset Report] - Error fetching activity logs:', error)
      } finally {
        setLoadingLogs(false)
      }
    }

    fetchActivityLogs()
  }, [asset.id])

  const handleExportReport = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())
    const currentTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
    
    // Calculate downtime metrics from activity logs
    const downtimeMetrics = calculateActivityDowntime(activityLogs)
    const uptimePercentage = calculateUptimePercentage(downtimeMetrics.totalDowntimeMinutes, downtimeMetrics.periodDays)
    
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Asset Individual Report - ${asset.assetName}</title>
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
          
          .header h2 {
            font-size: 18px;
            color: #000;
            margin-bottom: 8px;
            text-transform: uppercase;
            font-weight: normal;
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
          <h1>ASSET INDIVIDUAL REPORT</h1>
          <h2>${asset.assetName}</h2>
          <p class="date">Generated on ${currentDate} at ${currentTime}</p>
        </div>
        
        <!-- Section 1: Asset Overview & Basic Information -->
        <div class="section">
          <div class="section-title">Section 1: Asset Overview & Basic Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Asset Name</th>
              <td style="width: 30%;">${asset.assetName}</td>
              <th style="width: 20%;">Serial Number</th>
              <td style="width: 30%;">${asset.serialNo || 'N/A'}</td>
            </tr>
            <tr>
              <th>Status</th>
              <td style="text-transform: uppercase; font-weight: bold;">${asset.statusText || 'Unknown'}</td>
              <th>Department</th>
              <td>${asset.department || 'N/A'}</td>
            </tr>
            <tr>
              <th>RFID</th>
              <td>${asset.rfid || 'N/A'}</td>
              <th>Product Name</th>
              <td>${asset.productName || 'N/A'}</td>
            </tr>
            <tr>
              <th>Category</th>
              <td>${asset.categoryName || asset.category || 'N/A'}</td>
              <th>Asset Class</th>
              <td>${asset.assetClass || 'N/A'}</td>
            </tr>
            <tr>
              <th>Manufacturer</th>
              <td>${asset.manufacturer || 'N/A'}</td>
              <th>Construction Year</th>
              <td>${asset.constructionYear || 'N/A'}</td>
            </tr>
            <tr>
              <th>Location</th>
              <td>${asset.location || 'N/A'}</td>
              <th>Size</th>
              <td>${asset.size || 'N/A'}</td>
            </tr>
            <tr>
              <th>Condition</th>
              <td style="text-transform: capitalize;">${asset.condition || 'Unknown'}</td>
              <th>Asset Type</th>
              <td>${asset.assetType || 'N/A'}</td>
            </tr>
            <tr>
              <th>Out of Order</th>
              <td>${asset.outOfOrder || 'No'}</td>
              <th>Is Active</th>
              <td>${asset.isActive || 'Yes'}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 2: Financial Information -->
        <div class="section">
          <div class="section-title">Section 2: Financial Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Cost Price</th>
              <td style="width: 30%;">S$${(asset.costPrice || 0).toFixed(2)}</td>
              <th style="width: 20%;">Purchase Price</th>
              <td style="width: 30%;">S$${(asset.purchasePrice || 0).toFixed(2)}</td>
            </tr>
            <tr>
              <th>Sales Price</th>
              <td>S$${(asset.salesPrice || 0).toFixed(2)}</td>
              <th>Expected Life Span</th>
              <td>${asset.expectedLifeSpan || 'N/A'} years</td>
            </tr>
            <tr>
              <th>UOM</th>
              <td>${asset.uom || 'N/A'}</td>
              <th>Production Hours Daily</th>
              <td>${asset.productionHoursDaily || 0} hours</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 3: Dates & Warranty Information -->
        <div class="section">
          <div class="section-title">Section 3: Dates & Warranty Information</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Purchase Date</th>
              <td style="width: 30%;">${asset.purchaseDate || 'N/A'}</td>
              <th style="width: 20%;">Commissioning Date</th>
              <td style="width: 30%;">${asset.commissioningDate || 'N/A'}</td>
            </tr>
            <tr>
              <th>Warranty Start</th>
              <td>${asset.warrantyStart || 'N/A'}</td>
              <th>End of Warranty</th>
              <td>${asset.endOfWarranty || 'N/A'}</td>
            </tr>
            <tr>
              <th>Allocated To</th>
              <td>${asset.allocated || 'N/A'}</td>
              <th>Allocated On</th>
              <td>${asset.allocatedOn || 'N/A'}</td>
            </tr>
          </table>
        </div>

        <!-- Section 4: Downtime Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Downtime Analysis (${downtimeMetrics.periodDays} days)</div>
          <table class="info-table">
            <tr>
              <th style="width: 20%;">Total Downtime</th>
              <td style="width: 30%;">${formatActivityDowntime(downtimeMetrics.totalDowntimeMinutes)}</td>
              <th style="width: 20%;">Uptime Percentage</th>
              <td style="width: 30%;">${uptimePercentage.toFixed(1)}%</td>
            </tr>
            <tr>
              <th>Planned Downtime</th>
              <td>${formatActivityDowntime(downtimeMetrics.plannedDowntimeMinutes)}</td>
              <th>Downtime Events</th>
              <td>${downtimeMetrics.downtimeEvents}</td>
            </tr>
            <tr>
              <th>Unplanned Downtime</th>
              <td>${formatActivityDowntime(downtimeMetrics.unplannedDowntimeMinutes)}</td>
              <th>Average Event Duration</th>
              <td>${formatActivityDowntime(downtimeMetrics.averageDowntimeMinutes)}</td>
            </tr>
          </table>
          
          ${Object.keys(downtimeMetrics.downtimeByType).length > 0 ? `
          <div style="font-weight: bold; font-size: 12px; margin-bottom: 5px; margin-top: 15px;">Downtime by Type</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 30%;">Downtime Type</th>
              <th style="width: 25%;">Duration</th>
              <th style="width: 20%;">Events</th>
              <th style="width: 25%;">Average Duration</th>
            </tr>
            ${Object.entries(downtimeMetrics.downtimeByType).map(([type, data]) => `
              <tr>
                <td style="text-transform: capitalize;">${type}</td>
                <td>${formatActivityDowntime(data.minutes)}</td>
                <td>${data.count}</td>
                <td>${formatActivityDowntime(data.minutes / data.count)}</td>
              </tr>
            `).join('')}
          </table>
          ` : '<p style="font-size: 12px; margin-top: 5px;">No downtime events recorded in this period.</p>'}
        </div>
        
        <!-- Section 5: Parts Bill of Materials -->
        ${asset.partsBOM && asset.partsBOM.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 5: Parts Bill of Materials (${asset.partsBOM.length} Parts)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Part Name</th>
              <th style="width: 20%;">Part Number</th>
              <th style="width: 10%;">Quantity</th>
              <th style="width: 15%;">Unit Price</th>
              <th style="width: 15%;">Total Cost</th>
              <th style="width: 15%;">Supplier</th>
            </tr>
            ${asset.partsBOM.map(part => `
              <tr>
                <td>${part.partName || 'N/A'}</td>
                <td>${part.partNumber || 'N/A'}</td>
                <td>${part.quantity || 0}</td>
                <td>S$${(part.unitPrice || 0).toFixed(2)}</td>
                <td>S$${((part.quantity || 0) * (part.unitPrice || 0)).toFixed(2)}</td>
                <td>${part.supplier || 'N/A'}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section 6: Associated Personnel -->
        ${asset.personnel && asset.personnel.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 6: Associated Personnel</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 40%;">Name</th>
              <th style="width: 30%;">Role</th>
              <th style="width: 30%;">Contact</th>
            </tr>
            ${asset.personnel.map((person: any) => `
              <tr>
                <td>${person.name || 'N/A'}</td>
                <td>${person.role || 'N/A'}</td>
                <td>${person.contact || 'N/A'}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section 7: Files & Documentation -->
        ${((asset.files && asset.files.length > 0) || (asset.links && asset.links.length > 0)) ? `
        <div class="section">
          <div class="section-title">Section 7: Files & Documentation</div>
          ${(() => {
            const allFiles = asset.files || []
            const parsedFiles = allFiles.map(file => {
              try {
                return typeof file === 'string' ? JSON.parse(file) : file
              } catch {
                return file
              }
            })
            const regularFiles = parsedFiles.filter(file => !file.url && !file.isLink)
            const links = [...parsedFiles.filter(file => file.url || file.isLink), ...(asset.links || [])]
            
            let html = ''
            
            if (regularFiles && regularFiles.length > 0) {
              html += `
                <div style="font-weight: bold; font-size: 12px; margin-bottom: 5px;">Attached Files</div>
                <table class="checkbox-table" style="margin-bottom: 15px;">
                  <tr>
                    <th style="width: 50%;">File Name</th>
                    <th style="width: 30%;">Type</th>
                    <th style="width: 20%;">Size</th>
                  </tr>
                  ${regularFiles.map(file => `
                    <tr>
                      <td>${file.name || 'N/A'}</td>
                      <td>${file.type || file.category || 'N/A'}</td>
                      <td>${file.size || 'N/A'}</td>
                    </tr>
                  `).join('')}
                </table>
              `
            }
            
            if (links && links.length > 0) {
              html += `
                <div style="font-weight: bold; font-size: 12px; margin-bottom: 5px;">External Links</div>
                <table class="checkbox-table">
                  <tr>
                    <th style="width: 40%;">Link Name</th>
                    <th style="width: 20%;">Type</th>
                    <th style="width: 40%;">URL</th>
                  </tr>
                  ${links.map(link => `
                    <tr>
                      <td>${link.name || 'N/A'}</td>
                      <td>${link.type || 'N/A'}</td>
                      <td style="font-size: 10px; font-family: monospace;">
                        ${link.url ? (link.url.length > 80 ? link.url.substring(0, 80) + '...' : link.url) : 'N/A'}
                      </td>
                    </tr>
                  `).join('')}
                </table>
              `
            }
            
            return html
          })()}
        </div>
        ` : ''}
        
        <!-- Section 8: Description -->
        ${asset.description ? `
        <div class="section">
          <div class="section-title">Section 8: Description</div>
          <div style="font-size: 12px; white-space: pre-wrap; padding: 10px; border: 1px solid #000;">
            ${asset.description}
          </div>
        </div>
        ` : ''}
        
        <!-- Section 9: Activity Log -->
        ${activityLogs.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 9: Activity Log (${activityLogs.length} Activities)</div>
          
          <table class="info-table" style="margin-bottom: 15px;">
            <tr>
              <th style="width: 20%;">Total Activities</th>
              <td style="width: 30%;">${activityLogs.length}</td>
              <th style="width: 20%;">Recent Activity</th>
              <td style="width: 30%;">${activityLogs.length > 0 ? fmtDate(new Date(activityLogs[0].createdAt)) : 'None'}</td>
            </tr>
            <tr>
              <th>Most Common Module</th>
              <td colspan="3">${(() => {
                const moduleCounts: Record<string, number> = activityLogs.reduce((acc, log) => {
                  acc[log.module] = (acc[log.module] || 0) + 1
                  return acc
                }, {} as Record<string, number>)
                const topModule = Object.entries(moduleCounts).sort((a, b) => (b[1] as number) - (a[1] as number))[0]
                return topModule ? topModule[0].replace('_', ' ').toUpperCase() + ' (' + topModule[1] + ')' : 'None'
              })()}</td>
            </tr>
          </table>

          <table class="checkbox-table">
            <tr>
              <th style="width: 12%;">Date</th>
              <th style="width: 8%;">Module</th>
              <th style="width: 7%;">Action</th>
              <th style="width: 13%;">Activity</th>
              <th style="width: 12%;">Problem</th>
              <th style="width: 12%;">Solution</th>
              <th style="width: 10%;">Downtime</th>
              <th style="width: 7%;">Priority</th>
              <th style="width: 7%;">Status</th>
              <th style="width: 12%;">Created By</th>
            </tr>
            ${activityLogs.map(log => {
              const formattedDate = fmtDateTime(new Date(log.createdAt))
              
              return `
                <tr>
                  <td style="font-size: 10px;">${formattedDate}</td>
                  <td style="text-transform: uppercase;">${log.module.replace('_', ' ')}</td>
                  <td style="text-transform: capitalize;">${log.action}</td>
                  <td>
                    <div style="font-weight: bold; margin-bottom: 2px;">${log.title}</div>
                    ${log.description ? `<div>${log.description}</div>` : ''}
                  </td>
                  <td>
                    ${(log.module === 'daily_log_activity' || log.module === 'tickets' || log.module === 'maintenance' || log.module === 'safety_inspection') ? (
                      (log.problem || log.title || log.metadata?.natureOfProblem) ? (log.problem || log.title || log.metadata?.natureOfProblem) : 'N/A'
                    ) : '-'}
                  </td>
                  <td>
                    ${(log.module === 'daily_log_activity' || log.module === 'tickets' || log.module === 'maintenance' || log.module === 'safety_inspection') ? (
                      (log.solution || log.metadata?.commentsOrSolution || log.metadata?.notes) ? (log.solution || log.metadata?.commentsOrSolution || log.metadata?.notes) : 'N/A'
                    ) : '-'}
                  </td>
                  <td>
                    ${(log.metadata?.downtime !== undefined && log.metadata?.downtime !== null) || (log.metadata?.duration !== undefined && log.metadata?.duration !== null) ? (
                      `<div style="font-weight: bold;">${Math.floor((log.metadata.downtime || log.metadata.duration || 0) / 60)}h ${(log.metadata.downtime || log.metadata.duration || 0) % 60}m</div>` +
                      ((log.metadata.downtimeType || log.metadata.durationType) ? `<div style="text-transform: capitalize;">(${log.metadata.downtimeType || log.metadata.durationType})</div>` : '')
                    ) : '-'}
                  </td>
                  <td style="text-transform: capitalize;">${log.priority}</td>
                  <td style="text-transform: capitalize;">${log.status.replace('_', ' ')}</td>
                  <td>${log.createdByName || 'System'}</td>
                </tr>
              `
            }).join('')}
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

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mt-20">
        <div className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-4">
            <Package className="h-6 w-6 text-teal-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Asset Individual Report
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            Generate a comprehensive report for <strong>{asset.assetName}</strong> that opens in a new window with print functionality.
          </p>
          
          {/* Activity Log Status */}
          <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 mb-4">
            <div className="flex items-center gap-2 text-sm justify-center">
              <Activity className="h-4 w-4 text-teal-600" />
              {loadingLogs ? (
                <span className="text-teal-700">Loading activity logs...</span>
              ) : logError ? (
                <span className="text-red-600">⚠️ Activity logs unavailable: {logError}</span>
              ) : (
                <span className="text-green-700">✅ {activityLogs.length} activity logs included</span>
              )}
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            <Button 
              onClick={handleExportReport}
              disabled={loadingLogs}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50"
            >
              <Download className="h-4 w-4 mr-2" />
              {loadingLogs ? 'Loading...' : 'Generate Report'}
            </Button>
            <Button 
              onClick={onClose}
              variant="outline"
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
