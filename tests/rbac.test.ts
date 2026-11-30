import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getCurrentUserWithRole,
  requireRole,
  verifyRoleForApi,
  hasRole,
  UserRole,
} from '@/lib/auth/roles'
import { middleware } from '@/middleware'
import { NextRequest } from 'next/server'

// Mock state
let mockCurrentUser: { id: string; email: string } | null = null
let mockUserRole: UserRole = 'user'
let mockConsentVersion: string | null = 'v1'

interface RoleChangeRecord {
  id: string
  changed_by: string | null
  target_user: string
  old_role: string
  new_role: string
  created_at: string
}

let mockRoleChanges: RoleChangeRecord[] = []
let mockProfiles: { id: string; role: UserRole; full_name?: string }[] = []

// Mock navigation
const mockRedirect = vi.fn((url: string) => {
  const error = new Error(`NEXT_REDIRECT: ${url}`)
  ;(error as any).digest = `NEXT_REDIRECT;replace;${url};307;`
  throw error
})

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}))

// Mock Supabase Server Client
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: mockCurrentUser },
        error: mockCurrentUser ? null : new Error('No active session'),
      })),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: (_cols: string) => ({
            eq: (_col: string, val: string) => ({
              single: async () => {
                const profile = mockProfiles.find(p => p.id === val)
                if (!profile) {
                  return { data: { role: mockUserRole, full_name: 'Test User' }, error: null }
                }
                return { data: profile, error: null }
              },
            }),
          }),
        }
      }
      return {
        select: vi.fn(),
      }
    },
  })),
}))

// Mock Supabase SSR Client for middleware
vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: mockCurrentUser },
        error: mockCurrentUser ? null : new Error('No active session'),
      })),
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: (_cols: string) => ({
            eq: (_col: string, val: string) => ({
              single: async () => ({
                data: {
                  role: mockUserRole,
                  consent_version: mockConsentVersion,
                },
                error: null,
              }),
            }),
          }),
        }
      }
      return {}
    },
  })),
}))

