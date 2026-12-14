import { randomBytes } from 'node:crypto'
import { initializeOnce, neonQueryFromEnv } from './database.js'
import type { Query } from './database.js'

export const MAX_MEDIA_BYTES = 3 * 1024 * 1024
export const MEDIA_POOL_BYTES = 48 * 1024 * 1024
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm']
export interface MediaUpload { issuerId: string; requestId: string; name: string; type: string; bytes: Buffer; duration?: number }
export interface StoredMedia { id: string; name: string; type: string; size: number; duration?: number }
export interface MediaStore {
  existing(issuerId: string, requestId: string): Promise<StoredMedia | null>
  create(upload: MediaUpload): Promise<StoredMedia | null>
  read(id: string, head?: boolean): Promise<{ type: string; size: number; bytes?: Buffer } | null>
}

const schema = `CREATE TABLE IF NOT EXISTS idgate_campaign_media (
  id text PRIMARY KEY, issuer_id text NOT NULL, request_id text NOT NULL, name text NOT NULL, mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= ${MAX_MEDIA_BYTES}),
  duration_seconds double precision, payload bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer_id, request_id)
);
CREATE TABLE IF NOT EXISTS idgate_campaign_media_budget (id text PRIMARY KEY, used_bytes bigint NOT NULL DEFAULT 0);
INSERT INTO idgate_campaign_media_budget (id, used_bytes) VALUES ('pool', 0) ON CONFLICT (id) DO NOTHING`

function metadata(row: Record<string, unknown>): StoredMedia {
  return { id: String(row.id), name: String(row.name), type: String(row.mime_type), size: Number(row.size_bytes),
    ...(row.duration_seconds == null ? {} : { duration: Number(row.duration_seconds) }) }
}

export function createNeonMediaStore(query: Query): MediaStore {
  // Each schema statement is separately parameterizable by the existing HTTP driver.
  const ready = initializeOnce(async statement => {
    for (const sql of statement.split(';').map(value => value.trim()).filter(Boolean)) await query(sql)
    return []
  }, schema)
  const existing = async (issuerId: string, requestId: string) => {
    await ready()
    const rows = await query('SELECT id, name, mime_type, size_bytes, duration_seconds FROM idgate_campaign_media WHERE issuer_id = $1 AND request_id = $2', [issuerId, requestId])
    return rows[0] ? metadata(rows[0]) : null
  }
  return {
    existing,
    async create(upload) {
      await ready()
      const found = await existing(upload.issuerId, upload.requestId)
      if (found) return found
      const id = randomBytes(24).toString('hex')
      try {
        // Budget update and insert are one atomic statement. Concurrent uploads
        // cannot exceed the fixed free-storage allowance; failed inserts roll it back.
        const rows = await query(`WITH budget AS (
          UPDATE idgate_campaign_media_budget SET used_bytes = used_bytes + $1
          WHERE id = 'pool' AND used_bytes + $1 <= $2 RETURNING id
        ) INSERT INTO idgate_campaign_media (id, issuer_id, request_id, name, mime_type, size_bytes, duration_seconds, payload)
          SELECT $3, $4, $5, $6, $7, $1, $8, decode($9, 'base64') FROM budget
          RETURNING id, name, mime_type, size_bytes, duration_seconds`,
        [upload.bytes.length, MEDIA_POOL_BYTES, id, upload.issuerId, upload.requestId, upload.name, upload.type, upload.duration ?? null, upload.bytes.toString('base64')])
        return rows[0] ? metadata(rows[0]) : null
      } catch (error) {
        // A retry reaching another instance may race the initial upload.
        const same = await existing(upload.issuerId, upload.requestId)
        if (same) return same
        throw error
      }
    },
    async read(id, head = false) {
      await ready()
      const rows = await query(head
        ? 'SELECT mime_type, size_bytes FROM idgate_campaign_media WHERE id = $1'
        : "SELECT mime_type, size_bytes, encode(payload, 'base64') AS encoded FROM idgate_campaign_media WHERE id = $1", [id])
      if (!rows[0]) return null
      return { type: String(rows[0].mime_type), size: Number(rows[0].size_bytes),
        ...(head ? {} : { bytes: Buffer.from(String(rows[0].encoded), 'base64') }) }
    },
  }
}

let selectedQuery: Query | null = null, selectedStore: MediaStore | null = null
export function mediaStoreFromEnv(): MediaStore | null {
  const query = neonQueryFromEnv()
  if (!query) return null
  if (query !== selectedQuery || !selectedStore) { selectedQuery = query; selectedStore = createNeonMediaStore(query) }
  return selectedStore
}

