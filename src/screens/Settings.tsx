import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { IDENTITY_ASSURANCE_ENABLED } from '@/lib/identityAssurance'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { usePersonPresence } from '@/lib/presence'
import { IDGateCodeCard } from '@/screens/IDGateCode'
import { useLang, useI18n, UI_LANGS } from '@/i18n'
import type { UiLang } from '@/i18n'
import { useTheme } from '@/theme'
import './classic-workspace.css'
import { ActorLine, hostFor, useResolveActor } from '@/components/identity'
import { AccountSwitcher, PresenceAvatar } from '@/components/AccountSwitcher'
import { actorKey } from '@/lib/identity'
import { useMyInbox } from '@/lib/userScope'
import { Badge, Button, Card, Chip, Field, Input, Row, Select, SectionHeader, Sheet, Modal, Toggle } from '@/ui/primitives'
import type { ActorRef } from '@/types'
import {
  MessageCircle,
  User,
  Building2,
  Users,
  UsersRound,
  UserPlus,
  ShieldCheck,
  Link2,
  Network,
  Search,
  Info,
  ChevronRight,
  ChevronDown,
  Languages,
  Sun,
  Moon,
  Inbox,
  Newspaper,
  TrendingUp,
  Percent,
  Package,
  FileText,
  RotateCcw,
  LogOut,
  Send,
  ScrollText,
  WalletCards,
  Bookmark,
  Rss,
} from 'lucide-react'

