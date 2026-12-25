import { followsPost } from '@/lib/followHistory'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { directoryAdminClass, relationDirectoryAllows } from '@/lib/relationDirectory'
import { effectiveLinkStructure } from '@/lib/linkAccountData'
import { useMemo } from 'react'
import { useStore } from '@/store'
import { actorKey } from '@/lib/identity'
import { useLang, bl } from '@/i18n'
import { STRUCTURE_LABELS } from '@/data/reference'
import { noteThreadHasUnseen, notificationHasUnseen } from '@/lib/notifications'
import type { ActorRef, Group, LegalEntity, Message, Notification, NoteRecipient, Post, StructureKind, StructureNode } from '@/types'

const STRUCTURE_KINDS: StructureKind[] = ['corporate', 'relation', 'organization', 'geographical']
const emptyStructureNodes = (): Record<StructureKind, StructureNode[]> => ({ corporate: [], relation: [], organization: [], geographical: [] })

export interface MyInbox {
  /** Every actorKey the signed-in person acts through (personal + owned virtuals). */
  keys: Set<string>
  /** Unread messages addressed to any of my accounts (excludes ones I sent or hid). */
  unreadMessages: number
  /** Notes carrying an unread envelope or private thread activity in the selected scope. */
  unreadNotes: number
  /** Received notes needing a reaction that I haven't reacted to yet (→ Notification button). */
  nonReactedNotes: Notification[]
  /** Notes I sent where at least one recipient hasn't closed yet (→ Pending button). */
  senderPending: Notification[]
  /** Count of my sent notes carrying an unseen recipient reply/status update. */
  senderUnread: number
  /** Received notes I accepted but haven't closed (→ Duties button). */
  myDuties: Notification[]
  /** Notes I sent OR received that carry a target date (feeds the calendar). */
  datedItems: Notification[]
  /** Contact requests I sent that are still pending (→ Pending button). */
  sentPendingContacts: import('@/types').ContactRequest[]
  /** Link requests I sent (I administer the entity) that are still pending (→ Pending button). */
  sentPendingLinks: import('@/types').LinkRequest[]
  /** Contact requests awaiting MY approval (recipient side). */
  incomingContacts: import('@/types').ContactRequest[]
  /** Link requests awaiting MY approval (I'm the target person). */
  incomingLinks: import('@/types').LinkRequest[]
}

/** A scheduled message is delivered once its time arrives (until then only its sender sees it). */
/**
 * One unread rule for every counter (sidebar, Home, Messages): delivered, received by one of `keys`
 * from someone else (my personal account → my own virtual counts), not read / trashed / purged by them.
 */
export function isUnreadFor(m: Message, keys: Set<string>, now = Date.now()): boolean {
  if (!isDelivered(m, now)) return false
  const fk = actorKey(m.from)
  const received = [...m.to, ...(m.cc ?? []), ...(m.bcc ?? [])].some((r) => keys.has(actorKey(r)) && actorKey(r) !== fk)
  if (!received) return false
  if (m.readBy.some((k) => keys.has(k))) return false
  if ((m.deletedBy ?? []).some((k) => keys.has(k))) return false
  if ((m.purgedBy ?? []).some((k) => keys.has(k))) return false
  return true
}

export function isDelivered(m: Message, now = Date.now()): boolean {
  return !m.scheduledAt || new Date(m.scheduledAt).getTime() <= now
}

/** The time a message counts as sent (its schedule time once delivered). */
export function sentAt(m: Message): string {
  return m.scheduledAt ?? m.createdAt
}

const anyKey = (refs: ActorRef[] | undefined, keys: Set<string>) =>
  !!refs && refs.some((r) => keys.has(actorKey(r)))

/** The recipient entry addressed to one of my accounts (first match), if any. */
export function myRecipientOf(n: Notification, keys: Set<string>): NoteRecipient | undefined {
  return (n.recipients ?? []).find((rc) => keys.has(actorKey(rc.ref)))
}

/** Does one recipient's thread hold an entry authored by someone else that I haven't read? */
export function threadHasUnseen(rc: NoteRecipient, keys: Set<string>): boolean {
  return rc.thread.some(
    (entry) => !keys.has(actorKey(entry.by)) && !(entry.readBy ?? []).some((key) => keys.has(key)),
  )
}

