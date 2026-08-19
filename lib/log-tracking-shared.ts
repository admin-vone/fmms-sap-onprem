import { LogTrackingModule, LogTrackingAction } from "@/types/log-tracking"

/**
 * Shared by the server logger (`log-tracking.ts`) and the client API layer
 * (`log-tracking-client.ts`) — this module stays free of models and of the
 * "use client" directive so both tiers can import it.
 */
export function getActionDescription(
  action: LogTrackingAction,
  entityName: string,
  module: LogTrackingModule,
  fieldsChanged?: Array<{ field: string; oldValue: any; newValue: any; fieldDisplayName?: string }>
): string {
  const moduleLabel = module.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase());

  switch (action) {
    case 'create':
      return `Created ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'update':
      if (fieldsChanged && fieldsChanged.length > 0) {
        const fieldNames = fieldsChanged.map(f => f.fieldDisplayName || f.field).slice(0, 3).join(', ');
        const remaining = fieldsChanged.length > 3 ? ` and ${fieldsChanged.length - 3} more` : '';
        return `Updated ${moduleLabel.toLowerCase()}: ${entityName} (Changed: ${fieldNames}${remaining})`;
      }
      return `Updated ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'delete':
      return `Deleted ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'status_change':
      return `Changed status of ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'assign':
      return `Assigned ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'unassign':
      return `Unassigned ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'approve':
      return `Approved ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'reject':
      return `Rejected ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'complete':
      return `Completed ${moduleLabel.toLowerCase()}: ${entityName}`;
    case 'cancel':
      return `Cancelled ${moduleLabel.toLowerCase()}: ${entityName}`;
    default:
      return `Performed ${action} on ${moduleLabel.toLowerCase()}: ${entityName}`;
  }
}
