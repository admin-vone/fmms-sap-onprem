import { escapeHtml } from '@/lib/report-shell';
import {
  renderBarChart,
  renderLineChart,
  renderAreaChart,
  renderPieChart,
  type ChartTheme,
} from '@/lib/reports/print-charts';
import {
  renderGauge,
  renderProportionBar,
  renderRadar,
  renderThresholdBar,
  renderTreemap,
  renderHeatmap,
  renderHorizontalBar,
} from '@/lib/reports/print-charts-advanced';
import { conditionColor, statusColor } from '@/lib/reports/palette';

/**
 * The printable Reports document.
 *
 * WHAT CHANGED AND WHY. This file used to render every series as a TABLE, with a header note saying
 * charts were impossible here — because the only chart path available scraped a mounted Recharts SVG
 * out of the live page, which cannot work for a section the user is not currently looking at. It also
 * deliberately excluded three datasets that were hardcoded constants on the Reports page rather than
 * API data, so the document would not put invented figures in front of a client.
 *
 * Both problems are now closed at the source: `lib/reports/print-charts.ts` builds SVG from data with
 * no DOM, and all three of those datasets are served by queries that already existed
 * (`charts.maintenanceTypes`, `inventory.distribution`, `parts.byCategory`) — the page was simply not
 * reading them. Charts and tables are both available, and the user chooses.
 *
 * The rule that has NOT changed: nothing is printed that is not in `reportData`. If a series is
 * empty, the chart says so.
 */

export type ReportSectionKey = 'overview' | 'assets' | 'maintenance' | 'inventory' | 'parts' | 'transactions';

export const REPORT_SECTIONS: Array<{ key: ReportSectionKey; label: string; description: string }> = [
  { key: 'overview', label: 'Overview', description: 'Headline costs, completion and availability' },
  { key: 'assets', label: 'Assets', description: 'Condition, uptime by category and critical assets' },
  { key: 'maintenance', label: 'Maintenance', description: 'MTTR, MTBF, reliability and upcoming work' },
  { key: 'inventory', label: 'Inventory', description: 'Stock value, distribution and low-stock items' },
  { key: 'parts', label: 'Parts', description: 'Parts by category, value and critical parts' },
  { key: 'transactions', label: 'Stock Transactions', description: 'Volume, value and recent movements' },
];

export interface ReportsExportInput {
  reportData: any;
  /** Sections to print, in the order given. */
  sections?: ReportSectionKey[];
  theme?: ChartTheme;
  orientation?: 'portrait' | 'landscape';
  includeCharts?: boolean;
  includeTables?: boolean;
  includeStats?: boolean;
  /** Human period, e.g. "1 Mar – 1 Aug 2026". Falls back to the period the API reported. */
  periodLabel?: string;
  generatedBy?: string;
  /** The department the data is scoped to — a printed page must state its own scope. */
  department?: string;
  title?: string;
  /** Back-compat with the single-tab print buttons on each tab. */
  only?: ReportSectionKey;
  timeRange?: string;
}

/* ────────────────────────── value formatting ────────────────────────── */

const cell = (v: unknown) =>
  v === null || v === undefined || String(v).trim() === '' ? 'N/A' : escapeHtml(v);

const num = (v: unknown, suffix = '') =>
  typeof v === 'number' && Number.isFinite(v) ? `${escapeHtml(v.toLocaleString())}${suffix}` : 'N/A';

const asNumber = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

const rows = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/* ────────────────────────── building blocks ────────────────────────── */

function table(heading: string, data: any[] | undefined, columns: Array<{ key: string; label: string; suffix?: string }>) {
  if (!Array.isArray(data) || data.length === 0) {
    return `<h3>${escapeHtml(heading)}</h3><p class="empty">No data recorded for this period.</p>`;
  }
  return `
    <h3>${escapeHtml(heading)}</h3>
    <table class="data-table">
      <thead><tr>${columns.map((col) => `<th>${escapeHtml(col.label)}</th>`).join('')}</tr></thead>
      <tbody>
        ${data
          .map(
            (row) =>
              `<tr>${columns
                .map((col) => `<td>${typeof row?.[col.key] === 'number' ? num(row[col.key], col.suffix ?? '') : cell(row?.[col.key])}</td>`)
                .join('')}</tr>`,
          )
          .join('')}
      </tbody>
    </table>`;
}

