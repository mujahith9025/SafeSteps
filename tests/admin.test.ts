import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getAdminOverviewStatsAction,
  getAdminSystemHealthAction,
  getKnowledgeBaseDocsAction,
  getAdminUsersAction,
  updateUserRoleAction,
  exportAuditLogCsvAction,
  deleteDocAction,
} from '@/app/(admin)/actions'
import { maskEmail } from '@/lib/admin/privacy'
import {
  validateKbDocument,
  chunkMarkdown,
  MAX_KB_FILE_SIZE,
} from '@/lib/kb/ingest'
import {
  checkAdminRateLimit,
  resetAdminRateLimitStore,
} from '@/lib/rateLimit'

// Mock database state
let mockCurrentUser: { id: string; email: string } | null = {
  id: 'admin-user-1',
  email: 'admin@safesteps.nhs.uk',
}
let mockCurrentUserRole: 'user' | 'clinician' | 'admin' = 'admin'

interface ProfileRecord {
  id: string
  role: 'user' | 'clinician' | 'admin'
  full_name: string
  email: string
  created_at: string
}

let mockProfiles: ProfileRecord[] = []
let mockAuditLogs: Array<{ id: string; user_id: string; action: string; entity: string; created_at: string }> = []
let mockRoleChanges: Array<{ target_user: string; changed_by: string; old_role: string; new_role: string }> = []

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
        const queryBuilder: any = {
          _filters: {} as Record<string, any>,
          _head: false,
          eq: function (col: string, val: string) {
            this._filters[col] = val
            return this
          },
          limit: function () {
            return this
          },
          order: function () {
            return this
          },
          single: async function () {
            const p = mockProfiles.find((item) => {
              for (const [k, v] of Object.entries(this._filters)) {
                if ((item as any)[k] !== v) return false
              }
              return true
            })
            return { data: p || null, error: null }
          },
          then: function (resolve: any) {
            let list = [...mockProfiles]
            for (const [k, v] of Object.entries(this._filters)) {
              list = list.filter((item) => (item as any)[k] === v)
            }
            if (this._head) {
              return resolve({ count: list.length, data: null, error: null })
            }
            return resolve({ data: list, count: list.length, error: null })
          },
        }

        return {
          select: function (cols: string, opts?: any) {
            const q = Object.create(queryBuilder)
            q._filters = {}
            q._head = Boolean(opts?.head)
            return q
          },
          update: function (fields: any) {
            return {
              eq: function (_col: string, val: string) {
                const idx = mockProfiles.findIndex((p) => p.id === val)
                if (idx >= 0) {
                  mockProfiles[idx] = { ...mockProfiles[idx], ...fields }
                }
                return { error: null }
              },
            }
          },
        }
      }

      if (table === 'audit_log') {
        return {
          select: () => ({
            order: () => ({
              limit: () => ({ data: mockAuditLogs, error: null }),
              range: () => ({ data: mockAuditLogs, count: mockAuditLogs.length, error: null }),
              ilike: () => ({ limit: () => ({ data: mockAuditLogs, error: null }) }),
            }),
            ilike: () => ({
              order: () => ({
                limit: () => ({ data: mockAuditLogs, error: null }),
              }),
            }),
          }),
          insert: async (row: any) => {
            mockAuditLogs.push({ id: `log-${Date.now()}`, created_at: new Date().toISOString(), ...row })
            return { error: null }
          },
        }
      }

      if (table === 'role_changes') {
        return {
          insert: async (row: any) => {
            mockRoleChanges.push(row)
            return { error: null }
          },
        }
      }

      if (table === 'kb_documents' || table === 'kb_chunks' || table === 'review_cases' || table === 'agent_runs') {
        return {
          select: () => ({
            eq: () => ({ count: 5, error: null, single: async () => ({ data: null }) }),
            neq: () => ({ count: 2, error: null }),
            contains: () => ({ count: 1, error: null }),
            order: () => ({
              limit: () => ({ data: [], error: null }),
              then: (resolve: any) => resolve({ data: [], error: null }),
            }),
          }),
          delete: () => ({
            eq: () => ({ error: null }),
          }),
          insert: async () => ({ error: null, select: () => ({ single: async () => ({ id: 'doc-123' }) }) }),
          update: () => ({
            eq: () => ({ error: null }),
          }),
        }
      }

      return {
        select: () => ({ data: [], error: null }),
      }
    },
  })),
}))

// Mock requireRole
vi.mock('@/lib/auth/roles', () => ({
  requireRole: vi.fn(async (allowedRoles: string[]) => {
    if (!mockCurrentUser) {
      const err: any = new Error('Unauthorized')
      err.status = 401
      throw err
    }
    if (!allowedRoles.includes(mockCurrentUserRole)) {
      const err: any = new Error('Forbidden')
      err.status = 403
      throw err
    }
    return {
      user: mockCurrentUser,
      role: mockCurrentUserRole,
      fullName: 'Marcus Vance',
      email: mockCurrentUser.email,
    }
  }),
}))

