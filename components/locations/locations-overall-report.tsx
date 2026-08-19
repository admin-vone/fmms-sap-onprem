"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { FileText, Download, Printer, Loader2 } from "lucide-react"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface Location {
  id?: string
  _id?: string
  name: string
  code: string
  type: string
  description: string
  department: string
  parentLocation: string
  assetCount: number
  address: string
  status: 'active' | 'inactive'
  createdAt: string
  updatedAt: string
}

interface LocationsOverallReportProps {
  locations: Location[]
  isOpen: boolean
  onClose: () => void
}

export function LocationsOverallReport({ locations, isOpen, onClose }: LocationsOverallReportProps) {
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)

  // Calculate statistics
  const totalLocations = locations.length
  const activeLocations = locations.filter(loc => loc.status === 'active').length
  const inactiveLocations = locations.filter(loc => loc.status === 'inactive').length
  const totalAssets = locations.reduce((sum, loc) => sum + (loc.assetCount || 0), 0)
  const averageAssetsPerLocation = totalLocations > 0 ? Math.round(totalAssets / totalLocations * 100) / 100 : 0

  // Department analysis
  const departmentStats = locations.reduce((acc, loc) => {
    if (!acc[loc.department]) {
      acc[loc.department] = {
        count: 0,
        assets: 0,
        active: 0,
        inactive: 0
      }
    }
    acc[loc.department].count++
    acc[loc.department].assets += loc.assetCount || 0
    if (loc.status === 'active') {
      acc[loc.department].active++
    } else {
      acc[loc.department].inactive++
    }
    return acc
  }, {} as Record<string, { count: number; assets: number; active: number; inactive: number }>)

  // Type analysis
  const typeStats = locations.reduce((acc, loc) => {
    if (!acc[loc.type]) {
      acc[loc.type] = {
        count: 0,
        assets: 0
      }
    }
    acc[loc.type].count++
    acc[loc.type].assets += loc.assetCount || 0
    return acc
  }, {} as Record<string, { count: number; assets: number }>)

  // Top locations by asset count
  const topLocationsByAssets = [...locations]
    .sort((a, b) => (b.assetCount || 0) - (a.assetCount || 0))
    .slice(0, 10)

  // Locations with no assets
  const locationsWithNoAssets = locations.filter(loc => (loc.assetCount || 0) === 0)

  // Recent locations (created in last 30 days)
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const recentLocations = locations
    .filter(loc => new Date(loc.createdAt) >= thirtyDaysAgo)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10)

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "default"
      case "inactive": return "secondary"
      default: return "outline"
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "active": return "Active"
      case "inactive": return "Inactive"
      default: return status
    }
  }

  const handleGenerateReport = () => {
    setIsGeneratingReport(true)
    
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

    
    setIsGeneratingReport(false)
  }

  const generateReportHTML = () => {
    const currentDate = new Date()
    const currentDateStr = fmtDate(currentDate)
    const currentTimeStr = currentDate.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Locations Comprehensive Report</title>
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
          <h1>LOCATIONS COMPREHENSIVE REPORTS</h1>
          <p class="date">Generated on ${currentDateStr} at ${currentTimeStr}</p>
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
              <td><strong>Total Locations</strong></td>
              <td>${totalLocations}</td>
            </tr>
            <tr>
              <td><strong>Active Locations</strong></td>
              <td>${activeLocations}</td>
            </tr>
            <tr>
              <td><strong>Inactive Locations</strong></td>
              <td>${inactiveLocations}</td>
            </tr>
            <tr>
              <td><strong>Total Assets Across Locations</strong></td>
              <td>${totalAssets}</td>
            </tr>
            <tr>
              <td><strong>Average Assets / Location</strong></td>
              <td>${averageAssetsPerLocation}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 2: Executive Summary -->
        <div class="section">
          <div class="section-title">Section 2: Executive Summary</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Metric</th>
              <th style="width: 25%;">Count</th>
              <th style="width: 25%;">Percentage</th>
              <th style="width: 25%;">Total Assets</th>
            </tr>
            <tr>
              <td>Total Locations</td>
              <td>${totalLocations}</td>
              <td>100%</td>
              <td>${totalAssets}</td>
            </tr>
            <tr>
              <td>Active Locations</td>
              <td>${activeLocations}</td>
              <td>${totalLocations > 0 ? ((activeLocations / totalLocations) * 100).toFixed(1) : 0}%</td>
              <td>${locations.filter(loc => loc.status === 'active').reduce((sum, loc) => sum + (loc.assetCount || 0), 0)}</td>
            </tr>
            <tr>
              <td>Inactive Locations</td>
              <td>${inactiveLocations}</td>
              <td>${totalLocations > 0 ? ((inactiveLocations / totalLocations) * 100).toFixed(1) : 0}%</td>
              <td>${locations.filter(loc => loc.status === 'inactive').reduce((sum, loc) => sum + (loc.assetCount || 0), 0)}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 3: Department Analysis -->
        <div class="section">
          <div class="section-title">Section 3: Department Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Department</th>
              <th style="width: 15%;">Total Locations</th>
              <th style="width: 15%;">Active</th>
              <th style="width: 15%;">Inactive</th>
              <th style="width: 15%;">Total Assets</th>
              <th style="width: 15%;">Avg Assets / Location</th>
            </tr>
            ${Object.entries(departmentStats).map(([department, stats]) => `
              <tr>
                <td>${department}</td>
                <td>${stats.count}</td>
                <td>${stats.active}</td>
                <td>${stats.inactive}</td>
                <td>${stats.assets}</td>
                <td>${stats.count > 0 ? (stats.assets / stats.count).toFixed(1) : 0}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 4: Location Type Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Location Type Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Type</th>
              <th style="width: 15%;">Count</th>
              <th style="width: 20%;">Percentage</th>
              <th style="width: 20%;">Total Assets</th>
              <th style="width: 20%;">Avg Assets / Type</th>
            </tr>
            ${Object.entries(typeStats).map(([type, stats]) => `
              <tr>
                <td>${type}</td>
                <td>${stats.count}</td>
                <td>${totalLocations > 0 ? ((stats.count / totalLocations) * 100).toFixed(1) : 0}%</td>
                <td>${stats.assets}</td>
                <td>${stats.count > 0 ? (stats.assets / stats.count).toFixed(1) : 0}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section 5: Top Locations by Asset Count -->
        <div class="section">
          <div class="section-title">Section 5: Top Locations by Asset Count</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 5%;">Rank</th>
              <th style="width: 20%;">Location Name</th>
              <th style="width: 15%;">Code</th>
              <th style="width: 15%;">Type</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 15%;">Asset Count</th>
              <th style="width: 15%;">Status</th>
            </tr>
            ${topLocationsByAssets.map((location, index) => `
              <tr>
                <td>${index + 1}</td>
                <td>${location.name}</td>
                <td>${location.code}</td>
                <td>${location.type}</td>
                <td>${location.department}</td>
                <td>${location.assetCount || 0}</td>
                <td>${getStatusLabel(location.status)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        ${locationsWithNoAssets.length > 0 ? `
        <!-- Section 6: Locations with No Assets -->
        <div class="section">
          <div class="section-title">Section 6: Locations with No Assets</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Location Name</th>
              <th style="width: 15%;">Code</th>
              <th style="width: 15%;">Type</th>
              <th style="width: 20%;">Department</th>
              <th style="width: 15%;">Status</th>
              <th style="width: 15%;">Created Date</th>
            </tr>
            ${locationsWithNoAssets.map(location => `
              <tr>
                <td>${location.name}</td>
                <td>${location.code}</td>
                <td>${location.type}</td>
                <td>${location.department}</td>
                <td>${getStatusLabel(location.status)}</td>
                <td>${fmtDate(new Date(location.createdAt))}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        ${recentLocations.length > 0 ? `
        <!-- Section 7: Recent Locations (Last 30 Days) -->
        <div class="section">
          <div class="section-title">Section 7: Recent Locations (Last 30 Days)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Location Name</th>
              <th style="width: 15%;">Code</th>
              <th style="width: 15%;">Type</th>
              <th style="width: 20%;">Department</th>
              <th style="width: 15%;">Asset Count</th>
              <th style="width: 15%;">Created Date</th>
            </tr>
            ${recentLocations.map(location => `
              <tr>
                <td>${location.name}</td>
                <td>${location.code}</td>
                <td>${location.type}</td>
                <td>${location.department}</td>
                <td>${location.assetCount || 0}</td>
                <td>${fmtDate(new Date(location.createdAt))}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section 8: Complete Locations Inventory -->
        <div class="section">
          <div class="section-title">Section 8: Complete Locations Inventory</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Location Name</th>
              <th style="width: 10%;">Code</th>
              <th style="width: 10%;">Type</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 15%;">Parent Location</th>
              <th style="width: 8%;">Assets</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 10%;">Address</th>
              <th style="width: 9%;">Created Date</th>
            </tr>
            ${locations.map(location => `
              <tr>
                <td>${location.name}</td>
                <td>${location.code}</td>
                <td>${location.type}</td>
                <td>${location.department}</td>
                <td>${location.parentLocation || 'None'}</td>
                <td>${location.assetCount || 0}</td>
                <td>${getStatusLabel(location.status)}</td>
                <td>${location.address || 'N/A'}</td>
                <td>${fmtDate(new Date(location.createdAt))}</td>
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Locations Report
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          {/* Report Summary */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-teal-50 p-4 rounded-lg">
              <h3 className="font-semibold text-teal-900">Total Locations</h3>
              <p className="text-2xl font-bold text-teal-600">{totalLocations}</p>
            </div>
            <div className="bg-green-50 p-4 rounded-lg">
              <h3 className="font-semibold text-green-900">Active Locations</h3>
              <p className="text-2xl font-bold text-green-600">{activeLocations}</p>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg">
              <h3 className="font-semibold text-purple-900">Total Assets</h3>
              <p className="text-2xl font-bold text-purple-600">{totalAssets}</p>
            </div>
            <div className="bg-orange-50 p-4 rounded-lg">
              <h3 className="font-semibold text-orange-900">Avg Assets/Location</h3>
              <p className="text-2xl font-bold text-orange-600">{averageAssetsPerLocation}</p>
            </div>
          </div>

          {/* Department Breakdown */}
          <div>
            <h3 className="font-semibold mb-3">Department Breakdown</h3>
            <div className="space-y-2">
              {Object.entries(departmentStats).slice(0, 5).map(([department, stats]) => (
                <div key={department} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                  <span className="font-medium">{department}</span>
                  <div className="flex gap-4 text-sm text-gray-600">
                    <span>{stats.count} locations</span>
                    <span>{stats.assets} assets</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            <Button 
              onClick={handleGenerateReport}
              disabled={isGeneratingReport}
              className="flex-1"
            >
              {isGeneratingReport ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <FileText className="mr-2 h-4 w-4" />
                  Generate Report
                </>
              )}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
