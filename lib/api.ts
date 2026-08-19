const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

// Carries the HTTP status so callers can branch on it (a 403 must say "no permission",
// not "network error"). `message` is unchanged, so callers reading only .message still work.
export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];
  /** The parsed error envelope, for callers that read fields beyond `message` (e.g. `errors[]`). */
  readonly body: any;

  constructor(message: string, status: number, details: string[] = [], body: any = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.body = body;
  }
}

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;

    // Get auth token from localStorage
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null;

    // A FormData body MUST NOT carry a hand-set Content-Type: the browser has to add its own
    // `multipart/form-data; boundary=...`, and forcing application/json makes the server read an
    // empty body. Every upload site would break the moment it routed through here.
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

    // `...options` FIRST. It used to come last, which meant a caller passing `{ headers }` replaced
    // this whole object — dropping the Authorization header and the JSON content type with it. No
    // caller does that today, so this was latent, not live. Per-key overrides still work: a caller's
    // own headers are merged inside, last, so deliberately setting one is unaffected.
    const config: RequestInit = {
      ...options,
      headers: {
        ...(!isFormData && { 'Content-Type': 'application/json' }),
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const baseMessage = errorData.message || `HTTP error! status: ${response.status}`;
        // Approval/validation failures carry the actionable reason in `details`
        const detailList = Array.isArray(errorData.details) ? errorData.details : [];
        const details = detailList.length ? ` — ${detailList.join('; ')}` : '';
        throw new ApiError(`${baseMessage}${details}`, response.status, detailList, errorData);
      }

      return await response.json();
    } catch (error) {
      console.error(`API Error for ${endpoint}:`, error);
      throw error;
    }
  }

  // GET request
  async get<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  // A FormData body is passed through untouched — serializing it would send the literal "{}".
  private encodeBody(data?: any): BodyInit | undefined {
    if (data === undefined || data === null) return undefined;
    if (typeof FormData !== 'undefined' && data instanceof FormData) return data;
    return JSON.stringify(data);
  }

  // POST request
  async post<T>(endpoint: string, data?: any, options: RequestInit = {}): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: this.encodeBody(data),
    });
  }

  // PUT request
  async put<T>(endpoint: string, data?: any, options: RequestInit = {}): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: this.encodeBody(data),
    });
  }

  // PATCH request
  async patch<T>(endpoint: string, data?: any, options: RequestInit = {}): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: this.encodeBody(data),
    });
  }

  // DELETE request
  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

// Create and export the API client instance
export const apiClient = new ApiClient(API_BASE_URL);

// Export the base URL for use in other files
export { API_BASE_URL }; 