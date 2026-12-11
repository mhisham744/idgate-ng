import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight, UsersRound, Search } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { ActorLine } from '@/components/identity'
import { MultiChoice, MultiEntry } from '@/components/RecruitmentInputs'
import { TalentProfile } from '@/components/TalentProfile'
import { Button, Field, Input, Select, EmptyState } from '@/ui/primitives'
import { actorKey } from '@/lib/identity'
import { countryLabel, nationalityLabel, languageLabel, profileSectionVisible, RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES, FLUENCY_LEVELS } from '@/lib/recruitment'
import { emptyTalentCriteria, matchesTalent, validTalentAge } from '@/lib/talentSearch'
import type { TalentCriteria } from '@/lib/talentSearch'

function Filters({ title, count, children, open = false }: { title: string; count: number; children: ReactNode; open?: boolean }) {
  const { isRtl } = useLang()
  return <details open={open || undefined} className="group min-w-0 rounded-xl border border-slate-200 bg-white">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
      <span className="text-sm font-semibold text-slate-800">{title}</span>
      <span className="ms-auto text-xs text-slate-500">{count ? count + (isRtl ? ' محدد' : ' selected') : isRtl ? 'اختياري' : 'Optional'}</span>
      <ChevronDown size={16} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
    </summary>
    <div className="min-w-0 space-y-4 border-t border-slate-100 p-4">{children}</div>
  </details>
}

