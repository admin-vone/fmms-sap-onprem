import { renderBarChart, renderLineChart, renderPieChart, type ChartTheme } from './print-charts';
import { renderHorizontalBar, renderRadar } from './print-charts-advanced';
import type { EmployeeAnalyticsData } from '@/lib/domain/employee-analytics';

/**
 * The employee analytics charts, rendered as SVG STRINGS for print.
 *
 * WHY THIS EXISTS AT ALL. The employee performance report used to obtain its charts by scraping the
 * live DOM: `captureAllCharts(['monthly-activity-chart', …])` in `lib/chart-to-image.ts` looked those
 * container ids up with `document.getElementById`. No component ever rendered them — the analytics
 * tab carries no `id` attributes at all — so every capture returned an empty string and all three
 * chart sections printed `<div class="chart-placeholder">` grey boxes. The report had never once
 * contained a chart, and it paid a 500 ms timeout to find that out.
 *
 * Rendering to a string removes the whole class of failure: there is nothing to look up, nothing to
 * wait for, and a section prints whether or not the user has that tab open. It is the same approach
 * `print-charts.ts` was written for on the Reports module.
 *
 * Each chart here is the print twin of one in `components/employees/employee-analytics-charts.tsx`,
 * drawing from the SAME `EmployeeAnalyticsData` and the same palette, so screen and paper cannot
 * disagree.
 */

export interface EmployeeReportCharts {
  activity: string;
  completion: string;
  mix: string;
  profile: string;
  assets: string;
}

export function buildEmployeeReportCharts(
  data: EmployeeAnalyticsData,
  theme: ChartTheme,
): EmployeeReportCharts {
  const base = { theme, width: 680 };

  // Buckets with no activity carry `rate: null` — "nothing to rate", not "rated zero". They are
  // dropped rather than coerced, because a 0 plotted here would read as a period in which the
  // operator completed none of their work, which is the opposite of what an empty bucket means.
  const completionPoints = data.completion
    .filter((point) => point.rate !== null)
    .map((point) => ({ label: point.label, rate: point.rate as number }));

  return {
    activity: renderBarChart({
      ...base,
      id: 'emp-activity',
      caption: 'Activity over time',
      data: data.activity.map((point) => ({ label: point.label, total: point.total })),
      series: [{ key: 'total', name: 'Work items' }],
      emptyMessage: 'No activity recorded in this period',
    }),

    completion: renderLineChart({
      ...base,
      id: 'emp-completion',
      caption: 'Completion rate',
      area: true,
      valueSuffix: '%',
      data: completionPoints,
      series: [{ key: 'rate', name: 'Completion rate' }],
      emptyMessage: 'No completed work to rate in this period',
    }),

    mix: renderPieChart({
      ...base,
      id: 'emp-mix',
      caption: 'Work mix',
      donut: true,
      data: data.taskMix.map((slice) => ({ label: slice.label, value: slice.count })),
      emptyMessage: 'No work recorded in this period',
    }),

    profile: renderRadar({
      ...base,
      id: 'emp-profile',
      caption: 'Coverage profile (completion rate by stream)',
      width: 420,
      data: data.typeProfile.map((axis) => ({ label: axis.label, value: axis.rate })),
      emptyMessage: 'Not enough work streams to plot a profile',
    }),

    assets: renderHorizontalBar({
      ...base,
      id: 'emp-assets',
      caption: 'Assets worked on',
      data: data.assetWorkload.slice(0, 10).map((asset) => ({
        label: asset.assetName,
        value: asset.count,
      })),
      emptyMessage: 'No work in this period was linked to an asset',
    }),
  };
}
