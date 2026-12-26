import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { usePersonPresence } from '@/lib/presence'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Home, MessageSquare, Bell, Wrench, Settings, ChevronDown, Globe, Sun, Moon, Menu, Search, Building2, UsersRound, WalletCards, BriefcaseBusiness, ArrowUpRight, Pin } from 'lucide-react'
import { useStore } from '@/store'
import { useLang, useI18n } from '@/i18n'
import { useTheme } from '@/theme'
import { Badge, cx, Sheet, Input } from '@/ui/primitives'
import { useResolveActor } from '@/components/identity'
import { AccountSwitcher, PresenceAvatar } from '@/components/AccountSwitcher'
import { SyncNotice } from '@/components/SyncNotice'
import { QuickAccessManager, QuickAccessNav } from '@/components/QuickAccess'
import { StatusBar } from '@/components/StatusBar'
import { actorKey } from '@/lib/identity'
import { useInboxScopeKeys, isUnreadFor, useMyInbox } from '@/lib/userScope'
import { VerificationBadge } from '@/components/VerificationBadge'
import { Brand } from '@/components/Brand'
import { noteNeedsAttention } from '@/lib/notifications'
import { QUICK_ACCESS_ITEMS } from '@/data/quickAccess'
import { quickAccessAvailable } from '@/lib/quickAccess'

const TABS = [
  { to: '/home', en: CONCEPT_18_ENABLED ? 'Home' : 'Overview', ar: CONCEPT_18_ENABLED ? 'الرئيسية' : 'نظرة عامة', icon: Home, key: 'home' },
  { to: '/messages', en: 'Messages', ar: 'الرسائل', icon: MessageSquare, key: 'messages' },
  { to: '/notifications', en: 'Statements', ar: 'الإفادات', icon: Bell, key: 'notification' },
  { to: '/tools', en: 'Tools', ar: 'الأدوات', icon: Wrench, key: 'tools' },
  { to: '/settings', en: 'Settings', ar: 'الإعدادات', icon: Settings, key: 'settings' },
] as const
const MORE = [
  { to: CONCEPT_17_ENABLED ? '/settings/wallet' : '/tools/wallet', en: CONCEPT_17_ENABLED ? 'Credential Wallet' : 'Identity wallet', ar: CONCEPT_17_ENABLED ? 'محفظة الشهادات' : 'محفظة الهوية', icon: WalletCards },
  { to: '/settings/entities', en: 'Organizations', ar: 'الجهات', icon: Building2 },
  { to: '/directory', en: 'Directory', ar: 'الدليل', icon: UsersRound },
  { to: '/tools/vacancies/create', en: 'Create Vacancy', ar: 'إنشاء وظيفة', icon: BriefcaseBusiness },
  { to: '/tools/vacancies/find', en: 'Find Vacancy', ar: 'البحث عن وظيفة', icon: BriefcaseBusiness },
  { to: '/tools/talent', en: 'Talent search', ar: 'البحث عن المواهب', icon: Search },
] as const
const DESTINATIONS = [...TABS, ...MORE]
const DETAIL_PAGES = [
  ...(CONCEPT_17_ENABLED ? [{ to: '/tools/announcement', en: 'Announcement', ar: 'إعلان رسمي' }] : []),
  ...(CONCEPT_16_ENABLED ? [
    { to: '/tools/idgate-pass', en: 'IDGate Pass', ar: 'تصريح IDGate' },
    { to: '/tools/idgate-note', en: 'IDGate Note', ar: 'إفادة IDGate' },
    { to: '/tools/advertising', en: 'Advertising', ar: 'الإعلان' },
  ] : []),
  { to: '/settings/wallet', en: CONCEPT_17_ENABLED ? 'Credential Wallet' : 'Identity wallet', ar: CONCEPT_17_ENABLED ? 'محفظة الشهادات' : 'محفظة الهوية' },
  { to: CONCEPT_16_ENABLED ? '/settings/idgate' : '/tools/idgate', en: 'IDGate Code', ar: 'رمز IDGate' },
  { to: CONCEPT_17_ENABLED ? '/settings/verify' : '/tools/verify', en: CONCEPT_17_ENABLED ? 'Verify with IDGate' : 'Verify credential', ar: 'التحقق من البطاقة' },
  { to: CONCEPT_17_ENABLED ? '/settings/whatsapp' : '/tools/whatsapp', en: 'WhatsApp', ar: 'واتساب' },
  { to: '/tools/groups', en: 'Groups', ar: 'المجموعات' },
  { to: '/settings/groups', en: 'Groups', ar: 'المجموعات' },
  { to: '/settings/personal', en: 'Personal account', ar: 'الحساب الشخصي' },
  { to: '/settings/communication-areas', en: 'Communication areas', ar: 'مناطق التواصل' },
  { to: '/settings/link-position', en: 'Link request', ar: 'طلب ربط' },
  { to: '/settings/delegation-show', en: 'Delegation Share', ar: 'مشاركة التفويض' },
  { to: '/settings/tawkeel', en: CONCEPT_17_ENABLED ? 'Mandate' : 'Power of attorney', ar: 'التوكيلات' },
  { to: '/settings/entities/new', en: 'Create organization', ar: 'إنشاء جهة' },
  { to: '/settings/about', en: 'About IDGate', ar: 'عن IDGate' },
]

