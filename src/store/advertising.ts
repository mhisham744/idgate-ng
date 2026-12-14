import type { ActorRef, Post } from '@/types'
import type { AdvertisingInput } from '@/types/advertising'
import type { AdvertisingAudienceContext } from '@/lib/advertising'
import type { RoleAccessContext } from '@/lib/roleAccess'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { advertisingRecipients, validAdvertisingCriteria, validAdvertisingMedia } from '@/lib/advertising'
import { actorKey, uid } from '@/lib/identity'

export interface AdvertisingContext extends AdvertisingAudienceContext, RoleAccessContext {
  posts: Post[]
  stamp: (ref: ActorRef) => ActorRef
}
export interface AdvertisingActions { sendAdvertising: (input: AdvertisingInput) => string }

export function createAdvertisingActions(set: (patch: { posts: Post[] }) => void, get: () => AdvertisingContext): AdvertisingActions {
  return {
    sendAdvertising(input) {
      const state = get(), role = activeAuthorizedRole(state, 'tool.advertising')
      if (!CONCEPT_16_ENABLED || !role || state.entity(role.entityId)?.marketingServices !== true) throw new Error('advertising-not-authorized')
      if (!['advertising', 'publishing'].includes(input.type) || !input.title?.trim() || input.title.length > 500 ||
        !validAdvertisingCriteria(input.criteria) || !validAdvertisingMedia(input.media)) throw new Error('invalid-advertising')
      const audience = advertisingRecipients(input, state).map(actorKey)
      if (!audience.length) throw new Error('no-matching-recipients')
      const author = state.stamp(state.active!), id = uid('post')
      const post: Post = {
        id, author, body: input.title.trim(), category: 'advertising', createdAt: new Date().toISOString(), audience,
        reactionsBy: {}, comments: [], savedBy: [actorKey(author)],
        advertising: { type: input.type, title: input.title.trim(), ...(input.media ? { media: { ...input.media } } : {}) },
      }
      try { set({ posts: [post, ...state.posts] }) } catch (error) {
        try { set({ posts: state.posts }) } catch { /* Restore memory even while device storage stays unavailable. */ }
        throw error
      }
      return id
    },
  }
}
