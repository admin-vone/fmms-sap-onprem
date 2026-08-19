import { ILogTracking } from '@/models/LogTracking';

export type LogTrackingModule = 'parts' | 'assets' | 'tickets' | 'employees' | 'locations' | 'departments' | 'maintenance' | 'safety-inspection' | 'daily-log-activities' | 'meeting-minutes' | 'stock-transactions' | 'auth';

export type LogTrackingAction = 'create' | 'update' | 'delete' | 'status_change' | 'assign' | 'unassign' | 'approve' | 'reject' | 'complete' | 'cancel' | 'login_success' | 'login_failed' | 'logout' | 'access_denied';

export interface LogTrackingData {
  module: LogTrackingModule;
  entityId: string;
  entityName: string;
  action: LogTrackingAction;
  actionDescription: string;
  fieldsChanged?: Array<{
    field: string;
    oldValue: any;
    newValue: any;
    fieldDisplayName?: string;
  }>;
  reason?: string;
  relatedEntities?: Array<{
    module: string;
    entityId: string;
    entityName: string;
    relationship: string;
  }>;
  metadata?: Record<string, any>;
}

export interface LogTrackingEntry {
  id: string;
  module: LogTrackingModule;
  entityId: string;
  entityName: string;
  action: LogTrackingAction;
  actionDescription: string;
  userId: string;
  userName: string;
  userEmail: string;
  userDepartment: string;
  userAccessLevel: string;
  fieldsChanged: Array<{
    field: string;
    oldValue: any;
    newValue: any;
    fieldDisplayName?: string;
  }>;
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface LogTrackingApiResponse {
  success: boolean;
  data?: {
    logs: LogTrackingEntry[];
    pagination: {
      currentPage: number;
      totalPages: number;
      totalCount: number;
      limit: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
  };
  message: string;
  error?: string;
}

/**
 * Create a log tracking entry (Client-side)
 */
export async function createLogEntry(logData: LogTrackingData): Promise<{ success: boolean; error?: string }> {
  try {
    const token = localStorage.getItem('auth-token');
    
    const response = await fetch('/api/log-tracking', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
      },
      body: JSON.stringify(logData)
    });

    const result = await response.json();
    
    if (!response.ok) {
      console.error('Failed to create log entry:', result);
      return { success: false, error: result.message };
    }

    return { success: true };
  } catch (error) {
    console.error('Error creating log entry:', error);
    return { success: false, error: 'Network error while creating log entry' };
  }
}

/**
 * Create a log tracking entry (Server-side)
 * Use this function in API routes where you already have user context
 */
export async function createLogEntryServer(
  logData: LogTrackingData,
  userContext: {
    id: string;
    name: string;
    email: string;
    department: string;
    accessLevel: string;
  },
  metadata?: {
    ipAddress?: string;
    userAgent?: string;
    sessionId?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    console.log('📝 [LogTracking] - Creating server-side log entry');
    console.log('Log data:', { 
      module: logData.module, 
      entityId: logData.entityId, 
      action: logData.action 
    });
    console.log('User context:', userContext);

    // Import at function level to avoid module loading issues
    const connectDB = (await import('@/lib/mongodb')).default;
    const LogTracking = (await import('@/models/LogTracking')).default;
    
    // Connect to database
    await connectDB();
    console.log('🔗 [LogTracking] - Database connected');

    // Prepare log entry data
    const logEntryData = {
      module: logData.module,
      entityId: logData.entityId,
      entityName: logData.entityName,
      action: logData.action,
      actionDescription: logData.actionDescription,
      
      // User information from provided context
      userId: userContext.id,
      userName: userContext.name,
      userEmail: userContext.email,
      userDepartment: userContext.department,
      userAccessLevel: userContext.accessLevel,
      
      // Change details
      fieldsChanged: logData.fieldsChanged || [],
      
      // Metadata
      metadata: {
        ipAddress: metadata?.ipAddress || 'unknown',
        userAgent: metadata?.userAgent || 'unknown',
        sessionId: metadata?.sessionId,
        reason: logData.reason,
        relatedEntities: logData.relatedEntities || [],
        ...logData.metadata // Allow additional metadata
      }
    };

    // Create log entry
    console.log('💾 [LogTracking] - Creating log entry with data:', logEntryData);
    const logEntry = new LogTracking(logEntryData);
    const savedEntry = await logEntry.save();
    console.log('✅ [LogTracking] - Log entry saved successfully:', savedEntry._id);

    return { success: true };
  } catch (error) {
    console.error('❌ [LogTracking] - Error creating server-side log entry:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create log entry' };
  }
}


/**
 * Helper function to compare objects and generate field changes
 */
export function generateFieldChanges(
  oldData: Record<string, any>,
  newData: Record<string, any>,
  fieldMappings: Record<string, string> = {}
): Array<{ field: string; oldValue: any; newValue: any; fieldDisplayName?: string }> {
  const changes: Array<{ field: string; oldValue: any; newValue: any; fieldDisplayName?: string }> = [];

  // Get all unique keys from both objects
  const allKeys = new Set([...Object.keys(oldData), ...Object.keys(newData)]);

  for (const key of allKeys) {
    const oldValue = oldData[key];
    const newValue = newData[key];

    // Skip if values are the same (including undefined/null)
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) {
      continue;
    }

    // Skip internal fields
    if (key.startsWith('_') || key === 'createdAt' || key === 'updatedAt' || key === '__v') {
      continue;
    }

    changes.push({
      field: key,
      oldValue: oldValue,
      newValue: newValue,
      fieldDisplayName: fieldMappings[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())
    });
  }

  return changes;
}

export { getActionDescription } from './log-tracking-shared';
