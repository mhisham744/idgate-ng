import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { initializeOnce, type Query } from './database.js'
export const SESSION_MS = 12 * 60 * 60 * 1000
export const IDLE_MS = 30 * 60 * 1000
export const RECENT_MS = 5 * 60 * 1000
export const CEREMONY_MS = 5 * 60 * 1000
export const RECOVERY_MS = 24 * 60 * 60 * 1000
export const token = () => randomBytes(32).toString('base64url')
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export type IdentitySession = { hash: string; subjectId: string; displayName: string; csrfToken: string; mode: 'full' | 'recovery'; createdAt: number; expiresAt: number; lastSeenAt: number; authenticatedAt: number; recoveryAvailableAt?: number; credentialId?: string; assuranceGeneration: number }
export type StoredCredential = { id: string; subjectId: string; publicKey: string; counter: number; transports: string[]; label: string; createdAt: number; lastUsedAt?: number; backedUp: boolean }
export type Ceremony = { hash: string; purpose: 'register' | 'login' | 'stepup' | 'credential'; challenge: string; subjectId?: string; displayName?: string; sessionHash?: string; expiresAt: number }
const schemas = [
  'CREATE TABLE IF NOT EXISTS idgate_identity_subjects (id text PRIMARY KEY, display_name text NOT NULL, created_at bigint NOT NULL, credential_count integer NOT NULL DEFAULT 0, version bigint NOT NULL DEFAULT 0, recovery_generation bigint NOT NULL DEFAULT 0, recovery_code_generation bigint NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_credentials (id text PRIMARY KEY, subject_id text NOT NULL REFERENCES idgate_identity_subjects(id), public_key text NOT NULL, counter bigint NOT NULL, transports jsonb NOT NULL, label text NOT NULL, created_at bigint NOT NULL, last_used_at bigint, backed_up boolean NOT NULL)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_sessions (hash text PRIMARY KEY, subject_id text NOT NULL REFERENCES idgate_identity_subjects(id), csrf_token text NOT NULL, mode text NOT NULL, created_at bigint NOT NULL, expires_at bigint NOT NULL, last_seen_at bigint NOT NULL, authenticated_at bigint NOT NULL, recovery_available_at bigint, credential_id text, recovery_generation bigint NOT NULL DEFAULT 0, recovery_code_generation bigint NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS idgate_identity_session_subject ON idgate_identity_sessions(subject_id)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_ceremonies (hash text PRIMARY KEY, purpose text NOT NULL, challenge text NOT NULL, subject_id text, display_name text, session_hash text, expires_at bigint NOT NULL)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_recovery (hash text PRIMARY KEY, subject_id text NOT NULL REFERENCES idgate_identity_subjects(id), created_at bigint NOT NULL, used_at bigint, generation bigint NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_audit (id text PRIMARY KEY, subject_id text NOT NULL REFERENCES idgate_identity_subjects(id), event text NOT NULL, at bigint NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idgate_identity_audit_subject ON idgate_identity_audit(subject_id, at DESC)',
  'CREATE TABLE IF NOT EXISTS idgate_identity_limits (key text PRIMARY KEY, count integer NOT NULL, expires_at bigint NOT NULL)',
]
const credentialFrom = (r: any): StoredCredential => ({ id: r.id, subjectId: r.subject_id, publicKey: r.public_key, counter: Number(r.counter), transports: r.transports, label: r.label, createdAt: Number(r.created_at), lastUsedAt: r.last_used_at == null ? undefined : Number(r.last_used_at), backedUp: r.backed_up })
export function createIdentityStore(query: Query) {
  const init = schemas.map(sql => initializeOnce(query, sql))
  const ready = async () => { for (const start of init) await start() }
  return {
    query, ready,
    async limit(key: string, maximum: number, periodMs: number, now: number) {
      await ready()
      const bucket = digest(key + ':' + Math.floor(now / periodMs))
      const rows = await query('INSERT INTO idgate_identity_limits (key, count, expires_at) VALUES ($1, 1, $2) ON CONFLICT (key) DO UPDATE SET count = idgate_identity_limits.count + 1 WHERE idgate_identity_limits.count < $3 RETURNING count', [bucket, now + periodMs * 2, maximum])
      return rows.length > 0
    },
    async cleanup(now: number) {
      await query('DELETE FROM idgate_identity_ceremonies WHERE hash IN (SELECT hash FROM idgate_identity_ceremonies WHERE expires_at < $1 LIMIT 100)', [now])
      await query('DELETE FROM idgate_identity_limits WHERE key IN (SELECT key FROM idgate_identity_limits WHERE expires_at < $1 LIMIT 100)', [now])
      await query('DELETE FROM idgate_identity_sessions WHERE hash IN (SELECT hash FROM idgate_identity_sessions WHERE expires_at < $1 LIMIT 100)', [now])
    },
    async ceremony(value: Omit<Ceremony, 'hash'>) {
      const secret = token()
      await query('INSERT INTO idgate_identity_ceremonies (hash,purpose,challenge,subject_id,display_name,session_hash,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [digest(secret), value.purpose, value.challenge, value.subjectId ?? null, value.displayName ?? null, value.sessionHash ?? null, value.expiresAt])
      return secret
    },
    async consumeCeremony(secret: string, purpose: Ceremony['purpose'], now: number, sessionHash?: string): Promise<Ceremony | null> {
      const rows = await query('DELETE FROM idgate_identity_ceremonies WHERE hash=$1 AND purpose=$2 AND expires_at>$3 AND (session_hash IS NULL OR session_hash=$4) RETURNING *', [digest(secret), purpose, now, sessionHash ?? null])
      const r = rows[0]
      return r ? { hash: String(r.hash), purpose: r.purpose as Ceremony['purpose'], challenge: String(r.challenge), subjectId: r.subject_id as string | undefined, displayName: r.display_name as string | undefined, sessionHash: r.session_hash as string | undefined, expiresAt: Number(r.expires_at) } : null
    },
    async newIdentity(subjectId: string, displayName: string, credential: Omit<StoredCredential, 'subjectId'>) {
      const rows = await query('WITH subject AS (INSERT INTO idgate_identity_subjects(id,display_name,created_at,credential_count) VALUES($1,$2,$3,1) RETURNING id) INSERT INTO idgate_identity_credentials(id,subject_id,public_key,counter,transports,label,created_at,backed_up) SELECT $4,id,$5,$6,$7::jsonb,$8,$3,$9 FROM subject RETURNING id', [subjectId, displayName, credential.createdAt, credential.id, credential.publicKey, credential.counter, JSON.stringify(credential.transports), credential.label, credential.backedUp])
      return rows.length > 0
    },
    async subject(id: string) { return (await query('SELECT id,display_name,version,credential_count,recovery_generation FROM idgate_identity_subjects WHERE id=$1', [id]))[0] },
    async credential(id: string) { const r = (await query('SELECT * FROM idgate_identity_credentials WHERE id=$1', [id]))[0]; return r ? credentialFrom(r) : null },
    async credentials(subjectId: string) { return (await query('SELECT * FROM idgate_identity_credentials WHERE subject_id=$1 ORDER BY created_at', [subjectId])).map(credentialFrom) },
    async authenticateCredential(credential: StoredCredential, counter: number, backedUp: boolean, now: number) {
      const rows = await query('UPDATE idgate_identity_credentials SET counter=$3,last_used_at=$4,backed_up=$5 WHERE id=$1 AND counter=$2 RETURNING id', [credential.id, credential.counter, counter, now, backedUp])
      return rows.length > 0
    },
    async addCredential(subjectId: string, credential: Omit<StoredCredential, 'subjectId'>, generation: number, sessionHash: string, now: number) {
      const subject = await this.subject(subjectId)
      if (!subject || Number(subject.recovery_generation) !== generation) return false
      const rows = await query("WITH subject AS (UPDATE idgate_identity_subjects SET credential_count=credential_count+1,version=version+1 WHERE id=$1 AND version=$2 AND credential_count<10 AND EXISTS(SELECT 1 FROM idgate_identity_sessions WHERE hash=$10 AND subject_id=$1 AND mode='full' AND expires_at>$11 AND recovery_generation=$12) RETURNING id) INSERT INTO idgate_identity_credentials(id,subject_id,public_key,counter,transports,label,created_at,backed_up) SELECT $3,id,$4,$5,$6::jsonb,$7,$8,$9 FROM subject RETURNING id", [subjectId, subject.version, credential.id, credential.publicKey, credential.counter, JSON.stringify(credential.transports), credential.label, credential.createdAt, credential.backedUp, sessionHash, now, generation])
      return rows.length > 0
    },
    async deleteCredential(subjectId: string, credentialId: string, generation: number, sessionHash: string, now: number) {
      const subject = await this.subject(subjectId)
      if (!subject || Number(subject.recovery_generation) !== generation) return false
      const rows = await query("WITH subject AS (UPDATE idgate_identity_subjects SET credential_count=credential_count-1,version=version+1 WHERE id=$1 AND version=$2 AND credential_count>1 AND EXISTS(SELECT 1 FROM idgate_identity_credentials WHERE id=$3 AND subject_id=$1) AND EXISTS(SELECT 1 FROM idgate_identity_sessions WHERE hash=$4 AND subject_id=$1 AND mode='full' AND expires_at>$5 AND recovery_generation=$6) RETURNING id), deleted AS (DELETE FROM idgate_identity_credentials WHERE id=$3 AND subject_id IN(SELECT id FROM subject) RETURNING id), sessions AS (DELETE FROM idgate_identity_sessions WHERE credential_id IN(SELECT id FROM deleted) RETURNING hash) SELECT id FROM deleted", [subjectId, subject.version, credentialId, sessionHash, now, generation])
      return rows.length > 0
    },
    async createSession(subjectId: string, now: number, mode: 'full' | 'recovery', credentialId?: string, expectedGeneration?: number) {
      const secret = token(), csrf = token(), available = mode === 'recovery' ? now + RECOVERY_MS : null
      const expiry = mode === 'recovery' ? now + RECOVERY_MS + SESSION_MS : now + SESSION_MS
      const rows = await query("INSERT INTO idgate_identity_sessions(hash,subject_id,csrf_token,mode,created_at,expires_at,last_seen_at,authenticated_at,recovery_available_at,credential_id,recovery_generation,recovery_code_generation) SELECT $1,id,$3,$4,$5,$6,$5,$5,$7,$8,recovery_generation,recovery_code_generation FROM idgate_identity_subjects WHERE id=$2 AND ($9::bigint IS NULL OR recovery_code_generation=$9) AND ($4='recovery' OR EXISTS(SELECT 1 FROM idgate_identity_credentials WHERE id=$8 AND subject_id=$2)) RETURNING hash", [digest(secret), subjectId, csrf, mode, now, expiry, available, credentialId ?? null, expectedGeneration ?? null])
      if (!rows.length) throw new Error('identity-session-failed')
      await query('DELETE FROM idgate_identity_sessions WHERE hash IN(SELECT hash FROM idgate_identity_sessions WHERE subject_id=$1 AND hash<>$2 ORDER BY created_at DESC OFFSET 9)', [subjectId, digest(secret)])
      return { secret, csrf, expiry }
    },
    async session(secret: string, now: number): Promise<IdentitySession | null> {
      const rows = await query("WITH active AS (UPDATE idgate_identity_sessions SET last_seen_at=$2 WHERE hash=$1 AND expires_at>$2 AND (mode='recovery' OR last_seen_at>$3) AND recovery_generation=(SELECT recovery_generation FROM idgate_identity_subjects WHERE id=subject_id) AND (mode!='recovery' OR recovery_code_generation=(SELECT recovery_code_generation FROM idgate_identity_subjects WHERE id=subject_id)) AND (mode='recovery' OR EXISTS(SELECT 1 FROM idgate_identity_credentials WHERE id=credential_id AND subject_id=idgate_identity_sessions.subject_id)) RETURNING *) SELECT active.*,subjects.display_name FROM active JOIN idgate_identity_subjects subjects ON subjects.id=active.subject_id", [digest(secret), now, now - IDLE_MS])
      const r: any = rows[0]
      return r ? { hash: r.hash, subjectId: r.subject_id, displayName: r.display_name, csrfToken: r.csrf_token, mode: r.mode, createdAt: Number(r.created_at), expiresAt: Number(r.expires_at), lastSeenAt: Number(r.last_seen_at), authenticatedAt: Number(r.authenticated_at), recoveryAvailableAt: r.recovery_available_at == null ? undefined : Number(r.recovery_available_at), credentialId: r.credential_id ?? undefined, assuranceGeneration: Number(r.recovery_generation) } : null
    },
    async stepUp(session: IdentitySession, credentialId: string, now: number) { await query('UPDATE idgate_identity_sessions SET authenticated_at=$2,credential_id=$3 WHERE hash=$1', [session.hash, now, credentialId]) },
    async logout(hash: string) { await query('DELETE FROM idgate_identity_sessions WHERE hash=$1', [hash]) },
    async logoutAll(subjectId: string, generation: number, sessionHash: string, now: number) {
      const rows = await query("DELETE FROM idgate_identity_sessions WHERE subject_id=$1 AND EXISTS(SELECT 1 FROM idgate_identity_sessions current_session WHERE current_session.hash=$2 AND current_session.subject_id=$1 AND current_session.mode='full' AND current_session.expires_at>$3 AND current_session.recovery_generation=$4) RETURNING hash", [subjectId, sessionHash, now, generation])
      return rows.length > 0
    },
    async recoveryCodes(subjectId: string, now: number, generation: number, sessionHash: string) {
      const codes = Array.from({ length: 8 }, () => randomBytes(16).toString('hex').match(/.{1,8}/g)!.join('-'))
      const hashes = codes.map(code => digest(code.replace(/-/g, '')))
      const rows = await query("WITH subject AS (UPDATE idgate_identity_subjects SET recovery_code_generation=recovery_code_generation+1 WHERE id=$1 AND recovery_generation=$4 AND EXISTS(SELECT 1 FROM idgate_identity_sessions WHERE hash=$5 AND subject_id=$1 AND mode='full' AND expires_at>$2 AND recovery_generation=$4) RETURNING id,recovery_code_generation), old AS (DELETE FROM idgate_identity_recovery WHERE subject_id IN(SELECT id FROM subject) RETURNING hash) INSERT INTO idgate_identity_recovery(hash,subject_id,created_at,generation) SELECT value,$1,$2,subject.recovery_code_generation FROM jsonb_array_elements_text($3::jsonb),subject RETURNING hash", [subjectId, now, JSON.stringify(hashes), generation, sessionHash])
      return rows.length === codes.length ? codes : null
    },
    async consumeRecovery(code: string, now: number) {
      const rows = await query('UPDATE idgate_identity_recovery SET used_at=$2 WHERE hash=$1 AND used_at IS NULL AND generation=(SELECT recovery_code_generation FROM idgate_identity_subjects WHERE id=subject_id) RETURNING subject_id,generation', [digest(code.replace(/-/g, '').toLowerCase()), now])
      return rows[0] ? { subjectId: String(rows[0].subject_id), generation: Number(rows[0].generation) } : null
    },
    async recoveryRemaining(subjectId: string) { return Number((await query('SELECT count(*) AS count FROM idgate_identity_recovery WHERE subject_id=$1 AND used_at IS NULL AND generation=(SELECT recovery_code_generation FROM idgate_identity_subjects WHERE id=$1)', [subjectId]))[0]?.count ?? 0) },
    async cancelRecovery(subjectId: string, generation: number, sessionHash: string, now: number) {
      const rows = await query("WITH updated AS (UPDATE idgate_identity_subjects SET recovery_code_generation=recovery_code_generation+1 WHERE id=$1 AND recovery_generation=$2 AND EXISTS(SELECT 1 FROM idgate_identity_sessions WHERE hash=$3 AND subject_id=$1 AND mode='full' AND expires_at>$4 AND recovery_generation=$2) RETURNING id), removed AS (DELETE FROM idgate_identity_sessions WHERE mode='recovery' AND subject_id IN(SELECT id FROM updated)) SELECT id FROM updated", [subjectId, generation, sessionHash, now])
      return rows.length > 0
    },
    async completeRecovery(session: IdentitySession, credential: Omit<StoredCredential, 'subjectId'>, now: number) {
      const rows = await query("WITH allowed AS (UPDATE idgate_identity_subjects SET credential_count=1,version=version+1,recovery_generation=recovery_generation+1,recovery_code_generation=recovery_code_generation+1 WHERE id=$1 AND recovery_generation=(SELECT recovery_generation FROM idgate_identity_sessions WHERE hash=$2 AND mode='recovery' AND expires_at>$3 AND recovery_available_at<=$3 AND recovery_code_generation=idgate_identity_subjects.recovery_code_generation) RETURNING id), old_keys AS (DELETE FROM idgate_identity_credentials WHERE subject_id IN(SELECT id FROM allowed)), old_sessions AS (DELETE FROM idgate_identity_sessions WHERE subject_id IN(SELECT id FROM allowed)), old_codes AS (DELETE FROM idgate_identity_recovery WHERE subject_id IN(SELECT id FROM allowed)) INSERT INTO idgate_identity_credentials(id,subject_id,public_key,counter,transports,label,created_at,backed_up) SELECT $4,id,$5,$6,$7::jsonb,$8,$3,$9 FROM allowed RETURNING id", [session.subjectId, session.hash, now, credential.id, credential.publicKey, credential.counter, JSON.stringify(credential.transports), credential.label, credential.backedUp])
      return rows.length > 0
    },
    async audit(subjectId: string, event: string, now: number) { await query('INSERT INTO idgate_identity_audit(id,subject_id,event,at) VALUES($1,$2,$3,$4)', [randomUUID(), subjectId, event.slice(0,80), now]) },
    async auditLog(subjectId: string) { return (await query('SELECT event,at FROM idgate_identity_audit WHERE subject_id=$1 ORDER BY at DESC LIMIT 30', [subjectId])).map(r => ({ event: String(r.event), at: new Date(Number(r.at)).toISOString() })) },
  }
}
export type IdentityStore = ReturnType<typeof createIdentityStore>
