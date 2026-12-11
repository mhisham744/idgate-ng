import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, Building2, MapPin, Search } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey, formatDate } from '@/lib/identity'
import { EMPTY_VACANCY_SEARCH, matchesVacancySearch, validVacancySearch } from '@/lib/vacancySearch'
import type { VacancySearchCriteria } from '@/lib/vacancySearch'
import { RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES, FLUENCY_LEVELS, countryLabel, nationalityLabel, languageLabel, vacancyVisible } from '@/lib/recruitment'
import { MultiChoice } from '@/components/RecruitmentInputs'
import { VacancyDetails } from '@/screens/Vacancies'
import { Badge, Button, Card, EmptyState, Field, Input, Select, Sheet } from '@/ui/primitives'
import type { Country, Language } from '@/types'

export function FindVacancy() {
  const navigate = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const active = useStore(s => s.active)
  const normalId = useStore(s => s.normalId)
  const normals = useStore(s => s.normals)
  const virtuals = useStore(s => s.virtuals)
  const entities = useStore(s => s.entities)
  const contactRequests = useStore(s => s.contactRequests)
  const vacancies = useStore(s => s.vacancies)
  const can = useStore(s => s.can)
  const applyVacancy = useStore(s => s.applyVacancy)
  const [draft, setDraft] = useState<VacancySearchCriteria>({ ...EMPTY_VACANCY_SEARCH })
  const [applied, setApplied] = useState<VacancySearchCriteria | null>(null)
  const [error, setError] = useState(false)
  const [viewId, setViewId] = useState<string | null>(null)
  const openingPointer = useRef<{ x: number; y: number; time: number }>()
  const [now, setNow] = useState(Date.now)
  const activeKey = active ? actorKey(active) : ''

  useEffect(() => { setViewId(null) }, [activeKey])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const context = useMemo(() => ({ active, normalId, normals, virtuals, entities, contactRequests }), [active, normalId, normals, virtuals, entities, contactRequests])
  const results = useMemo(() => !applied ? [] : vacancies.filter(vacancy =>
    vacancyVisible(vacancy, context, now) && matchesVacancySearch(vacancy, applied, entities.find(entity => entity.id === vacancy.entityId)?.commercialName ?? ''),
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [vacancies, context, now, applied, entities])
  const viewed = viewId ? results.find(vacancy => vacancy.id === viewId) : undefined
  const myId = active?.kind === 'normal' ? active.normalId : null
  const canApply = !!myId && can('tool.displayVacancy', 'display')
  const set = <K extends keyof VacancySearchCriteria>(key: K, value: VacancySearchCriteria[K]) => {
    setDraft(previous => ({ ...previous, [key]: value }))
    setError(false)
  }
  const textField = (key: keyof VacancySearchCriteria, label: string) => <Field label={label}>
    <Input value={draft[key] as string} onChange={event => set(key, event.target.value)} />
  </Field>
  const fluencyLabel = (level: string) => level === 'Basic' ? L('Basic', 'أساسي') : level === 'Average' ? L('Average', 'متوسط') : L('Fluent', 'بطلاقة')
  const languageField = (slot: 'language1' | 'language2', label: string) => {
    const level = slot === 'language1' ? 'language1Level' : 'language2Level'
    return <div className="grid min-w-0 grid-cols-2 gap-3">
      <Field label={label}>
        <Select aria-label={label} value={draft[slot]} onChange={event => {
          const language = event.target.value as Language | ''
          setDraft(previous => ({ ...previous, [slot]: language, [level]: language ? previous[level] : '' }))
          setError(false)
        }}>
          <option value="">{L('Any', 'الكل')}</option>
          {RECRUITMENT_LANGUAGES.map(language => <option key={language} value={language}>{languageLabel(language, lang)}</option>)}
        </Select>
      </Field>
      <Field label={label + ' · ' + L('Fluency', 'الطلاقة')}>
        <Select aria-label={label + ' · ' + L('Fluency', 'الطلاقة')} value={draft[level]} disabled={!draft[slot]} onChange={event => set(level, event.target.value as VacancySearchCriteria[typeof level])}>
          <option value="">{L('Any level', 'أي مستوى')}</option>
          {FLUENCY_LEVELS.map(value => <option key={value} value={value}>{fluencyLabel(value)}</option>)}
        </Select>
      </Field>
    </div>
  }

  return <div className="cw-page min-w-0 space-y-5">
    <Button variant="ghost" size="sm" onClick={() => navigate('/tools')}><ArrowLeft size={16} className={isRtl ? 'rotate-180' : ''} />{t('back')}</Button>
    <header className="cw-page-heading">
      <div><p className="cw-eyebrow">{L('OPPORTUNITIES', 'الفرص')}</p><h1>{t('findVacancy')}</h1><p>{L('Find a role that fits. Every filter is optional.', 'ابحث عن دور يناسبك. جميع معايير البحث اختيارية.')}</p></div>
    </header>

    <form className="space-y-4" noValidate onSubmit={event => {
      event.preventDefault()
      if (!validVacancySearch(draft)) { setError(true); return }
      setError(false)
      setViewId(null)
      setNow(Date.now())
      setApplied({ ...draft, nationalities: [...draft.nationalities], residence: [...draft.residence] })
    }}>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <Card className="min-w-0 p-4 sm:p-5">
          <section aria-labelledby="vacancy-job-details" className="space-y-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">01</p><h2 id="vacancy-job-details" className="text-base font-semibold text-slate-800">{L('Job Details', 'تفاصيل الوظيفة')}</h2></div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {textField('organization', L('Organization', 'المؤسسة'))}
              {textField('jobName', L('Job Name', 'اسم الوظيفة'))}
            </div>
            {textField('description', L('Job Description', 'الوصف الوظيفي'))}
            <div className="grid min-w-0 grid-cols-2 gap-3">
              {textField('country', L('Country', 'الدولة'))}
              {textField('city', L('City', 'المدينة'))}
              <Field label={L('Working hours', 'ساعات العمل')}><Select aria-label={L('Working hours', 'ساعات العمل')} value={draft.workingHours} onChange={event => set('workingHours', event.target.value as VacancySearchCriteria['workingHours'])}>
                <option value="">{L('Any', 'الكل')}</option><option value="full-time">{L('Full Time', 'دوام كامل')}</option><option value="part-time">{L('Part Time', 'دوام جزئي')}</option>
              </Select></Field>
              <Field label={L('Working Location', 'مكان العمل')}><Select aria-label={L('Working Location', 'مكان العمل')} value={draft.workingLocation} onChange={event => set('workingLocation', event.target.value as VacancySearchCriteria['workingLocation'])}>
                <option value="">{L('Any', 'الكل')}</option><option value="on-site">{L('On site', 'في الموقع')}</option><option value="remote">{L('Remote', 'عن بُعد')}</option>
              </Select></Field>
            </div>
            {textField('requiredQualification', L('Required Qualification', 'المؤهل المطلوب'))}
            {textField('requiredSkills', L('Required Skills', 'المهارات المطلوبة'))}
            {textField('mandatoryRequirements', L('Mandatory Requirements', 'المتطلبات الإلزامية'))}
            {textField('keyResponsibilities', L('Key Responsibilities', 'المسؤوليات الرئيسية'))}
          </section>
        </Card>

        <Card className="min-w-0 p-4 sm:p-5">
          <section aria-labelledby="vacancy-preferred-criteria" className="space-y-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">02</p><h2 id="vacancy-preferred-criteria" className="text-base font-semibold text-slate-800">{L('Preferred Criteria', 'المعايير المفضلة')}</h2></div>
            <Field label={L('Gender', 'النوع')}><Select aria-label={L('Gender', 'النوع')} value={draft.gender} onChange={event => set('gender', event.target.value as VacancySearchCriteria['gender'])}>
              <option value="">{L('Any', 'الكل')}</option><option value="Male">{L('Male', 'ذكر')}</option><option value="Female">{L('Female', 'أنثى')}</option>
            </Select></Field>
            <div className="space-y-1.5">
              <div className="grid min-w-0 grid-cols-2 gap-3">
                <Field label={L('Age from', 'العمر من')}><Input type="number" min={0} max={120} step={1} inputMode="numeric" value={draft.ageFrom} onChange={event => set('ageFrom', event.target.value)} /></Field>
                <Field label={L('Age to', 'العمر إلى')}><Input type="number" min={0} max={120} step={1} inputMode="numeric" value={draft.ageTo} onChange={event => set('ageTo', event.target.value)} /></Field>
              </div>
              <p className="text-xs text-slate-500">{L('Enter one age for an exact match, or both for a range.', 'أدخل عمرًا واحدًا للمطابقة الدقيقة، أو حدين لنطاق عمري.')}</p>
            </div>
            <MultiChoice label={L('Nationality', 'الجنسية')} options={RECRUITMENT_COUNTRIES.map(country => ({ value: country, label: nationalityLabel(country, lang) }))} value={draft.nationalities} onChange={values => set('nationalities', values as Country[])} />
            <MultiChoice label={L('Residence Country', 'بلد الإقامة')} options={RECRUITMENT_COUNTRIES.map(country => ({ value: country, label: countryLabel(country, lang) }))} value={draft.residence} onChange={values => set('residence', values as Country[])} />
            <Field label={L('Mother Tongue', 'اللغة الأم')}><Select aria-label={L('Mother Tongue', 'اللغة الأم')} value={draft.motherTongue} onChange={event => set('motherTongue', event.target.value as Language | '')}>
              <option value="">{L('Any', 'الكل')}</option>{RECRUITMENT_LANGUAGES.map(language => <option key={language} value={language}>{languageLabel(language, lang)}</option>)}
            </Select></Field>
            {languageField('language1', L('Language 1', 'اللغة ١'))}
            {languageField('language2', L('Language 2', 'اللغة ٢'))}
          </section>
        </Card>
      </div>

      <Card className="min-w-0 p-4 sm:p-5">
        <section aria-labelledby="vacancy-search-actions" className="space-y-3">
          <div><p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">03</p><h2 id="vacancy-search-actions" className="text-base font-semibold text-slate-800">{L('Search', 'البحث')}</h2><p className="mt-1 text-xs text-slate-500">{L('Only current vacancies available to this identity are shown.', 'تظهر الوظائف السارية المتاحة لهذه الهوية فقط.')}</p></div>
          {error && <p role="alert" className="text-sm text-rose-600">{L('Enter a whole age between 0 and 120. The upper age must be at least the lower age.', 'أدخل عمرًا صحيحًا من ٠ إلى ١٢٠. يجب ألا يقل الحد الأعلى عن الحد الأدنى.')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-w-32 flex-1 sm:flex-none"><Search size={16} />{t('run')}</Button>
            <Button type="button" variant="secondary" onClick={() => { setDraft({ ...EMPTY_VACANCY_SEARCH, nationalities: [], residence: [] }); setApplied(null); setViewId(null); setError(false) }}>{t('clear')}</Button>
          </div>
        </section>
      </Card>
    </form>

    {applied && <section aria-label={L('Vacancy results', 'نتائج الوظائف')} className="space-y-3">
      <div role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-700"><BriefcaseBusiness size={17} />{results.length} {t('results')}</div>
      {results.length === 0 ? <EmptyState icon={<BriefcaseBusiness size={28} />} title={L('No matching vacancies', 'لا توجد وظائف مطابقة')} subtitle={L('Try fewer filters or check again later.', 'جرّب تقليل معايير البحث أو تحقق لاحقًا.')} /> : results.map(vacancy => <button
        key={vacancy.id} type="button" onClick={event => {
          openingPointer.current = event.detail ? { x: event.clientX, y: event.clientY, time: performance.now() } : undefined
          setViewId(vacancy.id)
        }} onDoubleClick={() => setViewId(vacancy.id)}
        aria-label={L('Display ', 'عرض ') + vacancy.title}
        className="w-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 text-start transition hover:border-gate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400"
      >
        <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 text-base font-semibold text-slate-800 [overflow-wrap:anywhere]">{vacancy.title}</h3><ArrowUpRight size={18} className="shrink-0 text-gate-600" /></div>
        <div className="mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="flex min-w-0 items-center gap-1.5"><Building2 size={13} className="shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{entities.find(entity => entity.id === vacancy.entityId)?.commercialName}</span></span>
          {(vacancy.city || vacancy.country || vacancy.location) && <span className="flex min-w-0 items-center gap-1.5"><MapPin size={13} className="shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{[vacancy.city, vacancy.country].filter(Boolean).join(', ') || vacancy.location}</span></span>}
        </div>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{vacancy.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {vacancy.workingHours && <Badge tone="slate">{vacancy.workingHours === 'full-time' ? L('Full Time', 'دوام كامل') : L('Part Time', 'دوام جزئي')}</Badge>}
          {vacancy.workingLocation && <Badge tone="teal">{vacancy.workingLocation === 'remote' ? L('Remote', 'عن بُعد') : L('On site', 'في الموقع')}</Badge>}
          {vacancy.validUntil && <span className="text-xs text-slate-500">{L('Open until ', 'متاحة حتى ') + formatDate(vacancy.validUntil, lang)}</span>}
        </div>
      </button>)}
    </section>}

    <div className="contents" onClickCapture={event => {
      // A double-click's second click may hit the backdrop after the first opens
      // the details. Suppress only that follow-up; other close actions stay immediate.
      const pointer = openingPointer.current
      if (pointer && performance.now() - pointer.time < 500 &&
        Math.abs(event.clientX - pointer.x) <= 4 && Math.abs(event.clientY - pointer.y) <= 4 &&
        event.target instanceof HTMLElement && event.target.classList.contains('ui-dialog-backdrop')) event.stopPropagation()
    }}><Sheet open={!!viewed} onClose={() => setViewId(null)} title={viewed?.title}>
      {viewed && <div className="space-y-5"><VacancyDetails vacancy={viewed} />
        {canApply && <Button full disabled={viewed.applicants.includes(myId!)} onClick={() => applyVacancy(viewed.id)}>{viewed.applicants.includes(myId!) ? t('applied') : t('apply')}</Button>}
      </div>}
    </Sheet></div>
  </div>
}
