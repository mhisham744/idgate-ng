import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { ArrowLeft, CheckCircle2, FileText, Send, UsersRound } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useResolveActor } from '@/components/identity'
import { actorKey } from '@/lib/identity'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { IDGATE_NOTE_TYPES, idgateNoteRecipients, idgateNoteTypeLabel, type IdGateNoteType } from '@/lib/idgateNotes'
import { Button, Card, Field, Select, Textarea } from '@/ui/primitives'
import './classic-workspace.css'

export function IDGateNote() {
  const { isRtl } = useLang(), navigate = useNavigate(), resolve = useResolveActor()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const context = useStore(useShallow(s => ({ normalId: s.normalId, active: s.active, normals: s.normals, virtuals: s.virtuals, entities: s.entities, profiles: s.profiles, contactRequests: s.contactRequests, virtual: s.virtual, entity: s.entity, can: s.can, canCommunicate: s.canCommunicate })))
  const allowed = CONCEPT_16_ENABLED && !!activeAuthorizedRole(context, 'tool.idgateNote')
  const recipients = useMemo(() => idgateNoteRecipients(context), [context])
  const [type, setType] = useState<IdGateNoteType | ''>(''), [description, setDescription] = useState('')
  const [error, setError] = useState(''), [sent, setSent] = useState(0)
  const identity = context.active ? actorKey(context.active) : ''
  useEffect(() => { setType(''); setDescription(''); setError(''); setSent(0) }, [context.normalId, identity])
  const valid = allowed && !!type && description.trim().length > 0 && description.trim().length <= 10000 && recipients.length > 0
  const send = () => {
    if (!valid || !type) return
    const state = useStore.getState(), latest = idgateNoteRecipients(state)
    if (!latest.length) { setError(L('No eligible Com. Admin. accounts are currently reachable.', 'لا توجد حسابات مسؤول تواصل مؤهلة يمكن الوصول إليها حاليًا.')); return }
    try {
      const id = state.createNotification({ kind: 'idgate', idgateType: type, to: latest, subject: L('IDGate Note · ', 'إفادة IDGate · ') + idgateNoteTypeLabel(type, isRtl), body: description.trim() })
      if (!id) { setError(L('This note could not be sent. Check your current role and recipients.', 'تعذر إرسال الإفادة. تحقق من دورك الحالي والمستلمين.')); return }
      setSent(latest.length); setDescription(''); setError('')
    } catch { setError(L('Your browser could not save the note. Please free device storage and retry.', 'تعذر حفظ الإفادة في المتصفح. وفر مساحة على الجهاز وحاول مجددًا.')) }
  }
  return <div className="cw-page" data-testid="idgate-note-page">
    <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate('/tools')}><ArrowLeft size={16} />{L('Tools', 'الأدوات')}</Button>
    <header className="cw-page-heading"><div><p className="cw-eyebrow">{L('OFFICIAL COMMUNICATION', 'التواصل الرسمي')}</p><h1>{L('IDGate Note', 'إفادة IDGate')}</h1><p>{L('Reach Com. Admin. accounts and follow the response through to closure.', 'تواصل مع حسابات مسؤول التواصل وتابع الرد حتى إغلاق الإفادة.')}</p></div><FileText size={28} /></header>
    {!allowed ? <Card className="p-6"><h2 className="font-semibold">{L('Choose an authorized organization role', 'اختر دورًا مؤسسيًا مصرحًا')}</h2><p className="mt-2 text-sm text-slate-500">{L('An active virtual account with IDGate Note permission is required.', 'يلزم حساب افتراضي نشط يحمل صلاحية إفادة IDGate.')}</p></Card> : <div className="mx-auto w-full max-w-3xl space-y-4">
      {sent > 0 && <Card className="p-4"><div role="status" className="flex gap-3"><CheckCircle2 className="shrink-0 text-gate-600" size={22} /><div><strong>{L('IDGate Note sent', 'تم إرسال إفادة IDGate')}</strong><p className="mt-1 text-sm text-slate-500">{L(`${sent} Com. Admin. accounts received this note.`, `تم إرسال الإفادة إلى ${sent} من حسابات مسؤول التواصل.`)}</p><Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/notifications?folder=sent')}>{L('View sent notes', 'عرض الإفادات المرسلة')}</Button></div></div></Card>}
      <Card className="space-y-5 p-5 sm:p-6">
        <Field label={L('Type', 'النوع')} required><Select aria-label={L('Type', 'النوع')} value={type} onChange={e => { setType(e.target.value as IdGateNoteType); setSent(0) }}><option value="">{L('Select type…', 'اختر النوع…')}</option>{IDGATE_NOTE_TYPES.map(item => <option key={item.value} value={item.value}>{isRtl ? item.ar : item.en}</option>)}</Select></Field>
        <Field label={L('Description', 'الوصف')} required><Textarea aria-label={L('Description', 'الوصف')} rows={5} maxLength={10000} value={description} onChange={e => { setDescription(e.target.value); setSent(0) }} /></Field>
        <section className="rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label={L('Automatic recipients', 'المستلمون التلقائيون')}><div className="flex items-center gap-2 text-sm font-semibold"><UsersRound size={17} />{L('Com. Admin. recipients', 'المستلمون من مسؤول التواصل')} <span className="text-slate-500">{recipients.length}</span></div><p className="mt-2 text-xs leading-relaxed text-slate-500">{L('Active Com. Admin. accounts in your Directory. Each recipient follows the normal task-note response and closure process.', 'حسابات مسؤول التواصل النشطة في دليلك. يتبع كل مستلم إجراءات الرد والإغلاق المعتادة لإفادة المهمة.')}</p>{recipients.length ? <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">{recipients.map(ref => <li key={actorKey(ref)} className="break-words text-sm">{resolve(ref).displayName}</li>)}</ul> : <p className="mt-3 text-sm text-slate-600">{L('No eligible recipients. An organization administrator can assign the Com. Admin. entity class to an active virtual account.', 'لا يوجد مستلمون مؤهلون. يمكن لمسؤول المؤسسة تعيين فئة مسؤول التواصل لحساب افتراضي نشط.')}</p>}</section>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end"><Button onClick={send} disabled={!valid}><Send size={16} />{L('Send', 'إرسال')}</Button></div>
      </Card>
    </div>}
  </div>
}
