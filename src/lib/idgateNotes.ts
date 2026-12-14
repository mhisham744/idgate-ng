import type { ActorRef, Notification } from '@/types'
import { directoryActors, type RecruitmentContext } from '@/lib/recruitment'
import { activeAuthorizedRole, type RoleAccessContext } from '@/lib/roleAccess'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'

export const IDGATE_NOTE_TYPES = [
  { value: 'notification', en: 'Notification', ar: 'إشعار' },
  { value: 'requirements', en: 'Requirements', ar: 'متطلبات' },
  { value: 'complaint', en: 'Complaint', ar: 'شكوى' },
] as const
export type IdGateNoteType = NonNullable<Notification['idgateType']>
export const idgateNoteTypeLabel = (type: Notification['idgateType'], ar = false) => {
  const item = IDGATE_NOTE_TYPES.find(option => option.value === type)
  return item ? ar ? item.ar : item.en : ''
}
export interface IdGateNoteContext extends RecruitmentContext, RoleAccessContext {
  canCommunicate: (from: ActorRef, to: ActorRef) => boolean
}

/** Automatic recipients use the same Directory scope as ordinary note composers. */
export function idgateNoteRecipients(context: IdGateNoteContext): ActorRef[] {
  if (!CONCEPT_16_ENABLED || !activeAuthorizedRole(context, 'tool.idgateNote') || !context.active) return []
  return directoryActors(context, context.active).filter(ref => {
    if (ref.kind !== 'virtual' || !context.canCommunicate(context.active!, ref)) return false
    const role = context.virtual(ref.virtualId)
    const hosted = role?.links ? role.links.some(link => link.status === 'active' && context.normals.some(person => person.id === link.normalId)) : context.normals.some(person => person.id === role?.linkedNormalId)
    return role?.entityClass === 'com-admin' && role.status === 'active' && !!hosted && context.entity(role.entityId)?.status === 'active'
  })
}
