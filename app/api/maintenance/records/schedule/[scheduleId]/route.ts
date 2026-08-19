import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers'
import MaintenanceChecklistData from '@/models/MaintenanceChecklistData'
import { connectToDatabase } from '@/lib/mongodb'
import { SERVER_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';

// Base URL for the backend server

export const GET = withAuth<{ params: Promise<{ scheduleId: string }> }>(async ({ request, user, context, scopeParams }) => {
  {
    const { scheduleId } = await context.params
    const { searchParams } = new URL(request.url)


    // Build query parameters for backend
    const queryParams = new URLSearchParams()
    queryParams.append('scheduleId', scheduleId)
    
    // Forward any additional query parameters
    searchParams.forEach((value, key) => {
      if (key !== 'scheduleId') { // scheduleId is already handled
        queryParams.append(key, value)
      }
    })

    // Add department filter for non-super-admin users
    scopeParams(queryParams);

    const url = `${SERVER_BASE_URL}/api/maintenance/records?${queryParams.toString()}`

    // Forward request to backend server
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...authHeader(request),
        'Content-Type': 'application/json',
        'X-User-Department': user.department || 'General',
        'X-User-Name': user.name || 'Unknown User',
        'X-User-Role': user.role || 'user',
      },
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      return NextResponse.json(
        { 
          success: false, 
          message: errorData.message || 'Failed to fetch maintenance records for schedule' 
        },
        { status: response.status }
      )
    }

    const data = await response.json()
    
    // Ensure department field is populated and filter by scheduleId
    if (data.success && data.data && data.data.records) {
      const filteredRecords = data.data.records
        .filter((record: any) => record.scheduleId === scheduleId)
        .map((record: any) => ({
          ...record,
          department: record.department || user.department || 'General'
        }))
      
      data.data.records = filteredRecords
      data.data.total = filteredRecords.length
      
      console.log(`📋 Found ${filteredRecords.length} maintenance records for schedule ${scheduleId}`)
    }

    // Retrieve checklist data from local database for schedule records
    if (data.success && data.data && data.data.records) {
      try {
        await connectToDatabase();
        
        // Get all record IDs
        const recordIds = data.data.records.map((record: any) => record.id);
        
        // Fetch checklist data for all records in one query
        const checklistDataList = await MaintenanceChecklistData.find({
          recordId: { $in: recordIds }
        }).lean();
        
        // Create a map for quick lookup
        const checklistDataMap = new Map();
        checklistDataList.forEach((item: any) => {
          checklistDataMap.set(item.recordId, item);
        });
        
        // Merge checklist data with each record
        data.data.records = data.data.records.map((record: any) => {
          const localChecklistData = checklistDataMap.get(record.id);
          
          if (localChecklistData) {
            // Merge local checklist data
            record.generalChecklist = localChecklistData.generalChecklist || [];
            record.partsStatus = record.partsStatus?.map((part: any) => {
              const localPart = localChecklistData.partsStatus?.find((p: any) => p.partId === part.partId);
              if (localPart) {
                return {
                  ...part,
                  checklistItems: localPart.checklistItems || []
                };
              }
              return part;
            }) || [];
            record._checklistDataSource = 'local_database';
          } else {
            // Ensure empty arrays exist
            if (!record.generalChecklist) record.generalChecklist = [];
            if (!record.categoryResults) record.categoryResults = [];
            record._checklistDataMissing = true;
            record._checklistDataSource = 'missing';
          }
          
          return record;
        });
        
      } catch (dbError) {
        console.error('Failed to retrieve checklist data from local database:', dbError);
        
        // Fallback: ensure empty arrays exist
        data.data.records = data.data.records.map((record: any) => {
          if (!record.generalChecklist) record.generalChecklist = [];
          if (!record.categoryResults) record.categoryResults = [];
          record._checklistDataMissing = true;
          record._checklistDataSource = 'error';
          return record;
        });
      }
    }
    
    return NextResponse.json(data, { status: 200 })

  }
});
