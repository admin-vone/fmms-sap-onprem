import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import connectDB from '@/lib/mongodb';
import { PerformanceModel } from '@/models/Performance';
import { getUserContext } from '@/lib/auth-helpers';
import type { WorkHistoryEntry, AssetAssignment } from '@/types/employee';

// GET - Fetch performance record for specific employee
export const GET = withAuth<{ params: Promise<{ employeeId: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    
    const { employeeId } = await context.params;
    
    // Find performance record
    const performanceRecord = await PerformanceModel.findOne({
      employeeId
    }).lean() as any;
    
    if (!performanceRecord) {
      return NextResponse.json({
        success: false,
        message: 'Performance record not found'
      }, { status: 404 });
    }
    
    // Check access permissions
    if (!canAccess(performanceRecord.department)) {
      return NextResponse.json({
        success: false,
        message: 'Access denied to this performance record'
      }, { status: 403 });
    }
    
    return NextResponse.json({
      success: true,
      data: performanceRecord,
      message: 'Performance record retrieved successfully'
    }, { status: 200 });
    
  }
});

// PUT - Update performance record for specific employee
export const PUT = withAuth<{ params: Promise<{ employeeId: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    
    const { employeeId } = await context.params;
    const body = await request.json();
    
    // Find existing performance record
    const existingRecord = await PerformanceModel.findOne({ employeeId });
    
    if (!existingRecord) {
      return NextResponse.json({
        success: false,
        message: 'Performance record not found'
      }, { status: 404 });
    }
    
    // Check access permissions
    if (!canAccess(existingRecord.department)) {
      return NextResponse.json({
        success: false,
        message: 'Access denied to update this performance record'
      }, { status: 403 });
    }
    
    // `employeeId` and `department` are the keys this record is FOUND and SCOPED by, so letting a
    // caller $set them means rewriting whose record it is and which department may reach it — the
    // check above is passed with the old department and the row lands under a new one.
    const { employeeId: _ignoredEmployeeId, department: requestedDepartment, _id, ...safeUpdates } = body as any;
    if (requestedDepartment !== undefined && user.accessLevel === 'super_admin') {
      safeUpdates.department = requestedDepartment;
    }

    // Update the record
    const updatedRecord = await PerformanceModel.findOneAndUpdate(
      { employeeId },
      {
        $set: {
          ...safeUpdates,
          updatedAt: new Date()
        }
      },
      { new: true, lean: true }
    );
    
    return NextResponse.json({
      success: true,
      data: updatedRecord,
      message: 'Performance record updated successfully'
    }, { status: 200 });
    
  }
});

