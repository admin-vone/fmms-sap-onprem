import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers'
import { SERVER_BASE_URL as API_BASE_URL } from '@/lib/http/server-url';
import { authHeader } from '@/lib/http/bearer';


export const POST = withAuth(async ({ request, user }) => {
  {

    // Get request body
    const body = await request.json()
    
    // Forward to backend API
    const response = await fetch(`${API_BASE_URL}/api/assets/bulk-import`, {
      method: 'POST',
      headers: {
        // Express authenticates on the Bearer token (lib/http/bearer.ts).
        ...authHeader(request),
        'Content-Type': 'application/json',
        // Add department filtering if needed
        ...(user.department && { 'X-User-Department': user.department }),
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const errorText = await response.text()
      return NextResponse.json({ 
        success: false, 
        message: `Backend API error: ${response.status}`,
        error: errorText 
      }, { status: response.status })
    }

    const data = await response.json()
    
    return NextResponse.json(data)
  }
}); 