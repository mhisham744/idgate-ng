import { gzipSync, gunzipSync } from 'node:zlib'
import { Redis } from '@upstash/redis'
import { initializeOnce, neonQueryFromEnv } from './database.js'
import type { Query } from './database.js'
import { applyAccountExpiry } from '../src/lib/accountExpiry.js'

export type World = Record<string, unknown>
export type Snapshot = { rev: number; data: World | null }
export interface SharedStateStore {
  revision(): Promise<number>
  snapshot(): Promise<Snapshot>
  /** Return the new revision, or null when another writer won. Null data is a reset tombstone. */
  compareAndSwap(baseRev: number, data: World | null, committed?: (data: World | null) => void): Promise<number | null>
}

export const MAX_STATE_BYTES = 4 * 1024 * 1024
export const STATE_ROW = 'classic-v7'
export const REDIS_DATA_KEY = 'idgate:shared:v7'
export const REDIS_REV_KEY = 'idgate:shared:rev'
export const REDIS_EXPIRY_KEY = 'idgate:shared:expiry'
const PREFIX = 'gzip:'
const MAX_REV = Number.MAX_SAFE_INTEGER
type ExpiryOptions = { now?: () => number; expiryEnabled?: boolean | (() => boolean); englishOnly?: boolean }
type ExpiryMetadata = { rev: number; checked: boolean; nextExpiryAt: number | null }
const expiryEnabled = (options: ExpiryOptions) => typeof options.expiryEnabled === 'function' ? options.expiryEnabled() :
  options.expiryEnabled ?? (process.env.VITE_CONCEPT_17_ENABLED !== 'false' && process.env.IDGATE_CONCEPT_17_ENABLED !== 'false')
const expiryClock = (options: ExpiryOptions) => (options.now ?? Date.now)()
const expiryLanguage = (options: ExpiryOptions) => ({ englishOnly: options.englishOnly ??
  (process.env.VITE_CONCEPT_19_ENABLED !== 'false' && process.env.IDGATE_CONCEPT_19_ENABLED !== 'false') })

function prepareExpiry(data: World | null, options: ExpiryOptions) {
  if (!expiryEnabled(options)) return { data, checked: false, nextExpiryAt: null }
  const result = data ? applyAccountExpiry(data, expiryClock(options), expiryLanguage(options)) : null
  return { data: result?.world ?? null, checked: true, nextExpiryAt: result?.nextExpiryAt ?? null }
}

/** Normal polling transfers metadata only; load the compressed world solely when due. */
function withExpiry(store: SharedStateStore, metadata: () => Promise<ExpiryMetadata>,
  markChecked: (rev: number, next: number | null) => Promise<boolean>, options: ExpiryOptions): SharedStateStore {
  return { ...store, async revision() {
    if (!expiryEnabled(options)) return store.revision()
    for (let attempt = 0; attempt < 4; attempt++) {
      const meta = await metadata()
      if (meta.rev === 0 || meta.checked && (meta.nextExpiryAt == null || meta.nextExpiryAt > expiryClock(options))) return meta.rev
      const snapshot = await store.snapshot()
      if (!snapshot.rev) return 0
      const result = snapshot.data ? applyAccountExpiry(snapshot.data, expiryClock(options), expiryLanguage(options)) : null
      if (result?.changed) {
        const revision = await store.compareAndSwap(snapshot.rev, result.world)
        if (revision != null) return revision
      } else if (await markChecked(snapshot.rev, result?.nextExpiryAt ?? null)) return snapshot.rev
    }
    // Never claim an unchanged revision while a required transition remains pending.
    throw new Error('Expiry transition conflicted')
  } }
}

export function validRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function revisionNumber(value: unknown): number {
  const number = Number(value ?? 0)
  if (!validRevision(number)) throw new Error('Invalid stored revision')
  return number
}

/** Session state and browser-held binary previews never belong in shared storage. */
export function sanitizeWorld(value: World): World {
  const visit = (value: unknown, depth: number): unknown => {
    if (Array.isArray(value)) return value.map(item => visit(item, depth + 1))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .filter(([key, item]) => !['dataUrl', 'photo', 'image', '__proto__', 'prototype', 'constructor'].includes(key) &&
        !(depth === 0 && ['active', 'normalId', '_localSyncBaseRev'].includes(key)) && typeof item !== 'function')
      .map(([key, item]) => [key, visit(item, depth + 1)]))
    return value
  }
  return visit(value, 0) as World
}

