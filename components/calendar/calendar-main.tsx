'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { Badge } from '@/components/ui/badge';
import { 
  Calendar, 
  Filter, 
  Download, 
  Plus, 
  Clock,
  Users,
  Settings,
  Loader2
} from 'lucide-react';
import { useCalendarStore } from '@/stores/calendar-store';
import { useCalendarEvents, useCalendarMutations, generateReport, generateFilteredReport } from '@/hooks/use-calendar';
import { CalendarFilters } from './calendar-filters';
import { CalendarEventDialog } from './calendar-event-dialog';
import { AddLeaveDialog } from './add-leave-dialog';
import { AddOvertimeDialog } from './add-overtime-dialog';
import { CalendarSkeleton } from './calendar-skeleton';
import { LoadingSpinner } from '@/components/loading-spinner';
import { CalendarReportFilterDialog, ReportFilterOptions } from './calendar-report-filter-dialog';
import { MonthYearPicker } from './month-year-picker';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export function CalendarMain() {
  const { user } = useAuthStore();
  const calendarRef = useRef<FullCalendar>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showAddLeave, setShowAddLeave] = useState(false);
  const [showAddOvertime, setShowAddOvertime] = useState(false);
  const [showReportFilter, setShowReportFilter] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  
  // Refs to prevent multiple initializations and cleanup timeouts
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isInitialized = useRef(false);
  const isNavigatingRef = useRef(false);

  const {
    filters,
    selectedEvent,
    viewType,
    currentDate,
    setSelectedEvent,
    setViewType,
    setSelectedDate,
    setCurrentDate,
    navigateToMonth,
    goToPreviousMonth,
    goToNextMonth,
    goToToday
  } = useCalendarStore();

  // The visible month IS the query key: navigating refetches, revisiting is served from cache. This
  // replaces the store's hand-rolled `lastFetchedRange` + `isLoading` dedup guards.
  const monthRange = useMemo(() => {
    const base = currentDate ?? new Date();
    const start = new Date(base.getFullYear(), base.getMonth(), 1);
    const end = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return {
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
    };
  }, [currentDate]);

  const { events, isLoading, error } = useCalendarEvents(monthRange.startDate, monthRange.endDate);
  const { updateLeaveStatus, deleteLeave } = useCalendarMutations();

  // Use store's currentDate for title
  const calendarTitle = currentDate ? currentDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  }) : new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  // Filter events based on current filters - memoized for performance
  const filteredEvents = useMemo(() => {
    return events.filter(event => {
      const { type, department, priority, status } = event.extendedProps;

      // Type filters
      if (!filters.showLeaves && type === 'leave') return false;
      if (!filters.showShifts && type === 'shift') return false;
      if (!filters.showOvertime && type === 'overtime') return false;
      if (!filters.showSafetyInspections && type === 'safety-inspection') return false;
      if (!filters.showMaintenance && type === 'maintenance') return false;
      if (!filters.showTickets && type === 'ticket') return false;
      if (!filters.showDailyActivities && type === 'daily-activity') return false;
      if (!filters.showHolidays && type === 'holiday') return false;

      // Department filter
      if (filters.departments.length > 0 && department && !filters.departments.includes(department)) {
        return false;
      }

      // Priority filter
      if (filters.priorities.length > 0 && priority && !filters.priorities.includes(priority)) {
        return false;
      }

      // Status filter
      if (filters.statuses.length > 0 && status && !filters.statuses.includes(status)) {
        return false;
      }

      return true;
    });
  }, [events, filters]);

  const handleEventClick = useCallback((clickInfo: any) => {
    const eventData = {
      id: clickInfo.event.id,
      title: clickInfo.event.title,
      start: clickInfo.event.start?.toISOString() || '',
      end: clickInfo.event.end?.toISOString(),
      color: clickInfo.event.backgroundColor,
      extendedProps: clickInfo.event.extendedProps
    };
    setSelectedEvent(eventData);
  }, [setSelectedEvent]);

  const handleDateClick = useCallback((dateInfo: any) => {
    setSelectedDate(dateInfo.dateStr);
  }, [setSelectedDate]);

  // timeoutRef and isNavigatingRef already declared above

  // FullCalendar tells us the visible range changed. The store's `currentDate` is the source of
  // truth for the query key, so we only sync it — and only when the MONTH actually changed, or this
  // would bounce between the calendar and the store forever.
  const handleDatesSet = useCallback((dateInfo: any) => {
    if (isNavigatingRef.current) {
      return;
    }

    // `dateInfo.start` is the first VISIBLE CELL, not the first day of the month — a July grid
    // starts on 29 June. Deriving the month from it therefore reported June while July was on
    // screen, the store moved back a month, the sync effect below navigated the calendar to match,
    // and that fired this handler again: the calendar walked backwards one month per cycle. That is
    // why it opened on March instead of July, why one "previous" click jumped several months, and
    // why the query range came out a day early (`startDate=2026-06-30` for July).
    //
    // `view.currentStart` is the first day of the ACTIVE month, which is what this needs.
    const activeStart = (dateInfo.view?.currentStart ?? dateInfo.start) as Date;
    const shown = new Date(activeStart.getFullYear(), activeStart.getMonth(), 1);

    if (
      shown.getFullYear() !== currentDate.getFullYear() ||
      shown.getMonth() !== currentDate.getMonth()
    ) {
      setCurrentDate(shown);
    }
  }, [currentDate, setCurrentDate]);

  const handleViewChange = useCallback((view: 'month' | 'week' | 'day' | 'list') => {
    setViewType(view);
    const calendar = calendarRef.current?.getApi();
    if (calendar) {
      const viewMap = {
        month: 'dayGridMonth',
        week: 'timeGridWeek',
        day: 'timeGridDay',
        list: 'listWeek'
      };
      calendar.changeView(viewMap[view]);
    }
  }, [setViewType]);

  // Keep FullCalendar view in sync with store
  useEffect(() => {
    const calendar = calendarRef.current?.getApi();
    if (calendar && viewType) {
      const viewMap = {
        month: 'dayGridMonth',
        week: 'timeGridWeek',
        day: 'timeGridDay',
        list: 'listWeek'
      };
      
      const currentView = calendar.view.type;
      const expectedView = viewMap[viewType];
      
      if (currentView !== expectedView) {
        calendar.changeView(expectedView);
      }
    }
  }, [viewType, events]); // Re-sync when events change

  // Sync FullCalendar with store's currentDate
  useEffect(() => {
    const calendar = calendarRef.current?.getApi();
    if (calendar && currentDate) {
      // Get the calendar's current date
      const calendarCurrentDate = calendar.getDate();
      
      // Check if we need to navigate the calendar to match store's currentDate
      if (calendarCurrentDate && 
          (calendarCurrentDate.getFullYear() !== currentDate.getFullYear() ||
           calendarCurrentDate.getMonth() !== currentDate.getMonth())) {
        
        // Set navigation flag to prevent conflicts during programmatic navigation
        isNavigatingRef.current = true;
        calendar.gotoDate(currentDate);
        
        // Clear the flag after navigation completes
        setTimeout(() => {
          isNavigatingRef.current = false;
        }, 500);
      }
    }
  }, [currentDate]);

  const handleGenerateReport = useCallback(async () => {
    setShowReportFilter(true);
  }, []);

  const handleGenerateFilteredReport = useCallback(async (filters: ReportFilterOptions) => {
    setIsGeneratingReport(true);
    setShowReportFilter(false);
    
    try {
      // Calculate date range based on filter options
      let startDate: string;
      let endDate: string;
      
      const { type, year, months, startDate: customStart, endDate: customEnd } = filters.dateRange;
      
      switch (type) {
        case 'current_month': {
          const now = new Date();
          const start = new Date(now.getFullYear(), now.getMonth(), 1);
          const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
          startDate = start.toISOString().split('T')[0];
          endDate = end.toISOString().split('T')[0];
          break;
        }
        case 'single_month': {
          const month = months?.[0] || 0;
          const start = new Date(year!, month, 1);
          const end = new Date(year!, month + 1, 0);
          startDate = start.toISOString().split('T')[0];
          endDate = end.toISOString().split('T')[0];
          break;
        }
        case 'multiple_months': {
          if (!months || months.length === 0) {
            throw new Error('No months selected');
          }
          const sortedMonths = [...months].sort((a, b) => a - b);
          const firstMonth = sortedMonths[0];
          const lastMonth = sortedMonths[sortedMonths.length - 1];
          const start = new Date(year!, firstMonth, 1);
          const end = new Date(year!, lastMonth + 1, 0);
          startDate = start.toISOString().split('T')[0];
          endDate = end.toISOString().split('T')[0];
          break;
        }
        case 'whole_year': {
          const start = new Date(year!, 0, 1);
          const end = new Date(year!, 11, 31);
          startDate = start.toISOString().split('T')[0];
          endDate = end.toISOString().split('T')[0];
          break;
        }
        case 'custom_range': {
          if (!customStart || !customEnd) {
            throw new Error('Custom date range requires both start and end dates');
          }
          startDate = customStart;
          endDate = customEnd;
          break;
        }
        default: {
          // Fallback to current calendar view
          const calendar = calendarRef.current?.getApi();
          if (calendar) {
            const view = calendar.view;
            startDate = view.activeStart.toISOString().split('T')[0];
            endDate = view.activeEnd.toISOString().split('T')[0];
          } else {
            throw new Error('Unable to determine date range');
          }
        }
      }
      
      await generateFilteredReport(startDate, endDate, filters, events);
    } catch (error) {
      console.error('Failed to generate filtered report:', error);
    } finally {
      setIsGeneratingReport(false);
    }
  }, [events]);


  // Show skeleton on initial load or error
  if (isLoading && events.length === 0) {
    return <CalendarSkeleton />;
  }

  if (error) {
    return (
      <Card 
        className="p-6 glass-card"
      >
        <div className="text-center text-red-600">
          <p className="mb-4">Error loading calendar: {error}</p>
          <Button onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    // PageLayout/PageHeader/PageContent live HERE rather than in app/calendar/page.tsx because the
    // title and toolbar are part of this component, and the header can only stay fixed if it is a
    // sibling of the scrolling region — not nested inside it.
    <PageLayout>
      <PageHeader>
      <div className="flex mt-4 items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Team Calendar</h1>
            <p className="text-muted-foreground">
              Manage schedules, leaves, overtime, and work activities
            </p>
          </div>
          <Badge variant="outline" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            {filteredEvents.length} Events
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
            className={cn(showFilters && "bg-accent")}
          >
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
          
          {(user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin') && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddLeave(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Leave
              </Button>
              
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddOvertime(true)}
              >
                <Clock className="h-4 w-4 mr-2" />
                Add Overtime
              </Button>
            </>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateReport}
          >
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>
      </PageHeader>

      <PageContent>
      <div className="space-y-6">
      {/* Filters Panel */}
      {showFilters && (
        <CalendarFilters onClose={() => setShowFilters(false)} />
      )}

      {/* Calendar Controls */}
      <Card className="glass-card"
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            {/* Month/Year Navigation */}
            <div className="flex items-center gap-4">
              <MonthYearPicker
                currentDate={currentDate}
                onDateChange={navigateToMonth}
                onPreviousMonth={goToPreviousMonth}
                onNextMonth={goToNextMonth}
                onToday={goToToday}
              />
              <div className="text-sm text-muted-foreground">
                {filteredEvents.length} events this month
              </div>
            </div>

            {/* View Type Controls */}
            <div className="flex items-center gap-1">
              {(['month', 'week', 'day'] as const).map((view) => (
                <Button
                  key={view}
                  variant={viewType === view ? "default" : "outline"}
                  size="sm"
                  onClick={() => handleViewChange(view)}
                  className={cn(
                    'capitalize transition-all',
                    viewType === view && 'bg-primary text-primary-foreground shadow-sm'
                  )}
                >
                  {view}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="calendar-container relative">
            {/* Show overlay spinner only on initial load or when no events have been loaded yet */}
            {isLoading && events.length === 0 && (
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex items-center justify-center">
                <div className="flex items-center justify-center text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading calendar events...
                </div>
              </div>
            )}
            
            {/* Show subtle loading indicator in top corner when refreshing with existing data */}
            {isLoading && events.length > 0 && (
              <div className="absolute top-2 right-2 z-10 bg-background/90 rounded-md px-2 py-1 text-xs flex items-center gap-1 text-muted-foreground border shadow-sm">
                <Loader2 className="h-3 w-3 animate-spin" />
                Refreshing...
              </div>
            )}
            
            <FullCalendar
                ref={calendarRef}
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                initialView={
                  viewType === 'month' ? 'dayGridMonth' :
                  viewType === 'week' ? 'timeGridWeek' :
                  viewType === 'day' ? 'timeGridDay' :
                  'listWeek'
                }
                initialDate={currentDate || new Date()}
                headerToolbar={false} // We're using custom header
                height="auto"
                events={filteredEvents}
                eventClick={handleEventClick}
                dateClick={handleDateClick}
                datesSet={handleDatesSet}
                eventDisplay="block"
                dayMaxEvents={3}
                moreLinkClick="popover"
                weekends={true}
                selectable={true}
                selectMirror={true}
                dayHeaderFormat={{ weekday: 'short' }}
                eventTimeFormat={{
                  hour: 'numeric',
                  minute: '2-digit',
                  meridiem: 'short'
                }}
                slotMinTime="06:00:00"
                slotMaxTime="22:00:00"
                businessHours={{
                  daysOfWeek: [1, 2, 3, 4, 5, 6], // Monday - Saturday
                  startTime: '08:00',
                  endTime: '18:00',
                }}
                eventClassNames="cursor-pointer hover:opacity-80 transition-opacity"
                dayCellClassNames="hover:bg-accent/50 transition-colors"
                viewDidMount={(info) => {
                  // Update store if view changed from outside
                  const storeViewMap: { [key: string]: 'month' | 'week' | 'day' | 'list' } = {
                    'dayGridMonth': 'month',
                    'timeGridWeek': 'week',
                    'timeGridDay': 'day',
                    'listWeek': 'list'
                  };
                  const storeView = storeViewMap[info.view.type];
                  if (storeView && storeView !== viewType) {
                    setViewType(storeView);
                  }
                }}
              />
          </div>
        </CardContent>
      </Card>

      {/* Event Details Dialog */}
      {selectedEvent && (
        <CalendarEventDialog
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          currentUser={user}
          onDecideLeave={async (id, status) => {
            await updateLeaveStatus(id, status);
            toast.success(`Leave request ${status}`);
          }}
          onDeleteLeave={async (id) => {
            await deleteLeave(id);
            toast.success('Leave record removed');
          }}
        />
      )}

      {/* Add Leave Dialog */}
      <AddLeaveDialog
        isOpen={showAddLeave}
        onClose={() => setShowAddLeave(false)}
      />

      {/* Add Overtime Dialog */}
      <AddOvertimeDialog
        isOpen={showAddOvertime}
        onClose={() => setShowAddOvertime(false)}
      />

      {/* Report Filter Dialog */}
      <CalendarReportFilterDialog
        isOpen={showReportFilter}
        onClose={() => setShowReportFilter(false)}
        onGenerate={handleGenerateFilteredReport}
        isGenerating={isGeneratingReport}
      />
      </div>
      </PageContent>
    </PageLayout>
  );
}
