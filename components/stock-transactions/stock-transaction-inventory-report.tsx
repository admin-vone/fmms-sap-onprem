"use client"

import React from 'react'
import { Button } from "@/components/ui/button"
import { Download, FileText, TrendingUp, TrendingDown } from 'lucide-react'
import type { StockTransaction } from "@/types/stock-transaction"
import { openPrintWindow } from "@/lib/report-shell"
import { formatDate as fmtDate } from "@/lib/date-utils"

interface StockTransactionInventoryReportProps {
  transactions: StockTransaction[]
  onClose: () => void
}

export function StockTransactionInventoryReport({ transactions, onClose }: StockTransactionInventoryReportProps) {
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
    const totalTransactions = transactions.length
    const receiptTransactions = transactions.filter(t => t.transactionType === 'receipt')
    const issueTransactions = transactions.filter(t => t.transactionType === 'issue')
    const transferInTransactions = transactions.filter(t => (t.transactionType as string) === 'transfer_in')
    const transferOutTransactions = transactions.filter(t => (t.transactionType as string) === 'transfer_out')
    const adjustmentTransactions = transactions.filter(t => t.transactionType === 'adjustment')
    const scrapTransactions = transactions.filter(t => t.transactionType === 'scrap')
    
    const totalReceiptValue = receiptTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0)
    const totalIssueValue = issueTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0)
    const totalInventoryValue = transactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0)
    const netInventoryChange = totalReceiptValue - totalIssueValue
    
    // Group by transaction type for analysis
    const transactionsByType = [
      { type: 'Receipt', count: receiptTransactions.length, value: totalReceiptValue, description: 'Stock received from suppliers' },
      { type: 'Issue', count: issueTransactions.length, value: totalIssueValue, description: 'Stock issued to departments/employees' },
      { type: 'Transfer In', count: transferInTransactions.length, value: transferInTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0), description: 'Stock transferred in from other locations' },
      { type: 'Transfer Out', count: transferOutTransactions.length, value: transferOutTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0), description: 'Stock transferred out to other locations' },
      { type: 'Adjustment', count: adjustmentTransactions.length, value: adjustmentTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0), description: 'Stock level adjustments' },
      { type: 'Scrap', count: scrapTransactions.length, value: scrapTransactions.reduce((sum, t) => sum + (t.totalAmount || 0), 0), description: 'Stock scrapped/disposed' }
    ].filter(item => item.count > 0)
    
    // Group by department
    const transactionsByDepartment = transactions.reduce((acc, transaction) => {
      const dept = transaction.department || 'Unknown'
      if (!acc[dept]) {
        acc[dept] = { 
          transactions: [], 
          totalValue: 0, 
          receiptCount: 0, 
          issueCount: 0,
          receiptValue: 0,
          issueValue: 0
        }
      }
      acc[dept].transactions.push(transaction)
      acc[dept].totalValue += transaction.totalAmount || 0
      
      if (transaction.transactionType === 'receipt') {
        acc[dept].receiptCount++
        acc[dept].receiptValue += transaction.totalAmount || 0
      } else if (transaction.transactionType === 'issue') {
        acc[dept].issueCount++
        acc[dept].issueValue += transaction.totalAmount || 0
      }
      
      return acc
    }, {} as Record<string, any>)
    
    const departmentStats = Object.entries(transactionsByDepartment).map(([department, data]) => ({
      department,
      totalTransactions: data.transactions.length,
      totalValue: data.totalValue,
      receiptCount: data.receiptCount,
      issueCount: data.issueCount,
      receiptValue: data.receiptValue,
      issueValue: data.issueValue,
      netValue: data.receiptValue - data.issueValue
    })).sort((a, b) => b.totalValue - a.totalValue)
    
    // Recent high-value transactions
    const highValueTransactions = transactions
      .filter(t => (t.totalAmount || 0) > 100)
      .sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0))
      .slice(0, 10)
    
    // Group by status
    const statusGroups = transactions.reduce((acc, transaction) => {
      const status = transaction.status || 'unknown'
      if (!acc[status]) {
        acc[status] = { count: 0, value: 0 }
      }
      acc[status].count++
      acc[status].value += transaction.totalAmount || 0
      return acc
    }, {} as Record<string, any>)
    
    const statusStats = Object.entries(statusGroups).map(([status, data]) => ({
      status: status.charAt(0).toUpperCase() + status.slice(1),
      count: data.count,
      value: data.value,
      percentage: ((data.count / (totalTransactions || 1)) * 100).toFixed(1)
    }))

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Stock Transaction Inventory Report</title>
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
            font-size: 16px;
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
          
          .report-footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 2px solid #000;
            text-align: center;
            font-size: 11px;
            color: #000;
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
          <h1>STOCK TRANSACTION INVENTORY REPORT</h1>
          <h2>COMPREHENSIVE INVENTORY MOVEMENT ANALYSIS</h2>
          <p class="date">Generated on ${currentDate} at ${currentTime}</p>
        </div>
        
        <div class="section">
          <div class="section-title">Section 1: Executive Summary</div>
          <table class="info-table">
            <tr>
              <th style="width: 25%;">Total Transactions</th>
              <td style="width: 25%;">${totalTransactions}</td>
              <th style="width: 25%;">Net Inventory Change</th>
              <td style="width: 25%;">S$${netInventoryChange.toFixed(2)}</td>
            </tr>
            <tr>
              <th>Total Receipt Value</th>
              <td>S$${totalReceiptValue.toFixed(2)} (${receiptTransactions.length} receipts)</td>
              <th>Total Issue Value</th>
              <td>S$${totalIssueValue.toFixed(2)} (${issueTransactions.length} issues)</td>
            </tr>
            <tr>
              <th>Active Departments</th>
              <td>${Object.keys(transactionsByDepartment).length}</td>
              <th>Average Transaction Value</th>
              <td>S$${totalTransactions > 0 ? (totalInventoryValue / totalTransactions).toFixed(2) : '0.00'}</td>
            </tr>
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Section 2: Transaction Type Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Transaction Type</th>
              <th style="width: 10%;">Count</th>
              <th style="width: 15%;">Total Value</th>
              <th style="width: 15%;">Average Value</th>
              <th style="width: 15%;">% of Total</th>
              <th style="width: 25%;">Description</th>
            </tr>
            ${transactionsByType.map(stat => `
              <tr>
                <td style="font-weight: bold; text-transform: capitalize;">${stat.type}</td>
                <td>${stat.count}</td>
                <td>S$${stat.value.toFixed(2)}</td>
                <td>S$${stat.count > 0 ? (stat.value / stat.count).toFixed(2) : '0.00'}</td>
                <td>${((stat.count / totalTransactions) * 100).toFixed(1)}%</td>
                <td>${stat.description}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Section 3: Department Performance Analysis</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 20%;">Department</th>
              <th style="width: 10%;">Total Transactions</th>
              <th style="width: 10%;">Receipts</th>
              <th style="width: 10%;">Issues</th>
              <th style="width: 12%;">Receipt Value</th>
              <th style="width: 12%;">Issue Value</th>
              <th style="width: 13%;">Net Value</th>
              <th style="width: 13%;">Total Value</th>
            </tr>
            ${departmentStats.map(stat => `
              <tr>
                <td style="font-weight: bold;">${stat.department}</td>
                <td>${stat.totalTransactions}</td>
                <td>${stat.receiptCount}</td>
                <td>${stat.issueCount}</td>
                <td>S$${stat.receiptValue.toFixed(2)}</td>
                <td>S$${stat.issueValue.toFixed(2)}</td>
                <td>S$${stat.netValue.toFixed(2)}</td>
                <td>S$${stat.totalValue.toFixed(2)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Section 4: Transaction Status Overview</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 25%;">Status</th>
              <th style="width: 25%;">Count</th>
              <th style="width: 25%;">Percentage</th>
              <th style="width: 25%;">Total Value</th>
            </tr>
            ${statusStats.map(stat => `
              <tr>
                <td style="font-weight: bold;">${stat.status}</td>
                <td>${stat.count}</td>
                <td>${stat.percentage}%</td>
                <td>S$${stat.value.toFixed(2)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        ${highValueTransactions.length > 0 ? `
        <div class="section">
          <div class="section-title">Section 5: High-Value Transactions (Top 10)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 15%;">Transaction #</th>
              <th style="width: 10%;">Date</th>
              <th style="width: 15%;">Type</th>
              <th style="width: 15%;">Department</th>
              <th style="width: 20%;">Description</th>
              <th style="width: 10%;">Status</th>
              <th style="width: 5%;">Items</th>
              <th style="width: 10%;">Total Value</th>
            </tr>
            ${highValueTransactions.map(transaction => `
              <tr>
                <td>${transaction.transactionNumber}</td>
                <td>${fmtDate(new Date(transaction.transactionDate))}</td>
                <td style="text-transform: capitalize;">${transaction.transactionType.replace('_', ' ')}</td>
                <td>${transaction.department}</td>
                <td>${transaction.description.length > 50 ? transaction.description.substring(0, 50) + '...' : transaction.description}</td>
                <td style="text-transform: capitalize;">${transaction.status}</td>
                <td>${transaction.totalItems || transaction.items?.length || 0}</td>
                <td>S$${(transaction.totalAmount || 0).toFixed(2)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        ` : ''}
        
        <div class="section">
          <div class="section-title">Section 6: Complete Transaction History (${transactions.length} Transactions)</div>
          <table class="checkbox-table">
            <tr>
              <th style="width: 12%;">Transaction #</th>
              <th style="width: 8%;">Date</th>
              <th style="width: 10%;">Type</th>
              <th style="width: 10%;">Department</th>
              <th style="width: 8%;">Status</th>
              <th style="width: 7%;">Priority</th>
              <th style="width: 15%;">Description</th>
              <th style="width: 10%;">Source</th>
              <th style="width: 10%;">Destination</th>
              <th style="width: 10%;">Total Value</th>
            </tr>
            ${transactions.map(transaction => `
              <tr>
                <td style="font-family: monospace;">${transaction.transactionNumber}</td>
                <td>${fmtDate(new Date(transaction.transactionDate))}</td>
                <td style="text-transform: capitalize; font-weight: bold;">${transaction.transactionType.replace('_', ' ')}</td>
                <td>${transaction.department}</td>
                <td style="text-transform: capitalize;">${transaction.status}</td>
                <td style="text-transform: capitalize;">${transaction.priority}</td>
                <td>${transaction.description.length > 40 ? transaction.description.substring(0, 40) + '...' : transaction.description}</td>
                <td>${transaction.sourceLocation || 'N/A'}</td>
                <td>${transaction.destinationLocation || 'N/A'}</td>
                <td>S$${(transaction.totalAmount || 0).toFixed(2)}</td>
              </tr>
            `).join('')}
          </table>
        </div>
        
        <div class="report-footer">
          <p>This report contains ${transactions.length} transactions across ${Object.keys(transactionsByDepartment).length} departments</p>
          <p>Total inventory movement value: S$${totalInventoryValue.toFixed(2)} | Net inventory change: S$${netInventoryChange.toFixed(2)}</p>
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
            Stock Transaction Inventory Report
          </h3>
          <p className="text-sm text-gray-600 mb-6">
            Generate a comprehensive inventory movement report for <strong>{transactions.length} transactions</strong> that opens in a new window with print functionality.
          </p>
          
          <div className="mb-4 p-3 border border-gray-200 rounded-lg text-left bg-gray-50">
            <h4 className="font-medium text-gray-900 mb-2">Report includes:</h4>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>• Executive summary with key metrics</li>
              <li>• Transaction type analysis</li>
              <li>• Department performance breakdown</li>
              <li>• High-value transaction highlights</li>
              <li>• Complete transaction history</li>
              <li>• Status and priority analysis</li>
            </ul>
          </div>
          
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
