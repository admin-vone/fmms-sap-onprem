export interface Ticket {
  id: string;
  ticketId: string; // Auto-generated unique ticket ID like TKT-2025-000001
  priority: 'low' | 'medium' | 'high' | 'critical'; // Changed to lowercase to match backend
  loggedDateTime: string; // ISO date string
  loggedBy: string;
  reportedVia: 'Phone' | 'Email' | 'In-Person' | 'Mobile App' | 'Web Portal';
  company: string;
  department: string;
  area: string;
  inCharge: string;
  equipmentId?: string; // Asset ID (optional)
  
  // Time tracking fields (similar to daily activities)
  startTime?: string; // HH:MM format - When work started on ticket
  endTime?: string; // HH:MM format - When work ended on ticket  
  duration?: number; // Calculated duration in minutes
  durationType?: 'planned' | 'unplanned'; // Type of work - planned or unplanned
  attendingDate?: string; // ISO date string - The date when the ticket is/was attended
  timeTrackingHistory?: TicketTimeTrackingEntry[]; // History of time tracking changes
  asset?: {
    id: string;
    name: string;
    assetTag: string;
    type: string;
    location: string;
    department: string;
    status: string;
  }; // Asset details (populated from equipmentId)
  reviewedBy?: string;
  status: 'open' | 'in-progress' | 'pending' | 'completed' | 'cancelled' | 'verified';
  ticketCloseDate?: string; // ISO date string
  totalTime?: number; // Total time in hours
  
  // Verification and personnel tracking
  createdBy?: string; // Employee ID who created the ticket
  createdByName?: string; // Employee name who created the ticket
  attendedBy?: string; // Employee ID who is handling/attended the ticket
  attendedByName?: string; // Employee name who is handling/attended the ticket
  verifiedBy?: string; // Admin ID who verified the ticket
  verifiedByName?: string; // Admin name who verified the ticket
  verifiedAt?: string; // ISO date string when verified
  adminVerified?: boolean; // Whether ticket has been admin verified
  adminNotes?: string; // Admin verification notes
  
  // Report Type
  reportType: {
    service: boolean;
    maintenance: boolean;
    incident: boolean;
    breakdown: boolean;
  };
  
  // Main content
  subject: string;
  description: string;
  solution?: string;
  
  // Access control
  isOpenTicket: boolean; // If true, all departments can see this ticket
  assignedDepartments: string[];
  assignedUsers: string[];
  
  // Activity log
  activityLog: ActivityLogEntry[];
  
  // Activity history for personnel tracking
  activityHistory?: TicketActivityHistoryEntry[];
  
  // Metadata
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
  
  // Images
  images?: string[];
  
  // Videos
  videos?: string[];
  
  // Virtual fields (computed on frontend)
  timeSinceLogged?: string;
  
  // Status verification workflow
  statusApproval?: {
    pending: boolean;
    requestedStatus?: 'open' | 'in-progress' | 'pending' | 'completed' | 'cancelled';
    requestedBy?: string;
    requestedAt?: string;
    verifiedBy?: string;
    verifiedAt?: string;
  };
}

export interface ActivityLogEntry {
  date: string; // ISO date string
  duration?: number; // Duration in minutes
  loggedBy: string;
  remarks: string;
  action: 'Created' | 'Updated' | 'Assigned' | 'Comment' | 'Status Change' | 'Closed' | 'Work Started';
}

export interface TicketActivityHistoryEntry {
  timestamp: string; // ISO date string
  action: 'created' | 'status_updated' | 'assigned' | 'attended' | 'verified' | 'notes_added';
  performedBy: string; // Employee ID
  performedByName: string; // Employee name
  details: string; // Description of what was changed
  previousValue?: any; // Previous value (for updates)
  newValue?: any; // New value (for updates)
}