/**
 * The set of actorKeys that count as "me" for the Messages/Notifications SCREENS,
 * driven by the user's `inboxScope` setting:
 *  - 'unified' → personal account + every owned virtual identity (matches the hub).
 *  - 'active'  → only the currently active account.
 * The single source of truth shared by the screens and the tab badges.
 */
export function useInboxScopeKeys(scopeOverride?: 'all'): Set<string> {
  // Driven by the "Unified inbox" setting:
  //  - 'unified' → the signed-in person + every owned/linked virtual identity.
  //  - 'active'  → only the currently active account (per-account independence).
  const active = useStore((s) => s.active)
  const normalId = useStore((s) => s.normalId)
  const virtuals = useStore((s) => s.virtuals)
  const scope = useStore((s) => s.inboxScope())
  const myActorKeys = useStore((s) => s.myActorKeys)

  return useMemo(() => {
    if (scopeOverride === 'all' || scope === 'unified') return new Set(myActorKeys())
    const keys = new Set<string>()
    if (active) keys.add(actorKey(active))
    return keys
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, scope, scopeOverride, normalId, virtuals, myActorKeys])
}

/**
 * USER-LEVEL aggregation across the signed-in person and ALL their virtual
 * accounts — the single source of truth for the Home status bar.
 */
export function useMyInbox(scopeOverride?: 'all'): MyInbox {
  const normalId = useStore((s) => s.normalId)
  const active = useStore((s) => s.active)
  const virtuals = useStore((s) => s.virtuals)
  const messages = useStore((s) => s.messages)
  const notifications = useStore((s) => s.notifications)
  const contactRequests = useStore((s) => s.contactRequests)
  const linkRequests = useStore((s) => s.linkRequests)
  const entities = useStore((s) => s.entities)
  const scope = useStore((s) => s.inboxScope())
  const myActorKeys = useStore((s) => s.myActorKeys)

  return useMemo(() => {
    // "Unified inbox" setting: unified → union across the person + all owned
    // identities; active → the active account only (per-account independence).
    const keys = new Set<string>()
    if (scopeOverride === 'all' || scope === 'unified') myActorKeys().forEach((k) => keys.add(k))
    else if (active) keys.add(actorKey(active))

    const now = Date.now()
    const unreadMessages = messages.filter((m) => isUnreadFor(m, keys, now)).length
    const unreadNotes = notifications.filter((note) => notificationHasUnseen(note, keys)).length

    const nonReactedNotes: Notification[] = []
    const senderPending: Notification[] = []
    const myDuties: Notification[] = []
    const datedItems: Notification[] = []
    let senderUnread = 0

    for (const n of notifications) {
      const iAmSender = keys.has(actorKey(n.from))
      const mine = (n.recipients ?? []).filter((rc) => keys.has(actorKey(rc.ref)))

      // A cancelled note is terminal like closed: it drops from Pending and Duties.
      if (n.cancelled) continue

      if (n.needsResponse && mine.some((rc) => rc.status === 'pending') && !n.frozen) nonReactedNotes.push(n)
      // Duties: a received note stays in Duties until it is CLOSED — even once
      // accepted / rejected / clarified (Final Test 6: Top bar › Duties).
      if (mine.some((rc) => rc.status === 'accepted' || rc.status === 'rejected' || rc.status === 'clarify'))
        myDuties.push(n)

      if (iAmSender) {
        const open = (n.recipients ?? []).some((rc) => rc.status !== 'closed')
        if (open) senderPending.push(n)
        if ((n.recipients ?? []).some((rc) => noteThreadHasUnseen(rc, actorKey(n.from)))) senderUnread++
      }

      if ((iAmSender || mine.length > 0) && n.targetDate) datedItems.push(n)
    }

    const sentPendingContacts = contactRequests.filter((c) => c.status === 'pending' && keys.has(actorKey(c.from)))
    const sentPendingLinks = linkRequests.filter((l) => {
      if (l.status !== 'pending') return false
      const e = entities.find((x) => x.id === l.entityId)
      return !!e && (e.adminNormalId === normalId || e.managingDirectorNormalId === normalId)
    })
    // Requests awaiting MY approval (recipient side).
    const incomingContacts = contactRequests.filter(
      (c) => c.status === 'pending' && keys.has(actorKey(c.to)) && !keys.has(actorKey(c.from)),
    )
    const incomingLinks = linkRequests.filter((l) => l.status === 'pending' && l.targetNormalId === normalId)

    return { keys, unreadMessages, unreadNotes, nonReactedNotes, senderPending, senderUnread, myDuties, datedItems, sentPendingContacts, sentPendingLinks, incomingContacts, incomingLinks }
  }, [normalId, active, virtuals, messages, notifications, contactRequests, linkRequests, entities, scope, scopeOverride, myActorKeys])
}

