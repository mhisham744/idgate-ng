import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { ArrowLeft, CheckCircle2, Megaphone, Send } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useResolveActor } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { useRecipientSources } from '@/lib/userScope'
import { actorKey } from '@/lib/identity'
import { canAnnounce, type AnnouncementInput, type AnnouncementError } from '@/store/announcement'
import type { ActorRef } from '@/types'
import { Button, Card, Field, Select, Textarea } from '@/ui/primitives'
import './classic-workspace.css'

export function Announcement() {
  const { isRtl } = useLang(), navigate = useNavigate(), resolve = useResolveActor()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const context = useStore(useShallow(s => ({ normalId: s.normalId, active: s.active, virtuals: s.virtuals, entities: s.entities, profiles: s.profiles, virtual: s.virtual, entity: s.entity, can: s.can })))
  const { options, pickerGroups, expandGroup } = useRecipientSources()
  const [type, setType] = useState<AnnouncementInput['type'] | ''>(''), [description, setDescription] = useState('')
  const [to, setTo] = useState<ActorRef[]>([]), [groupIds, setGroupIds] = useState<string[]>([])
  const [error, setError] = useState<AnnouncementError | ''>(''), [sent, setSent] = useState(0)
  const identity = context.active ? actorKey(context.active) : ''
  useEffect(() => { setType(''); setDescription(''); setTo([]); setGroupIds([]); setError(''); setSent(0) }, [context.normalId, identity])
  const allowed = canAnnounce(context)
  const count = new Set([...to, ...groupIds.flatMap(expandGroup)].map(actorKey)).size
  const errors: Record<AnnouncementError, string> = {
    'not-authorized': L('Your current role is no longer authorized to send announcements.', 'لم يعد دورك الحالي مصرحًا له بإرسال إعلانات رسمية.'),
    'invalid-fields': L('Select a type and enter a description.', 'اختر النوع وأدخل الوصف.'),
    'invalid-recipients': L('Your Directory changed. Review and select the recipients again.', 'تغير دليلك. راجع المستلمين وحددهم مجددًا.'),
    'no-recipients': L('Select at least one reachable recipient.', 'اختر مستلمًا واحدًا متاحًا على الأقل.'),
    'storage-failed': L('Your browser could not save the announcement. Free device storage and retry. Nothing was sent.', 'تعذر حفظ الإعلان في المتصفح. وفر مساحة على الجهاز وحاول مجددًا. لم يتم إرسال شيء.'),
  }
  const send = () => {
    if (!type) return
    const result = useStore.getState().sendAnnouncement({ type, description, to, groupIds })
    if (!result.ok) { setError(result.error); return }
    setSent(result.count); setError(''); setDescription(''); setTo([]); setGroupIds([])
  }
  return <div className="cw-page" data-testid="announcement-page">
    <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate('/tools')}><ArrowLeft size={16} />{L('Tools', 'الأدوات')}</Button>
    <header className="cw-page-heading"><div><p className="cw-eyebrow">{L('OFFICIAL COMMUNICATION', 'التواصل الرسمي')}</p><h1>{L('Announcement', 'إعلان رسمي')}</h1><p>{L('Share an official statement with your Directory.', 'شارك بيانًا رسميًا مع دليلك.')}</p></div><Megaphone size={28} /></header>
    {!allowed ? <Card className="p-6"><h2 className="font-semibold">{L('Choose an authorized Com. Admin. account', 'اختر حساب مسؤول تواصل مصرحًا')}</h2><p className="mt-2 text-sm text-slate-500">{L('An active virtual account classified Com. Admin. with Announcement permission is required. Your organization administrator can assign both in the organization settings.', 'يلزم حساب افتراضي نشط مصنف مسؤول تواصل ويحمل صلاحية الإعلان الرسمي. يمكن لمسؤول المؤسسة تعيينهما في إعدادات المؤسسة.')}</p></Card> : <div className="mx-auto w-full max-w-3xl space-y-4">
      {sent > 0 && <Card className="p-4"><div role="status" className="flex gap-3"><CheckCircle2 className="shrink-0 text-gate-600" size={22} /><div><strong>{L('Announcement sent', 'تم إرسال الإعلان')}</strong><p className="mt-1 text-sm text-slate-500">{L(sent + ' accounts received a private, no-reply message.', 'استلم ' + sent + ' حسابًا رسالة خاصة لا تقبل الرد.')}</p><Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/messages?folder=sent')}>{L('View sent messages', 'عرض الرسائل المرسلة')}</Button></div></div></Card>}
      <Card className="space-y-5 p-5 sm:p-6">
        <Field label={L('Type', 'النوع')} required><Select aria-label={L('Type', 'النوع')} value={type} onChange={e => setType(e.target.value as AnnouncementInput['type'])}><option value="">{L('Select type…', 'اختر النوع…')}</option><option value="statement">{L('Statement', 'بيان')}</option><option value="declaration">{L('Declaration', 'تصريح')}</option></Select></Field>
        <RecipientPicker label={L('To', 'إلى')} required options={options} groups={pickerGroups} refs={to} groupIds={groupIds} onChangeRefs={setTo} onChangeGroupIds={setGroupIds} resolveName={ref => resolve(ref).displayName} resolveLabel={ref => { const info = resolve(ref); return info.displayName + ' — ' + info.address }} placeholder={L('Search your Directory…', 'ابحث في دليلك…')} isRtl={isRtl} />
        <Field label={L('Description', 'الوصف')} required><Textarea aria-label={L('Description', 'الوصف')} rows={6} maxLength={10000} value={description} onChange={e => setDescription(e.target.value)} /></Field>
        <p className="text-sm leading-relaxed text-slate-500">{L('Recipients receive an automatic message. Replies are disabled and other recipients are kept private.', 'يتلقى المستلمون رسالة تلقائية لا تقبل الرد، مع الحفاظ على خصوصية المستلمين الآخرين.')}</p>
        {error && <p role="alert" className="text-sm text-rose-600">{errors[error]}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-slate-500">{L(count + ' selected accounts', count + ' حسابات محددة')}</span><Button onClick={send} disabled={!allowed || !type || !description.trim() || count === 0}><Send size={16} />{L('Send', 'إرسال')}</Button></div>
      </Card>
    </div>}
  </div>
}
