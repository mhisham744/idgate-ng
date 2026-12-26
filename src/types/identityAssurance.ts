/** Server-backed pilot identities are deliberately unrelated to shared demo accounts. */
export type IdentityEvidence = {
  status: 'not_connected' | 'not_started' | 'pending' | 'verified' | 'failed' | 'expired' | 'review_required'
  provider?: string
  verifiedAt?: string
  expiresAt?: string
  detail?: string
}
export type IdentityStatus = {
  enabled: true
  capabilities: { passkeys: boolean; phone: boolean; proof: boolean }
  session: null | {
    subjectId: string
    displayName: string
    csrfToken: string
    mode: 'full' | 'recovery'
    expiresAt: string
    recentAuth: boolean
    recoveryAvailableAt?: string
  }
  credentials: { id: string; label: string; createdAt: string; lastUsedAt?: string; backedUp: boolean }[]
  evidence: { phone: IdentityEvidence; proof: IdentityEvidence; organization: IdentityEvidence }
  audit: { event: string; at: string }[]
  recovery: { remaining: number }
}
