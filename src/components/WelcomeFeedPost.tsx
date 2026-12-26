import { PenLine, UserPlus } from 'lucide-react'
import { useLang } from '@/i18n'
import { BrandMark } from '@/components/Brand'
import { Button } from '@/ui/primitives'
import './welcome-feed-post.css'

/** Editorial welcome content: never inserted into the account's posts or activity. */
export function WelcomeFeedPost({ onFollow, onWritePost }: { onFollow: () => void; onWritePost?: () => void }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en

  return <article className="glass-card post-card cw-post welcome-feed-post" data-testid="welcome-feed-post" aria-label={L('Welcome post from IDGate', 'منشور ترحيبي من IDGate')}>
    <header className="welcome-feed-author">
      <span className="welcome-feed-avatar"><BrandMark /></span>
      <span className="welcome-feed-byline">
        <strong>{L('IDGate team', 'فريق IDGate')}</strong>
        <span>{L('Welcome note', 'رسالة ترحيب')}</span>
      </span>
    </header>
    <div className="welcome-feed-copy">
      <h3>{L('Welcome to IDGate.', 'مرحبًا بك في IDGate.')}</h3>
      <p>{L('Here you’ll find updates from the people you follow and the accounts you connect with.', 'هنا تجد آخر المستجدات من الأشخاص الذين تتابعهم والحسابات التي تتواصل معها.')}</p>
      <p>{L('Start with a few people you know. When you’re ready, share an update with your network.', 'ابدأ بمتابعة أشخاص تعرفهم، وشارك تحديثًا مع شبكتك عندما تكون مستعدًا.')}</p>
    </div>
    <footer className="welcome-feed-actions">
      <Button type="button" variant="secondary" onClick={onFollow}><UserPlus size={16} />{L('Follow people', 'تابع أشخاصًا')}</Button>
      {onWritePost && <Button type="button" variant="ghost" onClick={onWritePost}><PenLine size={16} />{L('Write a post', 'اكتب منشورًا')}</Button>}
    </footer>
  </article>
}
