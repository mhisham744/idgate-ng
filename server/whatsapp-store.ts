import { Redis } from '@upstash/redis'
import { initializeOnce, neonQueryFromEnv } from './database.js'
import type { Query } from './database.js'

export type WhatsAppMessage = { id: string; dir: 'in' | 'out'; peer: string; text: string; at: string }
export interface WhatsAppStore {
  list(peer: string): Promise<WhatsAppMessage[]>
  append(message: WhatsAppMessage): Promise<void>
}

const SCHEMA = `CREATE TABLE IF NOT EXISTS idgate_whatsapp_messages (
  peer text NOT NULL,
  id text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  body text NOT NULL,
  sent_at timestamptz NOT NULL,
  PRIMARY KEY (peer, id)
)`

export function createNeonWhatsAppStore(query: Query): WhatsAppStore {
  const ready = initializeOnce(query, SCHEMA)
  return {
    async list(peer) {
      await ready()
      const rows = await query('SELECT id, direction, body, sent_at FROM idgate_whatsapp_messages WHERE peer = $1 ORDER BY sent_at DESC, id DESC LIMIT 200', [peer])
      return rows.reverse().map(row => ({ id: String(row.id), dir: row.direction as 'in' | 'out', peer, text: String(row.body), at: new Date(String(row.sent_at)).toISOString() }))
    },
    async append(message) {
      await ready()
      await query('INSERT INTO idgate_whatsapp_messages (peer, id, direction, body, sent_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (peer, id) DO NOTHING', [message.peer, message.id, message.dir, message.text, message.at])
      await query('DELETE FROM idgate_whatsapp_messages WHERE peer = $1 AND id IN (SELECT id FROM idgate_whatsapp_messages WHERE peer = $1 ORDER BY sent_at DESC, id DESC OFFSET 200)', [message.peer])
    },
  }
}

export function createRedisWhatsAppStore(redis: Pick<Redis, 'lrange' | 'lpush' | 'ltrim'>): WhatsAppStore {
  return {
    async list(peer) {
      const raw = await redis.lrange('wa:thread:' + peer, 0, 199)
      return raw.flatMap(item => {
        try {
          const value = typeof item === 'string' ? JSON.parse(item) : item
          return value && typeof value === 'object' ? [value as WhatsAppMessage] : []
        } catch { return [] }
      }).reverse()
    },
    async append(message) {
      const key = 'wa:thread:' + message.peer
      await redis.lpush(key, message)
      await redis.ltrim(key, 0, 199)
    },
  }
}

let selectedKey = ''
let selected: WhatsAppStore | null = null

export function whatsAppStoreFromEnv(env: NodeJS.ProcessEnv = process.env): WhatsAppStore | null {
  const key = env.IDGATE_STATE_DATABASE_URL || (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? env.UPSTASH_REDIS_REST_URL + ':' + env.UPSTASH_REDIS_REST_TOKEN : '')
  if (!key) return null
  if (key !== selectedKey || !selected) {
    const query = neonQueryFromEnv(env)
    selected = query ? createNeonWhatsAppStore(query) : createRedisWhatsAppStore(new Redis({ url: env.UPSTASH_REDIS_REST_URL!, token: env.UPSTASH_REDIS_REST_TOKEN! }))
    selectedKey = key
  }
  return selected
}
