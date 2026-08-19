"use client"

import { 
  LogTrackingModule, 
  LogTrackingAction, 
  LogTrackingEntry,
  LogTrackingApiResponse
} from "@/types/log-tracking"

/**
 * Get log tracking entries for a specific module and entity (Client-side)
 */
export async function getLogEntries(
  /** Omit for the cross-module audit view; the 5 per-module tabs still pass one. */
  module?: LogTrackingModule,
  entityId?: string,
  options: {
    action?: LogTrackingAction | 'all';
    userId?: string;
    limit?: number;
    page?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    /** super_admin only — the API ignores these for everyone else, it does not widen their scope. */
    department?: string;
    userAccessLevel?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}
): Promise<LogTrackingApiResponse> {
  try {
    const token = localStorage.getItem('auth-token');
    
    // Build query parameters
    const params = new URLSearchParams({
      limit: (options.limit || 50).toString(),
      page: (options.page || 1).toString(),
      sortBy: options.sortBy || 'createdAt',
      sortOrder: options.sortOrder || 'desc'
    });

    if (module) params.append('module', module);
    if (entityId) params.append('entityId', entityId);
    for (const k of ['department', 'userAccessLevel', 'dateFrom', 'dateTo'] as const) {
      const v = options[k];
      if (v) params.append(k, v);
    }
    if (options.action && options.action !== 'all') params.append('action', options.action);
    if (options.userId) params.append('userId', options.userId);

    const response = await fetch(`/api/log-tracking?${params.toString()}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
      },
    });

    const result = await response.json();
    
    if (!response.ok) {
      console.error('Failed to fetch log entries:', result);
      return { success: false, message: result.message };
    }

    return result;
  } catch (error) {
    console.error('Error fetching log entries:', error);
    return { success: false, message: 'Network error while fetching log entries' };
  }
}

/**
 * Helper function to format field values for display
 */
export function formatFieldValue(value: any): string {
  if (value === null || value === undefined) {
    return 'Empty';
  }
  
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : 'Empty';
  }
  
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  
  return String(value);
}

export { getActionDescription } from './log-tracking-shared';

/**
 * Helper function to get action icon based on action type
 */
export function getActionIcon(action: LogTrackingAction): string {
  switch (action) {
    case 'create':
      return '➕';
    case 'update':
      return '✏️';
    case 'delete':
      return '🗑️';
    case 'status_change':
      return '🔄';
    case 'assign':
      return '👤';
    case 'unassign':
      return '👤';
    case 'approve':
      return '✅';
    case 'reject':
      return '❌';
    case 'complete':
      return '✅';
    case 'cancel':
      return '⏸️';
    default:
      return '📝';
  }
}

/**
 * Helper function to get action color based on action type
 */
export function getActionColor(action: LogTrackingAction): string {
  switch (action) {
    case 'create':
      return 'text-green-600';
    case 'update':
      return 'text-blue-600';
    case 'delete':
      return 'text-red-600';
    case 'status_change':
      return 'text-purple-600';
    case 'assign':
    case 'unassign':
      return 'text-indigo-600';
    case 'approve':
    case 'complete':
      return 'text-green-600';
    case 'reject':
    case 'cancel':
      return 'text-red-600';
    default:
      return 'text-gray-600';
  }
}
