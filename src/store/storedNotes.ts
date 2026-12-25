import type { ActorRef } from '@/types'
import type { RecruitmentContext } from '@/lib/recruitment'
import type { StoredNote, StoredNoteInput } from '@/types/storedNotes'
import { directoryActors } from '@/lib/recruitment'
import { actorKey, personalAddress, virtualAddress, uid } from '@/lib/identity'
import { canUseNoteStore, ownsStoredNote, validNoteAttachment, NOTE_FILE_COUNT, NOTE_TEXT_LIMIT } from '@/lib/storedNotes'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'

export interface StoredNotesContext extends RecruitmentContext { storedNotes?: StoredNote[] }
export interface StoredNoteActions {
  saveStoredNote: (input: StoredNoteInput) => string
  deleteStoredNote: (id: string) => void
}

function labelFor(ref: ActorRef, context: StoredNotesContext) {
  if (ref.kind === 'normal') {
    const person = context.normals.find(person => person.id === ref.normalId)
    return { accountName: person?.fullName ?? '', accountAddress: person ? person.internalCode || personalAddress(person) : '' }
  }
  const role = context.virtuals.find(role => role.id === ref.virtualId), entity = context.entities.find(entity => entity.id === role?.entityId)
  const hostId = ref.hostNormalId ?? (role?.links?.some(link => link.normalId === context.normalId && link.status === 'active') ? context.normalId : role?.linkedNormalId)
  const host = context.normals.find(person => person.id === hostId)
  return { accountName: host ? host.fullName + ' · ' + role?.positionName : role?.positionName ?? '', accountAddress: role && entity ? virtualAddress({ ...role, linkedNormalId: host?.id ?? null }, entity, host) : '' }
}

export function createStoredNoteActions(set: (patch: { storedNotes: StoredNote[] | undefined }) => void, get: () => StoredNotesContext): StoredNoteActions {
  const commit = (next: StoredNote[], previous: StoredNote[] | undefined) => {
    try { set({ storedNotes: next }) }
    catch (error) { try { set({ storedNotes: previous }) } catch {} throw error }
  }
  return {
    saveStoredNote(input) {
      const state = get()
      if (!CONCEPT_19_ENABLED || !canUseNoteStore(state)) throw new Error('note-store-not-authorized')
      const existing = input.id ? state.storedNotes?.find(note => note.id === input.id) : undefined
      if (input.id && (!existing || !ownsStoredNote(existing, state.normalId, state.active))) throw new Error('note-store-not-authorized')
      const validActor = input.account && (input.account.kind === 'normal' ? typeof input.account.normalId === 'string' : input.account.kind === 'virtual' && typeof input.account.virtualId === 'string')
      if (!validActor) throw new Error('note-account-required')
      const canonical = directoryActors(state, state.active!).find(account => actorKey(account) === actorKey(input.account))
      // A historic note remains editable after a contact leaves the Directory.
      // Every newly selected account must still be in the current Directory.
      const account = canonical ?? (existing && actorKey(existing.account) === actorKey(input.account) ? existing.account : undefined)
      if (!account) throw new Error('note-account-unavailable')
      const attachments = input.attachments ?? []
      if (typeof input.subject !== 'string' || !input.subject.trim() || input.subject.length > 240 ||
        typeof input.note !== 'string' || input.note.length > NOTE_TEXT_LIMIT || (!input.note.trim() && !attachments.length) ||
        !Array.isArray(attachments) || attachments.length > NOTE_FILE_COUNT || !attachments.every(validNoteAttachment) || new Set(attachments.map(file => file.id)).size !== attachments.length) throw new Error('invalid-stored-note')
      const at = new Date().toISOString(), id = existing?.id ?? uid('stored-note')
      const labels = canonical ? labelFor(account, state) : { accountName: existing!.accountName, accountAddress: existing!.accountAddress }
      const note: StoredNote = { id, ownerNormalId: state.normalId!, owner: state.active!.kind === 'normal' ? { kind: 'normal', normalId: state.normalId! } : { kind: 'virtual', virtualId: state.active!.virtualId, hostNormalId: state.normalId! },
        account: { ...account }, ...labels, subject: input.subject.trim(), note: input.note.trim(),
        attachments: attachments.map(({ id, url, name, type, size, kind }) => ({ id, url, name, type, size, kind })), createdAt: existing?.createdAt ?? at, updatedAt: at }
      commit(existing ? (state.storedNotes ?? []).map(item => item.id === id ? note : item) : [note, ...(state.storedNotes ?? [])], state.storedNotes)
      return id
    },
    deleteStoredNote(id) {
      const state = get(), record = state.storedNotes?.find(note => note.id === id)
      if (!CONCEPT_19_ENABLED || !canUseNoteStore(state) || !record || !ownsStoredNote(record, state.normalId, state.active)) throw new Error('note-store-not-authorized')
      commit((state.storedNotes ?? []).filter(note => note.id !== id), state.storedNotes)
    },
  }
}
