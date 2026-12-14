import type { ActorRef, LegalEntity, Message, NormalCharacter, PermissionSet, TransactionKey, VirtualCharacter } from '@/types'
import type { IdGatePass, IdGatePassResult, IssueIdGatePassInput } from '@/types/idgatePass'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { actorKey, uid, virtualAddress } from '@/lib/identity'
import { idGatePassTypeLabel, passDay, passTimeZone, resolveIdGatePassRecipient, validPassDate } from '@/lib/idgatePass'
import { useI18n } from '@/i18n'

export interface IdGatePassContext {
  normalId: string | null
  active: ActorRef | null
  normals: NormalCharacter[]
  virtuals: VirtualCharacter[]
  entities: LegalEntity[]
  idgatePasses: IdGatePass[]
  messages: Message[]
  virtual: (id: string) => VirtualCharacter | undefined
  entity: (id: string) => LegalEntity | undefined
  can: (key: TransactionKey, ability?: keyof PermissionSet) => boolean
  canCommunicate: (from: ActorRef, to: ActorRef) => boolean
  stamp: (ref: ActorRef) => ActorRef
}

export interface IdGatePassActions {
  issueIdGatePass: (input: IssueIdGatePassInput) => IdGatePassResult
}

export function createIdGatePassActions(
  set: (patch: Pick<IdGatePassContext, 'idgatePasses' | 'messages'>) => void,
  get: () => IdGatePassContext,
): IdGatePassActions {
  return {
    issueIdGatePass: (input) => {
      if (!CONCEPT_16_ENABLED) return { ok: false, error: 'feature-disabled' }
      const state = get()
      const issuer = activeAuthorizedRole(state, 'tool.idgatePass')
      if (!issuer || !state.active || !state.normalId) return { ok: false, error: 'not-authorized' }
      if (!['one-entry', 'multiple-entry'].includes(input.entryType)) return { ok: false, error: 'invalid-type' }
      if (!validPassDate(input.dateFrom) || !validPassDate(input.dateTo)) return { ok: false, error: 'invalid-date' }
      const timeZone = passTimeZone()
      if (input.dateFrom < passDay(timeZone)) return { ok: false, error: 'date-in-past' }
      if (input.dateTo < input.dateFrom) return { ok: false, error: 'invalid-range' }
      const found = resolveIdGatePassRecipient(input.recipientAddress, state)
      if ('error' in found) return { ok: false, error: found.error }
      const organization = state.entity(issuer.entityId)!
      const host = state.normals.find(person => person.id === state.normalId)
      if (!host) return { ok: false, error: 'not-authorized' }
      const from = state.stamp(state.active)
      const id = `pass_${crypto.randomUUID()}`
      const messageId = uid('m')
      const createdAt = new Date().toISOString()
      const issuerAddress = virtualAddress({ ...issuer, linkedNormalId: host.id }, organization, host)
      const pass: IdGatePass = {
        id, entryType: input.entryType, dateFrom: input.dateFrom, dateTo: input.dateTo, timeZone, from, to: found.recipient.ref,
        issuedByNormalId: host.id, createdAt, messageId, issuerName: `${host.fullName} · ${issuer.positionName}`, issuerAddress,
        organizationName: organization.commercialName, recipientName: found.recipient.name, recipientAddress: found.recipient.address,
        qrPayload: JSON.stringify({ format: 'idgate-pass', version: 1, id, entry: input.entryType, from: input.dateFrom, to: input.dateTo, timeZone, issuer: issuerAddress, recipient: found.recipient.address }),
      }
      const ar = useI18n.getState().lang === 'ar'
      const L = (en: string, arabic: string) => ar ? arabic : en
      const message: Message = {
        id: messageId, threadId: uid('t'), from, to: [found.recipient.ref], subject: L('IDGate Pass — ', 'تصريح IDGate — ') + idGatePassTypeLabel(pass.entryType, ar),
        body: [
          L('An entry pass has been issued to your account.', 'تم إصدار تصريح دخول لحسابك.'),
          `${L('Pass', 'التصريح')}: ${idGatePassTypeLabel(pass.entryType, ar)}`,
          `${L('From', 'من')}: ${pass.dateFrom}`, `${L('To', 'إلى')}: ${pass.dateTo}`, `${L('Timezone', 'المنطقة الزمنية')}: ${timeZone}`,
          `${L('Recipient', 'المستلم')}: ${pass.recipientName}`, `${L('Account address', 'عنوان الحساب')}: ${pass.recipientAddress}`,
          `${L('Organization', 'المؤسسة')}: ${pass.organizationName}`, `${L('Issued by', 'جهة الإصدار')}: ${issuerAddress}`, `${L('Pass ID', 'رقم التصريح')}: ${pass.id}`,
          L('This is an automatic message. Replies are not available.', 'هذه رسالة تلقائية ولا يمكن الرد عليها.'),
        ].join('\n'),
        createdAt, readBy: [actorKey(from)], savedBy: [], system: true, idgatePassId: id,
      }
      const previous = { idgatePasses: state.idgatePasses, messages: state.messages }
      try { set({ idgatePasses: [pass, ...state.idgatePasses], messages: [message, ...state.messages] }) }
      catch {
        try { set(previous) } catch { /* Zustand restores memory before retrying persistence. */ }
        return { ok: false, error: 'storage-failed' }
      }
      return { ok: true, passId: id }
    },
  }
}
