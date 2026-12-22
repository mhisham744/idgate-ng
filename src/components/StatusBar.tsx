import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClipboardList, CalendarDays, ListTodo, Check } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Notification, NoteStatus, Presence } from '@/types'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { useMyInbox } from '@/lib/userScope'
import { actorKey, relativeTime } from '@/lib/identity'
import { ActorLine, useResolveActor } from '@/components/identity'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { usePersonPresence } from '@/lib/presence'
import { NOTE_KIND_LABELS } from '@/data/reference'
import { isNotResponded, noteHasUnseen } from '@/lib/notifications'
import { MiniCalendar } from '@/components/MiniCalendar'
import { Badge, Card, EmptyState, Sheet, cx } from '@/ui/primitives'

/** Fixed tints (not remapped in dark mode) so presence reads correctly in both themes. */
const PRESENCE_DOT: Record<Presence, string> = {
  active: 'bg-emerald-500',
  busy: 'bg-amber-500',
  away: 'bg-slate-400',
  closed: 'bg-rose-500',
}

const PRESENCE_KEY: Record<Presence, string> = {
  active: 'presenceActive',
  busy: 'presenceBusy',
  away: 'presenceAway',
  closed: 'presenceClosed',
}

const PRESENCE_ORDER: Presence[] = ['active', 'busy', 'away', 'closed']

const STATUS_TONE: Record<NoteStatus, 'slate' | 'green' | 'amber' | 'red' | 'teal'> = {
  pending: 'amber',
  accepted: 'green',
  rejected: 'red',
  clarify: 'teal',
  closed: 'slate',
}

/**
 * USER-LEVEL activity bar at the top of Home — aggregates, across the personal
 * account AND every owned virtual: unread messages, non-reacted received notes,
 * sender-side open notes (pending), accepted-not-closed duties, a calendar of
 * dated items, and the signed-in person's presence. Each button opens a filtered
 * list; acting on an item drops it from the list.
 */
