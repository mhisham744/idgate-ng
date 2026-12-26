import { startPresenceClient } from '@/lib/presenceClient'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { Announcement } from '@/screens/Announcement'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, useEffect } from 'react'
import { IDENTITY_ASSURANCE_ENABLED } from '@/lib/identityAssurance'
import { useStore } from '@/store'
import { useI18n } from '@/i18n'
import { useTheme } from '@/theme'
import { AppShell } from '@/components/AppShell'
import { applyStatusBarStyle } from '@/native'
import { startSync } from '@/lib/sync'
import { Onboarding } from '@/screens/Onboarding'
import { Home } from '@/screens/Home'
import { Messages } from '@/screens/Messages'
import { Notifications } from '@/screens/Notifications'
import { Tools } from '@/screens/Tools'
import { IDGateCode } from '@/screens/IDGateCode'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { IDGatePass } from '@/screens/IDGatePass'
import { IDGateNote } from '@/screens/IDGateNote'
import { Advertising } from '@/screens/Advertising'
import { Vacancies } from '@/screens/Vacancies'
import { FindVacancy } from '@/screens/FindVacancy'
import { TalentAcquisition } from '@/screens/TalentAcquisition'
import { GroupsScreen } from '@/screens/Groups'
import { Settings } from '@/screens/Settings'
import { PersonalMasterData } from '@/screens/PersonalMasterData'
import { CommunicationAreas } from '@/screens/CommunicationAreas'
import { LinkPosition } from '@/screens/LinkPosition'
import { DelegationShow } from '@/screens/DelegationShow'
import { MyEntities } from '@/screens/MyEntities'
import { EntityWizard } from '@/screens/EntityWizard'
import { EntityManage } from '@/screens/EntityManage'
import { AboutConcept } from '@/screens/AboutConcept'
import { Directory } from '@/screens/Directory'
import { Wallet } from '@/screens/Wallet'
import { VerifyCredential } from '@/screens/VerifyCredential'
import { Tawkeel } from '@/screens/Tawkeel'
import { PostStore } from '@/screens/PostStore'
import { NoteStore } from '@/screens/NoteStore'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { WhatsAppTest } from '@/screens/WhatsAppTest'
import { useSeedHashBackfill } from '@/lib/backfill'

function Shell() {
  return (
    <AppShell>
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="/tools/idgate" element={CONCEPT_16_ENABLED ? <Navigate to="/settings/idgate" replace /> : <IDGateCode />} />
        <Route path="/settings/idgate" element={<IDGateCode />} />
        {CONCEPT_16_ENABLED && <>
          <Route path="/tools/idgate-pass" element={<IDGatePass />} />
          <Route path="/tools/idgate-note" element={<IDGateNote />} />
          <Route path="/tools/advertising" element={<Advertising />} />
        </>}
        <Route path="/tools/vacancies" element={<Navigate to="/tools/vacancies/find" replace />} />
        <Route path="/tools/vacancies/create" element={<Vacancies mode="create" />} />
        <Route path="/tools/vacancies/find" element={<FindVacancy />} />
        <Route path="/tools/talent" element={<TalentAcquisition />} />
        {CONCEPT_17_ENABLED && <Route path="/tools/announcement" element={<Announcement />} />}
        <Route path="/tools/wallet" element={CONCEPT_17_ENABLED ? <Navigate to="/settings/wallet" replace /> : <Wallet />} />
        <Route path="/tools/verify" element={CONCEPT_17_ENABLED ? <Navigate to="/settings/verify" replace /> : <VerifyCredential />} />
        <Route path="/settings/verify" element={<VerifyCredential />} />
        <Route path="/tools/whatsapp" element={CONCEPT_17_ENABLED ? <Navigate to="/settings/whatsapp" replace /> : <WhatsAppTest />} />
        <Route path="/settings/whatsapp" element={<WhatsAppTest />} />
        <Route path="/tools/groups" element={<GroupsScreen />} />
        <Route path="/settings/groups" element={<GroupsScreen />} />
        <Route path="/directory" element={<Directory />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/personal" element={<PersonalMasterData />} />
        <Route path="/settings/communication-areas" element={<CommunicationAreas />} />
        <Route path="/settings/link-position" element={<LinkPosition />} />
        <Route path="/settings/delegation-show" element={<DelegationShow />} />
        <Route path="/settings/tawkeel" element={<Tawkeel />} />
        <Route path="/settings/wallet" element={<Wallet />} />
        <Route path="/settings/post-store" element={<PostStore />} />
        {CONCEPT_19_ENABLED && <Route path="/settings/note-store" element={<NoteStore />} />}
        <Route path="/settings/entities" element={<MyEntities />} />
        <Route path="/settings/entities/new" element={<EntityWizard />} />
        <Route path="/settings/entity/:id" element={<EntityManage />} />
        <Route path="/settings/about" element={<AboutConcept />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </AppShell>
  )
}

const IdentityCenter = lazy(() => import('@/screens/IdentityCenter').then(module => ({ default: module.IdentityCenter })))

/** The security pilot never mounts the shared demo store/sync lifecycle. */
export default function App() {
  const location = useLocation()
  return IDENTITY_ASSURANCE_ENABLED && location.pathname === '/identity'
    ? <Suspense fallback={<div role="status" className="p-6">Loading identity assurance…</div>}><IdentityCenter /></Suspense>
    : <ClassicApp />
}

function ClassicApp() {
  const onboarded = useStore((s) => s.onboarded)
  const normalId = useStore((s) => s.normalId)
  const lang = useI18n((s) => s.lang)
  const ui = useI18n((s) => s.ui)
  const theme = useTheme((s) => s.theme)

  // Strategy edition: fill integrity hashes for seeded credentials/tawkeels once.
  useSeedHashBackfill()

  // Apply deadlines during a session as well as on load and after returning to the app.
  const sweepDeadlines = useStore((s) => s.sweepDeadlines)
  useEffect(() => {
    sweepDeadlines()
    const timer = window.setInterval(sweepDeadlines, 15_000)
    const resume = () => { if (document.visibilityState === 'visible') sweepDeadlines() }
    window.addEventListener('focus', sweepDeadlines)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', sweepDeadlines)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [sweepDeadlines])

  // Keep the shared world in sync across devices (pull + poll + debounced push).
  // No-ops gracefully when /api is absent (static build) or offline.
  useEffect(() => startSync(), [])
  useEffect(() => CONCEPT_17_ENABLED ? startPresenceClient(useStore) : undefined, [])

  // Reflect language on <html> for global dir + font.
  useEffect(() => {
    document.documentElement.lang = ui ?? lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang, ui])

  // Reflect appearance on <html> — Tailwind's `dark:` variants key off `.dark`.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', !onboarded || !normalId ? '#102337' : theme === 'dark' ? '#101a22' : '#f4f7f9')
  }, [theme, onboarded, normalId])

  const signedIn = onboarded && normalId

  // Native status bar: logged-out Onboarding shows the dark gradient; the signed-in
  // shell shows the theme surface. Keep the status-bar icons legible against it.
  useEffect(() => {
    applyStatusBarStyle(!signedIn || theme === 'dark')
  }, [signedIn, theme])

  return signedIn ? (
    <Shell />
  ) : (
    <Routes>
      <Route path="*" element={<Onboarding />} />
    </Routes>
  )
}
