export interface DashboardStat {
  title: string
  value: string
  change: string
  iconName: string // Store icon name instead of component
  color: string
}

/** A single calculated KPI with its 6-month history for charting */
export interface KpiDataPoint {
  /** The current period's value (e.g. 98.7 for uptime %) */
  currentValue: number
  /** Percentage change vs previous month (positive = improved) */
  changePercent: number
  /** Unit label: '%' or '$' */
  unit: string
  /** 6-element array of monthly values, oldest → newest */
  chartData: number[]
  /** Short month labels aligned to chartData (e.g. ['Jan','Feb',...]) */
  months: string[]
}

export interface KpiMetrics {
  uptime: KpiDataPoint
  costSavings: KpiDataPoint
  efficiency: KpiDataPoint
}

export interface RecentActivity {
  id: number
  type: string
  description: string
  time: string
  status: "completed" | "pending" | "in-progress"
}

export interface QuickAction {
  title: string
  iconName: string // Store icon name instead of component
  color: string
  href: string
}

export interface DashboardState {
  stats: DashboardStat[]
  recentActivities: RecentActivity[]
  quickActions: QuickAction[]
  kpiMetrics: KpiMetrics | null
  isLoading: boolean
  lastUpdated: Date | null

  // Actions
  setStats: (stats: DashboardStat[]) => void
  setRecentActivities: (activities: RecentActivity[]) => void
  setQuickActions: (actions: QuickAction[]) => void
  setKpiMetrics: (metrics: KpiMetrics) => void
  setLoading: (loading: boolean) => void
  updateLastUpdated: () => void
  refreshDashboard: () => Promise<void>
  initializeData: () => Promise<void>
  forceRefresh: () => Promise<void>
}
