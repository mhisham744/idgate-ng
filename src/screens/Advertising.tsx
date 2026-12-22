import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bookmark, Check, ChevronDown, ImagePlus, LockKeyhole, Megaphone, Send, UsersRound, X } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useResolveActor } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { MultiChoice, MultiEntry } from '@/components/RecruitmentInputs'
import { useRecipientSources } from '@/lib/userScope'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { actorKey } from '@/lib/identity'
import { advertisingRecipients, emptyAdvertisingCriteria, exclusiveAny, validAdvertisingCriteria } from '@/lib/advertising'
import { inspectCampaignFile, uploadCampaignMedia } from '@/lib/campaignMedia'
import { countryLabel, languageLabel, nationalityLabel, RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES } from '@/lib/recruitment'
import { Button, EmptyState, Field, Input, Select } from '@/ui/primitives'
import type { ActorRef } from '@/types'
import type { AdvertisingCriteria, AdvertisingInput, AdvertisingMedia, AdvertisingType } from '@/types/advertising'
import './advertising.css'

function Section({ number, title, subtitle, children }: { number: string; title: string; subtitle: string; children: ReactNode }) {
  return <section className="campaign-section"><header><span>{number}</span><div><h2>{title}</h2><p>{subtitle}</p></div></header><div className="campaign-section-body">{children}</div></section>
}