/** Complete talent search with explicit Run, alternative values, and section-level privacy. */
export function TalentAcquisition() {
  const navigate = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const active = useStore(s => s.active)
  const normalId = useStore(s => s.normalId)
  const normals = useStore(s => s.normals)
  const virtuals = useStore(s => s.virtuals)
  const entities = useStore(s => s.entities)
  const contactRequests = useStore(s => s.contactRequests)
  const context = useMemo(() => ({ active, normalId, normals, virtuals, entities, contactRequests }), [active, normalId, normals, virtuals, entities, contactRequests])
  const activeKey = active ? actorKey(active) : ''
  const [criteria, setCriteria] = useState<TalentCriteria>(emptyTalentCriteria)
  const [applied, setApplied] = useState<TalentCriteria | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const openingPointer = useRef<{ x: number; y: number; time: number }>()
  const [resetKey, setResetKey] = useState(0)
  const [error, setError] = useState(false)
  const resultRef = useRef<HTMLElement>(null)
  const set = <K extends keyof TalentCriteria>(key: K, value: TalentCriteria[K]) => setCriteria(current => ({ ...current, [key]: value }))
  const count = (...keys: (keyof TalentCriteria)[]) => keys.filter(key => Array.isArray(criteria[key]) ? criteria[key].length > 0 : !!criteria[key]).length
  const languageOptions = RECRUITMENT_LANGUAGES.map(language => ({ value: language, label: languageLabel(language, lang) }))
  const levels = { Basic: L('Basic', 'أساسي'), Average: L('Average', 'متوسط'), Fluent: L('Fluent', 'بطلاقة') }
  const results = useMemo(() => applied ? normals.filter(person => matchesTalent(person, applied, context)) : [], [applied, normals, context])
  const selected = selectedId ? normals.find(person => person.id === selectedId && profileSectionVisible(person, 'personalInfo', context)) ?? null : null
  const pendingChanges = !!applied && JSON.stringify(criteria) !== JSON.stringify(applied)

  useEffect(() => {
    setCriteria(emptyTalentCriteria()); setApplied(null); setSelectedId(null); setError(false)
  }, [activeKey])
  useEffect(() => { if (selectedId && !selected) setSelectedId(null) }, [selectedId, selected])
  useEffect(() => { if (applied) resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [applied])

  const run = (event: FormEvent) => {
    event.preventDefault()
    if (!validTalentAge(criteria)) { setError(true); return }
    setError(false); setSelectedId(null); setApplied(criteria)
  }
  const clear = () => {
    setCriteria(emptyTalentCriteria()); setApplied(null); setSelectedId(null); setError(false); setResetKey(key => key + 1)
  }

  return <div className="min-w-0 space-y-5 p-4 pb-8 sm:p-6">
    <Button variant="ghost" size="sm" onClick={() => navigate('/tools')}><ArrowLeft size={16} className={isRtl ? 'rotate-180' : ''} />{t('back')}</Button>
    <header className="space-y-2">
      <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">{L('People & expertise', 'الأشخاص والخبرات')}</p>
      <h1 className="text-2xl font-bold tracking-tight text-slate-800">{t('talentAcquisition')}</h1>
      <p className="max-w-2xl text-sm leading-relaxed text-slate-500">{L('Choose the details you know. Search results and account details respect each person’s privacy.', 'اختر التفاصيل التي تعرفها. تحترم نتائج البحث وبيانات الحساب خصوصية كل شخص.')}</p>
    </header>

    <form key={activeKey + ':' + resetKey} onSubmit={run} className="min-w-0 space-y-3" aria-label={L('Talent search criteria', 'معايير البحث عن المواهب')}>
      <Filters title={L('Personal details', 'البيانات الشخصية')} open count={count('firstName', 'middleName', 'surname', 'gender', 'ageFrom', 'ageTo', 'nationality', 'residence', 'city')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <Field label={L('First name', 'الاسم الأول')}><Input value={criteria.firstName} onChange={event => set('firstName', event.target.value)} /></Field>
          <Field label={L('Middle name', 'الاسم الأوسط')}><Input value={criteria.middleName} onChange={event => set('middleName', event.target.value)} /></Field>
          <Field label={L('Surname', 'اللقب')}><Input value={criteria.surname} onChange={event => set('surname', event.target.value)} /></Field>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <Field label={L('Gender', 'النوع')}><Select value={criteria.gender} onChange={event => set('gender', event.target.value as TalentCriteria['gender'])}>
            <option value="">{L('Any', 'الكل')}</option><option value="Male">{L('Male', 'ذكر')}</option><option value="Female">{L('Female', 'أنثى')}</option>
          </Select></Field>
          <Field label={L('Age from', 'العمر من')}><Input type="number" inputMode="numeric" min={0} step={1} value={criteria.ageFrom} onChange={event => set('ageFrom', event.target.value)} /></Field>
          <Field label={L('Age to', 'العمر إلى')}><Input type="number" inputMode="numeric" min={0} step={1} value={criteria.ageTo} onChange={event => set('ageTo', event.target.value)} /></Field>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <Field label={L('Nationality', 'الجنسية')}><Select value={criteria.nationality} onChange={event => set('nationality', event.target.value as TalentCriteria['nationality'])}>
            <option value="">{L('Any', 'الكل')}</option>{RECRUITMENT_COUNTRIES.map(country => <option key={country} value={country}>{nationalityLabel(country, lang)}</option>)}
          </Select></Field>
          <Field label={L('Residence country', 'بلد الإقامة')}><Select value={criteria.residence} onChange={event => set('residence', event.target.value as TalentCriteria['residence'])}>
            <option value="">{L('Any', 'الكل')}</option>{RECRUITMENT_COUNTRIES.map(country => <option key={country} value={country}>{countryLabel(country, lang)}</option>)}
          </Select></Field>
          <Field label={L('City', 'المدينة')}><Input value={criteria.city} onChange={event => set('city', event.target.value)} /></Field>
        </div>
      </Filters>

      <Filters title={L('Languages', 'اللغات')} count={count('motherTongues', 'language1', 'language1Level', 'language2', 'language2Level')}>
        <MultiChoice label={L('Mother tongue', 'اللغة الأم')} options={languageOptions} value={criteria.motherTongues} onChange={value => set('motherTongues', value as TalentCriteria['motherTongues'])} />
        {(['language1', 'language2'] as const).map((key, index) => <div key={key} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <MultiChoice label={index ? L('Language 2', 'اللغة الثانية') : L('Language 1', 'اللغة الأولى')} options={languageOptions} value={criteria[key]} onChange={value => setCriteria(current => ({ ...current, [key]: value, [key + 'Level']: value.length ? current[key === 'language1' ? 'language1Level' : 'language2Level'] : '' }))} />
          <Field label={index ? L('Language 2 fluency', 'مستوى اللغة الثانية') : L('Language 1 fluency', 'مستوى اللغة الأولى')} hint={L('Minimum', 'الحد الأدنى')}>
            <Select value={criteria[key === 'language1' ? 'language1Level' : 'language2Level']} disabled={!criteria[key].length} onChange={event => set(key === 'language1' ? 'language1Level' : 'language2Level', event.target.value as TalentCriteria['language1Level'])}>
              <option value="">{L('Any', 'الكل')}</option>{FLUENCY_LEVELS.map(level => <option key={level} value={level}>{levels[level]}</option>)}
            </Select>
          </Field>
        </div>)}
      </Filters>

      <Filters title={L('Account & contact details', 'بيانات الحساب والاتصال')} count={count('internalCodes', 'mobiles', 'emails')}>
        <p className="text-xs leading-relaxed text-slate-500">{L('Enter complete codes, mobile numbers or email addresses. Multiple entries in one field are alternatives.', 'أدخل الرموز أو أرقام المحمول أو عناوين البريد كاملة. القيم المتعددة في الحقل الواحد بدائل للاختيار.')}</p>
        <MultiEntry label={L('Internal code', 'الرمز الداخلي')} value={criteria.internalCodes} onChange={value => set('internalCodes', value)} />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <MultiEntry label={L('Mobile', 'المحمول')} inputMode="tel" value={criteria.mobiles} onChange={value => set('mobiles', value)} />
          <MultiEntry label={L('Email', 'البريد الإلكتروني')} inputMode="email" value={criteria.emails} onChange={value => set('emails', value)} />
        </div>
      </Filters>

      <Filters title={L('Education', 'التعليم')} count={count('schools', 'universities', 'postgraduates', 'phds', 'certifications')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <MultiEntry label={L('School', 'المدرسة')} value={criteria.schools} onChange={value => set('schools', value)} />
          <MultiEntry label={L('University', 'الجامعة')} value={criteria.universities} onChange={value => set('universities', value)} />
          <MultiEntry label={L('Postgraduate', 'الدراسات العليا')} value={criteria.postgraduates} onChange={value => set('postgraduates', value)} />
          <MultiEntry label={L('PhD', 'الدكتوراه')} value={criteria.phds} onChange={value => set('phds', value)} />
        </div>
        <MultiEntry label={L('Training and certifications', 'التدريب والشهادات')} value={criteria.certifications} onChange={value => set('certifications', value)} />
      </Filters>

      <Filters title={L('Career & virtual accounts', 'المسار المهني والحسابات الافتراضية')} count={count('title', 'profession', 'industry', 'skills', 'targetJobs', 'positions', 'organizations')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field label={L('Title', 'المسمى')}><Input value={criteria.title} onChange={event => set('title', event.target.value)} /></Field>
          <Field label={L('Profession', 'المهنة')}><Input value={criteria.profession} onChange={event => set('profession', event.target.value)} /></Field>
          <Field label={L('Industry', 'المجال')}><Input value={criteria.industry} onChange={event => set('industry', event.target.value)} /></Field>
          <Field label={L('Specialties & skills', 'التخصصات والمهارات')}><Input value={criteria.skills} onChange={event => set('skills', event.target.value)} /></Field>
        </div>
        <MultiEntry label={L('Target job', 'الوظيفة المستهدفة')} value={criteria.targetJobs} onChange={value => set('targetJobs', value)} />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <MultiEntry label={L('Virtual accounts — position', 'الحسابات الافتراضية — المنصب')} value={criteria.positions} onChange={value => set('positions', value)} />
          <MultiEntry label={L('Virtual accounts — organization', 'الحسابات الافتراضية — المؤسسة')} value={criteria.organizations} onChange={value => set('organizations', value)} />
        </div>
      </Filters>
      <div className="sticky bottom-0 z-10 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        {error && <p role="alert" className="text-sm text-rose-600">{L('Enter whole-number ages and make sure Age from does not exceed Age to.', 'أدخل الأعمار بأعداد صحيحة وتأكد أن العمر من لا يتجاوز العمر إلى.')}</p>}
        {pendingChanges && <p className="text-xs text-slate-500" role="status">{L('Filters changed. Run the search to update results.', 'تغيّرت المعايير. شغّل البحث لتحديث النتائج.')}</p>}
        <div className="flex gap-2"><Button type="submit" className="flex-1"><Search size={16} />{t('run')}</Button><Button type="button" variant="secondary" onClick={clear}>{t('clear')}</Button></div>
      </div>
    </form>

    {applied && <section ref={resultRef} className="min-w-0 scroll-mt-4 space-y-3" aria-label={L('Talent search results', 'نتائج البحث عن المواهب')}>
      <div className="flex items-center gap-2"><h2 className="text-sm font-semibold text-slate-800">{t('results')}</h2><span className="rounded-md bg-gate-50 px-2 py-0.5 text-xs font-semibold text-gate-700">{results.length}</span></div>
      {results.length === 0 ? <EmptyState icon={<UsersRound size={28} />} title={L('No matching accounts', 'لا توجد حسابات مطابقة')} subtitle={L('Try fewer filters or different values. Private details are excluded from search.', 'جرّب معايير أقل أو قيماً مختلفة. البيانات الخاصة مستبعدة من البحث.')} /> : <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        {results.map(person => <button key={person.id} type="button" data-testid="talent-result" onClick={event => {
          openingPointer.current = event.detail ? { x: event.clientX, y: event.clientY, time: performance.now() } : undefined
          setSelectedId(person.id)
        }} onDoubleClick={() => setSelectedId(person.id)} aria-label={L('View account: ', 'عرض الحساب: ') + person.fullName} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 text-start transition hover:border-gate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-500">
          <div className="flex min-w-0 items-center gap-3"><div className="min-w-0 flex-1"><ActorLine actor={{ kind: 'normal', normalId: person.id }} size={38} /></div><ChevronRight size={16} className={'shrink-0 text-slate-400 ' + (isRtl ? 'rotate-180' : '')} /></div>
          <p className="mt-2 break-words text-xs leading-relaxed text-slate-500 [overflow-wrap:anywhere]">{[profileSectionVisible(person, 'career', context) ? person.career?.title : undefined, person.city, countryLabel(person.residenceCountry, lang)].filter(Boolean).join(' · ')}</p>
        </button>)}
      </div>}
    </section>}
    <TalentProfile person={selected} context={context} openingPointer={openingPointer.current} onClose={() => setSelectedId(null)} />
  </div>
}
