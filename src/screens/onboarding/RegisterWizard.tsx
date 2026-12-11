import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  Check,
  FileText,
  Landmark,
  Paperclip,
  ScanFace,
  Smartphone,
  UserRound,
  X,
} from 'lucide-react'
import { useStore } from '@/store'
import type { NewNormalInput } from '@/store'
import { useLang } from '@/i18n'
import type { AttachmentMeta, Country, Language, PrivacyLevel } from '@/types'
import { colorFor } from '@/lib/identity'
import { Avatar, Button, Card, Field, Input, Select, Textarea, Toggle, cx } from '@/ui/primitives'
import { VerificationBadge } from '@/components/VerificationBadge'
import { CaptureField, DemoHint, OtpBoxes, Stepper, Working } from './parts'

type Fluency = 'Basic' | 'Average' | 'Fluent'
const COUNTRIES: Country[] = ['Egypt', 'USA', 'France', 'Germany', 'India']
const LANGUAGES: Language[] = ['Arabic', 'English', 'French', 'German', 'Hindi']
const FLUENCY: Fluency[] = ['Basic', 'Average', 'Fluent']
const randomOtp = () => String(Math.floor(100000 + Math.random() * 900000))
/** Whole years between a 'YYYY-MM-DD' birth date and today (parsed as local parts). */
const ageFrom = (dob: string): number | null => {
  const [y, m, d] = (dob || '').split('-').map(Number)
  if (!y || !m || !d) return null
  const now = new Date()
  let a = now.getFullYear() - y
  const mm = now.getMonth() + 1 - m
  if (mm < 0 || (mm === 0 && now.getDate() < d)) a -= 1
  return a
}
// Mask everything but the last two digits. Strip formatting first so grouped
// numbers ("+20 100 123 4567") don't leak a digit before each space.
const maskMobile = (m: string) => {
  const d = m.replace(/\D/g, '')
  return d.length <= 2 ? d : '•'.repeat(d.length - 2) + d.slice(-2)
}

interface Claim {
  firstName: string
  middleName: string
  surname: string
  /** Search name (Concept Note 5/17). undefined = follows "First Surname" until edited. */
  searchName?: string
  photo?: string
  gender: '' | 'Male' | 'Female'
  dateOfBirth: string
  nationality: '' | Country
  nationality2: '' | Country
  nationality3: '' | Country
  residenceCountry: '' | Country
  passport: string
  city: string
  address1: string
  nationalId: string
  mobile: string
  email: string
  landline: string
  linkedIn: string
  facebook: string
  whatsApp: string
  motherTongue: '' | Language
  motherTongueLevel: '' | Fluency
  lang1: '' | Language
  lang1Fluency: '' | Fluency
  lang2: '' | Language
  lang2Fluency: '' | Fluency
  school: string
  university: string
  postgraduate: string
  phd: string
  title: string
  profession: string
  industry: string
  history: string
  specialtiesSkills: string
  projectExperience: string
  trainingCertifications: string
  targetJob: string
  cv?: AttachmentMeta
  privacy: {
    personalInfo: PrivacyLevel
    contactsInfo: PrivacyLevel
    education: PrivacyLevel
    career: PrivacyLevel
  }
  vacancyNotification: boolean
}

const EMPTY: Claim = {
  firstName: '',
  middleName: '',
  surname: '',
  gender: '',
  dateOfBirth: '',
  nationality: '',
  nationality2: '',
  nationality3: '',
  residenceCountry: '',
  passport: '',
  city: '',
  address1: '',
  nationalId: '',
  mobile: '',
  email: '',
  landline: '',
  linkedIn: '',
  facebook: '',
  whatsApp: '',
  motherTongue: '',
  motherTongueLevel: '',
  lang1: '',
  lang1Fluency: '',
  lang2: '',
  lang2Fluency: '',
  school: '',
  university: '',
  postgraduate: '',
  phd: '',
  title: '',
  profession: '',
  industry: '',
  history: '',
  specialtiesSkills: '',
  projectExperience: '',
  trainingCertifications: '',
  targetJob: '',
  privacy: {
    personalInfo: 'contacts',
    contactsInfo: 'contacts',
    education: 'public',
    career: 'public',
  },
  vacancyNotification: false,
}

