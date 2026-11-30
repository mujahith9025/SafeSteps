/**
 * SafeSteps Admin Privacy & Telemetry Masking Helpers
 * Enforces NHS Caldicott & GDPR data minimization.
 */

/**
 * Masks user emails to protect patient & staff privacy (NHS Caldicott standard).
 * Format: j***e@domain.com
 */
export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return '***@***.***'
  const [local, domain] = email.split('@')
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`
}