export function StatusBar() {
  const { t, lang, isRtl } = useLang()
  const navigate = useNavigate()
  const inbox = useMyInbox(CONCEPT_17_ENABLED ? 'all' : undefined)

  const normals = useStore((s) => s.normals)
  const virtuals = useStore((s) => s.virtuals)
  const normalId = useStore(s => s.normalId)
  const automaticPresence = usePersonPresence(CONCEPT_17_ENABLED ? normalId : null)
  const legacyPresence = useStore((s) => s.myPresence())
  const presence = CONCEPT_17_ENABLED ? automaticPresence : legacyPresence
  const setPresence = useStore((s) => s.setPresence)
  const active = useStore((s) => s.active)
  const notifications = useStore((s) => s.notifications)
  const activeKey = active ? actorKey(active) : ''
  // Top-bar duties cover every identity independently of the inbox preference.
  const dutyKeys = CONCEPT_17_ENABLED ? inbox.keys : new Set([activeKey])
  const duties = notifications.filter((n) => !n.cancelled && n.needsResponse &&
    (n.recipients ?? []).some((rc) => dutyKeys.has(actorKey(rc.ref)) && rc.status !== 'closed'))

  const [sheet, setSheet] = useState<null | 'pending' | 'duties' | 'calendar' | 'status'>(null)
  const close = () => setSheet(null)

  const keys = inbox.keys

  const goNote = (note: Notification) => {
    close()
    navigate(CONCEPT_17_ENABLED ? '/notifications?scope=all&note=' + encodeURIComponent(note.id) : '/notifications')
  }

  return (
    <>
      <Card className="grid grid-cols-4 gap-0.5 p-1.5">
        <Cell
          icon={<ClipboardList size={20} />}
          label={t('pending')}
          count={inbox.senderPending.length + inbox.sentPendingContacts.length + inbox.sentPendingLinks.length}
          dot={inbox.senderUnread > 0}
          onClick={() => setSheet('pending')}
        />
        <Cell icon={<ListTodo size={20} />} label={t('duties')} count={duties.length} onClick={() => setSheet('duties')} />
        <Cell icon={<CalendarDays size={20} />} label={t('calendar')} onClick={() => setSheet('calendar')} />
        <Cell
          icon={
            <span className="relative flex h-5 w-5 items-center justify-center">
              <span data-presence={presence} aria-label={t(PRESENCE_KEY[presence])} className={cx('h-3.5 w-3.5 rounded-full', PRESENCE_DOT[presence])} />
            </span>
          }
          label={t('status')}
          onClick={() => setSheet('status')}
        />
      </Card>

      {/* Sender-side open notes + pending sent contact requests */}
      <Sheet open={sheet === 'pending'} onClose={close} title={t('pending')}>
        {inbox.sentPendingContacts.length > 0 && (
          <div className="mb-2 space-y-1.5">
            <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'طلبات تواصل معلّقة' : 'Contact requests — waiting'}
            </div>
            {inbox.sentPendingContacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 p-3">
                <div className="min-w-0 flex-1">
                  <ActorLine actor={c.to} size={30} />
                </div>
                <Badge tone="amber">{isRtl ? 'بانتظار الرد' : 'Waiting'}</Badge>
              </div>
            ))}
          </div>
        )}
        {inbox.sentPendingLinks.length > 0 && (
          <div className="mb-2 space-y-1.5">
            <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'طلبات ربط معلّقة' : 'Link requests — waiting'}
            </div>
            {inbox.sentPendingLinks.map((l) => {
              const v = virtuals.find((x) => x.id === l.virtualId)
              const person = normals.find((n) => n.id === l.targetNormalId)
              return (
                <div key={l.id} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 p-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-800">{v?.positionName}</div>
                    <div className="truncate text-xs text-slate-500">{person?.fullName}</div>
                  </div>
                  <Badge tone="amber">{isRtl ? 'بانتظار الرد' : 'Waiting'}</Badge>
                </div>
              )
            })}
          </div>
        )}
        {inbox.senderPending.length > 0 ? (
          <NoteList
            notes={inbox.senderPending.map((n) => ({
              note: n,
              dot: noteHasUnseen(n, new Set([actorKey(n.from)])),
            }))}
            emptyLabel={t('pending')}
            onOpen={goNote}
            lang={lang}
            isRtl={isRtl}
            statusMode="summary"
          />
        ) : inbox.sentPendingContacts.length === 0 && inbox.sentPendingLinks.length === 0 ? (
          <EmptyState title={t('pending')} subtitle={isRtl ? 'لا يوجد شيء.' : 'Nothing here.'} />
        ) : null}
      </Sheet>

      {/* Open subjects across owned accounts, with each recipient's own status. */}
      <Sheet open={sheet === 'duties'} onClose={close} title={t('duties')}>
        <NoteList notes={duties.map((n) => ({ note: n, dot: noteHasUnseen(n, dutyKeys) }))} emptyLabel={t('duties')} onOpen={goNote} lang={lang} isRtl={isRtl} statusMode="own" recipientKeys={dutyKeys} />
      </Sheet>

      <Sheet open={sheet === 'calendar'} onClose={close} title={t('calendar')}>
        <MiniCalendar items={inbox.datedItems} />
      </Sheet>

      <Sheet open={sheet === 'status'} onClose={close} title={t('status')}>
        <div className="space-y-1.5 py-1">
          {CONCEPT_17_ENABLED && <p className="mb-3 text-sm leading-relaxed text-slate-600">{isRtl ? 'تُحدّث حالتك تلقائيًا حسب نشاطك في التطبيق، وتظهر في الدليل وعند اختيار المستلمين.' : 'Your status updates automatically from your activity and appears in the directory and recipient lists.'}</p>}
          {PRESENCE_ORDER.map((p) => (
            <button
              key={p}
              type="button"
              disabled={CONCEPT_17_ENABLED}
              onClick={() => {
                setPresence(p)
                close()
              }}
              className={cx(
                'flex w-full items-center gap-3 rounded-2xl border p-3 text-start transition',
                presence === p
                  ? 'border-gate-300 bg-gate-50/60 ring-1 ring-gate-200'
                  : 'border-slate-100 bg-white hover:bg-slate-50',
              )}
            >
              <span className={cx('h-3 w-3 shrink-0 rounded-full', PRESENCE_DOT[p])} />
              <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">{t(PRESENCE_KEY[p])}
                {CONCEPT_17_ENABLED && <span className="mt-0.5 block text-xs font-normal text-slate-500">{presenceExplanation(p, isRtl)}</span>}
              </span>
              {presence === p && <Check size={18} className="shrink-0 text-gate-600" />}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}

function NoteList({
  notes,
  emptyLabel,
  onOpen,
  lang,
  isRtl,
  statusMode,
  recipientKeys,
}: {
  notes: { note: Notification; dot: boolean }[]
  emptyLabel: string
  onOpen: (note: Notification) => void
  lang: 'en' | 'ar'
  isRtl: boolean
  statusMode?: 'summary' | 'own'
  recipientKeys?: Set<string>
}) {
  const resolve = useResolveActor()
  if (notes.length === 0) return <EmptyState title={emptyLabel} subtitle={isRtl ? 'لا يوجد شيء.' : 'Nothing here.'} />
  return (
    <div className="space-y-2 py-1">
      {notes.map(({ note, dot }) => (
        <button
          key={note.id}
          type="button"
          onClick={() => onOpen(note)}
          className="flex w-full items-start gap-2 rounded-2xl border border-slate-100 p-3 text-start transition hover:bg-slate-50"
        >
          {dot && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Badge tone="gate">{bl(NOTE_KIND_LABELS[note.kind], lang)}</Badge>
              <span className="ms-auto text-[10px] text-slate-400">{relativeTime(note.createdAt, lang)}</span>
            </div>
            <div className="mt-1 truncate text-sm font-semibold text-slate-800">{note.subject}</div>
            {statusMode && (
              <div className="mt-1 flex flex-wrap gap-1">
                {statusMode === 'summary' ? <NoteStatusCounts note={note} isRtl={isRtl} /> :
                  (note.recipients ?? []).filter((rc) => recipientKeys?.has(actorKey(rc.ref))).map((rc) => (
                    <span key={actorKey(rc.ref)} className="flex max-w-full items-center gap-1.5">
                      {CONCEPT_17_ENABLED && <span className="min-w-0 truncate text-[10px] text-slate-500">{resolve(rc.ref).displayName}</span>}
                      <Badge tone={STATUS_TONE[rc.status]}>{statusText(rc.status, isRtl)}</Badge>
                    </span>
                  ))}
              </div>
            )}
          </div>
        </button>
      ))}
    </div>
  )
}

function statusText(status: NoteStatus, isRtl: boolean) {
  const labels: Record<NoteStatus, [string, string]> = {
    pending: ['Pending', 'قيد الانتظار'], accepted: ['Accepted', 'مقبول'],
    rejected: ['Rejected', 'مرفوض'], clarify: ['Clarify', 'توضيح'], closed: ['Closed', 'مغلق'],
  }
  return labels[status][isRtl ? 1 : 0]
}

function presenceExplanation(presence: Presence, isRtl: boolean): string {
  const labels: Record<Presence, [string, string]> = {
    active: ['Using the app', 'تستخدم التطبيق'],
    busy: ['No activity for 5 minutes', 'لا يوجد نشاط منذ ٥ دقائق'],
    away: ['No activity for 10 minutes', 'لا يوجد نشاط منذ ١٠ دقائق'],
    closed: ['Outside the app or offline', 'خارج التطبيق أو غير متصل'],
  }
  return labels[presence][isRtl ? 1 : 0]
}

function NoteStatusCounts({ note, isRtl }: { note: Notification; isRtl: boolean }) {
  const recipients = note.recipients ?? []
  const notResponded = recipients.filter(isNotResponded).length
  return <>
    {(['pending', 'accepted', 'rejected', 'clarify', 'closed'] as NoteStatus[]).map((status) => {
      const count = recipients.filter((rc) => rc.status === status && !isNotResponded(rc)).length
      return count ? <Badge key={status} tone={STATUS_TONE[status]}>{statusText(status, isRtl)} {count}</Badge> : null
    })}
    {notResponded > 0 && <Badge>{isRtl ? 'لم يستجب' : 'Not Respond'} {notResponded}</Badge>}
  </>
}

function Cell({
  icon,
  label,
  count,
  dot,
  onClick,
}: {
  icon: ReactNode
  label: string
  count?: number
  dot?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400"
    >
      <span className="relative text-gate-600">
        {icon}
        {count != null && count > 0 && (
          <span className="absolute -top-2 -end-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-light">
            {count > 99 ? '99+' : count}
          </span>
        )}
        {dot && (count == null || count === 0) && (
          <span className="absolute -top-1 -end-1 h-2 w-2 rounded-full bg-rose-500" />
        )}
      </span>
      <span className="w-full truncate text-center text-[10px] font-medium leading-none">{label}</span>
    </button>
  )
}
