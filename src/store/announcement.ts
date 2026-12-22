import type { ActorRef, Message } from '@/types'
import type { AdvertisingAudienceContext } from '@/lib/advertising'
import type { RoleAccessContext } from '@/lib/roleAccess'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { allowedDirectoryGroups } from '@/lib/advertising'
import { directoryActors } from '@/lib/recruitment'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { actorKey, uid } from '@/lib/identity'
import { useI18n } from '@/i18n'

export interface AnnouncementInput { type: 'statement' | 'declaration'; description: string; to: ActorRef[]; groupIds: string[] }
export type AnnouncementError = 'not-authorized' | 'invalid-fields' | 'invalid-recipients' | 'no-recipients' | 'storage-failed'
export type AnnouncementResult = { ok: true; count: number } | { ok: false; error: AnnouncementError }
export interface AnnouncementContext extends AdvertisingAudienceContext, RoleAccessContext { messages: Message[]; stamp: (ref: ActorRef) => ActorRef }
export interface AnnouncementActions { sendAnnouncement: (input: AnnouncementInput) => AnnouncementResult }

export function canAnnounce(context: RoleAccessContext): boolean {
  return CONCEPT_17_ENABLED && activeAuthorizedRole(context, 'tool.announcement')?.entityClass === 'com-admin'
}

export function announcementRecipients(input: Pick<AnnouncementInput, 'to' | 'groupIds'>, context: AnnouncementContext): ActorRef[] | null {
  const active = context.active
  if (!active || !Array.isArray(input.to) || !Array.isArray(input.groupIds) || input.to.length + input.groupIds.length > 500) return null
  const allowed = new Set(directoryActors(context, active).map(actorKey)), groups = allowedDirectoryGroups(context)
  if (input.to.some(ref => !ref || !['normal', 'virtual'].includes(ref.kind) || !allowed.has(actorKey(ref))) || input.groupIds.some(id => !groups.has(id))) return null
  const selected = [...input.to, ...input.groupIds.flatMap(id => id.startsWith('node:') ? context.nodeRecipients(id.slice(5)) : context.groupRecipients(id))]
  const result = new Map<string, ActorRef>()
  for (const ref of selected) {
    if (actorKey(ref) === actorKey(active) || !context.canCommunicate(active, ref)) continue
    if (ref.kind === 'normal') {
      if (context.normals.some(person => person.id === ref.normalId)) result.set(actorKey(ref), { kind: 'normal', normalId: ref.normalId })
    } else {
      const role = context.virtual(ref.virtualId)
      const hosted = role?.links ? role.links.some(link => link.status === 'active') : !!role?.linkedNormalId
      if (role?.status === 'active' && hosted && context.entity(role.entityId)?.status === 'active') result.set(actorKey(ref), { kind: 'virtual', virtualId: ref.virtualId })
    }
  }
  return [...result.values()]
}

export function createAnnouncementActions(set: (patch: Pick<AnnouncementContext, 'messages'>) => void, get: () => AnnouncementContext): AnnouncementActions {
  return { sendAnnouncement(input) {
    const state = get()
    if (!canAnnounce(state) || !state.active) return { ok: false, error: 'not-authorized' }
    if (!['statement', 'declaration'].includes(input.type) || typeof input.description !== 'string' || !input.description.trim() || input.description.trim().length > 10000) return { ok: false, error: 'invalid-fields' }
    const recipients = announcementRecipients(input, state)
    if (!recipients) return { ok: false, error: 'invalid-recipients' }
    if (!recipients.length) return { ok: false, error: 'no-recipients' }
    const ar = useI18n.getState().lang === 'ar', from = state.stamp(state.active), createdAt = new Date().toISOString()
    const label = input.type === 'statement' ? ar ? 'بيان' : 'Statement' : ar ? 'تصريح' : 'Declaration'
    const messages: Message[] = recipients.map(to => ({
      id: uid('m'), threadId: uid('t'), from, to: [to], subject: (ar ? 'إعلان رسمي · ' : 'Announcement · ') + label,
      body: input.description.trim(), announcementType: input.type, createdAt, readBy: [actorKey(from)], savedBy: [], system: true,
    }))
    try { set({ messages: [...messages, ...state.messages] }) }
    catch { try { set({ messages: state.messages }) } catch {} return { ok: false, error: 'storage-failed' } }
    return { ok: true, count: messages.length }
  } }
}
