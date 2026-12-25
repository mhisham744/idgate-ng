import type { ActorRef } from './index.js'

/** Uploaded bytes stay outside the shared workspace; only durable metadata syncs. */
export interface StoredNoteAttachment {
  id: string
  url: string
  name: string
  type: string
  size: number
  kind: 'image' | 'file'
}

export interface StoredNote {
  id: string
  ownerNormalId: string
  owner: ActorRef
  account: ActorRef
  /** Keep the original label usable if an old Directory account is renamed or removed. */
  accountName: string
  accountAddress: string
  subject: string
  note: string
  attachments: StoredNoteAttachment[]
  createdAt: string
  updatedAt: string
}

export interface StoredNoteInput {
  id?: string
  account: ActorRef
  subject: string
  note: string
  attachments?: StoredNoteAttachment[]
}
