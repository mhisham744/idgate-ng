import type { ActorRef, EntityClass, LegalEntity, VirtualCharacter } from '@/types'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'

const RELATION_ADMINS: Partial<Record<EntityClass, EntityClass>> = {
  vendor: 'admin-vendor', customer: 'admin-customer',
  'gov-auth': 'admin-gov-auth', 'other-relation': 'admin-other-relation',
}
export function directoryAdminClass(role?: VirtualCharacter): EntityClass | undefined {
  return CONCEPT_19_ENABLED && role?.entityClass ? RELATION_ADMINS[role.entityClass] : undefined
}

/** Additional Directory boundary; existing contact/communication-area rules still apply. */
export function relationDirectoryAllows(context: { virtuals: VirtualCharacter[]; entities: LegalEntity[] }, actor: ActorRef, target: ActorRef): boolean {
  const required = actor.kind === 'virtual' ? directoryAdminClass(context.virtuals.find(role => role.id === actor.virtualId)) : undefined
  if (!required) return true
  if (target.kind !== 'virtual' || actor.kind !== 'virtual' || target.virtualId === actor.virtualId) return false
  const role = context.virtuals.find(item => item.id === target.virtualId)
  if (!role || role.entityClass !== required || role.status !== 'active' ||
    !context.entities.some(entity => entity.id === role.entityId && entity.status === 'active')) return false
  return role.links ? role.links.some(link => link.status === 'active') : !!role.linkedNormalId
}
