import { initializeOnce, neonQueryFromEnv } from './database.js'
import type { Query } from './database.js'
import { PRESENCE_BUSY_MS, PRESENCE_AWAY_MS, PRESENCE_LEASE_MS } from '../src/lib/presenceModel.js'
import type { PresenceHeartbeat, PresenceReply } from '../src/lib/presenceModel.js'

export const MAX_PRESENCE_SESSIONS = 16
export const MAX_PRESENCE_ROWS = 10_000
const TOMBSTONE_MS = 24 * 60 * 60_000
export const PRESENCE_SCHEMA = `CREATE TABLE IF NOT EXISTS idgate_presence_sessions (
  normal_id varchar(100) NOT NULL, session_id uuid NOT NULL, sequence bigint NOT NULL,
  last_active bigint NOT NULL, expires_at bigint NOT NULL, retain_until bigint NOT NULL,
  PRIMARY KEY (normal_id, session_id)
)`
const RECORD_PRESENCE = `CREATE OR REPLACE FUNCTION idgate_record_presence(
  p_normal text, p_session uuid, p_sequence bigint, p_active bigint, p_expiry bigint, p_retain bigint, p_now bigint
) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE previous idgate_presence_sessions%ROWTYPE;
BEGIN
  -- Serialize the short allocation check so simultaneous serverless instances cannot exceed the caps.
  PERFORM pg_advisory_xact_lock(739401717);
  DELETE FROM idgate_presence_sessions WHERE retain_until <= p_now;
  SELECT * INTO previous FROM idgate_presence_sessions WHERE normal_id = p_normal AND session_id = p_session;
  IF FOUND AND previous.sequence >= p_sequence THEN RETURN true; END IF;
  IF previous.normal_id IS NULL AND (SELECT COUNT(*) FROM idgate_presence_sessions) >= ${MAX_PRESENCE_ROWS} THEN RETURN false; END IF;
  IF p_expiry > p_now AND (previous.normal_id IS NULL OR previous.expires_at <= p_now) AND
    (SELECT COUNT(*) FROM idgate_presence_sessions WHERE normal_id = p_normal AND expires_at > p_now) >= ${MAX_PRESENCE_SESSIONS}
    THEN RETURN false; END IF;
  INSERT INTO idgate_presence_sessions (normal_id, session_id, sequence, last_active, expires_at, retain_until)
    VALUES (p_normal, p_session, p_sequence, p_active, p_expiry, p_retain)
    ON CONFLICT (normal_id, session_id) DO UPDATE SET sequence = EXCLUDED.sequence, last_active = EXCLUDED.last_active,
      expires_at = EXCLUDED.expires_at, retain_until = EXCLUDED.retain_until;
  RETURN true;
END $$`
export interface PresenceStore { exchange: (heartbeat: PresenceHeartbeat) => Promise<PresenceReply> }
/** A tiny lease table; deliberately never reads or rewrites idgate_shared_state. */
export function createNeonPresenceStore(query: Query, clock: () => number = Date.now): PresenceStore {
  const initialize = initializeOnce(async () => {
    await query(PRESENCE_SCHEMA)
    await query('CREATE INDEX IF NOT EXISTS idgate_presence_retention ON idgate_presence_sessions (retain_until)')
    await query(RECORD_PRESENCE)
    return []
  }, '')
  return { async exchange(h) {
    await initialize()
    const now = clock()
    const accepted = await query('SELECT idgate_record_presence($1, $2::uuid, $3, $4, $5, $6, $7) AS accepted',
      [h.normalId, h.sessionId, h.sequence, now - h.idleMs, h.open ? now + PRESENCE_LEASE_MS : now, now + TOMBSTONE_MS, now])
    if (!accepted[0]?.accepted) throw new Error('presence-capacity')
    const rows = await query(`SELECT normal_id,
        MAX(LEAST(last_active + $4, expires_at)) AS active_until,
        MAX(LEAST(last_active + $5, expires_at)) AS busy_until, MAX(expires_at) AS away_until
      FROM idgate_presence_sessions WHERE normal_id = ANY($1::text[]) AND expires_at > $6
        AND NOT (normal_id = $2 AND session_id = $3::uuid) GROUP BY normal_id`,
    [h.ids, h.normalId, h.sessionId, PRESENCE_BUSY_MS, PRESENCE_AWAY_MS, now])
    const people: PresenceReply['people'] = {}
    for (const row of rows) people[String(row.normal_id)] = { activeUntil: Number(row.active_until), busyUntil: Number(row.busy_until), awayUntil: Number(row.away_until) }
    return { now, people }
  } }
}
let cachedQuery: Query | undefined
let cachedStore: PresenceStore | undefined
export function presenceStoreFromEnv(env: NodeJS.ProcessEnv = process.env): PresenceStore | null {
  const query = neonQueryFromEnv(env)
  if (!query) return null
  if (cachedQuery !== query) { cachedQuery = query; cachedStore = createNeonPresenceStore(query) }
  return cachedStore!
}
