import { NextRequest, NextResponse } from 'next/server'
import Employee from '@/models/Employee';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers'
import { SERVER_BASE_URL as SERVER_API_URL } from '@/lib/http/server-url';


export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context, canAccess }) => {
  {

    const { id } = await context.params

    // Department guard: this route proxies to Express, which does NOT scope by department, so a
    // Production user could read a Maintenance employee's record by id. Resolve the TARGET's
    // department and apply the same rule the sibling `details` route already applies. A missing
    // employee is left to the proxy so the existing 404 behaviour is unchanged.
    const target = await Employee.findById(id).select('department').lean() as any;
    if (target && !canAccess(target.department)) {
      return NextResponse.json(
        { success: false, message: 'Access denied - You can only view employees from your department' },
        { status: 403 }
      );
    }
    const { searchParams } = new URL(request.url)
    
    // Get query parameters
    const queryString = searchParams.toString()

    const url = `${SERVER_API_URL}/api/employees/${id}/work-history${queryString ? `?${queryString}` : ''}`

    const token = request.headers.get('authorization')?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'x-user-id': user.id,
        'x-user-email': user.email,
        'x-user-department': user.department || '',
        'x-user-role': user.role || 'user',
      },
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: data.message || 'Failed to fetch employee work history' },
        { status: response.status }
      )
    }

    return NextResponse.json(data)
  }
});