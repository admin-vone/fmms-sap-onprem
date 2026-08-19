import { escapeHtml, orNA } from '@/lib/report-shell';
import { formatDate } from '@/lib/date-utils';
import { buildEmployeeReportCharts } from './employee-print-charts';
import type { ChartTheme } from './print-charts';
import type { EmployeeAnalyticsData } from '@/lib/domain/employee-analytics';
import type { EmployeeDetail, WorkHistoryEntry } from '@/types/employee';
import type {
  EmployeeReportOptions,
  EmployeeReportSectionKey,
} from '@/components/employees/employee-report-builder-dialog';

/**
 * The employee performance report document.
 *
 * The stylesheet below is CARRIED OVER UNCHANGED from the component that used to build this string.
 * `STATE.md` P8 records that the print-CSS variants are deliberately NOT consolidated — they are not
 * byte-identical and folding them changes what TYJ actually prints — so this file keeps this
 * report's own rules and does not reach for a shared stylesheet. The only addition is the `@page`
 * rule, which exists because the builder now offers a page orientation and nothing else can express
 * it.
 *
 * Every interpolated value goes through `orNA`/`escapeHtml` from `lib/report-shell`. The window this
 * lands in inherits the app's origin, and a report is assembled from record text any user can type;
 * `sanitizeReportHtml` is the guarantee, this is the defence in depth at the data boundary.
 */

interface BuildArgs {
  employee: EmployeeDetail;
  analytics: EmployeeAnalyticsData;
  workHistory: WorkHistoryEntry[];
  options: EmployeeReportOptions;
}

const has = (sections: EmployeeReportSectionKey[], key: EmployeeReportSectionKey): boolean =>
  sections.includes(key);

/** A metric that was never measured prints as a phrase, never as a zero. */
const measured = (value: number | null, suffix = ''): string =>
  value === null ? 'Not recorded' : `${value}${suffix}`;

function styles(orientation: 'portrait' | 'landscape'): string {
  return `
            @page { size: A4 ${orientation}; margin: 12mm; }
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.4; color: #000; background: #fff; padding: 20px; max-width: 1200px; margin: 0 auto; }
            .report-container { width: 100%; max-width: none; margin: 0; padding: 20px; }
            .header { text-align: center; margin-bottom: 30px; padding-bottom: 15px; border-bottom: 2px solid #000; }
            .header h1 { font-size: 24px; color: #000; margin-bottom: 8px; text-transform: uppercase; font-weight: bold; }
            .header p { font-size: 14px; color: #000; margin-bottom: 5px; }
            .header .generated-info { font-size: 12px; color: #000; }

            .section { margin-bottom: 20px; page-break-inside: avoid; }
            .section-title { font-size: 16px; font-weight: bold; color: #000; margin-bottom: 10px; padding-bottom: 5px; border-bottom: 1px solid #000; text-transform: uppercase; }

            .info-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
            .info-table th, .info-table td { padding: 8px 12px; text-align: left; border: 1px solid #000; font-size: 12px; }
            .info-table th { background: #f0f0f0; font-weight: bold; text-transform: uppercase; }
            .info-table td { background: #fff; }

            .checkbox-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            .checkbox-table th, .checkbox-table td { padding: 6px 8px; text-align: left; border: 1px solid #000; font-size: 11px; }
            .checkbox-table th { background: #f0f0f0; font-weight: bold; text-transform: uppercase; }
            .checkbox-table td { background: #fff; }

            .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #000; text-align: center; color: #000; font-size: 11px; }

            .chart-container { text-align: center; margin: 20px 0; border: 1px solid #000; padding: 10px; page-break-inside: avoid; }
            .chart-container svg { max-width: 100%; height: auto; }

            .print-controls { position: fixed; top: 20px; right: 20px; z-index: 1000; display: flex; gap: 8px; }
            .print-controls button { font-family: inherit; font-size: 11px; font-weight: bold; padding: 8px 16px; border: 1px solid #000; border-radius: 4px; cursor: pointer; }
            .print-controls .primary { background: #000; color: #fff; }
            .print-controls .secondary { background: #fff; color: #000; }

            @media print {
              .report-container { max-width: none; margin: 0; padding: 10px; }
              body { padding: 0; }
              .header h1 { font-size: 20px; }
              .print-controls { display: none; }
            }
  `;
}

