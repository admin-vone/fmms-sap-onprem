import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { SERVER_BASE_URL } from '@/lib/http/server-url';

// Base URL for the backend server

type DepartmentAssetsResult =
  | { ok: true; assets: any[] }
  | { ok: false; status: number; message?: string };

const toDailyLogAsset = (asset: any) => ({
  _id: asset.id,
  assetName: asset.assetName,
  category: asset.category,
  condition: asset.condition || 'good',
  statusText: asset.statusText || asset.serviceStatus || 'Operational'
});

/**
 * The activity form's asset picker needs every asset in the department, and the
 * assets list caps page size — so walk the pages. An upstream failure on any page
 * aborts and is surfaced with its own status, as the single-shot fetch did.
 */
async function fetchAllDepartmentAssets(
  departmentName: string,
  headers: Record<string, string>
): Promise<DepartmentAssetsResult> {
  let failure: { status: number; message?: string } | null = null;

  const assets = await fetchAllPages<any>(async (page, limit) => {
    if (failure) return { items: [], totalPages: 1 };

    const response = await fetch(
      `${SERVER_BASE_URL}/api/assets?department=${encodeURIComponent(departmentName)}&page=${page}&limit=${limit}`,
      { method: 'GET', headers }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      failure = { status: response.status, message: errorData.message };
      return { items: [], totalPages: 1 };
    }

    const json = await response.json();
    return {
      items: json.data?.assets ?? [],
      totalPages: json.data?.pagination?.totalPages ?? 1,
    };
  });

  const failed = failure as { status: number; message?: string } | null;
  return failed ? { ok: false, ...failed } : { ok: true, assets };
}

export const GET = withAuth<{ params: Promise<{ departmentId: string }> }>(async ({ request, user, context }) => {
  {
    const { departmentId } = await context.params;

    if (!departmentId) {
      return NextResponse.json(
        { success: false, message: 'Department ID is required' },
        { status: 400 }
      );
    }

    // Extract JWT token from the request
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '') || 
                  request.cookies.get('auth-token')?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required', code: 'NO_TOKEN' },
        { status: 401 }
      );
    }

    
    // First, get the department name from departments API
    const departmentsHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };

    // Add user context headers
    departmentsHeaders['x-user-id'] = user.id;
    departmentsHeaders['x-user-name'] = user.name;
    departmentsHeaders['x-user-email'] = user.email;
    departmentsHeaders['x-user-department'] = user.department;
    departmentsHeaders['x-user-role'] = user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician';

    // Get department details to get the department name
    const departmentResponse = await fetch(`${SERVER_BASE_URL}/api/departments/${departmentId}`, {
      method: 'GET',
      headers: departmentsHeaders,
    });

    if (!departmentResponse.ok) {
      // If we can't find the department, try to get all departments and find by ID
      const allDepartmentsResponse = await fetch(`${SERVER_BASE_URL}/api/departments`, {
        method: 'GET',
        headers: departmentsHeaders,
      });

      if (!allDepartmentsResponse.ok) {
        return NextResponse.json(
          { success: false, message: 'Failed to fetch department information' },
          { status: 404 }
        );
      }

      const departmentsData = await allDepartmentsResponse.json();
      const department = departmentsData.data?.departments?.find((dept: any) => dept.id === departmentId);
      
      if (!department) {
        return NextResponse.json(
          { success: false, message: 'Department not found' },
          { status: 404 }
        );
      }

      // Now get assets for this department by name
      const assetsHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      };

      // Add user context headers
      assetsHeaders['x-user-id'] = user.id;
      assetsHeaders['x-user-name'] = user.name;
      assetsHeaders['x-user-email'] = user.email;
      assetsHeaders['x-user-department'] = user.department;
      assetsHeaders['x-user-role'] = user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician';

      const assetsResult = await fetchAllDepartmentAssets(department.name, assetsHeaders);

      if (!assetsResult.ok) {
        return NextResponse.json(
          { success: false, message: assetsResult.message || 'Failed to fetch assets' },
          { status: assetsResult.status }
        );
      }

      return NextResponse.json({
        success: true,
        data: assetsResult.assets.map(toDailyLogAsset),
        message: 'Assets retrieved successfully'
      }, { status: 200 });

    } else {
      // We got the department details successfully
      const departmentData = await departmentResponse.json();
      const departmentName = departmentData.data?.name;

      if (!departmentName) {
        return NextResponse.json(
          { success: false, message: 'Invalid department data' },
          { status: 400 }
        );
      }

      // Now get assets for this department by name
      const assetsHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      };

      // Add user context headers
      assetsHeaders['x-user-id'] = user.id;
      assetsHeaders['x-user-name'] = user.name;
      assetsHeaders['x-user-email'] = user.email;
      assetsHeaders['x-user-department'] = user.department;
      assetsHeaders['x-user-role'] = user.role === 'super_admin' ? 'admin' : user.role === 'department_admin' ? 'manager' : 'technician';

      const assetsResult = await fetchAllDepartmentAssets(departmentName, assetsHeaders);

      if (!assetsResult.ok) {
        return NextResponse.json(
          { success: false, message: assetsResult.message || 'Failed to fetch assets' },
          { status: assetsResult.status }
        );
      }

      return NextResponse.json({
        success: true,
        data: assetsResult.assets.map(toDailyLogAsset),
        message: 'Assets retrieved successfully'
      }, { status: 200 });
    }

  }
});
