import type { ActiveAccount, ActorRef, VirtualCharacter } from '@/types'
import { useStore } from '@/store'
import { personalAddress, virtualAddress } from '@/lib/identity'
import { Avatar } from '@/ui/primitives'
import { PresenceIndicator } from './PresenceIndicator'

export interface Resolved {
  displayName: string
  address: string
  color: string
  isVirtual: boolean
  positionName?: string
  entityName?: string
  /** Profile photo (personal accounts; host photo for virtuals), if set. */
  photo?: string
  /** The ONE identity line shown on posts: search name (personal) or full address (virtual). */
  searchName?: string
}

/**
 * Which person to show as the host of a virtual entity. A virtual entity can be
 * shared by several linked people, so the primary `linkedNormalId` is NOT enough:
 *  1. the host stamped on the reference (who actually acted), if still a link;
 *  2. else the signed-in viewer when they themselves are linked to it (their own
 *     identity list must show THEIR address, never another holder's);
 *  3. else the primary active host.
 */
export function hostFor(v: VirtualCharacter, ref: { hostNormalId?: string }, viewerNormalId: string | null): string | null {
  const linked = (id: string) => v.linkedNormalId === id || (v.links ?? []).some((l) => l.normalId === id)
  const activeLink = (id: string) => v.linkedNormalId === id || (v.links ?? []).some((l) => l.normalId === id && l.status === 'active')
  if (ref.hostNormalId && linked(ref.hostNormalId)) return ref.hostNormalId
  if (viewerNormalId && activeLink(viewerNormalId)) return viewerNormalId
  return v.linkedNormalId ?? null
}

/** Resolve any actor/account reference into display fields. */
export function useResolveActor() {
  const normals = useStore((s) => s.normals)
  const virtuals = useStore((s) => s.virtuals)
  const entities = useStore((s) => s.entities)
  const viewer = useStore((s) => s.normalId)

  return (ref: ActorRef | ActiveAccount | null | undefined): Resolved => {
    if (!ref) return { displayName: '—', address: '', color: '#94a3b8', isVirtual: false }
    if (ref.kind === 'normal') {
      const n = normals.find((x) => x.id === ref.normalId)
      if (!n) return { displayName: '—', address: '', color: '#94a3b8', isVirtual: false }
      return {
        displayName: n.fullName,
        address: n.internalCode || personalAddress(n),
        color: n.avatarColor,
        isVirtual: false,
        photo: n.photo,
        searchName: n.searchName || `${n.firstName} ${n.surname}`,
      }
    }
    const v = virtuals.find((x) => x.id === ref.virtualId)
    if (!v) return { displayName: '—', address: '', color: '#94a3b8', isVirtual: true }
    const entity = entities.find((e) => e.id === v.entityId)
    const hostId = hostFor(v, ref as { hostNormalId?: string }, viewer)
    const host = hostId ? normals.find((n) => n.id === hostId) : null
    const addr = entity ? virtualAddress({ ...v, linkedNormalId: host ? host.id : null }, entity, host) : v.positionName
    return {
      displayName: host ? `${host.fullName} · ${v.positionName}` : v.positionName,
      address: addr,
      color: entity?.logoColor ?? '#4f46e5',
      isVirtual: true,
      positionName: v.positionName,
      entityName: entity?.commercialName,
      searchName: addr,
    }
  }
}

/** Compact identity chip: avatar + name + address. */
export function ActorLine({
  actor,
  size = 40,
  showAddress = true,
  trailing,
}: {
  actor: ActorRef | ActiveAccount | null | undefined
  size?: number
  showAddress?: boolean
  trailing?: React.ReactNode
}) {
  const resolve = useResolveActor()
  const r = resolve(actor)
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="relative inline-flex shrink-0">
        <Avatar name={r.displayName} color={r.color} size={size} square={r.isVirtual} photo={r.photo} />
        <PresenceIndicator actor={actor} className="absolute -bottom-0.5 -end-0.5 ring-2 ring-white" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-800 leading-tight">{r.displayName}</div>
        {showAddress && r.address && (
          <div className="truncate font-address text-[11px] text-gate-700">
            <bdi>{r.address}</bdi>
          </div>
        )}
      </div>
      {trailing}
    </div>
  )
}