export interface TicketTimeTrackingEntry {
  timestamp: string; // ISO date string
  action: 'time_started' | 'time_ended' | 'duration_updated' | 'type_changed';
  performedBy: string; // Employee ID
  performedByName: string; // Employee name
  details: string; // Description of the time tracking change
  startTime?: string; // HH:MM format
  endTime?: string; // HH:MM format
  duration?: number; // Duration in minutes
  durationType?: 'planned' | 'unplanned';
  statusChange?: string; // Related status change if any
  remarks?: string; // Optional remarks for this time tracking entry
}

export interface TicketFormData {
  // Basic Information
  priority: 'low' | 'medium' | 'high' | 'critical'; // Changed to lowercase to match backend
  reportedVia: 'Phone' | 'Email' | 'In-Person' | 'Mobile App' | 'Web Portal';
  company: string;
  department: string;
  area: string;
  inCharge: string;
  equipmentId?: string;
  
  // Report Type
  reportType: {
    service: boolean;
    maintenance: boolean;
    incident: boolean;
    breakdown: boolean;
  };
  
  // Main content
  subject: string;
  description: string;
  solution?: string;
  
  // Time tracking fields
  startTime?: string; // HH:MM format
  endTime?: string; // HH:MM format  
  durationType?: 'planned' | 'unplanned';
  
  // Access control
  isOpenTicket: boolean;
  assignedDepartments: string[];
  assignedUsers: string[];
  
  // Images
  images?: string[];
  imageFiles?: File[];
  
  // Videos
  videos?: string[];
  videoFiles?: File[];
}

export interface TicketFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  priority?: string;
  department?: string;
  reportType?: string;
  assignedUser?: string;
  equipmentId?: string;
  isOpenTicket?: boolean;
  /** Planned vs unplanned work. On the model since day one; never filterable until now. */
  durationType?: 'planned' | 'unplanned';
  /** Inclusive date bounds on loggedDateTime. The API already honoured these; nothing sent them. */
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface TicketStats {
  total: number;
  byStatus: {
    open: number;
    inProgress: number;
    pending: number;
    completed: number;
    cancelled: number;
    verified: number;
  };
  byPriority: {
    high: number;
    critical: number;
  };
  byType: {
    service: number;
    maintenance: number;
    incident: number;
    breakdown: number;
  };
  recent: Partial<Ticket>[];
}

export interface TicketsResponse {
  tickets: Ticket[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalCount: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

export interface TicketApiResponse {
  success: boolean;
  data?: Ticket | TicketsResponse | TicketStats;
  message?: string;
  error?: string;
  errors?: string[];
}

export interface TicketsState {
  tickets: Ticket[];
  filteredTickets: Ticket[];
  currentTicket: Ticket | null;
  searchTerm: string;
  statusFilter: string;
  priorityFilter: string;
  departmentFilter: string;
  isLoading: boolean;
  isDialogOpen: boolean;
  stats: TicketStats | null;

  // Actions
  setTickets: (tickets: Ticket[]) => void;
  addTicket: (ticket: Omit<Ticket, "id" | "ticketId" | "createdAt" | "updatedAt">) => Promise<void>;
  updateTicket: (id: string, updates: Partial<Ticket>) => Promise<void>;
  deleteTicket: (id: string) => Promise<void>;
  setCurrentTicket: (ticket: Ticket | null) => void;
  setSearchTerm: (term: string) => void;
  setStatusFilter: (status: string) => void;
  setPriorityFilter: (priority: string) => void;
  setDepartmentFilter: (department: string) => void;
  setLoading: (loading: boolean) => void;
  setDialogOpen: (open: boolean) => void;
  filterTickets: () => void;
  fetchTickets: (filters?: TicketFilters) => Promise<void>;
  fetchTicketById: (id: string) => Promise<void>;
  fetchTicketStats: () => Promise<void>;
  updateTicketStatus: (id: string, status: string, remarks?: string) => Promise<void>;
  assignTicket: (id: string, assignedUsers: string[], assignedDepartments: string[], remarks?: string) => Promise<void>;
  addActivityLog: (id: string, remarks: string, duration?: number, action?: string) => Promise<void>;
  verifyTicket: (id: string, adminNotes?: string) => Promise<boolean>;
} 