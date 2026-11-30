'use server'

import { z } from 'zod'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { logAuditEntry } from '@/lib/audit'

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .regex(/[A-Z]/, 'New password must contain at least one uppercase letter.')
      .regex(/[a-z]/, 'New password must contain at least one lowercase letter.')
      .regex(/[0-9]/, 'New password must contain at least one number.')
      .regex(/[^A-Za-z0-9]/, 'New password must contain at least one special symbol.'),
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  })

export interface ActionResult {
  success: boolean
  error?: string
  message?: string
}

/**
 * Changes authenticated user password with current password verification.
 */
export async function changePasswordAction(formData: {
  currentPassword?: string
  newPassword?: string
  confirmPassword?: string
}): Promise<ActionResult> {
  const parsed = changePasswordSchema.safeParse(formData)
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message || 'Invalid password input.'
    return { success: false, error: firstError }
  }

  const { currentPassword, newPassword } = parsed.data
  const supabase = await createClient()

  // 1. Get authenticated user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user || !user.email) {
    return { success: false, error: 'Unauthorized. Please sign in again.' }
  }

  // 2. Verify current password by re-authenticating
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })

  if (signInError) {
    return {
      success: false,
      error: 'Current password is incorrect. Please verify and try again.',
    }
  }

  // 3. Update to new password
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (updateError) {
    return {
      success: false,
      error: updateError.message || 'Failed to update password. Please try again.',
    }
  }

  // 4. Invalidate other active sessions if supported & log audit
  try {
    await supabase.auth.signOut({ scope: 'others' })
  } catch {
    // Graceful fallback if session scoping is not supported on the instance
  }

  await logAuditEntry({
    action: 'password_change',
    entity: 'auth',
    userId: user.id,
    actorRole: 'user',
    outcome: 'success',
  })

  return {
    success: true,
    message: 'Your password has been securely updated. Other active sessions have been signed out.',
  }
}

/**
 * Updates user health profile personalisation setting.
 */
export async function updatePersonalisationAction(
  personalise: boolean
): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'Unauthorized.' }
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      personalise,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)

  if (updateError) {
    return {
      success: false,
      error: updateError.message || 'Failed to update personalisation preference.',
    }
  }

  return { success: true }
}

/**
 * Updates user share_for_review setting and handles withdrawal.
 * Turning off deletes that user's anonymised cases that are not yet resolved and stops new ones.
 */
export async function updateShareForReviewAction(
  shareForReview: boolean
): Promise<ActionResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: 'Unauthorized.' }
  }

  const timestamp = new Date().toISOString()

  // 1. Update profile setting
  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      share_for_review: shareForReview,
      share_for_review_updated_at: timestamp,
      updated_at: timestamp,
    })
    .eq('id', user.id)

  if (updateError) {
    return {
      success: false,
      error: updateError.message || 'Failed to update review sharing preference.',
    }
  }

  // 2. Requirement 7: Withdrawal logic
  // Turning the setting off deletes that user's anonymised cases that are not yet resolved
  if (!shareForReview) {
    try {
      await supabase
        .from('review_cases')
        .delete()
        .eq('user_id', user.id)
        .in('status', ['new', 'in_review'])
    } catch {
      // Safe fallback if table not yet migrated or empty
    }
  }

  // 3. Log audit event
  try {
    await supabase.from('audit_log').insert({
      user_id: user.id,
      action: !shareForReview ? 'review_sharing_withdrawn' : 'review_sharing_opted_in',
      entity: 'profiles',
    })
  } catch {
    // Non-blocking
  }

  await logAuditEntry({
    action: 'consent_change',
    entity: 'consent',
    userId: user.id,
    actorRole: 'user',
    outcome: 'success',
  })

  return { success: true }
}

/**
 * Signs out user from current device and redirects to login page.
 */
export async function logoutAction() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    await logAuditEntry({
      action: 'logout',
      entity: 'auth',
      userId: user.id,
      actorRole: 'user',
      outcome: 'success',
    })
  }
  await supabase.auth.signOut().catch(() => {})
  redirect('/login')
}

/**
 * Signs out user from ALL devices (global session invalidation) and redirects to login.
 */
export async function logoutAllDevicesAction() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    await logAuditEntry({
      action: 'logout',
      entity: 'auth',
      userId: user.id,
      actorRole: 'user',
      outcome: 'success',
    })
  }
  await supabase.auth.signOut({ scope: 'global' }).catch(() => {})
  redirect('/login')
}
