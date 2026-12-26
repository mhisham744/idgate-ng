import { useEffect, useMemo, useState } from 'react'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import '@/classic-communications.css'
import {
  Plus,
  Send as SendIcon,
  Reply,
  ReplyAll,
  Forward as ForwardIcon,
  Trash2,
  Search,
  FileText,
  Inbox as InboxIcon,
  Star,
  Tag,
  FolderInput,
  Pencil,
  SlidersHorizontal,
  ChevronDown,
  CalendarClock,
  MailOpen,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { useStore } from '@/store'
import { IDGatePassCard } from '@/components/IDGatePassCard'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { isDelivered, sentAt, useInboxScopeKeys } from '@/lib/userScope'
import { useLang } from '@/i18n'
import { actorKey, relativeTime } from '@/lib/identity'
import { useResolveActor } from '@/components/identity'
import { MessageComposer, formatDateTime } from '@/components/MessageComposer'
import { MobileMailboxToolbar, MobileMailboxSheet, MailboxFolderButton as FolderButton } from '@/components/MobileMailboxToolbar'
import type { ComposeMode } from '@/components/MessageComposer'
import { Badge, Avatar, Button, Field, Input, Select, EmptyState, Modal, Sheet, Toggle, cx } from '@/ui/primitives'
import type { ActorRef, AttachmentMeta, Draft, Label, Message } from '@/types'

const L2 = (isRtl: boolean, en: string, ar: string) => (isRtl ? ar : en)

type ComposeState = { mode: ComposeMode; source?: Message; me: ActorRef; draft?: Draft }

/** Mailbox folders. Label folders are encoded as `label:<id>`. */
/** Local calendar day (YYYY-MM-DD) of an ISO timestamp — matches <input type="date"> values. */
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type Folder = 'inbox' | 'sent' | 'starred' | 'scheduled' | 'drafts' | 'trash' | `label:${string}`

type Thread = { threadId: string; msgs: Message[]; latest: Message; subject: string }

function humanSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** A label plus its nesting depth, parents emitted before their children. */
function flattenLabels(labels: Label[]): { label: Label; depth: number }[] {
  const out: { label: Label; depth: number }[] = []
  const seen = new Set<string>()
  const walk = (l: Label, depth: number) => {
    if (seen.has(l.id)) return
    seen.add(l.id)
    out.push({ label: l, depth })
    labels.filter((c) => c.parentId === l.id).forEach((c) => walk(c, depth + 1))
  }
  labels.filter((l) => !l.parentId || !labels.some((p) => p.id === l.parentId)).forEach((r) => walk(r, 0))
  labels.forEach((l) => walk(l, 0))
  return out
}

/** A label id plus every descendant id (for folder filtering). */
function labelAndDescendants(labels: Label[], id: string): Set<string> {
  const ids = new Set<string>([id])
  let changed = true
  while (changed) {
    changed = false
    for (const l of labels) {
      if (l.parentId && ids.has(l.parentId) && !ids.has(l.id)) {
        ids.add(l.id)
        changed = true
      }
    }
  }
  return ids
}

export function Messages() {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => L2(isRtl, en, ar)
  const resolve = useResolveActor()

  const active = useStore((s) => s.active)
  const normalId = useStore((s) => s.normalId)
  const messages = useStore((s) => s.messages)
  const drafts = useStore((s) => s.drafts)
  const labels = useStore((s) => s.labels)
  const markRead = useStore((s) => s.markRead)
  const markUnread = useStore((s) => s.markUnread)
  const deleteMessage = useStore((s) => s.deleteMessage)
  const restoreMessage = useStore((s) => s.restoreMessage)
  const purgeMessage = useStore((s) => s.purgeMessage)
  const cancelScheduled = useStore((s) => s.cancelScheduled)
  const toggleStarMessage = useStore((s) => s.toggleStarMessage)
  const moveMessage = useStore((s) => s.moveMessage)
  const addLabel = useStore((s) => s.addLabel)
  const renameLabel = useStore((s) => s.renameLabel)
  const removeLabel = useStore((s) => s.removeLabel)
  const deleteDraft = useStore((s) => s.deleteDraft)
  const can = useStore((s) => s.can)

  const [folder, setFolder] = useState<Folder>('inbox')
  const [openThread, setOpenThread] = useState<string | null>(null)
  const [compose, setCompose] = useState<ComposeState | null>(null)
  const [moveThread, setMoveThread] = useState<Thread | null>(null)
  const [labelModal, setLabelModal] = useState<{ mode: 'create'; assignTo?: Thread } | { mode: 'rename'; label: Label } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [mailboxesOpen, setMailboxesOpen] = useState(false)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  useEffect(() => {
    setMailboxesOpen(false)
    setMobileFiltersOpen(false)
  }, [normalId, active ? actorKey(active) : ''])

  // Search: simple subject search + advanced (From / To / Subject / dates / words).
  const [query, setQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [fFrom, setFFrom] = useState('')
  const [fTo, setFTo] = useState('')
  const [fSubject, setFSubject] = useState('')
  const [fDateFrom, setFDateFrom] = useState('')
  const [fDateTo, setFDateTo] = useState('')
  const [fWords, setFWords] = useState('')

  // Re-render periodically so scheduled messages deliver on time without a reload.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(id)
  }, [toast])

  // The identities that count as "me" (Unified-inbox setting: all mine, or the active one only).
  const keys = useInboxScopeKeys()

  const myLabels = useMemo(() => labels.filter((l) => l.ownerNormalId === normalId), [labels, normalId])
  const myLabelIds = useMemo(() => new Set(myLabels.map((l) => l.id)), [myLabels])
  const labelTree = useMemo(() => flattenLabels(myLabels), [myLabels])
  const labelName = (id: string) => myLabels.find((l) => l.id === id)?.name ?? id

  // ── per-message predicates (relative to my identities) ───────────────────────
  const fromMe = (m: Message) => keys.has(actorKey(m.from))
  const toMe = (m: Message) =>
    m.to.some((r) => keys.has(actorKey(r))) || (m.cc ?? []).some((r) => keys.has(actorKey(r))) || (m.bcc ?? []).some((r) => keys.has(actorKey(r)))
  const deleted = (m: Message) => (m.deletedBy ?? []).some((k) => keys.has(k))
  const purged = (m: Message) => (m.purgedBy ?? []).some((k) => keys.has(k))
  const pending = (m: Message) => !isDelivered(m, now)
  const myLabelOf = (m: Message) => (m.labelIds ?? []).filter((x) => myLabelIds.has(x))
  const labeled = (m: Message) => myLabelOf(m).length > 0
  const isRead = (m: Message) => m.readBy.some((k) => keys.has(k))
  const isStarred = (m: Message) => (m.starredBy ?? []).some((k) => keys.has(k))
  /** A message I can see at all: I sent it, or it was delivered to me — and I haven't purged it. */
  const visible = (m: Message) => !purged(m) && (fromMe(m) || (toMe(m) && !pending(m)))
  /** Received by one of my identities from someone else — incl. my personal account writing to my own virtual (unified scope). */
  const receivedByMe = (m: Message) => {
    const fk = actorKey(m.from)
    return [...m.to, ...(m.cc ?? []), ...(m.bcc ?? [])].some((r) => keys.has(actorKey(r)) && actorKey(r) !== fk)
  }
  const receivedUnread = (m: Message) => receivedByMe(m) && !pending(m) && !isRead(m) && !deleted(m)

  const myDrafts = useMemo(
    () => drafts.filter((d) => keys.has(actorKey(d.owner))).slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [drafts, keys],
  )

  const inFolder = (m: Message, f: Folder): boolean => {
    if (!visible(m)) return false
    switch (f) {
      case 'inbox':
        return receivedByMe(m) && !deleted(m) && !labeled(m)
      case 'sent':
        return fromMe(m) && !pending(m) && !deleted(m) && !labeled(m)
      case 'scheduled':
        return fromMe(m) && pending(m) && !deleted(m)
      case 'starred':
        return isStarred(m) && !deleted(m)
      case 'trash':
        return deleted(m)
      case 'drafts':
        return false
      default: {
        const ids = labelAndDescendants(myLabels, f.slice('label:'.length))
        return !deleted(m) && myLabelOf(m).some((x) => ids.has(x))
      }
    }
  }

  // ── group into threads ────────────────────────────────────────────────────────
  const threadsFor = (f: Folder): Thread[] => {
    const byThread = new Map<string, Message[]>()
    for (const m of messages) {
      if (!visible(m)) continue
      const arr = byThread.get(m.threadId) ?? []
      arr.push(m)
      byThread.set(m.threadId, arr)
    }
    const out: Thread[] = []
    for (const [threadId, all] of byThread) {
      const hits = all.filter((m) => inFolder(m, f))
      if (!hits.length) continue
      // Inside the thread, show what belongs to this view: trash shows deleted
      // messages; everything else shows the non-deleted conversation.
      const shown = (f === 'trash' ? all.filter(deleted) : all.filter((m) => !deleted(m))).sort((a, b) => sentAt(a).localeCompare(sentAt(b)))
      const ordered = shown.length ? shown : hits
      const first = all.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b))
      out.push({ threadId, msgs: ordered, latest: [...hits].sort((a, b) => sentAt(a).localeCompare(sentAt(b)))[hits.length - 1], subject: first.subject })
    }
    return out.sort((a, b) => sentAt(b.latest).localeCompare(sentAt(a.latest)))
  }

  const folderThreads = useMemo(() => threadsFor(folder), [messages, keys, folder, myLabels, now]) // eslint-disable-line react-hooks/exhaustive-deps
  const inboxUnread = useMemo(() => messages.filter((m) => inFolder(m, 'inbox') && receivedUnread(m)).length, [messages, keys, myLabels, now]) // eslint-disable-line react-hooks/exhaustive-deps
  // Unread received mail per label (moved mail leaves the Inbox but still needs a visible unread cue).
  const labelUnread = useMemo(() => {
    const out = new Map<string, number>()
    for (const m of messages) {
      if (!visible(m) || !receivedUnread(m)) continue
      for (const id of myLabelOf(m)) out.set(id, (out.get(id) ?? 0) + 1)
    }
    return out
  }, [messages, keys, myLabels, now]) // eslint-disable-line react-hooks/exhaustive-deps
  const labeledUnread = useMemo(() => messages.filter((m) => visible(m) && receivedUnread(m) && labeled(m)).length, [messages, keys, myLabels, now]) // eslint-disable-line react-hooks/exhaustive-deps
  const scheduledCount = useMemo(() => messages.filter((m) => inFolder(m, 'scheduled')).length, [messages, keys, now]) // eslint-disable-line react-hooks/exhaustive-deps
  const trashCount = useMemo(() => threadsFor('trash').length, [messages, keys, now]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) return null
  const meRef: ActorRef = active

  // ── search & unread filter ───────────────────────────────────────────────────
  const qSub = query.trim().toLowerCase()
  const aFrom = fFrom.trim().toLowerCase()
  const aTo = fTo.trim().toLowerCase()
  const aSub = fSubject.trim().toLowerCase()
  const aWords = fWords.trim().toLowerCase()
  const searchActive = !!(qSub || aFrom || aTo || aSub || aWords || fDateFrom || fDateTo)

  const actorMatches = (r: ActorRef, q: string) => {
    const info = resolve(r)
    return info.displayName.toLowerCase().includes(q) || (info.address ?? '').toLowerCase().includes(q)
  }
  const msgMatches = (m: Message, subject: string): boolean => {
    const day = localDay(sentAt(m))
    if (qSub && !subject.toLowerCase().includes(qSub)) return false
    if (aSub && !subject.toLowerCase().includes(aSub)) return false
    if (aFrom && !actorMatches(m.from, aFrom)) return false
    if (aTo && ![...m.to, ...(m.cc ?? [])].some((r) => actorMatches(r, aTo))) return false
    if (aWords && !aWords.split(/\s+/).every((w) => m.body.toLowerCase().includes(w) || subject.toLowerCase().includes(w))) return false
    if (fDateFrom && day < fDateFrom) return false
    if (fDateTo && day > fDateTo) return false
    return true
  }
  const visibleThreads = folderThreads.filter(
    (th) => (!searchActive || th.msgs.some((m) => msgMatches(m, th.subject))) && (!unreadOnly || th.msgs.some(receivedUnread)),
  )
  const visibleDrafts = myDrafts.filter((d) => {
    const day = localDay(d.updatedAt)
    if (qSub && !d.subject.toLowerCase().includes(qSub)) return false
    if (aSub && !d.subject.toLowerCase().includes(aSub)) return false
    if (aFrom && !actorMatches(d.owner, aFrom)) return false
    if (aTo && ![...d.to, ...(d.cc ?? []), ...(d.bcc ?? [])].some((r) => actorMatches(r, aTo))) return false
    if (aWords && !aWords.split(/\s+/).every((w) => d.body.toLowerCase().includes(w) || d.subject.toLowerCase().includes(w))) return false
    if (fDateFrom && day < fDateFrom) return false
    if (fDateTo && day > fDateTo) return false
    return true
  })

  const otherParty = (m: Message): ActorRef => {
    if (!fromMe(m)) return m.from
    const recipients = CONCEPT_18_ENABLED ? [...m.to, ...(m.cc ?? []), ...(m.bcc ?? [])] : m.to
    return recipients.find((r) => !keys.has(actorKey(r))) ?? recipients[0] ?? m.from
  }
  // The identity of mine that participates in a message — read-marking and replies act as it.
  const ownedParticipant = (m: Message): ActorRef => {
    const all = [m.from, ...m.to, ...(m.cc ?? []), ...(m.bcc ?? [])]
    return all.find((r) => keys.has(actorKey(r))) ?? meRef
  }

  const activeThread = openThread ? threadsFor(folder).find((th) => th.threadId === openThread) ?? null : null

  const openThreadDetail = (th: Thread) => {
    setOpenThread(th.threadId)
    th.msgs.forEach((m) => {
      if (!isRead(m) && toMe(m)) markRead(m.id, ownedParticipant(m))
    })
  }

  const startCompose = (mode: ComposeMode, source?: Message) => {
    setOpenThread(null)
    setCompose({ mode, source, me: source ? ownedParticipant(source) : meRef })
  }
  const openDraft = (d: Draft) => {
    setOpenThread(null)
    setCompose({ mode: 'new', me: d.owner, draft: d })
  }

  // ── thread-level actions ─────────────────────────────────────────────────────
  const deleteThread = (th: Thread) => {
    // My still-pending scheduled replies are cancelled outright — trashing them must not let them auto-send later.
    th.msgs.forEach((m) => (fromMe(m) && pending(m) ? cancelScheduled(m.id) : deleteMessage(m.id, ownedParticipant(m))))
    setOpenThread(null)
    setToast(L('Moved to Trash.', 'نُقلت إلى سلة المحذوفات.'))
  }
  const restoreThread = (th: Thread) => {
    th.msgs.forEach((m) => restoreMessage(m.id, ownedParticipant(m)))
    setOpenThread(null)
    setToast(L('Restored.', 'تمت الاستعادة.'))
  }
  const purgeThread = (th: Thread) => {
    th.msgs.forEach((m) => purgeMessage(m.id, ownedParticipant(m)))
    setOpenThread(null)
    setToast(L('Deleted permanently.', 'حُذفت نهائيًا.'))
  }
  const markThreadUnread = (th: Thread) => {
    const received = th.msgs.filter(receivedByMe)
    const target = received[received.length - 1] ?? th.latest
    markUnread(target.id, ownedParticipant(target))
    setOpenThread(null)
    setToast(L('Marked as unread.', 'عُلّمت كغير مقروءة.'))
  }
  const moveThreadTo = (th: Thread, labelId: string | null) => {
    th.msgs.forEach((m) => moveMessage(m.id, labelId))
    setMoveThread(null)
    setOpenThread(null)
    setToast(labelId ? L(`Moved to “${labelName(labelId)}”.`, `نُقلت إلى «${labelName(labelId)}».`) : L('Moved back to the mailbox.', 'أُعيدت إلى صندوق البريد.'))
  }

  const submitLabelModal = (name: string, parentId: string | null) => {
    if (!labelModal) return
    if (labelModal.mode === 'rename') renameLabel(labelModal.label.id, name)
    else {
      const id = addLabel(name, parentId)
      if (labelModal.assignTo) moveThreadTo(labelModal.assignTo, id)
    }
    setLabelModal(null)
  }

  const clearAdvancedSearch = () => {
    setFFrom('')
    setFTo('')
    setFSubject('')
    setFDateFrom('')
    setFDateTo('')
    setFWords('')
  }
  const clearSearch = () => { setQuery(''); clearAdvancedSearch() }
  const clearFilters = () => { setUnreadOnly(false); clearAdvancedSearch() }

  const folderDefs: { key: Folder; label: string; icon: typeof InboxIcon; badge?: number; unread?: boolean }[] = [
    { key: 'inbox', label: t('inbox'), icon: InboxIcon, badge: inboxUnread || undefined, unread: true },
    { key: 'sent', label: t('sent'), icon: SendIcon },
    { key: 'starred', label: t('starred'), icon: Star },
    { key: 'scheduled', label: L('Scheduled', 'المجدولة'), icon: CalendarClock, badge: scheduledCount || undefined },
    { key: 'drafts', label: t('drafts'), icon: FileText, badge: myDrafts.length || undefined },
    { key: 'trash', label: L('Trash', 'المحذوفات'), icon: Trash2, badge: trashCount || undefined },
  ]
  const folderTitle = folderDefs.find((f) => f.key === folder)?.label ?? labelName(folder.slice('label:'.length))
  const emptyText: Record<string, string> = {
    inbox: L('No received messages.', 'لا توجد رسائل واردة.'),
    sent: L('No sent messages.', 'لا توجد رسائل مرسلة.'),
    starred: L('No starred messages.', 'لا توجد رسائل مميزة بنجمة.'),
    scheduled: L('No scheduled messages. Use the clock in the composer to schedule one.', 'لا توجد رسائل مجدولة. استخدم الساعة في نافذة الكتابة للجدولة.'),
    trash: L('Trash is empty.', 'سلة المحذوفات فارغة.'),
  }

  const resultCount = folder === 'drafts' ? visibleDrafts.length : visibleThreads.length
  const activeFolder = folderDefs.find((f) => f.key === folder)
  const ActiveFolderIcon = activeFolder?.icon ?? Tag
  const unreadInFolder = folder === 'inbox' ? inboxUnread : folder.startsWith('label:') ? labelUnread.get(folder.slice('label:'.length)) ?? 0 : 0
  const filterCount = [aFrom, aTo, aSub, aWords, fDateFrom, fDateTo].filter(Boolean).length + Number(unreadOnly)
  const chooseFolder = (next: Folder) => { setFolder(next); setOpenThread(null); setMailboxesOpen(false) }
  const mailboxNavigation = (inSheet = false) => (
    <>
      <nav aria-label={L('Message folders', 'مجلدات الرسائل')} className="classic-mail-folders classic-mail-folders-6">
        {folderDefs.map((f) => (
          <FolderButton
            key={f.key}
            icon={f.icon}
            label={f.label}
            badge={f.badge}
            unread={f.unread}
            active={folder === f.key}
            onClick={() => chooseFolder(f.key)}
          />
        ))}
      </nav>

      <details className="classic-mail-labels" open={!inSheet && myLabels.length > 0 && myLabels.length <= 6 ? true : undefined}>
        <summary><Tag size={14} /><span>{t('labels')}</span><small>{myLabels.length}</small><ChevronDown size={14} /></summary>
        <div className="classic-mail-label-list">
          <button type="button" onClick={() => setLabelModal({ mode: 'create' })} className="classic-mail-new-label" aria-label={t('newLabel')}>
            <Plus size={14} />{t('newLabel')}
          </button>
          {labelTree.map(({ label, depth }) => {
            const key: Folder = `label:${label.id}`
            return (
              <div key={label.id} className="classic-mail-label-row">
                <FolderButton icon={Tag} label={label.name} depth={inSheet ? Math.min(depth, 3) : depth} active={folder === key} badge={labelUnread.get(label.id) || undefined} unread onClick={() => chooseFolder(key)} />
                <div className="classic-mail-label-actions">
                  <button type="button" onClick={() => setLabelModal({ mode: 'rename', label })} aria-label={inSheet ? L('Rename ' + label.name, 'إعادة تسمية ' + label.name) : L('Rename', 'إعادة تسمية')}>
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeLabel(label.id)
                      if (folder === key) setFolder('inbox')
                    }}
                    aria-label={inSheet ? L('Delete label ' + label.name, 'حذف التصنيف ' + label.name) : t('delete')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </details>
    </>
  )
  const advancedSearchFields = (
    <>
      <Field label={t('searchFrom')}>
        <Input value={fFrom} onChange={(e) => setFFrom(e.target.value)} placeholder={L('Name or address', 'الاسم أو العنوان')} />
      </Field>
      <Field label={t('searchTo')}>
        <Input value={fTo} onChange={(e) => setFTo(e.target.value)} placeholder={L('Name or address', 'الاسم أو العنوان')} />
      </Field>
      <Field label={t('subject')}>
        <Input value={fSubject} onChange={(e) => setFSubject(e.target.value)} />
      </Field>
      <div className="classic-mail-advanced-dates">
        <Field label={t('dateFrom')}>
          <Input type="date" value={fDateFrom} max={fDateTo || undefined} onChange={(e) => setFDateFrom(e.target.value)} />
        </Field>
        <Field label={t('dateTo')}>
          <Input type="date" value={fDateTo} min={fDateFrom || undefined} onChange={(e) => setFDateTo(e.target.value)} />
        </Field>
      </div>
      <Field label={L('Has the words', 'يحتوي على الكلمات')}>
        <Input value={fWords} onChange={(e) => setFWords(e.target.value)} />
      </Field>
    </>
  )

  return (
    <div className="classic-communications classic-mail-page">
      <header className="classic-communication-heading">
        <div>
          <h1>{t('messages')}</h1>
          <p>
            {inboxUnread || labeledUnread
              ? [
                  inboxUnread ? L(`${inboxUnread} unread in your inbox`, `${inboxUnread} غير مقروءة في الوارد`) : '',
                  labeledUnread ? L(`${labeledUnread} unread in labels`, `${labeledUnread} غير مقروءة في التصنيفات`) : '',
                ].filter(Boolean).join(' · ')
              : L('No unread messages', 'لا توجد رسائل غير مقروءة')}
          </p>
        </div>
        <Button onClick={() => startCompose('new')}>
          <Plus size={16} /> {t('newMessage')}
        </Button>
      </header>

      <MobileMailboxToolbar
        label={folderTitle}
        icon={ActiveFolderIcon}
        count={unreadInFolder || resultCount}
        unread={unreadInFolder > 0}
        description={L(folderTitle + ': ' + resultCount + (folder === 'drafts' ? ' drafts' : ' conversations') + (unreadInFolder ? '; ' + unreadInFolder + ' unread messages in this mailbox' : ''), folderTitle + ': ' + resultCount + (folder === 'drafts' ? ' مسودات' : ' محادثات') + (unreadInFolder ? '؛ ' + unreadInFolder + ' رسالة غير مقروءة في هذا الصندوق' : ''))}
        open={mailboxesOpen}
        onOpen={() => setMailboxesOpen(true)}
        action={{ label: t('newMessage'), onClick: () => startCompose('new') }}
      />

      <div className="classic-mail-shell">
        <aside className="classic-mail-sidebar">
          {mailboxNavigation()}
        </aside>

        <div className="classic-mail-main">
          <div className="classic-mail-section-heading">
            <h2>{folderTitle}</h2>
            <span>{folder === 'drafts' ? visibleDrafts.length : visibleThreads.length}</span>
          </div>

          <div className="classic-mail-search">
            <div className="classic-mail-search-row">
              <div className="relative flex-1 classic-mail-subject-search">
                <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchSubject')} aria-label={t('searchSubject')} className="ps-9 pe-10" />
                {query && <button type="button" className="classic-mail-clear-subject" onClick={() => setQuery('')} aria-label={L('Clear subject search', 'مسح البحث بالموضوع')}><XCircle size={16} /></button>}
              </div>
              <Button
                size="sm"
                variant={showAdvanced ? 'secondary' : 'subtle'}
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                aria-controls="classic-mail-advanced-search"
                className="classic-mail-filter classic-mail-desktop-filter"
              >
                <SlidersHorizontal size={15} /> {t('advancedSearch')}
              </Button>
              <button type="button" className={cx('classic-mail-mobile-filter', filterCount > 0 && 'classic-mail-mobile-filter-on')} onClick={() => setMobileFiltersOpen(true)} aria-label={L('Message filters', 'فلاتر الرسائل')} aria-haspopup="dialog" aria-expanded={mobileFiltersOpen}>
                <SlidersHorizontal size={19} aria-hidden="true" />
                {filterCount > 0 && <span aria-hidden="true">{filterCount}</span>}
              </button>
            </div>

            {/* Unread filter (Concept Note 6/17) — sits right under the search field. */}
            <div className="classic-mail-unread-filter classic-mail-desktop-unread">
              <span className={cx('classic-mail-unread-label', unreadOnly && 'classic-mail-unread-label-on')}>
                <MailOpen size={14} /> {L('Unread only', 'غير المقروءة فقط')}
              </span>
              <Toggle checked={unreadOnly} onChange={setUnreadOnly} label={L('Show unread messages only', 'عرض الرسائل غير المقروءة فقط')} />
            </div>

            {showAdvanced && (
              <div id="classic-mail-advanced-search" className="classic-mail-advanced classic-mail-desktop-advanced glass-card">
                {advancedSearchFields}
                {searchActive && (
                  <button type="button" onClick={clearSearch} className="text-xs font-semibold text-gate-600 hover:underline">
                    {L('Clear search', 'مسح البحث')}
                  </button>
                )}
              </div>
            )}
          </div>

          {filterCount > 0 && <div className="classic-mail-mobile-applied">
            <span>{L(resultCount + (folder === 'drafts' ? ' drafts' : ' conversations'), resultCount + (folder === 'drafts' ? ' مسودات' : ' محادثات'))}</span>
            <button type="button" onClick={clearFilters} aria-label={L('Clear message filters', 'مسح فلاتر الرسائل')}>
              {unreadOnly && filterCount === 1 ? L('Unread only', 'غير المقروءة فقط') : L(filterCount + ' filters', filterCount + ' فلاتر')}<XCircle size={14} aria-hidden="true" />
            </button>
          </div>}

          {folder === 'drafts' ? (
            visibleDrafts.length === 0 ? (
              <EmptyState title={t('drafts')} subtitle={L('No drafts yet.', 'لا توجد مسودات بعد.')} />
            ) : (
              <div className="classic-mail-list">
                {visibleDrafts.map((d) => {
                  const owner = resolve(d.owner)
                  const firstTo = d.to[0] ? resolve(d.to[0]).displayName : L('(no recipients)', '(بدون مستلمين)')
                  return (
                    <div key={d.id} className="classic-mail-row">
                      <button type="button" onClick={() => openDraft(d)} className="classic-mail-open">
                        <span className="classic-mail-avatar"><Avatar name={owner.displayName} color={owner.color} size={36} square={owner.isVirtual} photo={owner.photo} /></span>
                        <span className="classic-mail-row-content">
                          <span className="classic-mail-row-meta"><strong>{L('To', 'إلى')}: {firstTo}{d.to.length > 1 ? ` +${d.to.length - 1}` : ''}</strong><time>{relativeTime(d.updatedAt, lang)}</time></span>
                          <span className="classic-mail-row-subject"><span>{d.subject || L('(no subject)', '(بدون موضوع)')}</span><Badge tone="amber">{t('draft')}</Badge></span>
                          <span className="classic-mail-row-preview">{d.body}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => deleteDraft(d.id)} className="classic-mail-row-action classic-mail-delete" aria-label={t('delete')}><Trash2 size={16} /></button>
                    </div>
                  )
                })}
              </div>
            )
          ) : visibleThreads.length === 0 ? (
            <EmptyState
              title={folderTitle}
              subtitle={searchActive || unreadOnly ? L('No matching messages.', 'لا توجد رسائل مطابقة.') : emptyText[folder] ?? L('No messages here.', 'لا توجد رسائل هنا.')}
            />
          ) : (
            <div className="classic-mail-list">
              {visibleThreads.map((th) => {
                const other = resolve(otherParty(th.latest))
                const unread = th.msgs.some(receivedUnread)
                const starred = th.msgs.some(isStarred)
                const scheduled = folder === 'scheduled'
                return (
                  <div key={th.threadId} className={cx('classic-mail-row', unread && 'classic-mail-row-unread')}>
                    <button type="button" onClick={() => openThreadDetail(th)} className="classic-mail-open">
                      <span className="classic-mail-avatar"><Avatar name={other.displayName} color={other.color} size={36} square={other.isVirtual} photo={other.photo} /></span>
                      <span className="classic-mail-row-content">
                        <span className="classic-mail-row-meta">
                          <strong>{fromMe(th.latest) && folder !== 'inbox' ? `${L('To', 'إلى')}: ` : ''}{other.displayName}</strong>
                          <time>{scheduled ? formatDateTime(sentAt(th.latest), lang) : relativeTime(sentAt(th.latest), lang)}</time>
                        </span>
                        <span className="classic-mail-row-subject">
                          <span>{th.subject}</span>
                          {unread && <i className="classic-mail-unread-dot" aria-label={L('Unread', 'غير مقروءة')} />}
                          {scheduled && <Badge tone="gate"><CalendarClock size={10} /> {L('Scheduled', 'مجدولة')}</Badge>}
                          {th.msgs.length > 1 && <Badge tone="slate">{th.msgs.length}</Badge>}
                        </span>
                        <span className="classic-mail-row-preview">{th.latest.body}</span>
                      </span>
                    </button>
                    {scheduled ? (
                      <button type="button" onClick={() => { cancelScheduled(th.latest.id); setToast(L('Scheduled message deleted.', 'حُذفت الرسالة المجدولة.')) }} className="classic-mail-row-action classic-mail-delete" aria-label={L('Delete scheduled message', 'حذف الرسالة المجدولة')} title={L('Delete', 'حذف')}><Trash2 size={16} /></button>
                    ) : folder !== 'trash' ? (
                      <button type="button" onClick={() => { const on = !starred; th.msgs.forEach((m) => { if (on ? m.id === th.latest.id : isStarred(m)) toggleStarMessage(m.id, ownedParticipant(m), on) }) }} className={cx('classic-mail-row-action', starred && 'classic-mail-starred')} aria-label={starred ? t('unstar') : t('star')}><Star size={16} fill={starred ? 'currentColor' : 'none'} /></button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <MobileMailboxSheet open={mailboxesOpen} onClose={() => setMailboxesOpen(false)}>
        {mailboxNavigation(true)}
      </MobileMailboxSheet>

      <Sheet open={mobileFiltersOpen} onClose={() => setMobileFiltersOpen(false)} title={L('Message filters', 'فلاتر الرسائل')} className="classic-mail-filters-dialog" footer={
        <div className="classic-mail-filter-footer">
          <Button variant="subtle" onClick={clearFilters} disabled={!filterCount}>{L('Clear filters', 'مسح الفلاتر')}</Button>
          <Button onClick={() => setMobileFiltersOpen(false)}>{L('Show results', 'عرض النتائج')}<span className="classic-mail-filter-result-count">{resultCount}</span></Button>
        </div>
      }>
        <div className="classic-mail-unread-filter">
          <span className={cx('classic-mail-unread-label', unreadOnly && 'classic-mail-unread-label-on')}><MailOpen size={16} />{L('Unread only', 'غير المقروءة فقط')}</span>
          <Toggle checked={unreadOnly} onChange={setUnreadOnly} label={L('Show unread messages only', 'عرض الرسائل غير المقروءة فقط')} />
        </div>
        <div className="classic-mail-advanced">{advancedSearchFields}</div>
      </Sheet>

      {toast && <div className="classic-mail-toast" role="status">{toast}</div>}

      {activeThread && (
        <ThreadSheet
          thread={activeThread}
          folder={folder}
          keys={keys}
          now={now}
          onClose={() => setOpenThread(null)}
          onReply={() => startCompose('reply', activeThread.latest)}
          onReplyAll={() => startCompose('replyAll', activeThread.latest)}
          onForward={() => startCompose('forward', activeThread.latest)}
          onMove={() => setMoveThread(activeThread)}
          onDelete={() => deleteThread(activeThread)}
          onRestore={() => restoreThread(activeThread)}
          onPurge={() => purgeThread(activeThread)}
          onMarkUnread={() => markThreadUnread(activeThread)}
          onCancelScheduled={(id) => { cancelScheduled(id); setOpenThread(null); setToast(L('Scheduled message deleted.', 'حُذفت الرسالة المجدولة.')) }}
          onToggleStar={(id) => { const m = messages.find((x) => x.id === id); toggleStarMessage(id, m ? ownedParticipant(m) : undefined) }}
          isStarred={isStarred}
          canReply={can('msg.reply')}
          canReplyAll={can('msg.replyAll')}
          canForward={can('msg.forward')}
          canDelete={active.kind === 'normal' || can('msg.delete') || can('msg.delete', 'delete')}
          canMove={can('msg.move')}
        />
      )}

      {moveThread && (
        <Sheet open onClose={() => setMoveThread(null)} title={t('moveToLabel')}>
          <div className="py-2">
            <p className="mb-3 text-xs leading-relaxed text-slate-500">
              {L('The conversation moves to the label you pick and leaves its current place.', 'تنتقل المحادثة إلى التصنيف الذي تختاره وتغادر مكانها الحالي.')}
            </p>
            <button
              type="button"
              onClick={() => setLabelModal({ mode: 'create', assignTo: moveThread })}
              className="mb-2 inline-flex items-center gap-1.5 rounded-2xl border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-50"
            >
              <Plus size={14} /> {t('newLabel')}
            </button>
            {moveThread.msgs.some(labeled) && (
              <button type="button" onClick={() => moveThreadTo(moveThread, null)} className="mb-2 flex w-full items-center gap-2 rounded-2xl py-2 px-3 text-start text-sm text-slate-700 hover:bg-gate-50">
                <InboxIcon size={15} className="shrink-0 text-gate-500" /> {L('Back to mailbox (remove label)', 'العودة إلى صندوق البريد (إزالة التصنيف)')}
              </button>
            )}
            {labelTree.length === 0 ? (
              <EmptyState title={t('noLabels')} />
            ) : (
              <div className="space-y-1">
                {labelTree.map(({ label, depth }) => {
                  const here = moveThread.msgs.some((m) => myLabelOf(m).includes(label.id))
                  return (
                    <button
                      key={label.id}
                      type="button"
                      disabled={here}
                      onClick={() => moveThreadTo(moveThread, label.id)}
                      style={{ paddingInlineStart: 12 + depth * 16 }}
                      className={cx('flex w-full items-center gap-2 rounded-2xl py-2 pe-3 text-start text-sm transition', here ? 'cursor-default text-slate-400' : 'text-slate-700 hover:bg-gate-50')}
                    >
                      <Tag size={15} className="shrink-0 text-gate-500" />
                      <span className="min-w-0 flex-1 truncate">{label.name}</span>
                      {here && <Badge tone="gate">{L('Here', 'هنا')}</Badge>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </Sheet>
      )}

      {labelModal && (
        <LabelModal
          mode={labelModal.mode}
          initialName={labelModal.mode === 'rename' ? labelModal.label.name : ''}
          labels={myLabels}
          excludeId={labelModal.mode === 'rename' ? labelModal.label.id : undefined}
          onSubmit={submitLabelModal}
          onClose={() => setLabelModal(null)}
          isRtl={isRtl}
          t={t}
        />
      )}

      {compose && (
        <MessageComposer
          key={compose.draft ? `draft:${compose.draft.id}` : `${compose.mode}:${compose.source?.id ?? 'new'}`}
          mode={compose.mode}
          source={compose.source}
          draft={compose.draft}
          me={compose.me}
          onClose={() => setCompose(null)}
          onSent={({ scheduled }) => setToast(scheduled ? L('Message scheduled.', 'تمت جدولة الرسالة.') : L('Message sent.', 'تم إرسال الرسالة.'))}
        />
      )}
    </div>
  )
}

// ── Label create / rename modal ─────────────────────────────────────────────────
function LabelModal({
  mode,
  initialName,
  labels,
  excludeId,
  onSubmit,
  onClose,
  isRtl,
  t,
}: {
  mode: 'create' | 'rename'
  initialName: string
  labels: Label[]
  excludeId?: string
  onSubmit: (name: string, parentId: string | null) => void
  onClose: () => void
  isRtl: boolean
  t: (k: string) => string
}) {
  const [name, setName] = useState(initialName)
  const [parentId, setParentId] = useState<string>('')
  const tree = useMemo(() => flattenLabels(labels), [labels])
  const submit = () => {
    if (!name.trim()) return
    onSubmit(name.trim(), parentId || null)
  }
  return (
    <Modal open onClose={onClose}>
      <h2 className="mb-4 text-base font-bold text-slate-800">{mode === 'rename' ? L2(isRtl, 'Rename label', 'إعادة تسمية التصنيف') : t('newLabel')}</h2>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label={t('labelName')} required>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {mode === 'create' && tree.length > 0 && (
          <Field label={t('parentLabel')}>
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">—</option>
              {tree
                .filter(({ label }) => label.id !== excludeId)
                .map(({ label, depth }) => (
                  <option key={label.id} value={label.id}>{`${' '.repeat(depth * 2)}${label.name}`}</option>
                ))}
            </Select>
          </Field>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="subtle" full onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" full disabled={!name.trim()}>{mode === 'rename' ? t('save') : t('add')}</Button>
        </div>
      </form>
    </Modal>
  )
}

// ── Thread detail ──────────────────────────────────────────────────────────────
/**
 * Concept Note 6/17 layout:
 *  original message → subject (title, once), sender address, date & time,
 *  recipients To → Cc → Bcc, then the body;
 *  each reply      → sender address, date & time, its own recipients, body.
 * The subject is never repeated or changed in replies.
 */
function ThreadSheet({
  thread,
  folder,
  keys,
  now,
  onClose,
  onReply,
  onReplyAll,
  onForward,
  onMove,
  onDelete,
  onRestore,
  onPurge,
  onMarkUnread,
  onCancelScheduled,
  onToggleStar,
  isStarred,
  canReply,
  canReplyAll,
  canForward,
  canDelete,
  canMove,
}: {
  thread: Thread
  folder: Folder
  keys: Set<string>
  now: number
  onClose: () => void
  onReply: () => void
  onReplyAll: () => void
  onForward: () => void
  onMove: () => void
  onDelete: () => void
  onRestore: () => void
  onPurge: () => void
  onMarkUnread: () => void
  onCancelScheduled: (messageId: string) => void
  onToggleStar: (messageId: string) => void
  isStarred: (m: Message) => boolean
  canReply: boolean
  canReplyAll: boolean
  canForward: boolean
  canDelete: boolean
  canMove: boolean
}) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => L2(isRtl, en, ar)
  const resolve = useResolveActor()
  const latest = thread.latest
  const inTrash = folder === 'trash'
  const isScheduledView = folder === 'scheduled'
  const pendingLatest = !isDelivered(latest, now)
  const replyBlocked = latest.system || pendingLatest

  const addr = (r: ActorRef) => {
    const info = resolve(r)
    return info.address || info.displayName
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={thread.subject || L('(no subject)', '(بدون موضوع)')}
      className="classic-mail-thread-dialog"
      footer={
        <div className="classic-mail-thread-actions">
          {inTrash ? (
            <>
              <Button size="sm" variant="secondary" onClick={onRestore}><RotateCcw size={15} /> {L('Restore', 'استعادة')}</Button>
              <Button size="sm" variant="danger" onClick={onPurge}><XCircle size={15} /> {L('Delete forever', 'حذف نهائي')}</Button>
            </>
          ) : isScheduledView ? (
            <Button size="sm" variant="danger" onClick={() => onCancelScheduled(latest.id)}><Trash2 size={15} /> {L('Delete scheduled message', 'حذف الرسالة المجدولة')}</Button>
          ) : (
            <>
              <Button size="sm" variant="secondary" disabled={!canReply || replyBlocked} onClick={onReply}><Reply size={15} /> {t('reply')}</Button>
              <Button size="sm" variant="secondary" disabled={!canReplyAll || replyBlocked} onClick={onReplyAll}><ReplyAll size={15} /> {t('replyAll')}</Button>
              <Button size="sm" variant="subtle" disabled={!canForward || latest.system || pendingLatest} onClick={onForward}><ForwardIcon size={15} /> {t('forward')}</Button>
              {canMove && <Button size="sm" variant="subtle" onClick={onMove}><FolderInput size={15} /> {t('move')}</Button>}
              <Button size="sm" variant="subtle" onClick={onMarkUnread}><MailOpen size={15} /> {L('Mark as unread', 'تعليم كغير مقروءة')}</Button>
              <Button size="sm" variant="subtle" disabled={!canDelete} onClick={onDelete} className="classic-mail-action-delete"><Trash2 size={15} /> {t('delete')}</Button>
            </>
          )}
        </div>
      }
    >
      <div className="classic-mail-thread">
        {thread.msgs.map((m, i) => {
          const mine = keys.has(actorKey(m.from))
          const starred = isStarred(m)
          const from = resolve(m.from)
          const pend = !isDelivered(m, now)
          return (
            <article key={m.id} className={cx('classic-mail-msg', mine && 'classic-mail-msg-mine', i === 0 && 'classic-mail-msg-original')}>
              <header className="classic-mail-msg-head">
                <Avatar name={from.displayName} color={from.color} size={34} square={from.isVirtual} photo={from.photo} />
                <div className="classic-mail-msg-sender">
                  <bdi className="classic-mail-msg-address">{addr(m.from)}</bdi>
                  <time className="classic-mail-msg-time" dateTime={sentAt(m)}>
                    {pend ? `${L('Scheduled for', 'مجدولة في')} ` : ''}{formatDateTime(sentAt(m), lang)}
                  </time>
                </div>
                {m.system && <Badge tone="slate">{L('System', 'نظامي')}</Badge>}
                {!inTrash && (
                  <button type="button" onClick={() => onToggleStar(m.id)} className={cx('classic-mail-msg-star', starred && 'classic-mail-starred')} aria-label={starred ? t('unstar') : t('star')}>
                    <Star size={15} fill={starred ? 'currentColor' : 'none'} />
                  </button>
                )}
              </header>
              <dl className="classic-mail-msg-recipients">
                <RecipientLine label={t('to')} refs={m.to} addr={addr} />
                <RecipientLine label={t('cc')} refs={m.cc} addr={addr} />
                {/* Bcc is part of the recipient list on the SENDER's side only. */}
                {mine && <RecipientLine label={t('bcc')} refs={m.bcc} addr={addr} />}
              </dl>
              {CONCEPT_16_ENABLED && m.idgatePassId && <IDGatePassCard passId={m.idgatePassId} />}
              <div className="classic-mail-msg-body">{m.body}</div>
              {m.attachments && m.attachments.length > 0 && (
                <div className="classic-mail-msg-attachments">
                  {m.attachments.map((a) => <AttachmentChip key={a.id} att={a} openLabel={t('openAttachment')} />)}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </Sheet>
  )
}

function RecipientLine({ label, refs, addr }: { label: string; refs?: ActorRef[]; addr: (r: ActorRef) => string }) {
  if (!refs || refs.length === 0) return null
  return (
    <div className="classic-mail-msg-recipient-line">
      <dt>{label}:</dt>
      <dd>
        {refs.map((r, i) => (
          <span key={actorKey(r)}>
            <bdi>{addr(r)}</bdi>
            {i < refs.length - 1 ? '، ' : ''}
          </span>
        ))}
      </dd>
    </div>
  )
}

function AttachmentChip({ att, openLabel }: { att: AttachmentMeta; openLabel: string }) {
  if (att.dataUrl && att.type.startsWith('image/')) {
    return (
      <a href={att.dataUrl} target="_blank" rel="noreferrer" download={att.name} title={openLabel}>
        <img src={att.dataUrl} alt={att.name} className="h-16 w-16 rounded-xl object-cover ring-1 ring-black/5 transition hover:ring-2 hover:ring-gate-300" />
      </a>
    )
  }
  const content = (
    <>
      <FileText size={13} />
      <span className="classic-mail-attachment-name">{att.name}</span>
      <span className="classic-mail-attachment-size text-slate-400">{humanSize(att.size)}</span>
    </>
  )
  const cls = 'classic-mail-attachment inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium bg-white text-slate-600 ring-1 ring-slate-200'
  if (att.dataUrl) {
    return (
      <a href={att.dataUrl} target="_blank" rel="noreferrer" download={att.name} title={openLabel} className={cx(cls, 'transition hover:brightness-95')}>
        {content}
      </a>
    )
  }
  return <span className={cls}>{content}</span>
}