/** Language toggle — used in the desktop sidebar and the mobile top bar. */
function LangToggle({ className }: { className?: string }) {
  const lang = useI18n((s) => s.lang)
  const toggle = useI18n((s) => s.toggle)
  return (
    <button
      onClick={toggle}
      className={cx('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2', className)}
      aria-label="Toggle language"
    >
      <Globe size={14} />
      {lang === 'ar' ? 'EN' : 'ع'}
    </button>
  )
}

/** Light/dark appearance toggle — paired with LangToggle. */
function ThemeToggle({ className }: { className?: string }) {
  const { isRtl } = useLang()
  const theme = useTheme((s) => s.theme)
  const toggle = useTheme((s) => s.toggle)
  const dark = theme === 'dark'
  return (
    <button
      onClick={toggle}
      className={cx('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2', className)}
      aria-label={isRtl ? 'تبديل المظهر' : 'Toggle appearance'}
      aria-pressed={dark}
      title={dark ? (isRtl ? 'الوضع الفاتح' : 'Light mode') : (isRtl ? 'الوضع الداكن' : 'Dark mode')}
    >
      {dark ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { dir } = useLang()
  const L = (en: string, ar: string) => dir === 'rtl' ? ar : en
  const navigate = useNavigate()
  const main = useRef<HTMLElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const location = useLocation()
  const active = useStore((s) => s.active)
  const me = useStore((s) => s.currentNormal())
  const authorityLevelOf = useStore((s) => s.authorityLevelOf)
  const legacyPresence = useStore((s) => s.myPresence())
  const automaticPresence = usePersonPresence(me?.id)
  const presence = CONCEPT_17_ENABLED ? automaticPresence : legacyPresence
  const resolve = useResolveActor()
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const normalId = useStore(s => s.normalId)
  const activeIdentity = active ? actorKey(active) : ''
  const [quickAccessSource, setQuickAccessSource] = useState<'sidebar' | 'drawer' | null>(null)
  const [shortcutsSaved, setShortcutsSaved] = useState(false)
  const [shortcutError, setShortcutError] = useState(false)
  const currentShortcut = QUICK_ACCESS_ITEMS.find(item => item.to === location.pathname)
  const canPinPage = useStore(s => !!currentShortcut && quickAccessAvailable(currentShortcut, s))
  const pagePinned = useStore(s => !!currentShortcut && s.selectedQuickAccess().includes(currentShortcut.id))
  useEffect(() => { setQuickAccessSource(null); setShortcutsSaved(false) }, [normalId, activeIdentity])
  useEffect(() => { if (shortcutsSaved) { const timer = setTimeout(() => setShortcutsSaved(false), 3000); return () => clearTimeout(timer) } }, [shortcutsSaved])
  const closeQuickAccess = () => {
    if (quickAccessSource === 'drawer') setMenuOpen(true)
    setQuickAccessSource(null)
  }
  const togglePageShortcut = () => {
    if (!currentShortcut || !canPinPage) return
    const state = useStore.getState(), ids = state.selectedQuickAccess()
    try {
      state.setQuickAccess(ids.includes(currentShortcut.id) ? ids.filter(id => id !== currentShortcut.id) : [...ids, currentShortcut.id])
      setShortcutError(false); setShortcutsSaved(true)
    } catch { setShortcutError(true); setShortcutsSaved(true) }
  }

  // Unread badges — scoped to the same identity set the screens use (inbox scope setting).
  const messages = useStore((s) => s.messages)
  const notifications = useStore((s) => s.notifications)
  const keys = useInboxScopeKeys()
  const nowMs = Date.now()
  const unreadMsgs = messages.filter((m) => isUnreadFor(m, keys, nowMs)).length
  const pendingNotes = notifications.filter((n) => noteNeedsAttention(n, keys)).length

  const r = resolve(active)

  const wide = location.pathname.startsWith('/settings/entity/')
  const page = [...TABS, ...QUICK_ACCESS_ITEMS, ...MORE, ...DETAIL_PAGES].find(item => item.to === location.pathname)
  const pageName = page ? L(page.en, page.ar) : wide ? L('Manage organization', 'إدارة الجهة') : L('Workspace', 'مساحة العمل')
  const withinPath = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/')
  const selectedPath = location.pathname === '/directory' ? '/settings' : TABS.find(item => withinPath(item.to))?.to
  const activePath = (path: string) => path === selectedPath
  // Connection requests (incoming contact + role-link requests) live on Directory, where they are accepted.
  const myInbox = useMyInbox(CONCEPT_17_ENABLED ? 'all' : undefined)
  const topPendingNotes = CONCEPT_17_ENABLED ? notifications.filter(n => noteNeedsAttention(n, myInbox.keys)).length : pendingNotes
  const requests = myInbox.incomingContacts.length + myInbox.incomingLinks.length
  const count = (path: string) => path === '/messages' ? unreadMsgs : path === '/notifications' ? pendingNotes : path === '/directory' || path === '/settings' ? requests : 0
  useEffect(() => { main.current?.scrollTo({ top: 0 }); setMenuOpen(false) }, [location.pathname])
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setQuery(''); setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const navLink = (item: typeof DESTINATIONS[number]) => <NavLink
    key={item.to} to={item.to} end className={() => cx('classic-nav-link', activePath(item.to) && 'active')}
    onClick={() => setMenuOpen(false)}
  >
    <item.icon size={18} strokeWidth={1.7} /><span>{L(item.en, item.ar)}</span>
    {count(item.to) > 0 && <span className="classic-nav-count">{count(item.to) > 99 ? '99+' : count(item.to)}</span>}
  </NavLink>
  const account = <button type="button" className="classic-account" aria-label={L('Switch identity', 'تبديل الهوية')} onClick={() => { setMenuOpen(false); setSwitcherOpen(true) }}>
    <PresenceAvatar name={r.displayName} color={r.color} size={34} square={r.isVirtual} presence={presence} />
    <span className="classic-account-details"><strong>{r.displayName}</strong><small>{r.isVirtual ? L('Organization workspace', 'مساحة عمل الجهة') : L('Personal workspace', 'مساحة العمل الشخصية')}</small></span>
    {active?.kind === 'normal' && me && <VerificationBadge level={authorityLevelOf(me.id)} variant="icon" />}
    <ChevronDown size={14} />
  </button>

  return (
    <div className="classic-shell" dir={dir}>
      <a href="#main-content" className="classic-skip" onClick={event => { event.preventDefault(); main.current?.focus() }}>{L('Skip to content', 'انتقل إلى المحتوى')}</a>
      <aside className="classic-sidebar">
        <div className="idgate-sidebar-brand"><Brand className="idgate-brand--sidebar" /><div className="idgate-sidebar-descriptor">{L('IDENTITY, CONNECTED.', 'هويتك. متصلة.')}</div></div>
        <div className="classic-sidebar-scroll thin-scroll">
          <div className="classic-account-top">{account}</div>
          <p className="classic-nav-caption">{L('Workspace', 'مساحة العمل')}</p>
          <nav aria-label={L('Main navigation', 'التنقل الرئيسي')}>{TABS.map(navLink)}</nav>
          <QuickAccessNav onCustomize={() => { setShortcutsSaved(false); setQuickAccessSource('sidebar') }} onNavigate={() => setMenuOpen(false)} />
        </div>
        <div className="classic-sidebar-bottom">
          <div className="classic-sidebar-footer"><span>{L('Demo workspace', 'مساحة عمل تجريبية')}</span><ThemeToggle /><LangToggle /></div>
        </div>
      </aside>
      <div className="classic-body">
        <header className="classic-topbar">
          <div className="classic-breadcrumb">
            <button type="button" className="classic-icon-button classic-mobile-menu" aria-label={L('Open navigation', 'فتح التنقل') + (requests ? L(` (${requests} connection requests)`, ` (${requests} طلبات تواصل)`) : '')} onClick={() => setMenuOpen(true)}><Menu size={20} />{requests > 0 && <span className="classic-menu-dot" aria-hidden />}</button>
            <span className="classic-breadcrumb-parent"><Link to="/home" className="classic-breadcrumb-home" aria-label={CONCEPT_18_ENABLED ? L('IDGate — go to Home', 'IDGate — الانتقال إلى الرئيسية') : L('IDGate — go to Overview', 'IDGate — الانتقال إلى نظرة عامة')}>IDGate</Link><span aria-hidden>/</span></span><strong>{pageName}</strong>
          </div>
          <div className="classic-topbar-actions">
            {currentShortcut && canPinPage && <button type="button" className="classic-icon-button classic-pin-page" aria-pressed={pagePinned} aria-label={pagePinned ? L(`Remove ${currentShortcut.en} from quick access`, `إزالة ${currentShortcut.ar} من الوصول السريع`) : L(`Add ${currentShortcut.en} to quick access`, `إضافة ${currentShortcut.ar} إلى الوصول السريع`)} title={pagePinned ? L('Remove from quick access', 'إزالة من الوصول السريع') : L('Add to quick access', 'إضافة إلى الوصول السريع')} onClick={togglePageShortcut}><Pin size={17} fill={pagePinned ? 'currentColor' : 'none'} /></button>}
            <button type="button" className="classic-search-button" aria-label={L('Search workspace', 'بحث في مساحة العمل')} onClick={() => { setQuery(''); setSearchOpen(true) }}><Search size={17} /><span>{L('Find a page', 'ابحث عن صفحة')}</span><kbd>⌘ K</kbd></button>
            <button type="button" className="classic-icon-button" aria-label={L('Open statements', 'فتح الإفادات')} onClick={() => navigate(CONCEPT_17_ENABLED ? '/notifications?scope=all' : '/notifications')}><Bell size={19} />{topPendingNotes > 0 && <span className="classic-unread-badge">{topPendingNotes > 99 ? '99+' : topPendingNotes}</span>}</button>
          </div>
        </header>
        {/* Keep the cross-account activity summary on Home in the mobile shell. */}
        <div className={cx('classic-activity', location.pathname !== '/home' && 'classic-activity--desktop-only')}>
          <StatusBar key={location.pathname} />
        </div>
        <main id="main-content" ref={main} tabIndex={-1} data-route={location.pathname} className="classic-scroll thin-scroll">
          <div className={cx('classic-page', wide && 'classic-page--wide')}><SyncNotice />{children}</div>
        </main>
        <nav className="classic-mobile-nav" aria-label={L('Mobile navigation', 'التنقل عبر الهاتف')}>
          {TABS.map(item => <NavLink key={item.to} to={item.to} className={() => cx(withinPath(item.to) && 'active')} aria-label={L(item.en, item.ar) + (count(item.to) ? ', ' + count(item.to) : '')}>
            <span className="classic-mobile-nav-icon"><item.icon size={21} strokeWidth={withinPath(item.to) ? 2 : 1.7} />{count(item.to) > 0 && <span className="classic-unread-badge">{count(item.to) > 99 ? '99+' : count(item.to)}</span>}</span>
            <span>{L(item.en, item.ar)}</span>
          </NavLink>)}
        </nav>
      </div>
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={L('Your workspace', 'مساحة عملك')} className="classic-drawer">
        <Brand className="idgate-brand--sidebar" />
        {account}
        <nav className="classic-drawer-links">{TABS.map(navLink)}</nav>
        <QuickAccessNav onCustomize={() => { setMenuOpen(false); setShortcutsSaved(false); setQuickAccessSource('drawer') }} onNavigate={() => setMenuOpen(false)} />
        <div className="classic-drawer-controls"><ThemeToggle /><LangToggle /></div>
      </Sheet>
      <Sheet open={searchOpen} onClose={() => setSearchOpen(false)} title={L('Find a page', 'ابحث عن صفحة')}>
        <Input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={L('Search your workspace…', 'ابحث في مساحة عملك…')} aria-label={L('Search pages', 'البحث عن الصفحات')} />
        <div className="classic-quick-search">{DESTINATIONS.filter(item => (item.en + ' ' + item.ar).toLowerCase().includes(query.toLowerCase())).map(item => <button type="button" key={item.to} onClick={() => { setSearchOpen(false); navigate(item.to) }}><item.icon size={18} /><span>{L(item.en, item.ar)}</span><ArrowUpRight size={15} /></button>)}</div>
      </Sheet>
      <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
      {quickAccessSource && <QuickAccessManager onClose={closeQuickAccess} onSaved={() => { closeQuickAccess(); setShortcutError(false); setShortcutsSaved(true) }} />}
      {shortcutsSaved && <div className="qa-saved-toast" role={shortcutError ? 'alert' : 'status'}>{shortcutError ? L('Could not save this shortcut. Check your device storage and retry.', 'تعذر حفظ الاختصار. تحقق من مساحة تخزين الجهاز وحاول مجددًا.') : L('Quick access updated', 'تم تحديث الوصول السريع')}</div>}
    </div>
  )
}

export { Badge }
