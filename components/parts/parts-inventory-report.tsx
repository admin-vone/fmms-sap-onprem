"use client"

import React from 'react'
import { Button } from "@/components/ui/button"
import { Download, Package, FileText } from 'lucide-react'
import type { Part } from "@/types/part"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface PartsInventoryReportProps {
  parts: Part[]
  showVendorColumns: boolean
  onClose: () => void
}

export function PartsInventoryReport({ parts, showVendorColumns, onClose }: PartsInventoryReportProps) {
  const handleExportReport = () => {
    // Generate the report HTML
    const reportHTML = generateReportHTML()
    
    // Open in new window
        openPrintWindow(reportHTML)

  }

  const generateReportHTML = () => {
    const currentDate = fmtDate(new Date())

    // Calculate summary statistics
    const totalParts = parts.length
    const lowStockParts = parts.filter(part => part.quantity <= part.minStockLevel)
    const totalInventoryValue = parts.reduce((sum, part) => sum + (part.quantity * part.unitPrice), 0)
    const averageUnitPrice = totalParts > 0 ? parts.reduce((sum, part) => sum + part.unitPrice, 0) / totalParts : 0

    // Group by category
    const partsByCategory = parts.reduce((acc, part) => {
      if (!acc[part.category]) {
        acc[part.category] = []
      }
      acc[part.category].push(part)
      return acc
    }, {} as Record<string, Part[]>)

    // Group by department
    const partsByDepartment = parts.reduce((acc, part) => {
      if (!acc[part.department]) {
        acc[part.department] = []
      }
      acc[part.department].push(part)
      return acc
    }, {} as Record<string, Part[]>)

    // Category analysis
    const categoryStats = Object.entries(partsByCategory).map(([category, categoryParts]) => ({
      category,
      totalParts: categoryParts.length,
      totalValue: categoryParts.reduce((sum, part) => sum + (part.quantity * part.unitPrice), 0),
      lowStockCount: categoryParts.filter(part => part.quantity <= part.minStockLevel).length,
      avgUnitPrice: categoryParts.reduce((sum, part) => sum + part.unitPrice, 0) / categoryParts.length
    })).sort((a, b) => b.totalValue - a.totalValue)

    // Department analysis
    const departmentStats = Object.entries(partsByDepartment).map(([department, deptParts]) => ({
      department,
      totalParts: deptParts.length,
      totalValue: deptParts.reduce((sum, part) => sum + (part.quantity * part.unitPrice), 0),
      lowStockCount: deptParts.filter(part => part.quantity <= part.minStockLevel).length
    })).sort((a, b) => b.totalValue - a.totalValue)

    // Helper function for stock status display (plain text)
    const getStockStatusDisplay = (part: Part) => {
      return part.quantity <= part.minStockLevel ? 'Low Stock' : 'In Stock'
    }

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Parts Inventory Report</title>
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
          <h1>PARTS INVENTORY COMPREHENSIVE REPORT</h1>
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
              <td><strong>Total Parts</strong></td>
              <td>${totalParts}</td>
            </tr>
            <tr>
              <td><strong>Low Stock Parts</strong></td>
              <td>${lowStockParts.length}</td>
            </tr>
            <tr>
              <td><strong>Total Inventory Value</strong></td>
              <td>S$${totalInventoryValue.toFixed(2)}</td>
            </tr>
            <tr>
              <td><strong>Average Unit Price</strong></td>
              <td>S$${averageUnitPrice.toFixed(2)}</td>
            </tr>
            <tr>
              <td><strong>Total Categories</strong></td>
              <td>${Object.keys(partsByCategory).length}</td>
            </tr>
            <tr>
              <td><strong>Total Departments</strong></td>
              <td>${Object.keys(partsByDepartment).length}</td>
            </tr>
          </table>
        </div>
        
        ${lowStockParts.length > 0 ? `
        <!-- Section 2: Critical Stock Issues -->
        <div class="section">
          <div class="section-title">Section 2: Critical Stock Issues (${lowStockParts.length} Parts)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 12%;">Part Number</th>
              <th style="width: 18%;">Name</th>
              <th style="width: 12%;">Department</th>
              <th style="width: 10%;">Current Stock</th>
              <th style="width: 10%;">Min Level</th>
              <th style="width: 10%;">Shortage</th>
              <th style="width: 18%;">Supplier</th>
              <th style="width: 12%;">Location / Exact Location</th>
            </tr>
            ${lowStockParts.map(part => `
              <tr>
                <td>${part.partNumber}</td>
                <td>${part.name}</td>
                <td>${part.department}</td>
                <td>${part.quantity}</td>
                <td>${part.minStockLevel}</td>
                <td>${part.minStockLevel - part.quantity > 0 ? part.minStockLevel - part.quantity : 0}</td>
                <td>${part.supplier}</td>
                <td>
                  <div>${part.location || 'N/A'}</div>
                  <div style="font-size: 9px; color: #666; margin-top: 2px;">${part.place || '-'}</div>
                </td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <!-- Section ${lowStockParts.length > 0 ? '3' : '2'}: Category Analysis -->
        <div class="section">
          <div class="section-title">Section ${lowStockParts.length > 0 ? '3' : '2'}: Category Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Category</th>
              <th style="width: 15%;">Total Parts</th>
              <th style="width: 20%;">Total Value</th>
              <th style="width: 15%;">Low Stock Count</th>
              <th style="width: 15%;">Avg Unit Price</th>
              <th style="width: 10%;">Details</th>
            </tr>
            ${categoryStats.map(stat => `
              <tr>
                <td>${stat.category}</td>
                <td>${stat.totalParts}</td>
                <td>S$${stat.totalValue.toFixed(2)}</td>
                <td>${stat.lowStockCount}</td>
                <td>S$${stat.avgUnitPrice.toFixed(2)}</td>
                <td>-</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <!-- Section ${lowStockParts.length > 0 ? '4' : '3'}: Department Analysis -->
        <div class="section">
          <div class="section-title">Section ${lowStockParts.length > 0 ? '4' : '3'}: Department Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Department</th>
              <th style="width: 15%;">Total Parts</th>
              <th style="width: 20%;">Total Value</th>
              <th style="width: 15%;">Low Stock Count</th>
              <th style="width: 15%;">Stock Health %</th>
              <th style="width: 10%;">Details</th>
            </tr>
            ${departmentStats.map(stat => {
              const healthPercentage = ((stat.totalParts - stat.lowStockCount) / stat.totalParts * 100)
              return `
                <tr>
                  <td>${stat.department}</td>
                  <td>${stat.totalParts}</td>
                  <td>S$${stat.totalValue.toFixed(2)}</td>
                  <td>${stat.lowStockCount}</td>
                  <td>${healthPercentage.toFixed(1)}%</td>
                  <td>-</td>
                </tr>
              `
            }).join('')}
          </table>
        </div>
        
        <!-- Section ${lowStockParts.length > 0 ? '5' : '4'}: Complete Parts Inventory -->
        <div class="section">
          <div class="section-title">Section ${lowStockParts.length > 0 ? '5' : '4'}: Complete Parts Inventory (${parts.length} Parts)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 8%;">Part Number</th>
              <th style="width: 12%;">Name</th>
              <th style="width: 8%;">SKU</th>
              <th style="width: 8%;">Material Code</th>
              <th style="width: 8%;">Category</th>
              <th style="width: 8%;">Department</th>
              <th style="width: 6%;">Current Stock</th>
              <th style="width: 6%;">Min Level</th>
              <th style="width: 8%;">Unit Price</th>
              ${showVendorColumns ? '<th style="width: 8%;">Total Value</th>' : ''}
              <th style="width: 8%;">Status</th>
              ${showVendorColumns ? '<th style="width: 8%;">Supplier</th>' : ''}
              ${showVendorColumns ? '<th style="width: 6%;">PO Number</th>' : ''}
              ${showVendorColumns ? '<th style="width: 8%;">Vendor Name</th>' : ''}
              ${showVendorColumns ? '<th style="width: 8%;">Vendor Contact</th>' : ''}
              <th style="width: 10%;">Location / Exact Location</th>
            </tr>
            ${parts.map(part => `
              <tr>
                <td>${part.partNumber}</td>
                <td>${part.name}</td>
                <td>${part.sku}</td>
                <td>${part.materialCode}</td>
                <td>${part.category}</td>
                <td>${part.department}</td>
                <td>${part.quantity}</td>
                <td>${part.minStockLevel}</td>
                <td>S$${part.unitPrice.toFixed(2)}</td>
                ${showVendorColumns ? `
                <td>S$${(part.quantity * part.unitPrice).toFixed(2)}</td>
                ` : ''}
                <td>${getStockStatusDisplay(part)}</td>
                ${showVendorColumns ? `<td>${part.supplier}</td>` : ''}
                ${showVendorColumns ? `<td>${part.purchaseOrderNumber || 'N/A'}</td>` : ''}
                ${showVendorColumns ? `<td>${part.vendorName || 'N/A'}</td>` : ''}
                ${showVendorColumns ? `<td>${part.vendorContact || 'N/A'}</td>` : ''}
                <td>
                  <div>${part.location || 'N/A'}</div>
                  <div style="font-size: 9px; color: #666; margin-top: 2px;">${part.place || '-'}</div>
                </td>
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
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
        <div className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-4">
            <FileText className="h-6 w-6 text-teal-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Parts Inventory Report
          </h3>
          <p className="text-sm text-gray-600 mb-6">
            Generate a comprehensive inventory report for <strong>{parts.length} parts</strong> that opens in a new window with print functionality.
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
