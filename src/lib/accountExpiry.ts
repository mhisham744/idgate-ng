import type { ActorRef, DelegationShareRecord, LinkRequest, Message, Validity, VirtualCharacter, VirtualDelegationGrant, VirtualLink } from '../types/index.js'

/** Legacy date-only business validity uses Egypt time, independent of the device. */
export const ACCOUNT_VALIDITY_TIME_ZONE = 'Africa/Cairo'
const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: ACCOUNT_VALIDITY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const dateCache = new Map<string, number>()
const DAY = 86_400_000

function localDate(at: number) {
  const parts = businessDate.formatToParts(at)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}

/** Date-only windows include their entire final day; zoned timestamps end at that instant. */
export function validityExpiresAt(validity?: Validity): number | null {
  if (!validity || validity.open || typeof validity.to !== 'string' || !validity.to) return null
  const end = validity.to
  if (/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    const midnight = Date.parse(end + 'T00:00:00.000Z')
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== end) return null
    const cached = dateCache.get(end)
    if (cached != null) return cached
    // Find the first instant of the following local date. This also handles
    // daylight-saving changes at midnight, including a skipped midnight.
    let lower = midnight - DAY
    let upper = midnight + 2 * DAY
    while (upper - lower > 1) {
      const middle = Math.floor((upper + lower) / 2)
      if (localDate(middle) <= end) lower = middle
      else upper = middle
    }
    if (dateCache.size >= 2048) dateCache.clear()
    dateCache.set(end, upper)
    return upper
  }
  // Unzoned date-times would have different meanings on different clients.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(end)) return null
  const date = Date.parse(end.slice(0, 10) + 'T00:00:00Z')
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== end.slice(0, 10)) return null
  const at = Date.parse(end)
  return Number.isFinite(at) ? at : null
}

type ExpiryWorld = { virtuals?: VirtualCharacter[]; messages?: Message[]; linkRequests?: LinkRequest[]; delegationShares?: DelegationShareRecord[] }
type ExpiryEvent = { virtualId: string; normalId: string; at: number; grant?: VirtualDelegationGrant; linkExpired?: boolean }
const attached = (link: VirtualLink) => ['active', 'blocked', 'waiting'].includes(link.status)
const earliest = (...values: (number | null)[]): number | null => {
  const present = values.filter((value): value is number => value != null)
  return present.length ? Math.min(...present) : null
}
const grantsOf = (link: VirtualLink) => (Array.isArray(link.delegations) ? link.delegations : (link.delegation ? [link.delegation] : []))
  .filter(grant => grant && typeof grant.subject === 'string')
const linksOf = (role: VirtualCharacter): VirtualLink[] => !role ? [] : Array.isArray(role.links) ? role.links.filter(link => link && typeof link.normalId === 'string') : (role.linkedNormalId ? [{
  normalId: role.linkedNormalId, status: role.status === 'blocked' ? 'blocked' : 'active', connectedAt: role.connectedAt,
}] : [])
const eventId = (kind: string, ...parts: string[]) => 'account-expiry:' + kind + ':' + parts.map(encodeURIComponent).join(':')
const actorId = (ref: ActorRef) => ref.kind === 'normal' ? 'n:' + ref.normalId : 'v:' + ref.virtualId
const NO_REPLY = 'This is an automated no-reply notice.'

/** Earliest pending expiry, including overdue items, for cheap server metadata checks. */
export function nextAccountExpiryAt(input: object): number | null {
  const world = input as ExpiryWorld
  let next: number | null = null
  for (const role of world.virtuals ?? []) {
    for (const link of linksOf(role)) {
      if (!attached(link)) continue
      next = earliest(next, validityExpiresAt(role.duration), validityExpiresAt(link.validity))
      for (const grant of grantsOf(link)) next = earliest(next, validityExpiresAt(grant.validity))
    }
  }
  return next
}

/**
 * Pure, deterministic transition shared by the browser and state API. No fields
 * are deleted, no live services are used, and unrelated state keeps its identity.
 * Callers gate this feature and commit the returned world atomically using CAS.
 */
