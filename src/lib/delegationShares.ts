import type { ActorRef, DelegationItem, DelegationShareRecord, LegalEntity, Message, NormalCharacter, Tawkeel, Validity, VirtualCharacter, VirtualDelegationGrant, VirtualLink } from '@/types'
import { actorKey, personalAddress, virtualAddress } from '@/lib/identity'

type Context = { normals: NormalCharacter[]; virtuals: VirtualCharacter[]; entities: LegalEntity[]; delegations: DelegationItem[] }
export type ShareableDelegation = { key: string; delegationId?: string; subject: string; limitText?: string; limitAmount?: number; authorizationsRequired?: number; validity: Validity }

const dateValid = (value?: string) => !!value && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
export const validWindow = (value: Validity) => value.open || dateValid(value.from) && dateValid(value.to) && value.from! <= value.to!
export const withinWindow = (value: Validity, source: Validity) => validWindow(value) && validWindow(source) && (source.open ||
  !value.open && !!value.from && !!value.to && value.from >= (source.from ?? '') && value.to <= (source.to ?? '9999-12-31'))
export const intersectWindows = (a: Validity, b: Validity): Validity => a.open ? b : b.open ? a :
  { open: false, from: [a.from, b.from].filter(Boolean).sort().at(-1), to: [a.to, b.to].filter(Boolean).sort()[0] }
export const formatValidity = (v: Validity, ar = false) => v.open ? (ar ? 'مفتوحة' : 'Open-ended') : (v.from || '—') + ' → ' + (v.to || '—')

export function accountSnapshot(context: Context, ref: ActorRef) {
  if (ref.kind === 'normal') {
    const person = context.normals.find(n => n.id === ref.normalId)
    return { name: person?.fullName ?? ref.normalId, address: person ? person.internalCode || personalAddress(person) : '' }
  }
  const role = context.virtuals.find(v => v.id === ref.virtualId)
  const entity = context.entities.find(e => e.id === role?.entityId)
  const person = context.normals.find(n => n.id === (ref.hostNormalId ?? role?.linkedNormalId))
  return { name: [person?.fullName, role?.positionName].filter(Boolean).join(' · '),
    address: role && entity ? virtualAddress({ ...role, linkedNormalId: person?.id ?? null }, entity, person) : '' }
}

/** Explicit per-person grants override the role's legacy grants, including an explicit empty list. */
export function assignedDelegations(role: VirtualCharacter, link: VirtualLink | undefined, catalog: DelegationItem[]): VirtualDelegationGrant[] {
  if (link?.delegations != null) return link.delegations
  if (link?.delegation) return [link.delegation]
  return role.delegationSubjects.map((subject, index) => {
    const definition = catalog.find(d => d.entityId === role.entityId && d.subject === subject)
    return { delegationId: definition?.id, subject, limit: role.delegationLimits[index] || definition?.limit,
      limitAmount: definition?.limitAmount, authorizationsRequired: definition?.authorizationsRequired, validity: { open: true } }
  })
}

/** Only the acting person's granted authority can be shared, including legacy role grants. */
export function shareableDelegations(context: Context, virtualId: string, normalId: string): ShareableDelegation[] {
  const role = context.virtuals.find(v => v.id === virtualId && v.status === 'active')
  if (!role) return []
  const link = role.links?.find(l => l.normalId === normalId)
  if (link ? link.status !== 'active' : role.linkedNormalId !== normalId) return []
  const sourceWindow = intersectWindows(role.duration ?? { open: true }, link?.validity ?? { open: true })
  const catalog = context.delegations.filter(d => d.entityId === role.entityId)
  const explicit = link?.delegations != null || !!link?.delegation
  return assignedDelegations(role, link, catalog).map(grant => {
    const definition = catalog.find(d => grant.delegationId ? d.id === grant.delegationId : d.subject === grant.subject)
    return { key: (explicit ? 'link:' : 'role:') + (grant.delegationId ?? definition?.id ?? grant.subject), delegationId: grant.delegationId ?? definition?.id,
      subject: grant.subject, limitText: grant.limit, limitAmount: grant.limitAmount,
      authorizationsRequired: grant.authorizationsRequired ?? definition?.authorizationsRequired,
      validity: intersectWindows(sourceWindow, grant.validity ?? { open: true }) }
  })
}

export const delegationFingerprint = (source: ShareableDelegation | undefined) => JSON.stringify(source ?? null)

