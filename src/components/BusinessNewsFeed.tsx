import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, ExternalLink, RefreshCw, SlidersHorizontal, Power, Share2, Send } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorKey, relativeTime } from '@/lib/identity'
import { useActiveNewsContext, useEgyptNews } from '@/lib/news'
import type { NewsItem } from '@/lib/news'
import { INDUSTRY_LABELS } from '@/data/reference'
import { Button, Chip, Sheet, Textarea } from '@/ui/primitives'
import './BusinessNewsFeed.css'

/** Optional, identity-aware digest. Publisher images are logos, not article photography. */
export function BusinessNewsFeed() {
  const nav = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const listId = useId()

  const prefs = useStore((s) => s.newsFeed())
  // Unified news stays a single group; active-account news sits inline with the feed.
  const boxed = useStore((s) => s.inboxScope()) === 'unified'
  const personId = useStore((s) => s.normalId)
  const activeIdentity = useStore((s) => s.active ? actorKey(s.active) : '')
  const setNewsFeedScope = useStore((s) => s.setNewsFeedScope)
  const setNewsFeedEnabled = useStore((s) => s.setNewsFeedEnabled)
  const addPost = useStore((s) => s.addPost)
  const canShare = useStore((s) => s.can('post.send'))
  const ctx = useActiveNewsContext()
  const { state, refresh } = useEgyptNews({ enabled: prefs.enabled, scope: prefs.scope, lang, ctx })

  const [expanded, setExpanded] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [shareItem, setShareItem] = useState<NewsItem | null>(null)
  const [shareText, setShareText] = useState('')

  useEffect(() => {
    setPrefsOpen(false)
    setShareItem(null)
    setShareText('')
  }, [personId, activeIdentity])

  useEffect(() => {
    setExpanded(false)
  }, [personId, activeIdentity, prefs.scope, lang])

  if (!prefs.enabled) return null

  const contextLabel =
    prefs.scope === 'all'
      ? t('newsScopeAll')
      : ctx.industry
        ? (isRtl ? INDUSTRY_LABELS[ctx.industry].ar : INDUSTRY_LABELS[ctx.industry].en)
        : L('General business', 'أعمال عامة')

  const openShare = (item: NewsItem) => {
    if (!useStore.getState().can('post.send')) return
    setShareText('')
    setShareItem(item)
  }
  const submitShare = () => {
    const current = useStore.getState()
    if (!shareItem || !current.can('post.send') || current.normalId !== personId ||
      (current.active ? actorKey(current.active) : '') !== activeIdentity) return
    // Keep the link structured; do not append a raw URL to the caption.
    addPost(shareText.trim(), 'news', undefined, undefined, {
      url: shareItem.link,
      title: shareItem.title,
      source: shareItem.source,
      image: shareItem.image,
      domain: shareItem.domain,
    })
    setShareItem(null)
    setShareText('')
  }

  const items = state.status === 'ready' ? state.items.slice(0, 5) : []
  const shownItems = expanded ? items : items.slice(0, 2)
  const isLoading = state.status === 'loading' || state.status === 'idle'
  const statusMsg = isLoading
    ? t('newsLoading')
    : state.status === 'unavailable'
      ? t('newsUnavailable')
      : state.status === 'empty'
        ? t('newsEmpty')
        : null

  return (
    <section
      className={'news-digest news-digest-' + (boxed ? 'unified' : 'active')}
      data-mode={boxed ? 'unified' : 'active'}
      aria-label={t('bizNewsSource')}
    >
      <header className="news-digest-header">
        <div className="news-digest-heading">
          <h2>{t('bizNewsSource')}</h2>
          <p>
            {contextLabel}
            {ctx.isVirtual && ctx.company ? ' · ' + ctx.company : ''}
          </p>
        </div>
        <div className="news-digest-controls">
          <IconButton onClick={refresh} label={t('newsRefresh')} disabled={isLoading}>
            <RefreshCw size={16} aria-hidden />
          </IconButton>
          <IconButton onClick={() => setPrefsOpen(true)} label={t('newsPrefs')}>
            <SlidersHorizontal size={16} aria-hidden />
          </IconButton>
        </div>
      </header>

      {statusMsg && <p className="news-digest-status" role="status">{statusMsg}</p>}
      {state.status === 'ready' && (
        <>
          <ul id={listId} className="news-digest-list">
            {shownItems.map((item, index) => (
              <li key={item.id} className={'news-digest-story' + (index === 0 ? ' news-digest-lead' : '')}>
                <NewsRow item={item} onShare={openShare} canShare={canShare} lang={lang} t={t} />
              </li>
            ))}
          </ul>
          {items.length > 2 && (
            <button
              type="button"
              className="news-digest-expand"
              aria-expanded={expanded}
              aria-controls={listId}
              aria-label={expanded ? L('Show less', 'عرض أقل') : L('Show all', 'عرض الكل')}
              onClick={() => setExpanded((value) => !value)}
            >
              <span>{expanded ? L('Show less', 'عرض أقل') : L('Show all', 'عرض الكل')}</span>
              {!expanded && <span className="news-digest-total" aria-hidden>{items.length}</span>}
              {expanded ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
            </button>
          )}
        </>
      )}

      <Sheet
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        title={t('newsShareTitle')}
        className="news-digest-sheet"
        footer={
          <Button full onClick={submitShare} disabled={!canShare}>
            <Send size={16} aria-hidden />
            {t('newsSharePost')}
          </Button>
        }
      >
        <div className="news-digest-share">
          {shareItem && (
            <div className="news-digest-preview">
              <p className="news-digest-preview-source">
                <span>{shareItem.source}</span>
                {shareItem.domain && <span>{shareItem.domain}</span>}
              </p>
              <p className="news-digest-preview-title">{shareItem.title}</p>
            </div>
          )}
          <Textarea
            value={shareText}
            onChange={(e) => setShareText(e.target.value)}
            rows={4}
            placeholder={t('newsShareCaption')}
            aria-label={t('newsShareCaption')}
            disabled={!canShare}
          />
          <p className="news-digest-hint">{canShare ? t('newsShareHint') : t('noPermission')}</p>
        </div>
      </Sheet>

      <Sheet open={prefsOpen} onClose={() => setPrefsOpen(false)} title={t('bizNewsSource')} className="news-digest-sheet">
        <div className="news-digest-preferences">
          <div>
            <h3>{t('newsRelevance')}</h3>
            <p className="news-digest-hint">{t('businessNewsDesc')}</p>
            <div className="news-digest-scopes">
              <Chip active={prefs.scope === 'auto'} onClick={() => setNewsFeedScope('auto')}>
                {t('newsScopeAuto')}
              </Chip>
              <Chip active={prefs.scope === 'all'} onClick={() => setNewsFeedScope('all')}>
                {t('newsScopeAll')}
              </Chip>
            </div>
            {prefs.scope === 'auto' && (
              <p className="news-digest-hint">
                {L('Now showing: ', 'يظهر الآن: ')}
                {contextLabel}
                {ctx.isVirtual && ctx.company ? ' · ' + ctx.company : ''}
              </p>
            )}
          </div>
          <div className="news-digest-preference-actions">
            <Button
              variant="secondary"
              full
              onClick={() => {
                setPrefsOpen(false)
                nav('/settings')
              }}
            >
              {t('newsOpenSettings')}
            </Button>
            <Button
              variant="ghost"
              full
              onClick={() => {
                setNewsFeedEnabled(false)
                setPrefsOpen(false)
              }}
            >
              <Power size={16} aria-hidden />
              {t('newsTurnOff')}
            </Button>
          </div>
        </div>
      </Sheet>
    </section>
  )
}

function NewsRow({
  item,
  onShare,
  canShare,
  lang,
  t,
}: {
  item: NewsItem
  onShare: (item: NewsItem) => void
  canShare: boolean
  lang: 'en' | 'ar'
  t: (key: string) => string
}) {
  return (
    <>
      <div className="news-digest-story-copy">
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="news-digest-link">
          <h3>{item.title} <ExternalLink size={13} aria-hidden /></h3>
        </a>
        <div className="news-digest-meta">
          <span className="news-digest-source">{item.source}</span>
          {item.publishedAt && <time dateTime={item.publishedAt}>{relativeTime(item.publishedAt, lang)}</time>}
        </div>
      </div>
      {canShare && (
        <IconButton onClick={() => onShare(item)} label={t('newsShare')}>
          <Share2 size={16} aria-hidden />
        </IconButton>
      )}
    </>
  )
}

function IconButton({
  onClick,
  label,
  children,
  disabled,
}: {
  onClick: () => void
  label: string
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} disabled={disabled} className="news-digest-icon">
      {children}
    </button>
  )
}
