import type { Query } from './database.js'
import type { IdentityEvidence } from '../src/types/identityAssurance.js'
export type IdentityProviderContext = {
  subjectId: string
  query: Query
  now: number
  recentAuth: boolean
  assuranceGeneration: number
  sessionHash: string
  /** Writes a metadata-only event to the server-side pilot audit log. */
  audit: (event: string) => Promise<void>
  /** Atomic shared rate limit. Returns false when exhausted; never reset it on retries. */
  limit: (key: string, maximum: number, periodMs: number) => Promise<boolean>
}
export type IdentityProviders = {
  capabilities: { phone: boolean; proof: boolean }
  status: (ctx: IdentityProviderContext) => Promise<{ phone: IdentityEvidence; proof: IdentityEvidence }>
  action: (ctx: IdentityProviderContext, body: Record<string, unknown>) => Promise<unknown>
  /** Recovery must invalidate any previously granted identity assurance. */
  onRecovery?: (ctx: IdentityProviderContext) => Promise<void>
}
export class IdentityError extends Error {
  constructor(public code: string, public status = 400, message = code) { super(message) }
}