function statGrid(pairs: Array<[string, string]>) {
  if (pairs.length === 0) return '';
  return `
    <div class="stats">
      ${pairs
        .map(
          ([label, value]) =>
            `<div class="stat"><span class="stat-label">${escapeHtml(label)}</span><span class="stat-value">${value}</span></div>`,
        )
        .join('')}
    </div>`;
}

/** A chart plus its own page-break guard, so a caption is never orphaned from its plot. */
function figure(svg: string) {
  return `<figure class="chart">${svg}</figure>`;
}

/* ────────────────────────── sections ────────────────────────── */

interface BuildContext {
  theme: ChartTheme;
  full: number;
  /** Half-width, for the side-by-side gauge pair. */
  half: number;
  charts: boolean;
  tables: boolean;
  stats: boolean;
}

function overviewSection(d: any, ctx: BuildContext): string {
  const o = d.overview ?? {};
  const c = d.charts ?? {};
  const costTrend = rows(c.costTrend);
  const completion = rows(c.completionRate);
  const uptime = rows(c.uptime);
  const types = rows(c.maintenanceTypes);
  const statuses = rows(c.workOrderStatus);
  // Availability derives from `actualDuration`. With none recorded, the arithmetic returns 100% from
  // an absence of data — a claim the printed document must not make either.
  const downtimeTracked = o.downtimeTracked !== false;

  const stats = ctx.stats
    ? statGrid([
        ['Total Assets', num(o.totalAssets)],
        ['Total Tickets', num(o.totalTickets)],
        ['Maintenance Records', num(o.totalMaintenanceRecords)],
        ['Completion Rate', num(o.completionRate, '%')],
        ['Asset Availability', downtimeTracked ? num(o.assetUptime, '%') : 'Not recorded'],
        ['Maintenance Costs', num(o.maintenanceCosts)],
      ])
    : '';

  const charts = ctx.charts
    ? // Same three marks the screen uses, in the same order: an arc for "how far along", a bullet
      // graph for "are we at target", a proportion bar for the mix. Printing availability as a
      // second gauge is what made the two indistinguishable in the document as well as on screen.
      `<div class="chart-row">` +
      figure(renderGauge({ id: 'ov-comp', theme: ctx.theme, width: ctx.half, caption: 'Work Order Completion', value: asNumber(o.completionRate) })) +
      (downtimeTracked
        ? figure(renderThresholdBar({ id: 'ov-avail', theme: ctx.theme, width: ctx.half, caption: 'Asset Availability', value: asNumber(o.assetUptime), target: 95 }))
        : figure(
            renderBarChart({
              id: 'ov-avail', theme: ctx.theme, width: ctx.half, caption: 'Asset Availability',
              data: [], series: [],
              emptyMessage: 'Downtime not recorded in this period',
            }),
          )) +
      `</div>` +
      figure(
        renderHeatmap({
          id: 'ov-act', theme: ctx.theme, width: ctx.full, caption: 'Work Order Activity — one cell per day',
          data: rows(c.activity).map((r) => ({ date: String(r.date ?? ''), count: asNumber(r.count) })),
        }),
      ) +
      figure(
        renderBarChart({
          id: 'ov-cost', theme: ctx.theme, width: ctx.full, caption: 'Maintenance Cost by Period', valuePrefix: 'S$',
          data: costTrend.map((r) => ({ label: String(r.month ?? ''), cost: asNumber(r.cost) })),
          series: [{ key: 'cost', name: 'Cost' }],
        }),
      ) +
      figure(
        renderLineChart({
          id: 'ov-rate', theme: ctx.theme, width: ctx.full, caption: 'Work Order Completion Rate', valueSuffix: '%',
          data: completion.map((r) => ({ label: String(r.week ?? ''), rate: asNumber(r.rate) })),
          series: [{ key: 'rate', name: 'Completion rate' }],
        }),
      ) +
      (downtimeTracked
        ? figure(
            renderAreaChart({
              id: 'ov-uptime', theme: ctx.theme, width: ctx.full, caption: 'Asset Availability Trend', valueSuffix: '%',
              data: uptime.map((r) => ({ label: String(r.day ?? ''), uptime: asNumber(r.uptime) })),
              series: [{ key: 'uptime', name: 'Availability' }],
            }),
          )
        : '') +
      (statuses.length > 0
        ? figure(
            renderHorizontalBar({
              id: 'ov-status', theme: ctx.theme, width: ctx.full, caption: 'Work Order Status',
              data: statuses.map((r) => ({ label: String(r.status ?? ''), value: asNumber(r.count), color: statusColor(String(r.status ?? '')) })),
            }),
          )
        : '') +
      (types.length > 0
        ? figure(
            renderProportionBar({
              id: 'ov-types', theme: ctx.theme, width: ctx.full, caption: 'Maintenance Mix', totalLabel: 'records',
              data: types.map((r) => ({ name: String(r.name ?? ''), value: asNumber(r.value), color: r.fill })),
            }),
          )
        : '')
    : '';

  const tables = ctx.tables
    ? table('Cost Trend', costTrend, [{ key: 'month', label: 'Period' }, { key: 'cost', label: 'Cost' }]) +
      table('Completion Rate', completion, [
        { key: 'week', label: 'Period' },
        { key: 'completed', label: 'Completed' },
        { key: 'total', label: 'Total' },
        { key: 'rate', label: 'Rate', suffix: '%' },
      ]) +
      (downtimeTracked
        ? table('Asset Availability', uptime, [{ key: 'day', label: 'Period' }, { key: 'uptime', label: 'Availability', suffix: '%' }])
        : `<h3>Asset Availability</h3><p class="empty">Downtime not recorded — no maintenance record in this period carries an actual duration, so availability cannot be measured.</p>`) +
      table('Maintenance by Type', types, [{ key: 'name', label: 'Type' }, { key: 'value', label: 'Count' }]) +
      table('Work Order Status', statuses, [{ key: 'status', label: 'Status' }, { key: 'count', label: 'Count' }])
    : '';

  return section('Overview', stats + charts + tables);
}

