import type { VercelRequest, VercelResponse } from '@vercel/node'
import { noteFileStoreFromEnv, inspectNoteFile, NOTE_FILE_LIMIT, safeNoteFileName } from '../server/note-files.js'
import type { NoteFileOwner, NoteFileStore } from '../server/note-files.js'
import { stateStoreFromEnv } from '../server/shared-state.js'
import type { SharedStateStore, World } from '../server/shared-state.js'
import { validityExpiresAt } from '../src/lib/accountExpiry.js'

/** Identity checks follow IDGate's existing shared-demo model, not a new login provider. */
export function canAccessNoteFiles(world: World | null, owner: NoteFileOwner, now = Date.now()): boolean {
  if (!world || !Array.isArray(world.normals) || !world.normals.some((person: any) => person.id === owner.normalId)) return false
  if (owner.accountKey === 'n:' + owner.normalId) return true
  if (!owner.accountKey.startsWith('v:')) return false
  const role = (Array.isArray(world.virtuals) ? world.virtuals as any[] : []).find(role => role.id === owner.accountKey.slice(2))
  if (!role || role.status !== 'active' || (validityExpiresAt(role.duration) ?? Infinity) <= now || !(Array.isArray(world.entities) ? world.entities as any[] : []).some(entity => entity.id === role.entityId && entity.status === 'active')) return false
  return Array.isArray(role.links) ? role.links.some((link: any) => link.normalId === owner.normalId && link.status === 'active' && (validityExpiresAt(link.validity) ?? Infinity) > now) : role.linkedNormalId === owner.normalId
}

function ownerFrom(req: VercelRequest): NoteFileOwner | null {
  const normalId = req.headers['x-idgate-person'], kind = req.headers['x-idgate-account-kind'], id = req.headers['x-idgate-account-id']
  if (typeof normalId !== 'string' || typeof id !== 'string' || !normalId || !id || normalId.length > 100 || id.length > 100 || !['normal', 'virtual'].includes(String(kind))) return null
  return { normalId, accountKey: (kind === 'normal' ? 'n:' : 'v:') + id }
}

export function createNoteFileHandler(getFiles: () => NoteFileStore | null = noteFileStoreFromEnv, getState: () => SharedStateStore | null = stateStoreFromEnv) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    const method = req.method ?? ''
    if (!['GET', 'HEAD', 'POST'].includes(method)) { res.setHeader('Allow', 'GET, HEAD, POST'); return res.status(405).json({ error: 'method-not-allowed' }) }
    if (method === 'POST' && (process.env.VITE_CONCEPT_19_ENABLED === 'false' || process.env.IDGATE_CONCEPT_19_ENABLED === 'false')) return res.status(404).json({ error: 'feature-disabled' })
    const owner = ownerFrom(req)
    if (!owner) return res.status(403).json({ error: 'note-file-not-authorized' })
    let upload: { requestId: string; name: string; type: string; bytes: Buffer } | undefined
    const id = req.query?.id
    if (method !== 'POST' && (typeof id !== 'string' || !/^[a-f0-9]{48}$/.test(id))) return res.status(400).json({ error: 'invalid-file-id' })
    if (method === 'POST') {
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
      if (Buffer.byteLength(raw) > NOTE_FILE_LIMIT * 4 / 3 + 4096) return res.status(413).json({ error: 'note-file-too-large' })
      let body: any
      try { body = JSON.parse(raw) } catch { return res.status(400).json({ error: 'invalid-body' }) }
      if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.requestId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.requestId) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 200 || typeof body.type !== 'string' || typeof body.content !== 'string' || body.content.length > NOTE_FILE_LIMIT * 4 / 3) return res.status(400).json({ error: 'invalid-body' })
      const bytes = Buffer.from(body.content, 'base64')
      if (bytes.toString('base64') !== body.content) return res.status(400).json({ error: 'invalid-file' })
      if (!inspectNoteFile(bytes, body.type)) return res.status(422).json({ error: 'note-file-type' })
      upload = { requestId: body.requestId, name: safeNoteFileName(body.name), type: body.type, bytes }
    }
    try {
      const state = getState(), files = getFiles()
      if (!state || !files) return res.status(503).json({ error: 'note-file-unavailable' })
      if (!canAccessNoteFiles((await state.snapshot()).data, owner)) return res.status(403).json({ error: 'note-file-not-authorized' })
      if (upload) {
        const saved = await files.create({ ...owner, ...upload })
        if (!saved) return res.status(507).json({ error: 'note-file-storage-full' })
        return res.status(201).json({ ...saved, url: '/api/note-files?id=' + saved.id })
      }
      const file = await files.read(id as string, owner, method === 'HEAD')
      if (!file) return res.status(404).json({ error: 'note-file-not-found' })
      // Documents never execute in the app's origin. The browser UI uses an authenticated
      // fetch + Blob download for names; this fallback is safe for direct requests too.
      res.setHeader('Content-Type', file.kind === 'image' ? file.type : 'application/octet-stream')
      res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(safeNoteFileName(file.name)).replace(/'/g, '%27'))
      res.setHeader('Content-Length', String(file.size))
      return method === 'HEAD' ? res.status(200).end() : res.status(200).send(file.bytes)
    } catch (error) {
      if (error instanceof Error && error.message === 'note-file-retry-conflict') return res.status(409).json({ error: error.message })
      console.error(JSON.stringify({ event: 'idgate.note-files', outcome: 'backend-unavailable', method }))
      return res.status(503).json({ error: 'note-file-unavailable' })
    }
  }
}
export default createNoteFileHandler()