// PATCH - Add work history entry or asset assignment
export const PATCH = withAuth<{ params: Promise<{ employeeId: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    
    const { employeeId } = await context.params;
    const body = await request.json();
    const { action, data } = body;
    
    console.log('🔧 PERFORMANCE API PATCH - Request received:', {
      employeeId,
      action,
      dataType: data?.type,
      dataTitle: data?.title,
      dataStatus: data?.status,
      hasData: !!data,
      userInfo: { id: user?.id, name: user?.name }
    });
    
    // Find existing performance record
    const existingRecord = await PerformanceModel.findOne({ employeeId });
    
    console.log('📊 PERFORMANCE API PATCH - Performance record search result:', {
      found: !!existingRecord,
      recordEmployeeId: existingRecord?.employeeId,
      recordEmployeeName: existingRecord?.employeeName,
      currentWorkHistoryCount: existingRecord?.workHistory?.length || 0
    });

    // `canAccess` was destructured in this handler's signature and then NEVER CALLED — the one gate
    // the code looked like it had. Any authenticated user could $push fabricated `workHistory`
    // entries onto any employee's record and move their productivity/reliability scores. This data
    // feeds appraisals, so it is an integrity problem as much as an access one.
    //
    // Admin-only, matching the module's siblings. Every legitimate caller is already an admin: the
    // writes come from the maintenance and safety-inspection record/schedule routes, which proxy to
    // Express behind `requireAccessLevel(['super_admin','department_admin'])`.
    if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
      return NextResponse.json(
        { success: false, message: 'You do not have permission to modify performance records' },
        { status: 403 }
      );
    }

    if (existingRecord && !canAccess(existingRecord.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied to this performance record' },
        { status: 403 }
      );
    }

    if (!existingRecord) {
      console.log('❌ PERFORMANCE API PATCH - No performance record found for employeeId:', employeeId);
      return NextResponse.json({
        success: false,
        message: 'Performance record not found'
      }, { status: 404 });
    }
    
    let updateOperation: any = {};
    

    
    switch (action) {
      case 'maintenance_completion':
        // Handle both work history and metrics update
        if (!body.workHistoryEntry || !body.workHistoryEntry.type || !body.workHistoryEntry.title) {
          return NextResponse.json({
            success: false,
            message: 'Maintenance completion must include work history entry with type and title'
          }, { status: 400 });
        }
        
        const completionEntry: WorkHistoryEntry = {
          type: body.workHistoryEntry.type,
          title: body.workHistoryEntry.title,
          description: body.workHistoryEntry.description,
          assetName: body.workHistoryEntry.assetName,
          assetId: body.workHistoryEntry.assetId,
          status: body.workHistoryEntry.status || 'completed',
          date: body.workHistoryEntry.date || new Date().toISOString().split('T')[0],
          duration: body.workHistoryEntry.duration || 1,
          scheduleId: body.workHistoryEntry.scheduleId,
          recordId: body.workHistoryEntry.recordId,
          assignmentRole: body.workHistoryEntry.assignmentRole || 'Technician'
        };
        
        updateOperation = {
          $push: { workHistory: completionEntry },
          $set: { updatedAt: new Date() }
        };
        
        // Update performance metrics
        if (body.metricsUpdate) {
          const currentMetrics = existingRecord.performanceMetrics;
          const metricsUpdate: any = {};
          
          if (body.metricsUpdate.totalTasksCompleted) {
            metricsUpdate['performanceMetrics.totalTasksCompleted'] = 
              currentMetrics.totalTasksCompleted + body.metricsUpdate.totalTasksCompleted;
          }
          
          if (body.metricsUpdate.maintenanceCompleted) {
            metricsUpdate['performanceMetrics.maintenanceCompleted'] = 
              currentMetrics.maintenanceCompleted + body.metricsUpdate.maintenanceCompleted;
          }
          
          if (body.metricsUpdate.totalWorkHours) {
            metricsUpdate['totalWorkHours'] = 
              existingRecord.totalWorkHours + body.metricsUpdate.totalWorkHours;
          }
          
          if (body.metricsUpdate.lastActivityDate) {
            metricsUpdate['performanceMetrics.lastActivityDate'] = body.metricsUpdate.lastActivityDate;
          }
          
          // Calculate efficiency and update scores
          const newTotalTasks = metricsUpdate['performanceMetrics.totalTasksCompleted'] || currentMetrics.totalTasksCompleted;
          const newCompletedTasks = newTotalTasks; // Assuming all tracked tasks are completed
          metricsUpdate['performanceMetrics.efficiency'] = newTotalTasks > 0 ? Math.round((newCompletedTasks / newTotalTasks) * 100) : 0;
          
          // Update productivity score (simple calculation based on tasks completed)
          metricsUpdate['productivityScore'] = Math.min(100, Math.round((newTotalTasks / 10) * 100));
          
          // Update reliability score (based on completion rate)
          metricsUpdate['reliabilityScore'] = metricsUpdate['performanceMetrics.efficiency'] || currentMetrics.efficiency;
          
          updateOperation.$set = { ...updateOperation.$set, ...metricsUpdate };
        }
        break;
        
      case 'update_work_history':
        if (!body.scheduleId || !body.workHistoryUpdate) {
          return NextResponse.json({
            success: false,
            message: 'Work history update requires scheduleId and workHistoryUpdate'
          }, { status: 400 });
        }
        
        // Find the existing work history entry by scheduleId
        const workHistoryIndex = existingRecord.workHistory.findIndex(
          (entry: any) => entry.scheduleId === body.scheduleId && entry.type === 'maintenance'
        );
        
        if (workHistoryIndex === -1) {
          console.warn(`Work history entry not found for schedule ${body.scheduleId}`);
          return NextResponse.json({
            success: false,
            message: `Work history entry not found for schedule ${body.scheduleId}`
          }, { status: 404 });
        }
        
        // Prepare the update operation for the specific array element
        const arrayUpdateFields: any = {};
        
        // Update specific fields in the work history entry
        if (body.workHistoryUpdate.status) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.status`] = body.workHistoryUpdate.status;
        }
        if (body.workHistoryUpdate.date) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.date`] = body.workHistoryUpdate.date;
        }
        if (body.workHistoryUpdate.duration) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.duration`] = body.workHistoryUpdate.duration;
        }
        if (body.workHistoryUpdate.recordId) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.recordId`] = body.workHistoryUpdate.recordId;
        }
        if (body.workHistoryUpdate.description) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.description`] = body.workHistoryUpdate.description;
        }
        if (body.workHistoryUpdate.completedDate) {
          arrayUpdateFields[`workHistory.${workHistoryIndex}.completedDate`] = body.workHistoryUpdate.completedDate;
        }
        
        updateOperation = {
          $set: {
            ...arrayUpdateFields,
            updatedAt: new Date()
          }
        };
        
        // Update performance metrics only if task is being completed (status was pending, now completed)
        const currentEntry = existingRecord.workHistory[workHistoryIndex];
        const wasCompleted = currentEntry.status === 'completed';
        const nowCompleted = body.workHistoryUpdate.status === 'completed';
        
        if (!wasCompleted && nowCompleted && body.metricsUpdate) {
          const currentMetrics = existingRecord.performanceMetrics;
          const metricsUpdate: any = {};
          
          if (body.metricsUpdate.totalTasksCompleted) {
            metricsUpdate['performanceMetrics.totalTasksCompleted'] = 
              currentMetrics.totalTasksCompleted + body.metricsUpdate.totalTasksCompleted;
          }
          
          if (body.metricsUpdate.maintenanceCompleted) {
            metricsUpdate['performanceMetrics.maintenanceCompleted'] = 
              currentMetrics.maintenanceCompleted + body.metricsUpdate.maintenanceCompleted;
          }
          
          if (body.metricsUpdate.totalWorkHours) {
            metricsUpdate['totalWorkHours'] = 
              existingRecord.totalWorkHours + body.metricsUpdate.totalWorkHours;
          }
          
          if (body.metricsUpdate.lastActivityDate) {
            metricsUpdate['performanceMetrics.lastActivityDate'] = body.metricsUpdate.lastActivityDate;
          }
          
          // Calculate efficiency and update scores
          const newTotalTasks = metricsUpdate['performanceMetrics.totalTasksCompleted'] || currentMetrics.totalTasksCompleted;
          const newCompletedTasks = newTotalTasks; // Assuming all tracked tasks are completed
          metricsUpdate['performanceMetrics.efficiency'] = newTotalTasks > 0 ? Math.round((newCompletedTasks / newTotalTasks) * 100) : 0;
          
          // Update productivity score (simple calculation based on tasks completed)
          metricsUpdate['productivityScore'] = Math.min(100, Math.round((newTotalTasks / 10) * 100));
          
          // Update reliability score (based on completion rate)
          metricsUpdate['reliabilityScore'] = metricsUpdate['performanceMetrics.efficiency'] || currentMetrics.efficiency;
          
          updateOperation.$set = { ...updateOperation.$set, ...metricsUpdate };
        }
        break;
        
      case 'add_work_history':
        console.log('✅ PERFORMANCE API PATCH - Processing add_work_history action');
        console.log('📋 PERFORMANCE API PATCH - Work history data received:', data);
        
        if (!data || !data.type || !data.title) {
          console.log('❌ PERFORMANCE API PATCH - Invalid work history data:', { 
            hasData: !!data, 
            hasType: !!data?.type, 
            hasTitle: !!data?.title 
          });
          return NextResponse.json({
            success: false,
            message: 'Work history entry must have type and title'
          }, { status: 400 });
        }
        
        const workEntry: WorkHistoryEntry = {
          type: data.type,
          title: data.title,
          description: data.description,
          assetName: data.assetName,
          status: data.status || 'pending',
          date: data.date || new Date().toISOString(),
          duration: data.duration,
          scheduleId: data.scheduleId,
          recordId: data.recordId,
          assignmentRole: data.assignmentRole
        };
        
        console.log('📝 PERFORMANCE API PATCH - Work entry created:', workEntry);
        
        updateOperation = {
          $push: { workHistory: workEntry },
          $set: { updatedAt: new Date() }
        };
        
        // Update performance metrics based on work type
        console.log('🔍 PERFORMANCE API PATCH - Checking if should update metrics, status:', data.status);
        if (data.status === 'completed') {
          console.log('✅ PERFORMANCE API PATCH - Status is completed, updating metrics...');
          const metricsUpdate: any = {
            'performanceMetrics.totalTasksCompleted': existingRecord.performanceMetrics.totalTasksCompleted + 1,
            'performanceMetrics.lastActivityDate': new Date().toISOString()
          };
          
          console.log('🔍 PERFORMANCE API PATCH - Work type for metrics update:', data.type);
          switch (data.type) {
            case 'maintenance':
              console.log('🔧 PERFORMANCE API PATCH - Updating maintenance metrics');
              metricsUpdate['performanceMetrics.maintenanceCompleted'] = 
                existingRecord.performanceMetrics.maintenanceCompleted + 1;
              break;
            case 'safety-inspection':
              console.log('🛡️ PERFORMANCE API PATCH - Updating safety inspection metrics');
              metricsUpdate['performanceMetrics.safetyInspectionsCompleted'] = 
                existingRecord.performanceMetrics.safetyInspectionsCompleted + 1;
              break;
            case 'ticket':
              console.log('🎫 PERFORMANCE API PATCH - Updating ticket metrics');
              metricsUpdate['performanceMetrics.ticketsResolved'] = 
                existingRecord.performanceMetrics.ticketsResolved + 1;
              break;
            case 'daily-log':
              metricsUpdate['performanceMetrics.dailyLogEntries'] = 
                existingRecord.performanceMetrics.dailyLogEntries + 1;
              break;
          }
          
          updateOperation.$set = { ...updateOperation.$set, ...metricsUpdate };
        }
        break;
        
      case 'add_asset_assignment':
        if (!data || !data.assetName || !data.role) {
          return NextResponse.json({
            success: false,
            message: 'Asset assignment must have assetName and role'
          }, { status: 400 });
        }
        
        const assetAssignment: AssetAssignment = {
          assetName: data.assetName,
          assetId: data.assetId,
          assignedDate: data.assignedDate || new Date().toISOString(),
          status: data.status || 'active',
          role: data.role,
          notes: data.notes
        };
        
        updateOperation = {
          $push: { assetAssignments: assetAssignment },
          $set: { updatedAt: new Date() }
        };
        
        // Add to current assignments if active
        if (data.status === 'active' && data.assetId) {
          updateOperation.$addToSet = { currentAssignments: data.assetId };
        }
        break;
        
      case 'update_current_assignments':
        updateOperation = {
          $set: { 
            currentAssignments: data.currentAssignments || [],
            updatedAt: new Date()
          }
        };
        break;
        
      default:
        return NextResponse.json({
          success: false,
          message: 'Invalid action specified'
        }, { status: 400 });
    }
    
    // Apply the update
    console.log('💾 PERFORMANCE API PATCH - Applying database update with operation:', updateOperation);
    const updatedRecord = await PerformanceModel.findOneAndUpdate(
      { employeeId },
      updateOperation,
      { new: true, lean: true }
    ) as any;
    
    console.log('✅ PERFORMANCE API PATCH - Database update successful:', {
      employeeId: updatedRecord?.employeeId,
      employeeName: updatedRecord?.employeeName,
      newWorkHistoryCount: updatedRecord?.workHistory?.length || 0,
      totalTasksCompleted: updatedRecord?.performanceMetrics?.totalTasksCompleted || 0,
      safetyInspectionsCompleted: updatedRecord?.performanceMetrics?.safetyInspectionsCompleted || 0
    });
    
    return NextResponse.json({
      success: true,
      data: updatedRecord,
      message: `Performance record updated successfully (${action})`
    }, { status: 200 });
    
  }
});

// DELETE - Remove performance record
export const DELETE = withAuth<{ params: Promise<{ employeeId: string }> }>(async ({ request, user, context, canAccess }) => {
  {
    
    const { employeeId } = await context.params;
    
    // Check if user has permission to delete (super admin only)
    if (!user || user.accessLevel !== 'super_admin') {
      return NextResponse.json({
        success: false,
        message: 'Access denied. Only super admin can delete performance records.'
      }, { status: 403 });
    }
    
    const deletedRecord = await PerformanceModel.findOneAndDelete({ employeeId });
    
    if (!deletedRecord) {
      return NextResponse.json({
        success: false,
        message: 'Performance record not found'
      }, { status: 404 });
    }
    
    return NextResponse.json({
      success: true,
      message: 'Performance record deleted successfully'
    }, { status: 200 });
    
  }
});
