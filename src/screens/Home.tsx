import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Send, ImagePlus, X, ChevronDown, LockKeyhole, UserSearch, UserPlus, UserCheck, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useResolveActor } from '@/components/identity'
import { ActorPresenceAvatar } from '@/components/AccountSwitcher'
import './classic-workspace.css'
import { useMyInbox, useFeed } from '@/lib/userScope'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { PostCard } from '@/components/PostCard'
import { BusinessNewsFeed } from '@/components/BusinessNewsFeed'
import { WelcomeFeedPost } from '@/components/WelcomeFeedPost'
import { QUICK_ACCESS_ITEMS } from '@/data/quickAccess'
import type { QuickAccessItem } from '@/data/quickAccess'
import { quickAccessAvailable } from '@/lib/quickAccess'
import { actorKey } from '@/lib/identity'

import { cx, Button, Card, Textarea, Sheet, Input } from '@/ui/primitives'

export function Home() {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const active = useStore((s) => s.active)
  const person = useStore((s) => s.currentNormal())
  const can = useStore((s) => s.can)
  const addPost = useStore((s) => s.addPost)
  const resolve = useResolveActor()
  const inbox = useMyInbox()

  const canSend = can('post.send')
  const me = active ? resolve(active) : null

  const [followOpen, setFollowOpen] = useState(false)
  const [body, setBody] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const composerRef = useRef<HTMLDivElement | null>(null)

  // Feed follows the unified-inbox setting: person + owned virtuals, or only the active identity.
  const visible = useFeed()

  const pickImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setImage(typeof reader.result === 'string' ? reader.result : null)
    reader.readAsDataURL(file)
  }

  const submit = () => {
    const text = body.trim()
    if ((!text && !image) || !canSend) return
    // Default broadcast audience (undefined = visible to everyone), same as the old "Everyone".
    addPost(text, 'friend', undefined, image ?? undefined)
    setBody('')
    setImage(null)
  }

  const approvalCount = inbox.incomingContacts.length + inbox.incomingLinks.length
  const dateLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date())

  return (
    <div className="cw-page cw-home">
      <header className="cw-page-heading cw-home-heading">
        <div>
          <h1>{t('home')}</h1>
          <p className="cw-home-sub">{dateLabel}{person ? ' · ' + L('Welcome back, ', 'مرحبًا بعودتك، ') + (person.firstName || person.fullName.split(' ')[0]) : ''}</p>
        </div>
      </header>

      {/* Shortcuts — only when the sidebar is hidden (tablet / phone); desktop uses the sidebar. */}
      <HomeQuickAccess directoryBadge={approvalCount} />

      <section className="cw-home-feed">
      <div className="cw-section-heading cw-home-network-heading">
        <div className="cw-network-title"><h2>{L('Your network', 'شبكتك')}</h2><span className="cw-section-caption">{L('Updates from the people you work with', 'تحديثات من الأشخاص الذين تتعامل معهم')}</span></div>
        <button type="button" className="cw-follow-search" onClick={() => setFollowOpen(true)} aria-label={L('Find people to follow', 'ابحث عن أشخاص لمتابعتهم')} title={L('Find people to follow', 'ابحث عن أشخاص لمتابعتهم')}>
          <UserSearch size={19} />
        </button>
      </div>

      {/* Composer */}
      <Card className="post-card cw-feed-compose p-4 sm:p-5">
        <div ref={composerRef} className="flex items-start gap-3">
          {me && (
            <span className={cx('avatar-ring mt-0.5 shrink-0', me.isVirtual && 'sq')}>
              <span className="block rounded-full bg-white p-[1.5px] dark:bg-white/10">
                <ActorPresenceAvatar
                  name={me.displayName}
                  color={me.color}
                  size={40}
                  square={me.isVirtual}
                  actor={active}
                  photo={me.photo}
                />
              </span>
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-3">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('writePost')}
              rows={2}
              disabled={!canSend}
              className="rounded-2xl border-transparent bg-slate-500/[0.05] ring-1 ring-inset ring-slate-900/[0.06] focus:bg-white focus:ring-gate-200 dark:bg-white/5 dark:ring-white/10 dark:focus:bg-white/10"
            />
            {image && (
              <div className="relative inline-block">
                <img
                  src={image}
                  alt=""
                  className="max-h-48 rounded-2xl object-cover ring-1 ring-slate-900/5 dark:ring-white/10"
                />
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  aria-label={t('removeImage')}
                  className="absolute end-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-light backdrop-blur-sm transition hover:bg-black/70"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            {canSend ? (
              <div className="flex items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-3 dark:border-white/10">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickImage} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  aria-label={t('addImage')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2.5 py-2 text-slate-500 transition hover:bg-gate-500/10 hover:text-gate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
                >
                  <ImagePlus className="h-5 w-5" />
                </button>
                <Button onClick={submit} disabled={!body.trim() && !image} className="gap-1.5">
                  <Send className="h-4 w-4" aria-hidden /> {t('send')}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-start">{t('noPermission')}</p>
            )}
          </div>
        </div>
      </Card>

      {/* Keep the welcome in the feed before the optional news digest. */}
      {visible.length > 0 && <BusinessNewsFeed />}
      <div className="cw-post-list">
        {visible.length === 0
          ? <WelcomeFeedPost onFollow={() => setFollowOpen(true)} onWritePost={canSend ? () => composerRef.current?.querySelector('textarea')?.focus() : undefined} />
          : visible.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
      </div>
      {visible.length === 0 && <BusinessNewsFeed />}
      </section>
      <FollowSearchSheet open={followOpen} onClose={() => setFollowOpen(false)} />
    </div>
  )
}

const HOME_SHORTCUTS_BY_ID = new Map(QUICK_ACCESS_ITEMS.map(item => [item.id, item]))

/** One compact preview of the person's saved choices; never seed or mutate preferences here. */
function HomeQuickAccess({ directoryBadge }: { directoryBadge: number }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const ids = useStore(state => state.selectedQuickAccess())
  const availableIds = useStore(state => QUICK_ACCESS_ITEMS.filter(item => quickAccessAvailable(item, state)).map(item => item.id).join('|'))
  const normalId = useStore(state => state.normalId)
  const activeIdentity = useStore(state => state.active ? actorKey(state.active) : '')
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false) }, [normalId, activeIdentity])
  useEffect(() => { if (!ids.length) setOpen(false) }, [ids.length])

  const available = new Set(availableIds.split('|'))
  const selected = ids.flatMap(id => { const item = HOME_SHORTCUTS_BY_ID.get(id); return item ? [item] : [] })
  if (!selected.length) return null

  const hasMore = selected.length > 4
  const preview = hasMore ? selected.slice(0, 3) : selected
  const renderShortcut = (item: QuickAccessItem) => {
    const label = L(item.en, item.ar)
    const badge = item.id === 'directory' ? directoryBadge : 0
    const unavailable = L('Not available in this workspace', 'غير متاح في مساحة العمل الحالية')
    const content = <><item.icon size={17} strokeWidth={1.8} /><span>{label}</span>{badge > 0 && <b className="cw-shortcut-count">{badge > 99 ? '99+' : badge}</b>}</>
    return available.has(item.id)
      ? <Link key={item.id} to={item.to} className="cw-shortcut" data-shortcut-id={item.id} onClick={() => setOpen(false)} aria-label={badge ? label + ', ' + badge + ' ' + L('connection requests', 'طلبات تواصل') : label}>{content}</Link>
      : <button key={item.id} type="button" className="cw-shortcut cw-shortcut-unavailable" data-shortcut-id={item.id} disabled title={unavailable} aria-label={label + ' — ' + unavailable}>{content}<LockKeyhole size={12} /></button>
  }

  return <section className="cw-shortcuts" data-testid="home-quick-access">
    <nav className="cw-shortcut-grid" aria-label={L('Quick access', 'الوصول السريع')}>
      {preview.map(renderShortcut)}
      {hasMore && <button type="button" className="cw-shortcut cw-shortcut-more" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <span>{L('All shortcuts', 'كل الاختصارات')} <small>({selected.length})</small></span><ChevronDown size={16} />
      </button>}
    </nav>
    <Sheet open={open} onClose={() => setOpen(false)} title={L('Your shortcuts', 'اختصاراتك')} className="cw-shortcuts-sheet">
      <nav className="cw-shortcut-sheet-list" aria-label={L('All saved shortcuts', 'كل الاختصارات المحفوظة')}>
        {selected.map(renderShortcut)}
      </nav>
    </Sheet>
  </section>
}

/** Concept Note 5/17 — search personal accounts (Follow Me on) by search name and follow them. */
function FollowSearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const normals = useStore((s) => s.normals)
  const normalId = useStore((s) => s.normalId)
  const follows = useStore((s) => s.follows)
  const follow = useStore((s) => s.follow)
  const unfollow = useStore((s) => s.unfollow)
  const [q, setQ] = useState('')
  const [followFailed, setFollowFailed] = useState(false)
  const changeFollow = (id: string, following: boolean) => {
    setFollowFailed(false)
    try { following ? unfollow(id) : follow(id) }
    catch { setFollowFailed(true) }
  }
  const needle = q.trim().toLowerCase()
  const following = useMemo(() => new Set(follows.filter((f) => f.followerNormalId === normalId).map((f) => f.followeeNormalId)), [follows, normalId])
  const results = useMemo(
    () =>
      needle
        ? normals.filter((n) => n.id !== normalId && n.followMe && (n.searchName || n.fullName).toLowerCase().includes(needle)).slice(0, 30)
        : [],
    [normals, normalId, needle],
  )
  return (
    <Sheet open={open} onClose={() => { setQ(''); setFollowFailed(false); onClose() }} title={L('Follow people', 'متابعة الأشخاص')}>
      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Search by name…', 'ابحث بالاسم…')} className="ps-9" />
        </div>
        <p className="text-[11px] text-slate-500">{CONCEPT_18_ENABLED ? L('Only personal accounts that turned on “Follow Me” appear. Following adds new posts from now on; unfollowing keeps posts already received.', 'تظهر فقط الحسابات الشخصية التي فعّلت «تابعني». تصلك المنشورات الجديدة من وقت المتابعة؛ وإلغاء المتابعة يُبقي المنشورات التي استلمتها.') : L('Only personal accounts that turned on “Follow Me” appear. Following someone adds their posts to your Home.', 'تظهر فقط الحسابات الشخصية التي فعّلت «تابعني». متابعة شخص تضيف منشوراته إلى صفحتك الرئيسية.')}</p>
        {followFailed && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{L('We couldn’t save this change on your device. Please try again.', 'تعذّر حفظ هذا التغيير على جهازك. يُرجى المحاولة مرة أخرى.')}</p>}
        {needle && results.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{L('No one matches that name.', 'لا يوجد من يطابق هذا الاسم.')}</p>}
        <ul className="cw-follow-list">
          {results.map((n) => {
            const on = following.has(n.id)
            return (
              <li key={n.id}>
                <ActorPresenceAvatar name={n.fullName} color={n.avatarColor} size={36} actor={{ kind: 'normal', normalId: n.id }} photo={n.photo} />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{n.searchName || n.fullName}</strong>
                </span>
                <Button size="sm" variant={on ? 'secondary' : 'primary'} onClick={() => changeFollow(n.id, on)}>
                  {on ? <><UserCheck size={14} /> {L('Following', 'تتابعه')}</> : <><UserPlus size={14} /> {L('Follow', 'متابعة')}</>}
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}