export function encodeWorld(data: World | null): string | null {
  if (data === null) return null
  const json = JSON.stringify(data)
  // Automatic notices/audit may grow a valid incoming world. Never commit a
  // compressed payload larger than decodeWorld can safely read back.
  if (Buffer.byteLength(json) > MAX_STATE_BYTES) throw new RangeError('Stored snapshot exceeds limit')
  return PREFIX + gzipSync(Buffer.from(json), { level: 6 }).toString('base64')
}

export function decodeWorld(payload: string | null): World | null {
  if (payload === null) return null
  const text = payload.startsWith(PREFIX)
    ? gunzipSync(Buffer.from(payload.slice(PREFIX.length), 'base64'), { maxOutputLength: MAX_STATE_BYTES }).toString('utf8')
    : payload // Allows a plain JSON recovery snapshot without a format migration.
  if (Buffer.byteLength(text) > MAX_STATE_BYTES) throw new Error('Stored snapshot exceeds limit')
  const value = JSON.parse(text)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid stored snapshot')
  return sanitizeWorld(value)
}

const STATE_SCHEMA = `CREATE TABLE IF NOT EXISTS idgate_shared_state (
  id text PRIMARY KEY,
  rev bigint NOT NULL CHECK (rev > 0),
  payload text,
  updated_at timestamptz NOT NULL DEFAULT now()
)`

export function createNeonStateStore(query: Query, options: ExpiryOptions = {}): SharedStateStore {
  const schema = initializeOnce(query, STATE_SCHEMA)
  // Additive, nullable metadata preserves old deployments and existing payloads.
  const expirySchema = initializeOnce(query, 'ALTER TABLE idgate_shared_state ADD COLUMN IF NOT EXISTS next_expiry_at bigint, ADD COLUMN IF NOT EXISTS expiry_revision bigint')
  const ready = async () => { await schema(); await expirySchema() }
  const store: SharedStateStore = {
    async revision() {
      await ready()
      const rows = await query('SELECT rev FROM idgate_shared_state WHERE id = $1', [STATE_ROW])
      return revisionNumber(rows[0]?.rev)
    },
    async snapshot() {
      await ready()
      const rows = await query('SELECT rev, payload FROM idgate_shared_state WHERE id = $1', [STATE_ROW])
      if (!rows.length) return { rev: 0, data: null }
      return { rev: revisionNumber(rows[0].rev), data: decodeWorld(rows[0].payload as string | null) }
    },
    async compareAndSwap(baseRev, data, committed) {
      await ready()
      const prepared = prepareExpiry(data, options)
      const payload = encodeWorld(prepared.data)
      // A first writer may insert only at revision zero. Later writes cannot recreate a lost row.
      const rows = baseRev === 0
        ? await query('INSERT INTO idgate_shared_state (id, rev, payload, next_expiry_at, expiry_revision) VALUES ($1, 1, $2, $3, $4) ON CONFLICT (id) DO NOTHING RETURNING rev', [STATE_ROW, payload, prepared.nextExpiryAt, prepared.checked ? 1 : null])
        : await query('UPDATE idgate_shared_state SET rev = rev + 1, payload = $3, updated_at = now(), next_expiry_at = $5, expiry_revision = $6 WHERE id = $1 AND rev = $2 AND rev < $4 RETURNING rev', [STATE_ROW, baseRev, payload, MAX_REV, prepared.nextExpiryAt, prepared.checked ? baseRev + 1 : null])
      if (rows.length) committed?.(prepared.data)
      return rows.length ? revisionNumber(rows[0].rev) : null
    },
  }
  return withExpiry(store, async () => {
    await ready()
    const rows = await query('SELECT rev, next_expiry_at, expiry_revision FROM idgate_shared_state WHERE id = $1', [STATE_ROW])
    const rev = revisionNumber(rows[0]?.rev)
    return { rev, checked: rows[0]?.expiry_revision != null && Number(rows[0].expiry_revision) === rev,
      nextExpiryAt: rows[0]?.next_expiry_at == null ? null : Number(rows[0].next_expiry_at) }
  }, async (rev, next) => {
    const rows = await query('UPDATE idgate_shared_state SET next_expiry_at = $3, expiry_revision = rev WHERE id = $1 AND rev = $2 RETURNING rev', [STATE_ROW, rev, next])
    return rows.length > 0
  }, options)
}