export function RegisterWizard({ onBack }: { onBack: () => void }) {
  const { isRtl, t } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const registerNormal = useStore((s) => s.registerNormal)

  const [step, setStep] = useState(0) // 0..5
  // Manual KYC is the only proofing path now (the import-a-verified-identity
  // shortcut was removed); kept as the verification source tag.
  const source = 'kyc' as const
  const [form, setForm] = useState<Claim>(EMPTY)
  const onPhoto = (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    const reader = new FileReader()
    reader.onload = () => set('photo', reader.result as string)
    reader.readAsDataURL(f)
  }
  const onCv = (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    const id = 'cv_' + f.name
    const meta: AttachmentMeta = { id, name: f.name, size: f.size, type: f.type }
    set('cv', meta)
    const reader = new FileReader()
    reader.onload = () => setForm((prev) => ({ ...prev, cv: { ...meta, dataUrl: reader.result as string } }))
    reader.readAsDataURL(f)
  }
  const set = <K extends keyof Claim>(k: K, v: Claim[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    // Editing a claim field invalidates any proof that was tied to its old
    // value, so a changed identity can't ride in on a stale "verified" flag.
    if (k === 'mobile') {
      setMobileVerified(false)
      setMobileOtpSent(null)
      setMobileOtp('')
      setMobileErr(false)
    } else if (k === 'email') {
      setEmailState('idle')
    } else if (k === 'firstName' || k === 'middleName' || k === 'surname' || k === 'nationalId') {
      setOcr('idle')
      setMatch('idle')
      setRegistry('idle')
    }
  }
  const setPrivacy = (k: keyof Claim['privacy'], v: PrivacyLevel) =>
    setForm((f) => ({ ...f, privacy: { ...f.privacy, [k]: v } }))

  // contact verification
  const [mobileOtpSent, setMobileOtpSent] = useState<string | null>(null)
  const [mobileOtp, setMobileOtp] = useState('')
  const [mobileErr, setMobileErr] = useState(false)
  const [mobileVerified, setMobileVerified] = useState(false)
  const [emailState, setEmailState] = useState<'idle' | 'sending' | 'verified'>('idle')

  // documents
  const [front, setFront] = useState(false)
  const [back, setBack] = useState(false)
  const [ocr, setOcr] = useState<'idle' | 'running' | 'done'>('idle')

  // liveness
  const [selfie, setSelfie] = useState(false)
  const [match, setMatch] = useState<'idle' | 'running' | 'done'>('idle')
  const [matchScore, setMatchScore] = useState(0)

  // registry
  const [registry, setRegistry] = useState<'idle' | 'running' | 'done'>('idle')

  const nidValid = /^\d{14}$/.test(form.nationalId.trim())
  const age = ageFrom(form.dateOfBirth)
  const todayISO = new Date().toISOString().slice(0, 10)
  const nidRequired = age != null && age > 17
  // A person 17 or younger has no National ID yet → they skip all ID-based KYC
  // (capture, liveness, registry) and finish as a basic (unverified) account.
  // Guard against a future/negative age so a bad DOB can't masquerade as a minor.
  const isMinor = age != null && age >= 0 && age <= 17
  const nidOk = nidRequired ? nidValid : !form.nationalId.trim() || nidValid
  const duplicate = useStore((s) => s.findDuplicateNormal)(form.mobile, form.nationalId, form.nationality || 'Egypt')
  const effectiveSearchName = (form.searchName ?? `${form.firstName.trim()} ${form.surname.trim()}`).trim().replace(/\s+/g, ' ')
  const claimValid =
    form.firstName.trim() &&
    form.middleName.trim() &&
    form.surname.trim() &&
    effectiveSearchName &&
    form.gender &&
    form.nationality &&
    form.residenceCountry &&
    form.motherTongue &&
    form.city.trim() &&
    form.mobile.trim() &&
    form.dateOfBirth.trim() &&
    nidOk &&
    // A filled language requires its fluency level.
    (!form.lang1 || !!form.lang1Fluency) &&
    (!form.lang2 || !!form.lang2Fluency) &&
    !duplicate
  const emailOk = !form.email.trim() || emailState === 'verified'

  const canNext =
    step === 0 ? !!claimValid
    : step === 1 ? mobileVerified && emailOk
    : step === 2 ? front && back && ocr === 'done'
    : step === 3 ? selfie && match === 'done'
    : step === 4 ? registry === 'done'
    : true

  // Registry check runs automatically on entering step 4. Depend on `step`
  // ONLY: if `registry` were a dep, flipping it to 'running' below would run
  // this effect's cleanup (clearing the timer) before it could ever fire.
  useEffect(() => {
    if (step !== 4 || registry !== 'idle') return
    setRegistry('running')
    const id = window.setTimeout(() => setRegistry('done'), 2200)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  const sendMobileOtp = () => {
    setMobileOtp('')
    setMobileErr(false)
    setMobileOtpSent(randomOtp())
  }
  const submitMobileOtp = () => {
    if (mobileOtp === mobileOtpSent) setMobileVerified(true)
    else setMobileErr(true)
  }
  const verifyEmail = () => {
    setEmailState('sending')
    window.setTimeout(() => setEmailState('verified'), 1400)
  }
  const runOcr = () => {
    setOcr('running')
    window.setTimeout(() => setOcr('done'), 1800)
  }
  const runMatch = () => {
    setMatch('running')
    window.setTimeout(() => {
      setMatchScore(96 + Math.floor(Math.random() * 4))
      setMatch('done')
    }, 2400)
  }

  const finish = () => {
    // Build languages the same way the edit screen does: mother tongue first,
    // then the two optional languages — only chosen ones, deduped by language.
    const languages: NonNullable<NewNormalInput['languages']> = []
    const seenLang = new Set<Language>()
    const pushLang = (language: Language | '', level: Fluency) => {
      if (!language || seenLang.has(language)) return
      seenLang.add(language)
      languages.push({ language, level })
    }
    pushLang(form.motherTongue, (form.motherTongueLevel || 'Fluent') as Fluency)
    pushLang(form.lang1, (form.lang1Fluency || 'Average') as Fluency)
    pushLang(form.lang2, (form.lang2Fluency || 'Average') as Fluency)

    const input: NewNormalInput = {
      firstName: form.firstName,
      middleName: form.middleName,
      surname: form.surname,
      searchName: effectiveSearchName,
      photo: form.photo,
      gender: form.gender as 'Male' | 'Female',
      dateOfBirth: form.dateOfBirth || undefined,
      nationality: form.nationality || undefined,
      nationality2: form.nationality2 || undefined,
      nationality3: form.nationality3 || undefined,
      residenceCountry: form.residenceCountry || undefined,
      passport: form.passport || undefined,
      city: form.city,
      address1: form.address1 || undefined,
      nationalId: form.nationalId,
      mobile: form.mobile,
      email: form.email || undefined,
      landline: form.landline || undefined,
      linkedIn: form.linkedIn || undefined,
      facebook: form.facebook || undefined,
      whatsApp: form.whatsApp || undefined,
      motherTongue: form.motherTongue || undefined,
      motherTongueLevel: form.motherTongueLevel || undefined,
      languages,
      education: {
        school: form.school || undefined,
        university: form.university || undefined,
        postgraduate: form.postgraduate || undefined,
        phd: form.phd || undefined,
      },
      career: {
        title: form.title || undefined,
        profession: form.profession || undefined,
        industry: form.industry || undefined,
        history: form.history || undefined,
        cv: form.cv,
        specialtiesSkills: form.specialtiesSkills || undefined,
        projectExperience: form.projectExperience || undefined,
        trainingCertifications: form.trainingCertifications || undefined,
        targetJob: form.targetJob || undefined,
      },
      privacy: form.privacy,
      vacancyNotification: form.vacancyNotification,
      verification: isMinor
        ? {
            // Minor (≤17): contact proven, but no ID-based proofing → basic account.
            level: 'basic',
            contact: true,
            document: false,
            liveness: false,
            registry: false,
            verifiedAt: new Date().toISOString(),
            source: 'kyc',
          }
        : {
            level: 'verified',
            contact: true,
            document: true,
            liveness: true,
            registry: true,
            verifiedAt: new Date().toISOString(),
            source,
          },
    }
    registerNormal(input) // creates account + signs in → App swaps to the Shell
  }

  const TITLES: { icon: typeof UserRound; en: string; ar: string; sub: [string, string] }[] = [
    { icon: UserRound, en: 'Your details', ar: 'بياناتك', sub: ['We start with who you are to be.', 'نبدأ بمن أنت.'] },
    { icon: Smartphone, en: 'Verify contact', ar: 'توثيق التواصل', sub: ['Prove the mobile and email are yours.', 'أثبت أن الجوال والبريد لك.'] },
    { icon: FileText, en: 'National ID', ar: 'بطاقة الرقم القومي', sub: ['Capture both sides of your ID card.', 'صوّر وجهي بطاقتك.'] },
    { icon: ScanFace, en: 'Liveness check', ar: 'فحص الحيوية', sub: ['A quick selfie to match your ID photo.', 'صورة ذاتية سريعة لمطابقة صورة بطاقتك.'] },
    { icon: Landmark, en: 'Registry check', ar: 'التحقق من السجل', sub: ['Confirming against the national registry.', 'التأكيد مقابل السجل الوطني.'] },
    { icon: BadgeCheck, en: 'Verified', ar: 'تم التوثيق', sub: ['Your IDGate identity is ready.', 'هويتك في IDGate جاهزة.'] },
  ]
  const head = TITLES[step]
  const HeadIcon = head.icon

  // ── Success ─────────────────────────────────────────────────────────────────
  if (step === 5) {
    return (
      <Card className="animate-slide-up space-y-5 p-6 text-center">
        <div className={cx('mx-auto flex h-16 w-16 items-center justify-center rounded-3xl', isMinor ? 'bg-gate-100 text-gate-600' : 'bg-emerald-100 text-emerald-600')}>
          <BadgeCheck size={32} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-800">{isMinor ? L('Account ready', 'الحساب جاهز') : L('Identity verified', 'تم توثيق الهوية')}</h2>
          <p className="text-sm text-slate-500">
            {isMinor
              ? L('Your basic IDGate account is ready. Full verification is available once you have a National ID.', 'حسابك الأساسي في IDGate جاهز. التوثيق الكامل متاح بمجرد حصولك على الرقم القومي.')
              : L('Your personal IDGate account is ready.', 'حسابك الشخصي في IDGate جاهز.')}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 text-start">
          <Avatar name={`${form.firstName} ${form.surname}`} color={colorFor(`${form.firstName} ${form.surname}`.trim())} photo={form.photo} size={44} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-slate-800">
              {form.firstName} {form.surname}
            </div>
            <div className="truncate font-address text-[11px] text-gate-700" dir="ltr">
              {form.firstName}.{form.surname}
            </div>
          </div>
          <VerificationBadge level={isMinor ? 'basic' : 'verified'} />
        </div>
        <Button full size="lg" onClick={finish}>
          {t('enterApp')}
        </Button>
      </Card>
    )
  }

  return (
    <Card className="animate-slide-up space-y-4 p-5">
      <div className="flex items-center gap-2">
        <button
          onClick={() => (step === 0 ? onBack() : setStep((s) => s - 1))}
          className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400"
          aria-label={isRtl ? 'رجوع' : 'Back'}
        >
          <ArrowLeft size={18} className={cx(isRtl && 'rotate-180')} />
        </button>
        <span className="text-xs font-medium text-slate-400">
          {L('Step', 'خطوة')} {step + 1} / 5
        </span>
        <div className="ms-auto">
          <Stepper total={5} current={step} />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gate-50 text-gate-600">
          <HeadIcon size={22} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-800">{isRtl ? head.ar : head.en}</h2>
          <p className="text-xs text-slate-500">{isRtl ? head.sub[1] : head.sub[0]}</p>
        </div>
      </div>

      {/* ── Step bodies ─────────────────────────────────────────────────────── */}
      {step === 0 && (
        <div className="space-y-3">
          {/* 1 — Personal Information */}
          <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
            <p className="text-xs font-semibold text-slate-500">{L('Personal Information', 'المعلومات الشخصية')}</p>
            <Field label={t('photo')} hint={t('optional')}>
              <div className="flex items-center gap-3">
                <Avatar
                  name={`${form.firstName} ${form.surname}`.trim()}
                  color={colorFor(`${form.firstName} ${form.surname}`.trim())}
                  photo={form.photo}
                  size={56}
                />
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-50">
                    <Camera size={14} /> {form.photo ? L('Change', 'تغيير') : t('addPhoto')}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { onPhoto(e.target.files); e.target.value = '' }} />
                  </label>
                  {form.photo && (
                    <button
                      type="button"
                      onClick={() => set('photo', undefined)}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-50"
                    >
                      <X size={13} /> {t('removeImage')}
                    </button>
                  )}
                </div>
              </div>
            </Field>
            <Field label={t('firstName')} required>
              <Input value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
            </Field>
            <Field label={t('middleName')} required>
              <Input value={form.middleName} onChange={(e) => set('middleName', e.target.value)} />
            </Field>
            <Field label={t('surname')} required>
              <Input value={form.surname} onChange={(e) => set('surname', e.target.value)} />
            </Field>
            <Field label={t('searchName')} required hint={L('shown on your posts & in follow search', 'يظهر على منشوراتك وفي بحث المتابعة')}>
              <Input value={form.searchName ?? `${form.firstName.trim()} ${form.surname.trim()}`.trim()} onChange={(e) => setForm((f) => ({ ...f, searchName: e.target.value }))} />
            </Field>
            <Field label={t('gender')} required>
              <Select value={form.gender} onChange={(e) => set('gender', e.target.value as Claim['gender'])}>
                <option value="">{L('Select…', 'اختر…')}</option>
                <option value="Male">{L('Male', 'ذكر')}</option>
                <option value="Female">{L('Female', 'أنثى')}</option>
              </Select>
            </Field>
            <Field label={L('Date of birth', 'تاريخ الميلاد')} required>
              <Input type="date" max={todayISO} value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} />
            </Field>
            <Field label={t('nationality1')} required>
              <Select value={form.nationality} onChange={(e) => set('nationality', e.target.value as Country)}>
                <option value="">{L('Select…', 'اختر…')}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('nationality2')} hint={t('optional')}>
              <Select value={form.nationality2} onChange={(e) => set('nationality2', e.target.value as Country)}>
                <option value="">—</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('nationality3')} hint={t('optional')}>
              <Select value={form.nationality3} onChange={(e) => set('nationality3', e.target.value as Country)}>
                <option value="">—</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field
              label={L('National ID', 'الرقم القومي')}
              required={nidRequired}
              hint={nidRequired ? L('14 digits — required over 17', '14 رقمًا — إلزامي فوق 17') : L('14 digits — optional under 18', '14 رقمًا — اختياري تحت 18')}
            >
              <Input
                inputMode="numeric"
                dir="ltr"
                value={form.nationalId}
                onChange={(e) => set('nationalId', e.target.value.replace(/\D/g, '').slice(0, 14))}
                placeholder="__ ____ __ ______"
                className={cx(form.nationalId && !nidValid && 'border-rose-300 focus:border-rose-400 focus:ring-rose-100')}
              />
              {form.nationalId && !nidValid && (
                <p className="mt-1 text-[11px] font-medium text-rose-500">
                  {L('Enter all 14 digits, or leave it blank.', 'أدخل 14 رقمًا كاملة أو اترك الحقل فارغًا.')}
                </p>
              )}
            </Field>
            <Field label={t('passport')} hint={t('optional')}>
              <Input dir="ltr" value={form.passport} onChange={(e) => set('passport', e.target.value)} />
            </Field>
            <Field label={t('residenceCountry')} required>
              <Select value={form.residenceCountry} onChange={(e) => set('residenceCountry', e.target.value as Country)}>
                <option value="">{L('Select…', 'اختر…')}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label={L('City', 'المدينة')} required>
              <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
            </Field>
            <Field label={t('address')} hint={t('optional')}>
              <Input value={form.address1} onChange={(e) => set('address1', e.target.value)} />
            </Field>
            <Field label={t('motherTongue')} required>
              <Select value={form.motherTongue} onChange={(e) => set('motherTongue', e.target.value as Language)}>
                <option value="">{L('Select…', 'اختر…')}</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('language1')} hint={t('optional')}>
                <Select value={form.lang1} onChange={(e) => set('lang1', e.target.value as Language)}>
                  <option value="">—</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('fluencyLevel')} hint={t('optional')}>
                <Select value={form.lang1Fluency} onChange={(e) => set('lang1Fluency', e.target.value as Fluency)}>
                  <option value="">—</option>
                  {FLUENCY.map((f) => (
                    <option key={f} value={f}>{t('level' + f)}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('language2')} hint={t('optional')}>
                <Select value={form.lang2} onChange={(e) => set('lang2', e.target.value as Language)}>
                  <option value="">—</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('fluencyLevel')} hint={t('optional')}>
                <Select value={form.lang2Fluency} onChange={(e) => set('lang2Fluency', e.target.value as Fluency)}>
                  <option value="">—</option>
                  {FLUENCY.map((f) => (
                    <option key={f} value={f}>{t('level' + f)}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>

          {/* 2 — Contacts Information */}
          <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
            <p className="text-xs font-semibold text-slate-500">{L('Contacts Information', 'معلومات الاتصال')}</p>
            <Field label={L('Mobile', 'الجوال')} required>
              <Input inputMode="tel" dir="ltr" value={form.mobile} onChange={(e) => set('mobile', e.target.value)} placeholder="+20 1__ ___ ____" />
            </Field>
            <Field label={L('Email', 'البريد الإلكتروني')} hint={t('optional')}>
              <Input type="email" dir="ltr" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </Field>
            <Field label={L('Landline', 'الهاتف الأرضي')} hint={t('optional')}>
              <Input dir="ltr" value={form.landline} onChange={(e) => set('landline', e.target.value)} />
            </Field>
            <Field label="LinkedIn" hint={t('optional')}>
              <Input dir="ltr" value={form.linkedIn} onChange={(e) => set('linkedIn', e.target.value)} />
            </Field>
            <Field label="Facebook" hint={t('optional')}>
              <Input dir="ltr" value={form.facebook} onChange={(e) => set('facebook', e.target.value)} />
            </Field>
            <Field label="WhatsApp" hint={t('optional')}>
              <Input dir="ltr" value={form.whatsApp} onChange={(e) => set('whatsApp', e.target.value)} />
            </Field>
          </div>

          {duplicate && (
            <div className="rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {L(
                `An account already exists for this mobile or National ID + nationality (${duplicate.fullName}).`,
                `يوجد حساب بالفعل بهذا الجوال أو الرقم القومي + الجنسية (${duplicate.fullName}).`,
              )}
            </div>
          )}

          {/* 3 — Education */}
          <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
            <p className="text-xs font-semibold text-slate-500">{L('Education', 'التعليم')}</p>
            <Field label={L('School', 'المدرسة')} hint={t('optional')}>
              <Input value={form.school} onChange={(e) => set('school', e.target.value)} />
            </Field>
            <Field label={L('Graduate degree — University', 'الدرجة الجامعية — الجامعة')} hint={t('optional')}>
              <Input value={form.university} onChange={(e) => set('university', e.target.value)} />
            </Field>
            <Field label={L('Postgraduate — University', 'الدراسات العليا — الجامعة')} hint={t('optional')}>
              <Input value={form.postgraduate} onChange={(e) => set('postgraduate', e.target.value)} />
            </Field>
            <Field label={L('PhD — University', 'الدكتوراه — الجامعة')} hint={t('optional')}>
              <Input value={form.phd} onChange={(e) => set('phd', e.target.value)} />
            </Field>
            <Field label={L('Training & certification — Institution', 'التدريب والشهادات — الجهة')} hint={t('optional')}>
              <Input value={form.trainingCertifications} onChange={(e) => set('trainingCertifications', e.target.value)} />
            </Field>
          </div>

          {/* 4 — Career */}
          <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
            <p className="text-xs font-semibold text-slate-500">{L('Career', 'المسار المهني')}</p>
            <Field label={L('Title', 'المسمى الوظيفي')} hint={t('optional')}>
              <Input value={form.title} onChange={(e) => set('title', e.target.value)} />
            </Field>
            <Field label={L('Profession', 'المهنة')} hint={t('optional')}>
              <Input value={form.profession} onChange={(e) => set('profession', e.target.value)} />
            </Field>
            <Field label={L('Industry', 'المجال')} hint={t('optional')}>
              <Input value={form.industry} onChange={(e) => set('industry', e.target.value)} />
            </Field>
            <Field label={L('History', 'السيرة المهنية')} hint={t('optional')}>
              <Textarea rows={2} value={form.history} onChange={(e) => set('history', e.target.value)} />
            </Field>
            <Field label={t('specialtiesSkills')} hint={t('optional')}>
              <Textarea rows={2} value={form.specialtiesSkills} onChange={(e) => set('specialtiesSkills', e.target.value)} />
            </Field>
            <Field label={t('projectExperience')} hint={t('optional')}>
              <Textarea rows={2} value={form.projectExperience} onChange={(e) => set('projectExperience', e.target.value)} />
            </Field>
            <Field label={t('targetJob')} hint={t('optional')}>
              <Input value={form.targetJob} onChange={(e) => set('targetJob', e.target.value)} />
            </Field>
            {/* CV */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-700">{t('cv')}</span>
                <span className="text-[10px] text-slate-500">· {t('optional')}</span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-50">
                <Paperclip size={14} /> {form.cv ? L('Replace CV', 'استبدال السيرة') : t('attachCv')}
                <input type="file" className="hidden" onChange={(e) => { onCv(e.target.files); e.target.value = '' }} />
              </label>
              {form.cv && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 py-1.5 ps-2.5 pe-1 text-[11px] font-medium text-slate-600">
                  <FileText size={12} /> <span className="max-w-[10rem] truncate">{form.cv.name}</span>
                  <button
                    type="button"
                    onClick={() => set('cv', undefined)}
                    className="flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-300 hover:text-slate-700"
                    aria-label={L('Remove', 'إزالة')}
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 5 — Privacy */}
          <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
            <p className="text-xs font-semibold text-slate-500">{t('privacy')}</p>
            <Field label={t('privacyPersonal')} required>
              <Select value={form.privacy.personalInfo} onChange={(e) => setPrivacy('personalInfo', e.target.value as PrivacyLevel)}>
                <option value="public">{t('privacyPublic')}</option>
                <option value="contacts">{L('Directory', 'الدليل')}</option>
                <option value="closed">{t('privacyClosed')}</option>
              </Select>
            </Field>
            <Field label={t('privacyContacts')} required>
              <Select value={form.privacy.contactsInfo} onChange={(e) => setPrivacy('contactsInfo', e.target.value as PrivacyLevel)}>
                <option value="public">{t('privacyPublic')}</option>
                <option value="contacts">{L('Directory', 'الدليل')}</option>
                <option value="closed">{t('privacyClosed')}</option>
              </Select>
            </Field>
            <Field label={t('privacyEducation')} required>
              <Select value={form.privacy.education} onChange={(e) => setPrivacy('education', e.target.value as PrivacyLevel)}>
                <option value="public">{t('privacyPublic')}</option>
                <option value="contacts">{L('Directory', 'الدليل')}</option>
                <option value="closed">{t('privacyClosed')}</option>
              </Select>
            </Field>
            <Field label={t('privacyCareer')} required>
              <Select value={form.privacy.career} onChange={(e) => setPrivacy('career', e.target.value as PrivacyLevel)}>
                <option value="public">{t('privacyPublic')}</option>
                <option value="contacts">{L('Directory', 'الدليل')}</option>
                <option value="closed">{t('privacyClosed')}</option>
              </Select>
            </Field>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200/60 pt-3">
              <span className="text-sm text-slate-700">{L('Vacancy notifications', 'إشعارات الوظائف')}</span>
              <Toggle checked={form.vacancyNotification} onChange={(v) => set('vacancyNotification', v)} />
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {/* mobile */}
          <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Smartphone size={15} className="text-gate-600" /> {L('Mobile', 'الجوال')}
                <span dir="ltr" className="font-mono text-xs text-slate-500">{maskMobile(form.mobile)}</span>
              </span>
              {mobileVerified && <VerificationBadge level="verified" />}
            </div>
            {!mobileVerified ? (
              !mobileOtpSent ? (
                <Button full size="sm" variant="secondary" onClick={sendMobileOtp}>
                  {L('Send code', 'إرسال الرمز')}
                </Button>
              ) : (
                <div className="space-y-2">
                  <DemoHint>
                    {L('Demo code:', 'رمز تجريبي:')} <span dir="ltr" className="font-mono font-bold">{mobileOtpSent}</span>
                  </DemoHint>
                  <OtpBoxes value={mobileOtp} onChange={(v) => { setMobileOtp(v); setMobileErr(false) }} />
                  {mobileErr && <p className="text-center text-xs text-rose-500">{L('Incorrect code.', 'رمز غير صحيح.')}</p>}
                  <div className="flex gap-2">
                    <Button full size="sm" variant="subtle" onClick={sendMobileOtp}>{L('Resend', 'إعادة إرسال')}</Button>
                    <Button full size="sm" disabled={mobileOtp.length < 6} onClick={submitMobileOtp}>{L('Verify', 'تحقّق')}</Button>
                  </div>
                </div>
              )
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-emerald-600"><Check size={14} /> {L('Mobile verified', 'تم توثيق الجوال')}</p>
            )}
          </div>

          {/* email (optional) */}
          {form.email.trim() && (
            <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">
                  {L('Email', 'البريد')} <span dir="ltr" className="font-mono text-xs text-slate-500">{form.email}</span>
                </span>
                {emailState === 'verified' && <VerificationBadge level="verified" />}
              </div>
              {emailState === 'idle' && (
                <Button full size="sm" variant="secondary" onClick={verifyEmail}>{L('Send verification link', 'إرسال رابط التوثيق')}</Button>
              )}
              {emailState === 'sending' && <Working label={L('Waiting for confirmation…', 'بانتظار التأكيد…')} />}
              {emailState === 'verified' && (
                <p className="flex items-center gap-1.5 text-xs text-emerald-600"><Check size={14} /> {L('Email verified', 'تم توثيق البريد')}</p>
              )}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <CaptureField label={L('Front', 'الوجه الأمامي')} facing="environment" captured={front} onCapture={(u) => { setFront(!!u); setOcr('idle') }} />
            <CaptureField label={L('Back', 'الوجه الخلفي')} facing="environment" captured={back} onCapture={(u) => { setBack(!!u); setOcr('idle') }} />
          </div>
          {front && back && ocr === 'idle' && (
            <Button full variant="secondary" onClick={runOcr}>{L('Scan document', 'مسح البطاقة')}</Button>
          )}
          {ocr === 'running' && <Working label={L('Reading your ID…', 'جارٍ قراءة بطاقتك…')} />}
          {ocr === 'done' && (
            <div className="space-y-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-medium text-emerald-700"><Check size={15} /> {L('Extracted & matched', 'تم الاستخراج والمطابقة')}</p>
              <div className="flex justify-between text-xs text-emerald-700/70"><span>{L('Name', 'الاسم')}</span><span className="font-medium text-emerald-900">{form.firstName} {form.surname}</span></div>
              <div className="flex justify-between text-xs text-emerald-700/70"><span>{L('National ID', 'الرقم القومي')}</span><span dir="ltr" className="font-mono text-emerald-900">{form.nationalId}</span></div>
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <CaptureField label={L('Take a selfie', 'التقط صورة ذاتية')} facing="user" captured={selfie} onCapture={(u) => { setSelfie(!!u); setMatch('idle') }} />
          {selfie && match === 'idle' && (
            <>
              <DemoHint>{L('When ready, blink and slowly turn your head.', 'عند الاستعداد، اطرف بعينيك وأدر رأسك ببطء.')}</DemoHint>
              <Button full variant="secondary" onClick={runMatch}>{L('Start liveness check', 'ابدأ فحص الحيوية')}</Button>
            </>
          )}
          {match === 'running' && <Working label={L('Checking liveness & matching face…', 'فحص الحيوية ومطابقة الوجه…')} />}
          {match === 'done' && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <span className="flex items-center gap-1.5 font-medium text-emerald-700"><Check size={15} /> {L('Live person · face matched', 'شخص حيّ · مطابقة الوجه')}</span>
              <span className="font-mono text-emerald-700">{matchScore}%</span>
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3 py-2">
          {registry === 'done' ? (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
              <Check size={16} /> {L('Verified against the national registry', 'تم التحقق مقابل السجل الوطني')}
            </div>
          ) : (
            <Working label={L('Checking national registry…', 'التحقق من السجل الوطني…')} />
          )}
          <p className="text-center text-[11px] text-slate-400">
            {L('Simulated for the demo — no real registry is contacted.', 'محاكاة للعرض — لا يتم الاتصال بسجل حقيقي.')}
          </p>
        </div>
      )}

      {step < 5 && (
        <Button
          full
          size="lg"
          disabled={!canNext}
          onClick={() => setStep((s) => (s === 1 && isMinor ? 5 : s + 1))}
        >
          {step === 4 || (step === 1 && isMinor) ? L('Finish', 'إنهاء') : L('Continue', 'متابعة')}
        </Button>
      )}
    </Card>
  )
}
