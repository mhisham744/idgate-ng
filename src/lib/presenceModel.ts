export type AutomaticPresence = 'active' | 'busy' | 'away' | 'closed'

export const PRESENCE_BUSY_MS = 5 * 60_000
export const PRESENCE_AWAY_MS = 10 * 60_000
export const PRESENCE_HEARTBEAT_MS = 30_000
export const PRESENCE_LEASE_MS = 75_000
export const MAX_PRESENCE_IDS = 256

/** Independent deadlines preserve the most available live session as others expire. */
export interface PresenceWindow { activeUntil: number; busyUntil: number; awayUntil: number }
export interface PresenceReply { now: number; people: Record<string, PresenceWindow> }
export interface PresenceHeartbeat {
  normalId: string
  sessionId: string
  sequence: number
  open: boolean
  idleMs: number
  ids: string[]
}
export const CLOSED_PRESENCE: PresenceWindow = { activeUntil: 0, busyUntil: 0, awayUntil: 0 }
export function presenceAt(record: PresenceWindow | undefined, now = Date.now()): AutomaticPresence {
  if (!record) return 'closed'
  if (now < record.activeUntil) return 'active'
  if (now < record.busyUntil) return 'busy'
  if (now < record.awayUntil) return 'away'
  return 'closed'
}
export function sessionWindow(lastActive: number, expires: number): PresenceWindow {
  return { activeUntil: Math.min(lastActive + PRESENCE_BUSY_MS, expires), busyUntil: Math.min(lastActive + PRESENCE_AWAY_MS, expires), awayUntil: expires }
}
export function mergePresence(a: PresenceWindow, b: PresenceWindow): PresenceWindow {
  return { activeUntil: Math.max(a.activeUntil, b.activeUntil), busyUntil: Math.max(a.busyUntil, b.busyUntil), awayUntil: Math.max(a.awayUntil, b.awayUntil) }
}
