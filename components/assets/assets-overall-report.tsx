"use client"

import React from 'react'
import { Button } from "@/components/ui/button"
import { Download, FileText } from 'lucide-react'
import type { Asset } from "@/types/asset"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface AssetsOverallReportProps {
  assets: Asset[]
  isOpen: boolean
  onClose: () => void
}

export function AssetsOverallReport({ assets, isOpen, onClose }: AssetsOverallReportProps) {
  if (!isOpen) return null;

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

    // Calculate summary statistics
    const totalAssets = assets.length
    const maintenanceAssets = assets.filter(asset => asset.status === "maintenance")
    const outOfServiceAssets = assets.filter(asset => asset.status === "out-of-service")
    const operationalAssets = assets.filter(asset => asset.status === "operational")
    const totalValue = assets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0)

    // Group by category
    const assetsByCategory = assets.reduce((acc, asset) => {
      const type = asset.type || 'Unknown'
      if (!acc[type]) {
        acc[type] = []
      }
      acc[type].push(asset)
      return acc
    }, {} as Record<string, Asset[]>)

    // Group by department
    const assetsByDepartment = assets.reduce((acc, asset) => {
      const department = asset.department || 'Unknown'
      if (!acc[department]) {
        acc[department] = []
      }
      acc[department].push(asset)
      return acc
    }, {} as Record<string, Asset[]>)

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Assets Comprehensive Report</title>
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
          <h1>ASSETS COMPREHENSIVE REPORT</h1>
          <p class="date">Generated on ${currentDate} at ${currentTime}</p>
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
              <td><strong>Total Assets</strong></td>
              <td>${totalAssets}</td>
            </tr>
            <tr>
              <td><strong>Operational Assets</strong></td>
              <td>${operationalAssets.length}</td>
            </tr>
            <tr>
              <td><strong>Maintenance Assets</strong></td>
              <td>${maintenanceAssets.length}</td>
            </tr>
            <tr>
              <td><strong>Out of Service Assets</strong></td>
              <td>${outOfServiceAssets.length}</td>
            </tr>
            <tr>
              <td><strong>Total Value</strong></td>
              <td>S$${totalValue.toLocaleString()}</td>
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
              <th style="width: 25%;">Value</th>
            </tr>
            <tr>
              <td>Total Assets</td>
              <td>${totalAssets}</td>
              <td>100%</td>
              <td>S$${totalValue.toLocaleString()}</td>
            </tr>
            <tr>
              <td>Operational</td>
              <td>${operationalAssets.length}</td>
              <td>${totalAssets > 0 ? ((operationalAssets.length / totalAssets) * 100).toFixed(1) : 0}%</td>
              <td>S$${operationalAssets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0).toLocaleString()}</td>
            </tr>
            <tr>
              <td>Under Maintenance</td>
              <td>${maintenanceAssets.length}</td>
              <td>${totalAssets > 0 ? ((maintenanceAssets.length / totalAssets) * 100).toFixed(1) : 0}%</td>
              <td>S$${maintenanceAssets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0).toLocaleString()}</td>
            </tr>
            <tr>
              <td>Out of Service</td>
              <td>${outOfServiceAssets.length}</td>
              <td>${totalAssets > 0 ? ((outOfServiceAssets.length / totalAssets) * 100).toFixed(1) : 0}%</td>
              <td>S$${outOfServiceAssets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0).toLocaleString()}</td>
            </tr>
          </table>
        </div>
        
        <!-- Section 3: Category Analysis -->
        <div class="section">
          <div class="section-title">Section 3: Category Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Category</th>
              <th style="width: 15%;">Total Assets</th>
              <th style="width: 20%;">Total Value</th>
              <th style="width: 15%;">Maintenance</th>
              <th style="width: 15%;">Out of Service</th>
              <th style="width: 15%;">Health %</th>
            </tr>
            ${Object.entries(assetsByCategory).map(([category, categoryAssets]) => {
              const categoryMaintenance = categoryAssets.filter(asset => asset.status === "maintenance").length
              const categoryOutOfService = categoryAssets.filter(asset => asset.status === "out-of-service").length
              const categoryValue = categoryAssets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0)
              const healthPercentage = categoryAssets.length > 0 ? (((categoryAssets.length - categoryMaintenance - categoryOutOfService) / categoryAssets.length) * 100).toFixed(1) : 0
              return `
                <tr>
                  <td>${category}</td>
                  <td>${categoryAssets.length}</td>
                  <td>S$${categoryValue.toLocaleString()}</td>
                  <td>${categoryMaintenance}</td>
                  <td>${categoryOutOfService}</td>
                  <td>${healthPercentage}%</td>
                </tr>
              `
            }).join('')}
          </table>
        </div>
        
        <!-- Section 4: Department Analysis -->
        <div class="section">
          <div class="section-title">Section 4: Department Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Department</th>
              <th style="width: 15%;">Total Assets</th>
              <th style="width: 20%;">Total Value</th>
              <th style="width: 15%;">Operational</th>
              <th style="width: 15%;">Maintenance</th>
              <th style="width: 15%;">Health %</th>
            </tr>
            ${Object.entries(assetsByDepartment).map(([department, departmentAssets]) => {
              const departmentOperational = departmentAssets.filter(asset => asset.status === "operational").length
              const departmentMaintenance = departmentAssets.filter(asset => asset.status === "maintenance").length
              const departmentValue = departmentAssets.reduce((sum, asset) => sum + (asset.purchasePrice || 0), 0)
              const healthPercentage = departmentAssets.length > 0 ? ((departmentOperational / departmentAssets.length) * 100).toFixed(1) : 0
              return `
                <tr>
                  <td>${department}</td>
                  <td>${departmentAssets.length}</td>
                  <td>S$${departmentValue.toLocaleString()}</td>
                  <td>${departmentOperational}</td>
                  <td>${departmentMaintenance}</td>
                  <td>${healthPercentage}%</td>
                </tr>
              `
            }).join('')}
          </table>
        </div>
        
        <!-- Section 5: Complete Assets Inventory -->
        <div class="section">
          <div class="section-title">Section 5: Complete Assets Inventory</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Asset Name</th>

              <th style="width: 10%;">Type</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 15%;">Location</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 10%;">Condition</th>
              <th style="width: 10%;">Value</th>
            </tr>
            ${assets.map(asset => {
              const status = asset.status || 'Unknown'
              const condition = asset.condition || 'Unknown'
              return `
                <tr>
                  <td>${asset.name || 'N/A'}</td>
                  
                  <td>${asset.type || 'N/A'}</td>
                  <td>${asset.department || 'N/A'}</td>
                  <td>${asset.location || 'N/A'}</td>
                  <td style="text-transform: capitalize;">${status.replace('-', ' ')}</td>
                  <td style="text-transform: capitalize;">${condition}</td>
                  <td>S$${(asset.purchasePrice || 0).toLocaleString()}</td>
                </tr>
              `
            }).join('')}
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
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mt-20">
        <div className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-4">
            <FileText className="h-6 w-6 text-teal-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Assets Inventory Report
          </h3>
          <p className="text-sm text-gray-600 mb-6">
            Generate a comprehensive inventory report for <strong>{assets.length} assets</strong> that opens in a new window with print functionality.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-3">
            <Button 
              onClick={handleExportReport}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Download className="h-4 w-4 mr-2" />
              Generate Report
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