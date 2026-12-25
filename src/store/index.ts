import { closeFollowWindows } from '@/lib/followHistory'
import { createStoredNoteActions, type StoredNoteActions } from '@/store/storedNotes'
import { relationDirectoryAllows } from '@/lib/relationDirectory'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { activeLinkStructures, normalizeLinkAccountData } from '@/lib/linkAccountData'
import { readPersonPresence, readActorPresence } from '@/lib/presence'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { createAnnouncementActions, type AnnouncementActions } from '@/store/announcement'
import { createCommunicationAreaCode } from '@/lib/internalCodes'
import { applyAccountExpiry } from '@/lib/accountExpiry'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  ActiveAccount,
  ActorRef,
  CommunicationArea,
  ContactRequest,
  Credential,
  CredentialClaim,
  CredentialType,
  DelegationItem,
  DelegationShareRecord,
  Draft,
  EntityStatus,
  Group,
  Label,
  LegalEntity,
  LinkRequest,
  Message,
  NoteKind,
  NoteStatus,
  Notification,
  PayMethod,
  Position,
  Post,
  Presence,
  Profile,
  ReactionKind,
  Receipt,
  StructureNode,
  Tawkeel,
  TransactionKey,
  Vacancy,
  Validity,
  VerificationLevel,
  VirtualCharacter,
  VirtualLink,
} from '@/types'
import { createIdGatePassActions, type IdGatePassActions } from '@/store/idgatePass'
import type { IdGatePass } from '@/types/idgatePass'
import { createAdvertisingActions, type AdvertisingActions } from '@/store/advertising'
import { buildSeed } from '@/data/seed'
import type { AppData } from '@/data/seed'
import { actorKey, colorFor, mergedPermission, uid } from '@/lib/identity'
import { canManageEntity } from '@/lib/authorization'
import { canUseOrganizationArea } from '@/lib/organizationAreas'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { IDGATE_NOTE_TYPES, idgateNoteRecipients, idgateNoteTypeLabel } from '@/lib/idgateNotes'
import { ENTITY_CLASS_OPTIONS } from '@/data/entityClasses'
import { DEFAULT_QUICK_ACCESS_IDS } from '@/data/quickAccess'
import { normalizeQuickAccessByNormal, normalizeQuickAccessIds } from '@/lib/quickAccess'
import { TRANSACTIONS, makeInternalCode, nextInternalSeq, upgradeInternalCode } from '@/data/reference'
import { useI18n } from '@/i18n'
import { hasCompleteAssessment, isAssessmentNote, isAssessmentPastDeadline, isNoteClosed, isNotResponded, notificationDeadline, notificationPermission } from '@/lib/notifications'
import { vacancyVisible } from '@/lib/recruitment'
import { candidateMatchesVacancy, editableVacancyFields, validDirectoryAlerts, vacancyAlertBody, vacancyAlertsEnabled, vacancyAuthorIsActive, vacancyFieldsValid, vacancyMessageAddress } from '@/lib/vacancyAuthoring'
import { directoryActors } from '@/lib/recruitment'
import { accountSnapshot, assignedDelegations, delegationFingerprint, delegationShareBody, intersectWindows, migrateDelegationShares, shareableDelegations, tawkeelDetailsBody, validWindow, withinWindow } from '@/lib/delegationShares'

// Bilingual string for store-originated no-reply system messages.
const L2 = (en: string, ar: string) => (useI18n.getState().lang === 'ar' ? ar : en)

// ─────────────────────────────────────────────────────────────────────────────
// Derived-helper (pure) — resolve what an active account is allowed to do.
// ─────────────────────────────────────────────────────────────────────────────
export type Ability = 'create' | 'change' | 'display' | 'delete'

/**
 * Stable default for the business-news feed preference. MUST be a single shared
 * reference: the `newsFeed()` selector is consumed via `useStore((s) => s.newsFeed())`,
 * and zustand v5 compares snapshots with Object.is and no equality fn — returning a
 * fresh object literal on every call would loop React forever ("Maximum update depth").
 */
const DEFAULT_NEWS_PREFS: { enabled: boolean; scope: 'auto' | 'all' } = { enabled: true, scope: 'auto' }

/** Payload collected by the new-account KYC wizard. */
export interface NewNormalInput {
  firstName: string
  /** Middle name — mandatory. */
  middleName: string
  surname: string
  /** Mandatory search name (defaults to "First Surname" if blank). */
  searchName?: string
  gender: 'Male' | 'Female'
  dateOfBirth?: string
  nationality?: import('@/types').Country
  /** Optional second & third nationalities. */
  nationality2?: import('@/types').Country
  nationality3?: import('@/types').Country
  residenceCountry?: import('@/types').Country
  city: string
  address1?: string
  nationalId?: string
  passport?: string
  mobile: string
  email?: string
  landline?: string
  linkedIn?: string
  facebook?: string
  whatsApp?: string
  motherTongue?: import('@/types').Language
  motherTongueLevel?: 'Basic' | 'Average' | 'Fluent'
  languages?: { language: import('@/types').Language; level: 'Basic' | 'Average' | 'Fluent' }[]
  education?: { school?: string; university?: string; postgraduate?: string; phd?: string }
  career?: {
    title?: string
    profession?: string
    field?: string
    industry?: string
    history?: string
    cv?: import('@/types').AttachmentMeta
    specialtiesSkills?: string
    projectExperience?: string
    trainingCertifications?: string
    targetJob?: string
  }
  /** Privacy choices (mandatory at creation; defaults applied if absent). */
  privacy?: {
    personalInfo: import('@/types').PrivacyLevel
    contactsInfo: import('@/types').PrivacyLevel
    education: import('@/types').PrivacyLevel
    career: import('@/types').PrivacyLevel
  }
  /** Optional profile photo (dataUrl) captured at creation. */
  photo?: string
  /** Opt-in to receive vacancy-match notifications (set at creation). */
  vacancyNotification?: boolean
  verification: import('@/types').VerificationInfo
}

interface State extends AppData, IdGatePassActions, AdvertisingActions, AnnouncementActions, StoredNoteActions {
  idgatePasses: IdGatePass[]
  /** Local-only revision paired with this persisted snapshot; never shared. */
  _localSyncBaseRev?: number
  delegationShares: DelegationShareRecord[]
  // session
  normalId: string | null
  active: ActiveAccount | null
  onboarded: boolean
  /** User-level presence, keyed by normalId (persists across account switches). */
  presenceByNormal: Record<string, import('@/types').Presence>
  /** Inbox scope for Messages/Notifications, keyed by normalId. 'unified' = all
   *  owned identities; 'active' = only the currently active account. */
  inboxScopeByNormal: Record<string, 'unified' | 'active'>
  /** Egypt business-news service feed preference, keyed by normalId. On by default
   *  (people can opt out); 'auto' scope tailors headlines to the active personality's industry. */
  newsFeedByNormal: Record<string, { enabled: boolean; scope: 'auto' | 'all' }>
  /** Ordered built-in shortcuts per signed-in person, shared across their identities. */
  quickAccessByNormal: Record<string, string[]>

  // ── selectors ──────────────────────────────────────────────────────────────
  currentNormal: () => import('@/types').NormalCharacter | undefined
  virtualsFor: (normalId: string) => VirtualCharacter[]
  /** All actorKeys the signed-in person acts through: personal + every owned virtual. */
  myActorKeys: () => string[]
  /** The signed-in person's presence (defaults to 'active'). */
  myPresence: () => import('@/types').Presence
  /** The signed-in person's inbox scope (defaults to 'unified'). */
  inboxScope: () => 'unified' | 'active'
  /** The signed-in person's business-news feed preference (defaults to on/auto). */
  newsFeed: () => { enabled: boolean; scope: 'auto' | 'all' }
  /** Stable saved/default reference; an explicit empty array means no shortcuts. */
  selectedQuickAccess: () => string[]
  /** Presence for any actor — resolves the underlying person (host for virtuals). */
  presenceOf: (ref: ActorRef) => Presence
  entity: (id: string) => LegalEntity | undefined
  virtual: (id: string) => VirtualCharacter | undefined
  profilesForVirtual: (v: VirtualCharacter) => Profile[]
  can: (key: TransactionKey, ability?: Ability) => boolean
  /** The communication area an actor belongs to (via its entity); undefined for personal accounts. */
  areaOf: (ref: ActorRef) => string | undefined
  /** Whether two actors may communicate: personal accounts are universal; two virtuals need a shared area. */
  canCommunicate: (a: ActorRef, b: ActorRef) => boolean
  /** Resolve a group's membership criteria + explicit members into concrete recipients. */
  groupRecipients: (groupId: string) => ActorRef[]
  /** All active virtual accounts attached to a structure node or any of its descendants. */
  nodeRecipients: (nodeId: string) => ActorRef[]

  // ── strategy edition selectors ───────────────────────────────────────────────
  credential: (id: string) => Credential | undefined
  credentialsHeldBy: (ref: ActorRef) => Credential[]
  credentialsIssuedBy: (ref: ActorRef) => Credential[]
  /** Credentials held across all of the signed-in person's identities. */
  myCredentials: () => Credential[]
  /** Whether an actor is allowed to issue credentials (verified person, or a virtual of a verified/active entity). */
  isVerifiedIssuer: (ref: ActorRef) => boolean
  tawkeelsGrantedBy: (ref: ActorRef) => Tawkeel[]
  tawkeelsGrantedTo: (ref: ActorRef) => Tawkeel[]
  /** The active tawkeel (if any) under which an account is currently acting. */
  activeTawkeelFor: (ref: ActorRef | ActiveAccount) => Tawkeel | undefined
  /** Earned verification tier: 'authority' when admin/MD of an active entity, else the stored level. */
  authorityLevelOf: (normalId: string) => VerificationLevel

  // ── session actions ──────────────────────────────────────────────────────────
  signIn: (normalId: string) => void
  /** Create a freshly-proofed personal account (KYC) and sign in as it. Returns the new id. */
  registerNormal: (input: NewNormalInput) => string
  /** Find an existing person colliding on mobile OR (nationalId + nationality). */
  findDuplicateNormal: (mobile: string, nationalId: string | undefined, nationality: import('@/types').Country) => import('@/types').NormalCharacter | undefined
  /** Persist edits to a natural person's master data. */
  updateNormal: (id: string, patch: Partial<import('@/types').NormalCharacter>) => void
  logout: () => void
  setActive: (a: ActiveAccount) => void
  setOnboarded: (v: boolean) => void
  setPresence: (p: import('@/types').Presence) => void
  setInboxScope: (v: 'unified' | 'active') => void
  /** Opt into/out of the Egypt business-news service feed. */
  setNewsFeedEnabled: (v: boolean) => void
  /** Choose news relevance: 'auto' (by active personality's industry) or 'all'. */
  setNewsFeedScope: (v: 'auto' | 'all') => void
  /** Save only this person's ordered choices. Availability filtering never changes them. */
  setQuickAccess: (ids: string[]) => void

  /** Whether a person hosts (is actively linked to) a virtual entity. */
  isHostOf: (virtualId: string, normalId: string) => boolean
  /** Stamp a ref with the acting host (virtual refs) so shared virtual entities render with the right person. */
  stamp: (ref: ActorRef) => ActorRef

  // ── follow (Concept Note 5/17) ───────────────────────────────────────────────
  /** The signed-in person follows another natural person (who must have Follow Me on). */
  follow: (followeeNormalId: string) => void
  /** Stop following someone. */
  unfollow: (followeeNormalId: string) => void
  /** Remove one of my followers. */
  removeFollower: (followerNormalId: string) => void
  /** Turn my "Follow Me" preference on/off. */
  setFollowMe: (v: boolean) => void

  // ── posts ─────────────────────────────────────────────────────────────────────
  addPost: (body: string, category: Post['category'], audience?: string[], image?: string, link?: import('@/types').PostLink, sharedFrom?: Post['sharedFrom']) => void
  /** Creator deletes their own post — removed for the sender and every recipient. */
  deletePost: (postId: string) => void
  /** "Share now": re-post a received post from the active account, optionally with a comment. */
  sharePost: (postId: string, comment: string) => void
  /** Set/toggle the active account's reaction on a post (clicking the same kind clears it). */
  reactPost: (postId: string, kind: ReactionKind) => void
  /** Set/toggle the active account's reaction on a reply. */
  reactComment: (postId: string, commentId: string, kind: ReactionKind) => void
  savePost: (postId: string) => void
  /** Comment on a post; pass `parentId` to reply to a comment. */
  commentPost: (postId: string, body: string, parentId?: string) => void

  // ── messages ────────────────────────────────────────────────────────────────
  sendMessage: (input: {
    to: ActorRef[]
    cc?: ActorRef[]
    bcc?: ActorRef[]
    subject: string
    body: string
    attachments?: import('@/types').AttachmentMeta[]
    threadId?: string
    /** Author as this identity instead of the active account (unified inbox replies). */
    as?: ActorRef
    /** Deliver later (ISO). Until then only the sender sees it, under "Scheduled". */
    scheduledAt?: string
  }) => void
  /** Send a system-generated (auto, non-editable) message from a given sender. */
  sendSystemMessage: (from: ActorRef, to: ActorRef[], subject: string, body: string) => void
  forwardMessage: (input: {
    source: Message
    to: ActorRef[]
    cc?: ActorRef[]
    bcc?: ActorRef[]
    body?: string
    attachments?: import('@/types').AttachmentMeta[]
    /** Author as this identity instead of the active account (unified inbox forwards). */
    as?: ActorRef
  }) => void
  /** Move a message to my Trash (per identity; others are unaffected). */
  deleteMessage: (messageId: string, as?: ActorRef) => void
  /** Restore a message from my Trash. */
  restoreMessage: (messageId: string, as?: ActorRef) => void
  /** Permanently remove a message from my Trash. */
  purgeMessage: (messageId: string, as?: ActorRef) => void
  /** Cancel (delete) a still-pending scheduled message — sender only. */
  cancelScheduled: (messageId: string) => void
  /** Mark a message unread again for the given identity. */
  markUnread: (messageId: string, as?: ActorRef) => void
  /** Move a message under ONE of my labels (replacing my previous label); null = back to the mailbox. */
  moveMessage: (messageId: string, labelId: string | null) => void
  /** Mark a message read by the given identity (defaults to the active account). */
  markRead: (messageId: string, as?: ActorRef) => void
  /** Toggle the active account's star on a message. */
  /** Toggle (or force with `on`) the star for the in-scope identities; `as` = identity to star as. */
  toggleStarMessage: (messageId: string, as?: ActorRef, on?: boolean) => void
  /** Replace the set of labels a message is filed under. */
  setMessageLabels: (messageId: string, labelIds: string[]) => void

  // ── message labels ───────────────────────────────────────────────────────────
  addLabel: (name: string, parentId?: string | null) => string
  renameLabel: (id: string, name: string) => void
  removeLabel: (id: string) => void

  // ── drafts ───────────────────────────────────────────────────────────────────
  /** Create or update a draft; returns its id. Pass an existing id to update. */
  saveDraft: (input: {
    id?: string
    to: ActorRef[]
    cc?: ActorRef[]
    bcc?: ActorRef[]
    subject: string
    body: string
    attachments?: import('@/types').AttachmentMeta[]
    threadId?: string
    as?: ActorRef
  }) => string
  deleteDraft: (id: string) => void
  /** Send a draft (via sendMessage) and remove it from Drafts. */
  sendDraft: (id: string) => void

