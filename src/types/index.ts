/**
 * IDGate domain model.
 *
 * The concept rests on THREE dimensions of "personality":
 *  1. NormalCharacter  — a natural person. Permanent, free personal account.
 *  2. LegalEntity      — a corporate/institutional account (company, ministry, university, club, bank...).
 *  3. VirtualCharacter — a "Position" acquired by a natural person FROM a legal entity.
 *                        Inactive until LINKED to a natural person (its "host").
 *
 * A NormalCharacter acts THROUGH an Account: either its personal account, or any
 * active VirtualCharacter it hosts. Only a natural person can use features/communicate.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Enumerations (mirrors the workbook drop-lists)
// ─────────────────────────────────────────────────────────────────────────────

export type OrgLevel = 'Holding' | 'Individual' | 'Branch'

/** Org. Type — 2nd part of the virtual-character address (…@Domain.<OrgType>.<Legal>) */
export type OrgType =
  | 'Com' // Company
  | 'Uni' // University
  | 'Sch' // School
  | 'REs' // Residential
  | 'Clb' // Club
  | 'Fac' // Faculty
  | 'Bank'
  | 'Fin' // Financial
  | 'Shp' // Shop
  | 'Gov' // Governmental

/** Legal Entity type — 3rd part of the address */
export type LegalEntityType =
  | 'LLC'
  | 'JSC'
  | 'OPC'
  | 'SPS'
  | 'GPS'
  | 'PLS'
  | 'BFC'
  | 'FCBO'
  | 'REO'
  | 'NON'

export type Industry =
  | 'Manufacturing'
  | 'Education'
  | 'Energy'
  | 'IT'
  | 'Sports'
  | 'Governmental'
  | 'Finance'

export type Country = 'Egypt' | 'USA' | 'France' | 'Germany' | 'India'
export type Language = 'Arabic' | 'English' | 'French' | 'German' | 'Hindi'
export type PrivacyLevel = 'public' | 'contacts' | 'closed'

/** The four communication structures every legal entity builds. Default root codes per workbook. */
export type StructureKind = 'corporate' | 'relation' | 'organization' | 'geographical'

/** A named Communication Area. Organizations sharing one can communicate with each other. */
export interface CommunicationArea {
  id: string
  name: string
  /** Immutable generated identifier; older records have a deterministic read fallback. */
  internalCode?: string
  /** The person who created this area (scopes who can see it). */
  createdByNormalId?: string
}

export const STRUCTURE_ROOT_CODE: Record<StructureKind, number> = {
  corporate: 10,
  relation: 20,
  organization: 30,
  geographical: 40,
}

// ─────────────────────────────────────────────────────────────────────────────
// Transactions & permissions (the app "features")
// ─────────────────────────────────────────────────────────────────────────────

/** App areas — the five bottom tabs. */
export type AppArea = 'home' | 'messages' | 'notification' | 'tools' | 'settings'