export function delegationShareBody(snapshot: DelegationShareRecord['snapshot'], ar = false): string {
  const L = (en: string, value: string) => ar ? value : en
  return [
    [L('Recipient name', 'اسم المستلم'), snapshot.recipientName], [L('Recipient address', 'عنوان المستلم'), snapshot.recipientAddress],
    [L('Subject', 'الموضوع'), snapshot.subject], [L('Maximum amount', 'أقصى مبلغ'), snapshot.limitAmount?.toLocaleString('en-US') ?? snapshot.limitText],
    [L('Number of authorizations', 'عدد التفويضات'), snapshot.authorizationsRequired?.toString()],
    [L('Validity', 'الصلاحية'), formatValidity(snapshot.validity, ar)], [L('Organization', 'المؤسسة'), snapshot.organization],
    [L('User name', 'اسم المستخدم'), snapshot.userName], [L('Account address', 'عنوان الحساب'), snapshot.accountAddress],
  ].map(([label, value]) => label + ': ' + (value || L('Not specified', 'غير محدد'))).join('\n')
}

export function tawkeelDetailsBody(tk: Pick<Tawkeel, 'subject' | 'limitText' | 'limitAmount' | 'validity' | 'authorizationsRequired' | 'remarks'>, ar = false) {
  const L = (en: string, value: string) => ar ? value : en
  return [
    [L('Subject', 'الموضوع'), tk.subject], [L('Max. amount', 'أقصى مبلغ'), tk.limitAmount?.toLocaleString('en-US') ?? tk.limitText],
    [L('Validity', 'الصلاحية'), formatValidity(tk.validity, ar)],
    [L('Number of authorizations', 'عدد التفويضات'), tk.authorizationsRequired?.toString()], [L('Remarks', 'ملاحظات'), tk.remarks],
  ].map(([label, value]) => label + ': ' + (value || L('Not specified', 'غير محدد'))).join('\n')
}

/** Identify only historical records backed by an explicit share notice; ordinary grants remain untouched. */
export function migrateDelegationShares(data: Record<string, any>) {
  const records: DelegationShareRecord[] = Array.isArray(data.delegationShares) ? [...data.delegationShares] : []
  const messages: Message[] = data.messages ?? []
  const context: Context = { normals: data.normals ?? [], virtuals: data.virtuals ?? [], entities: data.entities ?? [], delegations: data.delegations ?? [] }
  data.tawkeels = (data.tawkeels ?? []).map((tk: Tawkeel) => {
    const notice = messages.find(message => message.system && ['Granted Delegation', 'تفويض ممنوح'].includes(message.subject) &&
      actorKey(message.from) === actorKey(tk.grantor) && message.to.some(ref => actorKey(ref) === actorKey(tk.grantee)) &&
      message.body.split('\n').some(line => line === 'Subject: ' + tk.subject || line === 'الموضوع: ' + tk.subject) &&
      Math.abs(Date.parse(message.createdAt) - Date.parse(tk.grantedAt)) < 10_000)
    if (tk.origin !== 'delegation-share' && !notice) return tk
    if (!records.some(record => record.legacyTawkeelId === tk.id) && tk.grantor.kind === 'virtual') {
      const virtualId = tk.grantor.virtualId
      const role = context.virtuals.find(v => v.id === virtualId)
      const normalId = tk.grantor.hostNormalId ?? (notice?.from.kind === 'virtual' ? notice.from.hostNormalId : undefined) ?? role?.linkedNormalId ?? ''
      const source = shareableDelegations(context, tk.grantor.virtualId, normalId).find(d => d.subject === tk.subject)
      const definition = context.delegations.find(d => d.entityId === role?.entityId && d.subject === tk.subject)
      const from = accountSnapshot(context, { ...tk.grantor, hostNormalId: normalId })
      const to = accountSnapshot(context, tk.grantee)
      records.push({ id: 'legacy-share:' + tk.id, from: { ...tk.grantor, hostNormalId: normalId }, to: tk.grantee,
        sourceVirtualId: tk.grantor.virtualId, sourceNormalId: normalId, sourceKey: source?.key ?? 'role:' + (definition?.id ?? tk.subject),
        sourceDelegationId: definition?.id, sourceSubject: tk.subject, sharedAt: tk.grantedAt, validity: tk.validity,
        snapshot: { subject: tk.subject, limitText: tk.limitText, limitAmount: tk.limitAmount, authorizationsRequired: tk.authorizationsRequired ?? definition?.authorizationsRequired,
          validity: tk.validity, organization: context.entities.find(e => e.id === tk.scopeEntityId)?.commercialName ?? '',
          userName: context.normals.find(n => n.id === normalId)?.fullName ?? from.name, accountAddress: from.address, recipientName: to.name, recipientAddress: to.address },
        status: tk.status === 'revoked' || !source ? 'unavailable' : 'active', sourceFingerprint: delegationFingerprint(source), legacyTawkeelId: tk.id, history: [] })
    }
    return { ...tk, origin: 'delegation-share' }
  })
  data.delegationShares = records
}
