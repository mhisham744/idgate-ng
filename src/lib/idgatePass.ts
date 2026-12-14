import type { ActorRef, LegalEntity, NormalCharacter, VirtualCharacter } from '@/types'
import type { IdGatePass, IdGatePassEntryType, IdGatePassError, IdGatePassStatus } from '@/types/idgatePass'
import { actorKey, virtualAddress } from '@/lib/identity'

export function passTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function passDay(timeZone = passTimeZone(), now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function validPassDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  return year >= 1900 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function idGatePassStatus(pass: Pick<IdGatePass, 'dateFrom' | 'dateTo' | 'timeZone'>, now = new Date()): IdGatePassStatus {
  let today: string
  try { today = passDay(pass.timeZone || 'UTC', now) } catch { today = passDay('UTC', now) }
  if (!validPassDate(pass.dateFrom) || !validPassDate(pass.dateTo) || pass.dateTo < today) return 'expired'
  return pass.dateFrom > today ? 'scheduled' : 'active'
}

export function idGatePassTypeLabel(type: IdGatePassEntryType, ar = false): string {
  return type === 'one-entry' ? ar ? 'دخول لمرة واحدة' : 'One Entry' : ar ? 'دخول متعدد' : 'Multiple Entry'
}

export function idGatePassStatusLabel(status: IdGatePassStatus, ar = false): string {
  return ({ active: ['Active', 'نشط'], scheduled: ['Scheduled', 'قادم'], expired: ['Expired', 'منتهي'] } as const)[status][ar ? 1 : 0]
}

export function idGatePassErrorMessage(error: IdGatePassError, ar = false): string {
  const messages: Record<IdGatePassError, [string, string]> = {
    'feature-disabled': ['IDGate Pass is currently unavailable.', 'تصريح IDGate غير متاح حاليًا.'],
    'not-authorized': ['Switch to an active virtual account with permission to issue passes.', 'انتقل إلى حساب افتراضي نشط لديه صلاحية إصدار التصاريح.'],
    'invalid-type': ['Choose One Entry or Multiple Entry.', 'اختر دخولًا لمرة واحدة أو دخولًا متعددًا.'],
    'invalid-date': ['Choose valid From and To dates.', 'اختر تاريخ بداية وتاريخ نهاية صحيحين.'],
    'date-in-past': ['The From date cannot be before today.', 'لا يمكن أن يكون تاريخ البداية قبل اليوم.'],
    'invalid-range': ['The To date must be on or after the From date.', 'يجب أن يكون تاريخ النهاية في يوم البداية أو بعده.'],
    'recipient-required': ['Enter one personal account internal code or a full virtual account address.', 'أدخل رمزًا داخليًا لحساب شخصي واحد أو العنوان الكامل لحساب افتراضي.'],
    'recipient-not-found': ['No reachable account matches this complete address. Check the internal code or full virtual address.', 'لا يوجد حساب متاح يطابق هذا العنوان الكامل. تحقق من الرمز الداخلي أو العنوان الكامل للحساب الافتراضي.'],
    'recipient-ambiguous': ['This address matches more than one account. Use a unique account address.', 'يطابق هذا العنوان أكثر من حساب. استخدم عنوان حساب فريدًا.'],
    'storage-failed': ['Your browser could not save the pass. Free some device storage and try again. Nothing was sent.', 'تعذر حفظ التصريح في المتصفح. وفر مساحة تخزين وحاول مجددًا. لم يتم إرسال شيء.'],
  }
  return messages[error][ar ? 1 : 0]
}

interface RecipientContext {
  active: ActorRef | null
  normals: NormalCharacter[]
  virtuals: VirtualCharacter[]
  entities: LegalEntity[]
  canCommunicate: (from: ActorRef, to: ActorRef) => boolean
}
export interface PassRecipient { ref: ActorRef; name: string; address: string }

/** Require one complete, unambiguous address; never resolve a partial name. */
export function resolveIdGatePassRecipient(address: string, context: RecipientContext): { recipient: PassRecipient } | { error: IdGatePassError } {
  const needle = typeof address === 'string' ? address.trim().toLocaleLowerCase() : ''
  if (!needle) return { error: 'recipient-required' }
  if (!context.active) return { error: 'not-authorized' }
  const sender = context.active
  const matches = new Map<string, PassRecipient>()
  const add = (recipient: PassRecipient) => {
    if (actorKey(recipient.ref) !== actorKey(sender) && context.canCommunicate(sender, recipient.ref)) matches.set(actorKey(recipient.ref), recipient)
  }
  for (const normal of context.normals) {
    if (normal.internalCode?.trim().toLocaleLowerCase() === needle) add({ ref: { kind: 'normal', normalId: normal.id }, name: normal.fullName, address: normal.internalCode })
  }
  for (const role of context.virtuals) {
    if (role.status !== 'active') continue
    const organization = context.entities.find(item => item.id === role.entityId && item.status === 'active')
    if (!organization) continue
    const hosts = role.links ? role.links.filter(link => link.status === 'active').map(link => link.normalId) : role.linkedNormalId ? [role.linkedNormalId] : []
    for (const hostId of new Set(hosts)) {
      const host = context.normals.find(item => item.id === hostId)
      if (!host) continue
      const fullAddress = virtualAddress({ ...role, linkedNormalId: hostId }, organization, host)
      if (fullAddress.trim().toLocaleLowerCase() === needle) add({ ref: { kind: 'virtual', virtualId: role.id, hostNormalId: hostId }, name: `${host.fullName} · ${role.positionName}`, address: fullAddress })
    }
  }
  if (matches.size > 1) return { error: 'recipient-ambiguous' }
  const recipient = [...matches.values()][0]
  return recipient ? { recipient } : { error: 'recipient-not-found' }
}

/** A shared role is readable only by its currently active individual host. */
export function canViewIdGatePass(pass: IdGatePass, context: { normalId: string | null; virtual: (id: string) => VirtualCharacter | undefined }): boolean {
  const owns = (ref: ActorRef) => {
    if (!context.normalId) return false
    if (ref.kind === 'normal') return ref.normalId === context.normalId
    const role = context.virtual(ref.virtualId)
    if (!role || role.status !== 'active') return false
    return role.links ? role.links.some(link => link.normalId === context.normalId && link.status === 'active') : role.linkedNormalId === context.normalId
  }
  return owns(pass.from) || owns(pass.to)
}
