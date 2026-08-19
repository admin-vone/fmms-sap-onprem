import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import type { CalendarEvent } from '@/types/calendar';
import { checkDateSpan } from '@/lib/date-utils';

/**
 * GET /api/calendar/events
 * Fetch calendar events from all sources (leaves, shifts, maintenance, tickets, etc.)
 */
export const GET = withAuth(async ({ request, user, scope}) => {
  {

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!startDate || !endDate) {
      return NextResponse.json(
        { success: false, message: 'Start date and end date are required' },
        { status: 400 }
      );
    }

    // Presence was the ONLY check. Shifts are capped at 200 but the day loop below
    // (generateShiftEvents) walks the span one day at a time per shift, so a mis-typed year in the
    // calendar's free-text custom range built millions of objects and killed the process.
    const spanError = checkDateSpan(startDate, endDate);
    if (spanError) {
      return NextResponse.json({ success: false, message: spanError }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const events: CalendarEvent[] = [];


    // Date range filter
    const dateFilter = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };

    // Department filter for non-super-admin users.
    // ⚠️ The collections do NOT agree on the column name, so one shared filter cannot cover them:
    // `dailylogactivities` stores `departmentName`; `maintenanceschedules`,
    // `safetyinspectionschedules`, `tickets`, `shiftdetails`, `employeeovertime` and
    // `employeeleaves` all store `department`. Applying the `departmentName` filter to a
    // `department` collection matches ZERO rows silently — which is how department admins came to
    // see none of their own maintenance or safety work here.
    const activityScope = scope({}, 'departmentName');
    const departmentScope = scope({});

    try {
      // Use Promise.all for parallel data fetching to improve performance
      
      const [
        dailyActivities,
        maintenanceSchedules,
        safetyInspections,
        tickets,
        shifts,
        holidays,
        overtimes,
        leaves
      ] = await Promise.all([
        // 1. Fetch Daily Log Activities with limit and sorting
        db.collection('dailylogactivities')
          .find({
            date: dateFilter,
            ...activityScope
          })
          .sort({ date: -1 })
          .limit(1000) // Reasonable limit
          .toArray(),

        // 2. Fetch Maintenance Schedules
        db.collection('maintenanceschedules')
          .find({
            nextDueDate: dateFilter,
            ...departmentScope
          })
          .sort({ nextDueDate: 1 })
          .limit(500)
          .toArray(),

        // 3. Fetch Safety Inspection Schedules
        db.collection('safetyinspectionschedules')
          .find({
            nextDueDate: dateFilter,
            ...departmentScope
          })
          .sort({ nextDueDate: 1 })
          .limit(500)
          .toArray(),

        // 4. Fetch Tickets
        db.collection('tickets')
          .find({
            loggedDateTime: dateFilter,
            ...scope({})
          })
          .sort({ loggedDateTime: -1 })
          .limit(1000)
          .toArray(),

        // 5. Fetch Shift Details (Work Schedules)
        db.collection('shiftdetails')
          .find({
            ...scope({})
          })
          .sort({ employeeName: 1 })
          .limit(200) // Reasonable limit for employees
          .toArray(),

        // 6. Fetch Holidays
        db.collection('holidays')
          .find({
            date: dateFilter
          })
          .sort({ date: 1 })
          .limit(100)
          .toArray(),

        // 7. Fetch Overtime Records
        db.collection('employeeovertime')
          .find({
            date: {
              $gte: startDate,
              $lte: endDate
            },
            ...scope({})
          })
          .sort({ date: -1 })
          .limit(500)
          .toArray(),

        // 8. Fetch Employee Leaves
        db.collection('employeeleaves')
          .find({
            $or: [
              {
                startDate: {
                  $gte: startDate,
                  $lte: endDate
                }
              },
              {
                endDate: {
                  $gte: startDate,
                  $lte: endDate
                }
              },
              {
                startDate: { $lte: startDate },
                endDate: { $gte: endDate }
              }
            ],
            ...scope({})
          })
          .sort({ startDate: 1 })
          .limit(500)
          .toArray()
      ]);


      // Process Daily Log Activities
      dailyActivities.forEach((activity: any) => {
        // Unguarded, a row saved without natureOfProblem throws and takes the whole calendar with it.
        const problem = String(activity.natureOfProblem ?? 'Untitled activity');
        events.push({
          id: `daily-${activity._id}`,
          title: `Daily Activity: ${problem.length > 50 ? `${problem.substring(0, 50)}...` : problem}`,
          start: activity.date.toISOString().split('T')[0],
          color: getPriorityColor(activity.priority, 'daily-activity'),
          extendedProps: {
            type: 'daily-activity',
            status: activity.status,
            priority: activity.priority,
            department: activity.departmentName,
            employeeName: activity.attendedByName,
            assetName: activity.assetName,
            description: activity.natureOfProblem,
            location: activity.area,
            recordId: activity._id.toString(),
            metadata: {
              startTime: activity.startTime,
              endTime: activity.endTime,
              downtime: activity.downtime,
              solution: activity.commentsOrSolution
            }
          }
        });
      });

      // Process Maintenance Schedules
      maintenanceSchedules.forEach((schedule: any) => {
        events.push({
          id: `maintenance-${schedule._id}`,
          title: `Maintenance: ${schedule.title}`,
          start: schedule.nextDueDate.toISOString().split('T')[0],
          color: '#f59e0b', // Amber for maintenance
          extendedProps: {
            type: 'maintenance',
            status: schedule.status,
            priority: schedule.priority,
            department: schedule.department,
            assetName: schedule.assetName,
            description: schedule.description,
            recordId: schedule._id.toString(),
            metadata: {
              frequency: schedule.frequency,
              estimatedDuration: schedule.estimatedDuration,
              assignedTo: schedule.assignedToName
            }
          }
        });
      });

      // Process Safety Inspection Schedules
      safetyInspections.forEach((inspection: any) => {
        events.push({
          id: `safety-${inspection._id}`,
          title: `Safety: ${inspection.title}`,
          start: inspection.nextDueDate.toISOString().split('T')[0],
          color: '#dc2626', // Red for safety
          extendedProps: {
            type: 'safety-inspection',
            status: inspection.status,
            priority: inspection.priority,
            department: inspection.department,
            assetName: inspection.assetName,
            description: inspection.description,
            recordId: inspection._id.toString(),
            metadata: {
              frequency: inspection.frequency,
              inspector: inspection.inspectorName,
              checklist: inspection.checklist?.length || 0
            }
          }
        });
      });

      // Process Tickets
      tickets.forEach((ticket: any) => {
        // The collection stores `title`. `subject` is a frontend alias applied by the ticket API's
        // transform (app/api/tickets/route.ts:190), which this route bypasses by reading Mongo
        // directly — so reading `subject` here rendered every calendar entry as "Ticket: undefined".
        events.push({
          id: `ticket-${ticket._id}`,
          title: `Ticket: ${ticket.title ?? 'Untitled'}`,
          start: new Date(ticket.loggedDateTime).toISOString().split('T')[0],
          color: getPriorityColor(ticket.priority, 'ticket'),
          extendedProps: {
            type: 'ticket',
            status: ticket.status,
            priority: ticket.priority,
            department: ticket.department,
            employeeName: ticket.loggedBy,
            description: ticket.description,
            recordId: ticket._id.toString(),
            metadata: {
              ticketId: ticket.ticketId,
              reportedVia: ticket.reportedVia,
              area: ticket.area
            }
          }
        });
      });

      // Process Shift Details (Work Schedules)

      // A shift is a recurring pattern, so it would otherwise be drawn on days the employee is
      // approved to be away. Build the away-days lookup from the leaves already fetched above.
      const leaveDays = buildApprovedLeaveDays(leaves);

      // Generate shift events for the date range in batches for better performance
      const shiftEvents: any[] = [];
      shifts.forEach((shift: any) => {
        try {
          const events = generateShiftEvents(shift, startDate, endDate, leaveDays);
          shiftEvents.push(...events);
        } catch (shiftError) {
          console.error('❌ [Calendar Events] - Error generating shift events for shift:', shift._id, shiftError);
          // Continue with other shifts instead of failing entirely
        }
      });
      
      events.push(...shiftEvents);

      // Process Holidays
      holidays.forEach((holiday: any) => {
        events.push({
          id: `holiday-${holiday._id}`,
          title: `🎉 ${holiday.name}`,
          start: holiday.date.toISOString().split('T')[0],
          allDay: true,
          color: '#9333ea', // Purple for holidays
          extendedProps: {
            type: 'holiday',
            description: holiday.description,
            metadata: {
              type: holiday.type,
              isRecurring: holiday.isRecurring
            }
          }
        });
      });

      // Process Overtime Records
      overtimes.forEach((overtime: any) => {
        events.push({
          id: `overtime-${overtime._id}`,
          title: `⏰ Overtime: ${overtime.employeeName}`,
          start: `${overtime.date}T${overtime.startTime}:00`,
          end: `${overtime.date}T${overtime.endTime}:00`,
          color: '#f59e0b', // Orange for overtime
          extendedProps: {
            type: 'overtime',
            status: overtime.status,
            employeeId: overtime.employeeId,
            employeeName: overtime.employeeName,
            department: overtime.department,
            // The dialog needs the underlying row id to offer any action on it.
            recordId: overtime._id.toString(),
            description: `${overtime.reason} (${overtime.hours}h)`,
            metadata: {
              hours: overtime.hours,
              reason: overtime.reason,
              overtimeType: overtime.type,
              approvedBy: overtime.approvedBy
            }
          }
        });
      });

      // Process Employee Leaves
      leaves.forEach((leave: any) => {
        // Calculate duration for multi-day leaves
        const startDate = new Date(leave.startDate);
        const endDate = new Date(leave.endDate);
        const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        
        events.push({
          id: `leave-${leave._id}`,
          title: `🏖️ ${leave.employeeName} - ${leave.leaveType}`,
          start: leave.startDate,
          end: leave.endDate,
          allDay: true,
          color: getLeaveTypeColor(leave.leaveType),
          extendedProps: {
            type: 'leave',
            status: leave.status,
            employeeId: leave.employeeId,
            employeeName: leave.employeeName,
            department: leave.department,
            // The dialog needs the underlying row id to approve, reject or withdraw the request.
            recordId: leave._id.toString(),
            description: `${leave.leaveType} - ${leave.reason || 'No reason provided'}`,
            metadata: {
              leaveType: leave.leaveType,
              reason: leave.reason,
              duration: daysDiff,
              appliedAt: leave.appliedAt,
              approvedBy: leave.approvedBy
            }
          }
        });
      });

      return NextResponse.json({
        success: true,
        data: events,
        message: `Loaded ${events.length} calendar events`
      });

    } catch (error) {
      console.error('❌ [Calendar Events] - Database error:', error);
      return NextResponse.json(
        { success: false, message: 'Database error while fetching events' },
        { status: 500 }
      );
    }

  }
});