type RedisAccess = Pick<Redis, 'get' | 'mget' | 'eval'>
type RedisSnapshot = { rev: number; data?: World | null; payload?: string | null }
// Both keys change in the same Lua execution. A reset retains an incremented tombstone revision.
const REDIS_CAS = `local counter = tonumber(redis.call('GET', KEYS[2]) or '0')
local raw = redis.call('GET', KEYS[1])
local stored = raw and cjson.decode(raw) or nil
local current = math.max(counter, stored and tonumber(stored.rev) or 0)
if current ~= tonumber(ARGV[1]) or current >= tonumber(ARGV[3]) then return -1 end
local next = current + 1
local record = cjson.decode(ARGV[2])
record.rev = next
redis.call('SET', KEYS[1], cjson.encode(record))
redis.call('SET', KEYS[2], tostring(next))
local meta = cjson.decode(ARGV[4])
meta.rev = next
redis.call('SET', KEYS[3], cjson.encode(meta))
return next`

const REDIS_EXPIRY_META_CAS = `local counter = tonumber(redis.call('GET', KEYS[2]) or '0')
local raw = redis.call('GET', KEYS[1])
local stored = raw and cjson.decode(raw) or nil
local current = math.max(counter, stored and tonumber(stored.rev) or 0)
if current ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[3], ARGV[2])
redis.call('SET', KEYS[2], tostring(current))
return 1`

export function createRedisStateStore(redis: RedisAccess, options: ExpiryOptions = {}): SharedStateStore {
  const store: SharedStateStore = {
    async revision() {
      const counter = await redis.get<number>(REDIS_REV_KEY)
      if (counter != null) return revisionNumber(counter)
      // Legacy imports might omit the small counter key. This path is never used after a new write.
      const stored = await redis.get<RedisSnapshot>(REDIS_DATA_KEY)
      return revisionNumber(stored?.rev)
    },
    async snapshot() {
      // Read both atomically; separate reads can pair old data with a new revision.
      const [stored, counter] = await redis.mget<[RedisSnapshot | null, number | null]>(REDIS_DATA_KEY, REDIS_REV_KEY)
      const rev = Math.max(revisionNumber(stored?.rev), revisionNumber(counter))
      if (!stored) return { rev, data: null }
      // Keep v1.6's {rev,data} records readable while future writes use compression.
      const data = Object.prototype.hasOwnProperty.call(stored, 'payload')
        ? decodeWorld(stored.payload ?? null)
        : stored.data ? sanitizeWorld(stored.data) : null
      return { rev, data }
    },
    async compareAndSwap(baseRev, data, committed) {
      const prepared = prepareExpiry(data, options)
      const result = await redis.eval<[number, string, number, string], number>(REDIS_CAS, [REDIS_DATA_KEY, REDIS_REV_KEY, REDIS_EXPIRY_KEY],
        [baseRev, JSON.stringify({ payload: encodeWorld(prepared.data) }), MAX_REV, JSON.stringify({ checked: prepared.checked, nextExpiryAt: prepared.nextExpiryAt })])
      if (result !== -1) committed?.(prepared.data)
      return result === -1 ? null : revisionNumber(result)
    },
  }
  return withExpiry(store, async () => {
    const [counter, meta] = await redis.mget<[number | null, ExpiryMetadata | null]>(REDIS_REV_KEY, REDIS_EXPIRY_KEY)
    const rev = counter == null ? await store.revision() : revisionNumber(counter)
    return { rev, checked: meta?.rev === rev && meta.checked === true, nextExpiryAt: meta?.nextExpiryAt ?? null }
  }, async (rev, nextExpiryAt) => (await redis.eval<[number, string], number>(REDIS_EXPIRY_META_CAS, [REDIS_DATA_KEY, REDIS_REV_KEY, REDIS_EXPIRY_KEY],
    [rev, JSON.stringify({ rev, checked: true, nextExpiryAt })])) === 1, options)
}

let selectedKey = ''
let selected: SharedStateStore | null = null

export function stateStoreFromEnv(env: NodeJS.ProcessEnv = process.env): SharedStateStore | null {
  const key = env.IDGATE_STATE_DATABASE_URL || (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? env.UPSTASH_REDIS_REST_URL + ':' + env.UPSTASH_REDIS_REST_TOKEN : '')
  if (!key) return null
  if (key !== selectedKey || !selected) {
    const query = neonQueryFromEnv(env)
    selected = query ? createNeonStateStore(query) : createRedisStateStore(new Redis({ url: env.UPSTASH_REDIS_REST_URL!, token: env.UPSTASH_REDIS_REST_TOKEN! }))
    selectedKey = key
  }
  return selected
}
