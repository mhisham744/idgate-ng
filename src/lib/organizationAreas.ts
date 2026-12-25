import type { ActorRef, CommunicationArea, LegalEntity } from '@/types'

type AreaContext = {
  normalId: string | null
  active: ActorRef | null
  communicationAreas: CommunicationArea[]
  entities: LegalEntity[]
}

/** A draft is not a source of authority to join an already-used area. */
export function canUseOrganizationArea(context: AreaContext, areaId: string | undefined, draftId?: string): boolean {
  const { normalId, active, communicationAreas, entities } = context
  if (!normalId || active?.kind !== 'normal' || active.normalId !== normalId || !areaId) return false
  const area = communicationAreas.find(item => item.id === areaId)
  if (!area) return false
  // Existing authorized drafts keep their chosen area, including legacy drafts.
  const draft = draftId ? entities.find(item => item.id === draftId) : undefined
  if (draft?.status === 'draft' && draft.adminNormalId === normalId && draft.communicationAreaId === areaId) return true
  const assigned = entities.filter(item => item.communicationAreaId === areaId)
  if (assigned.some(item => item.status === 'active' && (item.adminNormalId === normalId || item.managingDirectorNormalId === normalId))) return true
  // A person can create their first organization in their own unused area.
  return assigned.length === 0 && area.createdByNormalId === normalId
}