// ─────────────────────────────────────────────────────────────────────────────
// Directory — who/what the ACTIVE account can see and communicate with.
// ─────────────────────────────────────────────────────────────────────────────
export interface Directory {
  /** Organizations the account is linked to (normal: via its virtuals; virtual: its own entity). */
  orgs: LegalEntity[]
  /** People the account may reach: accepted contacts + (virtual) same-area active virtuals. */
  people: ActorRef[]
  /** How each person entered the directory: 'manual' (contact request) or 'auto' (shared area). Keyed by actorKey. */
  peopleOrigin: Map<string, 'auto' | 'manual'>
  /** Groups the account is a member of. */
  groups: Group[]
  /** (Virtual only) child structure nodes across every org in the active virtual's communication area, by kind. */
  structureNodes: Record<StructureKind, StructureNode[]>
  /** actorKeys of `people` (for gating recipient lists). */
  peopleKeys: Set<string>
}

/**
 * The active account's Directory. Drives the Directory screen AND gates who can
 * receive posts/messages/notifications/tools (only accounts in the directory).
 */
/** `as` = view the directory as this identity (e.g. the composer's From), default the active account. */
export function useDirectory(as?: ActorRef | null): Directory {
  const storeActive = useStore((s) => s.active)
  const active: ActorRef | null = as ?? storeActive
  const normalId = useStore((s) => s.normalId)
  const entities = useStore((s) => s.entities)
  const virtuals = useStore((s) => s.virtuals)
  const groups = useStore((s) => s.groups)
  const structures = useStore((s) => s.structures)
  const contactRequests = useStore((s) => s.contactRequests)
  const entity = useStore((s) => s.entity)
  const virtual = useStore((s) => s.virtual)
  const virtualsFor = useStore((s) => s.virtualsFor)
  const groupRecipients = useStore((s) => s.groupRecipients)
  const areaOf = useStore((s) => s.areaOf)

  return useMemo(() => {
    if (!active) return { orgs: [], people: [], peopleOrigin: new Map(), groups: [], structureNodes: emptyStructureNodes(), peopleKeys: new Set<string>() }
    const meKey = actorKey(active)

    // People, with origin. Manual (contact request) takes precedence over auto on dedupe.
    const people: ActorRef[] = []
    const peopleOrigin = new Map<string, 'auto' | 'manual'>()
    const add = (r: ActorRef, origin: 'auto' | 'manual') => {
      if (!relationDirectoryAllows({ virtuals, entities }, active, r)) return
      const k = actorKey(r)
      if (k === meKey) return
      if (!peopleOrigin.has(k)) {
        peopleOrigin.set(k, origin)
        people.push(r)
      } else if (origin === 'manual' && peopleOrigin.get(k) === 'auto') {
        peopleOrigin.set(k, 'manual') // upgrade: a manual contact overrides an auto classification
      }
    }

    // Accepted contacts (both directions) → the other party = MANUAL.
    for (const c of contactRequests) {
      if (c.status !== 'accepted') continue
      if (actorKey(c.from) === meKey) add(c.to, 'manual')
      else if (actorKey(c.to) === meKey) add(c.from, 'manual')
    }

    // Virtual accounts sharing the acting virtual's communication area = AUTO.
    if (active.kind === 'virtual') {
      const areaId = areaOf(active)
      if (areaId) {
        for (const v of virtuals) {
          if (v.status !== 'active' || v.id === active.virtualId) continue
          if (entity(v.entityId)?.communicationAreaId === areaId) add({ kind: 'virtual', virtualId: v.id }, 'auto')
        }
      }
    }

    // Orgs.
    let orgs: LegalEntity[] = []
    if (active.kind === 'virtual') {
      const v = virtual(active.virtualId)
      const e = v ? entity(v.entityId) : undefined
      orgs = e ? [e] : []
    } else if (normalId) {
      const ids = new Set(virtualsFor(normalId).map((v) => v.entityId))
      orgs = entities.filter((e) => ids.has(e.id))
    }

    // Group membership is scoped to the ACTIVE account's OWN key only — NOT the
    // person∪owned-virtuals union. This stops a group whose member is one of the
    // person's virtuals from leaking into the personal directory (CN 4/11 item 10),
    // and lets groups the active account is a member of appear for sub-group selection.
    const myKey = active.kind === 'virtual' ? `v:${active.virtualId}` : normalId ? `n:${normalId}` : undefined
    const myGroups = groups.filter((g) => {
      // Groups I own always appear in my directory (even if I'm not a member)…
      if (active.kind === 'virtual' ? g.ownerVirtualId === active.virtualId : normalId && g.ownerNormalId === normalId) return true
      // …as do groups the active account itself is a member of.
      return !!myKey && groupRecipients(g.id).some((r) => actorKey(r) === myKey)
    })

    // Structure nodes (virtual only), per kind: the node the active virtual entity
    // is placed at in that structure, plus the level directly BELOW it only
    // (Concept Note 5/17). Higher levels and siblings are not shown.
    const structureNodes = emptyStructureNodes()
    if (active.kind === 'virtual') {
      const v = virtual(active.virtualId)
      if (v) {
        for (const kind of STRUCTURE_KINDS) {
          const ownId = effectiveLinkStructure(v, active.hostNormalId ?? normalId)[kind]
          if (!ownId) continue
          const own = structures.find((n) => n.id === ownId)
          if (!own) continue
          structureNodes[kind].push(own)
          for (const n of structures) if (n.parentId === own.id && n.kind === kind) structureNodes[kind].push(n)
        }
      }
    }

    const restricted = active.kind === 'virtual' && !!directoryAdminClass(virtual(active.virtualId))
    return { orgs: restricted ? [] : orgs, people, peopleOrigin, groups: restricted ? [] : myGroups,
      structureNodes: restricted ? emptyStructureNodes() : structureNodes, peopleKeys: new Set(people.map(actorKey)) }
  }, [active, normalId, entities, virtuals, groups, structures, contactRequests, entity, virtual, virtualsFor, groupRecipients, areaOf])
}