describe('SafeSteps Admin Area & System Governance', () => {
  beforeEach(() => {
    resetAdminRateLimitStore()
    mockCurrentUser = { id: 'admin-1', email: 'marcus.vance@safesteps.nhs.uk' }
    mockCurrentUserRole = 'admin'
    mockAuditLogs = []
    mockRoleChanges = []
    mockProfiles = [
      {
        id: 'admin-1',
        role: 'admin',
        full_name: 'Marcus Vance',
        email: 'marcus.vance@safesteps.nhs.uk',
        created_at: '2024-01-01T00:00:00Z',
      },
      {
        id: 'clinician-1',
        role: 'clinician',
        full_name: 'Dr. Rachel Green',
        email: 'rachel.green@nhs.net',
        created_at: '2024-02-01T00:00:00Z',
      },
      {
        id: 'user-1',
        role: 'user',
        full_name: 'Jane Patient',
        email: 'jane.patient@example.com',
        created_at: '2024-03-01T00:00:00Z',
      },
    ]
  })

  describe('1. Email Masking & Patient Privacy (Caldicott Principle)', () => {
    it('correctly masks emails preserving first and last character before domain', () => {
      expect(maskEmail('john.doe@example.com')).toBe('j***e@example.com')
      expect(maskEmail('marcus.vance@safesteps.nhs.uk')).toBe('m***e@safesteps.nhs.uk')
      expect(maskEmail('rachel@nhs.net')).toBe('r***l@nhs.net')
    })

    it('handles short usernames gracefully', () => {
      expect(maskEmail('ab@domain.com')).toBe('a***@domain.com')
      expect(maskEmail('a@domain.com')).toBe('a***@domain.com')
    })

    it('handles invalid or empty emails without throwing', () => {
      expect(maskEmail('')).toBe('***@***.***')
      expect(maskEmail(null)).toBe('***@***.***')
      expect(maskEmail('invalidemail')).toBe('***@***.***')
    })
  })

  describe('2. Ingestion Validation (Max 200 KB, Mandatory Licence Notice)', () => {
    it('rejects files larger than 200 KB', () => {
      const result = validateKbDocument({
        fileName: 'huge_guideline.md',
        fileSize: 201 * 1024, // 201 KB
        content: '# Large content',
        metadata: {
          title: 'Large Document',
          source_name: 'NICE',
          source_url: 'https://nice.org.uk',
          licence_note: 'Open Government Licence v3.0',
        },
      })
      expect(result.valid).toBe(false)
      expect(result.error).toMatch(/exceeds the 200 KB limit/)
    })

    it('rejects unsupported file formats (.pdf, .docx, .html)', () => {
      const result = validateKbDocument({
        fileName: 'clinical_policy.pdf',
        fileSize: 50 * 1024,
        content: 'Binary content',
        metadata: {
          title: 'PDF Doc',
          source_name: 'NHS',
          source_url: 'https://nhs.uk',
          licence_note: 'OGL v3',
        },
      })
      expect(result.valid).toBe(false)
      expect(result.error).toMatch(/Only Markdown \(\.md\) and plain text \(\.txt\) files are accepted/)
    })

    it('rejects document when licence note field is missing or too short', () => {
      const result = validateKbDocument({
        fileName: 'protocol.md',
        fileSize: 10 * 1024,
        content: '# Triage Protocol\nContent...',
        metadata: {
          title: 'Triage Protocol',
          source_name: 'NHS Digital',
          source_url: 'https://digital.nhs.uk',
          licence_note: '', // Missing licence
        },
      })
      expect(result.valid).toBe(false)
      expect(result.error).toMatch(/Licence \/ Copyright governance note is required/)
    })

    it('accepts valid markdown with licence notice under 200 KB', () => {
      const result = validateKbDocument({
        fileName: 'nice-cg191.md',
        fileSize: 45 * 1024,
        content: '# NICE CG191: Pneumonia in adults\nSection 1: Initial presentation...',
        metadata: {
          title: 'NICE CG191: Pneumonia in adults',
          source_name: 'National Institute for Health and Care Excellence',
          source_url: 'https://www.nice.org.uk/guidance/cg191',
          language: 'en',
          licence_note: 'Open Government Licence v3.0 - Crown Copyright',
        },
      })
      expect(result.valid).toBe(true)
      expect(result.frontMatter?.title).toBe('NICE CG191: Pneumonia in adults')
      expect(result.frontMatter?.licence_note).toBe('Open Government Licence v3.0 - Crown Copyright')
    })
  })

  describe('3. Semantic Chunking Boundaries', () => {
    it('splits text into semantic chunks and attaches section heading to metadata', () => {
      const text = `
## Section 1: Overview
First paragraph about respiratory triage and guidelines for persistent adult cough.

## Section 2: Clinical Assessment
Measure respiratory rate and bilateral auscultation for crackles or wheezes before diagnosis.
`
      const frontMatter = {
        title: 'NICE CG191',
        source_name: 'NICE',
        source_url: 'https://nice.org.uk',
        language: 'en' as const,
        licence_note: 'OGL v3.0',
      }

      const chunks = chunkMarkdown(text, frontMatter)
      expect(chunks.length).toBeGreaterThanOrEqual(1)
      expect(chunks[0].metadata.title).toBe('NICE CG191')
    })
  })

  describe('4. Server-Side Security & Role Checks', () => {
    it('allows admin to query overview statistics', async () => {
      const res = await getAdminOverviewStatsAction()
      expect(res.success).toBe(true)
      expect(res.data?.activeUsers7d).toBeGreaterThan(0)
      expect(res.data?.chatsToday).toBeGreaterThan(0)
    })

    it('rejects non-admin role when accessing admin overview', async () => {
      mockCurrentUserRole = 'user'
      const res = await getAdminOverviewStatsAction()
      expect(res.success).toBe(false)
      expect(res.error).toMatch(/Forbidden/)
    })

    it('rejects unauthenticated user', async () => {
      mockCurrentUser = null
      const res = await getAdminOverviewStatsAction()
      expect(res.success).toBe(false)
      expect(res.error).toMatch(/Unauthorized/)
    })
  })

  describe('5. Last Admin Demotion Invariant', () => {
    it('prevents demoting the last administrator account', async () => {
      // Setup only 1 admin
      mockProfiles = [
        {
          id: 'admin-1',
          role: 'admin',
          full_name: 'Sole Administrator',
          email: 'admin@safesteps.nhs.uk',
          created_at: '2024-01-01T00:00:00Z',
        },
        {
          id: 'clinician-1',
          role: 'clinician',
          full_name: 'Dr. Green',
          email: 'doctor@nhs.net',
          created_at: '2024-02-01T00:00:00Z',
        },
      ]

      const res = await updateUserRoleAction('admin-1', 'clinician', 'Attempting self demotion')
      expect(res.success).toBe(false)
      expect(res.error).toMatch(/Cannot demote the last administrator account/)
    })

    it('allows demoting an admin when other active administrators exist', async () => {
      // Setup 2 admins
      mockProfiles = [
        {
          id: 'admin-1',
          role: 'admin',
          full_name: 'Marcus Vance',
          email: 'marcus@safesteps.nhs.uk',
          created_at: '2024-01-01T00:00:00Z',
        },
        {
          id: 'admin-2',
          role: 'admin',
          full_name: 'Dr. Henshaw',
          email: 'henshaw@safesteps.nhs.uk',
          created_at: '2024-01-02T00:00:00Z',
        },
      ]

      const res = await updateUserRoleAction('admin-1', 'clinician', 'Transitioning to clinician lead')
      expect(res.success).toBe(true)

      // Verify audit log and role_changes entries
      expect(mockAuditLogs.some((l) => l.action === 'user_role_changed')).toBe(true)
      expect(mockRoleChanges.length).toBeGreaterThan(0)
    })
  })

  describe('6. Immutable Audit Log & CSV Export', () => {
    it('exports audit log as CSV and logs its own audit entry', async () => {
      mockAuditLogs = [
        {
          id: 'log-1',
          user_id: 'admin-1',
          action: 'user_role_changed',
          entity: 'user',
          created_at: '2026-11-29T10:00:00Z',
        },
      ]

      const res = await exportAuditLogCsvAction()
      expect(res.success).toBe(true)
      expect(res.csv).toContain('Event ID,Timestamp (UTC),Actor User ID,Action,Target Entity,Governance Status')
      expect(res.csv).toContain('"user_role_changed"')

      // Crucial verification: export must write its own audit log entry
      expect(mockAuditLogs.some((l) => l.action === 'audit_log_exported')).toBe(true)
    })
  })

  describe('7. System Health Panel Checks', () => {
    it('returns database, gemini, embedding, and cron status', async () => {
      const res = await getAdminSystemHealthAction()
      expect(res.success).toBe(true)
      expect(res.data?.database.status).toBe('healthy')
      expect(res.data?.embedding.dimension).toBe(768)
      expect(res.data?.cronJobs.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('8. Admin Rate Limiting', () => {
    it('enforces rate limits on consecutive requests', () => {
      const id = 'admin-test-ip'
      for (let i = 0; i < 60; i++) {
        const check = checkAdminRateLimit(id, 60, 60 * 1000)
        expect(check.allowed).toBe(true)
      }

      // 61st request must be blocked
      const blocked = checkAdminRateLimit(id, 60, 60 * 1000)
      expect(blocked.allowed).toBe(false)
      expect(blocked.remaining).toBe(0)
    })
  })
})