function assetsSection(d: any, ctx: BuildContext): string {
  const a = d.assets ?? {};
  const performance = rows(a.performance);
  const categoryUptime = rows(a.categoryUptime);

  const stats = ctx.stats
    ? statGrid([
        ['Total Assets', num(a.totalAssets)],
        ['Active Assets', num(a.activeAssets)],
        ['Under Maintenance', num(a.underMaintenance)],
        ['Average Uptime', cell(a.averageUptime)],
      ])
    : '';

  const charts = ctx.charts
    ? (performance.length > 0
        ? figure(
            renderPieChart({
              id: 'as-cond', theme: ctx.theme, width: ctx.full, caption: 'Assets by Condition', donut: true,
              data: performance.map((r) => ({ label: String(r.name ?? ''), value: asNumber(r.value), color: conditionColor(String(r.name ?? '')) })),
            }),
          )
        : '') +
      // Size is the fleet count, colour is that category's uptime — the same two-variable mark the
      // Assets tab shows on screen.
      (categoryUptime.length > 0
        ? figure(
            renderTreemap({
              id: 'as-tree', theme: ctx.theme, width: ctx.full, caption: 'Fleet by Category — size is asset count, colour is uptime',
              data: categoryUptime.map((r) => {
                const up = asNumber(r.uptime);
                return {
                  label: String(r.category ?? ''), value: asNumber(r.count),
                  color: conditionColor(up >= 95 ? 'excellent' : up >= 80 ? 'good' : up >= 60 ? 'fair' : 'poor'),
                };
              }),
            }),
          )
        : '') +
      figure(
        renderHorizontalBar({
          id: 'as-up', theme: ctx.theme, width: ctx.full, caption: 'Uptime by Asset Category', valueSuffix: '%',
          data: [...categoryUptime]
            .sort((a, b) => asNumber(b.uptime) - asNumber(a.uptime))
            .map((r) => {
              const up = asNumber(r.uptime);
              return {
                label: String(r.category ?? ''), value: up,
                color: conditionColor(up >= 95 ? 'excellent' : up >= 80 ? 'good' : up >= 60 ? 'fair' : 'poor'),
              };
            }),
        }),
      )
    : '';

  const tables = ctx.tables
    ? table('Assets by Condition', performance, [{ key: 'name', label: 'Condition' }, { key: 'value', label: 'Count' }]) +
      table('Uptime by Category', categoryUptime, [
        { key: 'category', label: 'Category' },
        { key: 'count', label: 'Assets' },
        { key: 'uptime', label: 'Uptime', suffix: '%' },
      ]) +
      table('Critical Assets', rows(a.criticalAssets), [
        { key: 'name', label: 'Asset' },
        { key: 'location', label: 'Location' },
        { key: 'condition', label: 'Condition' },
        { key: 'status', label: 'Status' },
        { key: 'daysSinceLastMaintenance', label: 'Days since maintenance' },
      ])
    : '';

  return section('Assets', stats + charts + tables);
}

