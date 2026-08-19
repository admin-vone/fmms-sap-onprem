/**
 * The one prop signature every Reports tab takes.
 *
 * Each tab used to declare its own bespoke set — chart-type state, hardcoded sample arrays, its own
 * print callback, a `chartConfig` object none of them read the same way. That is why adding a
 * section meant touching the page, the tab and two chart helpers. A tab now receives the data, a
 * loading flag and the period's label, and owns nothing else.
 */
export interface ReportTabProps {
  reportData: any
  /** True while this section's data is in flight — drives the in-place chart skeletons. */
  loading: boolean
  /** Human period ("Mar 1 – Aug 1 2026"), used in empty-state copy so it names what is empty. */
  periodLabel?: string
}