/**
 * Shared recipient sources for the message / notification / assessment composers:
 * directory people as options, plus pickerGroups = real groups ++ structure-node
 * pseudo-groups (id `node:<nodeId>`). expandGroup resolves either kind to refs.
 */
export function useRecipientSources(as?: ActorRef | null) {
  const dir = useDirectory(as)
  const storeActive = useStore((s) => s.active)
  const active = as ?? storeActive
  const groupRecipients = useStore((s) => s.groupRecipients)
  const nodeRecipients = useStore((s) => s.nodeRecipients)
  const { lang } = useLang()
  const meKey = active ? actorKey(active) : ''

  return useMemo(() => {
    const options = dir.people
    const pickerGroups = [
      ...dir.groups.map((g) => ({ id: g.id, name: g.name, count: groupRecipients(g.id).filter((r) => actorKey(r) !== meKey).length })),
      ...STRUCTURE_KINDS.flatMap((k) => dir.structureNodes[k]).map((n) => ({
        id: `node:${n.id}`,
        name: `${n.name} · ${bl(STRUCTURE_LABELS[n.kind], lang)}`,
        count: nodeRecipients(n.id).filter((r) => actorKey(r) !== meKey).length,
        node: true,
      })),
    ]
    const expandGroup = (id: string): ActorRef[] =>
      id.startsWith('node:')
        ? nodeRecipients(id.slice(5)).filter((r) => actorKey(r) !== meKey)
        : groupRecipients(id).filter((r) => actorKey(r) !== meKey)
    return { options, pickerGroups, expandGroup }
  }, [dir, meKey, groupRecipients, nodeRecipients, lang])
}

// ─────────────────────────────────────────────────────────────────────────────
// Home feed — which posts each account sees (Concept Note 5/17).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Posts visible to the identities in scope (the Unified-inbox setting drives the
 * scope exactly like Messages: unified → person + every owned virtual; off → the
 * active account only, so personal and virtual feeds are independent).
 *
 * An account sees a post when it:
 *  • authored it; or
 *  • is in the post's explicit audience; or — for network posts (no audience) —
 *  • is connected to the author: an accepted contact, a virtual sharing the
 *    author's communication area, or (personal accounts) a follower of the author.
 */
