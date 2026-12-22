import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Briefcase, MapPin, Building2, Users, UserCheck, Star, Lock, Eye, Pencil, Send, CheckCircle2 } from 'lucide-react'
import { AccountSwitcher } from '@/components/AccountSwitcher'
import { MultiChoice } from '@/components/RecruitmentInputs'
import { RecipientPicker } from '@/components/RecipientPicker'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { useResolveActor } from '@/components/identity'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { actorKey, relativeTime, formatDate } from '@/lib/identity'
import { useDirectory } from '@/lib/userScope'
import { RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES, FLUENCY_LEVELS, countryLabel, nationalityLabel, languageLabel } from '@/lib/recruitment'
import type { Fluency } from '@/lib/recruitment'
import { credentialPayload, hashObject, makeSerial, simulatedSignature } from '@/lib/crypto'
import { Button, Card, Badge, Field, Input, Textarea, Select, EmptyState, Sheet } from '@/ui/primitives'
import { INDUSTRY_LABELS } from '@/data/reference'
import type { ActorRef, Country, Industry, Language, Vacancy } from '@/types'

export function VacancyLog() {
  return <Vacancies mode="log" />
}

/** Create and Log have separate entry points; searching lives in FindVacancy. */
export function Vacancies({ mode = 'create' }: { mode?: 'create' | 'log' } = {}) {
  const isLog = mode === 'log'
  const navigate = useNavigate()
  const { lang, t, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const vacancies = useStore(s => s.vacancies)
  const active = useStore(s => s.active)
  const virtual = useStore(s => s.virtual)
  const entity = useStore(s => s.entity)
  const can = useStore(s => s.can)
  const publishVacancy = useStore(s => s.publishVacancy)
  const activeVirtual = active?.kind === 'virtual' ? virtual(active.virtualId) : undefined
  const canPost = !!activeVirtual && can('tool.createVacancy')
  const activeKey = active ? actorKey(active) : ''
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [generation, setGeneration] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    setEditingId(null); setViewId(null); setFeedback(''); setError('')
  }, [activeKey])
  const sorted = vacancies.filter(v => !!activeVirtual && v.entityId === activeVirtual.entityId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const viewed = sorted.find(v => v.id === viewId)
  const editing = sorted.find(v => v.id === editingId && v.status === 'draft')
  const expired = (v: Vacancy) => !!v.validUntil && new Date(v.validUntil + 'T23:59:59').getTime() < Date.now()
  const saved = (posted: boolean) => {
    setEditingId(null); setError(''); setGeneration(x => x + 1)
    setFeedback(posted ? L('Vacancy posted.', 'تم نشر الوظيفة.') : L('Vacancy saved. It is available in Statements under Vacancy Log.', 'تم حفظ الوظيفة. ستجدها في سجل الوظائف ضمن الإفادات.'))
  }
  const publish = (id: string) => {
    if (publishVacancy(id)) saved(true)
    else setError(L('This vacancy could not be posted. Check its required fields, validity and your organization permissions.', 'تعذّر نشر الوظيفة. راجع الحقول المطلوبة والصلاحية وصلاحياتك في المؤسسة.'))
  }
  return <div className={isLog ? 'min-w-0 space-y-4' : 'cw-page min-w-0 space-y-5 pb-8'}>
    {!isLog && <Button variant="ghost" size="sm" onClick={() => navigate(-1)}><ArrowLeft size={16} className={isRtl ? 'rotate-180' : ''} />{t('back')}</Button>}
    <header className="space-y-1">
      {isLog ? <h2 className="text-xl font-bold text-slate-800">{L('Vacancy Log', 'سجل الوظائف')}</h2> : <h1 className="text-2xl font-bold text-slate-800">{t('createVacancy')}</h1>}
      <p className="text-sm text-slate-500">{isLog ? L('Saved and posted vacancies for your active organization.', 'الوظائف المحفوظة والمنشورة لمؤسستك النشطة.') : L('Define the role, choose preferred criteria, and save or publish your vacancy.', 'حدد الدور والمعايير المفضلة، ثم احفظ الوظيفة أو انشرها.')}</p>
    </header>
    {feedback && <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} className="shrink-0" />{feedback}</p>}
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
    {!activeVirtual || (!isLog && !canPost) ? <Card className="p-6 text-center space-y-4">
      <p className="text-sm text-slate-500">{isLog ? L('Switch to an organization identity to view its saved and posted vacancies.', 'انتقل إلى هوية مؤسسية لعرض وظائفها المحفوظة والمنشورة.') : L('Switch to an authorized organization identity to create a vacancy.', 'انتقل إلى هوية مؤسسية مخوّلة لإنشاء وظيفة.')}</p>
      <Button variant="secondary" onClick={() => setSwitcherOpen(true)}>{L('Switch identity', 'تبديل الهوية')}</Button>
    </Card> : !isLog ? <VacancyEditor key={activeKey + ':' + generation} onSaved={saved} /> : sorted.length === 0 ? <EmptyState icon={<Briefcase size={28} />} title={L('No vacancies yet', 'لا توجد وظائف بعد')} subtitle={L('Your organization’s saved and posted vacancies will appear here.', 'ستظهر هنا الوظائف التي تحفظها مؤسستك أو تنشرها.')} /> : <div className="space-y-3">
      {sorted.map(v => <Card key={v.id} className="min-w-0 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h3 className="break-words text-base font-bold text-slate-800">{v.title}</h3>
            <div className="flex items-center gap-1.5 text-sm text-slate-600"><Building2 size={14} className="shrink-0" /><span className="min-w-0 break-words">{entity(v.entityId)?.commercialName}</span></div>
          </div>
          <span className="shrink-0 text-xs text-slate-400">{relativeTime(v.createdAt, lang)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {v.location && <span className="flex min-w-0 items-center gap-1"><MapPin size={12} className="shrink-0" /><span className="break-words">{v.location}</span></span>}
          <span className="flex items-center gap-1"><Users size={12} />{v.applicants.length}</span>
          {v.status === 'draft' ? <Badge tone="amber">{t('draft')}</Badge> : v.status === 'closed' || expired(v) ? <Badge><Lock size={10} />{expired(v) ? t('expired') : t('closed')}</Badge> : <Badge tone="green">{L('Posted', 'منشورة')}</Badge>}
        </div>
        <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm text-slate-600">{v.description}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setViewId(v.id)}><Eye size={14} />{t('display')}</Button>
          {canPost && v.status === 'draft' && <>
            <Button size="sm" variant="secondary" onClick={() => { setError(''); setEditingId(v.id) }}><Pencil size={14} />{L('Edit', 'تعديل')}</Button>
            <Button size="sm" onClick={() => publish(v.id)}><Send size={14} />{L('Post', 'نشر')}</Button>
          </>}
        </div>
      </Card>)}
    </div>}
    <Sheet open={!!editing && canPost} onClose={() => setEditingId(null)} title={L('Edit vacancy', 'تعديل الوظيفة')}>
      {editing && <VacancyEditor key={editing.id} vacancy={editing} onSaved={saved} />}
    </Sheet>
    <Sheet open={!!viewed} onClose={() => setViewId(null)} title={viewed?.title}>
      {viewed && <VacancyDetails vacancy={viewed} manage />}
    </Sheet>
    <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
  </div>
}

