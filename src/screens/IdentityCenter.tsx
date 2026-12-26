import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Copy,
  Download,
  Fingerprint,
  Globe2,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Moon,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react'
import { Brand } from '@/components/Brand'
import { useLang, useI18n } from '@/i18n'
import { useTheme } from '@/theme'
import {
  IdentityRequestError,
  identityPasskey,
  identityRequest,
  identityStatus,
  trustedIdentityRedirect,
} from '@/lib/identityClient'
import type { IdentityEvidence, IdentityStatus } from '@/types/identityAssurance'
import './identity-center.css'

type Tab = 'verification' | 'security' | 'activity'
type L = (english: string, arabic: string) => string
const NOT_CONNECTED: IdentityEvidence = { status: 'not_connected' }
function statusText(evidence: IdentityEvidence, L: L) {
  return {
    not_connected: L('Not connected', 'غير متصل'),
    not_started: L('Not started', 'لم يبدأ'),
    pending: L('In progress', 'قيد التنفيذ'),
    verified: L('Verified', 'تم التحقق'),
    failed: L('Needs another attempt', 'يحتاج إلى محاولة أخرى'),
    expired: L('Expired', 'منتهي الصلاحية'),
    review_required: L('Review required', 'يحتاج إلى مراجعة'),
  }[evidence.status]
}
function friendlyError(error: unknown, L: L) {
  if (error instanceof Error && ['NotAllowedError', 'AbortError'].includes(error.name))
    return L(
      'The passkey prompt was cancelled. You can try again when you’re ready.',
      'تم إلغاء طلب مفتاح المرور. يمكنك المحاولة مرة أخرى عندما تكون جاهزاً.',
    )
  if (
    error instanceof Error &&
    /InvalidStateError|ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED/.test(error.name + error.message)
  )
    return L(
      'This passkey is already registered. Sign in with it, or use a different authenticator.',
      'مفتاح المرور هذا مسجل بالفعل. سجّل الدخول به أو استخدم وسيلة أخرى.',
    )
  if (error instanceof IdentityRequestError) {
    if (error.status === 408)
      return L(
        'The request timed out. Refresh your status before trying again.',
        'انتهت مهلة الطلب. حدّث حالة التحقق قبل المحاولة مرة أخرى.',
      )
    if (error.status === 429)
      return L(
        'Too many attempts. Please wait a few minutes before trying again.',
        'محاولات كثيرة. انتظر بضع دقائق قبل المحاولة مرة أخرى.',
      )
    if (error.status === 401)
      return L(
        'Your security session has ended. Sign in again with your passkey.',
        'انتهت جلسة الأمان. سجّل الدخول مرة أخرى باستخدام مفتاح المرور.',
      )
    if (/recent|stepup|step-up/.test(error.code))
      return L(
        'Confirm it’s you with your passkey, then try this action again.',
        'أكد هويتك باستخدام مفتاح المرور ثم أعد المحاولة.',
      )
    if (/csrf|origin/.test(error.code))
      return L(
        'This security request could not be confirmed. Refresh the page and try again.',
        'تعذر تأكيد طلب الأمان. حدّث الصفحة وحاول مرة أخرى.',
      )
    if (/provider|unavailable|disabled|configuration/.test(error.code) || error.status >= 500 || error.status === 404)
      return L(
        'This service is not available yet. Your existing checks have not changed.',
        'هذه الخدمة غير متاحة بعد. لم تتغير نتائج التحقق الحالية.',
      )
    if (/recovery|cooldown/.test(error.code))
      return L(
        'Recovery could not continue. Check your saved code and any waiting period shown below.',
        'تعذر متابعة الاسترداد. تحقق من الرمز المحفوظ وفترة الانتظار الموضحة أدناه.',
      )
    if (/last|credential/.test(error.code))
      return L(
        'That passkey could not be changed. Keep at least one working passkey on your account.',
        'تعذر تغيير مفتاح المرور. احتفظ بمفتاح مرور صالح واحد على الأقل.',
      )
    if (/phone|code|verification/.test(error.code))
      return L(
        'The verification could not be completed. Check the details and try again.',
        'تعذر إكمال التحقق. راجع البيانات وحاول مرة أخرى.',
      )
  }
  return L('We couldn’t complete that request. Please try again.', 'تعذر إكمال هذا الطلب. يرجى المحاولة مرة أخرى.')
}
function EvidenceCard({
  number,
  icon,
  title,
  description,
  evidence,
  children,
  L,
}: {
  number: string
  icon: ReactNode
  title: string
  description: string
  evidence: IdentityEvidence
  children?: ReactNode
  L: L
}) {
  return (
    <section className="ia-card ia-check">
      <div className="ia-card-heading">
        <span className="ia-step-number">{number}</span>
        <div className="ia-card-title">
          <div className="ia-card-titleline">
            {icon}
            <h2>{title}</h2>
          </div>
          <p>{description}</p>
        </div>
        <span className={'ia-status ia-status--' + evidence.status}>
          {evidence.status === 'verified' && <Check size={12} />}
          {statusText(evidence, L)}
        </span>
      </div>
      {children && (
        <div className="ia-check-body">
          {children}
          {(evidence.provider || evidence.detail || evidence.verifiedAt) && (
            <div className="ia-evidence-detail">
              {evidence.provider && <strong>{evidence.provider}</strong>}
              {evidence.detail && <p>{evidence.detail}</p>}
              {evidence.verifiedAt && (
                <p>
                  {L('Confirmed:', 'تم التأكيد:')}{' '}
                  <time dateTime={evidence.verifiedAt}>{new Date(evidence.verifiedAt).toLocaleString()}</time>
                </p>
              )}
              {evidence.expiresAt && (
                <p>
                  {L('Valid until:', 'صالح حتى:')}{' '}
                  <time dateTime={evidence.expiresAt}>{new Date(evidence.expiresAt).toLocaleString()}</time>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/** Isolated security account: this screen deliberately never imports the demo world store. */
export function IdentityCenter() {
  const { lang, isRtl } = useLang(),
    toggleLanguage = useI18n((s) => s.toggle)
  const theme = useTheme((s) => s.theme),
    toggleTheme = useTheme((s) => s.toggle)
  const L: L = (en, ar) => (isRtl ? ar : en)
  const [status, setStatus] = useState<IdentityStatus | null>(null)
  const [loading, setLoading] = useState(true),
    [unavailable, setUnavailable] = useState(false)
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [tab, setTab] = useState<Tab>('verification'),
    [displayName, setDisplayName] = useState('')
  const [phone, setPhone] = useState(''),
    [phoneConsent, setPhoneConsent] = useState(false),
    [code, setCode] = useState(''),
    [codeSent, setCodeSent] = useState(false)
  const [proofConsent, setProofConsent] = useState(false),
    [recoveryCode, setRecoveryCode] = useState(''),
    [showRecovery, setShowRecovery] = useState(false)
  const [codes, setCodes] = useState<string[]>([]),
    [removeKey, setRemoveKey] = useState<string | null>(null),
    [forgetEvidence, setForgetEvidence] = useState(false)
  const mounted = useRef(true),
    inFlight = useRef(false),
    lastIdentity = useRef<string | undefined>(undefined)
  const session = status?.session,
    csrf = session?.csrfToken,
    authenticated = session?.mode === 'full'
  const recoveryWaiting =
    session?.mode === 'recovery' &&
    (!session.recoveryAvailableAt || Date.parse(session.recoveryAvailableAt) > Date.now())
  const available = !!status && !unavailable
  const passkeyReady = typeof window !== 'undefined' && window.isSecureContext && 'PublicKeyCredential' in window
  const formatTime = (value: string) =>
    new Intl.DateTimeFormat(isRtl ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    )
  useEffect(() => {
    const previousTitle = document.title
    document.documentElement.lang = lang
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr'
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.title = L('Identity assurance · IDGate', 'ضمان الهوية · IDGate')
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#10251f' : '#eef5f1')
    return () => {
      document.title = previousTitle
    }
  }, [lang, isRtl, theme])
  const clearSecrets = () => {
    setCodes([])
    setCode('')
    setPhone('')
    setRecoveryCode('')
    setCodeSent(false)
    setProofConsent(false)
    setPhoneConsent(false)
    setForgetEvidence(false)
    setRemoveKey(null)
    setShowRecovery(false)
  }
  const refresh = async () => {
    const next = await identityStatus()
    if (mounted.current) {
      const identity = next.session ? next.session.subjectId + ':' + next.session.mode : ''
      if (lastIdentity.current !== undefined && lastIdentity.current !== identity) clearSecrets()
      lastIdentity.current = identity
      setStatus(next)
      setUnavailable(false)
    }
    return next
  }
  useEffect(() => {
    mounted.current = true
    refresh()
      .catch(() => {
        if (mounted.current) setUnavailable(true)
      })
      .finally(() => {
        if (mounted.current) setLoading(false)
      })
    const resume = () => {
      if (document.visibilityState === 'visible' && !inFlight.current) void refresh().catch(() => undefined)
    }
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      mounted.current = false
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  const run = async (name: string, fn: () => Promise<unknown>, success?: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(name)
    setError('')
    setNotice('')
    try {
      await fn()
      if (mounted.current) {
        await refresh()
        if (success) setNotice(success)
      }
    } catch (cause) {
      if (mounted.current) {
        setError(friendlyError(cause, L))
        if (cause instanceof IdentityRequestError && cause.status === 401) {
          setStatus(null)
          lastIdentity.current = ''
          clearSecrets()
        }
      }
    } finally {
      inFlight.current = false
      if (mounted.current) setBusy(null)
    }
  }
  const passkey = (kind: 'register' | 'login' | 'stepup' | 'credential') =>
    run(
      kind,
      () => identityPasskey(kind, csrf, displayName.trim(), L('My passkey', 'مفتاح مروري')),
      kind === 'stepup'
        ? L('Passkey confirmed for this security action.', 'تم تأكيد مفتاح المرور لإجراء الأمان هذا.')
        : undefined,
    )
  const submitRegister = (event: FormEvent) => {
    event.preventDefault()
    if (displayName.trim()) void passkey('register')
  }
  const sendPhone = (event: FormEvent) => {
    event.preventDefault()
    void run(
      'phone-send',
      async () => {
        await identityRequest(
          'phone-start',
          { phone: phone.trim(), consent: phoneConsent, consentVersion: 'identity-pilot-v1' },
          csrf,
        )
        setCodeSent(true)
        setCode('')
      },
      L('Code requested. Check your phone.', 'تم طلب الرمز. تحقق من هاتفك.'),
    )
  }
  const checkPhone = (event: FormEvent) => {
    event.preventDefault()
    void run(
      'phone-check',
      async () => {
        await identityRequest('phone-check', { code: code.trim() }, csrf)
        setCode('')
      },
      L('Phone check completed.', 'اكتمل التحقق من الهاتف.'),
    )
  }
  const startProof = () =>
    void run('proof-start', async () => {
      const result = await identityRequest<{ url: string }>(
        'proof-start',
        { consent: proofConsent, consentVersion: 'identity-pilot-v1' },
        csrf,
      )
      const url = trustedIdentityRedirect(result.url)
      if (!url) throw new IdentityRequestError('provider-url-invalid', 503)
      window.location.assign(url)
    })
  const recover = (event: FormEvent) => {
    event.preventDefault()
    void run('recovery-start', async () => {
      await identityRequest('recovery-start', { code: recoveryCode.trim() })
      setRecoveryCode('')
      setShowRecovery(false)
    })
  }
  const makeCodes = () =>
    void run('recovery-create', async () => {
      const result = await identityRequest<{ codes: string[] }>('recovery-create', {}, csrf)
      setCodes(result.codes)
    })
  const downloadCodes = () => {
    const content = [
      'IDGate recovery codes',
      'Account: ' + (session?.subjectId ?? ''),
      'Keep these codes private. Each code can be used only once.',
      '',
      ...codes,
      '',
    ].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob),
      link = document.createElement('a')
    link.href = url
    link.download = 'idgate-recovery-codes.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice(
      L(
        'Recovery codes downloaded. Keep the file somewhere private.',
        'تم تنزيل رموز الاسترداد. احتفظ بالملف في مكان خاص.',
      ),
    )
  }
  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      setNotice(L('Recovery codes copied.', 'تم نسخ رموز الاسترداد.'))
    } catch {
      setError(L('Copy is unavailable. Use Download instead.', 'النسخ غير متاح. استخدم التنزيل بدلاً منه.'))
    }
  }
  const phoneEvidence = status?.evidence.phone ?? NOT_CONNECTED,
    proofEvidence = status?.evidence.proof ?? NOT_CONNECTED,
    organizationEvidence = status?.evidence.organization ?? NOT_CONNECTED
  const disabled = !!busy || loading
  const actionIcon = (name: string, fallback: ReactNode) =>
    busy === name ? <LoaderCircle size={17} className="ia-spin" /> : fallback
  const auditLabel = (event: string) => {
    if (event.startsWith('phone.consent.'))
      return L('Phone verification consent recorded', 'تم تسجيل الموافقة على التحقق من الهاتف')
    if (event.startsWith('proof.consent.'))
      return L('Identity verification consent recorded', 'تم تسجيل الموافقة على التحقق من الهوية')
    const labels: Record<string, string> = {
      registered: L('Security account created', 'تم إنشاء حساب الأمان'),
      'account-enrolled': L('Security account created', 'تم إنشاء حساب الأمان'),
      login: L('Signed in with a passkey', 'تم الدخول باستخدام مفتاح المرور'),
      'passkey-signin': L('Signed in with a passkey', 'تم الدخول باستخدام مفتاح المرور'),
      'passkey-stepup': L('Security action confirmed', 'تم تأكيد إجراء الأمان'),
      'passkey-added': L('Passkey added', 'تمت إضافة مفتاح مرور'),
      'passkey-removed': L('Passkey removed', 'تم حذف مفتاح مرور'),
      'recovery-codes-replaced': L('Recovery codes replaced', 'تم استبدال رموز الاسترداد'),
      'recovery-started-24h-wait': L(
        'Recovery started · 24-hour waiting period',
        'بدأ الاسترداد · فترة انتظار ٢٤ ساعة',
      ),
      'pending-recovery-cancelled': L('Pending recovery cancelled', 'تم إلغاء الاسترداد المعلق'),
      'account-recovered-reverification-required': L(
        'Account recovered · verification required again',
        'تم استرداد الحساب · التحقق مطلوب مجدداً',
      ),
      'signed-out': L('Session signed out', 'تم تسجيل الخروج من الجلسة'),
      'all-sessions-ended': L('All sessions signed out', 'تم إنهاء كل الجلسات'),
      'phone.code_sent': L('Verification SMS requested', 'تم طلب رسالة التحقق'),
      'phone.verified': L('Phone verified', 'تم التحقق من الهاتف'),
      'proof.started': L('Identity verification started', 'بدأ التحقق من الهوية'),
      'proof.pending': L('Identity check in progress', 'فحص الهوية قيد التنفيذ'),
      'proof.verified': L('Identity check confirmed', 'تم تأكيد فحص الهوية'),
      'proof.failed': L('Identity check needs another attempt', 'يحتاج فحص الهوية إلى محاولة أخرى'),
      'proof.expired': L('Identity check expired', 'انتهت صلاحية فحص الهوية'),
      'proof.review_required': L('Identity review required', 'مراجعة الهوية مطلوبة'),
      'evidence.forgotten': L('Verification references removed', 'تم حذف مراجع التحقق'),
    }
    return labels[event] ?? L('Security event recorded', 'تم تسجيل حدث أمان')
  }

  return (
    <div className="ia-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ia-topbar">
        <a className="ia-brand-link" href="#/" aria-label={L('Return to IDGate Classic', 'العودة إلى IDGate Classic')}>
          <Brand />
        </a>
        <div className="ia-topbar-actions">
          <span className="ia-pilot-label">{L('Verification pilot', 'تجربة التحقق')}</span>
          <button
            className="ia-icon-button"
            onClick={toggleLanguage}
            aria-label={L('Switch to Arabic', 'التبديل إلى الإنجليزية')}
          >
            <Globe2 size={18} />
            <span>{isRtl ? 'EN' : 'ع'}</span>
          </button>
          <button
            className="ia-icon-button ia-theme-button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark'
                ? L('Use light theme', 'استخدم المظهر الفاتح')
                : L('Use dark theme', 'استخدم المظهر الداكن')
            }
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>
      <main className="ia-main">
        <div className="ia-breadcrumb">
          <a href="#/settings">
            <ArrowLeft size={14} className={isRtl ? 'ia-flip' : ''} />
            {L('Back to Classic', 'العودة إلى Classic')}
          </a>
          <span>{L('Identity & access', 'الهوية والوصول')}</span>
        </div>
        <section className="ia-hero">
          <div className="ia-hero-copy">
            <p className="ia-eyebrow">{L('IDENTITY ASSURANCE · PILOT', 'ضمان الهوية · تجريبي')}</p>
            <h1>
              {L('Confidence starts', 'الثقة تبدأ')}
              <br />
              <span>{L('with evidence.', 'بالدليل.')}</span>
            </h1>
            <p>
              {L(
                'Secure your sign-in. Verify the person. Confirm the authority to act. Each check has its own evidence.',
                'أمّن تسجيل الدخول. تحقق من الشخص. وأكد صلاحية التمثيل. لكل خطوة دليلها المستقل.',
              )}
            </p>
          </div>
          <aside className="ia-identity-summary">
            <div className="ia-summary-icon">
              <Fingerprint size={29} />
            </div>
            <div>
              <p className="ia-eyebrow">
                {session ? L('YOUR SECURITY ACCOUNT', 'حساب الأمان الخاص بك') : L('A STRONGER FOUNDATION', 'أساس أقوى')}
              </p>
              <strong>{session ? session.displayName : L('One person. Every role.', 'شخص واحد. كل الأدوار.')}</strong>
              <p>
                {session
                  ? L(
                      'Display name is self-declared. Identity checks are separate.',
                      'اسم العرض يحدده المستخدم. التحقق من الهوية منفصل.',
                    )
                  : L(
                      'Separate from Classic demo accounts. No demo verification is carried across.',
                      'منفصل عن حسابات Classic التجريبية. لا يتم نقل أي تحقق تجريبي.',
                    )}
              </p>
            </div>
            {session && (
              <span className={'ia-status ' + (authenticated ? 'ia-status--verified' : 'ia-status--pending')}>
                {authenticated ? L('Passkey session', 'جلسة بمفتاح مرور') : L('Recovery session', 'جلسة استرداد')}
              </span>
            )}
          </aside>
        </section>
        <div className="ia-evidence-strip" aria-label={L('Verification overview', 'ملخص التحقق')}>
          {[
            {
              icon: <Fingerprint size={19} />,
              label: L('Sign-in', 'تسجيل الدخول'),
              value: authenticated ? L('Passkey secured', 'مؤمّن بمفتاح مرور') : L('Start here', 'ابدأ هنا'),
              done: authenticated,
            },
            {
              icon: <Smartphone size={19} />,
              label: L('Phone', 'الهاتف'),
              value: statusText(phoneEvidence, L),
              done: phoneEvidence.status === 'verified',
            },
            {
              icon: <ScanFace size={19} />,
              label: L('Identity', 'الهوية'),
              value: statusText(proofEvidence, L),
              done: proofEvidence.status === 'verified',
            },
            {
              icon: <Building2 size={19} />,
              label: L('Authority', 'الصلاحية'),
              value: statusText(organizationEvidence, L),
              done: organizationEvidence.status === 'verified',
            },
          ].map((item) => (
            <div className="ia-evidence-cell" key={item.label}>
              <span className={'ia-evidence-icon ' + (item.done ? 'ia-evidence-icon--done' : '')}>{item.icon}</span>
              <div>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            </div>
          ))}
        </div>
        <div className="ia-feedback" aria-live="polite">
          {error && (
            <p role="alert" className="ia-alert ia-alert--error">
              {error}
            </p>
          )}
          {notice && <p className="ia-alert ia-alert--success">{notice}</p>}
          {loading && (
            <p className="ia-alert">
              <LoaderCircle size={17} className="ia-spin" />
              {L('Checking available services…', 'جارٍ التحقق من الخدمات المتاحة…')}
            </p>
          )}
          {unavailable && (
            <div className="ia-alert ia-alert--unavailable">
              <div>
                <strong>{L('Verification service is not connected', 'خدمة التحقق غير متصلة')}</strong>
                <p>
                  {L(
                    'You can review the verification plan below. No checks will be marked complete until a live service confirms them.',
                    'يمكنك مراجعة خطة التحقق أدناه. لن تكتمل أي خطوة إلا بعد تأكيدها من الخدمة الفعلية.',
                  )}
                </p>
              </div>
              <button
                className="ia-button ia-button--small"
                onClick={() => void run('refresh', refresh)}
                disabled={disabled}
              >
                <RefreshCw size={14} />
                {L('Retry', 'إعادة المحاولة')}
              </button>
            </div>
          )}
        </div>
        <nav className="ia-tabs" aria-label={L('Identity sections', 'أقسام الهوية')}>
          {(['verification', 'security', 'activity'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-current={tab === value ? 'page' : undefined}
              onClick={() => setTab(value)}
            >
              {value === 'verification'
                ? L('Verification', 'التحقق')
                : value === 'security'
                  ? L('Security', 'الأمان')
                  : L('Activity', 'النشاط')}
            </button>
          ))}
        </nav>
        <div className="ia-content-grid">
          <div className="ia-content">
            {tab === 'verification' && (
              <>
                <EvidenceCard
                  number="01"
                  icon={<Fingerprint size={20} />}
                  title={L('Protect your sign-in', 'احمِ تسجيل الدخول')}
                  description={L(
                    'Create a passkey, then add independent evidence.',
                    'أنشئ مفتاح مرور ثم أضف أدلة مستقلة.',
                  )}
                  evidence={{ status: authenticated ? 'verified' : available ? 'not_started' : 'not_connected' }}
                  L={L}
                >
                  {session ? (
                    <>
                      <p>
                        {authenticated
                          ? L(
                              'Your passkey protects access to this security account. It does not prove your legal identity or an organization role.',
                              'يحمي مفتاح المرور الوصول إلى حساب الأمان. ولا يثبت هويتك القانونية أو دورك في مؤسسة.',
                            )
                          : L(
                              'Recovery is restricted. You can add a replacement passkey only after the waiting period.',
                              'الاسترداد محدود. يمكنك إضافة مفتاح مرور بديل بعد انتهاء فترة الانتظار فقط.',
                            )}
                      </p>
                      {session.mode === 'recovery' && (
                        <>
                          <p className="ia-detail">
                            {L('Recovery available after:', 'الاسترداد متاح بعد:')}{' '}
                            {session.recoveryAvailableAt
                              ? formatTime(session.recoveryAvailableAt)
                              : L('the server confirms the waiting period', 'تأكيد الخادم لفترة الانتظار')}
                          </p>
                          <button
                            className="ia-button ia-button--primary"
                            disabled={disabled || recoveryWaiting}
                            onClick={() => void passkey('credential')}
                          >
                            {actionIcon('credential', <KeyRound size={17} />)}
                            {L('Add replacement passkey', 'أضف مفتاح مرور بديل')}
                          </button>
                        </>
                      )}
                      {authenticated && (
                        <button className="ia-button ia-button--link" onClick={() => setTab('security')}>
                          {L('Manage your security', 'إدارة الأمان')}
                          <ChevronRight size={16} />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        {L(
                          'Use your device’s face, fingerprint or screen-lock prompt. IDGate receives a signed response—not your biometric image.',
                          'استخدم بصمة الوجه أو الإصبع أو قفل الشاشة على جهازك. يتلقى IDGate استجابة موقعة دون صورة بياناتك الحيوية.',
                        )}
                      </p>
                      {!passkeyReady && (
                        <p className="ia-inline-note">
                          {L(
                            'Open this HTTPS link in a current Safari or Chrome browser to use passkeys.',
                            'افتح رابط HTTPS في أحدث إصدار من Safari أو Chrome لاستخدام مفاتيح المرور.',
                          )}
                        </p>
                      )}
                      <form onSubmit={submitRegister} className="ia-register-form">
                        <label className="ia-field">
                          <span>{L('Display name', 'اسم العرض')}</span>
                          <input
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            maxLength={80}
                            autoComplete="nickname"
                            placeholder={L('How should we address you?', 'كيف نخاطبك؟')}
                            required
                          />
                          <small>
                            {L(
                              'A label for this account; it is not identity evidence.',
                              'اسم لهذا الحساب وليس دليلاً على الهوية.',
                            )}
                          </small>
                        </label>
                        <button
                          className="ia-button ia-button--primary"
                          type="submit"
                          disabled={disabled || !available || !passkeyReady || !displayName.trim()}
                        >
                          {actionIcon('register', <Fingerprint size={18} />)}
                          {L('Create with a passkey', 'إنشاء بمفتاح مرور')}
                          <ArrowRight size={16} />
                        </button>
                      </form>
                      <div className="ia-signin-row">
                        <button
                          className="ia-button ia-button--outline"
                          onClick={() => void passkey('login')}
                          disabled={disabled || !available || !passkeyReady}
                        >
                          {actionIcon('login', <KeyRound size={16} />)}
                          {L('Sign in with a passkey', 'الدخول بمفتاح مرور')}
                        </button>
                        <button
                          className="ia-button ia-button--link"
                          onClick={() => setShowRecovery(!showRecovery)}
                          aria-expanded={showRecovery}
                        >
                          {L('Lost access?', 'فقدت الوصول؟')}
                        </button>
                      </div>
                      {showRecovery && (
                        <form className="ia-recovery-form" onSubmit={recover}>
                          <label className="ia-field">
                            <span>{L('Recovery code', 'رمز الاسترداد')}</span>
                            <input
                              value={recoveryCode}
                              onChange={(e) => setRecoveryCode(e.target.value)}
                              type="password"
                              autoComplete="off"
                              spellCheck={false}
                              dir="ltr"
                              maxLength={100}
                              required
                            />
                          </label>
                          <p className="ia-detail">
                            {L(
                              'A saved code starts a restricted recovery session with a waiting period. It does not verify your identity.',
                              'يبدأ الرمز المحفوظ جلسة استرداد محدودة بفترة انتظار ولا يثبت هويتك.',
                            )}
                          </p>
                          <button
                            className="ia-button ia-button--outline"
                            disabled={disabled || !available || !recoveryCode.trim()}
                            type="submit"
                          >
                            {actionIcon('recovery-start', <LockKeyhole size={16} />)}
                            {L('Start recovery', 'بدء الاسترداد')}
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </EvidenceCard>
                <EvidenceCard
                  number="02"
                  icon={<Smartphone size={20} />}
                  title={L('Verify your phone', 'تحقق من هاتفك')}
                  description={L(
                    'Confirm access to your number—not your legal identity.',
                    'أكد الوصول إلى رقمك وليس هويتك القانونية.',
                  )}
                  evidence={phoneEvidence}
                  L={L}
                >
                  {!status?.capabilities.phone ? (
                    <p className="ia-service-note">
                      {L(
                        'SMS verification is awaiting a configured provider. There are no demo codes or automatic approvals.',
                        'التحقق عبر الرسائل ينتظر إعداد مزود الخدمة. لا توجد رموز تجريبية أو موافقات تلقائية.',
                      )}
                    </p>
                  ) : !authenticated ? (
                    <p>
                      {L(
                        'Sign in with your passkey before verifying a phone number.',
                        'سجّل الدخول بمفتاح المرور قبل التحقق من رقم الهاتف.',
                      )}
                    </p>
                  ) : (
                    <>
                      <form onSubmit={sendPhone} className="ia-form-stack">
                        <label className="ia-field">
                          <span>{L('Mobile number', 'رقم الهاتف المحمول')}</span>
                          <input
                            type="tel"
                            autoComplete="tel"
                            inputMode="tel"
                            dir="ltr"
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value)
                              setCodeSent(false)
                              setCode('')
                            }}
                            placeholder="+20 1…"
                            maxLength={20}
                            required
                          />
                        </label>
                        <label className="ia-consent">
                          <input
                            type="checkbox"
                            checked={phoneConsent}
                            onChange={(e) => setPhoneConsent(e.target.checked)}
                          />
                          <span>
                            {L(
                              'I agree to receive a verification SMS and share this number with Twilio Verify.',
                              'أوافق على تلقي رسالة تحقق ومشاركة هذا الرقم مع Twilio Verify.',
                            )}
                          </span>
                        </label>
                        <button
                          className="ia-button ia-button--outline"
                          type="submit"
                          disabled={disabled || !phoneConsent || !phone.trim()}
                        >
                          {actionIcon('phone-send', <Smartphone size={16} />)}
                          {codeSent
                            ? L('Resend code', 'إعادة إرسال الرمز')
                            : L('Send verification code', 'إرسال رمز التحقق')}
                        </button>
                      </form>
                      {codeSent && (
                        <form onSubmit={checkPhone} className="ia-code-form">
                          <label className="ia-field">
                            <span>{L('SMS code', 'رمز الرسالة')}</span>
                            <input
                              value={code}
                              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              dir="ltr"
                              pattern="[0-9]{4,8}"
                              required
                            />
                          </label>
                          <button
                            className="ia-button ia-button--primary"
                            disabled={disabled || code.length < 4}
                            type="submit"
                          >
                            {actionIcon('phone-check', <Check size={16} />)}
                            {L('Confirm code', 'تأكيد الرمز')}
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </EvidenceCard>
                <EvidenceCard
                  number="03"
                  icon={<ScanFace size={20} />}
                  title={L('Verify your identity', 'تحقق من هويتك')}
                  description={L(
                    'Document validation and a live face match, performed by a specialist provider.',
                    'التحقق من الوثيقة ومطابقة الوجه الحي بواسطة مزود متخصص.',
                  )}
                  evidence={proofEvidence}
                  L={L}
                >
                  <p>
                    {L(
                      'A selfie alone is not identity proof. This check needs a valid identity document, liveness checks and a verified result returned by the provider.',
                      'صورة الوجه وحدها لا تثبت الهوية. تتطلب هذه الخطوة وثيقة هوية صالحة وفحص الحيوية ونتيجة تحقق مؤكدة من المزود.',
                    )}
                  </p>
                  {!status?.capabilities.proof ? (
                    <p className="ia-service-note">
                      {L(
                        'Document and liveness verification is not connected yet. Do not upload identity documents or selfies to Classic.',
                        'خدمة التحقق من الوثائق والحيوية غير متصلة بعد. لا ترفع وثائق هوية أو صور وجه إلى Classic.',
                      )}
                    </p>
                  ) : !authenticated ? (
                    <p className="ia-service-note">
                      {L('Sign in with a passkey to continue.', 'سجّل الدخول بمفتاح المرور للمتابعة.')}
                    </p>
                  ) : (
                    <>
                      <div className="ia-privacy-box">
                        <strong>{L('Before you continue', 'قبل المتابعة')}</strong>
                        <p>
                          {L(
                            'You will leave IDGate for Veriff’s secure verification page. Capture happens there; IDGate stores the check reference and result, not your document images or face template.',
                            'ستنتقل من IDGate إلى صفحة التحقق الآمنة لدى Veriff. يتم الالتقاط هناك؛ يحتفظ IDGate بمرجع الفحص والنتيجة وليس صور الوثائق أو قالب الوجه.',
                          )}
                        </p>
                        <a href="https://www.veriff.com/privacy-notice" target="_blank" rel="noreferrer">
                          {L('Read the provider’s privacy notice', 'اقرأ إشعار خصوصية المزود')}
                          <ArrowRight size={13} />
                        </a>
                      </div>
                      <label className="ia-consent">
                        <input
                          type="checkbox"
                          checked={proofConsent}
                          onChange={(e) => setProofConsent(e.target.checked)}
                        />
                        <span>
                          {L(
                            'I consent to document and biometric verification with Veriff to prove my identity. I have read its privacy notice, including retention of my data.',
                            'أوافق على التحقق من الوثائق والبيانات الحيوية لدى Veriff لإثبات هويتي. قرأت إشعار الخصوصية بما في ذلك الاحتفاظ ببياناتي.',
                          )}
                        </span>
                      </label>
                      <p className="ia-detail">
                        {L(
                          'Verify your phone first. Provider records follow Veriff’s retention policy; deletion requests require coordination with the service operator.',
                          'تحقق من هاتفك أولاً. تتبع سجلات المزود سياسة احتفاظ Veriff؛ وتتطلب طلبات الحذف التنسيق مع مشغل الخدمة.',
                        )}
                      </p>
                      <div className="ia-inline-actions">
                        <button
                          className="ia-button ia-button--primary"
                          disabled={disabled || !proofConsent || phoneEvidence.status !== 'verified'}
                          onClick={startProof}
                        >
                          {actionIcon('proof-start', <ScanFace size={17} />)}
                          {L('Continue to verification', 'المتابعة إلى التحقق')}
                          <ArrowRight size={16} />
                        </button>
                        <button
                          className="ia-button ia-button--outline"
                          disabled={disabled}
                          onClick={() => void run('proof-refresh', () => identityRequest('proof-refresh', {}, csrf))}
                        >
                          {actionIcon('proof-refresh', <RefreshCw size={15} />)}
                          {L('Check result', 'التحقق من النتيجة')}
                        </button>
                      </div>
                    </>
                  )}
                  <details className="ia-disclosure">
                    <summary>{L('Can’t use facial verification?', 'لا يمكنك استخدام التحقق بالوجه؟')}</summary>
                    <p>
                      {L(
                        'An assisted verification route must be arranged with the provider before launch. This pilot cannot approve a manual exception or collect alternative documents here.',
                        'يجب ترتيب مسار تحقق بمساعدة المزود قبل الإطلاق. لا يمكن لهذه التجربة الموافقة على استثناء يدوي أو جمع وثائق بديلة هنا.',
                      )}
                    </p>
                  </details>
                </EvidenceCard>
                <EvidenceCard
                  number="04"
                  icon={<Building2 size={20} />}
                  title={L('Confirm your authority', 'أكد صلاحية التمثيل')}
                  description={L(
                    'A verified person and an authorized role are different things.',
                    'الشخص الذي تم التحقق منه والدور المصرح به أمران مختلفان.',
                  )}
                  evidence={organizationEvidence}
                  L={L}
                >
                  <p>
                    {L(
                      'Organization registration, administrator approval, role scope, delegation and expiry need independent checks. A virtual-account address or entity class cannot grant this assurance.',
                      'يحتاج تسجيل المؤسسة وموافقة المسؤول ونطاق الدور والتفويض والصلاحية إلى فحوص مستقلة. عنوان الحساب الافتراضي أو فئة الكيان لا يمنحان هذا الضمان.',
                    )}
                  </p>
                  <p className="ia-service-note">
                    {L(
                      'Organization authority verification is not connected in this pilot. Classic roles remain demonstration records.',
                      'التحقق من صلاحية المؤسسة غير متصل في هذه التجربة. تظل أدوار Classic سجلات تجريبية.',
                    )}
                  </p>
                </EvidenceCard>
              </>
            )}
            {tab === 'security' && (
              <>
                <section className="ia-card ia-security-card">
                  <div className="ia-section-heading">
                    <div>
                      <p className="ia-eyebrow">{L('ACCESS & RECOVERY', 'الوصول والاسترداد')}</p>
                      <h2>{L('Keep control of your account', 'تحكم في حسابك')}</h2>
                    </div>
                    <LockKeyhole size={24} />
                  </div>
                  {!session ? (
                    <p>
                      {L(
                        'Create a security account or sign in to manage passkeys and recovery.',
                        'أنشئ حساب أمان أو سجّل الدخول لإدارة مفاتيح المرور والاسترداد.',
                      )}
                    </p>
                  ) : (
                    <>
                      <div className="ia-session-row">
                        <div>
                          <strong>
                            {authenticated
                              ? L('Signed in with a passkey', 'تم الدخول بمفتاح مرور')
                              : L('Restricted recovery session', 'جلسة استرداد محدودة')}
                          </strong>
                          <p>
                            {L('Session expires', 'تنتهي الجلسة')} {formatTime(session.expiresAt)}
                          </p>
                        </div>
                        <span
                          className={'ia-status ' + (session.recentAuth ? 'ia-status--verified' : 'ia-status--pending')}
                        >
                          {session.recentAuth
                            ? L('Recently confirmed', 'تم التأكيد مؤخراً')
                            : L('Confirmation needed', 'التأكيد مطلوب')}
                        </span>
                      </div>
                      {authenticated && (
                        <button
                          className="ia-button ia-button--outline"
                          disabled={disabled}
                          onClick={() => void passkey('stepup')}
                        >
                          {actionIcon('stepup', <Fingerprint size={17} />)}
                          {L('Confirm it’s me', 'أكد أنني صاحب الحساب')}
                        </button>
                      )}
                      <p className="ia-detail">
                        {L(
                          'Sensitive changes require a recent passkey check. Sessions expire after inactivity and have a maximum lifetime.',
                          'تتطلب التغييرات الحساسة تأكيداً حديثاً بمفتاح المرور. تنتهي الجلسات بعد الخمول ولها حد أقصى للعمر.',
                        )}
                      </p>
                    </>
                  )}
                </section>
                {session && (
                  <>
                    <section className="ia-card ia-security-card">
                      <div className="ia-section-heading">
                        <h2>{L('Your passkeys', 'مفاتيح المرور')}</h2>
                        <span className="ia-count">{status?.credentials.length ?? 0}</span>
                      </div>
                      <p>
                        {L(
                          'Add a second passkey before removing one. Synced passkeys may be available on more than one of your devices.',
                          'أضف مفتاح مرور ثانياً قبل حذف أحدها. قد تتوفر المفاتيح المتزامنة على أكثر من جهاز لديك.',
                        )}
                      </p>
                      <ul className="ia-key-list">
                        {status?.credentials.map((credential) => (
                          <li key={credential.id}>
                            <div className="ia-key-icon">
                              <KeyRound size={19} />
                            </div>
                            <div className="ia-key-info">
                              <strong>{credential.label}</strong>
                              <span>
                                {L('Added', 'أضيف')} {formatTime(credential.createdAt)}
                              </span>
                              <small>
                                {credential.backedUp
                                  ? L(
                                      'Authenticator reports backup enabled',
                                      'أبلغت وسيلة المصادقة عن تفعيل النسخ الاحتياطي',
                                    )
                                  : L(
                                      'Authenticator has not reported a backup',
                                      'لم تبلغ وسيلة المصادقة عن نسخة احتياطية',
                                    )}
                              </small>
                            </div>
                            {authenticated && (
                              <button
                                className="ia-icon-button ia-remove-key"
                                aria-label={L('Remove ' + credential.label, 'حذف ' + credential.label)}
                                disabled={disabled || (status?.credentials.length ?? 0) < 2}
                                onClick={() => setRemoveKey(credential.id)}
                              >
                                <Trash2 size={17} />
                              </button>
                            )}
                            {removeKey === credential.id && (
                              <div className="ia-remove-confirm">
                                <p>
                                  {L(
                                    'Remove this passkey from the account?',
                                    'هل تريد حذف مفتاح المرور هذا من الحساب؟',
                                  )}
                                </p>
                                <button
                                  className="ia-button ia-button--danger ia-button--small"
                                  disabled={disabled}
                                  onClick={() =>
                                    void run(
                                      'credential-delete',
                                      async () => {
                                        await identityRequest(
                                          'credential-delete',
                                          { credentialId: credential.id },
                                          csrf,
                                        )
                                        setRemoveKey(null)
                                      },
                                      L('Passkey removed.', 'تم حذف مفتاح المرور.'),
                                    )
                                  }
                                >
                                  {L('Remove passkey', 'حذف مفتاح المرور')}
                                </button>
                                <button
                                  className="ia-button ia-button--link ia-button--small"
                                  onClick={() => setRemoveKey(null)}
                                >
                                  {L('Cancel', 'إلغاء')}
                                </button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                      <button
                        className="ia-button ia-button--outline"
                        disabled={disabled || !passkeyReady || recoveryWaiting}
                        onClick={() => void passkey('credential')}
                      >
                        {actionIcon('credential', <Fingerprint size={17} />)}
                        {L('Add another passkey', 'أضف مفتاح مرور آخر')}
                      </button>
                    </section>
                    {authenticated && (
                      <section className="ia-card ia-security-card">
                        <div className="ia-section-heading">
                          <h2>{L('Recovery codes', 'رموز الاسترداد')}</h2>
                          <span className="ia-count">{status?.recovery.remaining ?? 0}</span>
                        </div>
                        <p>
                          {L(
                            'Save these privately, away from this device. Each code works once. Generating new codes replaces every previous code.',
                            'احفظ الرموز بشكل خاص بعيداً عن هذا الجهاز. يستخدم كل رمز مرة واحدة. إنشاء رموز جديدة يستبدل كل الرموز السابقة.',
                          )}
                        </p>
                        {codes.length ? (
                          <div className="ia-codes-panel">
                            <strong>
                              {L('Save these now—they are shown only once.', 'احفظها الآن؛ لن تظهر مرة أخرى.')}
                            </strong>
                            <ul dir="ltr">
                              {codes.map((code) => (
                                <li key={code}>
                                  <code>{code}</code>
                                </li>
                              ))}
                            </ul>
                            <div className="ia-inline-actions">
                              <button
                                className="ia-button ia-button--outline ia-button--small"
                                onClick={() => void copyCodes()}
                              >
                                <Copy size={15} />
                                {L('Copy', 'نسخ')}
                              </button>
                              <button className="ia-button ia-button--outline ia-button--small" onClick={downloadCodes}>
                                <Download size={15} />
                                {L('Download', 'تنزيل')}
                              </button>
                              <button
                                className="ia-button ia-button--link ia-button--small"
                                onClick={() => setCodes([])}
                              >
                                {L('I saved them · Hide', 'حفظتها · إخفاء')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button className="ia-button ia-button--outline" disabled={disabled} onClick={makeCodes}>
                            {actionIcon('recovery-create', <KeyRound size={17} />)}
                            {(status?.recovery.remaining ?? 0) > 0
                              ? L('Replace recovery codes', 'استبدال رموز الاسترداد')
                              : L('Generate recovery codes', 'إنشاء رموز الاسترداد')}
                          </button>
                        )}
                        <p className="ia-detail">
                          {L(
                            'Recovery never substitutes for identity proofing. Keep a second passkey for a faster, safer return.',
                            'الاسترداد لا يحل محل إثبات الهوية. احتفظ بمفتاح مرور ثانٍ لعودة أسرع وأكثر أماناً.',
                          )}
                        </p>
                        <button
                          className="ia-button ia-button--link"
                          disabled={disabled}
                          onClick={() =>
                            void run(
                              'recovery-cancel',
                              () => identityRequest('recovery-cancel', {}, csrf),
                              L('Any pending recovery has been cancelled.', 'تم إلغاء أي استرداد معلق.'),
                            )
                          }
                        >
                          {L('Cancel a pending recovery', 'إلغاء استرداد معلق')}
                        </button>
                      </section>
                    )}
                    {authenticated && (
                      <section className="ia-card ia-security-card">
                        <div className="ia-section-heading">
                          <h2>{L('Verification privacy', 'خصوصية التحقق')}</h2>
                          <ShieldCheck size={21} />
                        </div>
                        <p>
                          {L(
                            'Remove the verification references held by IDGate. Your passkeys stay intact. Documents and biometric records held by providers follow their separate retention policies; contact the service operator to request erasure there.',
                            'احذف مراجع التحقق لدى IDGate مع الاحتفاظ بمفاتيح المرور. تتبع وثائق وبيانات المزودين سياسات الاحتفاظ الخاصة بهم؛ تواصل مع مشغل الخدمة لطلب حذفها هناك.',
                          )}
                        </p>
                        {forgetEvidence ? (
                          <div className="ia-remove-confirm">
                            <p>
                              {L(
                                'Clear your phone and identity verification records? You will need to verify again.',
                                'هل تريد مسح سجلات التحقق من الهاتف والهوية؟ ستحتاج إلى التحقق مرة أخرى.',
                              )}
                            </p>
                            <button
                              className="ia-button ia-button--danger"
                              disabled={disabled}
                              onClick={() =>
                                void run(
                                  'evidence-forget',
                                  async () => {
                                    await identityRequest('evidence-forget', { confirm: true }, csrf)
                                    setForgetEvidence(false)
                                    setPhone('')
                                    setCode('')
                                    setCodeSent(false)
                                  },
                                  L(
                                    'IDGate verification references removed. Provider-held records require a separate erasure request.',
                                    'تم حذف مراجع التحقق لدى IDGate. تتطلب سجلات المزود طلب حذف منفصلاً.',
                                  ),
                                )
                              }
                            >
                              {L('Confirm removal', 'تأكيد الحذف')}
                            </button>
                            <button className="ia-button ia-button--link" onClick={() => setForgetEvidence(false)}>
                              {L('Cancel', 'إلغاء')}
                            </button>
                          </div>
                        ) : (
                          <button
                            className="ia-button ia-button--outline"
                            disabled={disabled}
                            onClick={() => setForgetEvidence(true)}
                          >
                            {L('Remove verification references', 'حذف مراجع التحقق')}
                          </button>
                        )}
                      </section>
                    )}
                    <section className="ia-card ia-security-card">
                      <div className="ia-section-heading">
                        <h2>{L('End sessions', 'إنهاء الجلسات')}</h2>
                        <LogOut size={21} />
                      </div>
                      <p>
                        {L(
                          'Sign out here, or revoke all sessions if you think someone else has access.',
                          'سجّل الخروج هنا أو ألغِ جميع الجلسات إذا كنت تعتقد أن شخصاً آخر لديه وصول.',
                        )}
                      </p>
                      <div className="ia-inline-actions">
                        <button
                          className="ia-button ia-button--outline"
                          disabled={disabled}
                          onClick={() =>
                            void run('logout', async () => {
                              await identityRequest('logout', {}, csrf)
                              clearSecrets()
                            })
                          }
                        >
                          {actionIcon('logout', <LogOut size={16} />)}
                          {L('Sign out', 'تسجيل الخروج')}
                        </button>
                        {authenticated && (
                          <button
                            className="ia-button ia-button--danger"
                            disabled={disabled}
                            onClick={() =>
                              void run('logout-all', async () => {
                                await identityRequest('logout-all', {}, csrf)
                                clearSecrets()
                              })
                            }
                          >
                            {L('Sign out everywhere', 'الخروج من كل الجلسات')}
                          </button>
                        )}
                      </div>
                    </section>
                  </>
                )}
              </>
            )}
            {tab === 'activity' && (
              <section className="ia-card ia-security-card">
                <div className="ia-section-heading">
                  <div>
                    <p className="ia-eyebrow">{L('SECURITY RECORD', 'سجل الأمان')}</p>
                    <h2>{L('Recent activity', 'النشاط الأخير')}</h2>
                  </div>
                  <button
                    className="ia-icon-button"
                    aria-label={L('Refresh activity', 'تحديث النشاط')}
                    disabled={disabled}
                    onClick={() => void run('refresh', refresh)}
                  >
                    <RefreshCw size={17} className={busy === 'refresh' ? 'ia-spin' : ''} />
                  </button>
                </div>
                <p>
                  {L(
                    'Events are recorded by the server. Verification results and sign-in security remain distinct.',
                    'يسجل الخادم الأحداث. تظل نتائج التحقق وأمان تسجيل الدخول منفصلة.',
                  )}
                </p>
                {!session ? (
                  <div className="ia-empty">
                    <LockKeyhole size={26} />
                    <p>{L('Sign in to view your security activity.', 'سجّل الدخول لعرض نشاط الأمان.')}</p>
                  </div>
                ) : !status?.audit.length ? (
                  <div className="ia-empty">
                    <ShieldCheck size={26} />
                    <p>{L('No activity to show yet.', 'لا يوجد نشاط لعرضه بعد.')}</p>
                  </div>
                ) : (
                  <ol className="ia-audit-list">
                    {status.audit.map((event, i) => (
                      <li key={event.at + ':' + event.event + ':' + i}>
                        <span className="ia-audit-dot" />
                        <div>
                          <strong>{auditLabel(event.event)}</strong>
                          <time dateTime={event.at}>{formatTime(event.at)}</time>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
          </div>
          <aside className="ia-side-notes">
            <section className="ia-trust-note">
              <ShieldCheck size={25} />
              <h2>{L('What a check means', 'ماذا يعني التحقق')}</h2>
              <dl>
                <div>
                  <dt>{L('Passkey', 'مفتاح المرور')}</dt>
                  <dd>
                    {L(
                      'Access to your account, protected by your authenticator.',
                      'الوصول إلى حسابك محمي بوسيلة المصادقة.',
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{L('Phone', 'الهاتف')}</dt>
                  <dd>{L('Access to a number at the time of verification.', 'الوصول إلى رقم الهاتف وقت التحقق.')}</dd>
                </div>
                <div>
                  <dt>{L('Identity', 'الهوية')}</dt>
                  <dd>{L('A provider-backed document and person check.', 'فحص الوثيقة والشخص بواسطة مزود متخصص.')}</dd>
                </div>
                <div>
                  <dt>{L('Authority', 'الصلاحية')}</dt>
                  <dd>
                    {L(
                      'Permission to represent an organization, within a defined scope and validity.',
                      'إذن لتمثيل المؤسسة ضمن نطاق وصلاحية محددين.',
                    )}
                  </dd>
                </div>
              </dl>
            </section>
            <section className="ia-footnote">
              <LockKeyhole size={17} />
              <p>
                {L(
                  'This pilot does not certify Classic’s shared workspace or grant access to its virtual accounts. No check is a guarantee against all fraud.',
                  'هذه التجربة لا تصادق على مساحة Classic المشتركة ولا تمنح الوصول إلى حساباتها الافتراضية. لا يوجد تحقق يضمن منع جميع أنواع الاحتيال.',
                )}
              </p>
            </section>
          </aside>
        </div>
        <footer className="ia-footer">
          <span>{L('IDGate · Identity, with accountability.', 'IDGate · هوية بمسؤولية.')}</span>
          <a href="/identity-report/">
            {L('Research & testing guide', 'البحث ودليل الاختبار')}
            <ArrowRight size={13} />
          </a>
          <a href="#/">
            {L('Return to Classic', 'العودة إلى Classic')}
            <ArrowRight size={13} />
          </a>
        </footer>
      </main>
    </div>
  )
}
