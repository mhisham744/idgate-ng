import type { ActorRef } from '@/types'

export type IdGatePassEntryType = 'one-entry' | 'multiple-entry'
export type IdGatePassStatus = 'scheduled' | 'active' | 'expired'

/** An entry authorization, independent of the issuer’s own identity QR code. */
export interface IdGatePass {
  id: string
  entryType: IdGatePassEntryType
  dateFrom: string
  dateTo: string
  /** Date-only validity follows the issuer’s timezone on every device. */
  timeZone: string
  from: ActorRef
  to: ActorRef
  issuedByNormalId: string
  createdAt: string
  messageId: string
  issuerName: string
  issuerAddress: string
  organizationName: string
  recipientName: string
  recipientAddress: string
  /** Stored text, regenerated as a QR SVG after reload; never an ephemeral blob. */
  qrPayload: string
}

export interface IssueIdGatePassInput {
  entryType: IdGatePassEntryType
  dateFrom: string
  dateTo: string
  recipientAddress: string
}

export type IdGatePassError =
  | 'feature-disabled'
  | 'not-authorized'
  | 'invalid-type'
  | 'invalid-date'
  | 'date-in-past'
  | 'invalid-range'
  | 'recipient-required'
  | 'recipient-not-found'
  | 'recipient-ambiguous'
  | 'storage-failed'

export type IdGatePassResult = { ok: true; passId: string } | { ok: false; error: IdGatePassError }
