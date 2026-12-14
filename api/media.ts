import type { VercelRequest, VercelResponse } from '@vercel/node'
import { inspectMedia, MAX_MEDIA_BYTES, mediaStoreFromEnv } from '../server/media.js'
import type { MediaStore } from '../server/media.js'
import { stateStoreFromEnv } from '../server/shared-state.js'
import type { SharedStateStore, World } from '../server/shared-state.js'

/** Matches the app's existing demo-identity model; this is not an authentication provider. */
export function canUploadCampaignMedia(world: World | null, normalId: string, virtualId: string): boolean {
  if (!world) return false
  const roles = Array.isArray(world.virtuals) ? world.virtuals as any[] : []
  const entities = Array.isArray(world.entities) ? world.entities as any[] : []
  const profiles = Array.isArray(world.profiles) ? world.profiles as any[] : []
  const people = Array.isArray(world.normals) ? world.normals as any[] : []
  const role = roles.find(item => item.id === virtualId && item.status === 'active')
  if (!role || !people.some(item => item.id === normalId) || !(Array.isArray(role.links)
    ? role.links.some((link: any) => link.normalId === normalId && link.status === 'active') : role.linkedNormalId === normalId)) return false
  if (!entities.some(item => item.id === role.entityId && item.status === 'active' && item.marketingServices === true)) return false
  return profiles.some(profile => profile.entityId === role.entityId && role.profileIds?.includes(profile.id) && profile.permissions?.['tool.advertising']?.create === true)
}

export function createMediaHandler(getMedia: () => MediaStore | null = mediaStoreFromEnv, getState: () => SharedStateStore | null = stateStoreFromEnv) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    const method = req.method ?? ''
    if (!['GET', 'HEAD', 'POST'].includes(method)) { res.setHeader('Allow', 'GET, HEAD, POST'); return res.status(405).json({ error: 'method-not-allowed' }) }
    try {
      if (method !== 'POST') {
        const id = req.query?.id
        if (typeof id !== 'string' || !/^[a-f0-9]{48}$/.test(id)) return res.status(400).json({ error: 'invalid-media-id' })
        const etag = '"' + id + '"'
        if (req.headers?.['if-none-match'] === etag) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.setHeader('ETag', etag)
          return res.status(304).end()
        }
        const store = getMedia()
        if (!store) return res.status(503).json({ error: 'media-unavailable' })
        const media = await store.read(id, method === 'HEAD')
        if (!media) return res.status(404).json({ error: 'media-not-found' })
        res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable')
        res.setHeader('ETag', etag)
        res.setHeader('Content-Type', media.type)
        res.setHeader('Content-Length', String(media.size))
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
        // Safari requests byte ranges when loading/seeking mobile video.
        if (method === 'GET' && req.headers?.range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range))
          let start = match?.[1] ? Number(match[1]) : 0
          let end = match?.[2] ? Number(match[2]) : media.size - 1
          if (match && !match[1] && match[2]) { start = Math.max(0, media.size - Number(match[2])); end = media.size - 1 }
          if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= media.size || start > end || end < 0) {
            res.setHeader('Content-Range', 'bytes */' + media.size); res.setHeader('Content-Length', '0'); return res.status(416).end()
          }
          end = Math.min(end, media.size - 1)
          res.setHeader('Content-Range', `bytes ${start}-${end}/${media.size}`); res.setHeader('Content-Length', String(end - start + 1))
          return res.status(206).send(media.bytes!.subarray(start, end + 1))
        }
        return method === 'HEAD' ? res.status(200).end() : res.status(200).send(media.bytes)
      }
      if (process.env.VITE_CONCEPT_16_ENABLED === 'false') return res.status(404).json({ error: 'feature-disabled' })
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
      if (Buffer.byteLength(raw) > MAX_MEDIA_BYTES * 4 / 3 + 4096) return res.status(413).json({ error: 'media-too-large' })
      let body: any
      try { body = JSON.parse(raw) } catch { return res.status(400).json({ error: 'invalid-body' }) }
      if (!body || typeof body !== 'object' || Array.isArray(body) ||
        ![body.normalId, body.virtualId].every(value => typeof value === 'string' && value.length > 0 && value.length <= 100) ||
        typeof body.requestId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.requestId) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 200 ||
        typeof body.type !== 'string' || typeof body.content !== 'string' || body.content.length > MAX_MEDIA_BYTES * 4 / 3) return res.status(400).json({ error: 'invalid-body' })
      const bytes = Buffer.from(body.content, 'base64')
      if (bytes.toString('base64') !== body.content) return res.status(400).json({ error: 'invalid-media' })
      const info = inspectMedia(bytes, body.type)
      if (!info) return res.status(422).json({ error: 'unsupported-media-or-duration' })
      const shared = getState(), media = getMedia()
      if (!shared || !media) return res.status(503).json({ error: 'media-unavailable' })
      if (!canUploadCampaignMedia((await shared.snapshot()).data, body.normalId, body.virtualId)) return res.status(403).json({ error: 'media-not-authorized' })
      const saved = await media.create({ issuerId: body.virtualId, requestId: body.requestId, name: body.name.trim(), type: body.type, bytes, duration: info.duration })
      if (!saved) return res.status(507).json({ error: 'media-storage-full' })
      return res.status(201).json({ ...saved, url: '/api/media?id=' + saved.id, kind: info.kind })
    } catch {
      console.error(JSON.stringify({ event: 'idgate.media', outcome: 'backend-unavailable', method }))
      return res.status(503).json({ error: 'media-unavailable' })
    }
  }
}

export default createMediaHandler()
