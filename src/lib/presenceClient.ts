import { CONCEPT_17_ENABLED } from './concept17'
import { acceptPresenceReply, observedPresenceIds, setLocalPresence, subscribePresenceQueries, tickPresence, usePresenceStore } from './presence'
import { MAX_PRESENCE_IDS, PRESENCE_AWAY_MS, PRESENCE_BUSY_MS, PRESENCE_HEARTBEAT_MS } from './presenceModel'
import type { PresenceHeartbeat, PresenceReply } from './presenceModel'

interface PersonStore { getState: () => { normalId: string | null }; subscribe: (listener: () => void) => () => void }
interface Session { normalId: string; id: string; sequence: number; lastActive: number; open: boolean }
const validReply = (value: any): value is PresenceReply => value && Number.isFinite(value.now) && value.people && typeof value.people === 'object' && !Array.isArray(value.people) &&
  Object.keys(value.people).length <= MAX_PRESENCE_IDS && Object.values(value.people).every((p: any) => p && ['activeUntil', 'busyUntil', 'awayUntil'].every(key => Number.isFinite(p[key])))

/** Per-tab leases and sequence numbers make close/resume and multi-device races harmless. */
export function startPresenceClient(store: PersonStore): () => void {
  if (!CONCEPT_17_ENABLED || typeof window === 'undefined') return () => {}
  let session: Session | null = null, disposed = false, inflight: AbortController | null = null
  let lastRequest = 0, nextAttempt = 0, failures = 0, queryDirty = false
  const available = () => document.visibilityState !== 'hidden' && navigator.onLine !== false
  const publish = () => setLocalPresence(session ? { normalId: session.normalId, open: session.open, lastActive: session.lastActive } : null)
  const payload = (s: Session): PresenceHeartbeat => ({
    normalId: s.normalId, sessionId: s.id, sequence: ++s.sequence, open: s.open,
    idleMs: Math.max(0, Math.min(PRESENCE_AWAY_MS, Date.now() - s.lastActive)),
    ids: [...new Set([s.normalId, ...observedPresenceIds()])].slice(0, MAX_PRESENCE_IDS),
  })
  const closeSession = () => {
    if (!session?.open) return
    session.open = false
    inflight?.abort(); inflight = null
    publish()
    const body = JSON.stringify(payload(session))
    // A close has its own increasing sequence; a delayed beacon cannot undo a later resume.
    try {
      // A text body works consistently in Safari; the API accepts JSON text as well as parsed JSON.
      if (navigator.sendBeacon?.('/api/presence', body)) return
    } catch { /* keepalive fallback below */ }
    void fetch('/api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  }
  const exchange = async () => {
    if (!session?.open || disposed || inflight || Date.now() < nextAttempt) return
    const current = session, heartbeat = payload(current), controller = new AbortController()
    inflight = controller; lastRequest = Date.now(); queryDirty = false
    const timeout = window.setTimeout(() => controller.abort(), 10_000)
    try {
      const response = await fetch('/api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(heartbeat), signal: controller.signal })
      if (!response.ok) throw new Error('presence-unavailable')
      const reply: unknown = await response.json()
      if (!validReply(reply)) throw new Error('invalid-presence')
      if (disposed || session !== current || current.sequence !== heartbeat.sequence || !current.open) return
      acceptPresenceReply(reply)
      failures = 0; nextAttempt = 0
    } catch {
      if (session === current && current.sequence === heartbeat.sequence && current.open && !disposed) {
        failures = Math.min(5, failures + 1)
        nextAttempt = Date.now() + Math.min(300_000, PRESENCE_HEARTBEAT_MS * 2 ** (failures - 1))
      }
    } finally {
      window.clearTimeout(timeout)
      if (inflight === controller) inflight = null
    }
  }
  const syncPerson = () => {
    const normalId = store.getState().normalId
    if (session?.normalId === normalId || (!session && !normalId)) return
    closeSession()
    failures = 0; nextAttempt = 0; lastRequest = 0
    usePresenceStore.setState({ people: {} })
    session = normalId ? { normalId, id: crypto.randomUUID(), sequence: 0, lastActive: Date.now(), open: available() } : null
    publish(); void exchange()
  }
  const resume = () => {
    if (!session || !available()) return
    if (!session.open) {
      session.open = true; session.lastActive = Date.now()
      nextAttempt = 0; failures = 0
      publish(); void exchange()
    }
  }
  const visibility = () => available() ? resume() : closeSession()
  const activity = () => {
    if (!session?.open || !available()) return
    const now = Date.now(), previousIdle = now - session.lastActive
    if (previousIdle < 1000) return
    session.lastActive = now; publish()
    // Becoming active again should not wait for the regular heartbeat.
    if (previousIdle >= PRESENCE_BUSY_MS) void exchange()
  }
  const unsubscribe = store.subscribe(syncPerson)
  const unobserve = subscribePresenceQueries(() => { queryDirty = true })
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pageshow', visibility)
  window.addEventListener('pagehide', closeSession)
  window.addEventListener('online', visibility)
  window.addEventListener('offline', closeSession)
  const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'scroll'] as const
  activityEvents.forEach(event => window.addEventListener(event, activity, { passive: true, capture: true }))
  const timer = window.setInterval(() => {
    tickPresence()
    if (Date.now() - lastRequest >= PRESENCE_HEARTBEAT_MS || (queryDirty && Date.now() - lastRequest >= 5000)) void exchange()
  }, 1000)
  syncPerson()
  return () => {
    disposed = true; closeSession(); session = null; publish()
    inflight?.abort(); window.clearInterval(timer); unsubscribe(); unobserve()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pageshow', visibility); window.removeEventListener('pagehide', closeSession)
    window.removeEventListener('online', visibility); window.removeEventListener('offline', closeSession)
    activityEvents.forEach(event => window.removeEventListener(event, activity, { capture: true }))
  }
}