export function applyAccountExpiry<T extends object>(input: T, now = Date.now(), options: { englishOnly?: boolean } = {}): { world: T; changed: boolean; nextExpiryAt: number | null } {
  const englishOnly = options.englishOnly !== false
  const label = (en: string, ar: string) => englishOnly ? en : en + ' / ' + ar
  const world = input as T & ExpiryWorld
  const due = nextAccountExpiryAt(world)
  if (!Number.isFinite(now) || due == null || due > now) return { world: input, changed: false, nextExpiryAt: due }
  const events: ExpiryEvent[] = []
  const messages = [...(world.messages ?? [])]
  const messageIds = new Set(messages.map(message => message.id))
  const addNotice = (id: string, from: ActorRef, to: ActorRef, subject: string, body: string, at: number) => {
    if (messageIds.has(id)) return
    messageIds.add(id)
    messages.push({ id, threadId: id, from, to: [to], subject, body: body + '\n\n' + label(NO_REPLY, 'هذا إشعار آلي بلا رد.'), createdAt: new Date(at).toISOString(),
      system: true, readBy: [], savedBy: [] })
  }
  const virtuals = (world.virtuals ?? []).map(role => {
    if (!role) return role
    let changed = false
    let disconnectedAt = role.disconnectedAt
    const links = linksOf(role).map(link => {
      if (!attached(link)) return link
      let next = link
      const sourceGrants = grantsOf(link)
      const expiredGrants: NonNullable<VirtualLink['expiredDelegations']> = []
      const remaining = sourceGrants.filter(grant => {
        const at = validityExpiresAt(grant.validity)
        if (at == null || at > now) return true
        events.push({ virtualId: role.id, normalId: link.normalId, grant, at })
        expiredGrants.push({ grant, expiredAt: new Date(at).toISOString() })
        const to: ActorRef = { kind: 'virtual', virtualId: role.id, hostNormalId: link.normalId }
        addNotice(eventId('delegation', role.id, link.normalId, grant.delegationId ?? grant.subject, String(at), link.connectedAt ?? ''),
          { kind: 'normal', normalId: link.normalId }, to, label('Delegation expired', 'انتهى التفويض'),
          `The delegation “${grant.subject}” has expired and was removed from ${role.positionName}.${englishOnly ? '' : '\nانتهت صلاحية التفويض وتمت إزالته من الحساب الافتراضي.'}\n${label('Subject', 'الموضوع')}: ${grant.subject}\n${label('Validity', 'الصلاحية')}: ${grant.validity?.to}\n${label('Account', 'الحساب')}: ${role.id}\n${label('User', 'المستخدم')}: ${link.normalId}`, at)
        return false
      })
      if (remaining.length !== sourceGrants.length) {
        // An explicit empty array must override inherited legacy role grants.
        const history = link.expiredDelegations ?? []
        next = { ...next, delegations: remaining, delegation: undefined, expiredDelegations: [ ...history,
          ...expiredGrants.filter(item => !history.some(old => old.expiredAt === item.expiredAt && JSON.stringify(old.grant) === JSON.stringify(item.grant))) ] }
        changed = true
      }
      const at = earliest(validityExpiresAt(role.duration), validityExpiresAt(link.validity))
      if (at != null && at <= now) {
        const stamp = new Date(at).toISOString()
        events.push({ virtualId: role.id, normalId: link.normalId, at, linkExpired: true })
        next = { ...next, status: 'unlinked', disconnectedAt: stamp }
        disconnectedAt = !disconnectedAt || stamp > disconnectedAt ? stamp : disconnectedAt
        changed = true
        addNotice(eventId('link', role.id, link.normalId, String(at), link.connectedAt ?? ''),
          { kind: 'virtual', virtualId: role.id, hostNormalId: link.normalId }, { kind: 'normal', normalId: link.normalId },
          label('Virtual account unlinked', 'تم إلغاء ربط الحساب الافتراضي'),
          `The link to ${role.positionName} has expired. This virtual account has been automatically UNLINKED from your personal account.${englishOnly ? '' : '\nانتهت صلاحية الربط وتم إلغاء ربط الحساب الافتراضي بحسابك الشخصي تلقائيًا.'}\n${label('Account', 'الحساب')}: ${role.id}\n${label('Expired at', 'وقت الانتهاء')}: ${stamp}`, at)
      }
      return next
    })
    if (!changed) return role
    const primary = links.find(link => link.status === 'active')
    return { ...role, links, linkedNormalId: primary?.normalId ?? null,
      status: role.status === 'blocked' ? 'blocked' as const : primary ? 'active' as const : 'unlinked' as const,
      connectedAt: primary?.connectedAt ?? role.connectedAt, disconnectedAt }
  })
  if (!events.length) return { world: input, changed: false, nextExpiryAt: due }
  const linkRequests = world.linkRequests?.map(request => request.status === 'pending' && events.some(event =>
    event.linkExpired && event.virtualId === request.virtualId && event.normalId === request.targetNormalId)
    ? { ...request, status: 'rejected' as const } : request)
  const delegationShares = world.delegationShares?.map(record => {
    const event = events.filter(item => item.virtualId === record.sourceVirtualId && item.normalId === record.sourceNormalId &&
      (item.linkExpired || (item.grant?.delegationId && record.sourceDelegationId ? item.grant.delegationId === record.sourceDelegationId : item.grant?.subject === record.sourceSubject)))
      .sort((a, b) => a.at - b.at)[0]
    if (!event || record.status === 'unavailable' && record.sourceFingerprint === 'null') return record
    const reason = event.linkExpired ? label('Account link expired', 'انتهت صلاحية ربط الحساب') : label('Delegation expired', 'انتهى التفويض')
    addNotice(eventId('share', record.sourceVirtualId, record.sourceNormalId, record.sourceKey, actorId(record.to), String(event.at)),
      record.from, record.to, label('Delegation no longer valid', 'لم يعد التفويض ساريًا'),
      `${reason}.\n${label('Subject', 'الموضوع')}: ${record.snapshot.subject}\n${label('Organization', 'المؤسسة')}: ${record.snapshot.organization}\n${label('Account', 'الحساب')}: ${record.snapshot.accountAddress}`, event.at)
    return { ...record, status: 'unavailable' as const, sourceFingerprint: 'null',
      history: [...record.history, { at: new Date(event.at).toISOString(), reason }] }
  })
  const next = { ...input, virtuals, messages, ...(linkRequests ? { linkRequests } : {}), ...(delegationShares ? { delegationShares } : {}) } as T
  return { world: next, changed: true, nextExpiryAt: nextAccountExpiryAt(next) }
}
