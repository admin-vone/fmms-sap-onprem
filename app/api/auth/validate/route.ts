import { NextRequest, NextResponse } from 'next/server'
import jwt from 'jsonwebtoken'

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, message: 'Missing or invalid token format' },
        { status: 401 }
      )
    }

    const token = authHeader.split(' ')[1]

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'No token provided' },
        { status: 401 }
      )
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET!)
      return NextResponse.json({ success: true, valid: true })
    } catch (err: any) {
      return NextResponse.json(
        { success: false, message: err.message || 'Token expired or invalid' },
        { status: 401 }
      )
    }
  } catch (error) {
    console.error('Auth validation error:', error)
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    )
  }
}
