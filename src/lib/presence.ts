import { useEffect } from 'react'
import { create } from 'zustand'
import type { ActorRef, Presence, VirtualCharacter } from '@/types'
import { CLOSED_PRESENCE, mergePresence, presenceAt, sessionWindow } from './presenceModel'
import type { PresenceReply, PresenceWindow } from './presenceModel'
export * from './presenceModel'

interface LocalPresence { normalId: string; open: boolean; lastActive: number }
interface PresenceState { people: Record<string, PresenceWindow>; local: LocalPresence | null; now: number }
/** Never persisted or synchronized through the shared workspace snapshot. */
export const usePresenceStore = create<PresenceState>(() => ({ people: {}, local: null, now: Date.now() }))
const observed = new Map<string, number>()
const observers = new Set<() => void>()
export function observedPresenceIds(): string[] { return [...observed.keys()].reverse() }
export function subscribePresenceQueries(listener: () => void): () => void { observers.add(listener); return () => { observers.delete(listener) } }
function observe(normalId: string) {
  observed.set(normalId, (observed.get(normalId) ?? 0) + 1)
  observers.forEach(fn => fn())
  return () => {
    const count = (observed.get(normalId) ?? 1) - 1
    if (count) observed.set(normalId, count); else observed.delete(normalId)
  }
}
export function setLocalPresence(local: LocalPresence | null, now = Date.now()): void { usePresenceStore.setState({ local, now }) }
export function tickPresence(now = Date.now()): void { usePresenceStore.setState({ now }) }
export function acceptPresenceReply(reply: PresenceReply, receivedAt = Date.now()): void {
  // Convert server deadlines to this device's clock; do not trust its wall-clock setting.
  const offset = receivedAt - reply.now
  const people = Object.fromEntries(Object.entries(reply.people).map(([id, p]) => [id, { activeUntil: p.activeUntil + offset, busyUntil: p.busyUntil + offset, awayUntil: p.awayUntil + offset }]))
  usePresenceStore.setState({ people, now: receivedAt })
}
function personPresence(normalId: string | null | undefined, s: PresenceState, now: number): Presence {
  if (!normalId) return 'closed'
  let window = s.people[normalId] ?? CLOSED_PRESENCE
  if (s.local?.normalId === normalId && s.local.open) window = mergePresence(window, sessionWindow(s.local.lastActive, Number.MAX_SAFE_INTEGER))
  return presenceAt(window, now)
}
export function readPersonPresence(normalId: string | null | undefined): Presence { return personPresence(normalId, usePresenceStore.getState(), Date.now()) }
export function usePersonPresence(normalId: string | null | undefined): Presence {
  useEffect(() => normalId ? observe(normalId) : undefined, [normalId])
  return usePresenceStore(s => personPresence(normalId, s, s.now))
}
export interface PresenceContext { normalId: string | null; virtual: (id: string) => VirtualCharacter | undefined }
export function actorPresencePerson(ref: ActorRef | null | undefined, context: PresenceContext): string | null {
  if (!ref) return null
  if (ref.kind === 'normal') return ref.normalId
  const role = context.virtual(ref.virtualId)
  if (!role || role.status !== 'active') return null
  const active = (id: string) => role.links ? role.links.some(link => link.normalId === id && link.status === 'active') : role.linkedNormalId === id
  // A historical, blocked or unlinked stamped host must never borrow another host's status.
  if (ref.hostNormalId) return active(ref.hostNormalId) ? ref.hostNormalId : null
  if (context.normalId && active(context.normalId)) return context.normalId
  if (role.linkedNormalId && active(role.linkedNormalId)) return role.linkedNormalId
  return role.links?.find(link => link.status === 'active')?.normalId ?? null
}
export function readActorPresence(ref: ActorRef, context: PresenceContext): Presence { return readPersonPresence(actorPresencePerson(ref, context)) }
