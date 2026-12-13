import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, FileText, Lock, Paperclip, Send as SendIcon, X, CalendarClock, Info } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey, uid } from '@/lib/identity'
import { useAddressResolver, useRecipientSources } from '@/lib/userScope'
import { useResolveActor, ActorLine } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { Button, EmptyState, Modal, Sheet, cx } from '@/ui/primitives'
import type { ActorRef, AttachmentMeta, Draft, Message } from '@/types'
import '@/classic-communications.css'

export type ComposeMode = 'new' | 'reply' | 'replyAll' | 'forward'

function dedupe(refs: ActorRef[]): ActorRef[] {
  const seen = new Set<string>()
  return refs.filter((r) => {
    const k = actorKey(r)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

function humanSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** `YYYY-MM-DDTHH:mm` in local time, for <input type="datetime-local">. */
function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function formatDateTime(iso: string, lang: 'en' | 'ar'): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d)
}

/**
 * The single message composer used for New / Reply / Reply-all / Forward / Draft,
 * and when sharing a post "as a message" from Home.
 *
 * Highlights: mail-style To/Cc/Bcc rows whose suggestions appear only after typing;
 * manual addressing by internal code / full virtual address; every recipient counted
 * once across To/Cc/Bcc (groups and nodes expanded); thread subjects are locked on
 * replies; schedule send; and a save-or-discard guard when closing a dirty draft.
 */
export function MessageComposer({
  mode,
  source,
  draft,
  me,
  prefill,
  title: titleOverride,
  onClose,
  onSent,
}: {
  mode: ComposeMode
  source?: Message
  draft?: Draft
  me: ActorRef
  prefill?: { subject?: string; body?: string }
  title?: string
  onClose: () => void
  onSent?: (info: { scheduled: boolean }) => void
}) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const resolve = useResolveActor()
  // Directory, groups/nodes and address checks are those of the identity this message is sent FROM.
  const resolveAddress = useAddressResolver(me)
  const { options, pickerGroups, expandGroup } = useRecipientSources(me)
  const can = useStore((s) => s.can)
  const messages = useStore((s) => s.messages)
  const sendMessage = useStore((s) => s.sendMessage)
  const forwardMessage = useStore((s) => s.forwardMessage)
  const saveDraftFn = useStore((s) => s.saveDraft)
  const deleteDraft = useStore((s) => s.deleteDraft)

  const meKey = actorKey(me)
  const isReply = mode === 'reply' || mode === 'replyAll' || !!draft?.threadId
  const isForward = mode === 'forward'
  const canDraft = !isForward && can('msg.save')
  const canSend = can('msg.send') || (isReply && (can('msg.reply') || can('msg.replyAll'))) || (isForward && can('msg.forward'))

  // The thread's original subject — fixed for every reply (never "Re: Re: …").
  const threadId = draft?.threadId ?? (isReply ? source?.threadId : undefined)
  const threadSubject = useMemo(() => {
    if (!threadId) return source?.subject ?? ''
    const msgs = messages.filter((m) => m.threadId === threadId)
    if (!msgs.length) return source?.subject ?? draft?.subject ?? ''
    return msgs.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b)).subject
  }, [threadId, messages, source, draft])

  // ── seeds ────────────────────────────────────────────────────────────────────
  const seed = useMemo(() => {
    if (draft) return { to: dedupe(draft.to), cc: dedupe(draft.cc ?? []), bcc: dedupe(draft.bcc ?? []), subject: draft.subject, body: draft.body }
    if (source && mode === 'reply') {
      const base = actorKey(source.from) !== meKey ? [source.from] : source.to
      return { to: dedupe(base).filter((r) => actorKey(r) !== meKey), cc: [], bcc: [], subject: '', body: '' }
    }
    if (source && mode === 'replyAll') {
      const to = dedupe([source.from, ...source.to]).filter((r) => actorKey(r) !== meKey)
      const toKeys = new Set(to.map(actorKey))
      const cc = dedupe(source.cc ?? []).filter((r) => actorKey(r) !== meKey && !toKeys.has(actorKey(r)))
      return { to, cc, bcc: [], subject: '', body: '' }
    }
    return { to: [], cc: [], bcc: [], subject: prefill?.subject ?? '', body: prefill?.body ?? '' }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [toRefs, setToRefs] = useState<ActorRef[]>(seed.to)
  const [toGroups, setToGroups] = useState<string[]>([])
  const [ccRefs, setCcRefs] = useState<ActorRef[]>(seed.cc)
  const [ccGroups, setCcGroups] = useState<string[]>([])
  const [bccRefs, setBccRefs] = useState<ActorRef[]>(seed.bcc)
  const [bccGroups, setBccGroups] = useState<string[]>([])
  const [showCc, setShowCc] = useState(seed.cc.length > 0)
  const [showBcc, setShowBcc] = useState(seed.bcc.length > 0)
  const [subject, setSubject] = useState(seed.subject)
  const [body, setBody] = useState(seed.body)
  const [attachments, setAttachments] = useState<AttachmentMeta[]>(draft?.attachments ?? [])
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleAt, setScheduleAt] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)
  const [tried, setTried] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  // Auto-grow the body as the user types.
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, 180)}px`
  }, [body])

  // ── recipients: expand groups/nodes, then count each account ONCE ─────────────
  const expand = (refs: ActorRef[], gids: string[]) => [...refs, ...gids.flatMap(expandGroup)].filter((r) => actorKey(r) !== meKey)
  const rawTo = expand(toRefs, toGroups)
  const rawCc = showCc ? expand(ccRefs, ccGroups) : []
  const rawBcc = showBcc ? expand(bccRefs, bccGroups) : []
  const seen = new Set<string>()
  const take = (arr: ActorRef[]) => arr.filter((r) => { const k = actorKey(r); if (seen.has(k)) return false; seen.add(k); return true })
  const to = take(rawTo)
  const cc = take(rawCc)
  const bcc = take(rawBcc)
  const unique = to.length + cc.length + bcc.length
  const keysOf = (refs: ActorRef[]) => new Set(refs.map(actorKey))
  const exTo = new Set([...keysOf(ccRefs), ...keysOf(bccRefs)])
  const exCc = new Set([...keysOf(toRefs), ...keysOf(bccRefs)])
  const exBcc = new Set([...keysOf(toRefs), ...keysOf(ccRefs)])
  const duplicates = rawTo.length + rawCc.length + rawBcc.length - unique

  const effectiveSubject = isReply ? threadSubject : isForward ? (source?.subject.startsWith('Fwd: ') ? source.subject : `Fwd: ${source?.subject ?? ''}`) : subject.trim()
  const problems: string[] = []
  if (unique === 0) problems.push(L('Add at least one recipient.', 'أضف مستلمًا واحدًا على الأقل.'))
  if (!isReply && !isForward && !subject.trim()) problems.push(L('Add a subject.', 'أضف موضوعًا.'))
  if (!isForward && !body.trim() && attachments.length === 0) problems.push(L('Write a message.', 'اكتب رسالة.'))
  const scheduleTime = scheduleAt ? new Date(scheduleAt) : null
  if (scheduleTime && scheduleTime.getTime() <= Date.now()) problems.push(L('Pick a future time to schedule.', 'اختر وقتًا مستقبليًا للجدولة.'))
  const valid = problems.length === 0

  const sameRefs = (a: ActorRef[], b: ActorRef[]) => a.map(actorKey).sort().join('|') === b.map(actorKey).sort().join('|')
  const dirty =
    !sameRefs(toRefs, seed.to) || !sameRefs(ccRefs, seed.cc) || !sameRefs(bccRefs, seed.bcc) ||
    toGroups.length + ccGroups.length + bccGroups.length > 0 || subject !== seed.subject || body !== seed.body ||
    attachments.length !== (draft?.attachments?.length ?? 0)
  const canSaveDraft = canDraft && (unique > 0 || !!subject.trim() || !!body.trim() || attachments.length > 0)

  const onFiles = (files: FileList | null) => {
    if (!files) return
    Array.from(files).forEach((f) => {
      const id = uid('att')
      setAttachments((prev) => [...prev, { id, name: f.name, size: f.size, type: f.type }])
      const reader = new FileReader()
      reader.onload = () => setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, dataUrl: reader.result as string } : a)))
      reader.readAsDataURL(f)
    })
  }

  const saveDraft = () => {
    if (!canSaveDraft) return
    saveDraftFn({
      id: draft?.id,
      to,
      cc: cc.length ? cc : undefined,
      bcc: bcc.length ? bcc : undefined,
      subject: isReply ? threadSubject : subject.trim(),
      body: body.trim(),
      attachments: attachments.length ? attachments : undefined,
      threadId,
      as: me,
    })
    onClose()
  }

  const send = () => {
    setTried(true)
    if (!valid || !canSend || (scheduleTime && !can('msg.schedule'))) return
    const scheduledAt = scheduleTime ? scheduleTime.toISOString() : undefined
    if (isForward && source) {
      forwardMessage({ source, to, cc, bcc, body: body.trim() || undefined, attachments: attachments.length ? attachments : undefined, as: me })
    } else {
      sendMessage({ to, cc, bcc, subject: effectiveSubject, body: body.trim(), attachments, threadId, as: me, scheduledAt })
    }
    if (draft) deleteDraft(draft.id)
    onSent?.({ scheduled: !!scheduledAt })
    onClose()
  }

  const requestClose = () => {
    if (dirty && (canSaveDraft || body.trim() || unique > 0)) setConfirmClose(true)
    else onClose()
  }

  const title =
    titleOverride ??
    (draft ? t('draft') : mode === 'reply' ? t('reply') : mode === 'replyAll' ? t('replyAll') : mode === 'forward' ? t('forward') : t('newMessage'))

  const quick = (d: Date) => setScheduleAt(toLocalInput(d))
  const tomorrow9 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d }
  const nextMonday9 = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); return d }
  const inOneHour = () => { const d = new Date(Date.now() + 3600_000); d.setSeconds(0, 0); return d }

  const pickerCommon = {
    options,
    groups: pickerGroups,
    resolveName: (r: ActorRef) => resolve(r).displayName,
    resolveLabel: (r: ActorRef) => {
      const info = resolve(r)
      return info.address ? `${info.displayName} — ${info.address}` : info.displayName
    },
    isRtl,
    variant: 'inline' as const,
    resolveAddress,
    placeholder: L('Type a name, group or address…', 'اكتب اسمًا أو مجموعة أو عنوانًا…'),
  }

  return (
    <>
      <Sheet
        open
        onClose={requestClose}
        title={title}
        className="classic-mail-compose-dialog"
        footer={
          canSend ? (
            <div className="mc-footer">
              {tried && !valid && (
                <p className="mc-problems" role="alert"><Info size={13} /> {problems[0]}</p>
              )}
              <div className="mc-footer-row">
                <button type="button" onClick={() => fileRef.current?.click()} className="mc-icon-btn" aria-label={t('attach')} title={t('attach')}>
                  <Paperclip size={18} />
                </button>
                {!isForward && can('msg.schedule') && (
                  <button
                    type="button"
                    onClick={() => setScheduleOpen((v) => !v)}
                    className={cx('mc-icon-btn', (scheduleOpen || scheduleAt) && 'mc-icon-btn-on')}
                    aria-label={L('Schedule send', 'جدولة الإرسال')}
                    aria-expanded={scheduleOpen}
                    title={L('Schedule send', 'جدولة الإرسال')}
                  >
                    <Clock size={18} />
                  </button>
                )}
                <div className="mc-spacer" />
                {canDraft && (
                  <Button variant="secondary" disabled={!canSaveDraft} onClick={saveDraft} className="mc-btn">
                    <FileText size={15} /> {t('saveDraft')}
                  </Button>
                )}
                <Button onClick={send} disabled={tried && !valid} className="mc-btn mc-send">
                  {scheduleAt ? <CalendarClock size={15} /> : <SendIcon size={15} />}
                  {scheduleAt ? L('Schedule', 'جدولة') : t('send')}
                  {unique > 1 && <span className="mc-count">{unique}</span>}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 px-4 py-3 text-center text-xs text-slate-500">{t('canReceiveOnly')}</div>
          )
        }
      >
        {canSend ? (
          <div
            className="mc"
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault()
                send()
              }
            }}
          >
            <div className="mc-row mc-from">
              <span className="mc-label">{L('From', 'من')}</span>
              <div className="min-w-0 flex-1"><ActorLine actor={me} size={28} /></div>
            </div>

            <div className="mc-row">
              <RecipientPicker
                {...pickerCommon}
                label={t('to')}
                required
                refs={toRefs}
                exclude={exTo}
                groupIds={toGroups}
                onChangeRefs={setToRefs}
                onChangeGroupIds={setToGroups}
                autoFocus={mode === 'new' && !draft && toRefs.length === 0}
                trailing={
                  <>
                    {!showCc && <button type="button" className="mc-link" onClick={() => setShowCc(true)}>{t('cc')}</button>}
                    {!showBcc && <button type="button" className="mc-link" onClick={() => setShowBcc(true)}>{t('bcc')}</button>}
                  </>
                }
              />
            </div>
            {showCc && (
              <div className="mc-row">
                <RecipientPicker
                  {...pickerCommon}
                  label={t('cc')}
                  refs={ccRefs}
                  exclude={exCc}
                  groupIds={ccGroups}
                  onChangeRefs={setCcRefs}
                  onChangeGroupIds={setCcGroups}
                  trailing={<button type="button" className="mc-link mc-link-x" aria-label={L('Remove Cc', 'إزالة نسخة')} onClick={() => { setShowCc(false); setCcRefs([]); setCcGroups([]) }}><X size={14} /></button>}
                />
              </div>
            )}
            {showBcc && (
              <div className="mc-row">
                <RecipientPicker
                  {...pickerCommon}
                  label={t('bcc')}
                  refs={bccRefs}
                  exclude={exBcc}
                  groupIds={bccGroups}
                  onChangeRefs={setBccRefs}
                  onChangeGroupIds={setBccGroups}
                  trailing={<button type="button" className="mc-link mc-link-x" aria-label={L('Remove Bcc', 'إزالة نسخة مخفية')} onClick={() => { setShowBcc(false); setBccRefs([]); setBccGroups([]) }}><X size={14} /></button>}
                />
              </div>
            )}
            {(unique > 0 || duplicates > 0) && (
              <div className="mc-summary">
                {L(`${unique} recipient${unique === 1 ? '' : 's'}`, `${unique} مستلم`)}
                {duplicates > 0 && <> · {L(`${duplicates} duplicate${duplicates === 1 ? '' : 's'} removed — each person receives it once`, `أُزيل ${duplicates} مكرر — يستلمها كل شخص مرة واحدة`)}</>}
              </div>
            )}

            <div className="mc-row mc-subject">
              {isReply || isForward ? (
                <div className="mc-subject-locked" title={L('The subject stays the same for the whole thread.', 'يبقى الموضوع ثابتًا طوال المحادثة.')}>
                  <Lock size={13} aria-hidden />
                  <span>{effectiveSubject || L('(no subject)', '(بدون موضوع)')}</span>
                </div>
              ) : (
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={`${t('subject')} *`}
                  aria-label={t('subject')}
                  className="mc-subject-input"
                />
              )}
            </div>

            {scheduleOpen && !isForward && (
              <div className="mc-schedule">
                <div className="mc-schedule-head"><CalendarClock size={15} /> {L('Schedule send', 'جدولة الإرسال')}</div>
                <div className="mc-schedule-quick">
                  <button type="button" onClick={() => quick(inOneHour())}>{L('In 1 hour', 'بعد ساعة')}</button>
                  <button type="button" onClick={() => quick(tomorrow9())}>{L('Tomorrow 9:00', 'غدًا ٩:٠٠')}</button>
                  <button type="button" onClick={() => quick(nextMonday9())}>{L('Monday 9:00', 'الاثنين ٩:٠٠')}</button>
                </div>
                <div className="mc-schedule-pick">
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    min={toLocalInput(new Date())}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    aria-label={L('Date and time', 'التاريخ والوقت')}
                  />
                  {scheduleAt && <button type="button" className="mc-link" onClick={() => setScheduleAt('')}>{L('Clear', 'مسح')}</button>}
                </div>
                {scheduleTime && scheduleTime.getTime() > Date.now() && (
                  <p className="mc-schedule-note">
                    {L('Will be sent automatically on ', 'سيُرسل تلقائيًا في ')}<strong>{formatDateTime(scheduleTime.toISOString(), lang)}</strong>
                    {L('. Until then it waits in Scheduled, where you can delete it.', '. حتى ذلك الحين تبقى في المجدولة ويمكنك حذفها.')}
                  </p>
                )}
              </div>
            )}

            <div className="mc-body">
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={isForward ? L('Add a note (optional)…', 'أضف ملاحظة (اختياري)…') : L('Write your message…', 'اكتب رسالتك…')}
                aria-label={t('body')}
              />
            </div>

            {isForward && source && (
              <div className="mc-forward">
                <div className="mc-forward-head">
                  <span>{L('Forwarded message', 'رسالة محوّلة')}</span>
                  <time>{formatDateTime(source.scheduledAt ?? source.createdAt, lang)}</time>
                </div>
                <div className="mc-forward-from"><bdi>{resolve(source.from).address || resolve(source.from).displayName}</bdi></div>
                <p>{source.body}</p>
                {source.attachments && source.attachments.length > 0 && (
                  <p className="mc-forward-att">{source.attachments.length} {t('attachments')} · {L('carried from original', 'منقولة من الأصل')}</p>
                )}
              </div>
            )}

            <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
            {attachments.length > 0 && (
              <div className="mc-attachments">
                {attachments.map((a) => (
                  <span key={a.id} className="mc-att">
                    {a.dataUrl && a.type.startsWith('image/') ? <img src={a.dataUrl} alt="" /> : <FileText size={13} />}
                    <span className="mc-att-name">{a.name}</span>
                    <span className="mc-att-size">{humanSize(a.size)}</span>
                    <button type="button" onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))} aria-label={`${L('Remove', 'إزالة')} ${a.name}`}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="py-4"><EmptyState title={t('canReceiveOnly')} subtitle={t('noPermission')} /></div>
        )}
      </Sheet>

      <Modal open={confirmClose} onClose={() => setConfirmClose(false)}>
        <div className="space-y-4">
          <div className="text-base font-semibold text-slate-800">{L('Close this message?', 'إغلاق هذه الرسالة؟')}</div>
          <p className="text-sm text-slate-500">
            {canDraft
              ? L('You have unsent changes. Save them as a draft to finish later, or discard them.', 'لديك تغييرات لم تُرسل. احفظها كمسودة لإكمالها لاحقًا أو تجاهلها.')
              : L('You have unsent changes that will be lost.', 'لديك تغييرات لم تُرسل وستُفقد.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setConfirmClose(false)}>{L('Keep editing', 'متابعة التحرير')}</Button>
            <Button variant="subtle" className="flex-1" onClick={() => { setConfirmClose(false); onClose() }}>{L('Discard', 'تجاهل')}</Button>
            {canDraft && canSaveDraft && (
              <Button className="flex-1" onClick={() => { setConfirmClose(false); saveDraft() }}>{t('saveDraft')}</Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  )
}