/** Every actionable feature in the app. Profiles grant permission levels per transaction. */
export type TransactionKey =
  // Home
  | 'post.send'
  | 'post.react'
  | 'post.comment'
  | 'post.forward'
  | 'post.save'
  | 'post.follow'
  // Messages
  | 'msg.send'
  | 'msg.reply'
  | 'msg.replyAll'
  | 'msg.forward'
  | 'msg.delete'
  | 'msg.save'
  | 'msg.move'
  | 'msg.schedule'
  | 'settings.communicationArea'
  | 'settings.registerOrganization'
  | 'settings.news'
  | 'settings.unifiedInbox'
  | 'admin.organization.display'
  | 'admin.marketingServices.edit'
  | 'admin.structure.create'
  | 'admin.structure.display'
  | 'admin.structure.edit'
  | 'admin.profile.create'
  | 'admin.profile.display'
  | 'admin.profile.edit'
  | 'admin.position.create'
  | 'admin.position.display'
  | 'admin.position.edit'
  | 'admin.virtual.display'
  | 'admin.virtual.edit'
  | 'admin.virtual.block'
  | 'admin.account.unlink'
  | 'admin.account.block'
  | 'admin.account.delegation.edit'
  | 'admin.account.delegation.delete'
  | 'admin.delegation.create'
  | 'admin.delegation.edit'
  | 'admin.group.display'
  | 'admin.group.edit'
  | 'admin.group.delete'
  | `tool.${'valuation' | 'voting' | 'election'}.${EvalType}`
  // Notification tools (require accept/reject/clarify/complete/close)
  | 'note.task'
  | 'note.calendar'
  | 'note.offer'
  | 'note.voting'
  | 'note.event'
  | 'note.training'
  | 'note.tender'
  | 'note.other'
  // Tools
  | 'tool.idgateCode'
  | 'tool.idgatePass'
  | 'tool.idgateNote'
  | 'tool.complaint'
  | 'tool.meeting'
  | 'tool.conference'
  | 'tool.contactRequest'
  | 'tool.delegationDisplay'
  | 'tool.linkRequest'
  | 'tool.createVacancy'
  | 'tool.displayVacancy'
  | 'tool.talentAcquisition'
  | 'tool.advertising'
  | 'tool.publishing'
  | 'tool.valuation'
  | 'tool.voting'
  | 'tool.announcement'
  | 'tool.election'
  | 'tool.location'
  | 'tool.camera'
  | 'tool.videos'
  | 'tool.calculator'
  | 'tool.converter'
  // Strategy edition — credentials, trust & delegation
  | 'tool.wallet'
  | 'tool.issueCredential'
  | 'tool.verifyCredential'
  | 'tool.tawkeel'
  | 'tool.requestToPay'
  // Master-data admin transactions (used by profiles)
  | 'admin.createVirtualAccount'
  | 'admin.changeVirtualAccount'
  | 'admin.deleteVirtualAccount'
  | 'admin.createLinkRequest'
  | 'admin.acceptLinkRequest'
  | 'admin.createGroupNormal'
  | 'admin.createGroupVirtual'

