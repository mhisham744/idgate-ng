import type { Follow, Post } from '@/types'
import type { FollowWindow } from '@/types/followHistory'

const time = (value: unknown): number => typeof value === 'string' ? Date.parse(value) : NaN

/** Follow delivery is prospective; independent contact/audience access is handled by the feed. */
export function followsPost(post: Pick<Post, 'author' | 'createdAt'>, keys: Set<string>, follows: readonly Follow[], history: readonly FollowWindow[] = []): boolean {
  if (post.author.kind !== 'normal') return false
  const authorId = post.author.normalId, posted = time(post.createdAt)
  if (!Number.isFinite(posted)) return false
  const matches = (follow: Follow) => keys.has('n:' + follow.followerNormalId) && follow.followeeNormalId === authorId
  for (const follow of follows) {
    const start = time(follow.createdAt)
    if (matches(follow) && Number.isFinite(start) && posted >= start) return true
  }
  for (const window of history) {
    const start = time(window.createdAt), end = time(window.endedAt)
    if (matches(window) && Number.isFinite(start) && Number.isFinite(end) && posted >= start && posted < end) return true
  }
  return false
}

/** Close only known active relations; never fabricate dates for historical unfollows. */
export function closeFollowWindows(follows: Follow[], history: FollowWindow[] | undefined, followerNormalId: string, followeeNormalId: string, now = Date.now()): { follows: Follow[]; followHistory: FollowWindow[] } | null {
  const closing = follows.filter(follow => follow.followerNormalId === followerNormalId && follow.followeeNormalId === followeeNormalId)
  if (!closing.length || !Number.isFinite(now)) return null
  const retained = [...(history ?? [])], known = new Set(retained.map(window => window.id))
  for (const follow of closing) {
    // Stable source IDs prevent repeated close actions from duplicating saved windows.
    if (known.has(follow.id)) continue
    known.add(follow.id)
    const start = time(follow.createdAt)
    retained.push({ ...follow, endedAt: new Date(Number.isFinite(start) ? Math.max(start, now) : now).toISOString() })
  }
  return { follows: follows.filter(follow => !closing.includes(follow)), followHistory: retained }
}