function maintenanceSection(d: any, ctx: BuildContext): string {
  const m = d.maintenance ?? {};
  const metrics = rows(m.metrics);

  const stats = ctx.stats
    ? statGrid([
        ['Total Work Orders', num(m.totalWorkOrders)],
        ['Completed', num(m.completedWorkOrders)],
        ['In Progress', num(m.inProgressWorkOrders)],
        ['Overdue Schedules', num(m.overdueSchedules)],
        ['Due in 14 Days', num(m.dueSoonSchedules)],
        ['Average Duration', num(m.averageDuration, ' hrs')],
      ])
    : '';

  const charts = ctx.charts
    ? // Each axis is normalised to its own ceiling — MTBF runs in hundreds of hours while MTTR is
      // single digits, so raw values would draw one spike and three dots. The real figure is printed
      // beside every axis label, exactly as on screen.
      (metrics.length >= 3
        ? figure(
            renderRadar({
              id: 'mt-radar', theme: ctx.theme, width: ctx.full, caption: 'Maintenance Profile (each axis scaled to its own target)',
              data: metrics.map((r) => {
                const label = String(r.name ?? '');
                const value = asNumber(r.value);
                const ceiling = /mttr/i.test(label) ? Math.max(24, value) : /mtbf/i.test(label) ? Math.max(720, value) : 100;
                const normalised = /mttr/i.test(label)
                  ? Math.max(0, 100 - (value / ceiling) * 100)
                  : (value / ceiling) * 100;
                return { label: `${label} ${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}`, value: Math.round(normalised * 10) / 10 };
              }),
            }),
          )
        : '') +
      figure(
        renderHorizontalBar({
          id: 'mt-real', theme: ctx.theme, width: ctx.full, caption: 'Metrics at Their Real Values',
          data: metrics.map((r) => ({ label: String(r.name ?? ''), value: asNumber(r.value) })),
        }),
      )
    : '';

  const tables = ctx.tables
    ? table('Maintenance Metrics', metrics, [{ key: 'name', label: 'Metric' }, { key: 'value', label: 'Value' }]) +
      // Same rows the screen shows: overdue first, then the next 14 days. `daysUntil` is negative
      // for an overdue row, so the column is signed days, not "days until".
      table('Overdue and Upcoming Schedules', rows(m.upcomingSchedules), [
        { key: 'title', label: 'Schedule' },
        { key: 'assetName', label: 'Asset' },
        { key: 'frequency', label: 'Frequency' },
        { key: 'daysUntil', label: 'Days (negative = late)' },
        { key: 'priority', label: 'Priority' },
      ])
    : '';

  return section('Maintenance', stats + charts + tables);
}