describe('Role-Based Access Control (RBAC)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
    mockUserRole = 'user'
    mockConsentVersion = 'v1'
    mockRoleChanges = []
    mockProfiles = [
      { id: 'user-patient-1', role: 'user', full_name: 'Patient User' },
      { id: 'user-clinician-1', role: 'clinician', full_name: 'Dr. Clinician' },
      { id: 'user-admin-1', role: 'admin', full_name: 'Admin Lead' },
    ]
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://mock.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'mock-anon-key'
  })

  describe('1. Role Helpers (getCurrentUserWithRole & hasRole)', () => {
    it('returns null if user is not authenticated', async () => {
      mockCurrentUser = null
      const result = await getCurrentUserWithRole()
      expect(result).toBeNull()
    })

    it('returns user with role "user" for standard patient account', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      const result = await getCurrentUserWithRole()
      expect(result).not.toBeNull()
      expect(result?.role).toBe('user')
      expect(result?.user.id).toBe('user-patient-1')
    })

    it('returns user with role "clinician" for clinician account', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      const result = await getCurrentUserWithRole()
      expect(result).not.toBeNull()
      expect(result?.role).toBe('clinician')
    })

    it('returns user with role "admin" for admin account', async () => {
      mockCurrentUser = { id: 'user-admin-1', email: 'admin@example.com' }
      mockUserRole = 'admin'

      const result = await getCurrentUserWithRole()
      expect(result).not.toBeNull()
      expect(result?.role).toBe('admin')
    })

    it('hasRole correctly validates role array membership', () => {
      expect(hasRole('user', ['user'])).toBe(true)
      expect(hasRole('user', ['clinician', 'admin'])).toBe(false)
      expect(hasRole('clinician', ['clinician', 'admin'])).toBe(true)
      expect(hasRole('admin', ['clinician', 'admin'])).toBe(true)
      expect(hasRole('admin', ['admin'])).toBe(true)
    })
  })

  describe('2. requireRole Enforcement for Server Components & Actions', () => {
    it('redirects to /login if user is not authenticated', async () => {
      mockCurrentUser = null
      await expect(requireRole(['admin'])).rejects.toThrow('NEXT_REDIRECT: /login')
      expect(mockRedirect).toHaveBeenCalledWith('/login')
    })

    it('redirects to /access-denied if standard user tries to access admin-only area', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      await expect(requireRole(['admin'])).rejects.toThrow('NEXT_REDIRECT: /access-denied')
      expect(mockRedirect).toHaveBeenCalledWith('/access-denied')
    })

    it('redirects to /access-denied if standard user tries to access clinician area', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      await expect(requireRole(['clinician', 'admin'])).rejects.toThrow('NEXT_REDIRECT: /access-denied')
      expect(mockRedirect).toHaveBeenCalledWith('/access-denied')
    })

    it('redirects to /access-denied if clinician tries to access admin-only area', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      await expect(requireRole(['admin'])).rejects.toThrow('NEXT_REDIRECT: /access-denied')
      expect(mockRedirect).toHaveBeenCalledWith('/access-denied')
    })

    it('permits clinician to access clinician area', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      const result = await requireRole(['clinician', 'admin'])
      expect(result.role).toBe('clinician')
      expect(mockRedirect).not.toHaveBeenCalled()
    })

    it('permits admin to access both admin and clinician areas', async () => {
      mockCurrentUser = { id: 'user-admin-1', email: 'admin@example.com' }
      mockUserRole = 'admin'

      const adminResult = await requireRole(['admin'])
      expect(adminResult.role).toBe('admin')

      const clinicianResult = await requireRole(['clinician', 'admin'])
      expect(clinicianResult.role).toBe('admin')
      expect(mockRedirect).not.toHaveBeenCalled()
    })
  })

  describe('3. verifyRoleForApi for Route Handlers', () => {
    it('returns status 401 response when user is signed out', async () => {
      mockCurrentUser = null
      const result = await verifyRoleForApi(['admin'])
      expect('errorResponse' in result).toBe(true)
      if ('errorResponse' in result) {
        expect(result.errorResponse.status).toBe(401)
      }
    })

    it('returns status 403 response when patient user calls /api/admin', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      const result = await verifyRoleForApi(['admin'])
      expect('errorResponse' in result).toBe(true)
      if ('errorResponse' in result) {
        expect(result.errorResponse.status).toBe(403)
        const json = await result.errorResponse.json()
        expect(json.error).toBe('Forbidden')
      }
    })

    it('returns status 403 response when clinician calls /api/admin', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      const result = await verifyRoleForApi(['admin'])
      expect('errorResponse' in result).toBe(true)
      if ('errorResponse' in result) {
        expect(result.errorResponse.status).toBe(403)
      }
    })

    it('returns userWithRole when admin calls /api/admin', async () => {
      mockCurrentUser = { id: 'user-admin-1', email: 'admin@example.com' }
      mockUserRole = 'admin'

      const result = await verifyRoleForApi(['admin'])
      expect('userWithRole' in result).toBe(true)
      if ('userWithRole' in result) {
        expect(result.userWithRole.role).toBe('admin')
      }
    })
  })

  describe('4. Middleware Protection for Routes', () => {
    it('redirects unauthenticated visitor from /admin to /login?returnUrl=/admin', async () => {
      mockCurrentUser = null
      const request = new NextRequest('http://localhost:3000/admin')
      const response = await middleware(request)

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/login')
      expect(response.headers.get('location')).toContain('returnUrl=%2Fadmin')
    })

    it('redirects unauthenticated visitor from /clinician to /login?returnUrl=/clinician', async () => {
      mockCurrentUser = null
      const request = new NextRequest('http://localhost:3000/clinician')
      const response = await middleware(request)

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/login')
      expect(response.headers.get('location')).toContain('returnUrl=%2Fclinician')
    })

    it('returns 401 for unauthenticated request to /api/admin/users', async () => {
      mockCurrentUser = null
      const request = new NextRequest('http://localhost:3000/api/admin/users')
      const response = await middleware(request)

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Unauthorized')
    })

    it('redirects standard patient user accessing /admin to /access-denied', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      const request = new NextRequest('http://localhost:3000/admin')
      const response = await middleware(request)

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/access-denied')
    })

    it('redirects standard patient user accessing /clinician to /access-denied', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      const request = new NextRequest('http://localhost:3000/clinician')
      const response = await middleware(request)

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/access-denied')
    })

    it('redirects clinician user accessing /admin to /access-denied', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      const request = new NextRequest('http://localhost:3000/admin')
      const response = await middleware(request)

      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('/access-denied')
    })

    it('returns 403 for patient user calling /api/admin/*', async () => {
      mockCurrentUser = { id: 'user-patient-1', email: 'patient@example.com' }
      mockUserRole = 'user'

      const request = new NextRequest('http://localhost:3000/api/admin/stats')
      const response = await middleware(request)

      expect(response.status).toBe(403)
      const json = await response.json()
      expect(json.error).toBe('Forbidden')
    })

    it('allows clinician to access /clinician', async () => {
      mockCurrentUser = { id: 'user-clinician-1', email: 'clinician@example.com' }
      mockUserRole = 'clinician'

      const request = new NextRequest('http://localhost:3000/clinician')
      const response = await middleware(request)

      // Not redirected to /access-denied or /login
      expect(response.status).toBe(200)
    })

    it('allows admin to access /admin and /clinician', async () => {
      mockCurrentUser = { id: 'user-admin-1', email: 'admin@example.com' }
      mockUserRole = 'admin'

      const adminReq = new NextRequest('http://localhost:3000/admin')
      const adminRes = await middleware(adminReq)
      expect(adminRes.status).toBe(200)

      const clinicianReq = new NextRequest('http://localhost:3000/clinician')
      const clinicianRes = await middleware(clinicianReq)
      expect(clinicianRes.status).toBe(200)
    })
  })

  describe('5. Role Escalation Prevention & Audit Logging Logic', () => {
    // Simulates database trigger handle_profile_role_update()
    function simulateRoleUpdate(
      callerId: string,
      callerRole: UserRole,
      targetUserId: string,
      newRole: UserRole
    ): { success: boolean; error?: string } {
      const target = mockProfiles.find(p => p.id === targetUserId)
      if (!target) return { success: false, error: 'User not found' }

      const oldRole = target.role
      if (oldRole === newRole) return { success: true }

      // Database trigger logic: caller must be admin
      if (callerRole !== 'admin') {
        return {
          success: false,
          error: 'Access denied: Only administrators can modify user roles.',
        }
      }

      // Perform update
      target.role = newRole
      // Record in audit log
      mockRoleChanges.push({
        id: `rc-${Date.now()}`,
        changed_by: callerId,
        target_user: targetUserId,
        old_role: oldRole,
        new_role: newRole,
        created_at: new Date().toISOString(),
      })

      return { success: true }
    }

    it('blocks a standard user from escalating their own role to admin', () => {
      const attempt = simulateRoleUpdate(
        'user-patient-1',
        'user',
        'user-patient-1',
        'admin'
      )
      expect(attempt.success).toBe(false)
      expect(attempt.error).toContain('Only administrators can modify user roles')

      const profile = mockProfiles.find(p => p.id === 'user-patient-1')
      expect(profile?.role).toBe('user')
      expect(mockRoleChanges.length).toBe(0)
    })

    it('blocks a clinician from escalating another user to admin', () => {
      const attempt = simulateRoleUpdate(
        'user-clinician-1',
        'clinician',
        'user-patient-1',
        'admin'
      )
      expect(attempt.success).toBe(false)
      expect(attempt.error).toContain('Only administrators can modify user roles')

      const profile = mockProfiles.find(p => p.id === 'user-patient-1')
      expect(profile?.role).toBe('user')
      expect(mockRoleChanges.length).toBe(0)
    })

    it('allows an admin to promote a user to clinician and logs the change to role_changes', () => {
      const result = simulateRoleUpdate(
        'user-admin-1',
        'admin',
        'user-patient-1',
        'clinician'
      )
      expect(result.success).toBe(true)

      const profile = mockProfiles.find(p => p.id === 'user-patient-1')
      expect(profile?.role).toBe('clinician')

      expect(mockRoleChanges.length).toBe(1)
      expect(mockRoleChanges[0].changed_by).toBe('user-admin-1')
      expect(mockRoleChanges[0].target_user).toBe('user-patient-1')
      expect(mockRoleChanges[0].old_role).toBe('user')
      expect(mockRoleChanges[0].new_role).toBe('clinician')
    })
  })
})
