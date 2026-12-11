import type { NoteKind, NoteRecipient, Notification, TransactionKey } from '@/types'
import { actorKey } from '@/lib/identity'

export const isAssessmentNote = (note: Pick<Notification, 'kind'>): boolean =>
  note.kind === 'valuation' || note.kind === 'voting' || note.kind === 'election'

/** Cancelled is a separate terminal state; zero-recipient legacy notes are not closed. */
export const isNoteClosed = (note: Pick<Notification, 'recipients'>): boolean =>
  !!note.recipients?.length && note.recipients.every((recipient) => recipient.status === 'closed')

/** Understand historical deadline closures as well as the explicit persisted marker. */
export const isNotResponded = (recipient: NoteRecipient): boolean =>
  recipient.notResponded === true || (recipient.status === 'closed' && recipient.thread.some((entry) => entry.type === 'system' && entry.text === 'deadline-closed'))

export function notificationDeadline(note: Pick<Notification, 'targetDate' | 'targetTime'>): number | undefined {
  if (!note.targetDate) return undefined
  const deadline = new Date(`${note.targetDate.slice(0, 10)}T${note.targetTime || '23:59'}:00`).getTime()
  return Number.isFinite(deadline) ? deadline : undefined
}

export const isAssessmentPastDeadline = (note: Notification, now = Date.now()): boolean => {
  const deadline = notificationDeadline(note)
  return isAssessmentNote(note) && deadline !== undefined && now > deadline
}

export function hasCompleteAssessment(note: Notification, recipient: NoteRecipient): boolean {
  if (note.kind === 'valuation') return !!recipient.rating
  if (note.kind === 'election' && note.sections?.length) {
    return note.sections.every((section, index) => {
      const selected = recipient.sectionChoices?.[index] ?? []
      return selected.length === Math.min(section.max, section.options.length) && selected.every((option) => section.options.includes(option))
    })
  }
  return !!note.ballot?.length && note.ballot.every((_, index) => ['agree', 'disagree'].includes(recipient.ballotChoices?.[index] ?? ''))
}

export function notificationPermission(kind: NoteKind): TransactionKey {
  if (kind === 'valuation' || kind === 'voting' || kind === 'election') return `tool.${kind}`
  if (kind === 'complaint' || kind === 'meeting' || kind === 'conference') return `tool.${kind}`
  if (kind === 'idgate') return 'tool.idgateNote'
  return `note.${kind}`
}

/** Unread is tracked per viewer identity, including frozen/cancelled/closed notes. */
export function noteThreadHasUnseen(recipient: NoteRecipient, viewerKey: string): boolean {
  return recipient.thread.some((entry) => actorKey(entry.by) !== viewerKey && !(entry.readBy ?? []).includes(viewerKey))
}

export function notificationHasUnseen(note: Notification, keys: Set<string>): boolean {
  const senderKey = actorKey(note.from)
  if (keys.has(senderKey) && (note.recipients ?? []).some((recipient) => noteThreadHasUnseen(recipient, senderKey))) return true
  return (note.recipients ?? []).some((recipient) => {
    const recipientKey = actorKey(recipient.ref)
    return keys.has(recipientKey) && recipientKey !== senderKey && (
      !(note.readBy ?? []).includes(recipientKey) || noteThreadHasUnseen(recipient, recipientKey)
    )
  })
}

/** A single note counts once when it needs a response or carries unread activity. */
export function notificationNeedsAttention(note: Notification, keys: Set<string>): boolean {
  return notificationHasUnseen(note, keys) || (!note.cancelled && !note.frozen && note.needsResponse &&
    (note.recipients ?? []).some((recipient) => keys.has(actorKey(recipient.ref)) && recipient.status === 'pending'))
}

// Short aliases shared by the shell, overview, and Statements page.
export const noteNeedsAttention = notificationNeedsAttention
export const noteHasUnseen = notificationHasUnseen
