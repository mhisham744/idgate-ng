import { useState } from 'react'
import type { ReactNode } from 'react'
import { MessageCircle, Forward, Bookmark, Send, ThumbsUp, ThumbsDown, Smile, Frown, Trash2, Repeat2, Mail, CornerDownRight } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey, relativeTime } from '@/lib/identity'
import { validAdvertisingMedia } from '@/lib/advertising'
import { useResolveActor } from '@/components/identity'
import { PresenceAvatar } from '@/components/AccountSwitcher'
import { LinkCard } from '@/components/LinkCard'
import { MessageComposer } from '@/components/MessageComposer'
import type { ActorRef, Post, PostComment, ReactionKind } from '@/types'
import type { AdvertisingPost } from '@/types/advertising'
import { REACTION_ORDER } from '@/types'
import { cx, Button, Card, Textarea, Sheet, Modal } from '@/ui/primitives'

/** Reaction kind → lucide line icon. */
const REACT_ICON: Record<ReactionKind, typeof ThumbsUp> = { up: ThumbsUp, down: ThumbsDown, happy: Smile, sad: Frown }
const isPositive = (k: ReactionKind) => k === 'up' || k === 'happy'

/** Render post body with bare URLs turned into tidy truncated links. */
export function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g)
  return (
    <>
      {parts.map((part, i) => {
        if (!/^https?:\/\//.test(part)) return <span key={i}>{part}</span>
        const m = part.match(/[).,!?;:\]]+$/)
        const url = m ? part.slice(0, part.length - m[0].length) : part
        const tail = m ? m[0] : ''
        return (
          <span key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer" dir="ltr" className="font-medium text-gate-700 underline decoration-gate-300 underline-offset-2 hover:text-gate-800">
              {prettyUrl(url)}
            </a>
            {tail}
          </span>
        )
      })}
    </>
  )
}

function prettyUrl(url: string): string {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    return u.pathname.length > 1 ? `${host}${u.pathname.length > 16 ? u.pathname.slice(0, 16) + '…' : u.pathname}` : host
  } catch {
    return url.length > 40 ? url.slice(0, 40) + '…' : url
  }
}

/** The ONE identity line for a post author: search name (personal) or full address (virtual). */
function useIdentityLine() {
  const resolve = useResolveActor()
  return (ref: ActorRef) => {
    const r = resolve(ref)
    return { r, line: r.isVirtual ? r.address || r.displayName : r.searchName || r.displayName }
  }
}

