import type { StructureKind, StructureNode, VirtualCharacter, VirtualLink } from '@/types'
import type { VirtualAccountCode } from '@/types/linkAccountData'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'

export const LINK_STRUCTURE_KINDS: readonly StructureKind[] = ['corporate', 'relation', 'organization', 'geographical']
export type LinkStructure = Partial<Record<StructureKind, string>>
export type LinkAccountData = { structure: LinkStructure; vCodes: VirtualAccountCode[] }
export const defaultCodeTitle = (slot: number) => 'V.Code ' + slot
export const emptyVirtualCodes = (): VirtualAccountCode[] => Array.from({ length: 10 }, (_, index) => ({ slot: index + 1, title: defaultCodeTitle(index + 1), value: '' }))

/** No migration: old links read the saved entity assignment; explicit {} wins. */
export function effectiveLinkStructure(role: VirtualCharacter, normalId?: string | null): LinkStructure {
  if (!CONCEPT_19_ENABLED) return role.structure ?? {}
  const person = normalId ?? role.linkedNormalId ?? role.links?.find(link => link.status === 'active')?.normalId
  const link = person ? role.links?.find(item => item.normalId === person) : undefined
  if (link) return link.structure ?? role.structure ?? {}
  if (role.links && normalId) return {}
  return role.structure ?? {}
}

/** Each criterion must match one active host's complete assignment, not a mix of hosts. */
export function activeLinkStructures(role: VirtualCharacter): { normalId: string; structure: LinkStructure }[] {
  if (role.status !== 'active') return []
  if (role.links) return role.links.filter(link => link.status === 'active').map(link => ({ normalId: link.normalId, structure: effectiveLinkStructure(role, link.normalId) }))
  return role.linkedNormalId ? [{ normalId: role.linkedNormalId, structure: role.structure ?? {} }] : []
}

/** Validate at the store boundary, including stale/foreign nodes and injected fields. */
export function normalizeLinkAccountData(entityId: string, nodes: StructureNode[], input?: Pick<VirtualLink, 'structure' | 'vCodes'>): LinkAccountData | null {
  const raw = input?.structure === undefined ? {} : input.structure, structure: LinkStructure = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !LINK_STRUCTURE_KINDS.includes(key as StructureKind))) return null
  for (const kind of LINK_STRUCTURE_KINDS) {
    const id = raw[kind]
    if (id === undefined || id === '') continue
    if (typeof id !== 'string' || !nodes.some(node => node.id === id && node.entityId === entityId && node.kind === kind && node.level > 0)) return null
    structure[kind] = id
  }
  const codes = input?.vCodes === undefined ? [] : input.vCodes
  if (!Array.isArray(codes) || codes.length > 10) return null
  const seen = new Set<number>(), vCodes: VirtualAccountCode[] = []
  for (const code of codes) {
    if (!code || !Number.isInteger(code.slot) || code.slot < 1 || code.slot > 10 || seen.has(code.slot) || typeof code.title !== 'string' || typeof code.value !== 'string') return null
    const title = code.title.trim() || defaultCodeTitle(code.slot), value = code.value.trim()
    if (title.length > 80 || value.length > 500 || [...(title + value)].some(char => char.charCodeAt(0) < 32 && ![9, 10, 13].includes(char.charCodeAt(0)))) return null
    seen.add(code.slot)
    if (value || title !== defaultCodeTitle(code.slot)) vCodes.push({ slot: code.slot, title, value })
  }
  return { structure, vCodes: vCodes.sort((a, b) => a.slot - b.slot) }
}
