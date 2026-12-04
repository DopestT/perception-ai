/** Validation only. The authentication backend remains the source of truth. */
export type EmailAuthMode = 'signin' | 'signup'

export function validateEmailPassword(password: string, mode: EmailAuthMode): string | null {
  if (!password) return 'Enter your password to continue.'
  if (mode === 'signup' && password.length < 8) {
    return 'Use at least eight characters for a new password.'
  }
  return null
export type AuthPasswordMode = 'signin' | 'signup'

export function validateEmailPassword(password: string, mode: AuthPasswordMode = 'signin') {
  const trimmed = password.trim()

  if (!trimmed) {
    return 'Enter your password to continue.'
  }

  if (mode === 'signup' && trimmed.length < 8) {
    return 'Use at least 8 characters for your password.'
  }

  return ''
}
