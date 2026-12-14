import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock3, Send, TicketCheck } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { actorKey } from '@/lib/identity'
import { canViewIdGatePass, idGatePassErrorMessage, idGatePassStatus, idGatePassStatusLabel, idGatePassTypeLabel, passDay, passTimeZone, validPassDate } from '@/lib/idgatePass'
import type { IdGatePassEntryType } from '@/types/idgatePass'
import { IDGatePassCard, usePassNow } from '@/components/IDGatePassCard'
import { Button, Field, Input, Select, Sheet } from '@/ui/primitives'
import './classic-workspace.css'

export function IDGatePass() {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requestedPassId = params.get('pass')
  const active = useStore(state => state.active)
  const normalId = useStore(state => state.normalId)
  const passes = useStore(state => state.idgatePasses)
  const canIssue = useStore(state => !!activeAuthorizedRole(state, 'tool.idgatePass'))
  const canReadLog = useStore(state => !!activeAuthorizedRole({ ...state, can: key => state.can(key) || state.can(key, 'display') }, 'tool.idgatePass'))
  const [tab, setTab] = useState<'issue' | 'log'>('issue')
  const [entryType, setEntryType] = useState<IdGatePassEntryType | ''>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [recipientAddress, setRecipientAddress] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activeOnly, setActiveOnly] = useState(false)
  const [selectedPass, setSelectedPass] = useState<string | null>(null)
  const sending = useRef(false)
  const now = usePassNow()
  const today = passDay(passTimeZone(), now)
  const actor = active ? actorKey(active) : ''
  useEffect(() => { setEntryType(''); setDateFrom(''); setDateTo(''); setRecipientAddress(''); setSelectedPass(null); setError(''); setNotice('') }, [normalId, actor])

  if (!CONCEPT_16_ENABLED) return <div className="cw-page"><h1>{L('IDGate Pass is unavailable', 'تصريح IDGate غير متاح')}</h1></div>
  if (requestedPassId) return <div className="cw-page idp-page"><Button variant="ghost" onClick={() => navigate('/messages')}><ArrowLeft size={16} />{L('Back to Messages', 'العودة إلى الرسائل')}</Button><div className="idp-received"><IDGatePassCard passId={requestedPassId} /></div></div>

  const myPasses = canReadLog && active?.kind === 'virtual' ? passes.filter(pass => actorKey(pass.from) === actor && canViewIdGatePass(pass, useStore.getState())).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []
  const visible = activeOnly ? myPasses.filter(pass => idGatePassStatus(pass, now) === 'active') : myPasses
  const activeCount = myPasses.filter(pass => idGatePassStatus(pass, now) === 'active').length
  const valid = !!entryType && validPassDate(dateFrom) && validPassDate(dateTo) && dateFrom >= today && dateTo >= dateFrom && !!recipientAddress.trim()
  const send = () => {
    if (sending.current || !entryType) return
    sending.current = true
    try {
      const result = useStore.getState().issueIdGatePass({ entryType, dateFrom, dateTo, recipientAddress })
      if (!result.ok) { setError(idGatePassErrorMessage(result.error, isRtl)); return }
      setError(''); setNotice(L('Pass sent as an automatic, no-reply message.', 'تم إرسال التصريح في رسالة تلقائية لا يمكن الرد عليها.'))
      setEntryType(''); setDateFrom(''); setDateTo(''); setRecipientAddress(''); setTab('log'); setActiveOnly(false)
    } finally { sending.current = false }
  }
  return <div className="cw-page idp-page">
    <header className="cw-page-heading"><div><p className="cw-eyebrow">{L('ACCESS & AUTHORITY', 'الدخول والصلاحيات')}</p><h1>{L('IDGate Pass', 'تصريح IDGate')}</h1><p>{L('Grant an entry pass directly to an account.', 'امنح تصريح دخول مباشرة إلى حساب.')}</p></div></header>
    <div className="idp-tabs" role="tablist" aria-label={L('IDGate Pass sections', 'أقسام تصريح IDGate')}><button type="button" role="tab" aria-selected={tab === 'issue'} onClick={() => setTab('issue')}><TicketCheck size={17} />{L('Issue pass', 'إصدار تصريح')}</button><button type="button" role="tab" aria-selected={tab === 'log'} onClick={() => setTab('log')}><Clock3 size={17} />{L('Log', 'السجل')}<span>{myPasses.length}</span></button></div>
    {notice && <p className="idp-notice" role="status"><CheckCircle2 size={17} />{notice}</p>}
    {tab === 'issue' ? canIssue ? <form className="idp-form" onSubmit={event => { event.preventDefault(); if (valid) send() }}>
      <div className="idp-form-heading"><TicketCheck size={22} /><div><h2>{L('Create a pass', 'إنشاء تصريح')}</h2><p>{L('The recipient receives the QR code and complete pass details in Messages.', 'يتلقى المستلم رمز QR وجميع تفاصيل التصريح في الرسائل.')}</p></div></div>
      <Field label={L('Pass', 'التصريح')} required><Select aria-label={L('Pass', 'التصريح')} value={entryType} onChange={event => setEntryType(event.target.value as IdGatePassEntryType | '')} required><option value="">{L('Select entry type…', 'اختر نوع الدخول…')}</option><option value="one-entry">{idGatePassTypeLabel('one-entry', isRtl)}</option><option value="multiple-entry">{idGatePassTypeLabel('multiple-entry', isRtl)}</option></Select></Field>
      <fieldset className="idp-date-fields"><legend>{L('Date', 'التاريخ')}</legend><div><Field label={L('From', 'من')} required><Input aria-label={L('From date', 'تاريخ البداية')} type="date" min={today} value={dateFrom} onChange={event => setDateFrom(event.target.value)} required /></Field><Field label={L('To', 'إلى')} required><Input aria-label={L('To date', 'تاريخ النهاية')} type="date" min={dateFrom || today} value={dateTo} onChange={event => setDateTo(event.target.value)} required /></Field></div><p className="idp-caption">{L('Both dates included', 'يشمل تاريخي البداية والنهاية')} · {passTimeZone()}</p></fieldset>
      <Field label={L('To', 'إلى')} required><Input dir="ltr" aria-label={L('Recipient account address', 'عنوان حساب المستلم')} placeholder={L('Personal internal code or full virtual address', 'الرمز الداخلي أو العنوان الافتراضي الكامل')} value={recipientAddress} onChange={event => { setRecipientAddress(event.target.value); setError('') }} autoComplete="off" spellCheck={false} required /></Field>
      <p className="idp-caption">{L('One account per pass. Enter the complete address.', 'حساب واحد لكل تصريح. أدخل العنوان كاملًا.')}</p>
      {error && <p className="idp-error" role="alert">{error}</p>}
      <div className="idp-form-footer"><span>{L('Automatic message · No reply', 'رسالة تلقائية · بدون رد')}</span><Button type="submit" disabled={!valid}><Send size={16} />{L('Send', 'إرسال')}</Button></div>
    </form> : <div className="idp-empty"><TicketCheck size={28} /><h2>{L('Use an authorized virtual account', 'استخدم حسابًا افتراضيًا مخولًا')}</h2><p>{L('Switch to an active organization role with IDGate Pass permission to issue a pass. Received passes are available in Messages.', 'انتقل إلى دور مؤسسي نشط لديه صلاحية تصريح IDGate لإصدار تصريح. التصاريح المستلمة متاحة في الرسائل.')}</p></div> : <section className="idp-log" aria-label={L('Pass log', 'سجل التصاريح')}>
      <div className="idp-log-heading"><div><h2>{L('Generated passes', 'التصاريح الصادرة')}</h2><p>{L(`${activeCount} active · ${myPasses.length} total`, `${activeCount} نشط · ${myPasses.length} إجمالي`)}</p></div><label className="idp-filter"><input type="checkbox" checked={activeOnly} onChange={event => setActiveOnly(event.target.checked)} />{L('Active passes only', 'التصاريح النشطة فقط')}</label></div>
      {visible.length ? <div className="idp-log-list">{visible.map(pass => { const status = idGatePassStatus(pass, now); return <button type="button" className="idp-log-row" key={pass.id} onClick={() => setSelectedPass(pass.id)} aria-label={L('Open pass for ', 'فتح تصريح لـ ') + pass.recipientName}><span className="idp-log-icon"><TicketCheck size={21} /></span><span className="idp-log-copy"><strong>{pass.recipientName}</strong><small dir="ltr">{pass.recipientAddress}</small><span>{idGatePassTypeLabel(pass.entryType, isRtl)} · <time>{pass.dateFrom}</time> — <time>{pass.dateTo}</time></span></span><span className={`idp-status idp-status-${status}`}>{idGatePassStatusLabel(status, isRtl)}</span><ArrowUpRight size={16} /></button> })}</div> : <div className="idp-empty"><TicketCheck size={28} /><h3>{activeOnly ? L('No active passes', 'لا توجد تصاريح نشطة') : L('No passes yet', 'لا توجد تصاريح بعد')}</h3><p>{L('Passes issued by the current account appear here.', 'تظهر هنا التصاريح الصادرة من الحساب الحالي.')}</p></div>}
    </section>}
    <Sheet open={!!selectedPass} onClose={() => setSelectedPass(null)} title={L('IDGate Pass', 'تصريح IDGate')} className="idp-details-sheet">{selectedPass && <IDGatePassCard passId={selectedPass} />}</Sheet>
  </div>
}