function VacancyEditor({ vacancy, onSaved }: { vacancy?: Vacancy; onSaved: (posted: boolean) => void }) {
  const { lang, t, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const active = useStore(s => s.active)
  const virtual = useStore(s => s.virtual)
  const entity = useStore(s => s.entity)
  const postVacancy = useStore(s => s.postVacancy)
  const updateVacancy = useStore(s => s.updateVacancy)
  const publishVacancy = useStore(s => s.publishVacancy)
  const resolve = useResolveActor()
  const activeVirtual = active?.kind === 'virtual' ? virtual(active.virtualId) : undefined
  const creator: ActorRef | null = vacancy ? { kind: 'virtual', virtualId: vacancy.postedByVirtualId } : active
  const directory = useDirectory(creator)
  const directoryOptions = directory.people.map(ref => ({ value: actorKey(ref), label: resolve(ref).address || resolve(ref).displayName }))
  const [error, setError] = useState('')
  const [form, setForm] = useState(() => ({
    title: vacancy?.title ?? '', description: vacancy?.description ?? '', country: vacancy?.country ?? '', city: vacancy?.city ?? '',
    workingHours: vacancy?.workingHours ?? '' as '' | 'full-time' | 'part-time',
    workingLocation: vacancy?.workingLocation ?? '' as '' | 'on-site' | 'remote',
    industry: vacancy?.industry ?? '' as '' | Industry,
    requiredQualification: vacancy?.requiredQualification ?? '', requiredSkills: vacancy?.requiredSkills ?? '',
    mandatoryRequirements: vacancy?.mandatoryRequirements ?? '', keyResponsibilities: vacancy?.keyResponsibilities ?? '', whatWeOffer: vacancy?.whatWeOffer ?? '',
    prefGender: vacancy?.prefGender ?? '' as '' | 'Male' | 'Female',
    prefAgeFrom: vacancy?.prefAgeFrom == null ? '' : String(vacancy.prefAgeFrom), prefAgeTo: vacancy?.prefAgeTo == null ? '' : String(vacancy.prefAgeTo),
    prefNationalities: [...(vacancy?.prefNationalities ?? [])], prefResidence: vacancy?.prefResidence?.[0] ?? '' as '' | Country,
    prefMotherTongue: vacancy?.prefMotherTongue ?? '' as '' | Language,
    prefLanguage1: vacancy?.prefLanguage1 ?? '' as '' | Language, prefLanguage1Level: vacancy?.prefLanguage1Level ?? '' as '' | Fluency,
    prefLanguage2: vacancy?.prefLanguage2 ?? '' as '' | Language, prefLanguage2Level: vacancy?.prefLanguage2Level ?? '' as '' | Fluency,
    searchVisibility: vacancy?.searchVisibility ?? 'public' as 'public' | 'directory' | 'closed',
    validUntil: vacancy?.validUntil ?? '', notificationAlert: vacancy ? !!vacancy.notificationAlert : true,
    directoryAlerts: (vacancy?.directoryAlerts ?? []).map(actorKey),
  }))
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(prev => ({ ...prev, [key]: value }))
  const ageValid = [form.prefAgeFrom, form.prefAgeTo].every(value => value === '' || (Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 130)) && (!form.prefAgeFrom || !form.prefAgeTo || Number(form.prefAgeFrom) <= Number(form.prefAgeTo))
  const valid = !!(form.title.trim() && form.description.trim() && form.country.trim() && form.city.trim() && form.workingHours && form.workingLocation && form.validUntil && ageValid)
  const canPublish = valid && new Date(form.validUntil + 'T23:59:59').getTime() >= Date.now()
  const messageAddress = vacancy?.messageAddress || resolve(creator).address
  function submit(post: boolean) {
    if (!activeVirtual || !valid || (post && !canPublish)) return
    const fields = {
      title: form.title.trim(), description: form.description.trim(), country: form.country.trim(), city: form.city.trim(),
      location: [form.city.trim(), form.country.trim()].filter(Boolean).join(', '),
      workingHours: form.workingHours as 'full-time' | 'part-time', workingLocation: form.workingLocation as 'on-site' | 'remote', industry: form.industry || undefined,
      requiredQualification: form.requiredQualification.trim() || undefined, requiredSkills: form.requiredSkills.trim() || undefined,
      mandatoryRequirements: form.mandatoryRequirements.trim() || undefined, keyResponsibilities: form.keyResponsibilities.trim() || undefined, whatWeOffer: form.whatWeOffer.trim() || undefined,
      prefGender: form.prefGender || undefined, prefAgeFrom: form.prefAgeFrom === '' ? undefined : Number(form.prefAgeFrom), prefAgeTo: form.prefAgeTo === '' ? undefined : Number(form.prefAgeTo),
      prefNationalities: form.prefNationalities, prefResidence: form.prefResidence ? [form.prefResidence] : [],
      prefMotherTongue: form.prefMotherTongue || undefined, prefLanguage1: form.prefLanguage1 || undefined, prefLanguage1Level: form.prefLanguage1 ? form.prefLanguage1Level || undefined : undefined,
      prefLanguage2: form.prefLanguage2 || undefined, prefLanguage2Level: form.prefLanguage2 ? form.prefLanguage2Level || undefined : undefined,
      searchVisibility: form.searchVisibility, validUntil: form.validUntil, notificationAlert: form.notificationAlert,
      directoryAlerts: directory.people.filter(ref => form.directoryAlerts.includes(actorKey(ref))),
    }
    const ok = vacancy ? updateVacancy(vacancy.id, fields) && (!post || publishVacancy(vacancy.id)) : !!postVacancy({ ...fields, entityId: activeVirtual.entityId, positionName: activeVirtual.positionName, status: post ? 'open' : 'draft' })
    if (ok) onSaved(post)
    else setError(L('The vacancy could not be saved. Check your organization permissions and the required fields.', 'تعذّر حفظ الوظيفة. راجع صلاحيات المؤسسة والحقول المطلوبة.'))
  }
  const languageOptions = RECRUITMENT_LANGUAGES.map(value => <option key={value} value={value}>{languageLabel(value, lang)}</option>)
  return <div className="min-w-0 space-y-4" data-testid="vacancy-editor">
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
    <Card className="min-w-0 p-4 space-y-4">
      <h2 className="text-base font-semibold text-slate-800">{t('jobDetails')}</h2>
      <Field label={L('Organization', 'المؤسسة')}><Input value={entity(vacancy?.entityId ?? activeVirtual?.entityId ?? '')?.commercialName ?? ''} readOnly /></Field>
      <Field label={L('Job name', 'اسم الوظيفة')} required><Input value={form.title} onChange={e => set('title', e.target.value)} /></Field>
      <Field label={L('Job description', 'وصف الوظيفة')} required><Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={L('Country', 'الدولة')} required><Input value={form.country} onChange={e => set('country', e.target.value)} /></Field>
        <Field label={L('City', 'المدينة')} required><Input value={form.city} onChange={e => set('city', e.target.value)} /></Field>
        <Field label={L('Working hours', 'ساعات العمل')} required><Select value={form.workingHours} onChange={e => set('workingHours', e.target.value as typeof form.workingHours)}><option value="">{L('Select', 'اختر')}</option><option value="full-time">{L('Full Time', 'دوام كامل')}</option><option value="part-time">{L('Part Time', 'دوام جزئي')}</option></Select></Field>
        <Field label={L('Working location', 'مكان العمل')} required><Select value={form.workingLocation} onChange={e => set('workingLocation', e.target.value as typeof form.workingLocation)}><option value="">{L('Select', 'اختر')}</option><option value="on-site">{L('On site', 'في الموقع')}</option><option value="remote">{L('Remote', 'عن بُعد')}</option></Select></Field>
      </div>
      <Field label={L('Industry', 'المجال')} hint={t('optional')}><Select value={form.industry} onChange={e => set('industry', e.target.value as Industry)}><option value="">{L('Any', 'الكل')}</option>{(Object.keys(INDUSTRY_LABELS) as Industry[]).map(value => <option key={value} value={value}>{bl(INDUSTRY_LABELS[value], lang)}</option>)}</Select></Field>
      <Field label={L('Required qualification', 'المؤهل المطلوب')} hint={t('optional')}><Textarea rows={2} value={form.requiredQualification} onChange={e => set('requiredQualification', e.target.value)} /></Field>
      <Field label={L('Required skills', 'المهارات المطلوبة')} hint={t('optional')}><Textarea rows={2} value={form.requiredSkills} onChange={e => set('requiredSkills', e.target.value)} /></Field>
      <Field label={L('Mandatory requirements', 'متطلبات إلزامية')} hint={t('optional')}><Textarea rows={2} value={form.mandatoryRequirements} onChange={e => set('mandatoryRequirements', e.target.value)} /></Field>
      <Field label={L('Key responsibilities', 'المسؤوليات الرئيسية')} hint={t('optional')}><Textarea rows={2} value={form.keyResponsibilities} onChange={e => set('keyResponsibilities', e.target.value)} /></Field>
      <Field label={L('What we offer', 'ما نقدمه')} hint={t('optional')}><Textarea rows={2} value={form.whatWeOffer} onChange={e => set('whatWeOffer', e.target.value)} /></Field>
      <Field label={L('Message address', 'عنوان المراسلة')}><Input value={messageAddress} readOnly dir="ltr" /></Field>
    </Card>
    <Card className="min-w-0 p-4 space-y-4">
      <h2 className="text-base font-semibold text-slate-800">{t('preferredCriteria')}</h2>
      <Field label={L('Gender', 'النوع')} hint={t('optional')}><Select value={form.prefGender} onChange={e => set('prefGender', e.target.value as typeof form.prefGender)}><option value="">{L('Any', 'الكل')}</option><option value="Male">{L('Male', 'ذكر')}</option><option value="Female">{L('Female', 'أنثى')}</option></Select></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={L('Age from', 'العمر من')} hint={t('optional')}><Input type="number" min={0} max={130} inputMode="numeric" value={form.prefAgeFrom} onChange={e => set('prefAgeFrom', e.target.value)} /></Field>
        <Field label={L('Age to', 'العمر إلى')} hint={t('optional')}><Input type="number" min={0} max={130} inputMode="numeric" value={form.prefAgeTo} onChange={e => set('prefAgeTo', e.target.value)} /></Field>
      </div>
      {!ageValid && <p role="alert" className="text-sm text-rose-600">{L('Enter a valid age range from 0 to 130, with the end at or above the start.', 'أدخل نطاق عمر صحيحًا من ٠ إلى ١٣٠، على ألا تقل النهاية عن البداية.')}</p>}
      <MultiChoice label={L('Nationality', 'الجنسية')} hint={t('optional')} options={RECRUITMENT_COUNTRIES.map(value => ({ value, label: nationalityLabel(value, lang) }))} value={form.prefNationalities} onChange={values => set('prefNationalities', values as Country[])} />
      <Field label={L('Residence country', 'بلد الإقامة')} hint={t('optional')}><Select value={form.prefResidence} onChange={e => set('prefResidence', e.target.value as Country)}><option value="">{L('Any', 'الكل')}</option>{RECRUITMENT_COUNTRIES.map(value => <option key={value} value={value}>{countryLabel(value, lang)}</option>)}</Select></Field>
      <Field label={L('Mother tongue', 'اللغة الأم')} hint={t('optional')}><Select value={form.prefMotherTongue} onChange={e => set('prefMotherTongue', e.target.value as Language)}><option value="">{L('Any', 'الكل')}</option>{languageOptions}</Select></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={L('Language 1', 'اللغة ١')} hint={t('optional')}><Select value={form.prefLanguage1} onChange={e => set('prefLanguage1', e.target.value as Language)}><option value="">{L('Any', 'الكل')}</option>{languageOptions}</Select></Field>
        <Field label={L('Language 1 fluency', 'مستوى اللغة ١')} hint={t('optional')}><Select disabled={!form.prefLanguage1} value={form.prefLanguage1 ? form.prefLanguage1Level : ''} onChange={e => set('prefLanguage1Level', e.target.value as Fluency)}><option value="">{L('Any', 'الكل')}</option>{FLUENCY_LEVELS.map(value => <option key={value} value={value}>{value === 'Basic' ? L('Basic', 'أساسي') : value === 'Average' ? L('Average', 'متوسط') : L('Fluent', 'طليق')}</option>)}</Select></Field>
        <Field label={L('Language 2', 'اللغة ٢')} hint={t('optional')}><Select value={form.prefLanguage2} onChange={e => set('prefLanguage2', e.target.value as Language)}><option value="">{L('Any', 'الكل')}</option>{languageOptions}</Select></Field>
        <Field label={L('Language 2 fluency', 'مستوى اللغة ٢')} hint={t('optional')}><Select disabled={!form.prefLanguage2} value={form.prefLanguage2 ? form.prefLanguage2Level : ''} onChange={e => set('prefLanguage2Level', e.target.value as Fluency)}><option value="">{L('Any', 'الكل')}</option>{FLUENCY_LEVELS.map(value => <option key={value} value={value}>{value === 'Basic' ? L('Basic', 'أساسي') : value === 'Average' ? L('Average', 'متوسط') : L('Fluent', 'طليق')}</option>)}</Select></Field>
      </div>
    </Card>
    <Card className="min-w-0 p-4 space-y-4">
      <h2 className="text-base font-semibold text-slate-800">{t('visibilityValidity')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={L('Search visibility', 'ظهور البحث')} required><Select value={form.searchVisibility} onChange={e => set('searchVisibility', e.target.value as typeof form.searchVisibility)}><option value="public">{L('Public', 'عام')}</option><option value="directory">{L('Directory', 'الدليل')}</option><option value="closed">{L('Closed', 'مغلق')}</option></Select></Field>
        <Field label={L('Validity (open until)', 'الصلاحية (مفتوح حتى)')} required><Input type="date" value={form.validUntil} onChange={e => set('validUntil', e.target.value)} /></Field>
      </div>
      {form.validUntil && !canPublish && valid && <p className="text-sm text-amber-700">{L('Choose today or a future date before posting this vacancy.', 'اختر اليوم أو تاريخًا مستقبليًا قبل نشر الوظيفة.')}</p>}
      <Field label={L('Notification alert', 'تنبيه إشعاري')} required><Select value={form.notificationAlert ? 'yes' : 'no'} onChange={e => set('notificationAlert', e.target.value === 'yes')}><option value="yes">{L('Yes — message matching candidates', 'نعم — مراسلة المرشحين المطابقين')}</option><option value="no">{L('No', 'لا')}</option></Select></Field>
      {CONCEPT_18_ENABLED ? <div className="min-w-0 space-y-2">
        <RecipientPicker
          label={L('Directory alert', 'تنبيه الدليل')}
          options={directory.people}
          groups={[]}
          refs={directory.people.filter(ref => form.directoryAlerts.includes(actorKey(ref)))}
          groupIds={[]}
          onChangeRefs={refs => set('directoryAlerts', refs.map(actorKey))}
          onChangeGroupIds={() => {}}
          resolveName={ref => resolve(ref).displayName}
          resolveLabel={ref => { const info = resolve(ref); return [info.displayName, info.address].filter(Boolean).join(' · ') }}
          placeholder={L('Search your directory…', 'ابحث في دليلك…')}
          isRtl={isRtl}
        />
        <p className="text-xs text-slate-500">{L('Optional · recipients must enable vacancy notifications. Type to select one or more people from your directory.', 'اختياري · يجب أن يفعّل المستلمون إشعارات الوظائف. اكتب لاختيار شخص أو أكثر من دليلك.')}</p>
      </div> : <MultiChoice label={L('Directory alert', 'تنبيه الدليل')} hint={L('Optional · recipients must enable vacancy notifications.', 'اختياري · يجب أن يفعّل المستلمون إشعارات الوظائف.')} options={directoryOptions} value={form.directoryAlerts.filter(key => directoryOptions.some(option => option.value === key))} onChange={values => set('directoryAlerts', values)} />}
    </Card>
    <div className="flex gap-3 pb-2">
      <Button variant="secondary" full disabled={!valid} onClick={() => submit(false)}>{t('save')}</Button>
      <Button full disabled={!canPublish} onClick={() => submit(true)}>{t('saveAndPost')}</Button>
    </div>
  </div>
}

/** Shared read-only detail view; hiring controls are only requested by the owning log. */
export function VacancyDetails({ vacancy: v, manage = false }: { vacancy: Vacancy; manage?: boolean }) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const entity = useStore(s => s.entity)
  const virtual = useStore(s => s.virtual)
  const active = useStore(s => s.active)
  const can = useStore(s => s.can)
  const resolve = useResolveActor()
  const isExpired = !!v.validUntil && new Date(v.validUntil + 'T23:59:59').getTime() < Date.now()
  const status = v.status === 'draft' ? t('draft') : v.status === 'closed' ? t('closed') : isExpired ? t('expired') : L('Posted', 'منشورة')
  const hours = v.workingHours === 'full-time' ? L('Full Time', 'دوام كامل') : v.workingHours === 'part-time' ? L('Part Time', 'دوام جزئي') : undefined
  const place = v.workingLocation === 'on-site' ? L('On site', 'في الموقع') : v.workingLocation === 'remote' ? L('Remote', 'عن بُعد') : undefined
  const jobRows: [string, string | undefined][] = [
    [L('Organization', 'المؤسسة'), entity(v.entityId)?.commercialName], [L('Job name', 'اسم الوظيفة'), v.title],
    [L('Job description', 'وصف الوظيفة'), v.description], [L('Country', 'الدولة'), v.country], [L('City', 'المدينة'), v.city],
    ...(!v.country && !v.city && v.location ? [[L('Location', 'الموقع'), v.location] as [string, string]] : []),
    [L('Working hours', 'ساعات العمل'), hours], [L('Working location', 'مكان العمل'), place],
    [L('Industry', 'المجال'), v.industry ? bl(INDUSTRY_LABELS[v.industry], lang) : undefined],
    [L('Required qualification', 'المؤهل المطلوب'), v.requiredQualification], [L('Required skills', 'المهارات المطلوبة'), v.requiredSkills],
    [L('Mandatory requirements', 'متطلبات إلزامية'), v.mandatoryRequirements], [L('Key responsibilities', 'المسؤوليات الرئيسية'), v.keyResponsibilities],
    [L('What we offer', 'ما نقدمه'), v.whatWeOffer], [L('Message address', 'عنوان المراسلة'), v.messageAddress || resolve({ kind: 'virtual', virtualId: v.postedByVirtualId }).address],
  ]
  const langValue = (language?: Language, level?: Fluency) => language ? languageLabel(language, lang) + (level ? ' · ' + (level === 'Basic' ? L('Basic', 'أساسي') : level === 'Average' ? L('Average', 'متوسط') : L('Fluent', 'طليق')) : '') : undefined
  const criteriaRows: [string, string | undefined][] = [
    [L('Gender', 'النوع'), v.prefGender === 'Male' ? L('Male', 'ذكر') : v.prefGender === 'Female' ? L('Female', 'أنثى') : undefined],
    [L('Age from', 'العمر من'), v.prefAgeFrom == null ? undefined : String(v.prefAgeFrom)], [L('Age to', 'العمر إلى'), v.prefAgeTo == null ? undefined : String(v.prefAgeTo)],
    [L('Nationality', 'الجنسية'), v.prefNationalities?.map(value => nationalityLabel(value, lang)).join(', ')],
    [L('Residence country', 'بلد الإقامة'), v.prefResidence?.map(value => countryLabel(value, lang)).join(', ')],
    [L('Mother tongue', 'اللغة الأم'), langValue(v.prefMotherTongue)], [L('Language 1', 'اللغة ١'), langValue(v.prefLanguage1, v.prefLanguage1Level)], [L('Language 2', 'اللغة ٢'), langValue(v.prefLanguage2, v.prefLanguage2Level)],
  ]
  const rows = (items: [string, string | undefined][]) => <dl className="space-y-3">{items.map(([label, value]) => <div key={label} className="grid min-w-0 gap-1 border-b border-slate-100 pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:gap-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="min-w-0 whitespace-pre-wrap break-words text-sm text-slate-800">{value || L('Not specified', 'غير محدد')}</dd></div>)}</dl>
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap gap-2"><Badge>{status}</Badge>{v.validUntil && <Badge>{L('Valid until: ', 'سارية حتى: ') + formatDate(v.validUntil, lang)}</Badge>}</div>
    <section className="space-y-3"><h2 className="text-base font-semibold text-slate-800">{t('jobDetails')}</h2>{rows(jobRows)}</section>
    <section className="space-y-3"><h2 className="text-base font-semibold text-slate-800">{t('preferredCriteria')}</h2>{rows(criteriaRows)}</section>
    {manage && <section className="space-y-3"><h2 className="text-base font-semibold text-slate-800">{t('visibilityValidity')}</h2>{rows([
      [L('Search visibility', 'ظهور البحث'), v.searchVisibility === 'directory' ? L('Directory', 'الدليل') : v.searchVisibility === 'closed' ? t('closed') : L('Public', 'عام')],
      [L('Notification alert', 'تنبيه إشعاري'), v.notificationAlert ? t('yes') : t('no')],
      [L('Directory alert', 'تنبيه الدليل'), (v.directoryAlerts ?? []).map(ref => resolve(ref).address).join('\n')],
      [t('applicants'), String(v.applicants.length)],
    ])}</section>}
    {manage && v.status !== 'draft' && active?.kind === 'virtual' && virtual(active.virtualId)?.entityId === v.entityId && can('tool.talentAcquisition') && <ManageVacancy v={v} />}
  </div>
}

/** Hiring manager for a vacancy: shortlist / hire (mints a role + employment credential) / close. */
function ManageVacancy({ v }: { v: Vacancy }) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const normals = useStore((s) => s.normals)
  const entity = useStore((s) => s.entity)
  const shortlistApplicant = useStore((s) => s.shortlistApplicant)
  const closeVacancy = useStore((s) => s.closeVacancy)
  const hireApplicant = useStore((s) => s.hireApplicant)
  const addVirtual = useStore((s) => s.addVirtual)
  const issueCredential = useStore((s) => s.issueCredential)
  const [busy, setBusy] = useState('')

  const ent = entity(v.entityId)
  const hiredIds = new Set((v.hires ?? []).map((h) => h.normalId))

  const hire = async (normalId: string) => {
    if (!active || busy || !ent) return
    setBusy(normalId)
    try {
      // 1) mint a role virtual for the hire
      const virtualId = addVirtual({
        entityId: v.entityId,
        positionId: `${v.entityId}.pos.${v.title}`,
        positionName: v.title,
        structure: {},
        profileIds: [],
        delegationSubjects: [],
        delegationLimits: [],
        delegationDisplay: true,
        delegateOthers: false,
        duration: { open: true },
        displayHistory: true,
        location: 'contacts',
        linkedNormalId: normalId,
        positionCode: `EMP-${Date.now().toString().slice(-5)}`,
      })
      // 2) issue an employment credential into the hire's wallet
      const issuer = active as ActorRef
      const holder: ActorRef = { kind: 'normal', normalId }
      const serial = makeSerial('CRD', Date.now() % 1_000_000, 'emp')
      const issuedAt = new Date().toISOString()
      const validity = { open: true }
      const title = `${L('Employment', 'إثبات عمل')} — ${ent.commercialName}`
      const claims = [
        { label: L('Position', 'المنصب'), value: v.title },
        { label: L('Employer', 'جهة العمل'), value: ent.commercialName },
        { label: L('Status', 'الحالة'), value: L('Hired', 'تم التوظيف') },
      ]
      const payload = credentialPayload({ serial, credType: 'employment', issuer, holder, title, claims, issuedAt, validity } as any)
      const hash = await hashObject(payload)
      const signature = await simulatedSignature(hash, actorKey(issuer))
      const credentialId = issueCredential(
        { credType: 'employment', holder, title, claims, validity, sourceKind: 'hiring', sourceId: v.id },
        { serial, hash, signature, issuedAt },
      )
      // 3) record the hire
      hireApplicant(v.id, normalId, { virtualId, credentialId: credentialId || undefined })
    } finally {
      setBusy('')
    }
  }

  if (v.applicants.length === 0) {
    return <div className="rounded-2xl bg-slate-50 px-3 py-2 text-xs text-slate-400">{t('applicants')}: 0</div>
  }

  return (
    <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('applicants')} · {v.applicants.length}</span>
        {v.status !== 'closed' && (
          <button type="button" onClick={() => closeVacancy(v.id)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600">
            <Lock size={12} /> {t('closeVacancy')}
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-400">{t('hireDesc')}</p>
      {v.applicants.map((nid) => {
        const n = normals.find((x) => x.id === nid)
        const isShortlisted = v.shortlisted?.includes(nid)
        const isHired = hiredIds.has(nid)
        return (
          <div key={nid} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 sm:flex-nowrap">
            <div className="min-w-0 basis-full sm:flex-1">
              <div className="truncate text-sm font-medium text-slate-800">{n?.fullName ?? nid}</div>
              {isShortlisted && !isHired && <span className="text-[10px] font-semibold uppercase text-amber-600">{t('shortlisted')}</span>}
            </div>
            {isHired ? (
              <Badge tone="green"><UserCheck size={10} /> {t('hired')}</Badge>
            ) : (
              <>
                {!isShortlisted && (
                  <Button size="sm" variant="subtle" onClick={() => shortlistApplicant(v.id, nid)}>
                    <Star size={13} /> {t('shortlist')}
                  </Button>
                )}
                <Button size="sm" variant="primary" disabled={busy === nid} onClick={() => hire(nid)}>
                  <UserCheck size={13} /> {busy === nid ? (isRtl ? '…' : '…') : t('hire')}
                </Button>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
