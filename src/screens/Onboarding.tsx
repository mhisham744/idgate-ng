import { useState } from 'react'
import { Globe, ArrowRight, UserPlus } from 'lucide-react'
import { useLang, useI18n } from '@/i18n'
import { Button, Card } from '@/ui/primitives'
import { SignIn } from '@/screens/onboarding/SignIn'
import { RegisterWizard } from '@/screens/onboarding/RegisterWizard'
import { Brand } from '@/components/Brand'
import { IDENTITY_ASSURANCE_ENABLED } from '@/lib/identityAssurance'
import { Link } from 'react-router-dom'

type Mode = 'landing' | 'signin' | 'register'

export function Onboarding() {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const lang = useI18n((s) => s.lang)
  const toggleLang = useI18n((s) => s.toggle)

  const [mode, setMode] = useState<Mode>('landing')

  return (
    <div className={`identity-entry ${mode !== 'landing' ? 'identity-entry--form' : ''}`}>
      <button
        onClick={toggleLang}
        className="identity-entry-language"
        aria-label="Toggle language"
      >
        <Globe size={14} />
        {lang === 'ar' ? 'English' : 'العربية'}
      </button>

      <div className="identity-entry-layout">
        <header className="identity-entry-intro">
          <Brand className="idgate-brand--hero" />
          <div className="identity-entry-statement">
            <h1>{L('One identity.', 'هوية واحدة.')}<br /><span>{L('Every role.', 'كل أدوارك.')}</span></h1>
            <p>{L('Official communication.', 'تواصل رسمي.')} <span>{L('Built around you.', 'يبدأ بك.')}</span></p>
          </div>
          <div className="identity-entry-signature">
            <span aria-hidden="true" />
            {L('Identity Gate · Egypt', 'بوابة الهوية · مصر')}
          </div>
        </header>

        <div className="identity-entry-panel">
        {mode === 'landing' && (
          <Card className="identity-entry-welcome animate-slide-up">
            <p className="identity-entry-eyebrow">{L('YOUR IDENTITY. CONNECTED.', 'هويتك. متصلة.')}<span aria-hidden="true" /></p>
            <h2>{L('Welcome to IDGate', 'أهلًا بك في IDGate')}</h2>
            <p className="identity-entry-description">
              {L(
                'Access your personal identity and the organizations you represent. A single place for the roles, relationships, and conversations that matter.',
                'ادخل إلى هويتك الشخصية والجهات التي تمثّلها. مكان واحد لأدوارك وعلاقاتك وتواصلك الرسمي.',
              )}
            </p>

            <div className="identity-entry-actions">
              <Button full size="lg" className="identity-entry-primary" onClick={() => setMode('signin')}>
                {L('Sign in', 'تسجيل الدخول')}<ArrowRight size={19} className={isRtl ? 'rotate-180' : ''} />
              </Button>
              <Button full size="lg" variant="secondary" className="identity-entry-secondary" onClick={() => setMode('register')}>
                <UserPlus size={18} /> {L('Create a new IDGate account', 'إنشاء حساب IDGate جديد')}
              </Button>
            </div>

            <p className="identity-entry-note">
              {IDENTITY_ASSURANCE_ENABLED ? L(
                'Classic is a demonstration workspace. Its sample verification does not establish legal identity.',
                'Classic مساحة عمل تجريبية. التحقق التجريبي لا يثبت الهوية القانونية.',
              ) : L(
                'New accounts are verified with ID, liveness, and a registry check.',
                'الحسابات الجديدة تُوثَّق بالبطاقة والحيوية والتحقق من السجل.',
              )}
            </p>
            {IDENTITY_ASSURANCE_ENABLED && <Link to="/identity" className="mt-4 block text-sm font-semibold text-gate-700 underline underline-offset-4">
              {L('Explore the identity assurance pilot', 'استكشف تجربة ضمان الهوية')}
            </Link>}
          </Card>
        )}

        {mode === 'signin' && <SignIn onBack={() => setMode('landing')} />}
        {mode === 'register' && <RegisterWizard onBack={() => setMode('landing')} />}
        </div>
      </div>
    </div>
  )
}