/** Settings menu — identity summary, navigation, language, danger zone, sign out. */
export function Settings() {
  const nav = useNavigate()
  const { lang, isRtl, t } = useLang()
  const ui = useI18n((s) => s.ui ?? s.lang)
  const setUi = useI18n((s) => s.setUi)
  const setFollowMe = useStore((s) => s.setFollowMe)
  const theme = useTheme((s) => s.theme)
  const toggleTheme = useTheme((s) => s.toggle)

  const normalId = useStore((s) => s.normalId)
  const currentNormal = useStore((s) => s.currentNormal)
  const virtualsFor = useStore((s) => s.virtualsFor)
  const logout = useStore((s) => s.logout)
  const reset = useStore((s) => s.reset)
  const active = useStore((s) => s.active)
  const automaticPresence = usePersonPresence(CONCEPT_17_ENABLED ? normalId : null)
  const legacyPresence = useStore((s) => s.myPresence())
  const presence = CONCEPT_17_ENABLED ? automaticPresence : legacyPresence
  const normals = useStore((s) => s.normals)
  const virtuals = useStore((s) => s.virtuals)
  const sendContactRequest = useStore((s) => s.sendContactRequest)
  const canCommunicate = useStore((s) => s.canCommunicate)
  const inboxScope = useStore((s) => s.inboxScope())
  const setInboxScope = useStore((s) => s.setInboxScope)
  const newsFeed = useStore((s) => s.newsFeed())
  const setNewsFeedEnabled = useStore((s) => s.setNewsFeedEnabled)
  const setNewsFeedScope = useStore((s) => s.setNewsFeedScope)
  const canContact = useStore((s) => s.can('tool.contactRequest'))
  const canNews = useStore((s) => s.can('settings.news'))
  const canUnifiedInbox = useStore((s) => s.can('settings.unifiedInbox'))
  const resolve = useResolveActor()
  const [switcherOpen, setSwitcherOpen] = useState(false)

  const me = currentNormal()
  const r = resolve(active)
  const roles = normalId ? virtualsFor(normalId) : []

  const [confirmReset, setConfirmReset] = useState(false)
  // Contact Request relocated from the Tools page; Delegation Display stays illustrative.
  const [sheet, setSheet] = useState<null | 'contact'>(null)
  const [contactQuery, setContactQuery] = useState('')
  const [contactSent, setContactSent] = useState(false)

  const contactRequests = useStore((s) => s.contactRequests)
  const meKey = active ? actorKey(active) : ''

  // Candidates for a NEW contact request: any person or active virtual, excluding
  // self and anyone already connected (accepted) or with a request pending either way.
  const contactCandidates = useMemo<{ key: string; ref: ActorRef }[]>(() => {
    const excluded = new Set<string>([meKey])
    for (const c of contactRequests) {
      if (c.status === 'rejected') continue
      if (actorKey(c.from) === meKey) excluded.add(actorKey(c.to))
      else if (actorKey(c.to) === meKey) excluded.add(actorKey(c.from))
    }
    const opts: { key: string; ref: ActorRef }[] = [
      ...normals.map((n) => ({ key: `n:${n.id}`, ref: { kind: 'normal', normalId: n.id } as ActorRef })),
      ...virtuals.filter((v) => v.status === 'active').map((v) => ({ key: `v:${v.id}`, ref: { kind: 'virtual', virtualId: v.id } as ActorRef })),
    ]
    const q = contactQuery.trim().toLowerCase()
    if (CONCEPT_18_ENABLED && !q) return []
    return opts.filter((o) => {
      if (excluded.has(o.key)) return false
      if (!q) return true
      const info = resolve(o.ref)
      const ref = o.ref
      const role = CONCEPT_18_ENABLED && ref.kind === 'virtual' ? virtuals.find(v => v.id === ref.virtualId) : undefined
      const hostId = role ? hostFor(role, o.ref as { hostNormalId?: string }, normalId) : undefined
      const nrec = normals.find((x) => o.ref.kind === 'normal' ? x.id === o.ref.normalId : x.id === hostId)
      return (
        info.displayName.toLowerCase().includes(q) ||
        (CONCEPT_18_ENABLED && [info.searchName, info.address].some(value => value?.toLowerCase().includes(q))) ||
        (nrec?.internalCode ?? '').toLowerCase().includes(q) ||
        (nrec?.contacts.mobile ?? '').replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
      )
    })
  }, [normals, virtuals, normalId, meKey, contactRequests, contactQuery, resolve])

  const openSheet = (which: 'contact') => {
    if (!canContact) return
    setContactQuery('')
    setContactSent(false)
    setSheet(which)
  }

  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const Chevron = <ChevronRight size={18} className={isRtl ? 'rotate-180 text-slate-400' : 'text-slate-400'} />
  // Incoming link/contact requests awaiting my approval → a counter on Directory.
  const inbox = useMyInbox()
  const pendingApprovals = inbox.incomingContacts.length + inbox.incomingLinks.length

  return (
    <div className="cw-page cw-settings">
      <header className="cw-page-heading"><div><p className="cw-eyebrow">{L('YOUR WORKSPACE', 'مساحة عملك')}</p><h1>{t('settings')}</h1><p>{L('Your identity, connections, and preferences.', 'هويتك وعلاقاتك وتفضيلاتك.')}</p></div></header>
      <div className="cw-settings-grid">
      <section className="cw-settings-account">
      <div className="cw-section-heading"><h2>{L('Identity & access', 'الهوية والوصول')}</h2></div>
      {/* Identity header — tap to switch account (personal ↔ virtual identities) */}
      <Card className="cw-settings-identity p-1.5">
        <button
          onClick={() => setSwitcherOpen(true)}
          className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-start transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400"
        >
          {active && <PresenceAvatar name={r.displayName} color={r.color} size={48} square={r.isVirtual} presence={presence} />}
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-bold text-slate-800">{r.displayName}</div>
            <div className="truncate font-address text-[11px] text-gate-700" dir="ltr"><bdi>{r.address}</bdi></div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {L(
                `${roles.length} hosted ${roles.length === 1 ? 'role' : 'roles'}`,
                `${roles.length} صفة مستضافة`,
              )}
              {me ? ` · ${me.city}, ${me.residenceCountry}` : ''}
            </div>
          </div>
          <ChevronDown size={20} className="shrink-0 text-slate-400" />
        </button>
      </Card>

      {CONCEPT_16_ENABLED && active?.kind === 'virtual' && <div className="mt-4" data-testid="settings-idgate-code"><IDGateCodeCard /></div>}

      {IDENTITY_ASSURANCE_ENABLED && <Card className="mt-4 overflow-hidden"><Row
        leading={<ShieldCheck size={20} className="text-gate-600" />}
        title={L('Identity assurance', 'ضمان الهوية')}
        subtitle={L('Passkeys and verification · separate pilot', 'مفاتيح المرور والتحقق · تجربة منفصلة')}
        trailing={Chevron}
        onClick={() => nav('/identity')}
      /></Card>}

      <div className="cw-section-heading cw-settings-menu-heading"><h2>{L('Workspace & connections', 'مساحة العمل والعلاقات')}</h2></div>
      {/* Navigation */}
      <Card className="cw-settings-menu overflow-hidden divide-y divide-slate-100">
        <Row
          leading={<User size={20} className="text-gate-600" />}
          title={t('personalMasterData')}
          trailing={Chevron}
          onClick={() => nav('/settings/personal')}
        />
        <Row
          leading={<Network size={20} className="text-gate-600" />}
          title={L('Communication Area', 'منطقة التواصل')}
          trailing={Chevron}
          onClick={() => nav('/settings/communication-areas')}
        />
        <Row
          leading={<Building2 size={20} className="text-gate-600" />}
          title={t('myEntities')}
          trailing={Chevron}
          onClick={() => nav('/settings/entities')}
        />
        <Row
          leading={<Link2 size={20} className="text-gate-600" />}
          title={L('Link Request', 'طلب ربط')}
          trailing={Chevron}
          onClick={() => nav('/settings/link-position')}
        />
        <Row
          leading={<UserPlus size={20} className="text-gate-600" />}
          title={t('contactRequest')}
          trailing={Chevron}
          onClick={canContact ? () => openSheet('contact') : undefined}
          subtitle={!canContact ? L('Not authorized for this account', 'غير مصرح لهذا الحساب') : undefined}
          className={!canContact ? 'opacity-60' : undefined}
        />
        <Row
          leading={<Users size={20} className="text-gate-600" />}
          title={t('directory')}
          trailing={
            <div className="flex items-center gap-1.5">
              {pendingApprovals > 0 && <Badge tone="red">{pendingApprovals}</Badge>}
              {Chevron}
            </div>
          }
          onClick={() => nav('/directory')}
        />
        <Row
          leading={<UsersRound size={20} className="text-gate-600" />}
          title={t('groups')}
          trailing={Chevron}
          onClick={() => nav('/settings/groups')}
        />
        <Row
          leading={<ShieldCheck size={20} className="text-gate-600" />}
          title={L('Delegation Share', 'مشاركة التفويض')}
          trailing={Chevron}
          onClick={() => nav('/settings/delegation-show')}
        />
        <Row
          leading={<ScrollText size={20} className="text-gate-600" />}
          title={t('tawkeel')}
          trailing={Chevron}
          onClick={() => nav('/settings/tawkeel')}
        />
        <Row
          leading={<WalletCards size={20} className="text-gate-600" />}
          title={CONCEPT_17_ENABLED ? t('wallet') : L('Identity Wallet', 'محفظة الهوية')}
          trailing={Chevron}
          onClick={() => nav('/settings/wallet')}
        />
        {CONCEPT_17_ENABLED && <Row leading={<ShieldCheck size={20} className="text-gate-600" />} title={t('verifyWithIdgate')} trailing={Chevron} onClick={() => nav('/settings/verify')} />}
        <Row
          leading={<Bookmark size={20} className="text-gate-600" />}
          title={t('postStore')}
          trailing={Chevron}
          onClick={() => nav('/settings/post-store')}
        />
        {CONCEPT_19_ENABLED && <Row leading={<FileText size={20} className="text-gate-600" />} title={L('Note Store', 'مخزن الملاحظات')} trailing={Chevron} onClick={() => nav('/settings/note-store')} />}
        <Row
          leading={<Info size={20} className="text-gate-600" />}
          title={t('aboutConcept')}
          trailing={Chevron}
          onClick={() => nav('/settings/about')}
        />
      </Card>

      </section>
      {/* Preferences — language, appearance, unified inbox, Follow Me (Concept Note 5/17) */}
      <section className="cw-settings-preferences space-y-6">
        <div>
        <div className="cw-section-heading"><h2>{t('preferences')}</h2></div>
        <Card className="cw-preferences-card p-4 space-y-3">
          <div className="cw-preference-row flex items-center justify-between gap-3">
            <label htmlFor="pref-lang" className="flex items-center gap-2 text-sm text-slate-600">
              <Languages size={18} className="text-slate-400" />
              {t('language')}
            </label>
            <Select id="pref-lang" className="w-44" value={ui} onChange={(e) => setUi(e.target.value as UiLang)}>
              {UI_LANGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
            </Select>
          </div>
          <div className="cw-preference-row flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <label htmlFor="pref-theme" className="flex items-center gap-2 text-sm text-slate-600">
              {theme === 'dark' ? <Moon size={18} className="text-slate-400" /> : <Sun size={18} className="text-slate-400" />}
              {t('appearance')}
            </label>
            <Select id="pref-theme" className="w-44" value={theme} onChange={(e) => { if (e.target.value !== theme) toggleTheme() }}>
              <option value="light">{t('themeLight')}</option>
              <option value="dark">{t('themeDark')}</option>
            </Select>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Inbox size={18} className="shrink-0 text-slate-400" />
                {t('unifiedInbox')}
              </div>
              <fieldset disabled={!canUnifiedInbox} className={!canUnifiedInbox ? 'opacity-50' : undefined}><Toggle checked={inboxScope === 'unified'} onChange={(v) => setInboxScope(v ? 'unified' : 'active')} label={t('unifiedInbox')} /></fieldset>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-400 text-start">
              {L(
                'On: Home posts, Messages and Notifications are combined across your personal account and the virtual accounts you hold. Off: each account (personal or virtual) sees only its own.',
                'عند التفعيل: تُجمع منشورات الرئيسية والرسائل والإشعارات عبر حسابك الشخصي والحسابات الافتراضية التي تشغلها. عند الإيقاف: يرى كل حساب (شخصي أو افتراضي) ما يخصه فقط.',
              )}
              {CONCEPT_17_ENABLED && L(' The top bar always covers all your accounts.', ' يعرض الشريط العلوي دائمًا جميع حساباتك.')}
            </p>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Rss size={18} className="shrink-0 text-slate-400" />
                {t('followMe')}
              </div>
              <Toggle checked={!!me?.followMe} onChange={setFollowMe} label={t('followMe')} />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-400 text-start">
              {L(
                'On: other people can find you by your search name and follow your posts. Off: you are hidden from follow search (existing followers stay until removed in Directory › Followers).',
                'عند التفعيل: يمكن للآخرين إيجادك باسم البحث ومتابعة منشوراتك. عند الإيقاف: تختفي من بحث المتابعة (يبقى المتابِعون الحاليون حتى تزيلهم من الدليل › المتابِعون).',
              )}
            </p>
          </div>
        </Card>
        </div>

        {CONCEPT_17_ENABLED && <section aria-label={L('Connected services', 'الخدمات المتصلة')}>
          <div className="cw-section-heading"><h2>{L('Connected services', 'الخدمات المتصلة')}</h2></div>
          <Card className="overflow-hidden"><Row leading={<MessageCircle size={20} className="text-gate-600" />} title={L('WhatsApp test', 'اختبار واتساب')} subtitle={L('Exchange messages with your test agent.', 'تبادل الرسائل مع وكيلك التجريبي.')} trailing={Chevron} onClick={() => nav('/settings/whatsapp')} /></Card>
        </section>}

        {/* Information, News & Reports */}
        <div>
        <div className="cw-section-heading"><h2>{t('businessNews')}</h2></div>
        <Card className="cw-preferences-card p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Newspaper size={18} className="shrink-0 text-slate-400" />
                {t('bizNewsSource')}
              </div>
              <fieldset disabled={!canNews} className={!canNews ? 'opacity-50' : undefined}><Toggle checked={newsFeed.enabled} onChange={setNewsFeedEnabled} label={t('bizNewsSource')} /></fieldset>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-400 text-start">{t('businessNewsDesc')}</p>
            <fieldset className={"mt-2.5 flex flex-wrap gap-2" + (!newsFeed.enabled || !canNews ? ' opacity-50' : '')} disabled={!newsFeed.enabled || !canNews}>
              <Chip active={newsFeed.scope === 'auto'} onClick={() => setNewsFeedScope('auto')}>{t('newsScopeAuto')}</Chip>
              <Chip active={newsFeed.scope === 'all'} onClick={() => setNewsFeedScope('all')}>{t('newsScopeAll')}</Chip>
            </fieldset>
          </div>

          {([
            [L('Information', 'معلومات'), [
              [L('Stock Market', 'البورصة'), TrendingUp, false],
              [L('Interest Rate', 'سعر الفائدة'), Percent, false],
              [L('Commodities', 'السلع'), Package, false],
            ]],
            [L('News', 'أخبار'), [
              [t('bizNewsSource'), Newspaper, true],
              [L('Sector news', 'أخبار القطاعات'), Newspaper, false],
              [L('Government announcements', 'الإعلانات الحكومية'), Newspaper, false],
            ]],
            [L('Reports', 'تقارير'), [
              [L('Market & sector reports', 'تقارير السوق والقطاعات'), FileText, false],
              [L('Company filings', 'إفصاحات الشركات'), FileText, false],
            ]],
          ] as const).map(([group, items]) => (
            <div key={group} className="space-y-1">
              <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{group}</div>
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100">
                {items.map(([label, Icon, live]) => (
                  <div key={label} className={'flex items-center justify-between gap-2 px-3 py-2' + (live ? '' : ' opacity-70')}>
                    <span className="flex items-center gap-2 text-sm text-slate-600">
                      <Icon size={15} className="text-slate-400" /> {label}
                    </span>
                    {live ? (
                      <span className={'rounded-full px-2 py-0.5 text-[10px] font-semibold ' + (newsFeed.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                        {newsFeed.enabled ? L('On', 'مفعّل') : L('Off', 'متوقف')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400">{L('Soon', 'قريبًا')}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Card>
        </div>
      </section>
      </div>

      {/* Danger zone */}
      <div className="cw-settings-session">
      <section className="space-y-2">
        <SectionHeader title={t('simulation')} />
        <Card className="overflow-hidden">
          <Row
            leading={<RotateCcw size={20} className="text-red-500" />}
            title={<span className="text-red-600">{L('Clear all data', 'مسح كل البيانات')}</span>}
            onClick={() => setConfirmReset(true)}
          />
        </Card>
      </section>

      <Button variant="secondary" onClick={logout} className="cw-logout">
        <LogOut size={18} />
        {t('logout')}
      </Button>

      <div className="cw-version">IDGate · v{__APP_VERSION__}</div>
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)}>
        <div className="space-y-4">
          <div className="text-base font-semibold text-slate-800">
            {L('Clear all data?', 'مسح كل البيانات؟')}
          </div>
          <p className="text-sm text-slate-500">
            {L(
              'This permanently erases every account, organization, group and all communications (messages, notifications, posts) and signs you out. The app returns to onboarding so you start from scratch. This cannot be undone.',
              'سيؤدي هذا إلى مسح كل الحسابات والمؤسسات والمجموعات وكل المراسلات (الرسائل والتنبيهات والمنشورات) نهائيًا وتسجيل خروجك. يعود التطبيق إلى شاشة البدء لتبدأ من جديد. لا يمكن التراجع.',
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" full onClick={() => setConfirmReset(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              full
              onClick={() => {
                setConfirmReset(false)
                reset()
              }}
            >
              {L('Clear everything', 'مسح الكل')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Contact Request — searchable, excludes already-connected */}
      <Sheet
        open={sheet === 'contact'}
        onClose={() => setSheet(null)}
        title={t('contactRequest')}
        footer={
          contactSent ? (
            <Button full variant="secondary" onClick={() => setSheet(null)}>
              {t('done')}
            </Button>
          ) : undefined
        }
      >
        {contactSent ? (
          <p className="py-6 text-center text-sm text-slate-600">
            {L('Contact request sent — it is now pending on your top bar until accepted.', 'تم إرسال طلب التواصل — وهو الآن معلّق في الشريط العلوي حتى القبول.')}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
              <Input
                value={contactQuery}
                onChange={(e) => setContactQuery(e.target.value)}
                placeholder={L('Search by name / internal code / mobile…', 'ابحث بالاسم / الكود الداخلي / الجوال…')}
                aria-label={L('Find contact', 'ابحث عن جهة اتصال')}
                className="ps-9"
              />
            </div>
            {contactCandidates.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">
                {CONCEPT_18_ENABLED ? contactQuery.trim() ? L('No matching accounts available for a new contact request.', 'لا توجد حسابات مطابقة متاحة لطلب تواصل جديد.') : L('Type a name, internal code or mobile number to find an account.', 'اكتب اسمًا أو كودًا داخليًا أو رقم جوال للبحث عن حساب.') : L('No accounts to connect with.', 'لا توجد حسابات للتواصل معها.')}
              </p>
            ) : (
              <div className="max-h-80 space-y-1.5 overflow-y-auto thin-scroll pe-0.5">
                {contactCandidates.map((o) => {
                  const info = resolve(o.ref)
                  return (
                    <div key={o.key} className="flex items-center gap-2 rounded-2xl border border-slate-100 p-2.5">
                      <div className="min-w-0 flex-1">
                        <ActorLine actor={o.ref} size={34} />
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!canContact}
                        onClick={() => {
                          if (!canContact) return
                          sendContactRequest(o.ref)
                          setContactSent(true)
                        }}
                      >
                        <Send size={13} /> {t('send')}
                      </Button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </Sheet>

      <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </div>
  )
}
