import { apiClient } from './api';
import type { ChecklistModule } from './constants/checklists';

export type { ChecklistModule };

export interface ChecklistItem {
  id: string;
  text: string;
  module: ChecklistModule;
  department: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistListResponse {
  success: boolean;
  data: {
    checklists: ChecklistItem[];
    total: number;
    /** True when the response hit the server's row cap — the page says so rather than truncating silently. */
    capped: boolean;
  };
  message: string;
}

export interface ChecklistFilters {
  module?: ChecklistModule;
  department?: string;
  search?: string;
}

export interface AddChecklistItemsPayload {
  module: ChecklistModule;
  /** The SCHEDULE's department, not the caller's — a super admin writes to the library they are editing. */
  department: string;
  items: string[];
}

export const checklistsApi = {
  getAll: async (filters: ChecklistFilters = {}): Promise<ChecklistListResponse> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.append(key, String(value));
    });
    const qs = params.toString();
    return apiClient.get<ChecklistListResponse>(qs ? `/checklists?${qs}` : '/checklists');
  },

  create: async (payload: AddChecklistItemsPayload) =>
    apiClient.post<{ success: boolean; data: { added: number; submitted: number }; message: string }>(
      '/checklists',
      payload,
    ),

  /** `module` is optional and moves the line between the maintenance and safety pools. */
  update: async (id: string, updates: { text: string; module?: ChecklistModule }) =>
    apiClient.put<{ success: boolean; data: ChecklistItem; message: string }>(`/checklists/${id}`, updates),

  delete: async (id: string) =>
    apiClient.delete<{ success: boolean; message: string }>(`/checklists/${id}`),
};
