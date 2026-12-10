import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { MessageCircle, Send, ImagePlus, X, ArrowUpRight, ChevronDown, WalletCards, Building2, Users, Briefcase, Bell, Mail, CheckCircle2, UserSearch, UserPlus, UserCheck, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useResolveActor } from '@/components/identity'
import { AccountSwitcher, PresenceAvatar } from '@/components/AccountSwitcher'
import './classic-workspace.css'
import { useMyInbox, useFeed } from '@/lib/userScope'
import { PostCard } from '@/components/PostCard'
import { BusinessNewsFeed } from '@/components/BusinessNewsFeed'

import { cx, Button, Card, Textarea, EmptyState, Sheet, Input } from '@/ui/primitives'

export function Home() {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const active = useStore((s) => s.active)
  const person = useStore((s) => s.currentNormal())
  const can = useStore((s) => s.can)
  const addPost = useStore((s) => s.addPost)
  const presenceOf = useStore((s) => s.presenceOf)
  const resolve = useResolveActor()
  const inbox = useMyInbox()

  const canSend = can('post.send')
  const me = active ? resolve(active) : null

  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [followOpen, setFollowOpen] = useState(false)
  const [body, setBody] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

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
  const attentionCount = inbox.unreadMessages + inbox.nonReactedNotes.length + approvalCount
  const dateLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date())

  return (
    <div className="cw-page cw-home">
      <header className="cw-page-heading cw-home-heading">
        <div>
          <h1>{t('home')}</h1>
          <p className="cw-home-sub">{dateLabel}{person ? ' · ' + L('Welcome back, ', 'مرحبًا بعودتك، ') + (person.firstName || person.fullName.split(' ')[0]) : ''}</p>
        </div>
        <div className="cw-home-tools">
        <button type="button" className="cw-follow-search" onClick={() => setFollowOpen(true)} aria-label={L('Find people to follow', 'ابحث عن أشخاص لمتابعتهم')} title={L('Find people to follow', 'ابحث عن أشخاص لمتابعتهم')}>
          <UserSearch size={19} />
        </button>
        {me && <button type="button" className="cw-identity" onClick={() => setSwitcherOpen(true)} aria-label={L('Switch identity', 'تبديل الهوية')}>
          <PresenceAvatar name={me.displayName} color={me.color} size={34} square={me.isVirtual} presence={active ? presenceOf(active) : 'active'} photo={me.photo} />
          <span><strong>{me.displayName}</strong><small>{me.isVirtual ? L('Organization workspace', 'مساحة عمل الجهة') : L('Personal workspace', 'مساحة العمل الشخصية')}</small></span>
          <ChevronDown size={16} />
        </button>}
        </div>
      </header>

      <section className="cw-shortcuts" aria-label={L('Quick access', 'وصول سريع')}>
        <div className="cw-section-heading"><h2>{L('Quick access', 'وصول سريع')}</h2><Link to="/tools">{L('All tools', 'كل الأدوات')}<ArrowUpRight size={15} /></Link></div>
        <div className="cw-shortcut-grid">
          {[
            { to: '/tools/wallet', icon: WalletCards, label: L('Identity wallet', 'محفظة الهوية') },
            { to: '/settings/entities', icon: Building2, label: L('Organizations', 'المؤسسات') },
            { to: '/directory', icon: Users, label: L('Your directory', 'دليلك') },
            { to: '/tools/vacancies', icon: Briefcase, label: L('Opportunities', 'الفرص') },
          ].map(({ to, icon: Icon, label }) => <Link key={to} to={to}><span><Icon size={21} /></span><strong>{label}</strong><ArrowUpRight size={15} /></Link>)}
        </div>
      </section>

      <section className="cw-attention" aria-label={L('Needs your attention', 'يحتاج انتباهك')}>
        <div className="cw-section-heading"><h2>{L('Needs your attention', 'يحتاج انتباهك')}</h2>{attentionCount === 0 && <span className="cw-caught-up"><CheckCircle2 size={15} />{L('All caught up', 'كل شيء مُنجز')}</span>}</div>
        <div className="cw-attention-grid">
          <Link to="/messages"><Mail size={20} /><span><strong>{t('messages')}</strong><small>{L('Unread messages', 'رسائل غير مقروءة')}</small></span><b data-active={inbox.unreadMessages > 0}>{inbox.unreadMessages}</b></Link>
          <Link to="/notifications"><Bell size={20} /><span><strong>{t('notification')}</strong><small>{L('Awaiting your response', 'بانتظار ردك')}</small></span><b data-active={inbox.nonReactedNotes.length > 0}>{inbox.nonReactedNotes.length}</b></Link>
          <Link to="/directory"><Users size={20} /><span><strong>{L('Connection requests', 'طلبات التواصل')}</strong><small>{L('Contacts & role links', 'جهات الاتصال وروابط الأدوار')}</small></span><b data-active={approvalCount > 0}>{approvalCount}</b></Link>
        </div>
      </section>

      <section className="cw-home-feed">
      <div className="cw-section-heading"><h2>{L('Your network', 'شبكتك')}</h2><span className="cw-section-caption">{L('Updates from the people you work with', 'تحديثات من الأشخاص الذين تتعامل معهم')}</span></div>

      {/* Composer */}
      <Card className="post-card cw-feed-compose p-4 sm:p-5">
        <div className="flex items-start gap-3">
          {me && (
            <span className={cx('avatar-ring mt-0.5 shrink-0', me.isVirtual && 'sq')}>
              <span className="block rounded-full bg-white p-[1.5px] dark:bg-white/10">
                <PresenceAvatar
                  name={me.displayName}
                  color={me.color}
                  size={40}
                  square={me.isVirtual}
                  presence={active ? presenceOf(active) : 'active'}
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

      {/* Business News service feed (opt-in; renders nothing when off) */}
      <BusinessNewsFeed />

      {/* Feed */}
      {visible.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="w-7 h-7" />}
          title={t('empty')}
          subtitle={t('feed')}
        />
      ) : (
        <div className="cw-post-list">
          {visible.map((p, i) => (
            <PostCard key={p.id} post={p} index={i} />
          ))}
        </div>
      )}
      </section>
      <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
      <FollowSearchSheet open={followOpen} onClose={() => setFollowOpen(false)} />
    </div>
  )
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
    <Sheet open={open} onClose={() => { setQ(''); onClose() }} title={L('Follow people', 'متابعة الأشخاص')}>
      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Search by name…', 'ابحث بالاسم…')} className="ps-9" />
        </div>
        <p className="text-[11px] text-slate-500">{L('Only personal accounts that turned on “Follow Me” appear. Following someone adds their posts to your Home.', 'تظهر فقط الحسابات الشخصية التي فعّلت «تابعني». متابعة شخص تضيف منشوراته إلى صفحتك الرئيسية.')}</p>
        {needle && results.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{L('No one matches that name.', 'لا يوجد من يطابق هذا الاسم.')}</p>}
        <ul className="cw-follow-list">
          {results.map((n) => {
            const on = following.has(n.id)
            return (
              <li key={n.id}>
                <PresenceAvatar name={n.fullName} color={n.avatarColor} size={36} presence="active" photo={n.photo} />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{n.searchName || n.fullName}</strong>
                </span>
                <Button size="sm" variant={on ? 'secondary' : 'primary'} onClick={() => (on ? unfollow(n.id) : follow(n.id))}>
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

