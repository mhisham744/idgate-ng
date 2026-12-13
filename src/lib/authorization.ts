import type { ActorRef, LegalEntity, PermissionSet, TransactionKey, VirtualCharacter } from '@/types'

type Context = {
  active: ActorRef | null
  normalId: string | null
  entities: LegalEntity[]
  virtual: (id: string) => VirtualCharacter | undefined
  can: (key: TransactionKey, ability?: keyof PermissionSet) => boolean
}

/** Personal draft setup remains available; published organizations use their acting role's grants. */
export function canManageEntity(context: Context, entityId: string | undefined, key: TransactionKey): boolean {
  if (!entityId || !context.active || !context.normalId) return false
  const entity = context.entities.find(item => item.id === entityId)
  if (!entity) return false
  if (context.active.kind === 'normal') return entity.status === 'draft' && entity.adminNormalId === context.normalId
  const role = context.virtual(context.active.virtualId)
  const link = role?.links?.find(item => item.normalId === context.normalId)
  const hosted = link ? link.status === 'active' : role?.linkedNormalId === context.normalId
  return !!hosted && role?.status === 'active' && role.entityId === entityId && context.can(key)
}