/** A feed post: author, body, media, reactions, comments (with replies), share/forward, save, delete. */
export function PostCard({ post, index = 0 }: { post: Post; index?: number }) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const can = useStore((s) => s.can)
  const myActorKeys = useStore((s) => s.myActorKeys)
  const reactPost = useStore((s) => s.reactPost)
  const savePost = useStore((s) => s.savePost)
  const deletePost = useStore((s) => s.deletePost)
  const sharePost = useStore((s) => s.sharePost)
  const commentPost = useStore((s) => s.commentPost)
  const reactComment = useStore((s) => s.reactComment)
  const presenceOf = useStore((s) => s.presenceOf)
  const identity = useIdentityLine()
  const { r: ra, line: authorLine } = identity(post.author)

  const [open, setOpen] = useState(false)
  const [comment, setComment] = useState('')
  const [replyTo, setReplyTo] = useState<PostComment | null>(null)
  const [forwardOpen, setForwardOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const [messageOpen, setMessageOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const meKey = active ? actorKey(active) : ''
  const myReaction = meKey ? post.reactionsBy?.[meKey] : undefined
  const saved = meKey ? post.savedBy.includes(meKey) : false
  const isCreator = myActorKeys().includes(actorKey(post.author))
  const canComment = can('post.comment')
  const canShare = can('post.forward') && can('post.send')
  const canMessage = can('post.forward') && can('msg.send')
  const canSave = can('post.save')

  const submitComment = () => {
    const text = comment.trim()
    if (!text || !canComment) return
    commentPost(post.id, text, replyTo?.id)
    setComment('')
    setReplyTo(null)
  }

  const topLevel = post.comments.filter((c) => !c.parentId || !post.comments.some((p) => p.id === c.parentId))
  const repliesOf = (id: string) => post.comments.filter((c) => c.parentId === id)

  const original = post.sharedFrom
  const messageBody = (() => {
    const src = original ?? { author: post.author, body: post.body, link: post.link, createdAt: post.createdAt }
    const who = identity(src.author).line
    return `${who}:\n${src.body}${src.link ? `\n\n${src.link.title}\n${src.link.url}` : ''}`
  })()

  const renderComment = (c: PostComment, depth: number) => {
    const { r: rc, line } = identity(c.author)
    const mineReaction = meKey ? c.reactionsBy?.[meKey] : undefined
    return (
      <div key={c.id} className={cx('cw-comment', depth > 0 && 'cw-comment-reply')}>
        <div className="flex items-start gap-2.5">
          <PresenceAvatar name={rc.displayName} color={rc.color} size={depth ? 24 : 28} square={rc.isVirtual} presence={presenceOf(c.author)} photo={rc.photo} />
          <div className="min-w-0 flex-1">
            <div className="cw-comment-bubble">
              <div className="cw-comment-author"><bdi>{line}</bdi></div>
              <p className="whitespace-pre-wrap text-sm text-slate-700 text-start [overflow-wrap:anywhere]">{c.body}</p>
            </div>
            <div className="cw-comment-meta">
              <span>{relativeTime(c.createdAt, lang)}</span>
              {canComment && depth === 0 && (
                <button type="button" onClick={() => { setReplyTo(c); setOpen(true) }} className="cw-comment-reply-btn">
                  {L('Reply', 'رد')}
                </button>
              )}
              <Reactions reactionsBy={c.reactionsBy} mine={mineReaction} onReact={(kind) => reactComment(post.id, c.id, kind)} compact />
            </div>
          </div>
        </div>
        {depth === 0 && repliesOf(c.id).map((r) => renderComment(r, 1))}
      </div>
    )
  }

  return (
    <Card className="post-card cw-post p-4 sm:p-5 space-y-3.5" style={{ animationDelay: `${index * 40}ms` }}>
      {/* Author — shown ONCE: search name (personal) / full address (virtual). */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className={cx('avatar-ring shrink-0', ra.isVirtual && 'sq')}>
            <span className="block rounded-full bg-white p-[1.5px] dark:bg-white/10">
              <PresenceAvatar name={ra.displayName} color={ra.color} size={44} square={ra.isVirtual} presence={presenceOf(post.author)} photo={ra.photo} />
            </span>
          </span>
          <div className="min-w-0">
            <div className={cx('truncate leading-tight text-slate-800', ra.isVirtual ? 'font-address text-[13px] font-semibold text-gate-800' : 'text-[15px] font-semibold')}>
              <bdi>{authorLine}</bdi>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="tabular-nums">{relativeTime(post.createdAt, lang)}</span>
              {original && <span className="inline-flex items-center gap-1"><Repeat2 size={12} /> {L('shared a post', 'شارك منشورًا')}</span>}
            </div>
          </div>
        </div>
        {isCreator && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="cw-post-delete" aria-label={L('Delete post', 'حذف المنشور')} title={L('Delete post', 'حذف المنشور')}>
            <Trash2 size={16} />
          </button>
        )}
      </div>

      {post.body && (
        <p className="text-[15px] leading-[1.6] text-slate-700 whitespace-pre-wrap text-start [overflow-wrap:anywhere]">
          <Linkify text={post.body} />
        </p>
      )}
      {post.advertising && <div className="inline-flex rounded-md bg-gate-50 px-2 py-1 text-[10px] font-semibold text-gate-700">{post.advertising.type === 'publishing' ? L('Publishing', 'نشر') : L('Advertising', 'إعلان')}</div>}
      {post.advertising && <AdvertisingAttachment data={post.advertising} />}

      {original && <EmbeddedPost source={original} />}
      {!original && post.link && <LinkCard link={post.link} />}
      {!original && post.image && (
        <img src={post.image} alt={L('Attached image', 'صورة مرفقة')} className="max-h-80 w-full rounded-2xl object-cover ring-1 ring-slate-900/5 dark:ring-white/10" />
      )}

      <div className="cw-post-actions">
        <Reactions reactionsBy={post.reactionsBy} mine={myReaction} onReact={(kind) => reactPost(post.id, kind)} />
        <ActionButton
          active={open}
          onClick={() => setOpen((v) => !v)}
          icon={<MessageCircle className="w-4 h-4" aria-hidden />}
          label={String(post.comments.length)}
          ariaLabel={t('comments')}
          activeClass="text-gate-700 bg-gate-500/10"
        />
        <ActionButton
          onClick={() => setForwardOpen(true)}
          disabled={!canShare && !canMessage}
          icon={<Forward className="w-4 h-4" aria-hidden />}
          label={t('forward')}
          ariaLabel={t('forward')}
        />
        <div className="flex-1" />
        <ActionButton
          active={saved}
          disabled={!canSave}
          onClick={() => savePost(post.id)}
          ariaLabel={saved ? L('Saved to Post Store — tap to remove', 'محفوظ في مخزن المنشورات — اضغط للإزالة') : L('Save to Post Store', 'حفظ في مخزن المنشورات')}
          label={saved ? t('saved') : t('save')}
          icon={<Bookmark className={cx('w-4 h-4', saved && 'fill-current')} aria-hidden />}
          activeClass="text-gate-700 bg-gate-500/10"
        />
      </div>

      {open && (
        <div className="space-y-3 border-t border-slate-900/5 pt-3 dark:border-white/10">
          {post.comments.length === 0 ? (
            <p className="text-xs text-slate-500 text-start">{L('No comments yet.', 'لا توجد تعليقات بعد.')}</p>
          ) : (
            <div className="space-y-3">{topLevel.map((c) => renderComment(c, 0))}</div>
          )}
          {canComment ? (
            <div className="space-y-1.5">
              {replyTo && (
                <div className="cw-replying">
                  <CornerDownRight size={13} />
                  <span>{L('Replying to', 'رد على')} <bdi className="font-semibold">{identity(replyTo.author).line}</bdi></span>
                  <button type="button" onClick={() => setReplyTo(null)}>{t('cancel')}</button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment() } }}
                  placeholder={replyTo ? L('Write a reply…', 'اكتب ردًا…') : t('writeComment')}
                  rows={1}
                  className="flex-1"
                />
                <Button variant="secondary" size="sm" onClick={submitComment} disabled={!comment.trim()} aria-label={t('send')}>
                  <Send className="w-4 h-4" aria-hidden />
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 text-start">{t('noPermission')}</p>
          )}
        </div>
      )}

      {/* Forward → choose Share now / Message */}
      <Sheet open={forwardOpen} onClose={() => setForwardOpen(false)} title={t('forward')}>
        <div className="grid gap-2 py-1">
          <button type="button" disabled={!canShare || !!original?.removed} onClick={() => { setForwardOpen(false); setShareNote(''); setShareOpen(true) }} className="cw-forward-option">
            <Repeat2 size={20} />
            <span><strong>{L('Share now', 'مشاركة الآن')}</strong><small>{L('Re-post it from your account, with your own comment.', 'أعد نشره من حسابك مع تعليقك.')}</small></span>
          </button>
          <button type="button" disabled={!canMessage} onClick={() => { setForwardOpen(false); setMessageOpen(true) }} className="cw-forward-option">
            <Mail size={20} />
            <span><strong>{L('Message', 'رسالة')}</strong><small>{L('Send it as a message to people, groups or nodes in your directory.', 'أرسله كرسالة إلى أشخاص أو مجموعات أو عُقد من دليلك.')}</small></span>
          </button>
        </div>
      </Sheet>

      <Sheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={L('Share now', 'مشاركة الآن')}
        footer={
          <Button full disabled={!canShare} onClick={() => { sharePost(post.id, shareNote); setShareOpen(false) }}>
            <Repeat2 size={16} /> {L('Share', 'مشاركة')}
          </Button>
        }
      >
        <div className="space-y-3">
          <Textarea autoFocus rows={3} value={shareNote} onChange={(e) => setShareNote(e.target.value)} placeholder={L('Add a comment (optional)…', 'أضف تعليقًا (اختياري)…')} />
          <EmbeddedPost source={original ?? { postId: post.id, author: post.author, body: post.body, link: post.link, createdAt: post.createdAt }} />
          {post.audience && post.audience.length > 0 && (
            <p className="text-[11px] text-slate-500">{L('This post has a limited audience; your share keeps the same audience.', 'لهذا المنشور جمهور محدود؛ وتحتفظ مشاركتك بنفس الجمهور.')}</p>
          )}
        </div>
      </Sheet>

      {messageOpen && active && (
        <MessageComposer
          mode="new"
          me={active}
          title={L('Send post as a message', 'إرسال المنشور كرسالة')}
          prefill={{ subject: L('Shared post', 'منشور مُشارك'), body: messageBody }}
          onClose={() => setMessageOpen(false)}
        />
      )}

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <div className="space-y-4">
          <div className="text-base font-semibold text-slate-800">{L('Delete this post?', 'حذف هذا المنشور؟')}</div>
          <p className="text-sm text-slate-500">{L('It disappears for you and for everyone who received it. This cannot be undone.', 'سيختفي لديك ولدى كل من استلمه. لا يمكن التراجع.')}</p>
          <div className="flex gap-2">
            <Button variant="ghost" full onClick={() => setConfirmDelete(false)}>{t('cancel')}</Button>
            <Button variant="danger" full onClick={() => { deletePost(post.id); setConfirmDelete(false) }}>
              <Trash2 size={15} /> {t('delete')}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}

function AdvertisingAttachment({ data }: { data: AdvertisingPost }) {
  const { isRtl } = useLang(), media = data.media
  if (!media || !validAdvertisingMedia(media)) return null
  return media.kind === 'video'
    ? <video src={media.url} controls playsInline preload="metadata" aria-label={isRtl ? 'فيديو المنشور' : 'Post video'} className="block max-h-96 w-full rounded-2xl bg-slate-100 object-contain" />
    : <img src={media.url} alt={data.title} loading="lazy" className="block max-h-96 w-full rounded-2xl bg-slate-100 object-contain" />
}

/** The original post inside a share. */
function EmbeddedPost({ source }: { source: NonNullable<Post['sharedFrom']> }) {
  const { lang, isRtl } = useLang()
  const identity = useIdentityLine()
  // Image comes from the live original (binaries are never copied into shares).
  const live = useStore((s) => s.posts.find((p) => p.id === source.postId))
  const { r, line } = identity(source.author)
  if (source.removed) {
    return <div className="cw-embedded-post cw-embedded-removed">{isRtl ? 'حذف صاحب المنشور الأصلي هذا المنشور.' : 'The original post was deleted by its creator.'}</div>
  }
  const image = source.image ?? live?.image
  return (
    <div className="cw-embedded-post">
      <div className="flex items-center gap-2 min-w-0">
        <PresenceAvatar name={r.displayName} color={r.color} size={26} square={r.isVirtual} presence="active" photo={r.photo} />
        <div className="min-w-0">
          <div className={cx('truncate text-[12px] font-semibold', r.isVirtual ? 'font-address text-gate-800' : 'text-slate-800')}><bdi>{line}</bdi></div>
          <div className="text-[10px] text-slate-500">{relativeTime(source.createdAt, lang)}</div>
        </div>
      </div>
      {source.body && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 [overflow-wrap:anywhere]"><Linkify text={source.body} /></p>}
      {source.link && <div className="mt-2"><LinkCard link={source.link} /></div>}
      {live?.advertising && <div className="mt-2"><AdvertisingAttachment data={live.advertising} /></div>}
      {image && <img src={image} alt={isRtl ? 'صورة مرفقة' : 'Attached image'} className="mt-2 max-h-56 w-full rounded-xl object-cover" />}
    </div>
  )
}

function ActionButton({
  icon,
  label,
  ariaLabel,
  active,
  disabled,
  onClick,
  activeClass = 'text-gate-600',
}: {
  icon: ReactNode
  label?: string
  ariaLabel?: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  activeClass?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={cx(
        'inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2.5 py-2 text-xs font-medium transition active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
        disabled ? 'text-slate-300 cursor-not-allowed' : active ? activeClass : 'text-slate-500 hover:bg-slate-500/10',
      )}
    >
      {icon}
      {label != null && <span className="cw-action-label">{label}</span>}
    </button>
  )
}

/** Compact 4-way reaction control used on posts and comments. */
function Reactions({ reactionsBy, mine, onReact, compact }: { reactionsBy: Record<string, ReactionKind>; mine?: ReactionKind; onReact: (kind: ReactionKind) => void; compact?: boolean }) {
  const { t } = useLang()
  const values = Object.values(reactionsBy ?? {})
  const label = (kind: ReactionKind): string =>
    kind === 'up' ? t('reactLike') : kind === 'down' ? t('reactDislike') : kind === 'happy' ? t('reactHappy') : t('reactSad')
  return (
    <div role="group" aria-label={t('reactions')} className={cx('cw-reactions', compact && 'cw-reactions-compact')}>
      {REACTION_ORDER.map((kind) => {
        const Icon = REACT_ICON[kind]
        const count = values.filter((v) => v === kind).length
        const isActive = mine === kind
        const pos = isPositive(kind)
        return (
          <button
            key={kind}
            type="button"
            onClick={() => onReact(kind)}
            aria-label={label(kind)}
            aria-pressed={isActive}
            title={label(kind)}
            className={cx(
              'inline-flex items-center gap-1 rounded-full font-semibold transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400',
              compact ? 'min-h-[26px] px-1.5 py-0.5 text-[11px]' : 'min-h-[30px] px-2 py-1 text-xs',
              isActive
                ? pos
                  ? 'bg-white text-gate-700 shadow-sm ring-1 ring-gate-200 dark:bg-white/10'
                  : 'bg-white text-rose-600 shadow-sm ring-1 ring-rose-200 dark:bg-white/10 dark:text-rose-400'
                : 'text-slate-500 hover:text-slate-700',
            )}
          >
            <Icon className={cx(compact ? 'h-3.5 w-3.5' : 'h-4 w-4', isActive && (pos ? 'fill-gate-500/15' : 'fill-rose-500/15'))} strokeWidth={isActive ? 2.3 : 2} aria-hidden />
            {count > 0 && <span className="tabular-nums leading-none">{count}</span>}
          </button>
        )
      })}
    </div>
  )
}
