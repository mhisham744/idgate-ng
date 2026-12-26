import { useNavigate, useSearchParams } from 'react-router-dom'
import { idgateNoteTypeLabel } from '@/lib/idgateNotes'
import { useEffect, useMemo, useState } from 'react'
import '@/classic-communications.css'
import {
  Check,
  X as XIcon,
  HelpCircle,
  CheckCheck,
  Lock,
  LockOpen,
  Ban,
  Pencil,
  Search,
  SlidersHorizontal,
  FileText,
  Send,
  PenLine,
  Wallet,
  BadgeCheck,
  Download,
  Inbox as InboxIcon,
  MailOpen,
  CalendarClock,
  BriefcaseBusiness,
} from 'lucide-react'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { actorKey, formatDate, relativeTime, uid } from '@/lib/identity'
import { ActorLine, useResolveActor } from '@/components/identity'
import { ReceiptCard } from '@/components/ReceiptCard'
import { MobileMailboxToolbar, MobileMailboxSheet, MailboxFolderButton } from '@/components/MobileMailboxToolbar'
import { NOTE_KIND_LABELS, RATING_LABELS, RATING_ORDER, EVAL_TYPE_LABELS, ASSESSMENT_TYPE_OPTIONS, assessmentTypeLabel, PAY_METHOD_LABELS, PAY_NOW_ENABLED } from '@/data/reference'
import type { EvalType } from '@/data/reference'
import { useInboxScopeKeys } from '@/lib/userScope'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { hasCompleteAssessment, isAssessmentPastDeadline, isNoteClosed, isNotResponded, noteNeedsAttention, notificationHasUnseen } from '@/lib/notifications'
import { assessmentSummary, downloadNoteWorkbook, recipientStatusLabel } from '@/lib/noteExport'
import { VacancyLog } from '@/screens/Vacancies'
import { GENESIS_HASH, credentialPayload, hashObject, makeSerial, receiptPayload, simulatedSignature } from '@/lib/crypto'
import {
  Button,
  Badge,
  Field,
  Input,
  Textarea,
  Select,
  EmptyState,
  Sheet,
  cx,
} from '@/ui/primitives'
import type {
  ActorRef,
  AttachmentMeta,
  NoteKind,
  NoteRecipient,
  NoteStatus,
  NoteThreadEntry,
  Notification,
  RatingKey,
} from '@/types'

const L = (isRtl: boolean, en: string, ar: string) => (isRtl ? ar : en)

/** Assessment note kinds (valuation/voting/election) — reaction is a rating or a ballot, not accept/reject. */
const ASSESSMENT_KINDS: NoteKind[] = ['valuation', 'voting', 'election']
const isAssessment = (k: NoteKind) => ASSESSMENT_KINDS.includes(k)
const isBallotKind = (k: NoteKind) => k === 'voting' || k === 'election'

function humanSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

const STATUS_TONE: Record<NoteStatus, 'slate' | 'green' | 'amber' | 'red' | 'teal'> = {
  pending: 'amber',
  accepted: 'green',
  rejected: 'red',
  clarify: 'teal',
  closed: 'slate',
}

function statusLabel(s: NoteStatus, isRtl: boolean): string {
  const map: Record<NoteStatus, [string, string]> = {
    pending: ['Pending', 'قيد الانتظار'],
    accepted: ['Accepted', 'مقبول'],
    rejected: ['Rejected', 'مرفوض'],
    clarify: ['Clarify', 'توضيح'],
    closed: ['Closed', 'مغلق'],
  }
  const [en, ar] = map[s]
  return L(isRtl, en, ar)
}

/** Newest activity timestamp across the envelope and all threads (for sorting). */
function lastActivity(n: Notification): string {
  let t = n.createdAt
  for (const rc of n.recipients ?? [])
    for (const e of rc.thread) if (e.at > t) t = e.at
  return t
}

// ── Classification folders (left rail) ──────────────────────────────────────────
type Folder = 'inbox' | 'sent' | 'received' | 'pending' | 'accepted' | 'rejected' | 'closed' | 'freeze' | 'vacancies'
const FOLDERS: { key: Folder; labelKey: string }[] = [
  { key: 'inbox', labelKey: 'inbox' },
  { key: 'sent', labelKey: 'sent' },
  { key: 'received', labelKey: 'received' },
  { key: 'pending', labelKey: 'pending' },
  { key: 'accepted', labelKey: 'accepted' },
  { key: 'rejected', labelKey: 'rejected' },
  { key: 'closed', labelKey: 'closed' },
  { key: 'freeze', labelKey: 'freeze' },
  { key: 'vacancies', labelKey: 'vacancyLog' },
]
const FOLDER_ICONS: Record<Folder, typeof InboxIcon> = { inbox: InboxIcon, sent: Send, received: MailOpen, pending: CalendarClock, accepted: Check, rejected: XIcon, closed: CheckCheck, freeze: Lock, vacancies: BriefcaseBusiness }
const STATUS_FOLDERS: Record<string, NoteStatus> = {
  pending: 'pending',
  accepted: 'accepted',
  rejected: 'rejected',
  closed: 'closed',
}

/** The empty advanced-search criteria. */
interface AdvCriteria {
  tool: '' | 'notification' | 'valuation' | 'voting' | 'election'
  toolType: string // '' | `kind:<NoteKind>` | `eval:<EvalType>`
  from: string
  to: string
  subject: string
  targetDate: string
  dateFrom: string
  dateTo: string
  venue: string
}
const EMPTY_ADV: AdvCriteria = {
  tool: '',
  toolType: '',
  from: '',
  to: '',
  subject: '',
  targetDate: '',
  dateFrom: '',
  dateTo: '',
  venue: '',
}
const advActive = (c: AdvCriteria) => Object.values(c).some((v) => v !== '')

