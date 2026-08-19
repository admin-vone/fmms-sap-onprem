import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { generateCalendarReport } from '@/components/calendar/calendar-report-generator';
import type { CalendarEvent, EmployeeLeave, OvertimeRecord } from '@/types/calendar';

/**
 * The calendar, replacing the server-data half of `stores/calendar-store.ts`.
 *
 * The old store hand-rolled a request cache: a `lastFetchedRange` module variable plus an `isLoading`
 * guard, both there to stop the same month being fetched twice. That is what a query key does — the
 * range IS the key, so a repeat is served from cache and a new month refetches. Both hand-rolled
 * guards are gone, along with 7 raw `fetch()` calls that each rebuilt the auth header.
 */

export const calendarKeys = {
  all: ['calendar'] as const,
  events: (startDate: string, endDate: string) => [...calendarKeys.all, 'events', startDate, endDate] as const,
  leaves: (employeeId?: string) => [...calendarKeys.all, 'leaves', employeeId ?? 'all'] as const,
  overtimes: (employeeId?: string) => [...calendarKeys.all, 'overtimes', employeeId ?? 'all'] as const,
};

interface EventsResponse {
  success: boolean;
  data?: { events?: CalendarEvent[] } | CalendarEvent[];
  message?: string;
}

const toEvents = (payload: EventsResponse | undefined): CalendarEvent[] => {
  const data = payload?.data;

  if (Array.isArray(data)) return data;
  if (data && Array.isArray((data as any).events)) return (data as any).events;

  return [];
};

/** `enabled` is false until a month is chosen — the calendar mounts before it knows its range. */
export function useCalendarEvents(startDate?: string, endDate?: string) {
  const query = useQuery({
    queryKey: calendarKeys.events(startDate ?? '', endDate ?? ''),
    queryFn: () =>
      apiClient.get<EventsResponse>(`/calendar/events?startDate=${startDate}&endDate=${endDate}`),
    enabled: !!startDate && !!endDate,
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    events: toEvents(query.data),
    isLoading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
  };
}

export function useInvalidateCalendar() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
    [queryClient]
  );
}

export function useCalendarMutations() {
  const invalidate = useInvalidateCalendar();

  const addLeave = useMutation({
    mutationFn: (leave: Omit<EmployeeLeave, 'id'>) => apiClient.post('/calendar/leaves', leave),
    onSuccess: invalidate,
    onError: (error) => console.error('Error adding leave:', error),
  });

  const addOvertime = useMutation({
    mutationFn: (overtime: Omit<OvertimeRecord, 'id'>) => apiClient.post('/calendar/overtime', overtime),
    onSuccess: invalidate,
    onError: (error) => console.error('Error adding overtime:', error),
  });

  const updateLeaveStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      apiClient.patch('/calendar/leaves', { id, status }),
    onSuccess: invalidate,
    onError: (error) => console.error('Error updating leave status:', error),
  });

  const deleteLeave = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/calendar/leaves?id=${id}`),
    onSuccess: invalidate,
    onError: (error) => console.error('Error deleting leave:', error),
  });

  const updateOvertimeStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'planned' | 'completed' | 'cancelled' }) =>
      apiClient.patch('/calendar/overtime', { id, status }),
    onSuccess: invalidate,
    onError: (error) => console.error('Error updating overtime status:', error),
  });

  return {
    addLeave: (leave: Omit<EmployeeLeave, 'id'>) => addLeave.mutateAsync(leave),
    addOvertime: (overtime: Omit<OvertimeRecord, 'id'>) => addOvertime.mutateAsync(overtime),
    updateLeaveStatus: (id: string, status: 'approved' | 'rejected') =>
      updateLeaveStatus.mutateAsync({ id, status }),
    deleteLeave: (id: string) => deleteLeave.mutateAsync(id),
    updateOvertimeStatus: (id: string, status: 'planned' | 'completed' | 'cancelled') =>
      updateOvertimeStatus.mutateAsync({ id, status }),
    isMutating:
      updateLeaveStatus.isPending || deleteLeave.isPending || updateOvertimeStatus.isPending,
  };
}

/**
 * Reports are fetched on a button click, so these are plain functions, not hooks. Both POST, then
 * hand the payload to `generateCalendarReport`, which opens the rendered HTML in a new tab — the
 * events on screen are passed along for context, exactly as the store did.
 */
export async function generateReport(
  startDate: string,
  endDate: string,
  events: CalendarEvent[]
): Promise<void> {
  const data = await apiClient.post<{ success: boolean; data?: any; message?: string }>(
    `/calendar/reports?startDate=${startDate}&endDate=${endDate}`,
    { reportType: 'summary' }
  );

  if (data.success) {
    generateCalendarReport({ reportData: data.data, events });
  }
}

export async function generateFilteredReport(
  startDate: string,
  endDate: string,
  filters: any,
  events: CalendarEvent[]
): Promise<void> {
  const data = await apiClient.post<{ success: boolean; data?: any; message?: string }>(
    '/calendar/reports',
    {
      startDate,
      endDate,
      moduleFilters: filters.modules,
      includeAllData: filters.includeAllData,
    }
  );

  if (!data.success) {
    throw new Error(data.message || 'Failed to generate filtered report');
  }

  generateCalendarReport({ reportData: data.data, events });
}
