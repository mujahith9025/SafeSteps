import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { User } from '@supabase/supabase-js'

export type UserRole = 'user' | 'clinician' | 'admin'

export interface UserWithRole {
  user: User
  role: UserRole
  fullName?: string | null
  email?: string | null
}

export class RoleForbiddenError extends Error {
  public status = 403
  public requiredRoles: UserRole[]
  public currentRole: UserRole

  constructor(requiredRoles: UserRole[], currentRole: UserRole) {
    super(
      `Access denied: This section requires one of [${requiredRoles.join(', ')}] privileges, but your current role is '${currentRole}'.`
    )
    this.name = 'RoleForbiddenError'
    this.requiredRoles = requiredRoles
    this.currentRole = currentRole
  }
}

/**
 * Checks whether the current user has one of the allowed roles.
 */
export function hasRole(currentRole: UserRole, allowedRoles: UserRole[]): boolean {
  return allowedRoles.includes(currentRole)
}

/**
 * Retrieves the currently authenticated Supabase user alongside their verified system role from profiles.
 * Defaults to 'user' if not explicitly defined or during anonymous fallback.
 */
export async function getCurrentUserWithRole(): Promise<UserWithRole | null> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return null
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single()

    const role = (profile?.role as UserRole) || 'user'

    return {
      user,
      role,
      fullName: profile?.full_name || user.user_metadata?.full_name || null,
      email: user.email || null,
    }
  } catch (error: any) {
    // Let Next.js dynamic rendering and navigation errors propagate
    if (error?.digest?.startsWith('DYNAMIC_SERVER_USAGE') || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error
    }
    console.error('Error fetching current user with role:', error)
    return null
  }
}

/**
 * Enforces role-based access for Server Components, Server Actions, and API Route Handlers.
 * - If user is not authenticated: redirects to /login (or throws 401 response in API context).
 * - If user does not have an allowed role: redirects to /access-denied (or returns/throws 403 JSON in API context).
 */
export async function requireRole(
  allowedRoles: UserRole[],
  options?: {
    isApi?: boolean
    returnUrl?: string
  }
): Promise<UserWithRole> {
  const userWithRole = await getCurrentUserWithRole()

  if (!userWithRole) {
    if (options?.isApi) {
      throw new Response(
        JSON.stringify({
          error: 'Unauthorized',
          message: 'You must be signed in to access this resource.',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }
    const loginTarget = options?.returnUrl
      ? `/login?returnUrl=${encodeURIComponent(options.returnUrl)}`
      : '/login'
    redirect(loginTarget)
  }

  if (!hasRole(userWithRole.role, allowedRoles)) {
    if (options?.isApi) {
      throw new Response(
        JSON.stringify({
          error: 'Forbidden',
          message: 'You do not have the required permissions to access this clinical or administrative endpoint.',
          requiredRoles: allowedRoles,
          currentRole: userWithRole.role,
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    }
    redirect('/access-denied')
  }

  return userWithRole
}

/**
 * Route handler wrapper to enforce role guard and return friendly 403 JSON responses.
 */
export async function verifyRoleForApi(
  allowedRoles: UserRole[]
): Promise<{ userWithRole: UserWithRole } | { errorResponse: NextResponse }> {
  const userWithRole = await getCurrentUserWithRole()

  if (!userWithRole) {
    return {
      errorResponse: NextResponse.json(
        {
          error: 'Unauthorized',
          message: 'Authentication required to access this endpoint.',
        },
        { status: 401 }
      ),
    }
  }

  if (!hasRole(userWithRole.role, allowedRoles)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: 'Forbidden',
          message: 'This section requires verified clinician or administrative credentials.',
          requiredRoles: allowedRoles,
          currentRole: userWithRole.role,
        },
        { status: 403 }
      ),
    }
  }

  return { userWithRole }
}