export function useFeed(): Post[] {
  const keys = useInboxScopeKeys()
  const posts = useStore((s) => s.posts)
  const contactRequests = useStore((s) => s.contactRequests)
  const follows = useStore((s) => s.follows)
  const followHistory = useStore((s) => s.followHistory)
  const virtuals = useStore((s) => s.virtuals)
  const entities = useStore((s) => s.entities)

  return useMemo(() => {
    const areaOfKey = (k: string): string | undefined => {
      if (!k.startsWith('v:')) return undefined
      const v = virtuals.find((x) => x.id === k.slice(2))
      if (!v || v.status !== 'active') return undefined
      return entities.find((e) => e.id === v.entityId)?.communicationAreaId
    }
    const contacts = new Set<string>()
    for (const c of contactRequests) {
      if (c.status !== 'accepted') continue
      const a = actorKey(c.from)
      const b = actorKey(c.to)
      contacts.add(`${a}|${b}`)
      contacts.add(`${b}|${a}`)
    }
    const following = new Set((follows ?? []).map((f) => `n:${f.followerNormalId}|n:${f.followeeNormalId}`))
    const myAreas = new Set([...keys].map(areaOfKey).filter(Boolean) as string[])

    const reaches = (p: Post): boolean => {
      const author = actorKey(p.author)
      if (keys.has(author)) return true
      if (p.audience) return p.audience.some((k) => keys.has(k))
      for (const k of keys) {
        if (contacts.has(`${k}|${author}`)) return true
        if (!CONCEPT_18_ENABLED && following.has(`${k}|${author}`)) return true
      }
      if (CONCEPT_18_ENABLED && followsPost(p, keys, follows ?? [], followHistory ?? [])) return true
      const area = areaOfKey(author)
      return !!area && myAreas.has(area)
    }
    return posts.filter(reaches).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [keys, posts, contactRequests, follows, followHistory, virtuals, entities])
}

// ─────────────────────────────────────────────────────────────────────────────
// Manual addressing — reach an account that is NOT in the directory by typing its
// address: the internal code of a personal account, or the full address of a
// virtual account (Concept Note 6/17).
// ─────────────────────────────────────────────────────────────────────────────
const normAddr = (x: string) => x.trim().toLowerCase().replace(/\s+/g, '')

export function useAddressResolver(as?: ActorRef | null): (text: string) => import('@/components/RecipientPicker').AddressLookup {
  const normals = useStore((s) => s.normals)
  const virtuals = useStore((s) => s.virtuals)
  const entities = useStore((s) => s.entities)
  const storeActive = useStore((s) => s.active)
  const active = as ?? storeActive
  const canCommunicate = useStore((s) => s.canCommunicate)
  const { isRtl } = useLang()

  return useMemo(() => {
    // Index every reachable address once.
    const index = new Map<string, ActorRef>()
    for (const n of normals) {
      if (n.internalCode) index.set(normAddr(n.internalCode), { kind: 'normal', normalId: n.id })
    }
    for (const v of virtuals) {
      if (v.status !== 'active') continue
      const e = entities.find((x) => x.id === v.entityId)
      if (!e) continue
      const suffix = `${e.domain}.${e.orgType}.${e.legalEntityType}`
      const ref: ActorRef = { kind: 'virtual', virtualId: v.id }
      index.set(normAddr(`${v.positionName}.${suffix}`), ref)
      const hosts = new Set([v.linkedNormalId, ...(v.links ?? []).filter((l) => l.status === 'active').map((l) => l.normalId)])
      for (const h of hosts) {
        const host = h ? normals.find((n) => n.id === h) : undefined
        if (host) index.set(normAddr(`${host.firstName}.${host.surname},${v.positionName}@${suffix}`), ref)
      }
    }
    return (text: string) => {
      const ref = index.get(normAddr(text))
      if (!ref) {
        // Only report an error once the text looks like an address attempt.
        return /[@.]/.test(text) ? { error: isRtl ? 'لا يوجد حساب بهذا العنوان.' : 'No account has this address.' } : null
      }
      if (active && actorKey(ref) === actorKey(active)) return { error: isRtl ? 'هذا عنوانك أنت.' : 'That is your own address.' }
      if (active && !canCommunicate(active, ref)) {
        return { error: isRtl ? 'هذا الحساب خارج منطقة التواصل الخاصة بك.' : 'This account is outside your communication area.' }
      }
      return { ref }
    }
  }, [normals, virtuals, entities, active, canCommunicate, isRtl])
}