export function Notifications() {
  const { t, lang, isRtl } = useLang()
  const resolve = useResolveActor()
  const navigate = useNavigate()

  const active = useStore((s) => s.active)
  const notifications = useStore((s) => s.notifications)

  const [openId, setOpenId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedFolder = searchParams.get('folder')
  const [folder, setFolder] = useState<Folder>(() => FOLDERS.some(f => f.key === requestedFolder) ? requestedFolder as Folder : 'inbox')
  useEffect(() => { if (FOLDERS.some(f => f.key === requestedFolder)) setFolder(requestedFolder as Folder) }, [requestedFolder])
  const [advOpen, setAdvOpen] = useState(false)
  const [adv, setAdv] = useState<AdvCriteria>(EMPTY_ADV)
  const [mailboxesOpen, setMailboxesOpen] = useState(false)
  useEffect(() => { setMailboxesOpen(false); setAdvOpen(false) }, [active ? actorKey(active) : ''])

  // The set of identities that count as "me" for the inbox (per the scope setting).
  const topBarScope = CONCEPT_17_ENABLED && searchParams.get('scope') === 'all'
  const keys = useInboxScopeKeys(topBarScope ? 'all' : undefined)
  const requestedNote = CONCEPT_17_ENABLED ? searchParams.get('note') : null
  useEffect(() => {
    // A deep link is only a selection; it never grants access to someone else's thread.
    if (requestedNote && notifications.some(n => n.id === requestedNote &&
      (keys.has(actorKey(n.from)) || (n.recipients ?? []).some(rc => keys.has(actorKey(rc.ref)))))) setOpenId(requestedNote)
  }, [requestedNote, keys, notifications])

  // Resolved name + address of an actor, lowercased, for substring matching.
  const resolveText = (r: ActorRef) => {
    const info = resolve(r)
    return `${info.displayName} ${info.address ?? ''}`.toLowerCase()
  }

  // Base set: notes I sent or received, newest activity first.
  const mine = useMemo(
    () =>
      notifications
        .filter((n) => keys.has(actorKey(n.from)) || (n.recipients ?? []).some((rc) => keys.has(actorKey(rc.ref))))
        .sort((a, b) => lastActivity(b).localeCompare(lastActivity(a))),
    [notifications, keys],
  )

  // An open response or an unread update needs attention, including terminal notes.
  const inboxPending = useMemo(
    () =>
      mine.filter((n) => {
        const recipientKeys = new Set((n.recipients ?? []).filter(recipient => keys.has(actorKey(recipient.ref))).map(recipient => actorKey(recipient.ref)))
        return recipientKeys.size > 0 && noteNeedsAttention(n, recipientKeys)
      }).length,
    [mine, keys],
  )
  const sentUnread = useMemo(() => mine.filter(note => keys.has(actorKey(note.from)) && notificationHasUnseen(note, new Set([actorKey(note.from)]))).length, [mine, keys])

  const matchesFolder = (n: Notification, targetFolder: Folder = folder): boolean => {
    const isSender = keys.has(actorKey(n.from))
    const myRecipients = (n.recipients ?? []).filter(recipient => keys.has(actorKey(recipient.ref)))
    switch (targetFolder) {
      case 'inbox':
      case 'received':
        return myRecipients.length > 0
      case 'sent':
        return isSender
      case 'freeze':
        return n.frozen === true
      case 'vacancies':
        return false
      default: {
        const s = STATUS_FOLDERS[targetFolder]
        const asRecipient = myRecipients.some(recipient => recipient.status === s)
        const asSender = isSender && (n.recipients ?? []).some((rc) => rc.status === s)
        return asRecipient || asSender
      }
    }
  }

  const matchesAdvanced = (n: Notification): boolean => {
    if (adv.tool) {
      const assessment = n.kind === 'valuation' || n.kind === 'voting' || n.kind === 'election'
      if (adv.tool === 'notification' ? assessment : n.kind !== adv.tool) return false
    }
    if (adv.toolType) {
      if (adv.toolType.startsWith('kind:')) {
        if (n.kind !== adv.toolType.slice(5)) return false
      } else if (adv.toolType.startsWith('eval:')) {
        if (n.evalType !== adv.toolType.slice(5)) return false
      }
    }
    if (adv.from.trim() && !resolveText(n.from).includes(adv.from.trim().toLowerCase())) return false
    if (adv.to.trim()) {
      const q = adv.to.trim().toLowerCase()
      if (!(n.recipients ?? []).some((rc) => resolveText(rc.ref).includes(q))) return false
    }
    if (adv.subject.trim() && !n.subject.toLowerCase().includes(adv.subject.trim().toLowerCase())) return false
    if (adv.venue.trim() && !(n.targetVenue ?? '').toLowerCase().includes(adv.venue.trim().toLowerCase())) return false
    const d = n.targetDate ? n.targetDate.slice(0, 10) : ''
    if (adv.targetDate && d !== adv.targetDate) return false
    if (adv.dateFrom && (!d || d < adv.dateFrom)) return false
    if (adv.dateTo && (!d || d > adv.dateTo)) return false
    return true
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return mine
      .filter(n => matchesFolder(n))
      .filter(matchesAdvanced)
      .filter((n) => !q || n.subject.toLowerCase().includes(q))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, folder, adv, query, keys])

  const openNote = openId ? mine.find((n) => n.id === openId) ?? null : null

  const folderLabel = (value: Folder) => value === 'vacancies' ? L(isRtl, 'Vacancy Log', 'سجل الوظائف') : t(FOLDERS.find(item => item.key === value)?.labelKey ?? 'inbox')
  const folderTitle = folderLabel(folder)
  const folderAttention = (value: Folder) => value === 'inbox' ? inboxPending : value === 'sent' ? sentUnread : 0
  const attentionCount = folderAttention(folder)
  const filterCount = Object.values(adv).filter(value => value.trim() !== '').length
  const chooseFolder = (value: Folder) => { setFolder(value); setOpenId(null); setMailboxesOpen(false) }

  if (!active) return null

  return (
    <div className="classic-communications classic-notes-page">
      <header className="classic-communication-heading"><div><h1>{t('notification')}</h1><p>{inboxPending ? L(isRtl, `${inboxPending} need your attention`, `${inboxPending} تحتاج انتباهك`) : L(isRtl, 'Your requests and official correspondence', 'طلباتك ومراسلاتك الرسمية')}</p></div></header>

      <MobileMailboxToolbar
        label={folderTitle}
        icon={FOLDER_ICONS[folder]}
        count={folder === 'vacancies' ? undefined : attentionCount || list.length}
        unread={attentionCount > 0}
        description={folderTitle + (folder === 'vacancies' ? '' : L(isRtl, ': ' + list.length + ' statements' + (attentionCount ? '; ' + attentionCount + ' need attention in this mailbox' : ''), ': ' + list.length + ' إفادات' + (attentionCount ? '؛ ' + attentionCount + ' تحتاج انتباهك في هذا الصندوق' : '')))}
        open={mailboxesOpen}
        onOpen={() => setMailboxesOpen(true)}
        action={{ label: L(isRtl, 'Create statement in Tools', 'إنشاء إفادة في الأدوات'), onClick: () => navigate('/tools') }}
      />

      <div className="classic-notes-shell">
        {/* Desktop keeps its rail; phones use the shared mailbox sheet. */}
        <nav className="classic-note-folders" aria-label={L(isRtl, 'Statement folders', 'مجلدات الإفادات')}>
          {FOLDERS.map((f) => (
            <button type="button" key={f.key} aria-current={folder === f.key ? 'page' : undefined} onClick={() => chooseFolder(f.key)} className={cx('classic-note-folder', folder === f.key && 'classic-note-folder-active')}>
              <span>
                {f.key === 'vacancies' ? L(isRtl, 'Vacancy Log', 'سجل الوظائف') : t(f.labelKey)}
              </span>
              {((f.key === 'inbox' && inboxPending > 0) || (f.key === 'sent' && sentUnread > 0)) && (
                  <span className="classic-mail-folder-count classic-mail-folder-count-unread">
                    {f.key === 'sent' ? sentUnread : inboxPending}
                  </span>
              )}
            </button>
          ))}
        </nav>

        <div className="classic-notes-main">
          {folder === 'vacancies' ? <div className="classic-note-vacancy-log"><VacancyLog /></div> : <>
          {/* Subject search + Advanced */}
          <div className="classic-mail-search-row">
            <div className="relative flex-1 classic-mail-subject-search">
              <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchNotifications')}
                aria-label={t('searchNotifications')}
                className="ps-9 pe-10"
              />
              {query && <button type="button" className="classic-mail-clear-subject" onClick={() => setQuery('')} aria-label={L(isRtl, 'Clear statement search', 'مسح البحث في الإفادات')}><XIcon size={16} /></button>}
            </div>
            <Button
              size="sm"
              variant={advActive(adv) ? 'primary' : 'secondary'}
              onClick={() => setAdvOpen(true)}
              className="classic-mail-filter classic-mail-desktop-filter"
            >
              <SlidersHorizontal size={14} /> {t('advancedSearch')}
            </Button>
            <button type="button" className={cx('classic-mail-mobile-filter', filterCount > 0 && 'classic-mail-mobile-filter-on')} onClick={() => setAdvOpen(true)} aria-label={t('advancedSearch')} aria-haspopup="dialog" aria-expanded={advOpen}>
              <SlidersHorizontal size={19} aria-hidden="true" />
              {filterCount > 0 && <span aria-hidden="true">{filterCount}</span>}
            </button>
          </div>
          {filterCount > 0 && <div className="classic-mail-mobile-applied">
            <span>{L(isRtl, list.length + ' statements', list.length + ' إفادات')}</span>
            <button type="button" onClick={() => setAdv(EMPTY_ADV)} aria-label={L(isRtl, 'Clear statement filters', 'مسح فلاتر الإفادات')}>
              {L(isRtl, filterCount + ' filters', filterCount + ' فلاتر')}<XIcon size={14} aria-hidden="true" />
            </button>
          </div>}

          {list.length === 0 ? (
            <EmptyState
              title={t('notification')}
              subtitle={L(isRtl, 'Nothing here yet.', 'لا يوجد شيء بعد.')}
            />
          ) : (
            <div className="classic-note-list">
              {list.map((n) => (
                <NoteCard
                  key={n.id}
                  note={n}
                  keys={keys}
                  onOpen={() => setOpenId(n.id)}
                  isRtl={isRtl}
                  lang={lang}
                  t={t}
                />
              ))}
            </div>
          )}
          </>}
        </div>
      </div>

      <MobileMailboxSheet open={mailboxesOpen} onClose={() => setMailboxesOpen(false)}>
        <nav aria-label={L(isRtl, 'Statement folders', 'مجلدات الإفادات')} className="classic-mail-folders">
          {FOLDERS.map(item => {
            const attention = folderAttention(item.key)
            const count = item.key === 'vacancies' ? undefined : attention || mine.filter(note => matchesFolder(note, item.key)).length
            return <MailboxFolderButton key={item.key} icon={FOLDER_ICONS[item.key]} label={folderLabel(item.key)} badge={count || undefined} unread={attention > 0} active={folder === item.key} onClick={() => chooseFolder(item.key)} />
          })}
        </nav>
      </MobileMailboxSheet>

      <NoteThreadSheet
        note={openNote}
        keys={keys}
        onClose={() => {
          setOpenId(null)
          if (requestedNote) { const next = new URLSearchParams(searchParams); next.delete('note'); setSearchParams(next, { replace: true }) }
        }}
        resolveName={(r) => resolve(r).displayName}
        isRtl={isRtl}
        lang={lang}
        t={t}
      />

      <AdvancedSearchSheet
        open={advOpen}
        onClose={() => setAdvOpen(false)}
        value={adv}
        onApply={(c) => {
          setAdv(c)
          setAdvOpen(false)
        }}
        onReset={() => {
          setAdv(EMPTY_ADV)
          setAdvOpen(false)
        }}
        isRtl={isRtl}
        lang={lang}
        t={t}
      />
    </div>
  )
}

