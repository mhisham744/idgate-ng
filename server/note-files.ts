import { createHash, randomBytes } from 'node:crypto'
import { initializeOnce, neonQueryFromEnv } from './database.js'
import type { Query } from './database.js'
import { inspectMedia, MEDIA_POOL_BYTES } from './media.js'
import { NOTE_FILE_LIMIT, NOTE_FILE_TYPES, safeNoteFileName } from '../src/lib/noteFileRules.js'

export interface NoteFileOwner { normalId: string; accountKey: string }
export interface NoteFileUpload extends NoteFileOwner { requestId: string; name: string; type: string; bytes: Buffer }
export interface NoteFileRecord { id: string; name: string; type: string; size: number; kind: 'image' | 'file' }
export interface NoteFileStore {
  create(upload: NoteFileUpload): Promise<NoteFileRecord | null>
  read(id: string, owner: NoteFileOwner, head?: boolean): Promise<(NoteFileRecord & { bytes?: Buffer }) | null>
}

const schema = 'CREATE TABLE IF NOT EXISTS idgate_note_files (id text PRIMARY KEY, owner_normal_id text NOT NULL, owner_account_key text NOT NULL, request_id text NOT NULL, name text NOT NULL, mime_type text NOT NULL, size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= ' + NOTE_FILE_LIMIT + '), content_hash text NOT NULL, payload bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (owner_normal_id, owner_account_key, request_id)); CREATE TABLE IF NOT EXISTS idgate_campaign_media_budget (id text PRIMARY KEY, used_bytes bigint NOT NULL DEFAULT 0); INSERT INTO idgate_campaign_media_budget (id, used_bytes) VALUES (\'pool\', 0) ON CONFLICT (id) DO NOTHING'
const metadata = (row: Record<string, unknown>): NoteFileRecord => ({ id: String(row.id), name: String(row.name), type: String(row.mime_type), size: Number(row.size_bytes), kind: String(row.mime_type).startsWith('image/') ? 'image' : 'file' })

export function createNeonNoteFileStore(query: Query): NoteFileStore {
  const ready = initializeOnce(async statement => { for (const sql of statement.split(';').map(s => s.trim()).filter(Boolean)) await query(sql); return [] }, schema)
  return {
    async create(upload) {
      await ready()
      const hash = createHash('sha256').update(upload.bytes).digest('hex')
      const existing = async () => {
        const rows = await query('SELECT id, name, mime_type, size_bytes, content_hash FROM idgate_note_files WHERE owner_normal_id=$1 AND owner_account_key=$2 AND request_id=$3', [upload.normalId, upload.accountKey, upload.requestId])
        if (!rows[0]) return null
        if (rows[0].content_hash !== hash || rows[0].name !== upload.name || rows[0].mime_type !== upload.type) throw new Error('note-file-retry-conflict')
        return metadata(rows[0])
      }
      const found = await existing()
      if (found) return found
      try {
        const rows = await query('WITH budget AS (UPDATE idgate_campaign_media_budget SET used_bytes=used_bytes+$1 WHERE id=\'pool\' AND used_bytes+$1 <= $2 RETURNING id) INSERT INTO idgate_note_files (id, owner_normal_id, owner_account_key, request_id, name, mime_type, size_bytes, content_hash, payload) SELECT $3,$4,$5,$6,$7,$8,$1,$9,decode($10,\'base64\') FROM budget RETURNING id,name,mime_type,size_bytes', [upload.bytes.length, MEDIA_POOL_BYTES, randomBytes(24).toString('hex'), upload.normalId, upload.accountKey, upload.requestId, upload.name, upload.type, hash, upload.bytes.toString('base64')])
        // A concurrent identical request may have used the final available bytes.
        // Return its committed record rather than reporting a false quota failure.
        return rows[0] ? metadata(rows[0]) : await existing()
      } catch (error) { const retry = await existing(); if (retry) return retry; throw error }
    },
    async read(id, owner, head = false) {
      await ready()
      const rows = await query('SELECT id,name,mime_type,size_bytes' + (head ? '' : ',encode(payload,\'base64\') AS encoded') + ' FROM idgate_note_files WHERE id=$1 AND owner_normal_id=$2 AND owner_account_key=$3', [id, owner.normalId, owner.accountKey])
      return rows[0] ? { ...metadata(rows[0]), ...(head ? {} : { bytes: Buffer.from(String(rows[0].encoded), 'base64') }) } : null
    },
  }
}
let selectedQuery: Query | null = null, selectedStore: NoteFileStore | null = null
export function noteFileStoreFromEnv(): NoteFileStore | null {
  const query = neonQueryFromEnv()
  if (!query) return null
  if (query !== selectedQuery || !selectedStore) { selectedQuery = query; selectedStore = createNeonNoteFileStore(query) }
  return selectedStore
}

/** Documents always download; only sniffed image formats may be previewed. */
export function inspectNoteFile(bytes: Buffer, type: string): boolean {
  if (!bytes.length || bytes.length > NOTE_FILE_LIMIT || !NOTE_FILE_TYPES.includes(type)) return false
  if (type.startsWith('image/')) return inspectMedia(bytes, type)?.kind === 'image'
  if (type === 'application/pdf') return bytes.subarray(0, 5).toString() === '%PDF-'
  if (type === 'text/plain' || type === 'text/csv') {
    try { return !new TextDecoder('utf-8', { fatal: true }).decode(bytes).includes(String.fromCharCode(0)) } catch { return false }
  }
  if (['application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint'].includes(type)) return bytes.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1'
  return bytes.length >= 22 && [0x504b0304, 0x504b0506].includes(bytes.readUInt32BE(0))
}
export { NOTE_FILE_LIMIT, safeNoteFileName }
