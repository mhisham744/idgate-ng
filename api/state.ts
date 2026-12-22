import type { VercelRequest, VercelResponse } from '@vercel/node'
import { MAX_STATE_BYTES, sanitizeWorld, stateStoreFromEnv, validRevision } from '../server/shared-state.js'
import type { SharedStateStore, World } from '../server/shared-state.js'

function bodyOf(req: VercelRequest): Record<string, unknown> {
  const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
  if (Buffer.byteLength(raw) > MAX_STATE_BYTES) throw new RangeError('too-large')
  const value = typeof req.body === 'string' ? JSON.parse(raw) : req.body ?? {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-body')
  return value
}

function isWorld(value: unknown): value is World {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    ['normals', 'virtuals', 'entities'].every(key => Array.isArray((value as World)[key]))
}

/** Dependency injection keeps handler tests entirely separate from deployed storage. */
export function createStateHandler(getStore: () => SharedStateStore | null = stateStoreFromEnv) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const method = req.method ?? ''
    if (!['GET', 'PUT', 'POST', 'DELETE'].includes(method)) {
      res.setHeader('Allow', 'GET, PUT, POST, DELETE')
      return res.status(405).json({ error: 'method-not-allowed' })
    }

    let since: number | undefined
    let baseRev: number | undefined
    let data: World | null = null
    if (method === 'GET') {
      // Old open tabs downloaded the whole world every four seconds, even idle.
      // Reject that protocol before waking the database or transferring payloads.
      if (req.query?.protocol !== '2') return res.status(428).json({ error: 'client-update-required' })
      const raw = req.query?.since
      if (raw !== undefined) {
        if (typeof raw !== 'string' || !/^(0|[1-9][0-9]*)$/.test(raw) || !validRevision(Number(raw))) {
          return res.status(400).json({ error: 'invalid-revision' })
        }
        since = Number(raw)
      }
    } else {
      let body: Record<string, unknown>
      try { body = bodyOf(req) } catch (error) {
        return res.status(error instanceof RangeError ? 413 : 400).json({ error: error instanceof RangeError ? 'state-too-large' : 'invalid-body' })
      }
      if (!Object.prototype.hasOwnProperty.call(body, 'baseRev')) return res.status(428).json({ error: 'client-update-required' })
      if (!validRevision(body.baseRev)) return res.status(400).json({ error: 'invalid-revision' })
      baseRev = body.baseRev
      if (method !== 'DELETE') {
        if (!isWorld(body.data)) return res.status(400).json({ error: 'invalid-state' })
        try { data = sanitizeWorld(body.data) } catch { return res.status(400).json({ error: 'invalid-state' }) }
      }
    }

    try {
      const store = getStore()
      if (!store) return res.status(503).json({ error: 'sync-unavailable' })
      if (method === 'GET') {
        // The store checks tiny revision/expiry metadata. Only a due expiry
        // loads and CAS-updates the world, even when the affected owner is offline.
        const revision = await store.revision()
        res.setHeader('ETag', '"' + revision + '"')
        if (since !== undefined && since === revision) return res.status(304).end()
        const snapshot = await store.snapshot()
        res.setHeader('ETag', '"' + snapshot.rev + '"')
        return res.status(200).json(snapshot)
      }
      // Storage applies expiry before the atomic write, including older tabs
      // that would otherwise save an already-expired link or delegation.
      let committed = data
      const revision = await store.compareAndSwap(baseRev!, data, world => { committed = world })
      if (revision === null) return res.status(409).json({ error: 'revision-conflict' })
      // Only transformed writes return the authoritative world. Ordinary saves
      // retain their tiny revision-only response and unchanged polling behavior.
      return res.status(200).json({ rev: revision, ...(committed !== data ? { data: committed } : {}) })
    } catch {
      // Never expose connection strings, provider payloads or world data to clients/logs.
      console.error(JSON.stringify({ event: 'idgate.state', outcome: 'backend-unavailable', method }))
      res.setHeader('Retry-After', '30')
      return res.status(503).json({ error: 'sync-unavailable' })
    }
  }
}

export default createStateHandler()
