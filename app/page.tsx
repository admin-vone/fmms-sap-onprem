"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useDashboard } from "@/hooks/use-dashboard"
import { useNavigation } from "@/hooks/use-navigation"
import { useTrialLock } from "@/hooks/use-trial-lock"
import { cn } from "@/lib/utils"
import { ArrowRight, GripVertical, RefreshCw, TrendingUp, TrendingDown, Minus } from "lucide-react"
import { getIcon } from "@/utils/icons"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { DashboardStat, KpiDataPoint } from "@/types/dashboard"
import { toast } from "sonner"
import { TRIAL_ENDED_MESSAGE } from "@/lib/trial-shared"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts"

interface SortableStatCardProps {
  stat: DashboardStat
  index: number
}

function SortableStatCard({ stat, index }: SortableStatCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stat.title })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.7 : 1,
  }

  const IconComponent = getIcon(stat.iconName)
  
  // Stat-card accents: one brand family stepped by depth, keyed by index.
  //
  // These were teal / orange / emerald / purple. Four unrelated hues keyed on POSITION read as four
  // categories, but the index is only where the card happens to sit — and these cards are drag-
  // reorderable, so the colour of a metric changed when the user moved it.
  const iconBgColors = [
    'bg-teal-100 dark:bg-teal-900/30',
    'bg-teal-50 dark:bg-teal-800/30',
    'bg-slate-100 dark:bg-slate-800/40',
    'bg-teal-100/60 dark:bg-teal-900/20'
  ]

  // Progress bar colors
  const progressColors = [
    'bg-teal-700',
    'bg-teal-600',
    'bg-slate-500',
    'bg-teal-500'
  ]
  
  // Extract percentage from change string
  const changeValue = stat.change.replace(/[^0-9.-]/g, '')
  const progressPercent = Math.min(Math.abs(parseFloat(changeValue) || 0) * 10, 100)

  return (
    <div ref={setNodeRef} style={style} {...attributes} className="relative" suppressHydrationWarning>
      <Card
        className={cn(
          "overflow-hidden hover:shadow-lg border transition-all duration-300",
          "animate-fade-in hover:scale-[1.01]",
          isDragging && "shadow-2xl ring-2 ring-teal-400 dark:ring-teal-600",
          { "animate-delay-100": index === 1 },
          { "animate-delay-200": index === 2 },
          { "animate-delay-300": index === 3 },
          "glass-card",
        )}
        // Only the drag-state border differs from the shared surface; it overrides the class.
        style={isDragging ? { border: "2px solid rgb(96, 165, 250)" } : undefined}
      >
        <button
          {...listeners}
          className="absolute top-2 right-2 p-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-muted-foreground dark:text-slate-500 dark:hover:text-slate-300 z-10 rounded-lg hover:bg-slate-100/50 dark:hover:bg-slate-700/50 transition-colors"
        >
          <GripVertical className="h-3 w-3" />
        </button>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 pt-5 px-5">
          <CardTitle className="text-xs font-medium text-muted-foreground dark:text-slate-400">{stat.title}</CardTitle>
          <div className={cn("h-10 w-10 rounded-full flex items-center justify-center", iconBgColors[index % 4])}>
            <IconComponent className={`h-5 w-5 ${stat.color}`} />
          </div>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <div className="text-3xl font-bold text-foreground dark:text-slate-100 mb-1">{stat.value}</div>
          <p className="text-xs text-muted-foreground dark:text-slate-400 mb-2">
            <span
              className={cn(
                "font-medium",
                stat.change.startsWith("+") ? "text-emerald-600 dark:text-emerald-500" :
                stat.change.startsWith("-") ? "text-red-600 dark:text-red-500" :
                "text-muted-foreground dark:text-slate-400"
              )}
            >
              {stat.change}
            </span>{" "}
            from last month
          </p>
          {/* Progress Bar */}
          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div 
              className={cn("h-full rounded-full transition-all duration-500", progressColors[index % 4])}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// KPI Card with real Recharts chart
// ---------------------------------------------------------------------------
interface KpiCardProps {
  title: string
  description: string
  kpi: KpiDataPoint | undefined
  chartType: 'bar' | 'area'
  color: string
  gradientId: string
  isLoading: boolean
}

function KpiCard({ title, description, kpi, chartType, color, gradientId, isLoading }: KpiCardProps) {
  const chartData = kpi?.chartData.map((value, i) => ({
    month: kpi.months[i] ?? `M${i + 1}`,
    value,
  })) ?? []

  const current = kpi?.currentValue ?? 0
  const change = kpi?.changePercent ?? 0
  const unit = kpi?.unit ?? '%'

  const TrendIcon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus
  const trendColor = change > 0 ? 'text-emerald-600' : change < 0 ? 'text-red-500' : 'text-muted-foreground'

  const isEmpty = chartData.length === 0 || chartData.every(d => d.value === 0)

  return (
    <Card
      className="animate-fade-in transition-all duration-300 hover:shadow-lg glass-card"
    >
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm sm:text-base font-semibold text-foreground dark:text-slate-100">
            {title}
          </CardTitle>
          <span className={cn('text-sm font-bold flex items-center gap-1', trendColor)}>
            <TrendIcon className="h-3.5 w-3.5" />
            {change !== 0 ? `${Math.abs(change)}%` : '—'}
          </span>
        </div>
        <CardDescription className="text-xs text-muted-foreground dark:text-slate-400 mt-1">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Current value badge */}
        <div className="text-3xl font-bold text-foreground dark:text-slate-100 mb-3">
          {isLoading ? (
            <div className="h-8 w-24 bg-slate-200 dark:bg-slate-700 rounded animate-pulse" />
          ) : isEmpty ? (
            <span className="text-lg text-slate-400">No data yet</span>
          ) : (
            <>{unit === '$' ? `S$${current.toLocaleString()}` : `${current}${unit}`}</>
          )}
        </div>

        {/* Chart */}
        <div className="h-28">
          {isLoading ? (
            <div className="h-full w-full bg-slate-100 dark:bg-slate-700/40 rounded animate-pulse" />
          ) : isEmpty ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              Data will appear once records are added
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={chartData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                    formatter={(v: number) => [unit === '$' ? `S$${v}` : `${v}${unit}`, title]}
                  />
                  <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <AreaChart data={chartData} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={color} stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                    formatter={(v: number) => [unit === '$' ? `S$${v}` : `${v}${unit}`, title]}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={color}
                    fill={`url(#${gradientId})`}
                    strokeWidth={2}
                    dot={{ r: 3, fill: color }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          )}
        </div>

        {/* Month labels */}
        {!isLoading && !isEmpty && (
          <div className="flex justify-between text-xs text-slate-400 mt-1">
            {kpi?.months.map((m) => <span key={m}>{m}</span>)}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function Dashboard() {
  const { navigate } = useNavigation()
  const { isLockedRoute } = useTrialLock()

  /**
   * Tell the user why they landed here.
   *
   * `middleware.ts` redirects every locked route to `/?locked=1`, and middleware cannot raise a
   * toast — it returns a redirect before any React runs. The flag is consumed once and stripped from
   * the URL with `replaceState` so a reload or a shared link does not re-fire it.
   */
  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    if (!params.has("locked")) return

    toast.error(TRIAL_ENDED_MESSAGE, { duration: 6000 })
    params.delete("locked")
    const query = params.toString()
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`)
  }, [])

  const {
    stats: storeStats,
    recentActivities: storeActivities,
    quickActions: storeActions,
    kpiMetrics,
    isLoading,
    forceRefresh,
  } = useDashboard()

  const [orderedStats, setOrderedStats] = useState<DashboardStat[]>(storeStats)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // The queries fetch on mount. This is only the 2-minute auto-refresh.
  useEffect(() => {
    const refreshInterval = setInterval(() => {
      forceRefresh()
    }, 2 * 60 * 1000)

    return () => clearInterval(refreshInterval)
  }, [forceRefresh])

  useEffect(() => {
    setOrderedStats(storeStats)
  }, [storeStats])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      setOrderedStats((items) => {
        const oldIndex = items.findIndex((item) => item.title === active.id)
        const newIndex = items.findIndex((item) => item.title === over.id)
        const newOrder = arrayMove(items, oldIndex, newIndex)
        // Optionally, save newOrder to localStorage or backend via store action
        // useDashboardStore.getState().setStatsOrder(newOrder.map(s => s.title));
        return newOrder
      })
    }
  }

  const handleQuickAction = (href: string) => {
    // Belt and braces: the button is disabled when locked, but a keyboard or programmatic activation
    // still routes through here, and the sidebar guards its own navigation the same way.
    if (isLockedRoute(href)) {
      toast.error(TRIAL_ENDED_MESSAGE)
      return
    }
    navigate(href)
  }

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      await forceRefresh()
    } catch (error) {
      console.error('Manual refresh failed:', error)
    } finally {
      setIsRefreshing(false)
    }
  }

  if (isLoading) {
    return (
        <div className="space-y-6 animate-fade-in p-6">
          <div className="animate-pulse">
          <div className="h-10 bg-slate-200 dark:bg-slate-700 rounded-xl w-64 mb-2"></div>
          <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded-xl w-96"></div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="animate-pulse bg-card/85 dark:bg-slate-800/85" style={{ borderRadius: "1.25rem" }}>
                <CardHeader>
                <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded-lg w-24"></div>
                <div className="h-12 w-12 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
                </CardHeader>
                <CardContent>
                <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-lg w-16 mb-2"></div>
                <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded-lg w-32"></div>
                </CardContent>
              </Card>
            ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-teal-600 via-cyan-700 to-emerald-700 bg-clip-text text-transparent">
              FMMS 360
            </h1>
            <p className="text-muted-foreground dark:text-slate-400 mt-1">Comprehensive maintenance management system overview</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleManualRefresh}
            disabled={isRefreshing || isLoading}
            className="flex items-center gap-2 rounded-xl border-border dark:border-slate-600 bg-card/80 dark:bg-slate-800/80 hover:bg-card dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>

        {/* Trial Banner */}
        

        {/* Stats Grid */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={orderedStats.map((stat) => stat.title)} strategy={rectSortingStrategy}>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {orderedStats.map((stat, index) => (
                <SortableStatCard key={stat.title} stat={stat} index={index} />
              ))}
            </div>
          </SortableContext>
        </DndContext>

      <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-2">
          {/* Recent Activities */}
        <Card className="animate-fade-in animate-delay-400 transition-all duration-300 hover:shadow-lg flex flex-col h-full glass-card" 
>
          <CardHeader className="flex flex-row items-start sm:items-center justify-between pb-3 gap-2">
            <div className="flex-1 min-w-0">
              <CardTitle className="flex items-center gap-2 text-foreground dark:text-slate-100 text-sm sm:text-base">
                <div className="h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0"></div>
                <span className="truncate">Recent Activities</span>
              </CardTitle>
              <CardDescription className="text-muted-foreground dark:text-slate-400 text-xs mt-1 hidden sm:block">
                Latest updates across your maintenance operations
              </CardDescription>
              </div>
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground hover:text-foreground h-7 px-2 flex-shrink-0">
              <RefreshCw className="h-3 w-3 sm:mr-1" />
              <span className="hidden sm:inline">Refresh</span>
              </Button>
            </CardHeader>
          <CardContent className="flex-1 pb-4">
            <div className="space-y-2 sm:space-y-2.5">
              {storeActivities.slice(0, 2).map((activity, index) => {
                const initials = activity.type.split(' ').map(word => word[0]).join('').substring(0, 2).toUpperCase()
                // One family, varied by depth rather than hue. The pair used to be teal and purple:
                // teal is the brand, purple was arbitrary, and two unrelated hues implied a
                // categorical difference between consecutive rows that does not exist.
                const colors = [
                  'bg-teal-700',
                  'bg-teal-600',
                ]
                const colorClass = colors[index % colors.length]
                
                return (
                  <div
                    key={activity.id}
                    className="flex items-start space-x-2 sm:space-x-2.5 p-2 sm:p-2.5 rounded-lg transition-all duration-300 hover:bg-card/60 dark:hover:bg-slate-700/30"
                  >
                    <div className={cn("w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-white font-semibold text-xs flex-shrink-0 shadow-sm", colorClass)}>
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-foreground dark:text-slate-100 leading-tight">{activity.type}</p>
                      <p className="text-xs text-muted-foreground dark:text-slate-400 truncate mt-0.5">{activity.description}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{activity.time}</p>
                    </div>
                    <Badge
                      variant={
                        activity.status === "completed" ? "default" :
                        activity.status === "pending" ? "destructive" : "secondary"
                      }
                      className="text-xs shrink-0 h-5 px-2"
                    >
                      {activity.status}
                    </Badge>
                  </div>
                )
              })}
              </div>
            </CardContent>
          </Card>

          {/* Quick Actions */}
        <Card className="animate-fade-in animate-delay-500 transition-all duration-300 hover:shadow-lg flex flex-col h-full glass-card" 
>
          <CardHeader className="pb-3">
            <CardTitle className="text-foreground dark:text-slate-100 text-sm sm:text-base">Quick Actions</CardTitle>
            <CardDescription className="text-muted-foreground dark:text-slate-400 text-xs hidden sm:block">Common tasks and shortcuts</CardDescription>
            </CardHeader>
          <CardContent className="flex-1 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                {storeActions.map((action, index) => {
                  const IconComponent = getIcon(action.iconName)
                
                // One brand family, stepped by depth — not four unrelated hues.
                //
                // These were blue / orange / teal / purple with matching gradient icon fills. The
                // colour carried no meaning: it was the button's INDEX, so adding a fifth action or
                // reordering them silently repainted the set. Depth-stepped teal keeps the four
                // visually distinct without implying four categories, and drops the purple/violet
                // gradient the design detector flags as generated-UI filler.
                const buttonColors = [
                  { bg: 'rgba(19, 78, 74, 0.10)',  border: 'rgba(15, 118, 110, 0.35)', hover: 'rgba(19, 78, 74, 0.16)',  icon: 'rgb(19, 78, 74)' },   // teal-900
                  { bg: 'rgba(15, 118, 110, 0.10)', border: 'rgba(13, 148, 136, 0.35)', hover: 'rgba(15, 118, 110, 0.16)', icon: 'rgb(15, 118, 110)' }, // teal-700
                  { bg: 'rgba(13, 148, 136, 0.10)', border: 'rgba(20, 184, 166, 0.35)', hover: 'rgba(13, 148, 136, 0.16)', icon: 'rgb(13, 148, 136)' }, // teal-600
                  { bg: 'rgba(51, 65, 85, 0.10)',   border: 'rgba(71, 85, 105, 0.35)',  hover: 'rgba(51, 65, 85, 0.16)',   icon: 'rgb(51, 65, 85)' },   // slate-700 neutral
                ]
                
                const colors = buttonColors[index % 4]
                
                  // A locked route is shown as unavailable rather than being offered and then
                  // bouncing the user back with a toast — matching how the sidebar already treats it.
                  const locked = isLockedRoute(action.href)

                  return (
                    <button
                      key={action.title}
                      onClick={() => handleQuickAction(action.href)}
                      disabled={locked}
                      aria-disabled={locked}
                      title={locked ? TRIAL_ENDED_MESSAGE : undefined}
                    className={`quick-action-btn-colored flex items-center justify-between text-left group p-2.5 sm:p-3 rounded-xl transition-all duration-300 ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
                    style={{
                      background: colors.bg,
                      border: `1px solid ${colors.border}`,
                    }}
                    onMouseEnter={(e) => {
                      if (!locked) e.currentTarget.style.background = colors.hover
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = colors.bg
                    }}
                    >
                    <div className="flex items-center space-x-2 sm:space-x-3 min-w-0 flex-1">
                      <div 
                        className="rounded-lg p-1.5 sm:p-2 flex items-center justify-center shadow-sm flex-shrink-0"
                        style={{ background: colors.icon }}
                      >
                        <IconComponent className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white" />
                      </div>
                      <span className="font-medium text-xs sm:text-sm text-foreground dark:text-slate-100 truncate">{action.title}</span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground dark:text-slate-400 transition-all duration-300 group-hover:translate-x-1 flex-shrink-0 ml-2" />
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>

      {/* Key Performance Indicators (KPIs) Section */}
      <div className="animate-fade-in animate-delay-600">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-foreground dark:text-slate-100">
              Key Performance Indicators (KPIs)
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground dark:text-slate-400 mt-1">
              Computed from live data — refreshes every minute
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleManualRefresh}
            disabled={isRefreshing || isLoading}
            className="text-xs text-muted-foreground hover:text-foreground h-8 px-3 flex-shrink-0"
          >
            <RefreshCw className={`h-3 w-3 sm:mr-1 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </Button>
        </div>

        <div className="grid gap-4 sm:gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            title="Machine Uptime"
            description="% of operational time assets were available (vs breakdowns)"
            kpi={kpiMetrics?.uptime}
            chartType="area"
            color="rgb(14,165,233)"
            gradientId="kpi-uptime"
            isLoading={isLoading && !kpiMetrics}
          />
          <KpiCard
            title="Maintenance Cost Savings"
            description="Saved vs peak monthly maintenance spend (labour + parts)"
            kpi={kpiMetrics?.costSavings}
            chartType="area"
            color="rgb(34,197,94)"
            gradientId="kpi-cost"
            isLoading={isLoading && !kpiMetrics}
          />
          <KpiCard
            title="Work Order Efficiency"
            description="% of work orders completed on or before due date"
            kpi={kpiMetrics?.efficiency}
            chartType="bar"
            color="rgb(99,102,241)"
            gradientId="kpi-efficiency"
            isLoading={isLoading && !kpiMetrics}
          />
        </div>
      </div>
    </div>
  )
}
