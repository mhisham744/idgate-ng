import type { ActorRef, LegalEntity, PermissionSet, TransactionKey, VirtualCharacter } from '@/types'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { validityExpiresAt } from '@/lib/accountExpiry'

export interface RoleAccessContext {
  normalId: string | null
  active: ActorRef | null
  virtual: (id: string) => VirtualCharacter | undefined
  entity: (id: string) => LegalEntity | undefined
  can: (key: TransactionKey, ability?: keyof PermissionSet) => boolean
}

/** A role permission belongs to an active host, not every historical holder. */
export function activeAuthorizedRole(context: RoleAccessContext, key: TransactionKey): VirtualCharacter | undefined {
  if (!context.normalId || context.active?.kind !== 'virtual') return undefined
  const role = context.virtual(context.active.virtualId)
  if (!role || role.status !== 'active') return undefined
  const now = Date.now()
  const valid = (validity: VirtualCharacter['duration'] | undefined) => !CONCEPT_17_ENABLED || (validityExpiresAt(validity) ?? Infinity) > now
  if (!valid(role.duration)) return undefined
  const holdsRole = role.links
    ? role.links.some(link => link.normalId === context.normalId && link.status === 'active' && valid(link.validity))
    : role.linkedNormalId === context.normalId
  if (!holdsRole || context.entity(role.entityId)?.status !== 'active' || !context.can(key)) return undefined
  return role
}