function inventorySection(d: any, ctx: BuildContext): string {
  const inv = d.inventory ?? {};
  const distribution = rows(inv.distribution);

  const stats = ctx.stats
    ? statGrid([
        ['Total Items', num(inv.totalItems)],
        ['Distinct Parts', num(inv.totalParts)],
        ['Total Value', num(inv.totalValue)],
        ['Low Stock Items', num(inv.lowStockItems)],
        ['Turnover Rate', num(inv.turnoverRate, 'x')],
      ])
    : '';

  const charts = ctx.charts
    ? figure(
        renderTreemap({
          id: 'in-tree', theme: ctx.theme, width: ctx.full, caption: 'Inventory by Category — size is quantity held',
          data: distribution.map((r) => ({ label: String(r.category ?? ''), value: asNumber(r.value), color: r.fill })),
        }),
      ) +
      // Shortfall, not stock level: what a storeman acts on is how far BELOW minimum an item sits.
      (() => {
        const short = rows(inv.criticalItems)
          .map((r) => ({
            label: String(r.name ?? ''),
            value: Math.max(asNumber(r.minStock) - asNumber(r.currentStock), 0),
            color: asNumber(r.currentStock) === 0 ? '#ef4444' : '#f59e0b',
          }))
          .filter((r) => r.value > 0)
          .sort((a, b) => b.value - a.value);
        return short.length > 0
          ? figure(
              renderHorizontalBar({
                id: 'in-short', theme: ctx.theme, width: ctx.full, caption: 'Stock Shortfall — units below minimum', data: short,
              }),
            )
          : '';
      })()
    : '';

  const tables = ctx.tables
    ? table('Inventory by Category', distribution, [{ key: 'category', label: 'Category' }, { key: 'value', label: 'Quantity' }]) +
      table('Critical Items', rows(inv.criticalItems), [
        { key: 'name', label: 'Item' },
        { key: 'sku', label: 'SKU' },
        { key: 'currentStock', label: 'In stock' },
        { key: 'minStock', label: 'Minimum' },
        { key: 'severity', label: 'Severity' },
      ])
    : '';

  return section('Inventory', stats + charts + tables);
}

function partsSection(d: any, ctx: BuildContext): string {
  const p = d.parts ?? {};
  const byCategory = rows(p.byCategory);
  const stockTrend = rows(p.stockTrend);

  const stats = ctx.stats
    ? statGrid([
        ['Total Parts', num(p.totalParts)],
        ['Total Value', num(p.totalValue)],
        ['Low Stock', num(p.lowStockCount)],
        ['Turnover Rate', num(p.turnoverRate, 'x')],
      ])
    : '';

  const charts = ctx.charts
    ? figure(
        renderTreemap({
          id: 'pt-tree', theme: ctx.theme, width: ctx.full, caption: 'Parts by Category — size is the number of distinct parts',
          data: byCategory.map((r) => ({ label: String(r.category ?? ''), value: asNumber(r.count) })),
        }),
      ) +
      figure(
        renderHorizontalBar({
          id: 'pt-rank', theme: ctx.theme, width: ctx.full, caption: 'Category Ranking',
          data: byCategory.map((r) => ({ label: String(r.category ?? ''), value: asNumber(r.count) })),
        }),
      ) +
      // Only drawn when it has data. A truthful stock trend needs `inventory_history`, which is not
      // wired in; the series that used to be here was `Math.sin(index * 0.5) * 50` on top of the
      // current count, i.e. six months that never happened.
      (stockTrend.length > 0
        ? figure(
            renderLineChart({
              id: 'pt-trend', theme: ctx.theme, width: ctx.full, caption: 'Stock Level Trend',
              data: stockTrend.map((r) => ({ label: String(r.month ?? ''), totalStock: asNumber(r.totalStock) })),
              series: [{ key: 'totalStock', name: 'Total stock' }],
            }),
          )
        : '')
    : '';

  const tables = ctx.tables
    ? table('Parts by Category', byCategory, [
        { key: 'category', label: 'Category' },
        { key: 'count', label: 'Count' },
        { key: 'percentage', label: 'Share', suffix: '%' },
      ]) +
      table('Critical Parts', rows(p.criticalParts), [
        { key: 'partName', label: 'Part' },
        { key: 'partNumber', label: 'Part Number' },
        { key: 'currentStock', label: 'In stock' },
        { key: 'minStock', label: 'Minimum' },
      ])
    : '';

  return section('Parts', stats + charts + tables);
}

