import type { VercelRequest, VercelResponse } from '@vercel/node'
import { presenceStoreFromEnv } from '../server/presence.js'
import type { PresenceStore } from '../server/presence.js'
import { MAX_PRESENCE_IDS, PRESENCE_AWAY_MS } from '../src/lib/presenceModel.js'
import type { PresenceHeartbeat } from '../src/lib/presenceModel.js'
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,100}$/.test(value)
export function validPresenceHeartbeat(body: any): body is PresenceHeartbeat {
  return body && typeof body === 'object' && !Array.isArray(body) && validId(body.normalId) &&
    typeof body.sessionId === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.sessionId) &&
    Number.isSafeInteger(body.sequence) && body.sequence > 0 && typeof body.open === 'boolean' &&
    Number.isSafeInteger(body.idleMs) && body.idleMs >= 0 && body.idleMs <= PRESENCE_AWAY_MS &&
    Array.isArray(body.ids) && body.ids.length <= MAX_PRESENCE_IDS && body.ids.every(validId)
}
/** Uses the application's current demo-person identity model, not a new auth provider. */
export function createPresenceHandler(getStore: () => PresenceStore | null = presenceStoreFromEnv, enabled: () => boolean = () => process.env.VITE_CONCEPT_17_ENABLED !== 'false') {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!enabled()) return res.status(404).json({ error: 'feature-disabled' })
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method-not-allowed' }) }
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null)
    if (Buffer.byteLength(raw) > 32_768) return res.status(413).json({ error: 'payload-too-large' })
    let body: PresenceHeartbeat
    try { body = JSON.parse(raw) } catch { return res.status(400).json({ error: 'invalid-body' }) }
    if (!validPresenceHeartbeat(body)) return res.status(400).json({ error: 'invalid-body' })
    body.ids = [...new Set([body.normalId, ...body.ids])].slice(0, MAX_PRESENCE_IDS)
    try {
      const store = getStore()
      if (!store) throw new Error('unavailable')
      return res.status(200).json(await store.exchange(body))
    } catch {
      res.setHeader('Retry-After', '30')
      return res.status(503).json({ error: 'presence-unavailable' })
    }
  }
}
export default createPresenceHandler()
