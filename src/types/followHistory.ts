import type { Follow } from './index.js'

/** A completed follow interval. Active relations remain in the follows collection. */
export interface FollowWindow extends Follow {
  /** Exclusive end: posts created at or after unfollow are not delivered by this interval. */
  endedAt: string
}