/** Permission levels a profile may grant per transaction. */
export interface PermissionSet {
  create: boolean
  change: boolean
  display: boolean
  delete: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Master data — Natural person
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Assurance tier earned by a personal account through identity proofing:
 *   basic     — contact channels (mobile/email) verified only
 *   verified  — + national-ID document + face/liveness + registry match
 *   authority — + cleared to act as an entity Admin / Managing Director
 */
export type VerificationLevel = 'basic' | 'verified' | 'authority'

export interface VerificationInfo {
  level: VerificationLevel
  contact?: boolean
  document?: boolean
  liveness?: boolean
  registry?: boolean
  verifiedAt?: string
  /** How the proofing was obtained (Strategy edition): manual KYC, or imported from a national rail. */
  source?: 'kyc' | 'egypass' | 'valify'
}

export interface NormalCharacter {
  id: string
  firstName: string
  /** Middle name — mandatory at creation. */
  middleName: string
  surname: string
  /** Mandatory public search name — how this person appears in posts and is found by "Follow" search. */
  searchName?: string
  fullName: string
  gender: 'Male' | 'Female'
  dateOfBirth?: string
  nationalities: Country[]
  residenceCountry: Country
  city: string
  address1?: string
  nationalId?: string
  /** System-generated internal code: `First.Surname@IDGate.<dial><12-digit per-nationality sequence>`.
   *  Doubles as the personal account's message address. */
  internalCode?: string
  /** "Follow Me" preference — when on, others can find this person by search name and follow their posts. */
  followMe?: boolean
  passports?: string[]
  drivingLicense?: string
  /** Identity-proofing outcome for this personal account (KYC). */
  verification?: VerificationInfo
  motherTongue: Language
  /** Fluency level of the mother tongue. */
  motherTongueLevel?: 'Basic' | 'Average' | 'Fluent'
  languages?: { language: Language; level: 'Basic' | 'Average' | 'Fluent' }[]
  contacts: {
    mobile: string
    landline?: string
    email?: string
    linkedIn?: string
    facebook?: string
    whatsApp?: string
  }
  education?: { school?: string; university?: string; postgraduate?: string; phd?: string }
  career?: {
    title?: string
    profession?: string
    field?: string
    industry?: string
    history?: string
    cv?: AttachmentMeta
    /** Specialties & skills (optional). */
    specialtiesSkills?: string
    /** Project experience (optional). */
    projectExperience?: string
    /** Training and certifications (optional). */
    trainingCertifications?: string
    /** Target job (optional). */
    targetJob?: string
  }
  vacancyNotification?: boolean
  privacy: {
    personalInfo: PrivacyLevel
    contactsInfo: PrivacyLevel
    education: PrivacyLevel
    career: PrivacyLevel
    /** Visibility of the person's language proficiencies. */
    languages?: PrivacyLevel
  }
  avatarColor: string // deterministic avatar tint
  /** Optional profile photo (in-session dataUrl; stripped before persist). Added at creation (optional). */
  photo?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Master data — Legal entity (Corporate)
// ─────────────────────────────────────────────────────────────────────────────

export type EntityStatus = 'draft' | 'pending' | 'active' | 'rejected'

export interface LegalEntity {
  id: string
  communicationCode: string // Communication Area root (e.g. AABBCC123456789)
  /** Shared Communication Area — organizations in the same area can communicate. */
  communicationAreaId?: string
  entityCode: string
  formalName: string
  commercialName: string
  searchName: string
  orgLevel: OrgLevel
  orgType: OrgType
  legalEntityType: LegalEntityType
  mainIndustry: Industry
  subsidiaryIndustry?: string[]
  countryOfRegistration: Country
  cityOfRegistration?: string
  headquarterAddress?: string
  operationCountry?: Country
  /** Domain used in the virtual-character address (…@<domain>.OrgType.Legal). */
  domain: string
  status: EntityStatus
  dateOfOperation?: string
  /** Formal docs presented to the "investment authority" (the app). */
  documents: { commercialRegistration?: boolean; taxCard?: boolean; vatCertificate?: boolean }
  /** The Admin who opened the account (a natural person). */
  adminNormalId: string
  /** The responsible CEO/Managing Director natural person, auto-granted full authority on activation. */
  managingDirectorNormalId?: string
  /** Registry verification (Strategy edition) — simulated GAFI commercial-register / ETA tax check. */
  verification?: { status: 'unverified' | 'verified'; authority?: 'GAFI' | 'ETA'; verifiedAt?: string }
  /** Organization opt-in for advertising/publication services; missing means inactive. */
  marketingServices?: boolean
  logoColor: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Communication structures
// ─────────────────────────────────────────────────────────────────────────────

export interface StructureNode {
  id: string
  entityId: string
  kind: StructureKind
  code: string
  name: string
  level: number // 0 = root, 1 = level1, ...
  parentId: string | null
}

// ─────────────────────────────────────────────────────────────────────────────
// Authorization
// ─────────────────────────────────────────────────────────────────────────────

export interface Profile {
  id: string
  entityId: string
  name: string
  /** Sparse map: only transactions with any granted level are listed. */
  permissions: Partial<Record<TransactionKey, PermissionSet>>
}

export interface DelegationItem {
  id: string
  entityId: string
  subject: string
  limit: string
  /** Numeric limit amount — the "Max. amount per subject". */
  limitAmount?: number
  /** Number of authorizations required to exercise this delegation. */
  authorizationsRequired?: number
  /** Whether the grantee may further delegate this to others. */
  delegateOthers?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Positions & Virtual characters
// ─────────────────────────────────────────────────────────────────────────────

export interface Position {
  id: string
  entityId: string
  name: string // e.g. "CEO", "طالب بكالوريوس"
  description?: string
}

/** A validity window applied to a link or a granted delegation. */
export interface Validity {
  open: boolean
  from?: string
  to?: string
}

/** One person linked to a virtual entity, with their own status, window and optional delegation. */
export interface VirtualLink {
  normalId: string
  /** Node assignment for this linked account. Omitted preserves the legacy entity assignment; {} explicitly clears it. */
  structure?: Partial<Record<StructureKind, string>>
  /** Optional renamed V.Code 1–10 fields, kept with this account's master data. */
  vCodes?: import('./linkAccountData').VirtualAccountCode[]
  status: 'waiting' | 'active' | 'rejected' | 'unlinked' | 'blocked'
  connectedAt?: string
  disconnectedAt?: string
  validity?: Validity
  /** @deprecated single grant — read via `delegations`. Kept for back-compat. */
  delegation?: VirtualDelegationGrant
  /** Delegations granted to this person on this entity, each with its own validity window. */
  delegations?: VirtualDelegationGrant[]
  /** Expired grants retained for audit and reversible release recovery. Never active authority. */
  expiredDelegations?: { grant: VirtualDelegationGrant; expiredAt: string }[]
}

export interface VirtualDelegationGrant {
  delegationId?: string
  subject: string
  limit?: string
  limitAmount?: number
  authorizationsRequired?: number
  validity?: Validity
}

/** Informational proof of authority shared with a Directory account; never a new grant. */
export interface DelegationShareRecord {
  id: string
  from: ActorRef
  to: ActorRef
  sourceVirtualId: string
  sourceNormalId: string
  sourceKey: string
  sourceDelegationId?: string
  sourceSubject: string
  sharedAt: string
  validity: Validity
  snapshot: {
    subject: string
    limitText?: string
    limitAmount?: number
    authorizationsRequired?: number
    validity: Validity
    organization: string
    userName: string
    accountAddress: string
    recipientName: string
    recipientAddress: string
  }
  status: 'active' | 'unavailable'
  sourceFingerprint: string
  legacyTawkeelId?: string
  history: { at: string; reason: string }[]
}

/**
 * A Virtual Character = a Position instance placed within the four structures,
 * granted a profile & delegation, optionally LINKED to natural persons (hosts).
 */
export type EntityClass = 'org-admin' | 'com-admin' | 'business-admin' | 'hr-admin' | 'advance' | 'core' | 'regular'
  | 'vendor' | 'admin-vendor' | 'customer' | 'admin-customer' | 'gov-auth' | 'admin-gov-auth' | 'other-relation' | 'admin-other-relation'

export interface VirtualCharacter {
  id: string
  entityId: string
  positionId: string
  positionName: string
  /** Classification only: profiles continue to determine authority. Missing means Regular. */
  entityClass?: EntityClass
  // one node id chosen from each structure
  structure: {
    corporate?: string
    relation?: string
    organization?: string
    geographical?: string
  }
  positionCode?: string
  additionalCodes?: string[]
  profileIds: string[]
  delegationSubjects: string[]
  delegationLimits: string[]
  delegationDisplay: boolean
  delegateOthers: boolean
  duration: { open: boolean; from?: string; to?: string }
  displayHistory: boolean
  location: PrivacyLevel
  /** Per-person links (multi-host). The `linkedNormalId`/`status` below mirror the first ACTIVE link for legacy consumers. */
  links?: VirtualLink[]
  /** Linked natural person id, or null when unlinked/inactive. (Mirror of the primary active link.) */
  linkedNormalId: string | null
  status: 'unlinked' | 'active' | 'blocked'
  createdAt: string
  /** When the current host was linked (set by linkVirtual). */
  connectedAt?: string
  /** When the last host was unlinked (set by unlinkVirtual). */
  disconnectedAt?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Groups (built from structures / positions / individuals)
// ─────────────────────────────────────────────────────────────────────────────

export interface Group {
  id: string
  /** Owning entity (for entity/criteria-based groups); omitted for personal directory groups. */
  entityId?: string
  /** Owning virtual account (entity groups) — omitted for personal groups. */
  ownerVirtualId?: string
  /** Owning natural person (personal directory groups). */
  ownerNormalId?: string
  name: string
  // selection criteria — any combination
  /** Position criteria (entity groups). A virtual matches if its position is any of these. */
  positionNames?: string[]
  /** @deprecated legacy single-position field, migrated into positionNames. */
  positionName?: string
  corporateNodeId?: string
  relationNodeId?: string
  organizationNodeId?: string
  geographicalNodeId?: string
  explicitMemberIds?: string[] // individual virtual-character ids
  explicitNormalIds?: string[] // individual natural-person ids
  memberGroupIds?: string[] // other groups included as members (resolved recursively)
}

// ─────────────────────────────────────────────────────────────────────────────
// Communication artefacts
// ─────────────────────────────────────────────────────────────────────────────

/** The identity that authored/received something: a personal account OR a virtual character. */
export type ActorRef =
  | { kind: 'normal'; normalId: string }
  /** `hostNormalId` (optional) records WHICH linked person acted for a shared
   *  virtual entity, so its address renders with that person's name. It never
   *  affects identity: `actorKey` is always `v:<virtualId>`. */
  | { kind: 'virtual'; virtualId: string; hostNormalId?: string }

/** The reaction set offered on posts and replies: thumbs-up/down + happy/sad faces. */
export type ReactionKind = 'up' | 'down' | 'happy' | 'sad'

export const REACTION_EMOJI: Record<ReactionKind, string> = {
  up: '👍',
  down: '👎',
  happy: '😊',
  sad: '😢',
}

export const REACTION_ORDER: ReactionKind[] = ['up', 'down', 'happy', 'sad']

/** A reply/comment on a post — now independently reactable. */
export interface PostComment {
  id: string
  author: ActorRef
  body: string
  createdAt: string
  /** actorKey → reaction kind. */
  reactionsBy: Record<string, ReactionKind>
  /** Reply-to-comment: the parent comment id (one level of nesting). */
  parentId?: string
}

/** A shared external article attached to a post (e.g. from the business-news feed).
 *  Rendered as a tidy link-preview card — never a raw URL in the body. */
export interface PostLink {
  url: string
  title: string
  source: string
  /** Publisher logo / thumbnail (remote URL). */
  image?: string
  /** Display domain, e.g. "ahram.org.eg". */
  domain?: string
}

export interface Post {
  id: string
  author: ActorRef
  body: string
  /** Concept16: targeted campaign metadata; durable media is kept outside shared state. */
  advertising?: import('./advertising.js').AdvertisingPost
  /** Optional attached image (in-session dataUrl; stripped before persist like attachments). */
  image?: string
  /** Optional shared article (link-preview card). */
  link?: PostLink
  createdAt: string
  category: 'friend' | 'news' | 'report' | 'event' | 'advertising' | 'data'
  /** actorKey → reaction kind (👍👎😊😢). The source of truth for reaction counts. */
  reactionsBy: Record<string, ReactionKind>
  comments: PostComment[]
  savedBy: string[]
  /** Directory-scoped audience (actorKeys). Absent = the author's network
   *  (author, directory connections, followers — see `postReaches`). */
  audience?: string[]
  /** "Share now" re-post: the original post being shared (rendered as an embedded card). */
  /** The original post embedded in a share. `removed` = its creator deleted it (content cleared). */
  sharedFrom?: { postId: string; author: ActorRef; body: string; image?: string; link?: PostLink; createdAt: string; removed?: boolean }
  /** @deprecated legacy single-heart counter — migrated into `reactionsBy`. */
  reactions?: number
  /** @deprecated legacy heart reactors — migrated into `reactionsBy`. */
  reactedBy?: string[]
}

/** A file attached to a message. `dataUrl` is an in-session preview blob only — it
 *  is stripped before persisting (see the store's `partialize`), so metadata
 *  survives a reload but the blob does not. */
export interface AttachmentMeta {
  id: string
  name: string
  size: number
  type: string
  dataUrl?: string
}

export interface Message {
  announcementType?: 'statement' | 'declaration'
  id: string
  from: ActorRef
  to: ActorRef[]
  cc?: ActorRef[]
  bcc?: ActorRef[]
  subject: string
  body: string
  createdAt: string
  threadId: string
  readBy: string[]
  savedBy: string[]
  /** actorKeys who flagged this message with a star (per-account importance flag). */
  starredBy?: string[]
  /** Label ids this message has been filed under (via the "Move" action). */
  labelIds?: string[]
  attachments?: AttachmentMeta[]
  /** actorKeys who soft-deleted (hid) this message from their own view. */
  deletedBy?: string[]
  /** System-generated (auto-sent, non-editable) — e.g. delegation-share or admin hand-over notices. */
  system?: boolean
  /** Linked IDGate Pass; QR details are durable records rather than attachment blobs. */
  idgatePassId?: string
  /** Scheduled send: ISO time the message is delivered. While in the future the
   *  message is NOT delivered (only the sender sees it, in "Scheduled"). */
  scheduledAt?: string
  /** actorKeys who permanently purged this message from their Trash. */
  purgedBy?: string[]
}

/**
 * A user-defined Message label — can nest (parentId) to build multi-level
 * classifications. Owned by a natural person (shared across their accounts).
 */
export interface Label {
  id: string
  ownerNormalId: string
  name: string
  /** Parent label id for nesting; null/undefined = top level. */
  parentId?: string | null
  /** Optional tint (hex). */
  color?: string
}

/** A composed-but-unsent message, saved in the Drafts folder. */
export interface Draft {
  id: string
  /** The identity composing the draft. */
  owner: ActorRef
  to: ActorRef[]
  cc?: ActorRef[]
  bcc?: ActorRef[]
  subject: string
  body: string
  attachments?: AttachmentMeta[]
  /** Thread being replied to, if any. */
  threadId?: string
  updatedAt: string
}

export type NoteKind =
  | 'task'
  | 'calendar'
  | 'offer'
  | 'voting'
  | 'event'
  | 'training'
  | 'tender'
  | 'complaint'
  | 'idgate'
  | 'meeting'
  | 'conference'
  | 'valuation'
  | 'election'
  | 'other'

export type NoteStatus = 'pending' | 'accepted' | 'rejected' | 'clarify' | 'closed'

/**
 * Assessment "Type" options across valuation / voting / election. The first five
 * are legacy values kept for backward-compatibility with already-persisted notes;
 * the rest extend the per-function lists (see ASSESSMENT_TYPE_OPTIONS in reference).
 */
export type EvalType =
  | 'subject'
  | 'event'
  | 'performance'
  | 'person'
  | 'organization'
  // valuation
  | 'project'
  | 'decision'
  | 'improvement'
  | 'others'
  // voting
  | 'statements'
  | 'reports'
  | 'items'
  | 'clauses'
  | 'articles'
  // election
  | 'persons'
  | 'groups'
  | 'committees'
  | 'list'
  | 'other'

/** Rating scale used by a Valuation note's recipient reaction (worst → best). */
export type RatingKey =
  | 'nill'
  | 'low'
  | 'belowAverage'
  | 'average'
  | 'aboveAverage'
  | 'good'
  | 'veryGood'
  | 'perfect'
  | 'excellent'
  | 'outstanding'

/** One entry in a note's PRIVATE sender↔recipient conversation. */
export interface NoteThreadEntry {
  id: string
  at: string
  by: ActorRef
  /** `status` = a reaction change; `message` = a reply/clarification; `system` = envelope edit/freeze. */
  type: 'message' | 'status' | 'system'
  text?: string
  status?: NoteStatus
  attachments?: AttachmentMeta[]
  /** actorKeys who have seen this entry (drives the unread dot). */
  readBy?: string[]
  /** System notices are informational and cannot themselves be replied to. */
  noReply?: boolean
}

/** One recipient of a note — their own reaction status and a private thread with the sender. */
export interface NoteRecipient {
  ref: ActorRef
  status: NoteStatus
  thread: NoteThreadEntry[]
  /** Closed automatically at an assessment deadline without a submitted result. */
  notResponded?: boolean
  /** Valuation result — the rating this recipient chose before closing. */
  rating?: RatingKey
  /** Voting/Election ballot: one 'agree'/'disagree' (or null = undecided) per note.ballot item. */
  ballotChoices?: ('agree' | 'disagree' | null)[]
  /** Election (Sections model): the option names this recipient picked, per section. */
  sectionChoices?: string[][]
  /** Tamper-evident receipt produced when this recipient signed to accept (Strategy edition). */
  receipt?: Receipt
  /** Request-to-pay state for this recipient (Strategy edition). */
  payment?: {
    status: 'unpaid' | 'paid'
    method?: PayMethod
    paidAt?: string
    reference?: string
    receiptCredentialId?: string
  }
}

export interface Notification {
  id: string
  kind: NoteKind
  /** IDGate Note subtype; follows the ordinary task-note lifecycle. */
  idgateType?: 'notification' | 'requirements' | 'complaint'
  from: ActorRef
  to: ActorRef[]
  subject: string
  body: string
  createdAt: string
  targetDate?: string
  /** Optional target time (HH:mm) and free-text venue. */
  targetTime?: string
  targetVenue?: string
  /** Assessment subtype for valuation/voting/election notes (the "Type" field). */
  evalType?: EvalType
  /** Voting/Election ballot: the subjects / persons / organizations being decided on. */
  ballot?: string[]
  /** Election (Sections model): each section limits how many of its options a
   *  recipient may pick (`max`), from a named `options` list. */
  sections?: { name?: string; max: number; options: string[] }[]
  /** Whether this note type expects an accept/reject/clarify/close reaction. */
  needsResponse: boolean
  /** Legacy aggregate status — superseded by per-recipient status in `recipients`. */
  status: NoteStatus
  /** Per-recipient reaction + private conversation (source of truth). */
  recipients?: NoteRecipient[]
  /** Files attached to the note itself (in-session blobs stripped on persist). */
  attachments?: AttachmentMeta[]
  /** Sender froze the note — no further reactions or messages by anyone. */
  frozen?: boolean
  /** Sender cancelled the note — terminal like closed; drops from sender Pending
   *  and recipient Duties, regardless of how recipients had reacted. */
  cancelled?: boolean
  /** Set once the deadline sweep has fired for this note (prevents repeat alerts). */
  deadlineNotified?: boolean
  /** Recipient must e-sign to accept, producing a tamper-evident receipt (Strategy edition). */
  requiresSignature?: boolean
  /** Request-to-pay: a payable amount attached to this note (Strategy edition). */
  payment?: { amountEGP: number }
  /** Voting tally when kind === 'voting'. */
  votes?: { accept: number; reject: number }
  /** actorKeys who have opened/read this notification (missing → unread). */
  readBy?: string[]
  history: { at: string; by: ActorRef; action: string }[]
}

// A job vacancy posted by a company (Tools → Create Vacancy).
export interface Vacancy {
  id: string
  entityId: string
  postedByVirtualId: string
  title: string
  positionName?: string
  location?: string
  industry?: Industry
  description: string
  createdAt: string
  applicants: string[] // normalIds
  /** Verified hiring loop (Strategy edition). */
  status?: 'open' | 'closed' | 'draft'
  shortlisted?: string[] // normalIds
  hires?: { normalId: string; virtualId?: string; credentialId?: string; hiredAt: string }[]
  // ── Final Test: structured Job Details ──────────────────────────────────────
  country?: string
  city?: string
  workingHours?: 'full-time' | 'part-time'
  workingLocation?: 'on-site' | 'remote'
  requiredQualification?: string
  requiredSkills?: string
  mandatoryRequirements?: string
  keyResponsibilities?: string
  whatWeOffer?: string
  /** Creator's virtual message address, captured when this vacancy is created. */
  messageAddress?: string
  // ── Preferred Criteria (demo subset used for matching) ──────────────────────
  prefGender?: 'Male' | 'Female'
  prefAgeFrom?: number
  prefAgeTo?: number
  prefNationalities?: Country[]
  prefResidence?: Country[]
  prefMotherTongue?: Language
  prefLanguage1?: Language
  prefLanguage1Level?: 'Basic' | 'Average' | 'Fluent'
  prefLanguage2?: Language
  prefLanguage2Level?: 'Basic' | 'Average' | 'Fluent'
  // ── Visibility / validity / alerts ──────────────────────────────────────────
  searchVisibility?: 'public' | 'directory' | 'closed'
  validUntil?: string
  notificationAlert?: boolean
  /** Individually selected Directory accounts to alert when the vacancy is published. */
  directoryAlerts?: ActorRef[]
}

// ─────────────────────────────────────────────────────────────────────────────
// Strategy edition — Verifiable Credentials & Wallet
// ─────────────────────────────────────────────────────────────────────────────

export type CredentialType = 'diploma' | 'employment' | 'salary' | 'license' | 'membership' | 'payment' | 'tawkeel'
export type CredentialStatus = 'active' | 'revoked' | 'expired'

/** One attribute carried by a credential (e.g. {label:"Degree", value:"BSc Computer Science"}). */
export interface CredentialClaim {
  label: string
  value: string
}

/**
 * An issuer-minted, cryptographically-anchored credential held in a wallet.
 * `hash` is a REAL SHA-256 over the canonical payload (serial, credType, issuer,
 * holder, title, claims, issuedAt, validity) — excludes status/hash/signature so
 * revoking does not change the integrity hash. `signature` is a simulated, clearly
 * labelled signature over that hash (not real PKI — honest demo trust).
 */
export interface Credential {
  id: string
  serial: string
  credType: CredentialType
  issuer: ActorRef
  holder: ActorRef
  title: string
  claims: CredentialClaim[]
  issuedAt: string
  validity: Validity
  status: CredentialStatus
  revokedAt?: string
  revokedReason?: string
  hash: string
  signature: string
  /** Optional holder photo (in-session dataUrl; stripped before persist). */
  photo?: string
  /** Where this credential came from, for provenance display. */
  sourceKind?: 'manual' | 'hiring' | 'tawkeel' | 'payment' | 'seed'
  sourceId?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Strategy edition — Tamper-evident signed receipts (on notifications-as-tasks)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A signed, hash-chained receipt produced when a recipient signs to accept a note.
 * `prevHash` chains to the previous receipt on the same note (or 64 zeros as genesis),
 * so the sequence is tamper-evident. `hash` is a REAL SHA-256 over the receipt payload.
 */
export interface Receipt {
  id: string
  serial: string
  noteId: string
  recipientKey: string
  signedBy: ActorRef
  statement: string
  signedAt: string
  prevHash: string
  hash: string
  signature: string
}

export type PayMethod = 'meeza' | 'instapay'

// ─────────────────────────────────────────────────────────────────────────────
// Strategy edition — Digital Tawkeel (power of attorney)
// ─────────────────────────────────────────────────────────────────────────────

export type TawkeelStatus = 'active' | 'revoked' | 'expired'

export interface TawkeelAudit {
  at: string
  by: ActorRef
  action: 'granted' | 'revoked' | 'exercised' | 'shown'
  note?: string
}

/** A first-class, e-signed, revocable delegation of authority between two identities. */
export interface Tawkeel {
  id: string
  serial: string
  grantor: ActorRef
  grantee: ActorRef
  subject: string
  /** Historical shares are retained for audit but excluded from actual grants. */
  origin?: 'grant' | 'delegation-share'
  sourceDelegationId?: string
  /** Org whose delegation catalog this draws from (optional). */
  scopeEntityId?: string
  limitAmount?: number
  limitText?: string
  authorizationsRequired?: number
  remarks?: string
  validity: Validity
  status: TawkeelStatus
  grantedAt: string
  revokedAt?: string
  hash: string
  signature: string
  /** The wallet credential minted alongside this tawkeel. */
  credentialId?: string
  /** Actors the grantee has "shown" (forwarded) this tawkeel to. */
  shownTo?: ActorRef[]
  audit: TawkeelAudit[]
}

// ─────────────────────────────────────────────────────────────────────────────
// Contacts / linking requests
// ─────────────────────────────────────────────────────────────────────────────

export interface ContactRequest {
  id: string
  from: ActorRef
  to: ActorRef
  status: 'pending' | 'accepted' | 'rejected' | 'ended'
  createdAt: string
}

export interface LinkRequest {
  id: string
  entityId: string
  virtualId: string
  /** natural person the entity wants to link this position to. */
  targetNormalId: string
  direction: 'entity-to-person' | 'person-to-entity'
  status: 'pending' | 'accepted' | 'rejected'
  createdAt: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Session
// ─────────────────────────────────────────────────────────────────────────────

/** The "account" a natural person is currently acting as. */
export type ActiveAccount =
  | { kind: 'normal'; normalId: string }
  | { kind: 'virtual'; virtualId: string }

/** One "Follow" relation between two natural persons (normal accounts only). */
export interface Follow {
  id: string
  followerNormalId: string
  followeeNormalId: string
  createdAt: string
}

/** User-level presence, set by the person (not per-account). */
export type Presence = 'active' | 'busy' | 'away' | 'closed'

export interface Session {
  /** The signed-in natural person. */
  normalId: string | null
  /** Which of their accounts is currently active (personal or a hosted virtual). */
  active: ActiveAccount | null
}