export function Advertising() {
  const state = useStore(), navigate = useNavigate(), { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const role = activeAuthorizedRole(state, 'tool.advertising')
  const available = CONCEPT_16_ENABLED && !!role && state.entity(role.entityId)?.marketingServices === true
  return <div className="campaign-page min-w-0 space-y-5 p-4 pb-8 sm:p-6">
    <Button variant="ghost" size="sm" onClick={() => navigate('/tools')}><ArrowLeft size={16} className={isRtl ? 'rotate-180' : ''} />{L('Tools', 'الأدوات')}</Button>
    <header className="campaign-heading"><span className="campaign-symbol"><Megaphone size={24} /></span><div><p>{L('A considered audience. A clear message.', 'جمهور مناسب. رسالة واضحة.')}</p><h1>{L('Advertising', 'الإعلان')}</h1></div></header>
    {!available ? <EmptyState icon={<LockKeyhole size={28} />} title={L('Advertising is not available for this account', 'الإعلان غير متاح لهذا الحساب')} subtitle={!role ? L('Switch to an active virtual account with Advertising permission.', 'انتقل إلى حساب افتراضي نشط لديه صلاحية الإعلان.') : L('An authorized administrator needs to activate Marketing Services in your organization.', 'يحتاج مسؤول مخوّل إلى تفعيل خدمات التسويق في مؤسستك.')} />
      : <AdvertisingComposer key={state.normalId + ':' + actorKey(state.active!)} />}
  </div>
}

function AdvertisingComposer() {
  const state = useStore(), navigate = useNavigate(), { lang, isRtl } = useLang(), resolve = useResolveActor()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const { options, pickerGroups } = useRecipientSources()
  const [type, setType] = useState<AdvertisingType>('advertising'), [title, setTitle] = useState('')
  const [to, setTo] = useState<ActorRef[]>([]), [groupIds, setGroupIds] = useState<string[]>([])
  const [criteria, setCriteria] = useState<AdvertisingCriteria>(emptyAdvertisingCriteria)
  const [mediaFile, setMediaFile] = useState<File | null>(null), [preview, setPreview] = useState('')
  const [uploaded, setUploaded] = useState<AdvertisingMedia>(), [checking, setChecking] = useState(false), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [sent, setSent] = useState(false), [formKey, setFormKey] = useState(0)
  const requestId = useRef(crypto.randomUUID()), fileVersion = useRef(0), sending = useRef(false), disposed = useRef(false), uploadController = useRef<AbortController>()
  const fileInput = useRef<HTMLInputElement>(null)
  const set = <K extends keyof AdvertisingCriteria>(key: K, value: AdvertisingCriteria[K]) => setCriteria(current => ({ ...current, [key]: value }))
  const input: AdvertisingInput = { type, title, to, groupIds, criteria, media: uploaded }
  const audience = useMemo(() => advertisingRecipients({ type, title, to, groupIds, criteria }, state), [criteria, to, groupIds, state, type, title])
  const validCriteria = validAdvertisingCriteria(criteria), required = L('Required', 'مطلوب'), optional = L('Optional', 'اختياري')
  const any = { value: 'any', label: L('Any', 'الكل') }
  const countries = RECRUITMENT_COUNTRIES.map(country => ({ value: country, label: countryLabel(country, lang) }))
  const nationalities = RECRUITMENT_COUNTRIES.map(country => ({ value: country, label: nationalityLabel(country, lang) }))
  const languages = RECRUITMENT_LANGUAGES.map(language => ({ value: language, label: languageLabel(language, lang) }))
  useEffect(() => { disposed.current = false; return () => { disposed.current = true; fileVersion.current++; uploadController.current?.abort() } }, [])
  useEffect(() => {
    if (!mediaFile) { setPreview(''); return }
    const url = URL.createObjectURL(mediaFile); setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [mediaFile])
  const errorText = (code: string) => ({
    'media-too-large': L('Choose a file up to 3 MB.', 'اختر ملفًا بحجم لا يتجاوز ٣ ميغابايت.'),
    'unsupported-media-or-duration': L('Choose a valid JPG, PNG, WebP, GIF or a playable MP4, MOV or WebM video up to 10 seconds.', 'اختر صورة JPG أو PNG أو WebP أو GIF صالحة، أو فيديو MP4 أو MOV أو WebM صالحًا لا يتجاوز ١٠ ثوانٍ.'),
    'media-storage-full': L('Media storage is full. Remove the attachment to send a text post, or try again after storage is made available.', 'مساحة الوسائط ممتلئة. احذف المرفق لإرسال منشور نصي، أو حاول بعد توفير مساحة.'),
    'media-not-authorized': L('Your account or Marketing Services permission changed. Your post was not sent.', 'تغيّرت صلاحيات حسابك أو خدمات التسويق. لم يُرسل المنشور.'),
    'advertising-not-authorized': L('Your account or Marketing Services permission changed. Your post was not sent.', 'تغيّرت صلاحيات حسابك أو خدمات التسويق. لم يُرسل المنشور.'),
    'no-matching-recipients': L('No accounts match these criteria. Review your audience.', 'لا توجد حسابات تطابق هذه المعايير. راجع الجمهور.'),
    'invalid-advertising': L('Complete the title and every required audience field. Use an age range from 0 to 120.', 'أكمل العنوان وجميع معايير الجمهور المطلوبة. استخدم نطاق أعمار من ٠ إلى ١٢٠.'),
  }[code] ?? L('The post could not be sent. Your draft is still here; please try again.', 'تعذّر إرسال المنشور. ما زالت مسودتك محفوظة هنا؛ يرجى المحاولة مرة أخرى.'))
  const chooseFile = async (file: File | undefined) => {
    const version = ++fileVersion.current
    setError(''); setUploaded(undefined); setMediaFile(null); requestId.current = crypto.randomUUID()
    if (!file) { setChecking(false); return }
    setChecking(true)
    try {
      await inspectCampaignFile(file)
      if (!disposed.current && version === fileVersion.current) setMediaFile(file)
    } catch (problem) { if (!disposed.current && version === fileVersion.current) setError(errorText(problem instanceof Error ? problem.message : '')) }
    finally { if (!disposed.current && version === fileVersion.current) setChecking(false); if (fileInput.current) fileInput.current.value = '' }
  }
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (sending.current || checking) return
    if (!title.trim() || !validCriteria) { setError(errorText('invalid-advertising')); return }
    if (!audience.length) { setError(errorText('no-matching-recipients')); return }
    sending.current = true; setBusy(true); setError(''); setSent(false)
    const initiatingKey = actorKey(state.active!), initiatingPerson = state.normalId
    try {
      let media = uploaded
      if (mediaFile && !media) {
        const active = state.active!
        if (active.kind !== 'virtual' || !initiatingPerson) throw new Error('advertising-not-authorized')
        uploadController.current = new AbortController()
        const controller = uploadController.current, timeout = window.setTimeout(() => controller.abort(), 30000)
        try { media = await uploadCampaignMedia(mediaFile, initiatingPerson, active.virtualId, requestId.current, controller.signal) }
        finally { window.clearTimeout(timeout) }
        if (disposed.current) return
        setUploaded(media)
      }
      const latest = useStore.getState()
      if (disposed.current || latest.normalId !== initiatingPerson || !latest.active || actorKey(latest.active) !== initiatingKey) return
      latest.sendAdvertising({ ...input, media })
      setSent(true); setTitle(''); setCriteria(emptyAdvertisingCriteria()); setTo([]); setGroupIds([]); setMediaFile(null); setUploaded(undefined); setFormKey(key => key + 1); requestId.current = crypto.randomUUID()
    } catch (problem) { if (!disposed.current) setError(errorText(problem instanceof Error ? problem.message : '')) }
    finally { sending.current = false; if (!disposed.current) setBusy(false) }
  }
  return <>
    {sent && <div role="status" className="campaign-success"><Check size={20} /><div><strong>{L('Post sent and saved', 'تم إرسال المنشور وحفظه')}</strong><p>{L('Your recipients can see it in Home. A copy is in your Post Store.', 'يمكن للمستلمين رؤيته في الرئيسية. توجد نسخة في مخزن منشوراتك.')}</p><Button type="button" variant="ghost" size="sm" onClick={() => navigate('/settings/post-store')}><Bookmark size={14} />{L('Open Post Store', 'فتح مخزن المنشورات')}</Button></div></div>}
    <form key={formKey} onSubmit={send} aria-label={L('Advertising post', 'منشور إعلاني')} className="space-y-4 min-w-0">
      <fieldset disabled={busy} className="space-y-4 min-w-0">
        <Section number="01" title={L('Your post', 'منشورك')} subtitle={L('Keep the title focused. Add a visual when it helps.', 'اجعل العنوان واضحًا وأضف صورة عند الحاجة.')}>
          <Field label={L('Type', 'النوع')}><Select value={type} onChange={event => setType(event.target.value as AdvertisingType)}><option value="advertising">{L('Advertising', 'إعلان')}</option><option value="publishing">{L('Publishing', 'نشر')}</option></Select></Field>
          <Field label={L('Title', 'العنوان')} hint={required}><Input required maxLength={500} value={title} onChange={event => setTitle(event.target.value)} placeholder={L('What would you like to share?', 'ماذا تود أن تشارك؟')} /></Field>
          <div className="campaign-upload">
            <input ref={fileInput} className="sr-only" type="file" aria-label={L('Upload file', 'رفع ملف')} accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm" onChange={event => void chooseFile(event.target.files?.[0])} />
            {mediaFile && preview ? <><div className="campaign-preview">{mediaFile.type.startsWith('video/') ? <video src={preview} controls playsInline preload="metadata" /> : <img src={preview} alt={L('Attachment preview', 'معاينة المرفق')} />}</div><div className="flex min-w-0 items-center gap-2"><span className="min-w-0 flex-1 break-all text-xs text-slate-600">{mediaFile.name}</span><Button type="button" variant="ghost" size="sm" aria-label={L('Remove attachment', 'إزالة المرفق')} onClick={() => void chooseFile(undefined)}><X size={16} /></Button></div></>
              : <><Button type="button" variant="secondary" disabled={checking} onClick={() => fileInput.current?.click()}><ImagePlus size={18} />{checking ? L('Checking file…', 'جارٍ فحص الملف…') : L('Add picture or video', 'إضافة صورة أو فيديو')}</Button><p>{L('Optional · Up to 3 MB · Video / reel up to 10 seconds', 'اختياري · حتى ٣ ميغابايت · فيديو أو ريل حتى ١٠ ثوانٍ')}</p></>}
          </div>
        </Section>
        <Section number="02" title={L('Choose your audience', 'اختر جمهورك')} subtitle={L('Criteria work together. Values within one field are alternatives.', 'تُطبّق المعايير معًا. القيم داخل الحقل الواحد بدائل.')}>
          <RecipientPicker label={L('To', 'إلى')} options={options} groups={pickerGroups} refs={to} groupIds={groupIds} onChangeRefs={setTo} onChangeGroupIds={setGroupIds} resolveName={ref => resolve(ref).displayName} resolveLabel={ref => resolve(ref).address} isRtl={isRtl} placeholder={L('Optional · Find accounts, groups or nodes', 'اختياري · ابحث عن حسابات أو مجموعات أو عُقد')} />
          <p className="campaign-hint">{L('Leave To empty to match your directory. Selecting accounts, groups or nodes narrows the audience. Private profile details are excluded.', 'اترك حقل إلى فارغًا للمطابقة مع دليلك. تحديد حسابات أو مجموعات أو عُقد يضيّق الجمهور. تُستبعد بيانات الملف الخاصة.')}</p>
          <div className="campaign-grid">
            <MultiChoice label={L('Gender', 'النوع الاجتماعي')} hint={required} options={[{ value: 'Male', label: L('Male', 'ذكر') }, { value: 'Female', label: L('Female', 'أنثى') }, any]} value={criteria.gender} onChange={value => set('gender', exclusiveAny(criteria.gender, value as AdvertisingCriteria['gender']))} />
            <Field label={L('Age', 'العمر')} hint={required}><Select value={criteria.age.mode} onChange={event => set('age', { ...criteria.age, mode: event.target.value as AdvertisingCriteria['age']['mode'] })}><option value="">{L('Select…', 'اختر…')}</option><option value="any">{L('Any', 'الكل')}</option><option value="range">{L('Age range', 'نطاق العمر')}</option></Select></Field>
          </div>
          {criteria.age.mode === 'range' && <div className="campaign-grid">{(['from', 'to'] as const).map(key => <Field key={key} label={key === 'from' ? L('Age from', 'العمر من') : L('Age to', 'العمر إلى')}><Input type="number" required inputMode="numeric" min={0} max={120} step={1} value={criteria.age[key]} onChange={event => set('age', { ...criteria.age, [key]: event.target.value })} /></Field>)}</div>}
          <div className="campaign-grid">{(['nationality1', 'nationality2', 'nationality3'] as const).map((key, index) => <MultiChoice key={key} label={L('Nationality ', 'الجنسية ') + (index + 1)} hint={required} options={[...nationalities, any]} value={criteria[key]} onChange={value => set(key, exclusiveAny(criteria[key], value as AdvertisingCriteria[typeof key]))} />)}
            <MultiChoice label={L('Residence country', 'بلد الإقامة')} hint={required} options={[...countries, any]} value={criteria.residenceCountry} onChange={value => set('residenceCountry', exclusiveAny(criteria.residenceCountry, value as AdvertisingCriteria['residenceCountry']))} />
            <MultiChoice label={L('Mother tongue', 'اللغة الأم')} hint={required} options={CONCEPT_18_ENABLED ? [...languages, any] : languages} value={criteria.motherTongue} onChange={value => set('motherTongue', exclusiveAny(criteria.motherTongue, value as AdvertisingCriteria['motherTongue']))} />
            <MultiEntry label={L('City', 'المدينة')} hint={optional} value={criteria.cities} onChange={value => set('cities', value)} />
          </div>
          <details className="campaign-details group"><summary><span>{L('Education & professional details', 'التعليم والبيانات المهنية')}</span><ChevronDown size={16} className="shrink-0 group-open:rotate-180" /></summary><div className="campaign-grid">{([['schools', 'School', 'المدرسة'], ['universities', 'University', 'الجامعة'], ['postgraduates', 'Postgraduate', 'الدراسات العليا'], ['phds', 'PhD', 'الدكتوراه'], ['skills', 'Specialties & skills', 'التخصصات والمهارات'], ['professions', 'Profession', 'المهنة'], ['titles', 'Title', 'المسمى الوظيفي'], ['industries', 'Industry', 'المجال']] as const).map(([key, en, ar]) => <MultiEntry key={key} label={L(en, ar)} hint={optional} value={criteria[key]} onChange={value => set(key, value)} />)}</div></details>
        </Section>
      </fieldset>
      <div className="campaign-sendbar">
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="campaign-send-row"><div className="campaign-audience"><UsersRound size={20} /><div><strong aria-live="polite">{validCriteria ? L(audience.length + ' matching accounts', audience.length + ' حساب مطابق') : L('Complete your audience', 'أكمل معايير الجمهور')}</strong><p>{validCriteria ? L('Automatically saved to Post Store', 'يُحفظ تلقائيًا في مخزن المنشورات') : L('Choose every required field above', 'اختر جميع الحقول المطلوبة أعلاه')}</p></div></div><Button type="submit" disabled={busy || checking || !title.trim() || !validCriteria || !audience.length}><Send size={16} />{busy ? L('Sending…', 'جارٍ الإرسال…') : L('Send post', 'إرسال المنشور')}</Button></div>
      </div>
    </form>
  </>
}