/**
 * Days an employee is on APPROVED leave, keyed by employee id AND by name.
 *
 * Both keys are populated on purpose: this codebase references employees by id in some collections
 * and by name in others, and matching on id alone is what made `aggregateWorkHistory` undercount a
 * technician's work by 158 items (HANDOFF §12.1). A pending or rejected request is not an absence,
 * so only `approved` counts.
 */
function buildApprovedLeaveDays(leaves: any[]): Set<string> {
  const days = new Set<string>();

  leaves.forEach((leave: any) => {
    if (leave.status !== 'approved') return;

    const from = new Date(leave.startDate);
    const to = new Date(leave.endDate);
    if (isNaN(from.getTime()) || isNaN(to.getTime())) return;

    for (let day = new Date(from); day <= to; day.setDate(day.getDate() + 1)) {
      const dateStr = day.toISOString().split('T')[0];
      if (leave.employeeId) days.add(`${leave.employeeId}|${dateStr}`);
      if (leave.employeeName) days.add(`${leave.employeeName}|${dateStr}`);
    }
  });

  return days;
}

/**
 * Generate shift events for a given date range
 */
function generateShiftEvents(
  shift: any,
  startDate: string,
  endDate: string,
  leaveDays: Set<string> = new Set()
): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  try {
    // Validate shift data
    if (!shift || !shift._id || !shift.employeeName) {
      console.warn('⚠️ [Calendar Events] - Invalid shift data:', shift);
      return events;
    }

    // Validate date inputs
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      console.error('❌ [Calendar Events] - Invalid date range:', startDate, endDate);
      return events;
    }

    // Validate shift times
    if (!shift.shiftStartTime || !shift.shiftEndTime) {
      console.warn('⚠️ [Calendar Events] - Missing shift times for:', shift.employeeName);
      return events;
    }

    // Validate workDays array
    if (!shift.workDays || !Array.isArray(shift.workDays) || shift.workDays.length === 0) {
      console.warn('⚠️ [Calendar Events] - No work days defined for:', shift.employeeName);
      return events;
    }
    
    // Day names are compared case-INSENSITIVELY. The canonical stored form is capitalised
    // ("Monday" — the server model's enum and WORK_DAYS in app/shift-details/page.tsx), but this
    // loop used to lowercase only its own side before calling `includes`, so the comparison never
    // matched and NO shift has ever appeared on the calendar. Normalising both sides means either
    // stored casing works, rather than trading one exact-match assumption for another.
    const workDays = new Set(
      shift.workDays.map((day: unknown) => String(day).toLowerCase())
    );

    // Iterate through each day in the range
    for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      try {
        const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        // Check if this employee works on this day
        if (workDays.has(dayName)) {
          const dateStr = date.toISOString().split('T')[0];

          // Approved leave wins over the recurring pattern: the calendar answers "who is actually
          // working today", so an employee who is away is not also drawn as scheduled.
          if (
            leaveDays.has(`${shift.employeeId}|${dateStr}`) ||
            leaveDays.has(`${shift.employeeName}|${dateStr}`)
          ) {
            continue;
          }

          events.push({
            id: `shift-${shift._id}-${dateStr}`,
            title: `${shift.employeeName} - ${shift.shiftType || 'Regular'} Shift`,
            start: `${dateStr}T${shift.shiftStartTime}:00`,
            end: `${dateStr}T${shift.shiftEndTime}:00`,
            color: '#10b981', // Green for shifts
            extendedProps: {
              type: 'shift',
              employeeId: shift.employeeId,
              employeeName: shift.employeeName,
              department: shift.department || 'Unknown',
              location: shift.location || 'Not specified',
              recordId: shift._id.toString(),
              metadata: {
                shiftType: shift.shiftType || 'Regular',
                role: shift.role || 'Employee',
                supervisor: shift.supervisor || 'Not assigned'
              }
            }
          });
        }
      } catch (dayError) {
        console.error('❌ [Calendar Events] - Error processing day:', date, dayError);
        // Continue to next day
        continue;
      }
    }
  } catch (error) {
    console.error('❌ [Calendar Events] - Error in generateShiftEvents:', error);
  }
  
  return events;
}

