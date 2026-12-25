import type { ActorRef } from '@/types'
import type { RecruitmentContext } from '@/lib/recruitment'
import type { StoredNote, StoredNoteAttachment } from '@/types/storedNotes'
import { actorKey } from '@/lib/identity'
import { validityExpiresAt } from '@/lib/accountExpiry'

import { NOTE_FILE_LIMIT, NOTE_FILE_TYPES, noteFileType, safeNoteFileName } from '@/lib/noteFileRules'
export { NOTE_FILE_LIMIT, NOTE_FILE_COUNT, NOTE_TEXT_LIMIT, NOTE_FILE_ACCEPT, NOTE_FILE_TYPES, noteFileType, safeNoteFileName } from '@/lib/noteFileRules'

export function canUseNoteStore(context: RecruitmentContext, now = Date.now()): boolean {
  const { normalId, active } = context
  if (!normalId || !active || !context.normals.some(person => person.id === normalId)) return false
  if (active.kind === 'normal') return active.normalId === normalId
  const role = context.virtuals.find(role => role.id === active.virtualId)
  if (!role || role.status !== 'active' || (validityExpiresAt(role.duration) ?? Infinity) <= now || context.entities.find(entity => entity.id === role.entityId)?.status !== 'active') return false
  const link = role.links?.find(link => link.normalId === normalId)
  return role.links ? !!link && link.status === 'active' && (validityExpiresAt(link.validity) ?? Infinity) > now : role.linkedNormalId === normalId
}

export function ownsStoredNote(note: StoredNote, normalId: string | null, actor: ActorRef | null): boolean {
  return !!normalId && !!actor && note.ownerNormalId === normalId && actorKey(note.owner) === actorKey(actor)
}

export function validNoteAttachment(file: unknown): file is StoredNoteAttachment {
  const f = file as StoredNoteAttachment | undefined
  return !!f && /^[a-f0-9]{48}$/.test(f.id) && f.url === '/api/note-files?id=' + f.id &&
    typeof f.name === 'string' && f.name === safeNoteFileName(f.name) && f.name.length <= 200 &&
    NOTE_FILE_TYPES.includes(f.type) && Number.isInteger(f.size) && f.size > 0 && f.size <= NOTE_FILE_LIMIT &&
    f.kind === (f.type.startsWith('image/') ? 'image' : 'file')
}

export function noteFileHeaders(normalId: string, owner: ActorRef): Record<string, string> {
  return { 'x-idgate-person': normalId, 'x-idgate-account-kind': owner.kind, 'x-idgate-account-id': owner.kind === 'normal' ? owner.normalId : owner.virtualId }
}

export async function uploadNoteFile(file: File, normalId: string, owner: ActorRef, requestId: string, signal?: AbortSignal): Promise<StoredNoteAttachment> {
  const type = noteFileType(file)
  if (!file.size || file.size > NOTE_FILE_LIMIT) throw new Error('note-file-too-large')
  if (!type) throw new Error('note-file-type')
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onerror = () => reject(new Error('note-file-unavailable'))
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.readAsDataURL(file)
  })
  const response = await fetch('/api/note-files', { method: 'POST', headers: { ...noteFileHeaders(normalId, owner), 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ requestId, name: safeNoteFileName(file.name), type, content }) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || !validNoteAttachment(body)) throw new Error(typeof body.error === 'string' ? body.error : 'note-file-unavailable')
  return body
}

export async function readNoteFile(file: StoredNoteAttachment, normalId: string, owner: ActorRef, signal?: AbortSignal): Promise<Blob> {
  if (!validNoteAttachment(file)) throw new Error('note-file-unavailable')
  const response = await fetch(file.url, { headers: noteFileHeaders(normalId, owner), signal })
  if (!response.ok) throw new Error('note-file-unavailable')
  const blob = await response.blob()
  if (blob.size !== file.size) throw new Error('note-file-unavailable')
  return blob
}