function transactionsSection(d: any, ctx: BuildContext): string {
  const t = d.transactions ?? {};
  const volumeTrend = rows(t.volumeTrend);
  const byType = rows(t.byType);

  const stats = ctx.stats
    ? statGrid([
        ['Total Transactions', num(t.totalTransactions)],
        ['Completed', num(t.completedCount)],
        ['Pending', num(t.pendingCount)],
        ['Total Value', num(t.totalValue)],
      ])
    : '';

  const charts = ctx.charts
    ? figure(
        renderBarChart({
          id: 'tx-vol', theme: ctx.theme, width: ctx.full, caption: 'Movement Volume and Value by Period',
          data: volumeTrend.map((r) => ({ label: String(r.month ?? ''), volume: asNumber(r.volume), value: asNumber(r.value) })),
          series: [{ key: 'volume', name: 'Transactions' }, { key: 'value', name: 'Value (SGD)' }],
        }),
      ) +
      (byType.length > 0
        ? figure(
            renderPieChart({
              id: 'tx-type', theme: ctx.theme, width: ctx.full, caption: 'Movement Mix', donut: true,
              data: byType.map((r) => ({ label: String(r.type ?? ''), value: asNumber(r.count) })),
            }),
          ) +
          figure(
            renderHorizontalBar({
              id: 'tx-rank', theme: ctx.theme, width: ctx.full, caption: 'By Type, Ranked',
              data: [...byType].sort((a, b) => asNumber(b.count) - asNumber(a.count))
                .map((r) => ({ label: String(r.type ?? ''), value: asNumber(r.count) })),
            }),
          )
        : '')
    : '';

  const tables = ctx.tables
    ? table('Volume Trend', volumeTrend, [
        { key: 'month', label: 'Period' },
        { key: 'volume', label: 'Transactions' },
        { key: 'value', label: 'Value' },
      ]) +
      table('By Type', byType, [
        { key: 'type', label: 'Type' },
        { key: 'count', label: 'Count' },
        { key: 'percentage', label: 'Share', suffix: '%' },
      ]) +
      table('Recent Transactions', rows(t.recent), [
        { key: 'transactionNumber', label: 'Number' },
        { key: 'description', label: 'Description' },
        { key: 'type', label: 'Type' },
        { key: 'amount', label: 'Amount' },
        { key: 'date', label: 'Date' },
      ])
    : '';

  return section('Stock Transactions', stats + charts + tables);
}

function section(heading: string, body: string): string {
  return `<section><h2>${escapeHtml(heading)}</h2>${body}</section>`;
}

/* ────────────────────────── document ────────────────────────── */

const BUILDERS: Record<ReportSectionKey, (d: any, ctx: BuildContext) => string> = {
  overview: overviewSection,
  assets: assetsSection,
  maintenance: maintenanceSection,
  inventory: inventorySection,
  parts: partsSection,
  transactions: transactionsSection,
};

/** A section is skipped when the API returned nothing for it, rather than printing an empty shell. */
function hasData(d: any, key: ReportSectionKey): boolean {
  if (key === 'overview') return Boolean(d?.overview || d?.charts);
  return Boolean(d?.[key]);
}