  // ── notifications ─────────────────────────────────────────────────────────────
  createNotification: (n: {
    kind: NoteKind
    idgateType?: Notification['idgateType']
    to: ActorRef[]
    subject: string
    body: string
    targetDate?: string
    targetTime?: string
    targetVenue?: string
    evalType?: import('@/types').Notification['evalType']
    ballot?: string[]
    sections?: { name?: string; max: number; options: string[] }[]
    attachments?: import('@/types').AttachmentMeta[]
    /** Recipient must e-sign to accept (Strategy edition). */
    requiresSignature?: boolean
    /** Attach a payable EGP amount (Strategy edition). */
    payment?: { amountEGP: number }
  }) => string
  /** A recipient changes their own reaction (optionally with a clarification text). */
  respondNotification: (id: string, recipientKey: string, status: NoteStatus, text?: string) => void
  /** A valuation recipient sets their rating. */
  rateNotification: (id: string, recipientKey: string, rating: import('@/types').RatingKey) => void
  /** A voting/election recipient sets one ballot item's choice. */
  setBallotChoice: (id: string, recipientKey: string, index: number, choice: 'agree' | 'disagree') => void
  /** An election recipient toggles one option within a section (capped at section.max). */
  toggleSectionChoice: (id: string, recipientKey: string, sectionIndex: number, option: string) => void
  /** Post a message into one recipient's private thread (sender reply or recipient follow-up). */
  postNoteMessage: (
    id: string,
    recipientKey: string,
    text: string,
    attachments?: import('@/types').AttachmentMeta[],
    /** Author as this identity instead of the active account (unified inbox threads). */
    as?: ActorRef,
  ) => void
  /** Sender messages ALL recipients at once (one entry appended to every thread). */
  messageAllRecipients: (id: string, text: string) => void
  /** Sender edits the note envelope; records a system entry in every thread. */
  editNotification: (
    id: string,
    patch: { subject?: string; body?: string; targetDate?: string; targetTime?: string; targetVenue?: string },
  ) => void
  /** Sender freezes the note — locks all reactions/messages. */
  freezeNotification: (id: string) => void
  /** Sender unfreezes the note — re-opens reactions/messages. */
  unfreezeNotification: (id: string) => void
  /** Sender cancels the note — terminal like closed (drops from Pending/Duties). */
  cancelNotification: (id: string) => void
  /** Scan notes past their target date/time: alert overdue response-notes, and
   *  auto-close assessment notes (valuation/voting/election). Idempotent. */
  sweepDeadlines: () => void
  voteNotification: (id: string, choice: 'accept' | 'reject') => void
  /** Mark a note read by the given identity (defaults to the active account). */
  markNotificationRead: (id: string, as?: ActorRef) => void
  /** Mark all entries in one recipient's thread as read by the given identity
   *  (defaults to the active account). */
  markNoteThreadRead: (id: string, recipientKey: string, as?: ActorRef) => void

  // ── vacancies ───────────────────────────────────────────────────────────────
  postVacancy: (v: Omit<Vacancy, 'id' | 'createdAt' | 'applicants' | 'postedByVirtualId'>) => string
  /** Edit an unpublished vacancy belonging to the acting organization. */
  updateVacancy: (id: string, patch: Partial<Omit<Vacancy, 'id' | 'createdAt' | 'applicants' | 'postedByVirtualId' | 'entityId' | 'status' | 'shortlisted' | 'hires'>>) => boolean
  /** Publish a saved vacancy once, including its opt-in candidate alerts. */
  publishVacancy: (id: string) => boolean
  /** Normal accounts matching a vacancy's preferred criteria AND opted into vacancy alerts. */
  matchVacancyCandidates: (v: Vacancy) => string[]
  applyVacancy: (vacancyId: string) => void

  // ── contact / link ────────────────────────────────────────────────────────────
  sendContactRequest: (to: ActorRef) => void
  respondContactRequest: (id: string, status: 'accepted' | 'rejected') => void
  /** End an accepted contact connection (both directions) and notify the other side (no-reply). */
  disconnectContact: (other: ActorRef, note?: { subject: string; body: string }) => void
  createLinkRequest: (entityId: string, virtualId: string, targetNormalId: string) => void
  /** Rich link request: adds a 'waiting' link + a pending LinkRequest. Returns false if a duplicate (same entity/virtual/person already waiting or active). */
  requestLink: (entityId: string, virtualId: string, targetNormalId: string, opts?: { validity?: Validity; delegation?: VirtualLink['delegation']; delegations?: VirtualLink['delegations']; structure?: VirtualLink['structure']; vCodes?: VirtualLink['vCodes'] }) => boolean
  respondLinkRequest: (id: string, status: 'accepted' | 'rejected') => boolean
  /** Set one person's link status on a virtual entity (active/rejected/unlinked/blocked). */
  setLinkStatus: (virtualId: string, normalId: string, status: VirtualLink['status']) => void
  /** Edit the delegation granted to one person on a virtual entity. */
  updateLinkDelegation: (virtualId: string, normalId: string, delegation: VirtualLink['delegation']) => void
  /** Replace the delegations (multi, each with its own validity) granted to one person on a virtual entity. */
  setLinkDelegations: (virtualId: string, normalId: string, delegations: VirtualLink['delegations']) => void
  /** Set one person's link validity window on a virtual entity. */
  setLinkValidity: (virtualId: string, normalId: string, validity: Validity) => void

  // ── groups ─────────────────────────────────────────────────────────────────
  addGroup: (g: Omit<Group, 'id'>) => string
  updateGroup: (id: string, patch: Partial<Group>) => void
  removeGroup: (id: string) => void

  // ── communication areas ──────────────────────────────────────────────────────
  addCommunicationArea: (name: string) => string
  removeCommunicationArea: (id: string) => void

  // ── master data: entities & structures ─────────────────────────────────────────
  registerEntity: (e: Omit<LegalEntity, 'id' | 'status'> & { status?: EntityStatus }) => string
  updateEntity: (id: string, patch: Partial<LegalEntity>) => void
  /** Discard an unfinished (draft) organization and everything built under it. */
  discardDraftEntity: (id: string) => void
  activateEntity: (id: string) => void
  addStructureNode: (n: Omit<StructureNode, 'id'>) => string
  removeStructureNode: (id: string) => void
  /** Rename a structure node in place. */
  renameStructureNode: (id: string, name: string) => void
  addProfile: (p: Omit<Profile, 'id'>) => string
  updateProfile: (id: string, patch: Partial<Profile>) => void
  removeProfile: (id: string) => void
  addDelegation: (d: Omit<DelegationItem, 'id'>) => void
  updateDelegation: (id: string, patch: Partial<DelegationItem>) => void
  removeDelegation: (id: string) => void
  addPosition: (entityId: string, name: string) => string
  updatePosition: (id: string, name: string) => void
  removePosition: (id: string) => void
  addVirtual: (v: Omit<VirtualCharacter, 'id' | 'createdAt' | 'status'>) => string
  updateVirtual: (id: string, patch: Partial<VirtualCharacter>) => void
  removeVirtual: (id: string) => void
  linkVirtual: (virtualId: string, normalId: string) => void
  unlinkVirtual: (virtualId: string) => void
  blockVirtual: (virtualId: string, blocked: boolean) => void

  // ── strategy edition: credentials / receipts / payment / tawkeel / hiring ─────
  /** Issue a credential from the active account (must be a verified issuer). Returns id ('' if blocked). */
  issueCredential: (
    input: {
      credType: CredentialType
      holder: ActorRef
      title: string
      claims: CredentialClaim[]
      validity: Validity
      photo?: string
      sourceKind?: Credential['sourceKind']
      sourceId?: string
    },
    meta: { serial: string; hash: string; signature: string; issuedAt: string },
  ) => string
  revokeCredential: (id: string, reason?: string) => void
  /** Patch a credential in place (used by the async seed-hash backfill). */
  updateCredential: (id: string, patch: Partial<Credential>) => void
  /** A recipient signs to accept a note, attaching a tamper-evident receipt. */
  signNoteAccept: (noteId: string, recipientKey: string, receipt: Receipt) => void
  /** A recipient pays a request-to-pay note; closes it and mints a payment credential. */
  payNote: (noteId: string, recipientKey: string, method: PayMethod, reference: string, credMeta: { serial: string; hash: string; signature: string; issuedAt: string }) => void
  grantTawkeel: (t: Tawkeel) => string
  shareDelegations: (to: ActorRef[], selections: { key: string; validity: Validity }[]) => number
  refreshDelegationShares: () => void
  revokeTawkeel: (id: string, reason?: string) => void
  exerciseTawkeel: (id: string) => void
  /** Record that the grantee has "shown" (forwarded) a tawkeel to other actors. */
  showTawkeel: (id: string, to: ActorRef[]) => void
  /** Patch a tawkeel in place (used by the async seed-hash backfill). */
  updateTawkeel: (id: string, patch: Partial<Tawkeel>) => void
  verifyEntity: (id: string, authority: 'GAFI' | 'ETA') => void
  shortlistApplicant: (vacancyId: string, normalId: string) => void
  closeVacancy: (id: string) => void
  hireApplicant: (vacancyId: string, normalId: string, result: { virtualId?: string; credentialId?: string }) => void

  // ── util ────────────────────────────────────────────────────────────────────
  reset: () => void
}

const seed = buildSeed()

/** De-duplicate a list of actor refs by their stable key, preserving order. */
/** The identity keys that count as "me" under the Unified-inbox setting (mirrors useInboxScopeKeys). */
function scopeKeysOf(get: () => State): string[] {
  const st = get()
  if (st.inboxScope() === 'unified') return st.myActorKeys()
  return st.active ? [actorKey(st.active)] : []
}

function dedupeRefs(refs: ActorRef[]): ActorRef[] {
  const seen = new Set<string>()
  const out: ActorRef[] = []
  for (const r of refs) {
    const k = actorKey(r)
    if (!seen.has(k)) {
      seen.add(k)
      out.push(r)
    }
  }
  return out
}

/** New events retain the account identity but must capture today's acting host,
 *  rather than carrying forward the historical author's host stamp. */
function withoutHostStamp(ref: ActorRef): ActorRef {
  return ref.kind === 'virtual' ? { kind: 'virtual', virtualId: ref.virtualId } : { kind: 'normal', normalId: ref.normalId }
}

/**
 * Recompute the legacy single-host mirror (`linkedNormalId`/`status`/`connectedAt`)
 * from the per-person `links[]`, so existing consumers keep working. Entity-level
 * `blocked` (set by blockVirtual) is preserved; otherwise status is 'active' when
 * any link is active, else 'unlinked'. The primary is the first active link.
 */
function syncMirror(v: VirtualCharacter, links: VirtualLink[]): VirtualCharacter {
  const primary = links.find((l) => l.status === 'active')
  return {
    ...v,
    links,
    linkedNormalId: primary ? primary.normalId : null,
    status: v.status === 'blocked' ? 'blocked' : primary ? 'active' : 'unlinked',
    connectedAt: primary?.connectedAt ?? v.connectedAt,
  }
}

/** A structure node plus all its descendant nodes. Shared by groupRecipients and nodeRecipients. */
function descendantSet(structures: StructureNode[], rootId: string): Set<string> {
  const out = new Set<string>([rootId])
  let changed = true
  while (changed) {
    changed = false
    for (const n of structures) {
      if (n.parentId && out.has(n.parentId) && !out.has(n.id)) {
        out.add(n.id)
        changed = true
      }
    }
  }
  return out
}

/**
 * Recipient lists with every account appearing ONCE across To / Cc / Bcc
 * (To wins over Cc wins over Bcc) and the sender removed — whether an account was
 * picked individually, through a group, or through a structure node.
 */
function uniqueRecipients(from: ActorRef, to: ActorRef[], cc?: ActorRef[], bcc?: ActorRef[]) {
  const seen = new Set<string>([actorKey(from)])
  const take = (arr?: ActorRef[]) => {
    const out: ActorRef[] = []
    for (const r of arr ?? []) {
      const k = actorKey(r)
      if (seen.has(k)) continue
      seen.add(k)
      out.push(r.kind === 'virtual' ? { kind: 'virtual', virtualId: r.virtualId } : { kind: 'normal', normalId: r.normalId })
    }
    return out
  }
  const toOut = take(to)
  const ccOut = take(cc)
  const bccOut = take(bcc)
  return { to: toOut, cc: ccOut, bcc: bccOut }
}

/**
 * Bring any data blob (persisted localStorage OR a remote shared-world doc that
 * may predate this build) up to the current shape. Idempotent; mutates and returns.
 */
