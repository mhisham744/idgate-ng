import type { ActorRef, LegalEntity, PermissionSet, TransactionKey, VirtualCharacter } from '@/types'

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
  const holdsRole = role.links
    ? role.links.some(link => link.normalId === context.normalId && link.status === 'active')
    : role.linkedNormalId === context.normalId
  if (!holdsRole || context.entity(role.entityId)?.status !== 'active' || !context.can(key)) return undefined
  return role
}