// ── Advanced multi-field search sheet ───────────────────────────────────────────
const ADV_KIND_OPTIONS: NoteKind[] = ['task', 'calendar', 'offer', 'event', 'training', 'tender', 'other']
const ADV_EVAL_OPTIONS: EvalType[] = Array.from(new Set(Object.values(ASSESSMENT_TYPE_OPTIONS).flat().filter((value): value is EvalType => !!value)))

function AdvancedSearchSheet({
  open,
  onClose,
  value,
  onApply,
  onReset,
  isRtl,
  lang,
  t,
}: {
  open: boolean
  onClose: () => void
  value: AdvCriteria
  onApply: (c: AdvCriteria) => void
  onReset: () => void
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const [draft, setDraft] = useState<AdvCriteria>(value)

  useEffect(() => {
    if (open) setDraft(value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = <K extends keyof AdvCriteria>(k: K, v: AdvCriteria[K]) => setDraft((d) => ({ ...d, [k]: v }))

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('advancedSearch')}
      className="classic-note-search-dialog"
      footer={
        <div className="flex gap-2">
          <Button full onClick={() => onApply(draft)}>
            {t('search')}
          </Button>
          <Button variant="ghost" onClick={onReset}>
            {t('cancel')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        <Field label={t('tool')}>
          <Select value={draft.tool} onChange={(e) => set('tool', e.target.value as AdvCriteria['tool'])}>
            <option value="">{t('allItems')}</option>
            <option value="notification">{t('notificationTool')}</option>
            <option value="valuation">{t('valuation')}</option>
            <option value="voting">{t('voting')}</option>
            <option value="election">{t('election')}</option>
          </Select>
        </Field>

        <Field label={t('toolType')}>
          <Select value={draft.toolType} onChange={(e) => set('toolType', e.target.value)}>
            <option value="">{t('allItems')}</option>
            {ADV_KIND_OPTIONS.map((k) => (
              <option key={`kind:${k}`} value={`kind:${k}`}>
                {bl(NOTE_KIND_LABELS[k], lang)}
              </option>
            ))}
            {ADV_EVAL_OPTIONS.map((e) => (
              <option key={`eval:${e}`} value={`eval:${e}`}>
                {bl(draft.tool === 'valuation' ? assessmentTypeLabel('valuation', e) : EVAL_TYPE_LABELS[e], lang)}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={t('searchFrom')}>
          <Input value={draft.from} onChange={(e) => set('from', e.target.value)} />
        </Field>
        <Field label={t('searchTo')}>
          <Input value={draft.to} onChange={(e) => set('to', e.target.value)} />
        </Field>
        <Field label={t('subject')}>
          <Input value={draft.subject} onChange={(e) => set('subject', e.target.value)} />
        </Field>
        <Field label={t('targetVenue')}>
          <Input value={draft.venue} onChange={(e) => set('venue', e.target.value)} />
        </Field>
        <Field label={t('targetDate')}>
          <Input type="date" value={draft.targetDate} onChange={(e) => set('targetDate', e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('dateFrom')}>
            <Input type="date" value={draft.dateFrom} onChange={(e) => set('dateFrom', e.target.value)} />
          </Field>
          <Field label={t('dateTo')}>
            <Input type="date" value={draft.dateTo} onChange={(e) => set('dateTo', e.target.value)} />
          </Field>
        </div>
      </div>
    </Sheet>
  )
}

// ── Single notification card ─────────────────────────────────────────────────────
function NoteCard({
  note,
  keys,
  onOpen,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  keys: Set<string>
  onOpen: () => void
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const isSender = keys.has(actorKey(note.from))
  const myRec = (note.recipients ?? []).find((rc) => keys.has(actorKey(rc.ref)))

  // Unread dot: sender sees recipient-authored updates; recipient sees sender-authored ones.
  const unread = notificationHasUnseen(note, keys)

  return (
    <button type="button" className={cx('classic-note-card glass-card', unread && 'classic-note-card-unread')} onClick={onOpen}>
      <div className="flex items-start justify-between gap-2">
        <div className="classic-note-card-kinds">
          {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
          <Badge tone="gate">{bl(NOTE_KIND_LABELS[note.kind], lang)}</Badge>
          {note.kind === 'idgate' && note.idgateType && <Badge tone="slate">{idgateNoteTypeLabel(note.idgateType, isRtl)}</Badge>}
          <Badge tone={isSender ? 'violet' : 'teal'}>{isSender ? t('sent') : t('received')}</Badge>
          {note.frozen && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Lock size={11} /> {t('frozen')}
            </span>
          )}
          {note.cancelled && (
            <span className="inline-flex items-center gap-1 text-[11px] text-rose-500">
              <Ban size={11} /> {t('cancelled')}
            </span>
          )}
        </div>
      </div>

      <ActorLine actor={isSender ? (note.recipients?.[0]?.ref ?? note.from) : note.from} size={36} />

      <div>
        <h2 className="classic-note-card-subject">{note.subject}</h2>
        <p className="classic-note-card-preview">{note.body}</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
        <span>{relativeTime(note.createdAt, lang)}</span>
        {note.targetDate && (
          <span className="font-medium text-slate-500">
            {t('targetDate')}: <span dir="ltr">{formatDate(note.targetDate, lang)}</span>
          </span>
        )}
        {note.targetTime && (
          <span className="font-medium text-slate-500">
            {t('targetTime')}: <span dir="ltr">{note.targetTime}</span>
          </span>
        )}
        {note.targetVenue && <span className="font-medium text-slate-500">{t('targetVenue')}: {note.targetVenue}</span>}
      </div>

      {/* Status: received → my own; sent → roll-up across recipients */}
      <div className="flex flex-wrap items-center gap-1.5">
        {isSender ? (
          <StatusRollup recipients={note.recipients ?? []} isRtl={isRtl} />
        ) : myRec ? (
          <Badge tone={STATUS_TONE[myRec.status]}>{recipientStatusLabel(myRec, lang)}</Badge>
        ) : null}
      </div>
    </button>
  )
}

function StatusRollup({ recipients, isRtl }: { recipients: NoteRecipient[]; isRtl: boolean }) {
  const counts = new Map<NoteStatus, number>()
  recipients.filter(rc => !isNotResponded(rc)).forEach((rc) => counts.set(rc.status, (counts.get(rc.status) ?? 0) + 1))
  const notResponded = recipients.filter(isNotResponded).length
  const order: NoteStatus[] = ['pending', 'accepted', 'clarify', 'rejected', 'closed']
  return (
    <>
      {order
        .filter((s) => counts.has(s))
        .map((s) => (
          <Badge key={s} tone={STATUS_TONE[s]}>
            {counts.get(s)} {statusLabel(s, isRtl)}
          </Badge>
        ))}
      {notResponded > 0 && <Badge tone="slate">{notResponded} {L(isRtl, 'Not Respond', 'لم يرد')}</Badge>}
    </>
  )
}

// ── Note conversation / drill-down ──────────────────────────────────────────────
function NoteThreadSheet({
  note,
  keys,
  onClose,
  resolveName,
  isRtl,
  lang,
  t,
}: {
  note: Notification | null
  keys: Set<string>
  onClose: () => void
  resolveName: (r: ActorRef) => string
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const respondNotification = useStore((s) => s.respondNotification)
  const postNoteMessage = useStore((s) => s.postNoteMessage)
  const freezeNotification = useStore((s) => s.freezeNotification)
  const unfreezeNotification = useStore((s) => s.unfreezeNotification)
  const cancelNotification = useStore((s) => s.cancelNotification)
  const messageAllRecipients = useStore((s) => s.messageAllRecipients)
  const editNotification = useStore((s) => s.editNotification)
  const markNotificationRead = useStore((s) => s.markNotificationRead)
  const markNoteThreadRead = useStore((s) => s.markNoteThreadRead)
  const rateNotification = useStore((s) => s.rateNotification)
  const setBallotChoice = useStore((s) => s.setBallotChoice)
  const toggleSectionChoice = useStore((s) => s.toggleSectionChoice)
  const signNoteAccept = useStore((s) => s.signNoteAccept)
  const payNote = useStore((s) => s.payNote)
  const sweepDeadlines = useStore((s) => s.sweepDeadlines)
  const active = useStore((s) => s.active)
  const resolve = useResolveActor()

  const [editing, setEditing] = useState(false)
  const [msgAllOpen, setMsgAllOpen] = useState(false)
  const [msgAllText, setMsgAllText] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [perspective, setPerspective] = useState<{ noteId: string; key: string } | null>(null)

  const availableViews = note ? [note.from, ...(note.recipients ?? []).map(recipient => recipient.ref)]
    .filter((actor, index, actors) => keys.has(actorKey(actor)) && actors.findIndex(other => actorKey(other) === actorKey(actor)) === index) : []
  const activeKey = active ? actorKey(active) : ''
  const preferredKey = perspective?.noteId === note?.id ? perspective?.key : activeKey
  const viewKey = availableViews.some(actor => actorKey(actor) === preferredKey) ? preferredKey : availableViews[0] ? actorKey(availableViews[0]) : ''
  const isSender = !!note && viewKey === actorKey(note.from)
  const myRec = note ? (note.recipients ?? []).find((rc) => actorKey(rc.ref) === viewKey) : undefined
  // The owned identity acting on this note: its sender if I sent it, else my recipient ref.
  const myKey = myRec ? actorKey(myRec.ref) : ''

  // Mark only the identity and private threads actually visible in this view.
  const noteId = note?.id
  const reader = isSender ? note?.from : myRec?.ref
  const readerKey = reader ? actorKey(reader) : ''
  const viewedThreads = isSender ? note?.recipients ?? [] : myRec ? [myRec] : []
  const unreadToken = viewedThreads.flatMap(rc => rc.thread.filter(entry => !(entry.readBy ?? []).includes(readerKey)).map(entry => entry.id)).join('|')
  useEffect(() => { if (noteId) sweepDeadlines() }, [noteId, sweepDeadlines])
  useEffect(() => {
    if (!note || !reader) return
    if (!(note.readBy ?? []).includes(readerKey)) markNotificationRead(note.id, reader)
    viewedThreads.forEach(rc => {
      if (rc.thread.some(entry => !(entry.readBy ?? []).includes(readerKey))) markNoteThreadRead(note.id, actorKey(rc.ref), reader)
    })
    // Read newly arrived entries while their conversation is already open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, readerKey, unreadToken])
  useEffect(() => {
    setEditing(false)
    setMsgAllOpen(false)
    setDownloadError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId])

  if (!note || !reader) return null
  const viewKeys = new Set([readerKey])
  const senderLocked = !!note.cancelled || isNoteClosed(note) || isAssessmentPastDeadline(note)
  const download = async () => {
    if (downloading) return
    setDownloading(true)
    setDownloadError('')
    try {
      await downloadNoteWorkbook(note, resolve, lang)
    } catch {
      setDownloadError(L(isRtl, 'The report could not be downloaded. Please try again.', 'تعذر تنزيل التقرير. يرجى المحاولة مرة أخرى.'))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Sheet open={!!note} onClose={onClose} title={note.subject} className="classic-note-thread-dialog">
      <div className="space-y-4 pb-2">
        {availableViews.length > 1 && <Field label={L(isRtl, 'View as', 'العرض بصفة')}>
          <Select value={viewKey} onChange={event => setPerspective({ noteId: note.id, key: event.target.value })}>
            {availableViews.map(actor => <option key={actorKey(actor)} value={actorKey(actor)}>{resolveName(actor)} — {actorKey(actor) === actorKey(note.from) ? t('sent') : t('received')}</option>)}
          </Select>
        </Field>}
        {/* Envelope */}
        <div className="space-y-2 rounded-2xl bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <Badge tone="gate">{bl(NOTE_KIND_LABELS[note.kind], lang)}</Badge>
          {note.kind === 'idgate' && note.idgateType && <Badge tone="slate">{idgateNoteTypeLabel(note.idgateType, isRtl)}</Badge>}
            {note.frozen && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Lock size={12} /> {t('frozen')}
              </span>
            )}
            {note.cancelled && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500">
                <Ban size={12} /> {t('cancelled')}
              </span>
            )}
          </div>
          <ActorLine actor={note.from} size={32} />
          {note.body && <p className="whitespace-pre-wrap text-sm text-slate-700">{note.body}</p>}
          {isAssessment(note.kind) && note.evalType && (
            <Badge tone="violet">{bl(assessmentTypeLabel(note.kind, note.evalType as EvalType), lang)}</Badge>
          )}
          {note.ballot && note.ballot.length > 0 && (
            <ol className="ms-4 list-decimal space-y-0.5 text-sm text-slate-700">
              {note.ballot.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {note.targetDate && (
              <span>
                {t('targetDate')}: <span dir="ltr">{formatDate(note.targetDate, lang)}</span>
              </span>
            )}
            {note.targetTime && (
              <span>
                {t('targetTime')}: <span dir="ltr">{note.targetTime}</span>
              </span>
            )}
            {note.targetVenue && (
              <span>
                {t('targetVenue')}: <span>{note.targetVenue}</span>
              </span>
            )}
          </div>
          {note.attachments && note.attachments.length > 0 && <AttachmentList items={note.attachments} />}
        </div>

        {/* Sender controls */}
        {isSender && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={senderLocked || !!note.frozen} onClick={() => setEditing((v) => !v)}>
              <Pencil size={14} /> {L(isRtl, 'Edit', 'تعديل')}
            </Button>
            <Button size="sm" variant="secondary" disabled={senderLocked} onClick={() => note.frozen ? unfreezeNotification(note.id) : freezeNotification(note.id)}>
              {note.frozen ? <LockOpen size={14} /> : <Lock size={14} />} {note.frozen ? t('unfreeze') : t('freeze')}
            </Button>
            <Button size="sm" variant="secondary" disabled={senderLocked || !!note.frozen} onClick={() => { setMsgAllText(''); setMsgAllOpen(true) }}>
              <Send size={14} /> {t('messageAll')}
            </Button>
            <Button size="sm" variant="danger" disabled={senderLocked} onClick={() => cancelNotification(note.id)}>
              <Ban size={14} /> {t('cancel')}
            </Button>
            <Button size="sm" variant="secondary" disabled={downloading} onClick={download}>
              <Download size={14} /> {downloading ? L(isRtl, 'Preparing…', 'جارٍ التحضير…') : L(isRtl, 'Download', 'تنزيل')}
            </Button>
          </div>
        )}
        {downloadError && <p role="alert" className="text-sm text-rose-600">{downloadError}</p>}

        <Sheet
          open={msgAllOpen && !senderLocked && !note.frozen}
          onClose={() => setMsgAllOpen(false)}
          title={t('messageAll')}
          footer={
            <Button
              full
              disabled={!msgAllText.trim() || senderLocked || !!note.frozen}
              onClick={() => {
                messageAllRecipients(note.id, msgAllText)
                setMsgAllOpen(false)
                setMsgAllText('')
              }}
            >
              <Send size={16} /> {t('send')}
            </Button>
          }
        >
          <div className="space-y-2 py-1">
            <p className="text-[12px] text-slate-500">{t('messageAllHint')}</p>
            <Textarea rows={5} value={msgAllText} onChange={(e) => setMsgAllText(e.target.value)} />
          </div>
        </Sheet>

        {isSender && editing && !senderLocked && !note.frozen && (
          <EditForm
            note={note}
            onSave={(patch) => {
              editNotification(note.id, patch)
              setEditing(false)
            }}
            onCancel={() => setEditing(false)}
            isRtl={isRtl}
            t={t}
          />
        )}

        {/* Sender: one private section per recipient */}
        {isSender ? (
          <div className="space-y-3">
            {isAssessment(note.kind) && (
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('results')}</span>
            )}
            {isAssessment(note.kind) && <AssessmentTally note={note} isRtl={isRtl} lang={lang} t={t} />}
            {(note.recipients ?? []).map((rc) =>
              isAssessment(note.kind) ? (
                <AssessmentSenderSection key={actorKey(rc.ref)} note={note} rc={rc} keys={viewKeys} isRtl={isRtl} lang={lang} t={t} />
              ) : (
                <RecipientSection
                  key={actorKey(rc.ref)}
                  note={note}
                  rc={rc}
                  keys={viewKeys}
                  frozen={!!note.frozen || !!note.cancelled}
                  onReply={(text) => postNoteMessage(note.id, actorKey(rc.ref), text, undefined, note.from)}
                  resolveName={resolveName}
                  isRtl={isRtl}
                  lang={lang}
                  t={t}
                />
              ),
            )}
          </div>
        ) : myRec ? (
          isAssessment(note.kind) ? (
            <AssessmentReaction
              note={note}
              rc={myRec}
              keys={viewKeys}
              frozen={!!note.frozen || !!note.cancelled}
              onRate={(rating) => rateNotification(note.id, myKey, rating)}
              onChoice={(i, choice) => setBallotChoice(note.id, myKey, i, choice)}
              onToggleSection={(si, opt) => toggleSectionChoice(note.id, myKey, si, opt)}
              onClose={() => respondNotification(note.id, myKey, 'closed')}
              isRtl={isRtl}
              lang={lang}
              t={t}
            />
          ) : (
            <RecipientView
              note={note}
              rc={myRec}
              keys={viewKeys}
              frozen={!!note.frozen || !!note.cancelled}
              onRespond={(status, text) => respondNotification(note.id, myKey, status, text)}
              onMessage={(text) => postNoteMessage(note.id, myKey, text, undefined, myRec.ref)}
              onSign={async () => {
                const signedAt = new Date().toISOString()
                const serial = makeSerial('RCPT', Date.now() % 1_000_000)
                const prev = (note.recipients ?? [])
                  .flatMap((r) => (r.receipt ? [r.receipt] : []))
                  .sort((a, b) => (a.signedAt < b.signedAt ? 1 : -1))[0]
                const prevHash = prev?.hash ?? GENESIS_HASH
                const statement = `${resolveName(myRec.ref)} — ${t('signToAccept')}: ${note.subject}`
                const base = { serial, noteId: note.id, recipientKey: myKey, signedBy: myRec.ref, statement, signedAt, prevHash }
                const hash = await hashObject(receiptPayload(base))
                const signature = await simulatedSignature(hash, myKey)
                signNoteAccept(note.id, myKey, { id: uid('rcpt'), ...base, hash, signature })
              }}
              onPay={async (method) => {
                const amount = note.payment?.amountEGP ?? 0
                const issuedAt = new Date().toISOString()
                const reference = `${method.toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-6)}`
                const serial = makeSerial('PAY', Date.now() % 1_000_000)
                const payload = credentialPayload({
                  serial, credType: 'payment', issuer: note.from, holder: myRec.ref,
                  title: `Payment receipt — ${note.subject}`,
                  claims: [
                    { label: 'Amount', value: `EGP ${amount.toLocaleString()}` },
                    { label: 'Method', value: method },
                    { label: 'Reference', value: reference },
                  ],
                  issuedAt, validity: { open: true },
                } as any)
                const hash = await hashObject(payload)
                const signature = await simulatedSignature(hash, actorKey(note.from))
                payNote(note.id, myKey, method, reference, { serial, hash, signature, issuedAt })
              }}
              isRtl={isRtl}
              lang={lang}
              t={t}
            />
          )
        ) : null}
      </div>
    </Sheet>
  )
}

// Sender-side view of ONE recipient's private thread + reply box.
function RecipientSection({
  note,
  rc,
  keys,
  frozen,
  onReply,
  resolveName,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  rc: NoteRecipient
  keys: Set<string>
  frozen: boolean
  onReply: (text: string) => void
  resolveName: (r: ActorRef) => string
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const locked = frozen || rc.status === 'closed'
  return (
    <div className="rounded-2xl border border-slate-100 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <ActorLine actor={rc.ref} size={28} />
        <Badge tone={STATUS_TONE[rc.status]}>{statusLabel(rc.status, isRtl)}</Badge>
      </div>
      {rc.receipt && <div className="mb-2"><ReceiptCard receipt={rc.receipt} /></div>}
      {rc.payment?.status === 'paid' && (
        <div className="mb-2 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700"><CheckCheck size={14} /> {t('paid')}</span>
          <span dir="ltr" className="font-mono text-slate-500">{rc.payment.reference}</span>
        </div>
      )}
      <ThreadList thread={rc.thread} keys={keys} lang={lang} isRtl={isRtl} t={t} resolveName={resolveName} />
      {!locked ? (
        <Composer placeholder={t('replyToClarification')} onSend={onReply} isRtl={isRtl} />
      ) : (
        <LockedNote frozen={frozen} cancelled={!!note.cancelled} isRtl={isRtl} t={t} />
      )}
    </div>
  )
}

// Recipient-side view: my own thread + reaction bar + follow-up composer.
function RecipientView({
  note,
  rc,
  keys,
  frozen,
  onRespond,
  onMessage,
  onSign,
  onPay,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  rc: NoteRecipient
  keys: Set<string>
  frozen: boolean
  onRespond: (status: NoteStatus, text?: string) => void
  onMessage: (text: string) => void
  onSign: () => Promise<void>
  onPay: (method: 'meeza' | 'instapay') => Promise<void>
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const [clarifyOpen, setClarifyOpen] = useState(false)
  const [clarifyText, setClarifyText] = useState('')
  const [busy, setBusy] = useState(false)
  const words = clarifyText.trim() ? clarifyText.trim().split(/\s+/).length : 0
  const clarifyValid = words > 0 && words <= 20
  const locked = frozen || rc.status === 'closed'
  const needsPay = !!note.payment && rc.payment?.status !== 'paid'
  const requiresSig = !!note.requiresSignature

  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('conversation')}
        </span>
        <Badge tone={STATUS_TONE[rc.status]}>{statusLabel(rc.status, isRtl)}</Badge>
      </div>

      {rc.receipt && <ReceiptCard receipt={rc.receipt} />}

      {rc.payment?.status === 'paid' && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700"><BadgeCheck size={14} /> {t('paid')}</span>
          <span dir="ltr" className="font-mono text-slate-500">{rc.payment.reference}</span>
        </div>
      )}

      <ThreadList thread={rc.thread} keys={keys} lang={lang} isRtl={isRtl} t={t} />

      {locked ? (
        <LockedNote frozen={frozen} cancelled={!!note.cancelled} isRtl={isRtl} t={t} />
      ) : (
        <>
          {PAY_NOW_ENABLED && needsPay && (
            <div className="space-y-2 rounded-2xl border border-gate-200 bg-gate-50/50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">{t('amountDue')}</span>
                <span className="text-base font-bold text-gate-700">EGP {note.payment!.amountEGP.toLocaleString()}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['meeza', 'instapay'] as const).map((m) => (
                  <Button key={m} size="sm" variant="primary" disabled={busy} onClick={() => run(() => onPay(m))}>
                    <Wallet size={14} /> {t('payNow')} · {bl(PAY_METHOD_LABELS[m], lang)}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {requiresSig ? (
              <Button size="sm" variant="primary" disabled={busy} onClick={() => run(onSign)}>
                <PenLine size={14} /> {t('signToAccept')}
              </Button>
            ) : (
              <Button size="sm" variant="primary" disabled={busy} onClick={() => onRespond('accepted')}>
                <Check size={14} /> {t('accept')}
              </Button>
            )}
            <Button size="sm" variant="danger" disabled={busy} onClick={() => onRespond('rejected')}>
              <XIcon size={14} /> {t('reject')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setClarifyOpen((v) => !v)}>
              <HelpCircle size={14} /> {t('clarify')}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => onRespond('closed')}>
              <CheckCheck size={14} /> {t('close')}
            </Button>
          </div>

          {clarifyOpen && (
            <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3">
              <Textarea
                rows={2}
                value={clarifyText}
                onChange={(e) => setClarifyText(e.target.value)}
                placeholder={t('clarifyHint')}
              />
              <div className="flex items-center justify-between">
                <span className={cx('text-[11px]', words > 20 ? 'text-rose-500' : 'text-slate-400')}>
                  {words}/20
                </span>
                <Button
                  size="sm"
                  disabled={!clarifyValid}
                  onClick={() => {
                    onRespond('clarify', clarifyText.trim())
                    setClarifyText('')
                    setClarifyOpen(false)
                  }}
                >
                  <Send size={14} /> {t('send')}
                </Button>
              </div>
            </div>
          )}

          <Composer placeholder={t('replyToClarification')} onSend={onMessage} isRtl={isRtl} />
        </>
      )}
    </div>
  )
}

// ── Assessment (valuation / voting / election) ──────────────────────────────────
// Shared result display: a valuation rating, or a per-subject agree/disagree list.
function AssessmentResult({
  note,
  rc,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  rc: NoteRecipient
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  if (isNotResponded(rc)) return <Badge tone="slate">{L(isRtl, 'Not Respond', 'لم يرد')}</Badge>
  if (rc.status !== 'closed') return <Badge tone="amber">{statusLabel('pending', isRtl)}</Badge>
  if (isBallotKind(note.kind)) {
    if ((note.sections?.length ?? 0) > 0) {
      return (
        <div className="space-y-1.5">
          {(note.sections ?? []).map((sec, si) => {
            const picked = rc.sectionChoices?.[si] ?? []
            return (
              <div key={si} className="text-sm">
                <span className="text-slate-500">{sec.name || `${t('sections')} ${si + 1}`}: </span>
                {picked.length ? (
                  <span className="font-medium text-slate-700">{picked.join('، ')}</span>
                ) : (
                  <Badge tone="amber">{statusLabel('pending', isRtl)}</Badge>
                )}
              </div>
            )
          })}
        </div>
      )
    }
    return (
      <div className="space-y-1">
        {(note.ballot ?? []).map((item, i) => {
          const choice = rc.ballotChoices?.[i] ?? null
          return (
            <div key={i} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1 text-slate-700">
                {i + 1}. {item}
              </span>
              {choice ? (
                <Badge tone={choice === 'agree' ? 'green' : 'red'}>{t(choice)}</Badge>
              ) : (
                <Badge tone="amber">{statusLabel('pending', isRtl)}</Badge>
              )}
            </div>
          )
        })}
      </div>
    )
  }
  // valuation
  return rc.rating ? (
    <Badge tone="gate">{bl(RATING_LABELS[rc.rating], lang)}</Badge>
  ) : (
    <Badge tone="amber">{statusLabel('pending', isRtl)}</Badge>
  )
}

// Sender-side aggregate tally: totals + percent per rating (valuation) or per
// subject agree/disagree (voting/election) — one summary row across all recipients.
function AssessmentTally({
  note,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const recipients = note.recipients ?? []
  const rows = assessmentSummary(note, lang)
  const groups = Array.from(new Set(rows.map(row => row.groupId)))
  const notRespondedLabel = L(isRtl, 'Not Respond', 'لم يرد')
  const pendingLabel = statusLabel('pending', isRtl)
  return (
    <div className="space-y-3 rounded-2xl bg-slate-50 p-3" data-testid="assessment-tally">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">{t('tally')}</span>
        <span className="text-slate-500">{L(isRtl, 'Total recipients', 'إجمالي المستلمين')}: <strong>{recipients.length}</strong></span>
      </div>
      {groups.map(groupId => {
        const groupRows = rows.filter(row => row.groupId === groupId)
        const visibleRows = note.kind === 'valuation'
          ? groupRows.filter(row => row.count > 0 || row.outcome === notRespondedLabel || row.outcome === pendingLabel)
          : groupRows
        return <div key={groupId} className="space-y-1.5 text-xs">
          {note.kind !== 'valuation' && <h3 className="break-words font-semibold text-slate-700">{groupRows[0].group}</h3>}
          {visibleRows.map((row, index) => <div key={index} className="flex items-start justify-between gap-3">
            <span className="min-w-0 break-words text-slate-600">{row.outcome}</span>
            <span className="shrink-0 tabular-nums text-slate-600">{row.count} ({Math.round(row.share * 100)}%)</span>
          </div>)}
        </div>
      })}
      {note.sections?.some(section => section.max > 1) && <p className="text-[11px] text-slate-500">{L(isRtl, 'Percentages use all recipients. Multiple selections can total more than 100%.', 'النسب محسوبة من جميع المستلمين. قد يتجاوز مجموع الاختيارات المتعددة ١٠٠٪.')}</p>}
    </div>
  )
}

// Sender-side: one recipient's assessment result.
function AssessmentSenderSection({
  note,
  rc,
  keys,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  rc: NoteRecipient
  keys: Set<string>
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  return (
    <div className="space-y-2 rounded-2xl border border-slate-100 p-3">
      <div className="flex items-center justify-between gap-2">
        <ActorLine actor={rc.ref} size={28} />
        <Badge tone={STATUS_TONE[rc.status]}>{recipientStatusLabel(rc, lang)}</Badge>
      </div>
      <AssessmentResult note={note} rc={rc} isRtl={isRtl} lang={lang} t={t} />
      <ThreadList thread={rc.thread} keys={keys} lang={lang} isRtl={isRtl} t={t} />
    </div>
  )
}

// Recipient-side: rating scale (valuation) or agree/disagree ballot (voting/election) + Close.
function AssessmentReaction({
  note,
  rc,
  keys,
  frozen,
  onRate,
  onChoice,
  onToggleSection,
  onClose,
  isRtl,
  lang,
  t,
}: {
  note: Notification
  rc: NoteRecipient
  keys: Set<string>
  frozen: boolean
  onRate: (rating: RatingKey) => void
  onChoice: (index: number, choice: 'agree' | 'disagree') => void
  onToggleSection: (sectionIndex: number, option: string) => void
  onClose: () => void
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
}) {
  const locked = frozen || rc.status === 'closed'
  const sections = note.sections ?? []
  const hasSections = sections.length > 0
  const ballot = note.ballot ?? []
  const allChosen = hasCompleteAssessment(note, rc)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('conversation')}</span>
        <Badge tone={STATUS_TONE[rc.status]}>{recipientStatusLabel(rc, lang)}</Badge>
      </div>

      <ThreadList thread={rc.thread} keys={keys} lang={lang} isRtl={isRtl} t={t} />

      {locked ? (
        <>
          <AssessmentResult note={note} rc={rc} isRtl={isRtl} lang={lang} t={t} />
          <LockedNote frozen={frozen} cancelled={!!note.cancelled} isRtl={isRtl} t={t} />
        </>
      ) : hasSections ? (
        <>
          {sections.map((sec, si) => {
            const picked = rc.sectionChoices?.[si] ?? []
            const cap = Math.min(sec.max, sec.options.length)
            const full = picked.length >= cap
            return (
              <div key={si} className="space-y-2 rounded-2xl border border-slate-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800">{sec.name || `${t('sections')} ${si + 1}`}</span>
                  <span className="text-[11px] text-slate-400">
                    {t('selectUpTo')} {sec.max} · {picked.length}/{cap}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sec.options.map((opt) => {
                    const on = picked.includes(opt)
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={!on && full}
                        onClick={() => onToggleSection(si, opt)}
                        className={cx(
                          'rounded-full px-3 py-1.5 text-xs font-medium transition disabled:opacity-40',
                          on ? 'bg-gate-600 text-light' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                        )}
                      >
                        {opt}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
          <Button size="sm" disabled={!allChosen} onClick={onClose}>
            <CheckCheck size={14} /> {t('close')}
          </Button>
        </>
      ) : isBallotKind(note.kind) ? (
        <>
          {ballot.map((item, i) => {
            const choice = rc.ballotChoices?.[i] ?? null
            return (
              <div key={i} className="space-y-2 rounded-2xl border border-slate-100 p-3">
                <div className="text-sm font-medium text-slate-800">
                  {i + 1}. {item}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant={choice === 'agree' ? 'primary' : 'secondary'} onClick={() => onChoice(i, 'agree')}>
                    <Check size={14} /> {t('agree')}
                  </Button>
                  <Button size="sm" variant={choice === 'disagree' ? 'danger' : 'secondary'} onClick={() => onChoice(i, 'disagree')}>
                    <XIcon size={14} /> {t('disagree')}
                  </Button>
                </div>
              </div>
            )
          })}
          <Button size="sm" disabled={!allChosen} onClick={onClose}>
            <CheckCheck size={14} /> {t('close')}
          </Button>
        </>
      ) : (
        <>
          <Field label={t('ratingScale')} required>
            <Select value={rc.rating ?? ''} onChange={(e) => onRate(e.target.value as RatingKey)}>
              <option value="">{L(isRtl, 'Select…', 'اختر…')}</option>
              {RATING_ORDER.map((k) => (
                <option key={k} value={k}>
                  {bl(RATING_LABELS[k], lang)}
                </option>
              ))}
            </Select>
          </Field>
          <Button size="sm" disabled={!rc.rating} onClick={onClose}>
            <CheckCheck size={14} /> {t('close')}
          </Button>
        </>
      )}
    </div>
  )
}

function LockedNote({ frozen, cancelled, isRtl, t }: { frozen: boolean; cancelled?: boolean; isRtl: boolean; t: (k: string) => string }) {
  const msg = cancelled
    ? L(isRtl, 'The sender cancelled this note.', 'قام المُرسِل بإلغاء هذا التنبيه.')
    : frozen
      ? L(isRtl, 'The sender froze this note.', 'قام المُرسِل بتجميد هذا التنبيه.')
      : `${t('closed')} — ${L(isRtl, 'no further changes.', 'لا مزيد من التغييرات.')}`
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
      <Lock size={12} />
      {msg}
    </div>
  )
}

function ThreadList({
  thread,
  keys,
  lang,
  isRtl,
  t,
  resolveName,
}: {
  thread: NoteThreadEntry[]
  keys: Set<string>
  lang: 'en' | 'ar'
  isRtl: boolean
  t: (k: string) => string
  resolveName?: (r: ActorRef) => string
}) {
  if (thread.length === 0)
    return <p className="py-2 text-center text-[11px] text-slate-400">{L(isRtl, 'No messages yet.', 'لا رسائل بعد.')}</p>
  return (
    <div className="space-y-2 py-1">
      {thread.map((e) => (
        <ThreadEntryView key={e.id} e={e} keys={keys} lang={lang} isRtl={isRtl} t={t} resolveName={resolveName} />
      ))}
    </div>
  )
}

function ThreadEntryView({
  e,
  keys,
  lang,
  isRtl,
  t,
  resolveName,
}: {
  e: NoteThreadEntry
  keys: Set<string>
  lang: 'en' | 'ar'
  isRtl: boolean
  t: (k: string) => string
  resolveName?: (r: ActorRef) => string
}) {
  if (e.type === 'system') {
    const label =
      e.text === 'frozen'
        ? L(isRtl, 'The sender froze this note (no reply).', 'جمّد المرسل هذه الإفادة (بلا رد).')
        : e.text === 'unfrozen'
          ? L(isRtl, 'The sender unfroze this note (no reply).', 'ألغى المرسل تجميد هذه الإفادة (بلا رد).')
          : e.text === 'cancelled'
            ? t('cancelled')
            : e.text === 'deadline-open'
              ? L(isRtl, 'Overdue — target date passed, still open (no reply).', 'تجاوز الموعد المستهدف ولا يزال مفتوحًا (بلا رد).')
              : e.text === 'deadline-closed'
                ? L(isRtl, 'Closed automatically — target date passed (no reply).', 'أُغلق تلقائيًا بعد تجاوز الموعد المستهدف (بلا رد).')
                : L(isRtl, 'Note updated', 'تم تحديث التنبيه')
    return (
      <div className="text-center text-[11px] text-slate-400">
        {label} · {relativeTime(e.at, lang)}
      </div>
    )
  }
  if (e.type === 'status') {
    return (
      <div className="flex items-center justify-center gap-1.5">
        <Badge tone={STATUS_TONE[e.status ?? 'pending']}>{statusLabel(e.status ?? 'pending', isRtl)}</Badge>
        <span className="text-[11px] text-slate-400">{relativeTime(e.at, lang)}</span>
      </div>
    )
  }
  const mine = keys.has(actorKey(e.by))
  return (
    <div className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cx(
          'max-w-[82%] rounded-2xl px-3 py-2 text-sm',
          mine ? 'bg-gate-600 text-light' : 'bg-slate-100 text-slate-700',
        )}
      >
        {resolveName && !mine && (
          <div className="mb-0.5 text-[10px] font-semibold opacity-70">{resolveName(e.by)}</div>
        )}
        <p className="whitespace-pre-wrap">{e.text}</p>
        {e.attachments && e.attachments.length > 0 && <AttachmentList items={e.attachments} onBubble={mine} />}
        <div className={cx('mt-0.5 text-[10px]', mine ? 'text-light/70' : 'text-slate-400')}>
          {relativeTime(e.at, lang)}
        </div>
      </div>
    </div>
  )
}

function Composer({
  placeholder,
  onSend,
  isRtl,
}: {
  placeholder: string
  onSend: (text: string) => void
  isRtl: boolean
}) {
  const [text, setText] = useState('')
  return (
    <div className="mt-2 flex items-end gap-2">
      <Textarea
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="flex-1"
      />
      <Button
        size="sm"
        disabled={!text.trim()}
        onClick={() => {
          onSend(text.trim())
          setText('')
        }}
        aria-label={isRtl ? 'إرسال' : 'Send'}
      >
        <Send size={14} />
      </Button>
    </div>
  )
}

function AttachmentList({ items, onBubble }: { items: AttachmentMeta[]; onBubble?: boolean }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((a) => {
        const cls = cx(
          'inline-flex items-center gap-1.5 rounded-xl py-1 ps-2 pe-2 text-[11px] font-medium',
          onBubble ? 'bg-light/20 text-light' : 'bg-slate-100 text-slate-600',
          a.dataUrl && 'cursor-pointer transition hover:brightness-95',
        )
        const inner = (
          <>
            {a.dataUrl && a.type.startsWith('image/') ? (
              <img src={a.dataUrl} alt="" className="h-4 w-4 rounded object-cover" />
            ) : (
              <FileText size={12} />
            )}
            <span className="max-w-[9rem] truncate">{a.name}</span>
            <span className={onBubble ? 'text-light/70' : 'text-slate-400'}>{humanSize(a.size)}</span>
          </>
        )
        return a.dataUrl ? (
          <a key={a.id} href={a.dataUrl} download={a.name} target="_blank" rel="noopener noreferrer" className={cls}>
            {inner}
          </a>
        ) : (
          <span key={a.id} className={cls}>
            {inner}
          </span>
        )
      })}
    </div>
  )
}

// ── Sender edits the envelope ────────────────────────────────────────────────────
function EditForm({
  note,
  onSave,
  onCancel,
  isRtl,
  t,
}: {
  note: Notification
  onSave: (patch: {
    subject?: string
    body?: string
    targetDate?: string
    targetTime?: string
    targetVenue?: string
  }) => void
  onCancel: () => void
  isRtl: boolean
  t: (k: string) => string
}) {
  const [subject, setSubject] = useState(note.subject)
  const [body, setBody] = useState(note.body)
  const [targetDate, setTargetDate] = useState(note.targetDate ? note.targetDate.slice(0, 10) : '')
  const [targetTime, setTargetTime] = useState(note.targetTime ?? '')
  const [targetVenue, setTargetVenue] = useState(note.targetVenue ?? '')
  const assessment = isAssessment(note.kind)
  const valid = assessment ? targetDate.length > 0 : subject.trim().length > 0 && body.trim().length > 0

  return (
    <div className="space-y-3 rounded-2xl border border-gate-100 bg-gate-50/40 p-3">
      {!assessment && <>
      <Field label={t('subject')} required>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field label={t('body')} required>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      </>}
      <Field label={t('targetDate')} required={assessment}>
        <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
      </Field>
      {!assessment && <>
      <Field label={t('targetTime')} hint={t('optional')}>
        <Input type="time" value={targetTime} onChange={(e) => setTargetTime(e.target.value)} />
      </Field>
      <Field label={t('targetVenue')} hint={t('optional')}>
        <Input value={targetVenue} onChange={(e) => setTargetVenue(e.target.value)} />
      </Field>
      </>}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={!valid}
          onClick={() =>
            onSave(assessment ? { targetDate } : {
              subject: subject.trim(),
              body: body.trim(),
              targetDate: targetDate || '',
              targetTime: targetTime || '',
              targetVenue: targetVenue || '',
            })
          }
        >
          {t('save')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {L(isRtl, 'Cancel', 'إلغاء')}
        </Button>
      </div>
    </div>
  )
}