export function buildEmployeePerformanceReportHtml({
  employee,
  analytics,
  workHistory,
  options,
}: BuildArgs): string {
  const generatedOn = formatDate(new Date());
  const { sections, theme } = options;
  const { metrics } = analytics;

  // Rendered up front rather than lazily: a section prints whether or not the user has that tab
  // open, which is the whole reason these are strings and not DOM captures.
  const charts = has(sections, 'charts')
    ? buildEmployeeReportCharts(analytics, theme as ChartTheme)
    : null;

  const profile = has(sections, 'profile')
    ? `
            <div class="section">
              <div class="section-title">Employee overview</div>
              <table class="info-table">
                <tr><th style="width: 30%;">Field</th><th style="width: 70%;">Value</th></tr>
                <tr><td><strong>Name</strong></td><td>${orNA(employee.name)}</td></tr>
                <tr><td><strong>Role</strong></td><td>${orNA(employee.role)}</td></tr>
                <tr><td><strong>Department</strong></td><td>${orNA(employee.department)}</td></tr>
                <tr><td><strong>Status</strong></td><td>${orNA(employee.status)}</td></tr>
                <tr><td><strong>Email</strong></td><td>${orNA(employee.email)}</td></tr>
                <tr><td><strong>Phone</strong></td><td>${orNA(employee.phone)}</td></tr>
                <tr><td><strong>Joined</strong></td><td>${employee.joinDate ? escapeHtml(formatDate(employee.joinDate)) : 'N/A'}</td></tr>
                <tr><td><strong>Work shift</strong></td><td>${orNA(employee.workShift || 'Day')}</td></tr>
              </table>
            </div>`
    : '';

  const metricsSection = has(sections, 'metrics')
    ? `
            <div class="section">
              <div class="section-title">Performance metrics</div>
              <table class="info-table">
                <tr><th style="width: 40%;">Metric</th><th style="width: 60%;">Value</th></tr>
                <tr><td><strong>Work items</strong></td><td>${metrics.totalActivities}</td></tr>
                <tr><td><strong>Completed</strong></td><td>${metrics.tasksCompleted}</td></tr>
                <tr><td><strong>Completion rate</strong></td><td>${measured(metrics.completionRate, '%')}</td></tr>
                <tr><td><strong>Average duration</strong></td><td>${measured(metrics.avgDurationHours, 'h')}${
                  metrics.durationSamples > 0
                    ? ` <span style="font-size:10px;">(from ${metrics.durationSamples} timed record${metrics.durationSamples === 1 ? '' : 's'})</span>`
                    : ''
                }</td></tr>
                <tr><td><strong>Busiest period</strong></td><td>${
                  metrics.busiest ? `${orNA(metrics.busiest.label)} (${metrics.busiest.count})` : 'N/A'
                }</td></tr>
                <tr><td><strong>Main work stream</strong></td><td>${
                  metrics.primaryTaskType
                    ? `${orNA(metrics.primaryTaskType.label)} (${metrics.primaryTaskType.count})`
                    : 'N/A'
                }</td></tr>
              </table>
              <p style="font-size:10px; margin-top:6px;">
                Completion rate is the share of this period's work marked completed, resolved or closed.
                It is not a measure of speed or quality.
              </p>
            </div>`
    : '';

  const breakdown = has(sections, 'breakdown')
    ? `
            <div class="section">
              <div class="section-title">Work breakdown by stream</div>
              <table class="checkbox-table">
                <tr>
                  <th style="width: 40%;">Work stream</th>
                  <th style="width: 20%;">Items</th>
                  <th style="width: 20%;">Share</th>
                  <th style="width: 20%;">Completion</th>
                </tr>
                ${analytics.typeProfile
                  .map((row) => {
                    const slice = analytics.taskMix.find((entry) => entry.type === row.type);
                    return `
                  <tr>
                    <td>${orNA(row.label)}</td>
                    <td>${row.count}</td>
                    <td>${slice ? `${slice.share}%` : '0%'}</td>
                    <td>${row.count > 0 ? `${row.rate}%` : 'N/A'}</td>
                  </tr>`;
                  })
                  .join('')}
              </table>
            </div>`
    : '';

  const chartsSection = charts
    ? `
            <div class="section">
              <div class="section-title">Visual trends</div>
              <div class="chart-container">${charts.activity}</div>
              <div class="chart-container">${charts.completion}</div>
              <div class="chart-container">${charts.mix}</div>
              <div class="chart-container">${charts.profile}</div>
            </div>`
    : '';

  const historySection = has(sections, 'workHistory')
    ? `
            <div class="section">
              <div class="section-title">Work history</div>
              ${
                workHistory.length === 0
                  ? `<p style="font-size:12px;">No work recorded in this period.</p>`
                  : `<table class="checkbox-table">
                <tr>
                  <th style="width: 14%;">Type</th>
                  <th style="width: 34%;">Title</th>
                  <th style="width: 18%;">Asset</th>
                  <th style="width: 12%;">Status</th>
                  <th style="width: 14%;">Date</th>
                  <th style="width: 8%;">Hours</th>
                </tr>
                ${workHistory
                  .slice(0, 25)
                  .map(
                    (item) => `
                  <tr>
                    <td style="text-transform: capitalize;">${orNA(String(item.type).replace('-', ' '))}</td>
                    <td>${orNA(item.title)}</td>
                    <td>${orNA(item.assetName)}</td>
                    <td>${orNA(item.status)}</td>
                    <td>${escapeHtml(formatDate(item.completedDate || item.date))}</td>
                    <td>${typeof item.duration === 'number' ? item.duration : 'N/A'}</td>
                  </tr>`,
                  )
                  .join('')}
              </table>
              ${workHistory.length > 25 ? `<p style="font-size:10px; margin-top:6px;">Showing the 25 most recent of ${workHistory.length} items in this period.</p>` : ''}`
              }
            </div>`
    : '';

  const assetsSection = has(sections, 'assets')
    ? `
            <div class="section">
              <div class="section-title">Asset workload</div>
              ${
                analytics.assetWorkload.length === 0
                  ? `<p style="font-size:12px;">No work in this period was linked to an asset.</p>`
                  : `${charts ? `<div class="chart-container">${charts.assets}</div>` : ''}
              <table class="checkbox-table">
                <tr>
                  <th style="width: 32%;">Asset</th>
                  <th style="width: 14%;">Total</th>
                  <th style="width: 13%;">Tickets</th>
                  <th style="width: 14%;">Maintenance</th>
                  <th style="width: 13%;">Daily logs</th>
                  <th style="width: 14%;">Inspections</th>
                </tr>
                ${analytics.assetWorkload
                  .slice(0, 15)
                  .map(
                    (asset) => `
                  <tr>
                    <td>${orNA(asset.assetName)}</td>
                    <td>${asset.count}</td>
                    <td>${asset.types.ticket}</td>
                    <td>${asset.types.maintenance}</td>
                    <td>${asset.types['daily-log']}</td>
                    <td>${asset.types['safety-inspection']}</td>
                  </tr>`,
                  )
                  .join('')}
              </table>`
              }
            </div>`
    : '';

  // The two handlers are matched EXACTLY by `sanitizeReportHtml`, which rewrites them to inert data
  // attributes and re-binds them from trusted code. Changing the spelling silently loses the buttons.
  return `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Employee Performance Report - ${orNA(employee.name)}</title>
          <style>${styles(options.orientation)}</style>
        </head>
        <body>
          <div class="print-controls">
            <button class="primary" onclick="window.print()">Print / Save as PDF</button>
            <button class="secondary" onclick="window.close()">Close</button>
          </div>
          <div class="report-container">
            <div class="header">
              <h1>Employee Performance Report</h1>
              <p>${orNA(employee.name)} &middot; ${orNA(employee.role)} &middot; ${orNA(employee.department)}</p>
              <div class="generated-info">${orNA(analytics.period.label)} &middot; generated ${escapeHtml(generatedOn)}</div>
            </div>
            ${profile}
            ${metricsSection}
            ${breakdown}
            ${chartsSection}
            ${historySection}
            ${assetsSection}
            <div class="footer">
              <p>FMMS 360 &middot; Employee Performance Management</p>
              <p>Covers ${orNA(analytics.period.label)}. Figures are derived from work recorded in that period only.</p>
            </div>
          </div>
        </body>
      </html>
  `;
}
