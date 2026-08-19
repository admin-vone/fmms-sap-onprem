import { NextResponse } from 'next/server';
import { SERVER_BASE_URL as SERVER_API_URL } from '@/lib/http/server-url';
import { withAuth } from '@/lib/http/with-auth';


export const GET = withAuth(async ({ request, scopeParams }) => {
  const { searchParams } = new URL(request.url);

  // `scopeParams` FORCES the department for non-super-admins. This previously only DEFAULTED it
  // (`if (!searchParams.has('department'))`), so an explicit `?department=Other` passed straight
  // through to Express and returned another department's employee records — name, email, phone —
  // to any authenticated user, including a normal_user.
  const queryString = scopeParams(searchParams).toString();
  const url = `${SERVER_API_URL}/api/employees${queryString ? `?${queryString}` : ''}`;

  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '') ||
                request.cookies.get('auth-token')?.value;

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
      { status: 401 }
    );
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    return NextResponse.json(
      { success: false, message: errorData.message || 'Failed to fetch employees' },
      { status: response.status }
    );
  }

  const data = await response.json();
  return NextResponse.json(data);
}, { connect: false });

export const POST = withAuth(async ({ request, user }) => {
  // Role gate — distinct from the department rule: a normal_user may not create employees at all.
  if (user.accessLevel !== 'super_admin' && user.accessLevel !== 'department_admin') {
    return NextResponse.json(
      { success: false, message: 'Unauthorized - Insufficient permissions to create employees' },
      { status: 403 }
    );
  }

  const body = await request.json();

  // Apply department restrictions based on access level
  if (user.accessLevel === 'department_admin') {
    // Department admin can only create employees in their own department
    body.department = user.department;
  } else if (user.accessLevel === 'super_admin') {
    // Super admin can create employees in any department, but department must be specified
    if (!body.department) {
      return NextResponse.json(
        { success: false, message: 'Department is required for employee creation' },
        { status: 400 }
      );
    }
  }

  // Validate that password is provided for security
  if (!body.password) {
    return NextResponse.json(
      { success: false, message: 'Password is required for employee creation. Please provide a secure password.' },
      { status: 400 }
    );
  }

  // Set default access level if not provided
  if (!body.accessLevel) {
    body.accessLevel = 'normal_user';
  }

  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '') ||
                request.cookies.get('auth-token')?.value;

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
      { status: 401 }
    );
  }

  const response = await fetch(`${SERVER_API_URL}/api/employees`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-user-id': user.id,
      'x-user-email': user.email,
      'x-user-department': user.department,
      'x-user-access-level': user.accessLevel,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    return NextResponse.json(
      { success: false, message: errorData.message || 'Failed to create employee' },
      { status: response.status }
    );
  }

  const data = await response.json();
  return NextResponse.json(data);
}, { connect: false }); 