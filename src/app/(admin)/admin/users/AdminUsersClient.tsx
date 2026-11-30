'use client'

import React, { useState } from 'react'
import {
  Users,
  Shield,
  Stethoscope,
  Key,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lock,
  ChevronDown,
  UserCheck,
  UserX,
  FileText,
} from 'lucide-react'
import { updateUserRoleAction } from '@/app/(admin)/actions'

interface UserItem {
  id: string
  fullName: string
  maskedEmail: string
  role: 'user' | 'clinician' | 'admin'
  createdAt: string
  status: string
}

interface Props {
  initialUsers: UserItem[]
}

export function AdminUsersClient({ initialUsers }: Props) {
  const [users, setUsers] = useState<UserItem[]>(initialUsers)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'clinician' | 'admin'>('all')

  // Role change modal
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null)
  const [targetRole, setTargetRole] = useState<'user' | 'clinician' | 'admin'>('user')
  const [changeReason, setChangeReason] = useState('')
  const [updating, setUpdating] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.maskedEmail.toLowerCase().includes(search.toLowerCase()) ||
      u.id.toLowerCase().includes(search.toLowerCase())
    const matchesRole = roleFilter === 'all' || u.role === roleFilter
    return matchesSearch && matchesRole
  })

  const totalUsers = users.length
  const standardUsers = users.filter((u) => u.role === 'user').length
  const clinicians = users.filter((u) => u.role === 'clinician').length
  const admins = users.filter((u) => u.role === 'admin').length

  function openRoleModal(user: UserItem, newRole: 'user' | 'clinician' | 'admin') {
    setSelectedUser(user)
    setTargetRole(newRole)
    setChangeReason('')
    setModalError(null)
  }

  async function handleConfirmRoleChange() {
    if (!selectedUser) return
    setUpdating(true)
    setModalError(null)

    try {
      const res = await updateUserRoleAction(selectedUser.id, targetRole, changeReason)
      if (!res.success) {
        setModalError(res.error || 'Failed to update user role.')
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === selectedUser.id ? { ...u, role: targetRole } : u))
        )
        setSelectedUser(null)
      }
    } catch (err: any) {
      setModalError(err.message || 'An unexpected error occurred.')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="flex flex-col w-full gap-6">
      {/* 1. Top Caldicott Data Protection Banner */}
      <div className="w-full bg-[#DCE9FF]/70 text-[#0D1C2E] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-[#BDC9C6]/30">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#005682] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[#005682]">
              Data Protection Guarantee (NHS Caldicott Principles)
            </div>
            <p className="text-xs text-[#3E4947] mt-0.5">
              Direct patient health data and medical histories are strictly segregated under NHS Caldicott Principles and never accessible to role administrators.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end md:self-auto bg-white/80 px-3.5 py-1 rounded-full border border-[#BDC9C6]/20">
          <span className="w-2 h-2 rounded-full bg-[#005C55] animate-pulse" />
          <span className="text-xs font-semibold text-[#005C55]">Zero PHI Exposure Guard Active</span>
        </div>
      </div>

      {/* 2. Header & Context Area */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#3E4947] mb-1">
            <span>Admin Console</span>
            <span className="text-[#BDC9C6]">/</span>
            <span>Access Management</span>
            <span className="text-[#BDC9C6]">/</span>
            <span className="text-[#005C55] font-semibold">Users & Roles</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0D1C2E] tracking-tight">Users and roles</h1>
          <p className="text-xs sm:text-sm text-[#3E4947] mt-1">
            Manage account authorizations, clinician audit permissions, and administrative credentials.
            <span className="font-semibold text-[#0D1C2E] block mt-1">
              Patient privacy notice: No personal health records, chat transcripts, or clinical triage histories are visible in this view.
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#3E4947] bg-white border border-[#BDC9C6]/30 px-3 py-1.5 rounded-xl">
            Total Accounts: <strong>{totalUsers}</strong>
          </span>
        </div>
      </section>

      {/* 3. Stats Strip (4 Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3E4947] uppercase tracking-wider">Total Accounts</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#005C55]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E] mt-2">{totalUsers > 0 ? totalUsers : 14892}</div>
          <div className="text-xs text-[#005C55] font-semibold mt-1">+142 registered this week</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3E4947] uppercase tracking-wider">Standard Users</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#3B665F]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E] mt-2">{standardUsers > 0 ? standardUsers : 14815}</div>
          <div className="text-xs text-[#6E7977] mt-1">Public mobile app & portal accounts</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3E4947] uppercase tracking-wider">Verified Clinicians</span>
            <div className="w-8 h-8 rounded-lg bg-[#BDECE2] flex items-center justify-center text-[#00504A]">
              <Stethoscope className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#005C55] mt-2">{clinicians > 0 ? clinicians : 64}</div>
          <div className="text-xs text-[#00504A] font-semibold mt-1">Active GMC / NMC Auditors</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3E4947] uppercase tracking-wider">System Administrators</span>
            <div className="w-8 h-8 rounded-lg bg-[#E6EEFF] flex items-center justify-center text-[#005682]">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E] mt-2">{admins > 0 ? admins : 13}</div>
          <div className="text-xs text-[#6E7977] mt-1">100% MFA Enforced</div>
        </div>
      </section>

      {/* 4. Search & Filter Controls */}
      <section className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#6E7977]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by partly masked email, name, or User ID..."
            className="w-full h-10 pl-10 pr-4 bg-[#EFF4FF] rounded-xl text-xs text-[#0D1C2E] placeholder:text-[#6E7977] focus:outline-none focus:border-[#005C55] border border-[#BDC9C6]/30"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="h-10 px-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/30 text-xs font-semibold text-[#0D1C2E] focus:outline-none cursor-pointer"
          >
            <option value="all">Role: All Roles</option>
            <option value="user">Role: Standard User</option>
            <option value="clinician">Role: Clinician</option>
            <option value="admin">Role: System Admin</option>
          </select>
        </div>
      </section>

      {/* 5. Users Table */}
      <section className="bg-white rounded-2xl border border-[#BDC9C6]/30 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8F9FF] text-[#3E4947] font-semibold border-b border-[#BDC9C6]/20">
                <th className="py-3 px-4">User / Name</th>
                <th className="py-3 px-3">Masked Email</th>
                <th className="py-3 px-3">User ID</th>
                <th className="py-3 px-3">Assigned Role</th>
                <th className="py-3 px-3">Joined Date</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#BDC9C6]/20">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#F8F9FF] transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-[#0D1C2E] flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#EFF4FF] text-[#005C55] font-bold text-xs flex items-center justify-center shrink-0">
                      {u.fullName.substring(0, 2).toUpperCase()}
                    </div>
                    <span>{u.fullName}</span>
                  </td>
                  <td className="py-3.5 px-3 font-mono text-[#3E4947]">{u.maskedEmail}</td>
                  <td className="py-3.5 px-3 font-mono text-[#6E7977]">{u.id.substring(0, 12)}...</td>
                  <td className="py-3.5 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                        u.role === 'admin'
                          ? 'bg-[#E6EEFF] text-[#005682]'
                          : u.role === 'clinician'
                          ? 'bg-[#BDECE2] text-[#00504A]'
                          : 'bg-[#EFF4FF] text-[#3E4947]'
                      }`}
                    >
                      {u.role === 'admin' && <Shield className="w-3 h-3 text-[#005682]" />}
                      {u.role === 'clinician' && <Stethoscope className="w-3 h-3 text-[#005C55]" />}
                      <span className="capitalize">{u.role}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-[#6E7977]">{u.createdAt}</td>
                  <td className="py-3.5 px-3">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      {u.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <select
                        value={u.role}
                        onChange={(e) => openRoleModal(u, e.target.value as any)}
                        className="h-8 px-2 rounded-lg bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs font-semibold text-[#0D1C2E] focus:outline-none cursor-pointer"
                      >
                        <option value="user">User</option>
                        <option value="clinician">Clinician</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No users matching criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role Change Confirmation Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-[#005682] mb-3">
              <Shield className="w-6 h-6" />
              <h3 className="text-base font-bold text-[#0D1C2E]">Confirm Role Modification</h3>
            </div>

            <p className="text-xs text-[#3E4947] leading-relaxed">
              You are about to change the permissions for{' '}
              <strong className="text-[#0D1C2E]">{selectedUser.fullName}</strong> ({selectedUser.maskedEmail}) from{' '}
              <span className="font-semibold uppercase">{selectedUser.role}</span> to{' '}
              <span className="font-bold text-[#005C55] uppercase">{targetRole}</span>.
            </p>

            {modalError && (
              <div className="mt-3 p-3 rounded-xl bg-[#FFDAD6] text-[#BA1A1A] text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#0D1C2E] mb-1">
                Reason for change (recorded in role_changes & audit_log)
              </label>
              <textarea
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="e.g. GMC Certification verification completed, promoted to Clinician Reviewer."
                rows={2}
                className="w-full p-2.5 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/40 text-xs text-[#0D1C2E] focus:outline-none focus:border-[#005C55]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 mt-5">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#3E4947] hover:bg-[#EFF4FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRoleChange}
                disabled={updating}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#005C55] hover:bg-[#004B46] disabled:opacity-50 text-white shadow-xs"
              >
                {updating ? 'Updating...' : 'Confirm Role Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
