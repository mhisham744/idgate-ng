import { QUICK_ACCESS_ITEMS } from '@/data/quickAccess'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import type { QuickAccessItem } from '@/data/quickAccess'
import type { ActorRef, LegalEntity, PermissionSet, TransactionKey, VirtualCharacter } from '@/types'

const knownIds = new Set<string>(QUICK_ACCESS_ITEMS.map(item => item.id))
const reservedKeys = new Set(['__proto__', 'prototype', 'constructor'])

/** Keep the user's order and explicit empty choice, accepting only built-in identifiers. */
export function normalizeQuickAccessIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && knownIds.has(id)))]
}

/** Missing/invalid user entries use the empty default; valid saved choices are retained. */
export function normalizeQuickAccessByNormal(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value)
    .filter(([normalId, ids]) => !!normalId && !reservedKeys.has(normalId) && Array.isArray(ids))
    .map(([normalId, ids]) => [normalId, normalizeQuickAccessIds(ids)]))
}

/** Structurally compatible with the app store; no store import or React subscription required. */
export interface QuickAccessContext {
  normalId: string | null
  active: ActorRef | null
  can: (key: TransactionKey, ability?: keyof PermissionSet) => boolean
  virtual: (id: string) => VirtualCharacter | undefined
  entity: (id: string) => LegalEntity | undefined
}

/** Filter the rendered links, never the saved preference. Reader screens keep their existing access. */
export function quickAccessAvailable(item: QuickAccessItem, context: QuickAccessContext): boolean {
  if (!knownIds.has(item.id) || !context.normalId || !context.active) return false
  const personal = context.active.kind === 'normal'
  if (context.active.kind === 'normal' && context.active.normalId !== context.normalId) return false
  if (context.active.kind === 'virtual') {
    const role = context.virtual(context.active.virtualId)
    const link = role?.links?.find(candidate => candidate.normalId === context.normalId)
    if (!role || role.status !== 'active' || (link ? link.status !== 'active' : role.linkedNormalId !== context.normalId)) return false
  }
  switch (item.id) {
    case 'note-store': return CONCEPT_19_ENABLED
    case 'create-vacancy': return !personal && context.can('tool.createVacancy')
    case 'register-organization': return personal && context.can('settings.registerOrganization')
    case 'link-request': return !personal && context.can('admin.createLinkRequest')
    case 'idgate-code': {
      if (context.active.kind !== 'virtual') return false
      const role = context.virtual(context.active.virtualId)
      return !!role && !!context.entity(role.entityId) && context.can('tool.idgateCode')
    }
    case 'groups': return personal || ['admin.createGroupVirtual', 'admin.group.display', 'admin.group.edit', 'admin.group.delete'].some(key => context.can(key as TransactionKey))
    default:
      // Directory, wallet, verification, search, areas, personal data and incoming-grant/log
      // screens permit reading without their separate create/issue/share permissions.
      return true
  }
}