/**
 * Get color based on priority and type
 */
function getPriorityColor(priority: string, type: string): string {
  const priorityColors = {
    low: '#6b7280',    // Gray
    medium: '#3b82f6', // Blue
    high: '#f59e0b',   // Amber
    critical: '#dc2626' // Red
  };

  const typeColors = {
    'daily-activity': '#8b5cf6', // Purple
    'maintenance': '#f59e0b',     // Amber
    'safety-inspection': '#dc2626', // Red
    'ticket': '#3b82f6',          // Blue
    'shift': '#10b981',           // Green
    'leave': '#6b7280',           // Gray
    'overtime': '#f97316',        // Orange
    'holiday': '#9333ea'          // Purple
  };

  // Return priority color if it exists, otherwise type color
  return priorityColors[priority as keyof typeof priorityColors] || 
         typeColors[type as keyof typeof typeColors] || 
         '#6b7280';
}

/**
 * Get color based on leave type
 */
function getLeaveTypeColor(leaveType: string): string {
  const leaveColors = {
    'sick': '#dc2626',      // Red
    'vacation': '#10b981',  // Green
    'personal': '#3b82f6',  // Blue
    'emergency': '#f59e0b', // Orange
    'annual': '#8b5cf6',    // Purple
    'maternity': '#ec4899', // Pink
    'paternity': '#06b6d4', // Cyan
    'bereavement': '#374151', // Gray
    'medical': '#dc2626'    // Red
  };

  return leaveColors[leaveType as keyof typeof leaveColors] || '#6b7280';
}
