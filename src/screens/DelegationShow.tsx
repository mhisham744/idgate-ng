import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ShieldCheck, Check, Send, ScrollText, ArrowUpRight } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey, formatDate } from '@/lib/identity'
import { useResolveActor } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { useDirectory } from '@/lib/userScope'
import { formatValidity, shareableDelegations, withinWindow } from '@/lib/delegationShares'
import { Button, Card, Input, Field, EmptyState, Badge, Sheet, cx } from '@/ui/primitives'
import type { ActorRef, Validity } from '@/types'

/** Share existing authority as information, with an independent log. */
export function DelegationShow() {
  const nav = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const state = useStore()
  const { active, normalId, delegationShares, shareDelegations } = state
  const resolve = useResolveActor()
  const dir = useDirectory()
  const activeKey = active ? actorKey(active) : ''
  const activeVirtual = active?.kind === 'virtual' ? state.virtual(active.virtualId) : undefined
  const grants = activeVirtual && normalId ? shareableDelegations(state, activeVirtual.id, normalId) : []
  const [refs, setRefs] = useState<ActorRef[]>([])
  const [selected, setSelected] = useState<Record<string, Validity>>({})
  const [tab, setTab] = useState<'sent' | 'received'>('sent')
  const [viewId, setViewId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const openingPointer = useRef<{ x: number; y: number; time: number }>()
  const log = delegationShares.filter(record => actorKey(tab === 'sent' ? record.from : record.to) === activeKey)
  const viewed = log.find(record => record.id === viewId)
  const validSelection = Object.entries(selected).length > 0 && Object.entries(selected).every(([key, validity]) => {
    const grant = grants.find(item => item.key === key)
    return !!grant && withinWindow(validity, grant.validity)
  })
  useEffect(() => { setRefs([]); setSelected({}); setViewId(null); setFeedback(''); setError('') }, [activeKey, normalId])
  const toggle = (key: string, validity: Validity) => setSelected(current => {
    if (!(key in current)) return { ...current, [key]: validity }
    const next = { ...current }; delete next[key]; return next
  })
  const send = () => {
    const sent = shareDelegations(refs, Object.entries(selected).map(([key, validity]) => ({ key, validity })))
    if (!sent) { setError(L('Already shared, or the selected authority or recipient is no longer available.', 'تمت المشاركة بالفعل، أو لم يعد التفويض أو المستلم المحدد متاحًا.')); return }
    setFeedback(L('Shared. Each recipient received a private no-reply notice.', 'تمت المشاركة. تلقى كل مستلم إشعارًا خاصًا بلا رد.'))
    setError(''); setRefs([]); setSelected({}); setTab('sent')
  }
  return <div className="cw-page min-w-0 space-y-5 pb-8">
    <Button variant="ghost" size="sm" onClick={() => nav('/settings')}><ChevronLeft size={18} className={isRtl ? 'rotate-180' : ''} />{t('settings')}</Button>
    <header className="cw-page-heading"><div><p className="cw-eyebrow">{L('AUTHORITY & TRUST', 'الصلاحية والثقة')}</p><h1>{L('Delegation Share', 'مشاركة التفويض')}</h1><p>{L('Share the authority held by this account with people in your Directory.', 'شارك الصلاحية الممنوحة لهذا الحساب مع الأشخاص في دليلك.')}</p></div></header>
    {feedback && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{feedback}</p>}
    {!activeVirtual ? <Card className="p-4 text-sm text-slate-500">{L('Use a virtual account to share its authority. Received shares are available in the log below.', 'استخدم حسابًا افتراضيًا لمشاركة صلاحيته. المشاركات المستلمة متاحة في السجل أدناه.')}</Card> : <Card className="min-w-0 space-y-5 p-4 sm:p-5">
      <RecipientPicker key={activeKey + ':' + feedback} label={L('Find recipient', 'ابحث عن مستلم')} required options={dir.people} groups={[]} refs={refs} groupIds={[]} onChangeRefs={setRefs} onChangeGroupIds={() => {}} resolveName={ref => resolve(ref).displayName} resolveLabel={ref => resolve(ref).displayName + ' · ' + resolve(ref).address} placeholder={L('Type a name or address from your Directory…', 'اكتب اسمًا أو عنوانًا من دليلك…')} isRtl={isRtl} />
      <div className="space-y-3"><h2 className="text-sm font-semibold text-slate-800">{L('Select delegations', 'اختر التفويضات')}</h2>
        {!grants.length && <p className="text-sm text-slate-500">{L('This account has no active delegated authority to share.', 'لا توجد صلاحيات مفوّضة نشطة لهذا الحساب لمشاركتها.')}</p>}
        {grants.map(grant => {
          const on = grant.key in selected
          const validity = selected[grant.key] ?? grant.validity
          return <div key={grant.key} className={cx('min-w-0 rounded-xl border p-3', on ? 'border-gate-300 bg-gate-50/40' : 'border-slate-200')}>
            <button type="button" aria-pressed={on} onClick={() => toggle(grant.key, grant.validity)} className="flex min-h-11 w-full items-center gap-3 text-start">
              <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-gate-600 bg-gate-600 text-light' : 'border-slate-300')}>{on && <Check size={14} />}</span>
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-slate-800 [overflow-wrap:anywhere]">{grant.subject}</span><span className="mt-1 block text-xs text-slate-500 [overflow-wrap:anywhere]">{L('Maximum amount', 'أقصى مبلغ')}: {grant.limitAmount?.toLocaleString() ?? grant.limitText ?? '—'} · {L('Authorizations', 'عدد التفويضات')}: {grant.authorizationsRequired ?? '—'}</span></span>
            </button>
            {on && <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
              <p className="text-xs text-slate-500">{L('Validity', 'الصلاحية')}: {formatValidity(grant.validity, isRtl)}</p>
              <div className="flex flex-wrap gap-2">
                {grant.validity.open && <Button size="sm" variant={validity.open ? 'primary' : 'secondary'} onClick={() => setSelected(current => ({ ...current, [grant.key]: { open: true } }))}>{L('Open-ended', 'مفتوحة')}</Button>}
                <Button size="sm" variant={!validity.open ? 'primary' : 'secondary'} onClick={() => setSelected(current => ({ ...current, [grant.key]: { ...validity, open: false } }))}>{L('Limited', 'محدودة')}</Button>
              </div>
              {!validity.open && <div className="grid min-w-0 grid-cols-2 gap-2"><Field label={L('From', 'من')}><Input type="date" value={validity.from ?? ''} onChange={event => setSelected(current => ({ ...current, [grant.key]: { ...validity, from: event.target.value } }))} /></Field><Field label={L('To', 'إلى')}><Input type="date" value={validity.to ?? ''} onChange={event => setSelected(current => ({ ...current, [grant.key]: { ...validity, to: event.target.value } }))} /></Field></div>}
              {!withinWindow(validity, grant.validity) && <p role="alert" className="text-xs text-rose-600">{L('Choose a valid date range within the original authority’s validity.', 'اختر نطاقًا زمنيًا صحيحًا ضمن صلاحية التفويض الأصلي.')}</p>}
            </div>}
          </div>
        })}
      </div>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <Button full disabled={!refs.length || !validSelection || !state.can('tool.delegationDisplay')} onClick={send}><Send size={16} />{t('send')}</Button>
    </Card>}
    <section className="min-w-0 space-y-3" aria-label={L('Delegation Share log', 'سجل مشاركة التفويض')}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-base font-semibold text-slate-800"><ScrollText size={18} />{L('Log', 'السجل')}</h2><div className="flex gap-2"><Button size="sm" variant={tab === 'sent' ? 'primary' : 'secondary'} onClick={() => { setTab('sent'); setViewId(null) }}>{L('Sent', 'المرسلة')}</Button><Button size="sm" variant={tab === 'received' ? 'primary' : 'secondary'} onClick={() => { setTab('received'); setViewId(null) }}>{L('Received', 'المستلمة')}</Button></div></div>
      {!log.length ? <EmptyState icon={<ShieldCheck size={24} />} title={L('No shared delegations', 'لا توجد تفويضات مشتركة')} /> : log.map(record => <button key={record.id} type="button" data-testid="delegation-share-row" onClick={event => { openingPointer.current = event.detail ? { x: event.clientX, y: event.clientY, time: performance.now() } : undefined; setViewId(record.id) }} onDoubleClick={() => setViewId(record.id)} className="w-full min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-start focus-visible:ring-2 focus-visible:ring-gate-500">
        <div className="flex items-start gap-3"><span className="min-w-0 flex-1"><strong className="block text-sm text-slate-800 [overflow-wrap:anywhere]">{record.snapshot.subject}</strong><span className="mt-1 block text-xs text-slate-500 [overflow-wrap:anywhere]">{tab === 'sent' ? record.snapshot.recipientName : record.snapshot.userName}</span></span><ArrowUpRight size={17} className="shrink-0 text-gate-600" /></div>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={record.status === 'active' ? 'green' : 'red'}>{record.status === 'active' ? L('Shared', 'تمت المشاركة') : L('No longer valid', 'لم يعد ساريًا')}</Badge><span className="text-xs text-slate-400">{formatDate(record.sharedAt, lang)}</span></div>
      </button>)}
    </section>
    <div className="contents" onClickCapture={event => { if (openingPointer.current && performance.now() - openingPointer.current.time < 500 && Math.abs(event.clientX - openingPointer.current.x) <= 4 && Math.abs(event.clientY - openingPointer.current.y) <= 4 && event.target instanceof HTMLElement && event.target.classList.contains('ui-dialog-backdrop')) event.stopPropagation() }}>
      <Sheet open={!!viewed} onClose={() => setViewId(null)} title={L('Shared delegation details', 'تفاصيل التفويض المشترك')}>
        {viewed && <div className="space-y-5"><dl className="space-y-3">{[
          [L('Recipient name', 'اسم المستلم'), viewed.snapshot.recipientName], [L('Recipient address', 'عنوان المستلم'), viewed.snapshot.recipientAddress],
          [L('Subject', 'الموضوع'), viewed.snapshot.subject], [L('Maximum amount', 'أقصى مبلغ'), viewed.snapshot.limitAmount?.toLocaleString() ?? viewed.snapshot.limitText],
          [L('Number of authorizations', 'عدد التفويضات'), viewed.snapshot.authorizationsRequired], [L('Validity', 'الصلاحية'), formatValidity(viewed.snapshot.validity, isRtl)],
          [L('Organization', 'المؤسسة'), viewed.snapshot.organization], [L('User name', 'اسم المستخدم'), viewed.snapshot.userName], [L('Account address', 'عنوان الحساب'), viewed.snapshot.accountAddress],
        ].map(([label, value]) => <div key={label as string} className="grid min-w-0 gap-1 border-b border-slate-100 pb-3 sm:grid-cols-2"><dt className="text-xs text-slate-500">{label}</dt><dd className="min-w-0 whitespace-pre-wrap text-sm text-slate-800 [overflow-wrap:anywhere]">{value ?? '—'}</dd></div>)}</dl>
          {viewed.history.length > 0 && <section className="space-y-2"><h3 className="text-sm font-semibold text-slate-800">{L('Updates', 'التحديثات')}</h3>{viewed.history.map((event, index) => <p key={index} className="text-xs text-slate-500">{formatDate(event.at, lang)} · {event.reason}</p>)}</section>}
        </div>}
      </Sheet>
    </div>
  </div>
}
