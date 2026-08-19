import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import connectDB from '@/lib/mongodb'
import Employee from '@/models/Employee'
import { recordAuthEvent } from '@/lib/audit'
import { ALLOWED_EMAIL_DOMAINS_MESSAGE, isAllowedEmailDomain } from '@/lib/constants/email-domains'

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json()

    // Enhanced Validation
    if (!email || !password) {
      return NextResponse.json(
        {
          error: 'Missing credentials',
          details: 'Please enter both email and password',
          type: 'validation_error'
        },
        { status: 400 }
      )
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        {
          error: 'Invalid email format',
          details: 'Please enter a valid email address',
          type: 'validation_error'
        },
        { status: 400 }
      )
    }

    // Company domain validation. The list lives in ONE place — see lib/constants/email-domains.ts
    // for why (it was three divergent copies, and opening only this one left account creation shut).
    if (!isAllowedEmailDomain(email)) {
      return NextResponse.json(
        {
          error: 'Invalid email domain',
          details: ALLOWED_EMAIL_DOMAINS_MESSAGE,
          type: 'validation_error'
        },
        { status: 400 }
      )
    }

    // Connect to database
    await connectDB()

    // Find employee by email (allow any status - active, inactive, on-leave)
    const employee = await Employee.findOne({
      email: email.toLowerCase()
    })

    if (!employee) {
      // Awaited, not fire-and-forget: on a serverless-style runtime a floating promise can be killed
      // when the response returns, which would drop exactly the events an attack generates.
      await recordAuthEvent({ action: 'login_failed', email, reason: 'no such account', request })
      return NextResponse.json(
        {
          error: 'Account not found',
          details: 'No employee account found with this email. Please check your email or contact your administrator.',
          type: 'user_not_found',
          suggestion: 'contact_admin'
        },
        { status: 401 }
      )
    }

    // Check password using the employee model method
    const isPasswordValid = await employee.comparePassword(password)
    if (!isPasswordValid) {
      await recordAuthEvent({
        action: 'login_failed', email, reason: 'invalid password', request,
        userId: employee._id?.toString(), userName: employee.name,
        department: employee.department, accessLevel: employee.accessLevel,
      })
      return NextResponse.json(
        {
          error: 'Incorrect password',
          details: 'The password you entered is incorrect. Please try again.',
          type: 'invalid_password'
        },
        { status: 401 }
      )
    }

    // Checked AFTER the password, so this cannot be used to enumerate which accounts are
    // deactivated. The old comment above said "allow any status" — offboarding an employee through
    // the UI had no effect on their access at all. `on-leave` stays allowed (owner ruling).
    if (employee.status === 'inactive') {
      await recordAuthEvent({
        action: 'login_failed', email, reason: 'account inactive', request,
        userId: employee._id?.toString(), userName: employee.name,
        department: employee.department, accessLevel: employee.accessLevel,
      })
      return NextResponse.json(
        {
          error: 'Account is inactive',
          details: 'This account has been deactivated. Please contact your administrator.',
          type: 'account_inactive'
        },
        { status: 403 }
      )
    }

    // Update last login (using updateOne to avoid validation)
    await Employee.updateOne(
      { _id: employee._id },
      { $set: { lastLoginAt: new Date() } }
    )

    await recordAuthEvent({
      action: 'login_success', email, request,
      userId: employee._id?.toString(), userName: employee.name,
      department: employee.department, accessLevel: employee.accessLevel,
    })

    // Check if employee has complete profile (basic check)
    const profileStatus = {
      isComplete: !!(employee.phone && employee.department && employee.role),
      missingFields: []
    }

    // Map accessLevel to the backend authorization role.
    //
    // ⚠️ DERIVED FROM accessLevel ONLY. This used to grant `role: 'manager'` to any normal_user whose
    // JOB TITLE contained "manager" — and `employee.role` is a free-text field the user's own
    // department admin can type into (`app/employees/page.tsx` renders it as a plain Input). An
    // authorization claim must never come from a display field.
    //
    // Not exploitable when it was found: every route pairing `roles` with `accessLevels` is checked
    // with AND (`server/src/middleware/authMiddleware.ts:266,278`), so a "Manager"-titled normal_user
    // passed the role check and still failed the access-level one. It was one missing `accessLevels`
    // away from being live — a trap, not a hole. Removing 'manager' as a reachable value closes it
    // permanently.
    //
    // Nothing legitimate loses access: every `roles: ['admin','manager']` route also requires
    // accessLevel super_admin or department_admin, and both of those still map to 'admin'.
    const backendRole = employee.accessLevel === 'super_admin' || employee.accessLevel === 'department_admin'
      ? 'admin'
      : 'technician';

    // Generate JWT token with proper role mapping for backend authorization
    const token = jwt.sign(
      {
        userId: employee._id,
        email: employee.email,
        role: backendRole, // CRITICAL: Use mapped role for backend authorization
        jobTitle: employee.role, // Keep original job title for display
        department: employee.department,
        accessLevel: employee.accessLevel
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    )

    // Return employee data (excluding password)
    const userResponse = {
      id: employee._id,
      email: employee.email,
      name: employee.name,
      role: employee.role,
      department: employee.department,
      accessLevel: employee.accessLevel,
      avatar: employee.avatar,
      phone: employee.phone,
      employeeId: employee.employeeId,
      joinDate: employee.joinDate,
      supervisor: employee.supervisor,
      shiftInfo: employee.shiftInfo,
      lastLoginAt: employee.lastLoginAt
    }

    return NextResponse.json({
      success: true,
      message: `Welcome back, ${employee.name}!`,
      user: userResponse,
      token,
      profileStatus,
      type: 'success'
    }, { status: 200 })

  } catch (error: any) {
    console.error('Login error:', error)
    return NextResponse.json(
      {
        error: 'Login failed',
        details: 'Something went wrong while signing you in. Please try again.',
        type: 'server_error'
      },
      { status: 500 }
    )
  }
} 