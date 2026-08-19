import { apiClient } from "@/lib/api"
import type {
  Ticket,
  TicketFilters,
  TicketApiResponse,
} from "@/types/ticket"

/**
 * `apiClient` THROWS on a non-2xx response; every function here has always resolved with
 * `{ success: false, error }` instead, and the callers branch on that. This shim keeps that
 * contract while the transport (auth header, error envelope) lives in one place.
 */
const settle = async (
  call: () => Promise<TicketApiResponse>,
  context: string
): Promise<TicketApiResponse> => {
  try {
    return await call()
  } catch (error) {
    console.error(`Error ${context}:`, error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}

const query = (params: object): string => {
  const searchParams = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value.toString())
    }
  })

  return searchParams.toString()
}

export const ticketsApi = {
  getTickets: (filters: TicketFilters = {}): Promise<TicketApiResponse> =>
    settle(() => apiClient.get<TicketApiResponse>(`/tickets?${query(filters)}`), 'fetching tickets'),

  getTicketById: (id: string): Promise<TicketApiResponse> =>
    settle(() => apiClient.get<TicketApiResponse>(`/tickets/${id}`), 'fetching ticket'),

  createTicket: (ticketData: Partial<Ticket>): Promise<TicketApiResponse> =>
    settle(() => apiClient.post<TicketApiResponse>('/tickets', ticketData), 'creating ticket'),

  updateTicket: (id: string, updates: Partial<Ticket>): Promise<TicketApiResponse> =>
    settle(() => apiClient.put<TicketApiResponse>(`/tickets/${id}`, updates), 'updating ticket'),

  updateTicketStatus: (id: string, status: string, remarks?: string): Promise<TicketApiResponse> =>
    settle(
      () => apiClient.patch<TicketApiResponse>(`/tickets/${id}/status`, { status, remarks }),
      'updating ticket status'
    ),

  assignTicket: (
    id: string,
    assignedUsers: string[],
    assignedDepartments: string[],
    remarks?: string
  ): Promise<TicketApiResponse> =>
    settle(
      () => apiClient.patch<TicketApiResponse>(`/tickets/${id}/assign`, {
        assignedUsers,
        assignedDepartments,
        remarks,
      }),
      'assigning ticket'
    ),

  addActivityLog: (
    id: string,
    remarks: string,
    duration?: number,
    action?: string
  ): Promise<TicketApiResponse> =>
    settle(
      () => apiClient.post<TicketApiResponse>(`/tickets/${id}/activity`, { remarks, duration, action }),
      'adding activity log'
    ),

  deleteTicket: (id: string): Promise<TicketApiResponse> =>
    settle(() => apiClient.delete<TicketApiResponse>(`/tickets/${id}`), 'deleting ticket'),

  // Removed 2 Aug 2026: `getTicketsByDepartment`, `getTicketsByAsset`, `getMyTickets` and
  // `getTicketStats`. All four had ZERO consumers, and none of the routes they called exists —
  // `/tickets/stats` fell through to `app/api/tickets/[id]/route.ts` with `id="stats"` and returned
  // a 500 for every role. Dead code whose only possible effect was a server error.

  verifyTicket: (id: string, adminNotes?: string): Promise<TicketApiResponse> =>
    settle(
      () => apiClient.patch<TicketApiResponse>(`/tickets/${id}/verify`, { adminNotes }),
      'verifying ticket'
    ),

  approveStatus: (id: string, action: 'approve' | 'reject', remarks?: string): Promise<TicketApiResponse> =>
    settle(
      () => apiClient.patch<TicketApiResponse>(`/tickets/${id}/approve-status`, { action, remarks }),
      'approving status'
    ),
}