export function normalizeData<T extends Record<string, any>>(data: T): T {
  if (!data) return data
  migrateDelegationShares(data)
  if (!Array.isArray(data.idgatePasses)) (data as any).idgatePasses = []
  ;(data as any).quickAccessByNormal = normalizeQuickAccessByNormal(data.quickAccessByNormal)
  if (Array.isArray(data.normals)) {
    ;(data as any).normals = data.normals.map((n: any) => {
      const searchName = (n.searchName ?? '').trim() || `${n.firstName ?? ''} ${n.surname ?? ''}`.trim()
      const internalCode = upgradeInternalCode(n.internalCode, n.firstName ?? '', n.surname ?? '')
      return searchName === n.searchName && internalCode === n.internalCode ? n : { ...n, searchName, internalCode }
    })
  }
  if (!Array.isArray(data.follows)) (data as any).follows = []
  if (Array.isArray(data.notifications)) {
    ;(data as any).notifications = data.notifications.map((note: Notification) => ({
      ...note,
      needsResponse: note.kind === 'other' || (note.kind === 'idgate' && !!note.idgateType) ? true : note.needsResponse,
      recipients: note.recipients?.map((recipient) => isNotResponded(recipient) ? { ...recipient, notResponded: true } : recipient),
    }))
  }
  return CONCEPT_17_ENABLED ? applyAccountExpiry(data, Date.now(), { englishOnly: CONCEPT_19_ENABLED }).world : data
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...seed,
      idgatePasses: [],
      ...createIdGatePassActions(set, get),
      ...createAdvertisingActions(set, get),
      ...createAnnouncementActions(set, get),
      ...createStoredNoteActions(set, get),
      delegationShares: [],
      normalId: null,
      active: null,
      onboarded: false,
      presenceByNormal: { n_hossam: 'active', n_mohamed: 'busy', n_sara: 'away' },
      inboxScopeByNormal: {},
      newsFeedByNormal: {},
      quickAccessByNormal: {},

      // ── selectors ────────────────────────────────────────────────────────────
      currentNormal: () => get().normals.find((n) => n.id === get().normalId),
      virtualsFor: (normalId) =>
        get().virtuals.filter(
          (v) => v.links ? v.links.some(l => l.normalId === normalId && l.status === 'active') : v.linkedNormalId === normalId,
        ),
      myActorKeys: () => {
        const { normalId } = get()
        if (!normalId) return []
        // Only identities the person can currently ACT AS — exclude blocked
        // virtuals so the unified inbox matches the account switcher.
        return [`n:${normalId}`, ...get().virtualsFor(normalId).filter((v) => v.status !== 'blocked').map((v) => `v:${v.id}`)]
      },
      myPresence: () => {
        if (CONCEPT_17_ENABLED) return readPersonPresence(get().normalId)
        const { normalId, presenceByNormal } = get()
        return (normalId && presenceByNormal[normalId]) || 'active'
      },
      inboxScope: () => {
        const { normalId, inboxScopeByNormal } = get()
        return (normalId && inboxScopeByNormal[normalId]) || 'unified'
      },
      newsFeed: () => {
        const { normalId, newsFeedByNormal } = get()
        return (normalId && newsFeedByNormal[normalId]) || DEFAULT_NEWS_PREFS
      },
      selectedQuickAccess: () => {
        const { normalId, quickAccessByNormal } = get()
        const selected = normalId ? quickAccessByNormal?.[normalId] : undefined
        return Array.isArray(selected) ? selected : DEFAULT_QUICK_ACCESS_IDS
      },
      presenceOf: (ref) => {
        if (CONCEPT_17_ENABLED) return readActorPresence(ref, get())
        const me = get().normalId
        const normalId =
          ref.kind === 'normal'
            ? ref.normalId
            : ref.hostNormalId ?? (me && get().isHostOf(ref.virtualId, me) ? me : get().virtual(ref.virtualId)?.linkedNormalId)
        return (normalId && get().presenceByNormal[normalId]) || 'active'
      },
      entity: (id) => get().entities.find((e) => e.id === id),
      virtual: (id) => get().virtuals.find((v) => v.id === id),
      isHostOf: (virtualId, normalId) => {
        const v = get().virtuals.find((x) => x.id === virtualId)
        if (!v) return false
        return v.links ? v.links.some(l => l.normalId === normalId && l.status === 'active') : v.linkedNormalId === normalId
      },
      stamp: (ref) => {
        if (ref.kind !== 'virtual') return { kind: 'normal', normalId: ref.normalId }
        const me = get().normalId
        const host = ref.hostNormalId ?? (me && get().isHostOf(ref.virtualId, me) ? me : undefined)
        return host ? { kind: 'virtual', virtualId: ref.virtualId, hostNormalId: host } : { kind: 'virtual', virtualId: ref.virtualId }
      },
      profilesForVirtual: (v) => get().profiles.filter((p) => p.entityId === v.entityId && v.profileIds.includes(p.id)),
      can: (key, ability = 'create') => {
        const { active } = get()
        if (!active) return false
        if (active.kind === 'normal') {
          // personal account: ungoverned for personal-createable transactions.
          if (ability === 'create') {
            const parent = key.match(/^(tool[.](?:valuation|voting|election))[.]/)?.[1]
            const def = TRANSACTIONS.find((t) => t.key === (parent ?? key))
            return def ? def.personalCanCreate : false
          }
          return true // personal can display/change/delete its own artefacts
        }
        const v = get().virtual(active.virtualId)
        if (!v || v.status !== 'active') return false
        const profs = get().profilesForVirtual(v)
        return mergedPermission(profs, key)[ability]
      },
      areaOf: (ref) => {
        if (ref.kind !== 'virtual') return undefined
        const v = get().virtual(ref.virtualId)
        if (!v) return undefined
        return get().entity(v.entityId)?.communicationAreaId
      },
      canCommunicate: (a, b) => {
        if (!relationDirectoryAllows(get(), a, b)) return false
        // Personal (natural-person) accounts are universally reachable.
        if (a.kind === 'normal' || b.kind === 'normal') return true
        const aArea = get().areaOf(a)
        const bArea = get().areaOf(b)
        // Two virtuals must share a defined area. If either has no area, don't restrict (demo-friendly).
        if (!aArea || !bArea) return true
        return aArea === bArea
      },
      groupRecipients: (groupId) => {
        const s = get()

        // Set of node ids that a criterion "covers": the node itself + all descendants
        // (a group message reaches that node level and every level below it).
        const coverage = (rootId: string): Set<string> => {
          const kin = s.structures
          const out = new Set<string>([rootId])
          let changed = true
          while (changed) {
            changed = false
            for (const n of kin) {
              if (n.parentId && out.has(n.parentId) && !out.has(n.id)) {
                out.add(n.id)
                changed = true
              }
            }
          }
          return out
        }

        const keys = new Set<string>()
        const out: ActorRef[] = []
        const push = (ref: ActorRef) => {
          const k = ref.kind === 'virtual' ? `v:${ref.virtualId}` : `n:${ref.normalId}`
          if (!keys.has(k)) {
            keys.add(k)
            out.push(ref)
          }
        }

        // Resolve one group, recursing into member groups (cycle-guarded).
        const visited = new Set<string>()
        const walk = (gid: string) => {
          if (visited.has(gid)) return
          visited.add(gid)
          const g = s.groups.find((x) => x.id === gid)
          if (!g) return

          const posNames = g.positionNames ?? (g.positionName ? [g.positionName] : [])
          const cov = {
            corporate: g.corporateNodeId ? coverage(g.corporateNodeId) : null,
            relation: g.relationNodeId ? coverage(g.relationNodeId) : null,
            organization: g.organizationNodeId ? coverage(g.organizationNodeId) : null,
            geographical: g.geographicalNodeId ? coverage(g.geographicalNodeId) : null,
          }
          const hasCriteria =
            posNames.length > 0 || !!cov.corporate || !!cov.relation || !!cov.organization || !!cov.geographical

          // criteria-matched active virtuals in the same entity
          if (hasCriteria) {
            for (const v of s.virtuals) {
              if (v.entityId !== g.entityId || v.status !== 'active') continue
              if (posNames.length && !posNames.includes(v.positionName)) continue
              const assignments = CONCEPT_19_ENABLED ? activeLinkStructures(v).map(item => item.structure) : [v.structure]
              if (!assignments.some(structure =>
                (!cov.corporate || !!structure.corporate && cov.corporate.has(structure.corporate)) &&
                (!cov.relation || !!structure.relation && cov.relation.has(structure.relation)) &&
                (!cov.organization || !!structure.organization && cov.organization.has(structure.organization)) &&
                (!cov.geographical || !!structure.geographical && cov.geographical.has(structure.geographical)))) continue
              push({ kind: 'virtual', virtualId: v.id })
            }
          }

          // explicit members (always included)
          for (const id of g.explicitMemberIds ?? []) {
            if (s.virtuals.some((v) => v.id === id)) push({ kind: 'virtual', virtualId: id })
          }
          for (const nid of g.explicitNormalIds ?? []) {
            if (s.normals.some((n) => n.id === nid)) push({ kind: 'normal', normalId: nid })
          }
          // nested member groups
          for (const mg of g.memberGroupIds ?? []) walk(mg)
        }

        walk(groupId)
        return out
      },
      nodeRecipients: (nodeId) => {
        const s = get()
        const node = s.structures.find(item => item.id === nodeId)
        if (CONCEPT_19_ENABLED && !node) return []
        const cov = descendantSet(s.structures, nodeId)
        const seen = new Set<string>()
        const out: ActorRef[] = []
        for (const v of s.virtuals) {
          if (v.status !== 'active') continue
          if (CONCEPT_19_ENABLED && v.entityId !== node?.entityId) continue
          const assignments = CONCEPT_19_ENABLED ? activeLinkStructures(v).map(item => item.structure) : [v.structure]
          const slots = assignments.flatMap(structure => CONCEPT_19_ENABLED && node ? [structure[node.kind]] : Object.values(structure))
          if (slots.some((id) => id && cov.has(id))) {
            const k = `v:${v.id}`
            if (!seen.has(k)) {
              seen.add(k)
              out.push({ kind: 'virtual', virtualId: v.id })
            }
          }
        }
        return out
      },

      // ── strategy edition selectors ───────────────────────────────────────────
      credential: (id) => get().credentials.find((c) => c.id === id),
      credentialsHeldBy: (ref) => get().credentials.filter((c) => actorKey(c.holder) === actorKey(ref)),
      credentialsIssuedBy: (ref) => get().credentials.filter((c) => actorKey(c.issuer) === actorKey(ref)),
      myCredentials: () => {
        const keys = new Set(get().myActorKeys())
        return get().credentials.filter((c) => keys.has(actorKey(c.holder)))
      },
      isVerifiedIssuer: (ref) => {
        if (ref.kind === 'normal') {
          const lvl = get().authorityLevelOf(ref.normalId)
          return lvl === 'verified' || lvl === 'authority'
        }
        const v = get().virtual(ref.virtualId)
        if (!v) return false
        const e = get().entity(v.entityId)
        return !!e && (e.verification?.status === 'verified' || e.status === 'active')
      },
      tawkeelsGrantedBy: (ref) => get().tawkeels.filter((t) => t.origin !== 'delegation-share' && actorKey(t.grantor) === actorKey(ref)),
      tawkeelsGrantedTo: (ref) => get().tawkeels.filter((t) => t.origin !== 'delegation-share' && actorKey(t.grantee) === actorKey(ref)),
      activeTawkeelFor: (ref) => get().tawkeels.find((t) => t.origin !== 'delegation-share' && t.status === 'active' && actorKey(t.grantee) === actorKey(ref)),
      authorityLevelOf: (normalId) => {
        const n = get().normals.find((x) => x.id === normalId)
        const isAuthority = get().entities.some(
          (e) => e.status === 'active' && (e.adminNormalId === normalId || e.managingDirectorNormalId === normalId),
        )
        if (isAuthority) return 'authority'
        return n?.verification?.level ?? 'basic'
      },

      // ── session ────────────────────────────────────────────────────────────────
      signIn: (normalId) =>
        set({ normalId, active: { kind: 'normal', normalId }, onboarded: true }),
      findDuplicateNormal: (mobile, nationalId, nationality) => {
        const m = (mobile || '').replace(/\s+/g, '')
        const nid = (nationalId || '').trim()
        return get().normals.find((n) => {
          const sameMobile = m && n.contacts.mobile.replace(/\s+/g, '') === m
          const sameId = nid && n.nationalId?.trim() === nid && n.nationalities[0] === nationality
          return sameMobile || sameId
        })
      },
      registerNormal: (input) => {
        // Prevent duplicate accounts (mobile OR nationalId+nationality).
        const nationality = input.nationality ?? 'Egypt'
        if (get().findDuplicateNormal(input.mobile, input.nationalId, nationality)) return ''
        const id = uid('n')
        const fullName = `${input.firstName} ${input.middleName} ${input.surname}`.replace(/\s+/g, ' ').trim()
        // Internal-code sequence is per COUNTRY and monotonic (max+1), so a later
        // nationality edit can never regenerate an already-used code.
        const seq = nextInternalSeq(get().normals, nationality)
        const searchName = (input.searchName ?? '').trim() || `${input.firstName.trim()} ${input.surname.trim()}`.trim()
        const nationalities = [nationality, input.nationality2, input.nationality3].filter(
          (c, i, arr): c is import('@/types').Country => !!c && arr.indexOf(c) === i,
        )
        const person: import('@/types').NormalCharacter = {
          id,
          firstName: input.firstName.trim(),
          middleName: input.middleName.trim(),
          surname: input.surname.trim(),
          searchName,
          followMe: false,
          fullName,
          gender: input.gender,
          dateOfBirth: input.dateOfBirth,
          nationalities,
          residenceCountry: input.residenceCountry ?? nationality,
          city: input.city.trim(),
          address1: input.address1?.trim() || undefined,
          nationalId: input.nationalId?.trim() || undefined,
          passports: input.passport?.trim() ? [input.passport.trim()] : undefined,
          internalCode: makeInternalCode(nationality, input.city, seq, input.firstName, input.surname),
          motherTongue: input.motherTongue ?? 'Arabic',
          motherTongueLevel: input.motherTongueLevel ?? 'Fluent',
          languages: input.languages,
          education: input.education,
          career: input.career,
          contacts: {
            mobile: input.mobile.trim(),
            email: input.email?.trim() || undefined,
            landline: input.landline?.trim() || undefined,
            linkedIn: input.linkedIn?.trim() || undefined,
            facebook: input.facebook?.trim() || undefined,
            whatsApp: input.whatsApp?.trim() || undefined,
          },
          verification: input.verification,
          privacy: input.privacy ?? { personalInfo: 'contacts', contactsInfo: 'contacts', education: 'public', career: 'public' },
          vacancyNotification: input.vacancyNotification ?? false,
          avatarColor: colorFor(fullName || id),
          photo: input.photo,
        }
        set((s) => ({
          normals: [...s.normals, person],
          normalId: id,
          active: { kind: 'normal', normalId: id },
          onboarded: true,
        }))
        return id
      },
      updateNormal: (id, patch) =>
        set((s) => ({ normals: s.normals.map((n) => (n.id === id ? { ...n, ...patch } : n)) })),
      logout: () => set({ normalId: null, active: null }),
      setActive: (active) => set({ active }),
      setOnboarded: (onboarded) => set({ onboarded }),
      setPresence: (p) => {
        const { normalId } = get()
        if (!normalId) return
        set((s) => ({ presenceByNormal: { ...s.presenceByNormal, [normalId]: p } }))
      },
      setInboxScope: (v) => {
        if (!get().can('settings.unifiedInbox')) return
        const { normalId } = get()
        if (!normalId) return
        set((s) => ({ inboxScopeByNormal: { ...s.inboxScopeByNormal, [normalId]: v } }))
      },
      setNewsFeedEnabled: (v) => {
        if (!get().can('settings.news')) return
        const { normalId } = get()
        if (!normalId) return
        set((s) => ({
          newsFeedByNormal: {
            ...s.newsFeedByNormal,
            [normalId]: { scope: s.newsFeedByNormal[normalId]?.scope ?? DEFAULT_NEWS_PREFS.scope, enabled: v },
          },
        }))
      },
      setQuickAccess: (ids) => {
        const { normalId, normals, quickAccessByNormal } = get()
        if (!normalId || !normals.some(person => person.id === normalId)) return
        const selected = normalizeQuickAccessIds(ids)
        const previous = quickAccessByNormal?.[normalId]
        if (Array.isArray(previous) && previous.length === selected.length && previous.every((id, index) => id === selected[index])) return
        try { set({ quickAccessByNormal: { ...quickAccessByNormal, [normalId]: selected } }) }
        catch (error) {
          // Zustand updates memory before persistence. Restore the visible
          // preference if browser storage rejects the write, allowing a retry.
          try { set({ quickAccessByNormal }) } catch { /* Memory is rolled back even if storage stays full. */ }
          throw error
        }
      },
      setNewsFeedScope: (v) => {
        if (!get().can('settings.news')) return
        const { normalId } = get()
        if (!normalId) return
        set((s) => ({
          newsFeedByNormal: {
            ...s.newsFeedByNormal,
            // Preserve the current enabled state; fall back to the real default (ON),
            // never a stale `false`, so switching relevance can't disable the feed.
            [normalId]: { enabled: s.newsFeedByNormal[normalId]?.enabled ?? DEFAULT_NEWS_PREFS.enabled, scope: v },
          },
        }))
      },

      // ── posts ──────────────────────────────────────────────────────────────────
      follow: (followee) => {
        const state = get(), me = state.normalId
        if (!me || me === followee) return
        const target = state.normals.find((n) => n.id === followee)
        if (!target?.followMe) return
        if ((state.follows ?? []).some((f) => f.followerNormalId === me && f.followeeNormalId === followee)) return
        try { set({ follows: [...(state.follows ?? []), { id: uid('fl'), followerNormalId: me, followeeNormalId: followee, createdAt: new Date().toISOString() }] }) }
        catch (error) {
          if (CONCEPT_18_ENABLED) {
            try { set({ follows: state.follows }) } catch {}
            throw new Error('The follow change could not be saved on this device.')
          }
          throw error
        }
      },
      unfollow: (followee) => {
        const state = get(), me = state.normalId
        if (!me) return
        if (!CONCEPT_18_ENABLED) {
          set({ follows: (state.follows ?? []).filter(f => !(f.followerNormalId === me && f.followeeNormalId === followee)) })
          return
        }
        const patch = closeFollowWindows(state.follows ?? [], state.followHistory, me, followee)
        if (!patch) return
        try { set(patch) }
        catch {
          try { set({ follows: state.follows, followHistory: state.followHistory }) } catch {}
          throw new Error('The follow change could not be saved on this device.')
        }
      },
      removeFollower: (follower) => {
        const state = get(), me = state.normalId
        if (!me) return
        if (!CONCEPT_18_ENABLED) {
          set({ follows: (state.follows ?? []).filter(f => !(f.followerNormalId === follower && f.followeeNormalId === me)) })
          return
        }
        const patch = closeFollowWindows(state.follows ?? [], state.followHistory, follower, me)
        if (!patch) return
        try { set(patch) }
        catch {
          try { set({ follows: state.follows, followHistory: state.followHistory }) } catch {}
          throw new Error('The follow change could not be saved on this device.')
        }
      },
      setFollowMe: (v) => {
        const me = get().normalId
        if (!me) return
        set((s) => ({ normals: s.normals.map((n) => (n.id === me ? { ...n, followMe: v } : n)) }))
      },

      addPost: (body, category, audience, image, link, sharedFrom) => {
        const { active } = get()
        if (!active) return
        const post: Post = {
          id: uid('post'),
          author: get().stamp(active as ActorRef),
          body,
          image,
          link,
          sharedFrom,
          category,
          createdAt: new Date().toISOString(),
          reactionsBy: {},
          comments: [],
          savedBy: [],
          audience: audience && audience.length ? audience : undefined,
        }
        set((s) => ({ posts: [post, ...s.posts] }))
      },
      deletePost: (postId) => {
        const p = get().posts.find((x) => x.id === postId)
        if (!p) return
        // Only the creator (any identity the signed-in person acts through) may delete.
        if (!get().myActorKeys().includes(actorKey(p.author))) return
        // Shares of this post keep the sharer's own comment, but the original's content is removed.
        set((s) => ({
          posts: s.posts
            .filter((x) => x.id !== postId)
            .map((x) =>
              x.sharedFrom?.postId === postId
                ? { ...x, sharedFrom: { ...x.sharedFrom, body: '', image: undefined, link: undefined, removed: true } }
                : x,
            ),
        }))
      },
      sharePost: (postId, comment) => {
        const src = get().posts.find((x) => x.id === postId)
        if (!src) return
        // Sharing a share embeds the ORIGINAL post, not a chain of wrappers.
        // The image is NOT copied (binaries stay off persistence/sync) — the embed reads it from the live original.
        const original = src.sharedFrom ?? { postId: src.id, author: src.author, body: src.body, link: src.link, createdAt: src.createdAt }
        if (original.removed) return
        // A restricted post stays restricted when re-shared.
        get().addPost(comment.trim(), src.category, src.audience && src.audience.length ? src.audience : undefined, undefined, undefined, original)
      },
      reactPost: (postId, kind) => {
        const { active } = get()
        if (!active) return
        const k = actorKey(active)
        set((s) => ({
          posts: s.posts.map((p) => {
            if (p.id !== postId) return p
            const next = { ...(p.reactionsBy ?? {}) }
            if (next[k] === kind) delete next[k]
            else next[k] = kind
            return { ...p, reactionsBy: next }
          }),
        }))
      },
      reactComment: (postId, commentId, kind) => {
        const { active } = get()
        if (!active) return
        const k = actorKey(active)
        set((s) => ({
          posts: s.posts.map((p) => {
            if (p.id !== postId) return p
            return {
              ...p,
              comments: p.comments.map((c) => {
                if (c.id !== commentId) return c
                const next = { ...(c.reactionsBy ?? {}) }
                if (next[k] === kind) delete next[k]
                else next[k] = kind
                return { ...c, reactionsBy: next }
              }),
            }
          }),
        }))
      },
      savePost: (postId) => {
        const { active } = get()
        if (!active) return
        const k = actorKey(active)
        set((s) => ({
          posts: s.posts.map((p) =>
            p.id === postId
              ? { ...p, savedBy: p.savedBy.includes(k) ? p.savedBy.filter((x) => x !== k) : [...p.savedBy, k] }
              : p,
          ),
        }))
      },
      commentPost: (postId, body, parentId) => {
        const { active } = get()
        if (!active || !body.trim()) return
        const author = get().stamp(active as ActorRef)
        set((s) => ({
          posts: s.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: [
                    ...p.comments,
                    { id: uid('c'), author, body: body.trim(), createdAt: new Date().toISOString(), reactionsBy: {}, ...(parentId ? { parentId } : {}) },
                  ],
                }
              : p,
          ),
        }))
      },

      // ── messages ─────────────────────────────────────────────────────────────
      sendMessage: ({ to, cc, bcc, subject, body, attachments, threadId, as, scheduledAt }) => {
        if (scheduledAt && !get().can('msg.schedule')) return
        const { active } = get()
        const raw = (as ?? active) as ActorRef | null
        if (!raw) return
        const from = get().stamp(raw)
        const lists = uniqueRecipients(from, to, cc, bcc)
        if (lists.to.length + lists.cc.length + lists.bcc.length === 0) return
        // The subject is fixed for the whole thread: replies inherit the original.
        const thread = threadId ? get().messages.filter((m) => m.threadId === threadId) : []
        const original = thread.length ? thread.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b)) : undefined
        const msg: Message = {
          id: uid('m'),
          threadId: threadId ?? uid('t'),
          from,
          to: lists.to,
          cc: lists.cc.length ? lists.cc : undefined,
          bcc: lists.bcc.length ? lists.bcc : undefined,
          subject: original ? original.subject : subject,
          body,
          createdAt: new Date().toISOString(),
          readBy: [actorKey(from)],
          savedBy: [],
          attachments: attachments && attachments.length ? attachments : undefined,
          scheduledAt: scheduledAt && new Date(scheduledAt).getTime() > Date.now() ? new Date(scheduledAt).toISOString() : undefined,
        }
        set((s) => ({ messages: [msg, ...s.messages] }))
      },
      sendSystemMessage: (from, to, subject, body) => {
        const msg: Message = {
          id: uid('m'),
          threadId: uid('t'),
          from: get().stamp(from),
          to: dedupeRefs(to),
          subject,
          body,
          createdAt: new Date().toISOString(),
          readBy: [actorKey(from)],
          savedBy: [],
          system: true,
        }
        set((s) => ({ messages: [msg, ...s.messages] }))
      },
      forwardMessage: ({ source, to, cc, bcc, body, attachments, as }) => {
        const { active } = get()
        const raw = (as ?? active) as ActorRef | null
        if (!raw) return
        const from = get().stamp(raw)
        const lists = uniqueRecipients(from, to, cc, bcc)
        if (lists.to.length + lists.cc.length + lists.bcc.length === 0) return
        const subject = source.subject.startsWith('Fwd: ') ? source.subject : `Fwd: ${source.subject}`
        const quoted = `\n\n——————\n${source.body}`
        // Carry the original's attachments and append any the user adds while forwarding.
        const merged = [...(source.attachments ?? []), ...(attachments ?? [])]
        const msg: Message = {
          id: uid('m'),
          threadId: uid('t'),
          from,
          to: lists.to,
          cc: lists.cc.length ? lists.cc : undefined,
          bcc: lists.bcc.length ? lists.bcc : undefined,
          subject,
          body: (body?.trim() ? body.trim() : '') + quoted,
          createdAt: new Date().toISOString(),
          readBy: [actorKey(from)],
          savedBy: [],
          attachments: merged.length ? merged : undefined,
        }
        set((s) => ({ messages: [msg, ...s.messages] }))
      },
      deleteMessage: (messageId, as) => {
        const who = as ?? get().active
        if (!who) return
        const k = actorKey(who)
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === messageId && !(m.deletedBy ?? []).includes(k)
              ? { ...m, deletedBy: [...(m.deletedBy ?? []), k] }
              : m,
          ),
        }))
      },
      restoreMessage: (messageId, as) => {
        const who = as ?? get().active
        if (!who) return
        // Clear every in-scope key (deleted() matches any of them), not just one.
        const ks = new Set([actorKey(who), ...scopeKeysOf(get)])
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === messageId ? { ...m, deletedBy: (m.deletedBy ?? []).filter((x) => !ks.has(x)) } : m,
          ),
        }))
      },
      purgeMessage: (messageId, as) => {
        const who = as ?? get().active
        if (!who) return
        const k = actorKey(who)
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === messageId && !(m.purgedBy ?? []).includes(k)
              ? { ...m, purgedBy: [...(m.purgedBy ?? []), k], deletedBy: [...new Set([...(m.deletedBy ?? []), k])] }
              : m,
          ),
        }))
      },
      cancelScheduled: (messageId) => {
        const m = get().messages.find((x) => x.id === messageId)
        if (!m || !m.scheduledAt || new Date(m.scheduledAt).getTime() <= Date.now()) return
        if (!get().myActorKeys().includes(actorKey(m.from))) return
        set((s) => ({ messages: s.messages.filter((x) => x.id !== messageId) }))
      },
      markUnread: (messageId, as) => {
        const who = as ?? get().active
        if (!who) return
        const ks = new Set([actorKey(who), ...scopeKeysOf(get)])
        set((s) => ({
          messages: s.messages.map((m) => (m.id === messageId ? { ...m, readBy: m.readBy.filter((x) => !ks.has(x)) } : m)),
        }))
      },
      moveMessage: (messageId, labelId) => {
        if (!get().can('msg.move')) return
        const me = get().normalId
        if (!me) return
        const mine = new Set(get().labels.filter((l) => l.ownerNormalId === me).map((l) => l.id))
        set((s) => ({
          messages: s.messages.map((m) => {
            if (m.id !== messageId) return m
            // Keep other people's labels; replace MY label so the message lives in one place only.
            const others = (m.labelIds ?? []).filter((x) => !mine.has(x))
            const next = labelId ? [...others, labelId] : others
            return { ...m, labelIds: next.length ? next : undefined }
          }),
        }))
      },
      markRead: (messageId, as) => {
        const { active } = get()
        const who = as ?? active
        if (!who) return
        const k = actorKey(who)
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === messageId && !m.readBy.includes(k) ? { ...m, readBy: [...m.readBy, k] } : m,
          ),
        }))
      },
      toggleStarMessage: (messageId, as, on) => {
        const who = as ?? get().active
        if (!who) return
        const k = actorKey(who)
        const ks = new Set([k, ...scopeKeysOf(get)])
        set((s) => ({
          messages: s.messages.map((m) => {
            if (m.id !== messageId) return m
            // Starred = starred by ANY in-scope identity; unstarring clears all of them.
            const starred = (m.starredBy ?? []).some((x) => ks.has(x))
            const next = on ?? !starred
            const rest = (m.starredBy ?? []).filter((x) => !ks.has(x))
            return { ...m, starredBy: next ? [...rest, k] : rest }
          }),
        }))
      },
      setMessageLabels: (messageId, labelIds) =>
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === messageId ? { ...m, labelIds: labelIds.length ? [...new Set(labelIds)] : undefined } : m,
          ),
        })),

      // ── message labels ───────────────────────────────────────────────────────
      addLabel: (name, parentId) => {
        const id = uid('lbl')
        const owner = get().normalId
        if (!owner) return id
        set((s) => ({ labels: [...s.labels, { id, ownerNormalId: owner, name: name.trim(), parentId: parentId ?? null }] }))
        return id
      },
      renameLabel: (id, name) =>
        set((s) => ({ labels: s.labels.map((l) => (l.id === id ? { ...l, name: name.trim() } : l)) })),
      removeLabel: (id) =>
        set((s) => {
          // Remove the label and any descendants; detach them from messages.
          const toRemove = new Set<string>([id])
          let changed = true
          while (changed) {
            changed = false
            for (const l of s.labels) {
              if (l.parentId && toRemove.has(l.parentId) && !toRemove.has(l.id)) {
                toRemove.add(l.id)
                changed = true
              }
            }
          }
          return {
            labels: s.labels.filter((l) => !toRemove.has(l.id)),
            messages: s.messages.map((m) =>
              m.labelIds?.some((x) => toRemove.has(x))
                ? { ...m, labelIds: m.labelIds.filter((x) => !toRemove.has(x)) }
                : m,
            ),
          }
        }),

      // ── drafts ─────────────────────────────────────────────────────────────────
      saveDraft: ({ id, to, cc, bcc, subject, body, attachments, threadId, as }) => {
        if (!get().can('msg.save')) return ''
        const { active } = get()
        const owner = (as ?? active) as ActorRef | null
        if (!owner) return id ?? ''
        const now = new Date().toISOString()
        if (id && get().drafts.some((d) => d.id === id)) {
          set((s) => ({
            drafts: s.drafts.map((d) =>
              d.id === id ? { ...d, owner, to, cc, bcc, subject, body, attachments, threadId, updatedAt: now } : d,
            ),
          }))
          return id
        }
        const newId = id ?? uid('dr')
        const draft: Draft = { id: newId, owner, to, cc, bcc, subject, body, attachments, threadId, updatedAt: now }
        set((s) => ({ drafts: [draft, ...s.drafts] }))
        return newId
      },
      deleteDraft: (id) => set((s) => ({ drafts: s.drafts.filter((d) => d.id !== id) })),
      sendDraft: (id) => {
        const draft = get().drafts.find((d) => d.id === id)
        if (!draft) return
        get().sendMessage({
          to: draft.to,
          cc: draft.cc,
          bcc: draft.bcc,
          subject: draft.subject,
          body: draft.body,
          attachments: draft.attachments,
          threadId: draft.threadId,
          as: draft.owner,
        })
        set((s) => ({ drafts: s.drafts.filter((d) => d.id !== id) }))
      },

      // ── notifications ──────────────────────────────────────────────────────────
      createNotification: ({ kind, idgateType, to, subject, body, targetDate, targetTime, targetVenue, evalType, ballot, sections, attachments, requiresSignature, payment }) => {
        const { active } = get()
        if (!active || !get().can(notificationPermission(kind)) ||
          (evalType && ['valuation', 'voting', 'election'].includes(kind) && !get().can(('tool.' + kind + '.' + evalType) as TransactionKey))) return ''
        if (kind === 'idgate') {
          if (!CONCEPT_16_ENABLED || !activeAuthorizedRole(get(), 'tool.idgateNote') || !IDGATE_NOTE_TYPES.some(item => item.value === idgateType) || !body.trim() || body.trim().length > 10000) return ''
          to = idgateNoteRecipients(get())
          subject = L2('IDGate Note · ', 'إفادة IDGate · ') + idgateNoteTypeLabel(idgateType, useI18n.getState().lang === 'ar')
          body = body.trim()
        }
        const RESPONSE = ['task', 'calendar', 'offer', 'voting', 'event', 'training', 'tender', 'meeting', 'conference', 'valuation', 'election', 'other', 'idgate']
        const cleanBallot = ballot?.map((b) => b.trim()).filter(Boolean)
        const cleanSections = sections
          ?.map((s) => ({ name: s.name?.trim() || undefined, max: Math.max(1, s.max || 1), options: [...new Set(s.options.map((o) => o.trim()).filter(Boolean))] }))
          .filter((s) => s.options.length > 0)
        const recipients = dedupeRefs(to).filter((ref) => actorKey(ref) !== actorKey(active) && get().canCommunicate(active, ref)).map((ref) => ({
          ref,
          status: 'pending' as NoteStatus,
          thread: [],
          ...(cleanBallot && cleanBallot.length ? { ballotChoices: cleanBallot.map(() => null) } : {}),
          ...(cleanSections && cleanSections.length ? { sectionChoices: cleanSections.map(() => [] as string[]) } : {}),
          ...(payment && payment.amountEGP > 0 ? { payment: { status: 'unpaid' as const } } : {}),
        }))
        if (!recipients.length) return ''
        const note: Notification = {
          id: uid('nt'),
          kind,
          ...(kind === 'idgate' ? { idgateType } : {}),
          from: get().stamp(active as ActorRef),
          to: recipients.map((r) => r.ref),
          subject,
          body,
          createdAt: new Date().toISOString(),
          targetDate,
          targetTime,
          targetVenue,
          evalType,
          ballot: cleanBallot && cleanBallot.length ? cleanBallot : undefined,
          sections: cleanSections && cleanSections.length ? cleanSections : undefined,
          attachments: attachments && attachments.length ? attachments : undefined,
          needsResponse: RESPONSE.includes(kind),
          status: 'pending',
          recipients,
          frozen: false,
          requiresSignature: requiresSignature || undefined,
          payment: payment && payment.amountEGP > 0 ? { amountEGP: payment.amountEGP } : undefined,
          votes: kind === 'voting' ? { accept: 0, reject: 0 } : undefined,
          readBy: [],
          history: [],
        }
        const previous = get().notifications
        try { set({ notifications: [note, ...previous] }) }
        catch (error) {
          try { set({ notifications: previous }) } catch { /* In-memory rollback still applies if storage remains unavailable. */ }
          throw error
        }
        return note.id
      },
      respondNotification: (id, recipientKey, status, text) => {
        const { active } = get()
        if (!active || !get().myActorKeys().includes(recipientKey)) return
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isAssessmentPastDeadline(n)) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || rc.status === 'closed') return rc
              if (isAssessmentNote(n) && (status !== 'closed' || !hasCompleteAssessment(n, rc))) return rc
              // Authored AS the recipient — correct even when acted from a user-level list.
              const entries = [
                ...rc.thread,
                {
                  id: uid('nte'),
                  at,
                  by: rc.ref,
                  type: 'status' as const,
                  status,
                  readBy: [actorKey(rc.ref)],
                },
                ...(text
                  ? [
                      {
                        id: uid('nte'),
                        at,
                        by: rc.ref,
                        type: 'message' as const,
                        text,
                        readBy: [actorKey(rc.ref)],
                      },
                    ]
                  : []),
              ]
              return { ...rc, status, thread: entries }
            })
            return { ...n, recipients }
          }),
        }))
      },
      rateNotification: (id, recipientKey, rating) => {
        const { active } = get()
        if (!active || !get().myActorKeys().includes(recipientKey)) return
        if (!['nill', 'low', 'belowAverage', 'average', 'aboveAverage', 'good', 'veryGood', 'perfect', 'excellent', 'outstanding'].includes(rating)) return
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.kind !== 'valuation' || n.frozen || n.cancelled || isAssessmentPastDeadline(n)) return n
            const recipients = (n.recipients ?? []).map((rc) =>
              actorKey(rc.ref) !== recipientKey || rc.status === 'closed' ? rc : { ...rc, rating },
            )
            return { ...n, recipients }
          }),
        }))
      },
      setBallotChoice: (id, recipientKey, index, choice) => {
        const { active } = get()
        if (!active || !get().myActorKeys().includes(recipientKey)) return
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isAssessmentPastDeadline(n)) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || rc.status === 'closed') return rc
              const len = n.ballot?.length ?? 0
              if (!Number.isInteger(index) || index < 0 || index >= len || !['agree', 'disagree'].includes(choice)) return rc
              const base = rc.ballotChoices ?? Array.from({ length: len }, () => null)
              const next = base.slice()
              next[index] = choice
              return { ...rc, ballotChoices: next }
            })
            return { ...n, recipients }
          }),
        }))
      },
      toggleSectionChoice: (id, recipientKey, sectionIndex, option) => {
        const { active } = get()
        if (!active || !get().myActorKeys().includes(recipientKey)) return
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isAssessmentPastDeadline(n)) return n
            const section = n.sections?.[sectionIndex]
            if (!section || !section.options.includes(option)) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || rc.status === 'closed') return rc
              const base = rc.sectionChoices ?? (n.sections ?? []).map(() => [] as string[])
              const current = base[sectionIndex] ?? []
              let nextSel: string[]
              if (current.includes(option)) {
                nextSel = current.filter((o) => o !== option) // toggle off
              } else {
                if (current.length >= section.max) return rc // cap reached — ignore
                nextSel = [...current, option]
              }
              const next = base.map((sel, i) => (i === sectionIndex ? nextSel : sel))
              return { ...rc, sectionChoices: next }
            })
            return { ...n, recipients }
          }),
        }))
      },
      postNoteMessage: (id, recipientKey, text, attachments, as) => {
        const { active } = get()
        const who = as ?? active
        if (!who || !text.trim() || !get().myActorKeys().includes(actorKey(who))) return
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isAssessmentPastDeadline(n)) return n
            if (actorKey(who) !== actorKey(n.from) && actorKey(who) !== recipientKey) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || rc.status === 'closed') return rc
              return {
                ...rc,
                thread: [
                  ...rc.thread,
                  {
                    id: uid('nte'),
                    at,
                    by: get().stamp(withoutHostStamp(who)),
                    type: 'message' as const,
                    text: text.trim(),
                    attachments: attachments && attachments.length ? attachments : undefined,
                    readBy: [actorKey(who)],
                  },
                ],
              }
            })
            return { ...n, recipients }
          }),
        }))
      },
      messageAllRecipients: (id, text) => {
        const { active } = get()
        if (!active || !text.trim()) return
        const owned = new Set(get().myActorKeys())
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isNoteClosed(n) || isAssessmentPastDeadline(n)) return n
            // Only the sender may broadcast.
            if (!owned.has(actorKey(n.from))) return n
            const entry = {
              id: uid('nte'),
              at,
              by: get().stamp(withoutHostStamp(n.from)),
              type: 'message' as const,
              text: text.trim(),
              readBy: [actorKey(n.from)],
            }
            const recipients = (n.recipients ?? []).map((rc) => ({
              ...rc,
              thread: [...rc.thread, { ...entry, id: uid('nte') }],
            }))
            return { ...n, recipients }
          }),
        }))
      },
      editNotification: (id, patch) => {
        const { active } = get()
        if (!active) return
        const owned = new Set(get().myActorKeys())
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isNoteClosed(n) || isAssessmentPastDeadline(n) || !owned.has(actorKey(n.from))) return n
            // Published assessments retain their content and choices. Only their date can change.
            const allowed: typeof patch = isAssessmentNote(n) ? { targetDate: patch.targetDate } : patch
            const next = {
              ...n,
              subject: allowed.subject ?? n.subject,
              body: allowed.body ?? n.body,
              targetDate: allowed.targetDate !== undefined ? allowed.targetDate || undefined : n.targetDate,
              targetTime: allowed.targetTime !== undefined ? allowed.targetTime || undefined : n.targetTime,
              targetVenue: allowed.targetVenue !== undefined ? allowed.targetVenue || undefined : n.targetVenue,
            }
            if (next.subject === n.subject && next.body === n.body && next.targetDate === n.targetDate && next.targetTime === n.targetTime && next.targetVenue === n.targetVenue) return n
            const deadlineChanged = next.targetDate !== n.targetDate || next.targetTime !== n.targetTime
            const sysEntry = {
              id: uid('nte'),
              at,
              by: get().stamp(withoutHostStamp(n.from)),
              type: 'system' as const,
              text: 'edited',
              noReply: true,
              readBy: [actorKey(n.from)],
            }
            const recipients = (n.recipients ?? []).map((rc) => ({
              ...rc,
              thread: [...rc.thread, sysEntry],
            }))
            return {
              ...next,
              deadlineNotified: deadlineChanged ? false : n.deadlineNotified,
              recipients,
            }
          }),
        }))
        get().sweepDeadlines()
      },
      freezeNotification: (id) => {
        const { active } = get()
        if (!active) return
        const owned = new Set(get().myActorKeys())
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.frozen || n.cancelled || isNoteClosed(n) || isAssessmentPastDeadline(n) || !owned.has(actorKey(n.from))) return n
            const sysEntry = {
              id: uid('nte'),
              at,
              by: get().stamp(withoutHostStamp(n.from)),
              type: 'system' as const,
              text: 'frozen',
              noReply: true,
              readBy: [actorKey(n.from)],
            }
            const recipients = (n.recipients ?? []).map((rc) => ({
              ...rc,
              thread: [...rc.thread, sysEntry],
            }))
            return { ...n, frozen: true, recipients }
          }),
        }))
      },
      unfreezeNotification: (id) => {
        const { active } = get()
        if (!active) return
        const owned = new Set(get().myActorKeys())
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || !n.frozen || n.cancelled || isNoteClosed(n) || isAssessmentPastDeadline(n)) return n
            // Only the sender may unfreeze.
            if (!owned.has(actorKey(n.from))) return n
            const sysEntry = {
              id: uid('nte'),
              at,
              by: get().stamp(withoutHostStamp(n.from)),
              type: 'system' as const,
              text: 'unfrozen',
              noReply: true,
              readBy: [actorKey(n.from)],
            }
            const recipients = (n.recipients ?? []).map((rc) => ({
              ...rc,
              thread: [...rc.thread, sysEntry],
            }))
            return { ...n, frozen: false, recipients }
          }),
        }))
      },
      cancelNotification: (id) => {
        const { active } = get()
        if (!active) return
        const owned = new Set(get().myActorKeys())
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== id || n.cancelled || isNoteClosed(n) || isAssessmentPastDeadline(n)) return n
            // Only the sender may cancel.
            if (!owned.has(actorKey(n.from))) return n
            const sysEntry = {
              id: uid('nte'),
              at,
              by: get().stamp(withoutHostStamp(n.from)),
              type: 'system' as const,
              text: 'cancelled',
              noReply: true,
              readBy: [actorKey(n.from)],
            }
            const recipients = (n.recipients ?? []).map((rc) => ({
              ...rc,
              thread: [...rc.thread, sysEntry],
            }))
            return { ...n, cancelled: true, recipients }
          }),
        }))
      },
      sweepDeadlines: () => {
        const now = Date.now()
        if (CONCEPT_17_ENABLED) {
          const state = get(), result = applyAccountExpiry(state, now, { englishOnly: CONCEPT_19_ENABLED })
          if (result.changed) {
            const next = result.world
            const active = next.active?.kind === 'virtual' && next.normalId && !next.virtuals.some(role => role.id === (next.active as Extract<ActorRef, { kind: 'virtual' }>).virtualId && role.status === 'active' && (role.links ? role.links.some(link => link.normalId === next.normalId && link.status === 'active') : role.linkedNormalId === next.normalId))
              ? { kind: 'normal' as const, normalId: next.normalId } : next.active
            set({ virtuals: next.virtuals, messages: next.messages, linkRequests: next.linkRequests, delegationShares: next.delegationShares, active })
          }
          const current = get()
          if (current.active?.kind === 'virtual' && current.normalId && !current.isHostOf(current.active.virtualId, current.normalId)) {
            set({ active: { kind: 'normal', normalId: current.normalId } })
          }
        }
        set((s) => {
          let changed = false
          const notifications = s.notifications.map((n) => {
            if (n.deadlineNotified || n.cancelled || isNoteClosed(n)) return n
            const deadline = notificationDeadline(n)
            if (deadline === undefined || now <= deadline) return n
            changed = true
            const isEval = isAssessmentNote(n)
            const at = new Date(now).toISOString()
            const recipients = (n.recipients ?? []).map((rc) => {
              if (rc.status === 'closed') return rc
              const sysEntry = {
                id: uid('nte'),
                at,
                by: n.from,
                type: 'system' as const,
                text: isEval ? 'deadline-closed' : 'deadline-open',
                status: isEval ? 'closed' as const : undefined,
                noReply: true,
                readBy: [actorKey(n.from)],
              }
              // Assessment notes auto-close (hold updates); response notes stay open (just alerted).
              return { ...rc, status: isEval ? ('closed' as const) : rc.status, notResponded: isEval ? true : rc.notResponded, thread: [...rc.thread, sysEntry] }
            })
            return { ...n, deadlineNotified: true, recipients }
          })
          return changed ? { notifications } : s
        })
      },
      voteNotification: (id, choice) => {
        const { active } = get()
        if (!active) return
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id && n.kind === 'voting'
              ? {
                  ...n,
                  votes: {
                    accept: (n.votes?.accept ?? 0) + (choice === 'accept' ? 1 : 0),
                    reject: (n.votes?.reject ?? 0) + (choice === 'reject' ? 1 : 0),
                  },
                  history: [...n.history, { at: new Date().toISOString(), by: get().stamp(active as ActorRef), action: `vote:${choice}` }],
                }
              : n,
          ),
        }))
      },
      markNotificationRead: (id, as) => {
        const { active } = get()
        const who = as ?? active
        if (!who || !get().myActorKeys().includes(actorKey(who))) return
        const k = actorKey(who)
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id && (actorKey(n.from) === k || (n.recipients ?? []).some((rc) => actorKey(rc.ref) === k)) && !(n.readBy ?? []).includes(k)
              ? { ...n, readBy: [...(n.readBy ?? []), k] }
              : n,
          ),
        }))
      },
      markNoteThreadRead: (id, recipientKey, as) => {
        const { active } = get()
        const who = as ?? active
        if (!who || !get().myActorKeys().includes(actorKey(who))) return
        const k = actorKey(who)
        set((s) => {
          let changed = false
          const notifications = s.notifications.map((n) => {
            if (n.id !== id || (k !== actorKey(n.from) && k !== recipientKey)) return n
            if (!(n.recipients ?? []).some((rc) => actorKey(rc.ref) === recipientKey)) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || !rc.thread.some((entry) => !(entry.readBy ?? []).includes(k))) return rc
              changed = true
              return {
                ...rc,
                thread: rc.thread.map((e) =>
                  (e.readBy ?? []).includes(k) ? e : { ...e, readBy: [...(e.readBy ?? []), k] },
                ),
              }
            })
            if (!(n.readBy ?? []).includes(k)) changed = true
            return { ...n, recipients, readBy: (n.readBy ?? []).includes(k) ? n.readBy : [...(n.readBy ?? []), k] }
          })
          return changed ? { notifications } : s
        })
      },

      // ── vacancies ──────────────────────────────────────────────────────────────
      postVacancy: (v) => {
        const { active, normalId } = get()
        if (!active || active.kind !== 'virtual' || !normalId || !vacancyAuthorIsActive(get(), active.virtualId) || !get().can('tool.createVacancy')) return ''
        const creator = get().virtual(active.virtualId)
        const posting = v.status !== 'draft'
        if (!creator || creator.entityId !== v.entityId || !vacancyFieldsValid(v, posting)) return ''
        const id = uid('vac')
        const vac: Vacancy = {
          ...editableVacancyFields(v),
          title: v.title.trim(), description: v.description.trim(),
          entityId: creator.entityId, positionName: creator.positionName,
          id, postedByVirtualId: active.virtualId,
          messageAddress: vacancyMessageAddress(get(), active.virtualId),
          directoryAlerts: validDirectoryAlerts(get(), active.virtualId, v.directoryAlerts),
          createdAt: new Date().toISOString(), applicants: [], status: 'draft', shortlisted: [], hires: [],
        }
        set(s => ({ vacancies: [vac, ...s.vacancies] }))
        if (posting) get().publishVacancy(id)
        return id
      },
      updateVacancy: (id, patch) => {
        const { active, normalId } = get()
        if (!active || active.kind !== 'virtual' || !normalId || !vacancyAuthorIsActive(get(), active.virtualId) || !get().can('tool.createVacancy')) return false
        const current = get().vacancies.find(v => v.id === id)
        const acting = get().virtual(active.virtualId)
        if (!current || current.status !== 'draft' || current.entityId !== acting?.entityId) return false
        const next = { ...current, ...editableVacancyFields(patch) }
        if (!vacancyFieldsValid(next)) return false
        next.directoryAlerts = validDirectoryAlerts(get(), current.postedByVirtualId, next.directoryAlerts)
        set(s => ({ vacancies: s.vacancies.map(v => v.id === id ? next : v) }))
        return true
      },
      publishVacancy: (id) => {
        const { active, normalId } = get()
        if (!active || active.kind !== 'virtual' || !normalId || !vacancyAuthorIsActive(get(), active.virtualId) || !get().can('tool.createVacancy')) return false
        const current = get().vacancies.find(v => v.id === id)
        const acting = get().virtual(active.virtualId)
        if (!current || current.status !== 'draft' || current.entityId !== acting?.entityId || !vacancyFieldsValid(current, true)) return false
        const published: Vacancy = {
          ...current, status: 'open',
          messageAddress: current.messageAddress || vacancyMessageAddress(get(), current.postedByVirtualId),
          directoryAlerts: validDirectoryAlerts(get(), current.postedByVirtualId, current.directoryAlerts),
        }
        const recipients = new Map<string, ActorRef>()
        if (published.notificationAlert) {
          get().matchVacancyCandidates(published).forEach(normalId => recipients.set('n:' + normalId, { kind: 'normal', normalId }))
        }
        for (const ref of published.directoryAlerts ?? []) {
          if (vacancyAlertsEnabled(get(), ref)) recipients.set(actorKey(ref), ref)
        }
        const from = get().stamp({ kind: 'virtual', virtualId: published.postedByVirtualId })
        recipients.delete(actorKey(from))
        const body = vacancyAlertBody(published, get().entity(published.entityId)?.commercialName ?? '', useI18n.getState().lang)
        const state = get(), createdAt = new Date().toISOString()
        // Publish and its BCC audience atomically; storage failures leave the draft retryable.
        const audience = [...recipients.values()]
        const envelope = { from, subject: L2('Vacancy — ', 'وظيفة — ') + published.title, body, createdAt, readBy: [actorKey(from)], savedBy: [] }
        const alerts: Message[] = CONCEPT_18_ENABLED
          ? (audience.length ? [{ ...envelope, id: uid('m'), threadId: uid('t'), to: [], bcc: audience }] : [])
          : audience.map(recipient => ({
            ...envelope, id: uid('m'), threadId: uid('t'),
            ...(CONCEPT_17_ENABLED ? { to: [], bcc: [recipient] } : { to: [recipient] }),
          }))
        try { set({ vacancies: state.vacancies.map(v => v.id === id ? published : v), messages: [...alerts, ...state.messages] }) }
        catch {
          try { set({ vacancies: state.vacancies, messages: state.messages }) } catch {}
          return false
        }
        return true
      },
      matchVacancyCandidates: (v) => get().normals.filter(n => candidateMatchesVacancy(n, v)).map(n => n.id),
      applyVacancy: (vacancyId) => {
        const { normalId, active } = get()
        if (!normalId || active?.kind !== 'normal' || active.normalId !== normalId || !get().can('tool.displayVacancy', 'display')) return
        const vac = get().vacancies.find(v => v.id === vacancyId)
        if (!vac || vac.applicants.includes(normalId) || !vacancyVisible(vac, get())) return
        const creator = get().virtual(vac.postedByVirtualId)
        if (!creator) return
        set(s => ({ vacancies: s.vacancies.map(v => v.id === vacancyId ? { ...v, applicants: [...v.applicants, normalId] } : v) }))
        get().sendMessage({
          to: [{ kind: 'virtual', virtualId: vac.postedByVirtualId }],
          subject: L2('Apply — ', 'تقديم — ') + vac.title,
          body: L2('A candidate applied for "', 'تقدم مرشح لوظيفة «') + vac.title + L2('".', '».') ,
          as: { kind: 'normal', normalId },
        })
      },

      // ── contact / link ───────────────────────────────────────────────────────
      sendContactRequest: (to) => {
        if (!get().can('tool.contactRequest')) return
        const { active } = get()
        if (!active) return
        const cr: ContactRequest = {
          id: uid('cr'),
          from: get().stamp(active as ActorRef),
          to,
          status: 'pending',
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ contactRequests: [cr, ...s.contactRequests] }))
      },
      respondContactRequest: (id, status) => {
        const cr = get().contactRequests.find((c) => c.id === id)
        set((s) => ({ contactRequests: s.contactRequests.map((c) => (c.id === id ? { ...c, status } : c)) }))
        if (cr && status === 'rejected') {
          const name = (ref: ActorRef) =>
            ref.kind === 'normal'
              ? get().normals.find((n) => n.id === ref.normalId)?.fullName ?? ''
              : get().virtual(ref.virtualId)?.positionName ?? ''
          get().sendSystemMessage(
            cr.to,
            [cr.from],
            L2('Contact request rejected', 'رفض طلب التواصل'),
            L2(`${name(cr.to)} declined your contact request. This is an automated no-reply notice.`, `رفض ${name(cr.to)} طلب التواصل الخاص بك. هذا إشعار آلي بلا رد.`),
          )
        }
      },
      disconnectContact: (other, note) => {
        const { active } = get()
        if (!active) return
        const meKey = actorKey(active)
        const otherKey = actorKey(other)
        const toEnd = get().contactRequests.filter(
          (c) =>
            c.status === 'accepted' &&
            ((actorKey(c.from) === meKey && actorKey(c.to) === otherKey) ||
              (actorKey(c.from) === otherKey && actorKey(c.to) === meKey)),
        )
        if (toEnd.length === 0) return
        const endIds = new Set(toEnd.map((c) => c.id))
        set((s) => ({ contactRequests: s.contactRequests.map((c) => (endIds.has(c.id) ? { ...c, status: 'ended' as const } : c)) }))
        get().sendSystemMessage(
          active as ActorRef,
          [other],
          note?.subject ?? L2('Connection ended', 'انتهى الاتصال'),
          note?.body ?? L2('This connection has ended. This is an automated no-reply notice.', 'انتهى هذا الاتصال. هذه رسالة تلقائية بلا رد.'),
        )
      },
      createLinkRequest: (entityId, virtualId, targetNormalId) => {
        get().requestLink(entityId, virtualId, targetNormalId)
      },
      requestLink: (entityId, virtualId, targetNormalId, opts) => {
        // Only an authorized virtual account may originate link requests.
        if (get().active?.kind !== 'virtual' || !get().can('admin.createLinkRequest')) return false
        const v = get().virtual(virtualId)
        if (!v) return false
        if (CONCEPT_19_ENABLED && (v.entityId !== entityId || v.status === 'blocked' || !canManageEntity(get(), entityId, 'admin.createLinkRequest') || !get().normals.some(person => person.id === targetNormalId))) return false
        const accountData = CONCEPT_19_ENABLED ? normalizeLinkAccountData(entityId, get().structures, opts) : undefined
        if (CONCEPT_19_ENABLED && !accountData) return false
        // Dedup: same person already waiting, active, or blocked on this virtual
        // (blocked must be explicitly Unblocked, not silently overwritten by a re-request).
        const currentLinks: VirtualLink[] = v.links ?? (CONCEPT_19_ENABLED && v.linkedNormalId ? [{ normalId: v.linkedNormalId, status: v.status, connectedAt: v.connectedAt, disconnectedAt: v.disconnectedAt }] : [])
        const existing = currentLinks.find((l) => l.normalId === targetNormalId)
        if (existing && (existing.status === 'waiting' || existing.status === 'active' || existing.status === 'blocked')) return false
        const link: VirtualLink = {
          normalId: targetNormalId,
          status: 'waiting',
          validity: opts?.validity,
          delegations: opts?.delegations ?? (opts?.delegation ? [opts.delegation] : undefined),
          ...(accountData ?? {}),
        }
        const nextLinks = [...currentLinks.filter((l) => l.normalId !== targetNormalId), link]
        const lr: LinkRequest = {
          id: uid('lr'),
          entityId,
          virtualId,
          targetNormalId,
          direction: 'entity-to-person',
          status: 'pending',
          createdAt: new Date().toISOString(),
        }
        const before = get()
        try { set({
          virtuals: before.virtuals.map((x) => (x.id === virtualId ? syncMirror(x, nextLinks) : x)),
          linkRequests: [lr, ...before.linkRequests],
        }) } catch (error) {
          if (!CONCEPT_19_ENABLED) throw error
          try { set({ virtuals: before.virtuals, linkRequests: before.linkRequests }) } catch {}
          throw new Error('link-request-save-failed')
        }
        return true
      },
      respondLinkRequest: (id, status) => {
        const lr = get().linkRequests.find((l) => l.id === id)
        if (!lr) return false
        const before = get(), active = before.active
        if (CONCEPT_19_ENABLED) {
          if (lr.status !== 'pending' || before.normalId !== lr.targetNormalId || active?.kind !== 'normal' || active.normalId !== lr.targetNormalId || !['accepted', 'rejected'].includes(status)) return false
          const role = before.virtual(lr.virtualId), link = role?.links?.find(item => item.normalId === lr.targetNormalId)
          if (status === 'accepted' && (!role || role.entityId !== lr.entityId || role.status === 'blocked' || (link && link.status !== 'waiting') || (link?.structure !== undefined && !normalizeLinkAccountData(role.entityId, before.structures, link)))) return false
        }
        const now = new Date().toISOString()
        try {
          set((s) => ({
            virtuals: s.virtuals.map((v) => {
              if (v.id !== lr.virtualId) return v
              const cur = v.links ?? []
              const has = cur.some((l) => l.normalId === lr.targetNormalId)
              let links = cur.map((l) =>
                l.normalId === lr.targetNormalId
                  ? { ...l, status: status === 'accepted' ? ('active' as const) : ('rejected' as const), connectedAt: status === 'accepted' ? now : l.connectedAt }
                  : l,
              )
              // No links[] entry (e.g. a request migrated from v4) — establish it on accept.
              if (status === 'accepted' && !has) links = [...links, { normalId: lr.targetNormalId, status: 'active', connectedAt: now }]
              return syncMirror(v, links)
            }),
            linkRequests: s.linkRequests.map((l) => (l.id === id ? { ...l, status } : l)),
          }))
          // A rejection notifies the entity's admins (the link request's originators).
          if (status === 'rejected') {
            const ent = get().entity(lr.entityId)
            const v = get().virtual(lr.virtualId)
            const person = get().normals.find((n) => n.id === lr.targetNormalId)
            const adminIds = Array.from(new Set([ent?.adminNormalId, ent?.managingDirectorNormalId])).filter(
              (x): x is string => !!x && x !== lr.targetNormalId,
            )
            if (adminIds.length) {
              const to = adminIds.map((nid) => ({ kind: 'normal', normalId: nid }) as ActorRef)
              const from: ActorRef = { kind: 'normal', normalId: lr.targetNormalId }
              get().sendSystemMessage(
                from,
                to,
                L2('Link request rejected', 'رفض طلب الربط'),
                L2(
                  `Your link request for ${v?.positionName ?? ''} at ${ent?.commercialName ?? ''} was rejected by ${person?.fullName ?? ''}. This is an automated no-reply notice.`,
                  `تم رفض طلب ربط الوظيفة ${v?.positionName ?? ''} في ${ent?.commercialName ?? ''} من قبل ${person?.fullName ?? ''}. هذا إشعار آلي بلا رد.`,
                ),
              )
            }
          }
          return true
        } catch (error) {
          if (!CONCEPT_19_ENABLED) throw error
          try { set({ virtuals: before.virtuals, linkRequests: before.linkRequests, messages: before.messages }) } catch {}
          return false
        }
      },
      setLinkStatus: (virtualId, normalId, status) => {
        const key = status === 'blocked' || status === 'active' ? 'admin.account.block' : status === 'waiting' ? 'admin.createLinkRequest' : 'admin.account.unlink'
        if (!canManageEntity(get(), get().virtual(virtualId)?.entityId, key)) return
        const now = new Date().toISOString()
        set((s) => ({
          virtuals: s.virtuals.map((v) => {
            if (v.id !== virtualId) return v
            const links = (v.links ?? []).map((l) =>
              l.normalId === normalId
                ? { ...l, status, disconnectedAt: status === 'unlinked' || status === 'rejected' ? now : l.disconnectedAt }
                : l,
            )
            return syncMirror(v, links)
          }),
          // Cancelling/blocking/unlinking a link withdraws any still-pending request,
          // so the person can't accept a request that no longer stands.
          linkRequests:
            status === 'active' || status === 'waiting'
              ? s.linkRequests
              : s.linkRequests.map((l) =>
                  l.virtualId === virtualId && l.targetNormalId === normalId && l.status === 'pending' ? { ...l, status: 'rejected' } : l,
                ),
        }))
        get().refreshDelegationShares()
      },
      updateLinkDelegation: (virtualId, normalId, delegation) => {
        get().setLinkDelegations(virtualId, normalId, delegation ? [delegation] : [])
      },
      setLinkDelegations: (virtualId, normalId, delegations) => {
        const role = get().virtual(virtualId)
        const link = role?.links?.find(item => item.normalId === normalId)
        if (!role || !link) return
        const mayEdit = canManageEntity(get(), role.entityId, 'admin.account.delegation.edit')
        const mayDelete = canManageEntity(get(), role.entityId, 'admin.account.delegation.delete')
        if (!mayEdit && !mayDelete) return
        const before = assignedDelegations(role, link, get().delegations)
        const after = delegations ?? []
        if (JSON.stringify(before) === JSON.stringify(after)) return
        const sameGrant = (a: { delegationId?: string; subject: string }, b: { delegationId?: string; subject: string }) =>
          a.delegationId && b.delegationId ? a.delegationId === b.delegationId : a.subject === b.subject
        const removes = before.some(item => !after.some(next => sameGrant(item, next)))
        const edits = after.some(item => !before.some(previous => sameGrant(previous, item) && JSON.stringify(previous) === JSON.stringify(item)))
        if (removes && !mayDelete || edits && !mayEdit) return
        if (after.some(item => !item.subject.trim() || !validWindow(item.validity ?? { open: true }) ||
          item.limitAmount != null && (!Number.isFinite(item.limitAmount) || item.limitAmount < 0) ||
          item.authorizationsRequired != null && (!Number.isInteger(item.authorizationsRequired) || item.authorizationsRequired < 1))) return
        set((s) => ({
          virtuals: s.virtuals.map((v) => {
            if (v.id !== virtualId) return v
            const links = (v.links ?? []).map((l) =>
              l.normalId === normalId ? { ...l, delegations: after, delegation: undefined } : l,
            )
            return syncMirror(v, links)
          }),
        }))
        get().refreshDelegationShares()
      },
      setLinkValidity: (virtualId, normalId, validity) => {
        if (!canManageEntity(get(), get().virtual(virtualId)?.entityId, 'admin.account.delegation.edit') || !validWindow(validity)) return
        set((s) => ({
          virtuals: s.virtuals.map((v) => {
            if (v.id !== virtualId) return v
            const links = (v.links ?? []).map((l) => (l.normalId === normalId ? { ...l, validity } : l))
            return syncMirror(v, links)
          }),
        }))
        get().refreshDelegationShares()
      },

      // ── groups ────────────────────────────────────────────────────────────────
      addGroup: (g) => {
        if (get().active?.kind === 'virtual' && !get().can('admin.createGroupVirtual')) return ''
        const id = uid('g')
        set((s) => ({ groups: [{ ...g, id }, ...s.groups] }))
        return id
      },
      updateGroup: (id, patch) =>
        (get().active?.kind === 'normal' || get().can('admin.group.edit')) &&
        set((s) => ({ groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) })),
      removeGroup: (id) => (get().active?.kind === 'normal' || get().can('admin.group.delete')) && set((s) => ({ groups: s.groups.filter((g) => g.id !== id) })),

      // ── communication areas ─────────────────────────────────────────────────────
      addCommunicationArea: (name) => {
        if (!get().can('settings.communicationArea')) return ''
        const trimmed = name.trim()
        const owner = get().normalId ?? undefined
        // Prevent duplicates (case-insensitive) under the same personal account.
        const exists = get().communicationAreas.some(
          (a) => a.createdByNormalId === owner && a.name.trim().toLowerCase() === trimmed.toLowerCase(),
        )
        if (!trimmed || exists) return ''
        const id = uid('ca')
        set((s) => ({ communicationAreas: [...s.communicationAreas, { id, name: trimmed, createdByNormalId: owner, ...(CONCEPT_17_ENABLED ? { internalCode: createCommunicationAreaCode(s.communicationAreas) } : {}) }] }))
        return id
      },
      removeCommunicationArea: (id) =>
        !CONCEPT_17_ENABLED && set((s) => ({ communicationAreas: s.communicationAreas.filter((a) => a.id !== id) })),

      // ── master data ─────────────────────────────────────────────────────────────
      registerEntity: (e) => {
        if (!get().can('settings.registerOrganization')) return ''
        if (CONCEPT_19_ENABLED && (!canUseOrganizationArea(get(), e.communicationAreaId) ||
          e.adminNormalId !== get().normalId || (e.managingDirectorNormalId != null && e.managingDirectorNormalId !== get().normalId))) return ''
        if (e.marketingServices !== undefined && (!CONCEPT_16_ENABLED || typeof e.marketingServices !== 'boolean')) return ''
        const id = uid('e')
        const entity: LegalEntity = { ...e, id, status: e.status ?? 'draft' }
        const before = get().entities
        try { set((s) => ({ entities: [...s.entities, entity] })) } catch (error) {
          if (CONCEPT_19_ENABLED) { try { set({ entities: before }) } catch {} }
          throw error
        }
        return id
      },
      updateEntity: (id, patch) => {
        if (CONCEPT_19_ENABLED) {
          const current = get().entity(id), active = get().active, normalId = get().normalId
          if (!current) return
          const ownsDraft = current.status === 'draft' && !!normalId && active?.kind === 'normal' && active.normalId === normalId && current.adminNormalId === normalId
          // Administrator handover belongs to draft setup, not arbitrary master-data patches.
          if (['adminNormalId', 'managingDirectorNormalId'].some(key => Object.prototype.hasOwnProperty.call(patch, key)) &&
            (!ownsDraft || ![patch.adminNormalId, patch.managingDirectorNormalId].every(value => value === undefined || get().normals.some(person => person.id === value)))) return
          if (Object.prototype.hasOwnProperty.call(patch, 'communicationAreaId') && current.status === 'draft' &&
            (!ownsDraft || !canUseOrganizationArea(get(), patch.communicationAreaId, id))) return
          // The identifier cannot be repurposed to overwrite or impersonate another organization.
          const { id: _id, ...editable } = patch
          patch = editable
        }
        if (CONCEPT_17_ENABLED) {
          const { entityCode, communicationCode, communicationAreaId, ...editable } = patch
          patch = get().entity(id)?.status === 'draft' ? { ...editable, ...(Object.prototype.hasOwnProperty.call(patch, 'communicationAreaId') ? { communicationAreaId } : {}) } : editable
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'marketingServices') &&
          (!CONCEPT_16_ENABLED || typeof patch.marketingServices !== 'boolean' || !canManageEntity(get(), id, 'admin.marketingServices.edit'))) return
        const before = get().entities
        try { set((s) => ({ entities: s.entities.map((e) => (e.id === id ? { ...e, ...patch } : e)) })) } catch (error) {
          if (CONCEPT_19_ENABLED) { try { set({ entities: before }) } catch {} }
          throw error
        }
      },
      discardDraftEntity: (id) => {
        const e = get().entities.find((x) => x.id === id)
        if (!e || e.status !== 'draft' || e.adminNormalId !== get().normalId) return
        set((s) => ({
          entities: s.entities.filter((x) => x.id !== id),
          structures: s.structures.filter((x) => x.entityId !== id),
          profiles: s.profiles.filter((x) => x.entityId !== id),
          delegations: s.delegations.filter((x) => x.entityId !== id),
          positions: s.positions.filter((x) => x.entityId !== id),
          virtuals: s.virtuals.filter((x) => x.entityId !== id),
          groups: s.groups.filter((x) => x.entityId !== id),
        }))
      },
      activateEntity: (id) =>
        set((s) => ({ entities: s.entities.map((e) => (e.id === id ? { ...e, status: 'active' } : e)) })),
      addStructureNode: (n) => {
        if (!canManageEntity(get(), n.entityId, 'admin.structure.create')) return ''
        const id = uid('sn')
        set((s) => ({ structures: [...s.structures, { ...n, id }] }))
        return id
      },
      removeStructureNode: (id) =>
        set((s) => {
          // cascade: remove node and descendants
          const toRemove = new Set<string>([id])
          let changed = true
          while (changed) {
            changed = false
            for (const n of s.structures) {
              if (n.parentId && toRemove.has(n.parentId) && !toRemove.has(n.id)) {
                toRemove.add(n.id)
                changed = true
              }
            }
          }
          return { structures: s.structures.filter((n) => !toRemove.has(n.id)) }
        }),
      renameStructureNode: (id, name) =>
        canManageEntity(get(), get().structures.find(n => n.id === id)?.entityId, 'admin.structure.edit') &&
        set((s) => ({ structures: s.structures.map((n) => (n.id === id ? { ...n, name } : n)) })),
      addProfile: (p) => {
        if (!canManageEntity(get(), p.entityId, 'admin.profile.create')) return ''
        const id = uid('p')
        set((s) => ({ profiles: [...s.profiles, { ...p, id }] }))
        return id
      },
      updateProfile: (id, patch) =>
        canManageEntity(get(), get().profiles.find(p => p.id === id)?.entityId, 'admin.profile.edit') &&
        set((s) => ({ profiles: s.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      removeProfile: (id) => set((s) => ({ profiles: s.profiles.filter((p) => p.id !== id) })),
      addDelegation: (d) => {
        if (!canManageEntity(get(), d.entityId, 'admin.delegation.create')) return
        const before = get()
        try { set((s) => ({ delegations: [...s.delegations, { ...d, id: uid('d') }] })) } catch (error) {
          if (CONCEPT_19_ENABLED) { try { set({ delegations: before.delegations }) } catch {} }
          throw error
        }
      },
      updateDelegation: (id, patch) => {
        const old = get().delegations.find(d => d.id === id)
        if (!old || !canManageEntity(get(), old.entityId, 'admin.delegation.edit')) return
        const next = { ...old, ...patch, id: old.id, entityId: old.entityId }
        const before = get()
        try {
        set(s => ({ delegations: s.delegations.map(d => d.id === id ? next : d), virtuals: s.virtuals.map(role => {
          if (role.entityId !== old.entityId) return role
          const update = (grant: NonNullable<VirtualLink['delegation']>) => {
            if (grant.delegationId ? grant.delegationId !== id : grant.subject !== old.subject) return grant
            return { ...grant, delegationId: id, subject: next.subject,
              ...(grant.limit == null || grant.limit === old.limit ? { limit: next.limit } : {}),
              ...(grant.limitAmount == null || grant.limitAmount === old.limitAmount ? { limitAmount: next.limitAmount } : {}),
              ...(grant.authorizationsRequired == null || grant.authorizationsRequired === old.authorizationsRequired ? { authorizationsRequired: next.authorizationsRequired } : {}) }
          }
          return { ...role,
            delegationSubjects: role.delegationSubjects.map(subject => subject === old.subject ? next.subject : subject),
            delegationLimits: role.delegationLimits.map((limit, index) => role.delegationSubjects[index] === old.subject ? next.limit : limit),
            links: role.links?.map(link => ({ ...link, delegation: link.delegation && update(link.delegation), delegations: link.delegations?.map(update) })) }
        }) }))
        get().refreshDelegationShares()
        } catch (error) {
          if (CONCEPT_19_ENABLED) { try { set({ delegations: before.delegations, virtuals: before.virtuals, delegationShares: before.delegationShares, messages: before.messages }) } catch {} }
          throw error
        }
      },
      removeDelegation: (id) => {
        const old = get().delegations.find(d => d.id === id)
        if (!old || !canManageEntity(get(), old.entityId, 'admin.delegation.edit')) return
        const before = get()
        try {
        set(s => ({ delegations: s.delegations.filter(d => d.id !== id), virtuals: s.virtuals.map(role => {
          if (role.entityId !== old.entityId) return role
          const keep = (grant: NonNullable<VirtualLink['delegation']>) => grant.delegationId ? grant.delegationId !== id : grant.subject !== old.subject
          return { ...role, delegationSubjects: role.delegationSubjects.filter(subject => subject !== old.subject),
            delegationLimits: role.delegationLimits.filter((_, index) => role.delegationSubjects[index] !== old.subject),
            links: role.links?.map(link => link.delegations != null || link.delegation ? ({ ...link, delegation: link.delegation && keep(link.delegation) ? link.delegation : undefined,
              delegations: (link.delegations ?? (link.delegation ? [link.delegation] : [])).filter(keep) }) : link) }
        }) }))
        get().refreshDelegationShares()
        } catch (error) {
          if (CONCEPT_19_ENABLED) { try { set({ delegations: before.delegations, virtuals: before.virtuals, delegationShares: before.delegationShares, messages: before.messages }) } catch {} }
          throw error
        }
      },
      addPosition: (entityId, name) => {
        if (!canManageEntity(get(), entityId, 'admin.position.create')) return ''
        const id = uid('pos')
        const pos: Position = { id, entityId, name }
        set((s) => ({ positions: [...s.positions, pos] }))
        return id
      },
      updatePosition: (id, name) =>
        canManageEntity(get(), get().positions.find(p => p.id === id)?.entityId, 'admin.position.edit') &&
        set((s) => ({ positions: s.positions.map((p) => (p.id === id ? { ...p, name } : p)) })),
      removePosition: (id) => set((s) => ({ positions: s.positions.filter((p) => p.id !== id) })),
      addVirtual: (v) => {
        if (v.entityClass !== undefined && (!CONCEPT_16_ENABLED || !ENTITY_CLASS_OPTIONS.some(item => item.value === v.entityClass) || !canManageEntity(get(), v.entityId, 'admin.createVirtualAccount'))) return ''
        const id = uid('v')
        const links: VirtualLink[] = v.links ?? (v.linkedNormalId ? [{ normalId: v.linkedNormalId, status: 'active', connectedAt: new Date().toISOString() }] : [])
        const vc: VirtualCharacter = {
          ...v,
          id,
          links,
          createdAt: new Date().toISOString(),
          status: v.linkedNormalId ? 'active' : 'unlinked',
        }
        set((s) => ({ virtuals: [...s.virtuals, vc] }))
        return id
      },
      updateVirtual: (id, patch) => {
        if (!canManageEntity(get(), get().virtual(id)?.entityId, 'admin.virtual.edit')) return
        if (Object.prototype.hasOwnProperty.call(patch, 'entityClass') && patch.entityClass !== get().virtual(id)?.entityClass &&
          (!CONCEPT_16_ENABLED || !ENTITY_CLASS_OPTIONS.some(item => item.value === patch.entityClass))) return
        set((s) => ({ virtuals: s.virtuals.map((v) => (v.id === id ? { ...v, ...patch, id: v.id, entityId: v.entityId } : v)) }))
        get().refreshDelegationShares()
      },
      removeVirtual: (id) => {
        if (!canManageEntity(get(), get().virtual(id)?.entityId, 'admin.deleteVirtualAccount')) return
        set((s) => ({ virtuals: s.virtuals.filter((v) => v.id !== id) }))
        get().refreshDelegationShares()
      },
      linkVirtual: (virtualId, normalId) => {
        if (!canManageEntity(get(), get().virtual(virtualId)?.entityId, 'admin.createLinkRequest')) return
        set((s) => ({
          virtuals: s.virtuals.map((v) => {
            if (v.id !== virtualId) return v
            const now = new Date().toISOString()
            const links = [
              ...(v.links ?? []).filter((l) => l.normalId !== normalId),
              { normalId, status: 'active' as const, connectedAt: now },
            ]
            return syncMirror(v, links)
          }),
        }))
        get().refreshDelegationShares()
      },
      unlinkVirtual: (virtualId) => {
        if (!canManageEntity(get(), get().virtual(virtualId)?.entityId, 'admin.account.unlink')) return
        set((s) => ({
          virtuals: s.virtuals.map((v) => {
            if (v.id !== virtualId) return v
            const now = new Date().toISOString()
            const links = (v.links ?? []).map((l) =>
              l.status === 'active' ? { ...l, status: 'unlinked' as const, disconnectedAt: now } : l,
            )
            return syncMirror(v, links)
          }),
        }))
        get().refreshDelegationShares()
      },
      blockVirtual: (virtualId, blocked) => {
        if (!canManageEntity(get(), get().virtual(virtualId)?.entityId, 'admin.virtual.block')) return
        set((s) => ({
          virtuals: s.virtuals.map((v) =>
            v.id === virtualId
              ? { ...v, status: blocked ? 'blocked' : v.linkedNormalId ? 'active' : 'unlinked' }
              : v,
          ),
        }))
        get().refreshDelegationShares()
      },

      // ── strategy edition: credentials / receipts / payment / tawkeel / hiring ──
      issueCredential: (input, meta) => {
        const { active } = get()
        if (!active) return ''
        const issuer = active as ActorRef
        if (!get().isVerifiedIssuer(issuer)) return ''
        const cred: Credential = {
          id: uid('crd'),
          serial: meta.serial,
          credType: input.credType,
          issuer,
          holder: input.holder,
          title: input.title,
          claims: input.claims,
          issuedAt: meta.issuedAt,
          validity: input.validity,
          status: 'active',
          hash: meta.hash,
          signature: meta.signature,
          photo: input.photo,
          sourceKind: input.sourceKind ?? 'manual',
          sourceId: input.sourceId,
        }
        set((s) => ({ credentials: [cred, ...s.credentials] }))
        return cred.id
      },
      revokeCredential: (id, reason) =>
        set((s) => ({
          credentials: s.credentials.map((c) =>
            c.id === id ? { ...c, status: 'revoked', revokedAt: new Date().toISOString(), revokedReason: reason } : c,
          ),
        })),
      updateCredential: (id, patch) =>
        set((s) => ({ credentials: s.credentials.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),

      signNoteAccept: (noteId, recipientKey, receipt) => {
        const at = new Date().toISOString()
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== noteId || n.frozen) return n
            const recipients = (n.recipients ?? []).map((rc) => {
              if (actorKey(rc.ref) !== recipientKey || rc.status === 'closed') return rc
              return {
                ...rc,
                status: 'accepted' as NoteStatus,
                receipt,
                thread: [
                  ...rc.thread,
                  { id: uid('nte'), at, by: rc.ref, type: 'system' as const, text: `Signed to accept — receipt ${receipt.serial}`, status: 'accepted' as NoteStatus, readBy: [actorKey(rc.ref)] },
                ],
              }
            })
            return { ...n, recipients, history: [...n.history, { at, by: n.from, action: 'signed' }] }
          }),
        }))
      },

      payNote: (noteId, recipientKey, method, reference, credMeta) => {
        const at = new Date().toISOString()
        const note = get().notifications.find((n) => n.id === noteId)
        const rc = note?.recipients?.find((r) => actorKey(r.ref) === recipientKey)
        const amount = note?.payment?.amountEGP
        let credId = ''
        if (note && rc && amount != null) {
          const cred: Credential = {
            id: uid('crd'),
            serial: credMeta.serial,
            credType: 'payment',
            issuer: note.from,
            holder: rc.ref,
            title: `Payment receipt — ${note.subject}`,
            claims: [
              { label: 'Amount', value: `EGP ${amount.toLocaleString()}` },
              { label: 'Method', value: method },
              { label: 'Reference', value: reference },
            ],
            issuedAt: credMeta.issuedAt,
            validity: { open: true },
            status: 'active',
            hash: credMeta.hash,
            signature: credMeta.signature,
            sourceKind: 'payment',
            sourceId: noteId,
          }
          credId = cred.id
          set((s) => ({ credentials: [cred, ...s.credentials] }))
        }
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (n.id !== noteId) return n
            const recipients = (n.recipients ?? []).map((r) => {
              if (actorKey(r.ref) !== recipientKey) return r
              return {
                ...r,
                status: 'closed' as NoteStatus,
                payment: { status: 'paid' as const, method, paidAt: at, reference, receiptCredentialId: credId || undefined },
                thread: [
                  ...r.thread,
                  { id: uid('nte'), at, by: r.ref, type: 'system' as const, text: `Paid EGP ${amount?.toLocaleString()} via ${method} — ref ${reference}`, status: 'closed' as NoteStatus, readBy: [actorKey(r.ref)] },
                ],
              }
            })
            return { ...n, recipients }
          }),
        }))
      },

      shareDelegations: (to, selections) => {
        const state = get()
        if (state.active?.kind !== 'virtual' || !state.normalId || !state.can('tool.delegationDisplay') || !vacancyAuthorIsActive(state, state.active.virtualId)) return 0
        const from = state.stamp(state.active)
        const role = state.virtual(state.active.virtualId)!
        const directory = new Set(directoryActors(state, from).map(actorKey))
        const recipients = dedupeRefs(to).filter(ref => directory.has(actorKey(ref)))
        const grants = shareableDelegations(state, role.id, state.normalId)
        const records: DelegationShareRecord[] = []
        const sharedAt = new Date().toISOString()
        for (const recipient of recipients) for (const selection of selections) {
          const source = grants.find(grant => grant.key === selection.key)
          if (!source || !withinWindow(selection.validity, source.validity)) continue
          if (!selection.validity.open && selection.validity.to! < sharedAt.slice(0, 10)) continue
          const fingerprint = delegationFingerprint(source)
          if ([...state.delegationShares, ...records].some(record => actorKey(record.from) === actorKey(from) && record.sourceNormalId === state.normalId &&
            actorKey(record.to) === actorKey(recipient) && record.sourceKey === source.key && record.status === 'active' &&
            record.sourceFingerprint === fingerprint && JSON.stringify(record.validity) === JSON.stringify(selection.validity))) continue
          const senderInfo = accountSnapshot(state, from)
          const recipientInfo = accountSnapshot(state, recipient)
          records.push({ id: uid('dshare'), from, to: recipient, sourceVirtualId: role.id, sourceNormalId: state.normalId,
            sourceKey: source.key, sourceDelegationId: source.delegationId, sourceSubject: source.subject, sharedAt,
            validity: selection.validity, snapshot: { subject: source.subject, limitText: source.limitText, limitAmount: source.limitAmount,
              authorizationsRequired: source.authorizationsRequired, validity: selection.validity,
              organization: state.entity(role.entityId)?.commercialName ?? '', userName: state.currentNormal()?.fullName ?? '',
              accountAddress: senderInfo.address, recipientName: recipientInfo.name, recipientAddress: recipientInfo.address },
            sourceFingerprint: fingerprint, status: 'active', history: [] })
        }
        if (!records.length) return 0
        set(s => ({ delegationShares: [...records, ...s.delegationShares] }))
        for (const record of records) get().sendSystemMessage(record.from, [record.to], L2('Delegation shared', 'تمت مشاركة التفويض'),
          L2('Details of the authority held by this account. Automated no-reply notice.', 'بيانات الصلاحية الممنوحة لهذا الحساب. إشعار آلي بلا رد.') + '\n\n' + delegationShareBody(record.snapshot, useI18n.getState().lang === 'ar'))
        return records.length
      },
      refreshDelegationShares: () => {
        const state = get()
        const changed: DelegationShareRecord[] = []
        const at = new Date().toISOString()
        const records = state.delegationShares.map(record => {
          const grants = shareableDelegations(state, record.sourceVirtualId, record.sourceNormalId)
          const source = grants.find(grant => grant.key === record.sourceKey) ?? grants.find(grant => record.sourceDelegationId ? grant.delegationId === record.sourceDelegationId : grant.subject === record.sourceSubject)
          const fingerprint = delegationFingerprint(source)
          if (record.sourceFingerprint === fingerprint) return record
          const next: DelegationShareRecord = { ...record, sourceFingerprint: fingerprint,
            sourceKey: source?.key ?? record.sourceKey, sourceSubject: source?.subject ?? record.sourceSubject,
            status: source ? 'active' : 'unavailable',
            snapshot: source ? { ...record.snapshot, subject: source.subject, limitText: source.limitText, limitAmount: source.limitAmount,
              authorizationsRequired: source.authorizationsRequired, validity: intersectWindows(record.validity, source.validity) } : record.snapshot,
            history: [...record.history, { at, reason: source ? L2('Authority details changed', 'تغيّرت بيانات الصلاحية') : L2('Authority removed or account no longer active', 'أُلغي التفويض أو لم يعد الحساب نشطًا') }] }
          changed.push(next)
          return next
        })
        if (!changed.length) return
        set({ delegationShares: records })
        // One notice for each recipient/source, even if that authority was previously shared twice.
        const sent = new Set<string>()
        for (const record of changed) {
          const key = actorKey(record.to) + ':' + record.sourceVirtualId + ':' + record.sourceNormalId + ':' + record.sourceKey
          if (sent.has(key)) continue
          sent.add(key)
          get().sendSystemMessage(record.from, [record.to], record.status === 'active' ? L2('Delegation updated', 'تم تحديث التفويض') : L2('Delegation no longer valid', 'لم يعد التفويض ساريًا'),
            record.history.at(-1)!.reason + '.\n' + L2('This is an automated no-reply notice.', 'هذا إشعار آلي بلا رد.') + '\n\n' + delegationShareBody(record.snapshot, useI18n.getState().lang === 'ar'))
        }
      },
      grantTawkeel: (t) => {
        const state = get()
        if (!state.active || !state.normalId || !t.subject.trim() || actorKey(state.active) !== actorKey(t.grantor) || !state.can('tool.tawkeel') || !validWindow(t.validity) ||
          (state.active.kind === 'virtual' && !vacancyAuthorIsActive(state, state.active.virtualId)) ||
          !directoryActors(state, state.active).some(ref => actorKey(ref) === actorKey(t.grantee)) || state.tawkeels.some(existing => existing.id === t.id)) return ''
        set((s) => ({ tawkeels: [{ ...t, origin: 'grant' }, ...s.tawkeels] }))
        get().sendSystemMessage(t.grantor, [t.grantee], L2('Tawkeel Granted', 'تم منح التوكيل'),
          L2('A digital tawkeel has been granted to you. Automated no-reply notice.', 'تم منحك توكيلًا رقميًا. إشعار آلي بلا رد.') + '\n\n' + tawkeelDetailsBody(t, useI18n.getState().lang === 'ar'))
        return t.id
      },
      revokeTawkeel: (id, reason) => {
        const at = new Date().toISOString()
        const t = get().tawkeels.find((x) => x.id === id)
        if (!t || t.origin === 'delegation-share' || t.status !== 'active' || !get().active || actorKey(get().active!) !== actorKey(t.grantor)) return
        set((s) => ({
          tawkeels: s.tawkeels.map((x) =>
            x.id === id ? { ...x, status: 'revoked', revokedAt: at, audit: [...x.audit, { at, by: x.grantor, action: 'revoked', note: reason }] } : x,
          ),
          credentials: t?.credentialId
            ? s.credentials.map((c) => (c.id === t.credentialId ? { ...c, status: 'revoked', revokedAt: at, revokedReason: reason } : c))
            : s.credentials,
        }))
        for (const recipient of dedupeRefs([t.grantee, ...(t.shownTo ?? [])])) get().sendSystemMessage(t.grantor, [recipient], L2('Tawkeel Revoked', 'تم إلغاء التوكيل'),
          L2('This tawkeel is no longer valid. Automated no-reply notice.', 'لم يعد هذا التوكيل ساريًا. إشعار آلي بلا رد.') + '\n\n' + tawkeelDetailsBody(t, useI18n.getState().lang === 'ar'))
      },
      exerciseTawkeel: (id) => {
        const at = new Date().toISOString()
        set((s) => ({
          tawkeels: s.tawkeels.map((x) => (x.id === id ? { ...x, audit: [...x.audit, { at, by: x.grantee, action: 'exercised' }] } : x)),
        }))
      },
      showTawkeel: (id, to) => {
        const at = new Date().toISOString()
        const state = get()
        const tk = state.tawkeels.find(t => t.id === id && t.origin !== 'delegation-share' && t.status === 'active')
        if (!tk || !state.active || actorKey(state.active) !== actorKey(tk.grantee)) return
        const directory = new Set(directoryActors(state, state.active).map(actorKey))
        const allowed = dedupeRefs(to).filter(ref => directory.has(actorKey(ref)) && actorKey(ref) !== actorKey(tk.grantor))
        const added = allowed.filter(ref => !(tk.shownTo ?? []).some(existing => actorKey(existing) === actorKey(ref)))
        if (!added.length) return
        set((s) => ({
          tawkeels: s.tawkeels.map((x) => {
            if (x.id !== id) return x
            const seen = new Set((x.shownTo ?? []).map(actorKey))
            const added = allowed.filter((r) => !seen.has(actorKey(r)))
            if (added.length === 0) return x
            return {
              ...x,
              shownTo: [...(x.shownTo ?? []), ...added],
              audit: [...x.audit, { at, by: x.grantee, action: 'shown', note: `${added.length}` }],
            }
          }),
        }))
        for (const recipient of added) get().sendSystemMessage(state.active, [recipient], L2('Delegation Share', 'مشاركة التفويض'),
          L2('A digital tawkeel granted to me has been shared with you. Automated no-reply notice.', 'تمت مشاركة توكيل رقمي مُنح لي معك. إشعار آلي بلا رد.') + '\n\n' +
          tawkeelDetailsBody(tk, useI18n.getState().lang === 'ar') + '\n' + L2('Originally granted by: ', 'الجهة المانحة الأصلية: ') + accountSnapshot(state, tk.grantor).name)
      },
      updateTawkeel: (id, patch) =>
        set((s) => ({ tawkeels: s.tawkeels.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

      verifyEntity: (id, authority) =>
        set((s) => ({
          entities: s.entities.map((e) =>
            e.id === id ? { ...e, status: 'active', verification: { status: 'verified', authority, verifiedAt: new Date().toISOString() } } : e,
          ),
        })),

      shortlistApplicant: (vacancyId, normalId) =>
        set((s) => ({
          vacancies: s.vacancies.map((v) =>
            v.id === vacancyId ? { ...v, shortlisted: v.shortlisted?.includes(normalId) ? v.shortlisted : [...(v.shortlisted ?? []), normalId] } : v,
          ),
        })),
      closeVacancy: (id) =>
        set((s) => ({ vacancies: s.vacancies.map((v) => (v.id === id ? { ...v, status: 'closed' } : v)) })),
      hireApplicant: (vacancyId, normalId, result) =>
        set((s) => ({
          vacancies: s.vacancies.map((v) =>
            v.id === vacancyId
              ? { ...v, hires: [...(v.hires ?? []), { normalId, virtualId: result.virtualId, credentialId: result.credentialId, hiredAt: new Date().toISOString() }] }
              : v,
          ),
        })),

      // Full wipe → blank slate: no accounts, organizations, or communications.
      // The app returns to onboarding so everything is created from scratch.
      reset: () =>
        set({
          normals: [],
          communicationAreas: [],
          entities: [],
          structures: [],
          profiles: [],
          delegations: [],
          positions: [],
          virtuals: [],
          groups: [],
          posts: [],
          messages: [],
          labels: [],
          drafts: [],
          notifications: [],
          vacancies: [],
          contactRequests: [],
          linkRequests: [],
          credentials: [],
          tawkeels: [],
          delegationShares: [],
          idgatePasses: [],
          follows: [],
          followHistory: [],
          storedNotes: [],
          normalId: null,
          active: null,
          onboarded: false,
          presenceByNormal: {},
          inboxScopeByNormal: {},
          newsFeedByNormal: {},
          quickAccessByNormal: {},
        }),
    }),
    {
      name: 'idgate.app',
      version: 12,
      // v2: notifications gained per-recipient status + private threads.
      // v3: added communicationAreas; groups gained positionNames[] (from single positionName).
      // v4: structure node codes are strings (hierarchical); coerce any legacy numeric codes.
      // v5: virtual entities gained per-person links[]; synthesize from linkedNormalId.
      migrate: (persisted: any, from: number) => {
        if (persisted && from < 2 && Array.isArray(persisted.notifications)) {
          const valid = ['pending', 'accepted', 'rejected', 'clarify', 'closed']
          const norm = (s: any): NoteStatus =>
            s === 'completed' ? 'closed' : valid.includes(s) ? s : 'pending'
          persisted.notifications = persisted.notifications.map((n: any) => {
            if (n.recipients) return { ...n, status: norm(n.status) }
            const recipients = (n.to ?? []).map((ref: any) => ({
              ref,
              status: norm(n.status),
              thread: [],
            }))
            return { ...n, status: norm(n.status), recipients, frozen: n.frozen ?? false }
          })
        }
        if (persisted && from < 3) {
          if (!Array.isArray(persisted.communicationAreas)) persisted.communicationAreas = []
          if (Array.isArray(persisted.groups)) {
            persisted.groups = persisted.groups.map((g: any) =>
              g.positionNames ? g : { ...g, positionNames: g.positionName ? [g.positionName] : [] },
            )
          }
        }
        if (persisted && from < 4 && Array.isArray(persisted.structures)) {
          persisted.structures = persisted.structures.map((n: any) =>
            typeof n.code === 'number' ? { ...n, code: String(n.code) } : n,
          )
        }
        if (persisted && from < 5 && Array.isArray(persisted.virtuals)) {
          persisted.virtuals = persisted.virtuals.map((v: any) =>
            v.links
              ? v
              : { ...v, links: v.linkedNormalId ? [{ normalId: v.linkedNormalId, status: 'active', connectedAt: v.connectedAt }] : [] },
          )
        }
        if (persisted && from < 6) {
          if (!Array.isArray(persisted.labels)) persisted.labels = []
          if (!Array.isArray(persisted.drafts)) persisted.drafts = []
          if (Array.isArray(persisted.posts)) {
            persisted.posts = persisted.posts.map((p: any) => {
              if (p.reactionsBy) return p
              const reactionsBy: Record<string, string> = {}
              for (const k of p.reactedBy ?? []) reactionsBy[k] = 'up'
              return {
                ...p,
                reactionsBy,
                comments: (p.comments ?? []).map((c: any) => (c.reactionsBy ? c : { ...c, reactionsBy: {} })),
              }
            })
          }
        }
        if (persisted && from < 7 && Array.isArray(persisted.normals)) {
          persisted.normals = persisted.normals.map((n: any) => (n.middleName != null ? n : { ...n, middleName: '' }))
        }
        // v8 (Strategy edition): credentials & tawkeels collections; vacancy status fields.
        if (persisted && from < 8) {
          if (!Array.isArray(persisted.credentials)) persisted.credentials = []
          if (!Array.isArray(persisted.tawkeels)) persisted.tawkeels = []
          if (Array.isArray(persisted.vacancies)) {
            persisted.vacancies = persisted.vacancies.map((v: any) => ({ status: 'open', shortlisted: [], hires: [], ...v }))
          }
        }
        // v9 (Strategy edition): per-person business-news service feed preference.
        if (persisted && from < 9) {
          if (typeof persisted.newsFeedByNormal !== 'object' || persisted.newsFeedByNormal === null) {
            persisted.newsFeedByNormal = {}
          }
        }
        // v10 (Concept Note 5/17): search names, new internal-code format, follows.
        if (persisted && from < 10) normalizeData(persisted)
        // v11: Other Note is actionable; historical assessment deadline closures are Not Respond.
        if (persisted && from < 11) normalizeData(persisted)
        // v12: informational Delegation Share records no longer count as grants.
        if (persisted && from < 12) normalizeData(persisted)
        return persisted
      },
      // Persist everything; strip attachment preview blobs (dataUrl) before writing so
      // large files don't blow the localStorage quota — metadata (name/size/type) is kept.
      partialize: (state) => ({
        ...state,
        normals: state.normals.map((n) => {
          let out = n
          if (n.photo) out = { ...out, photo: undefined }
          // Keep a small CV preview (so it survives reload and can be opened);
          // strip only large ones to protect the localStorage quota.
          if (out.career?.cv?.dataUrl && (out.career.cv.size ?? 0) > 2_000_000)
            out = { ...out, career: { ...out.career, cv: (({ dataUrl: _d, ...meta }) => meta)(out.career.cv) } }
          return out
        }),
        posts: state.posts.map((p) => (p.image || p.sharedFrom?.image ? { ...p, image: undefined, sharedFrom: p.sharedFrom && { ...p.sharedFrom, image: undefined } } : p)),
        drafts: state.drafts.map((d) =>
          d.attachments ? { ...d, attachments: d.attachments.map(({ dataUrl: _drop, ...meta }) => meta) } : d,
        ),
        messages: state.messages.map((m) =>
          m.attachments
            ? { ...m, attachments: m.attachments.map(({ dataUrl: _drop, ...meta }) => meta) }
            : m,
        ),
        notifications: state.notifications.map((n) => ({
          ...n,
          attachments: n.attachments?.map(({ dataUrl: _d, ...meta }) => meta),
          recipients: n.recipients?.map((rc) => ({
            ...rc,
            thread: rc.thread.map((e) =>
              e.attachments
                ? { ...e, attachments: e.attachments.map(({ dataUrl: _d2, ...meta }) => meta) }
                : e,
            ),
          })),
        })),
        // Strip credential holder photos (in-session blobs) before persisting.
        credentials: state.credentials.map((c) => (c.photo ? { ...c, photo: undefined } : c)),
      }),
    },
  ),
)
