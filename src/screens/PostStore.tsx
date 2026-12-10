import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bookmark, Search } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey } from '@/lib/identity'
import { PostCard } from '@/components/PostCard'
import { EmptyState, Button, Input } from '@/ui/primitives'
import './classic-workspace.css'

/** Concept Note 5/17 — Settings › Post Store: posts saved by the active identity. */
export function PostStore() {
  const navigate = useNavigate()
  const { t, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const posts = useStore((s) => s.posts)
  const [q, setQ] = useState('')
  const meKey = active ? actorKey(active) : ''
  const needle = q.trim().toLowerCase()

  const saved = useMemo(
    () =>
      posts
        .filter((p) => meKey && p.savedBy.includes(meKey))
        .filter((p) => !needle || p.body.toLowerCase().includes(needle) || (p.sharedFrom?.body ?? '').toLowerCase().includes(needle))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [posts, meKey, needle],
  )

  return (
    <div className="cw-page cw-post-store space-y-4">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="self-start">
        <ArrowLeft size={16} className={isRtl ? 'rotate-180 me-1.5' : 'me-1.5'} />
        {t('back')}
      </Button>
      <header className="cw-page-heading cw-home-heading">
        <div>
          <h1>{t('postStore')}</h1>
          <p className="cw-home-sub">{L('Posts you saved from Home, for the identity you are acting as. Tap Saved on a post to remove it.', 'المنشورات التي حفظتها من الرئيسية للهوية التي تعمل بها. اضغط «محفوظ» على المنشور لإزالته.')}</p>
        </div>
      </header>
      <div className="relative max-w-xl">
        <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Search saved posts…', 'ابحث في المنشورات المحفوظة…')} className="ps-9" />
      </div>
      {saved.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-7 w-7" />}
          title={needle ? L('No saved post matches.', 'لا يوجد منشور محفوظ مطابق.') : L('No saved posts yet', 'لا توجد منشورات محفوظة بعد')}
          subtitle={needle ? undefined : L('Use Save on any post in Home to keep it here.', 'استخدم «حفظ» على أي منشور في الرئيسية للاحتفاظ به هنا.')}
        />
      ) : (
        <div className="cw-post-list">
          {saved.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
        </div>
      )}
    </div>
  )
}