function mp4Duration(bytes: Buffer): number | null {
  let duration = 0
  const walk = (start: number, end: number, depth = 0): boolean => {
    if (depth > 5) return false
    let offset = start
    while (offset + 8 <= end) {
      let size = bytes.readUInt32BE(offset), header = 8
      const type = bytes.toString('ascii', offset + 4, offset + 8)
      if (size === 1) { if (offset + 16 > end) return false; size = Number(bytes.readBigUInt64BE(offset + 8)); header = 16 }
      if (size === 0) size = end - offset
      if (!Number.isSafeInteger(size) || size < header || offset + size > end) return false
      const content = offset + header, next = offset + size
      if (['moov', 'trak', 'mdia'].includes(type) && !walk(content, next, depth + 1)) return false
      if (type === 'mvhd' || type === 'mdhd') {
        const version = bytes[content], scaleAt = content + (version === 1 ? 20 : 12), valueAt = scaleAt + 4
        if (![0, 1].includes(version) || valueAt + (version === 1 ? 8 : 4) > next) return false
        const scale = bytes.readUInt32BE(scaleAt), ticks = version === 1 ? Number(bytes.readBigUInt64BE(valueAt)) : bytes.readUInt32BE(valueAt)
        if (!scale || !Number.isSafeInteger(ticks)) return false
        duration = Math.max(duration, ticks / scale)
      }
      offset = next
    }
    return offset === end
  }
  return walk(0, bytes.length) && duration > 0 ? duration : null
}

function ebmlNumber(bytes: Buffer, offset: number, id: boolean): { value: number; width: number } | null {
  const first = bytes[offset]
  if (!first) return null
  let mask = 128, width = 1
  while (!(first & mask)) { mask >>= 1; width++ }
  if (width > (id ? 4 : 8) || offset + width > bytes.length) return null
  let value = id ? first : first & (mask - 1)
  for (let index = 1; index < width; index++) value = value * 256 + bytes[offset + index]
  if (!id && value === Math.pow(2, 7 * width) - 1) return { value: -1, width }
  return Number.isSafeInteger(value) ? { value, width } : null
}
function webmDuration(bytes: Buffer): number | null {
  let scale = 1000000, duration = 0
  const walk = (start: number, end: number, depth: number): boolean => {
    if (depth > 3) return false
    let offset = start
    while (offset < end) {
      const id = ebmlNumber(bytes, offset, true)
      if (!id) return false
      const size = ebmlNumber(bytes, offset + id.width, false)
      if (!size) return false
      const data = offset + id.width + size.width, next = size.value < 0 ? end : data + size.value
      if (next > end || next < data) return false
      if ([0x18538067, 0x1549a966].includes(id.value)) { if (!walk(data, next, depth + 1)) return false }
      else if (id.value === 0x2ad7b1) {
        if (size.value < 1 || size.value > 6) return false
        scale = bytes.readUIntBE(data, size.value)
      } else if (id.value === 0x4489) {
        if (![4, 8].includes(size.value)) return false
        duration = size.value === 4 ? bytes.readFloatBE(data) : bytes.readDoubleBE(data)
      }
      offset = next
    }
    return true
  }
  const seconds = walk(0, bytes.length, 0) ? duration * scale / 1e9 : 0
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null
}

/** Sniff allowlisted formats; derive video duration from the bytes, not client claims. */
export function inspectMedia(bytes: Buffer, type: string): { kind: 'image' | 'video'; duration?: number } | null {
  if (!bytes.length || bytes.length > MAX_MEDIA_BYTES || !MEDIA_TYPES.includes(type)) return null
  if (type === 'image/jpeg') return bytes.length > 4 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9 ? { kind: 'image' } : null
  if (type === 'image/png') return bytes.length > 32 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.toString('ascii', bytes.length - 8, bytes.length - 4) === 'IEND' ? { kind: 'image' } : null
  if (type === 'image/gif') return bytes.length > 13 && /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6)) && bytes[bytes.length - 1] === 0x3b ? { kind: 'image' } : null
  if (type === 'image/webp') return bytes.length > 16 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length ? { kind: 'image' } : null
  let duration: number | null = null
  if (type === 'video/webm' && bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3) duration = webmDuration(bytes)
  if (['video/mp4', 'video/quicktime'].includes(type) && bytes.length > 16 && ['ftyp', 'moov', 'wide', 'free'].includes(bytes.toString('ascii', 4, 8))) duration = mp4Duration(bytes)
  return duration && duration <= 10 ? { kind: 'video', duration } : null
}