export function buildReportsHtml(input: ReportsExportInput): string {
  const {
    reportData,
    theme = 'color',
    orientation = 'portrait',
    includeCharts = true,
    includeTables = true,
    includeStats = true,
    periodLabel,
    generatedBy,
    department,
    title,
    only,
    timeRange,
  } = input;

  const d = reportData ?? {};
  const requested = only ? [only] : input.sections && input.sections.length > 0 ? input.sections : (['overview'] as ReportSectionKey[]);

  const ctx: BuildContext = {
    theme,
    // A4 content width at 96dpi: portrait 210mm - 28mm margins ≈ 688px; landscape 297mm - 28mm ≈ 1016px.
    // The SVG scales to its box, but matching the paper avoids upscaling text.
    full: orientation === 'landscape' ? 1000 : 680,
    half: orientation === 'landscape' ? 492 : 332,
    charts: includeCharts,
    tables: includeTables,
    stats: includeStats,
  };

  const sections = requested.filter((key) => hasData(d, key)).map((key) => BUILDERS[key](d, ctx));

  const heading = title ?? 'FMMS 360 — Reports';
  const period = periodLabel || d?.period?.label || timeRange || '';
  const meta = [
    `Generated ${escapeHtml(new Date().toLocaleString())}`,
    period ? `Period: ${escapeHtml(period)}` : '',
    department ? `Scope: ${escapeHtml(department)}` : '',
    generatedBy ? `By: ${escapeHtml(generatedBy)}` : '',
  ]
    .filter(Boolean)
    .join(' &middot; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(heading)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #111827; background: #f3f4f6; padding: 24px; line-height: 1.5; }
  .container { max-width: ${ctx.full + 48}px; margin: 0 auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; }
  .header { background: ${theme === 'mono' ? '#1a1a1a' : '#0f766e'}; color: #fff; padding: 20px 24px; }
  .header h1 { font-size: 1.5rem; margin-bottom: 4px; letter-spacing: -0.01em; }
  .header p { opacity: .92; font-size: .82rem; }
  .body { padding: 24px; }
  section { margin-bottom: 30px; }
  h2 { font-size: 1.1rem; border-bottom: 2px solid ${theme === 'mono' ? '#1a1a1a' : '#0f766e'}; padding-bottom: 6px; margin-bottom: 14px; letter-spacing: -0.01em; }
  h3 { font-size: .9rem; margin: 18px 0 8px; color: #374151; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 6px; }
  .stat { border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px; }
  .stat-label { display: block; font-size: .68rem; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
  .stat-value { display: block; font-size: 1.2rem; font-weight: 700; }
  figure.chart { margin: 14px 0; }
  .chart-row { display: flex; gap: 12px; }
  .chart-row figure.chart { flex: 1; min-width: 0; }
  figure.chart svg { display: block; width: 100%; height: auto; }
  table.data-table { width: 100%; border-collapse: collapse; font-size: .8rem; }
  table.data-table th, table.data-table td { border: 1px solid #e5e7eb; padding: 6px 9px; text-align: left; }
  table.data-table th { background: #f3f4f6; font-weight: 600; }
  .empty { color: #6b7280; font-style: italic; font-size: .82rem; }
  .actions { padding: 16px 24px; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; }
  .btn { padding: 8px 16px; border: 1px solid #d1d5db; border-radius: 6px; background: #fff; cursor: pointer; font-size: .85rem; }
  .btn-primary { background: ${theme === 'mono' ? '#1a1a1a' : '#0f766e'}; color: #fff; border-color: ${theme === 'mono' ? '#1a1a1a' : '#0f766e'}; }

  @page { size: A4 ${orientation}; margin: 14mm; }
  @media print {
    body { background: #fff; padding: 0; }
    .container { border: 0; border-radius: 0; max-width: none; }
    .actions { display: none; }
    .header { background: ${theme === 'mono' ? '#1a1a1a' : '#0f766e'} !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .body { padding: 0; }
    /* A chart split across a page boundary is unreadable, and an orphaned caption is worse. */
    figure.chart, .stat, .stats, .chart-row { break-inside: avoid; page-break-inside: avoid; }
    h2, h3 { break-after: avoid; page-break-after: avoid; }
    tr, table.data-table { break-inside: avoid; page-break-inside: avoid; }
    /* Long tables repeat their header on every sheet instead of becoming anonymous columns. */
    thead { display: table-header-group; }
    section { break-before: auto; }
  }
</style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${escapeHtml(heading)}</h1>
      <p>${meta}</p>
    </div>
    <div class="body">
      ${
        sections.length > 0
          ? sections.join('\n')
          : `<p class="empty">No data is available for the selected sections in this period.</p>`
      }
    </div>
    <div class="actions">
      <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn" onclick="window.close()">Close</button>
    </div>
  </div>
</body>
</html>`;
}
