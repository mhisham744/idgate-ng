import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { IdentityEvidence } from '../src/types/identityAssurance.js'
import type { IdentityProviders, IdentityProviderContext } from './identity-types.js'
import { IdentityError } from './identity-types.js'

const DAY = 86_400_000
const CONSENT_VERSION = 'identity-pilot-v1'
const SCHEMA = 'CREATE TABLE IF NOT EXISTS idgate_identity_evidence (' +
  "subject_id text NOT NULL, kind text NOT NULL CHECK(kind IN ('phone','proof'))," +
  'status text NOT NULL, reference text, masked text, request_id text NOT NULL,' +
  'started_at bigint NOT NULL, expires_at bigint NOT NULL, verified_at bigint,' +
  'attempts integer NOT NULL DEFAULT 0, detail text, assurance_generation bigint NOT NULL DEFAULT 0,' +
  'provider_mode text, integration_id text, workflow text, PRIMARY KEY(subject_id,kind))'
type Row = Record<string, unknown>
type ProviderOptions = { env?: NodeJS.ProcessEnv; fetch?: typeof globalThis.fetch }
const iso = (time: unknown) => new Date(Number(time)).toISOString()
const fail = (code: string, status = 400, message = code): never => { throw new IdentityError(code, status, message) }
const safeUUID = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)
// Parameters are appended by the server, never interpolated from request input.
const activeSession = (first: number) => "EXISTS(SELECT 1 FROM idgate_identity_sessions s JOIN idgate_identity_subjects p ON p.id=s.subject_id WHERE s.hash=$" + first + " AND s.subject_id=$" + (first + 1) + " AND s.mode='full' AND s.expires_at>$" + (first + 2) + ' AND s.recovery_generation=$' + (first + 3) + ' AND p.recovery_generation=s.recovery_generation)'
const sessionValues = (ctx: IdentityProviderContext) => [ctx.sessionHash, ctx.subjectId, ctx.now, ctx.assuranceGeneration]
function httpsOrigin(value: string | undefined): string | undefined {
  try { const url = new URL(value || ''); return url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash ? url.origin : undefined } catch { return undefined }
}

/** Hosted proofing keeps documents and biometric media out of IDGate and demo snapshots. */
export function createIdentityProviders(options: ProviderOptions = {}): IdentityProviders {
  const env = options.env ?? process.env, fetcher = options.fetch ?? globalThis.fetch
  const account = env.IDGATE_TWILIO_ACCOUNT_SID, token = env.IDGATE_TWILIO_AUTH_TOKEN, service = env.IDGATE_TWILIO_VERIFY_SID
  const pepper = env.IDGATE_IDENTITY_PROVIDER_PEPPER || ''
  const prefixes = (env.IDGATE_SMS_ALLOWED_PREFIXES || '').split(',').map(x => x.trim()).filter(x => /^[+][1-9][0-9]{0,3}$/.test(x))
  const veriffOrigin = httpsOrigin(env.IDGATE_VERIFF_API_ORIGIN), hostedOrigin = httpsOrigin(env.IDGATE_VERIFF_HOSTED_ORIGIN)
  const integration = env.IDGATE_VERIFF_INTEGRATION_ID, apiKey = env.IDGATE_VERIFF_API_KEY, secret = env.IDGATE_VERIFF_SHARED_SECRET
  const proofMode = env.IDGATE_VERIFF_MODE
  const capabilities = {
    phone: !!(account && /^AC[a-f0-9]{32}$/i.test(account) && token && service && /^VA[a-f0-9]{32}$/i.test(service) && pepper.length >= 32 && prefixes.length),
    proof: !!(veriffOrigin && hostedOrigin && apiKey && secret && safeUUID(integration) &&
      env.IDGATE_VERIFF_WORKFLOW === 'document-selfie-liveness-reviewed' &&
      (proofMode === 'test' || proofMode === 'live' && env.IDGATE_IDENTITY_LIVE_PROOFING_APPROVED === 'true')),
  }
  const readyQueries = new WeakMap<object, Promise<void>>()
  async function ready(ctx: IdentityProviderContext) {
    let task = readyQueries.get(ctx.query)
    if (!task) { task = ctx.query(SCHEMA).then(() => undefined).catch(error => { readyQueries.delete(ctx.query); throw error }); readyQueries.set(ctx.query, task) }
    await task
  }
  const read = async (ctx: IdentityProviderContext, kind: string) => (await ctx.query('SELECT * FROM idgate_identity_evidence WHERE subject_id=$1 AND kind=$2', [ctx.subjectId, kind]))[0]
  function evidence(row: Row | undefined, kind: 'phone' | 'proof', now: number, generation: number): IdentityEvidence {
    if (!row) return { status: capabilities[kind] ? 'not_started' : 'not_connected' }
    if (Number(row.assurance_generation) !== generation) return { status: 'review_required', detail: 'Reverification required after account recovery.' }
    const state = String(row.status), pending = ['sending', 'checking', 'pending'].includes(state)
    return { status: Number(row.expires_at) <= now && (state === 'verified' || pending) ? 'expired' : pending ? 'pending' : state as IdentityEvidence['status'],
      provider: kind === 'phone' ? 'Twilio Verify' : 'Veriff',
      ...(row.verified_at ? { verifiedAt: iso(row.verified_at) } : {}), expiresAt: iso(row.expires_at),
      detail: String(row.detail || (kind === 'phone' ? row.masked || '' : 'Document and selfie check')),
    }
  }
  async function limited(ctx: IdentityProviderContext, key: string, n: number, period: number) {
    if (!await ctx.limit('provider:' + key, n, period)) fail('verification-rate-limit', 429, 'Too many attempts. Please wait before trying again.')
  }
  const digestPhone = (phone: string) => createHmac('sha256', pepper).update(phone).digest('hex')
  async function jsonResponse(response: Response): Promise<any> {
    if (!response.ok) fail('provider-unavailable', 503, 'The verification provider could not complete this request. Please try again later.')
    const text = await response.text()
    if (text.length > 256_000) fail('provider-invalid-response', 503)
    try { return JSON.parse(text) } catch { return fail('provider-invalid-response', 503) }
  }
  async function twilio(path: string, values: Record<string, string>) {
    try {
      return await jsonResponse(await fetcher('https://verify.twilio.com/v2/Services/' + service + '/' + path, { method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(account + ':' + token).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(values), redirect: 'error', signal: AbortSignal.timeout(12_000) }))
    } catch (error) { if (error instanceof IdentityError) throw error; return fail('provider-unavailable', 503) }
  }
  async function veriff(path: string, body?: string, sessionId?: string): Promise<any> {
    try {
      const response = await fetcher(veriffOrigin + '/v1/' + path, { method: body ? 'POST' : 'GET',
        headers: { 'X-AUTH-CLIENT': apiKey!, 'X-HMAC-SIGNATURE': createHmac('sha256', secret!).update(body || sessionId || '').digest('hex'), 'Content-Type': 'application/json' },
        ...(body ? { body } : {}), redirect: 'error', signal: AbortSignal.timeout(12_000) })
      if (!response.ok) fail('provider-unavailable', 503)
      const raw = await response.text(), signature = response.headers.get('vrf-hmac-signature') || response.headers.get('x-hmac-signature') || ''
      const client = response.headers.get('vrf-auth-client') || response.headers.get('x-auth-client')
      const expected = createHmac('sha256', secret!).update(raw).digest()
      if (raw.length > 256_000 || !/^[a-f0-9]{64}$/i.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, 'hex')) || client !== apiKey || response.headers.get('vrf-integration-id') !== integration) fail('provider-invalid-signature', 503)
      const result = JSON.parse(raw)
      if (result.status !== 'success') fail('provider-invalid-response', 503)
      return result
    } catch (error) { if (error instanceof IdentityError) throw error; return fail('provider-unavailable', 503) }
  }
  async function reserve(ctx: IdentityProviderContext, kind: string, masked: string, ttl: number) {
    const id = randomUUID()
    const rows = await ctx.query("INSERT INTO idgate_identity_evidence(subject_id,kind,status,masked,request_id,started_at,expires_at,assurance_generation,provider_mode,integration_id,workflow) SELECT $1,$2,'sending',$3,$4,$5,$6,$7,$8,$9,$10 WHERE " + activeSession(11) + ' ' +
      "ON CONFLICT(subject_id,kind) DO UPDATE SET status='sending',masked=$3,reference=NULL,request_id=$4,started_at=$5,expires_at=$6,attempts=0,verified_at=NULL,detail=NULL,assurance_generation=$7,provider_mode=$8,integration_id=$9,workflow=$10 " +
      'WHERE idgate_identity_evidence.started_at < $5-60000 AND idgate_identity_evidence.assurance_generation<=$7 RETURNING request_id', [ctx.subjectId, kind, masked, id, ctx.now, ctx.now + ttl, ctx.assuranceGeneration, kind === 'proof' ? proofMode : null, kind === 'proof' ? integration : service, kind === 'proof' ? env.IDGATE_VERIFF_WORKFLOW : 'sms', ...sessionValues(ctx)])
    if (!rows.length) fail('verification-cooldown', 429, 'Please wait a minute before starting another verification.')
    return id
  }
  async function markFailed(ctx: IdentityProviderContext, kind: string, id: string) {
    await ctx.query("UPDATE idgate_identity_evidence SET status='failed',reference=NULL WHERE subject_id=$1 AND kind=$2 AND request_id=$3 AND status='sending'", [ctx.subjectId, kind, id])
  }

  return { capabilities,
    async status(ctx) { await ready(ctx); const rows = await ctx.query('SELECT * FROM idgate_identity_evidence WHERE subject_id=$1', [ctx.subjectId]); return { phone: evidence(rows.find(r => r.kind === 'phone'), 'phone', ctx.now, ctx.assuranceGeneration), proof: evidence(rows.find(r => r.kind === 'proof'), 'proof', ctx.now, ctx.assuranceGeneration) } },
    async onRecovery(ctx) {
      await ready(ctx)
      await ctx.query("UPDATE idgate_identity_evidence SET status='review_required', reference=NULL, verified_at=NULL, detail='Reverification required after account recovery.' WHERE subject_id=$1 AND assurance_generation<=$2", [ctx.subjectId, ctx.assuranceGeneration])
    },
    async action(ctx, body) {
      const action = String(body.action)
      if (!['phone-start', 'phone-check', 'proof-start', 'proof-refresh', 'evidence-forget'].includes(action)) fail('unknown-action')
      if (!ctx.recentAuth) fail('stepup-required', 403, 'Confirm your passkey before changing verification details.')
      await ready(ctx)
      if (action === 'evidence-forget') {
        if (body.confirm !== true) fail('confirmation-required')
        const allowed = await ctx.query('WITH allowed AS (SELECT 1 WHERE ' + activeSession(3) + '), removed AS (DELETE FROM idgate_identity_evidence WHERE subject_id=$1 AND assurance_generation<=$2 AND EXISTS(SELECT 1 FROM allowed)) SELECT * FROM allowed', [ctx.subjectId, ctx.assuranceGeneration, ...sessionValues(ctx)])
        if (!allowed.length) fail('session-required', 401, 'Sign in again before changing your evidence.')
        await ctx.audit('evidence.forgotten')
        return { ok: true, message: 'IDGate verification references removed. Provider records follow their separate retention policy; contact the service operator for erasure.' }
      }
      if (action.startsWith('phone-')) {
        if (!capabilities.phone) fail('phone-provider-not-configured', 503, 'Phone verification is not connected yet.')
        if (action === 'phone-start') {
          if (body.consent !== true || body.consentVersion !== CONSENT_VERSION) fail('consent-required')
          const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
          if (!/^[+][1-9][0-9]{7,14}$/.test(phone) || !prefixes.some(prefix => phone.startsWith(prefix))) fail('invalid-phone', 400, 'Enter a supported phone number with its country code.')
          await limited(ctx, 'sms-global', 50, DAY)
          await limited(ctx, 'sms-subject:' + ctx.subjectId, 3, DAY)
          await limited(ctx, 'sms-number:' + digestPhone(phone), 3, 3_600_000)
          const id = await reserve(ctx, 'phone', '•••• ' + phone.slice(-4), 300_000)
          try {
            const result = await twilio('Verifications', { To: phone, Channel: 'sms' })
            if (result.status !== 'pending' || !/^VE[a-f0-9]{32}$/i.test(result.sid) || result.service_sid !== service || result.to !== phone) fail('provider-invalid-response', 503)
            const saved = await ctx.query("UPDATE idgate_identity_evidence SET status='pending',reference=$3,detail=$4 WHERE subject_id=$1 AND kind='phone' AND request_id=$2 AND status='sending' AND " + activeSession(5) + ' RETURNING request_id', [ctx.subjectId, id, result.sid, '•••• ' + phone.slice(-4), ...sessionValues(ctx)])
            if (!saved.length) fail('verification-interrupted', 409)
            await ctx.audit('phone.consent.' + CONSENT_VERSION)
            await ctx.audit('phone.code_sent')
            return { ok: true, expiresAt: iso(ctx.now + 300_000), masked: '•••• ' + phone.slice(-4) }
          } catch (error) { await markFailed(ctx, 'phone', id); throw error }
        }
        const code = typeof body.code === 'string' ? body.code : ''
        if (!/^[0-9]{4,10}$/.test(code)) fail('invalid-code')
        const rows = await ctx.query("UPDATE idgate_identity_evidence SET status='checking',attempts=attempts+1 WHERE subject_id=$1 AND kind='phone' AND status='pending' AND expires_at>$2 AND attempts<5 AND assurance_generation=$3 AND " + activeSession(4) + ' RETURNING *', [ctx.subjectId, ctx.now, ctx.assuranceGeneration, ...sessionValues(ctx)])
        const row = rows[0]
        if (!row?.reference) fail('verification-expired', 400, 'This verification has expired or reached its attempt limit. Start again.')
        try {
          const result = await twilio('VerificationCheck', { VerificationSid: String(row.reference), Code: code })
          if (result.sid !== row.reference || result.service_sid !== service) fail('provider-invalid-response', 503)
          if (result.status !== 'approved') fail('incorrect-code', 400, 'The code did not match. Please try again.')
          const saved = await ctx.query("UPDATE idgate_identity_evidence SET status='verified',verified_at=$3,expires_at=$4,reference=NULL WHERE subject_id=$1 AND kind='phone' AND request_id=$2 AND status='checking' AND " + activeSession(5) + ' RETURNING request_id', [ctx.subjectId, row.request_id, ctx.now, ctx.now + 30 * DAY, ...sessionValues(ctx)])
          if (!saved.length) fail('verification-interrupted', 409)
          await ctx.audit('phone.verified')
          return { ok: true }
        } catch (error) { await ctx.query("UPDATE idgate_identity_evidence SET status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END WHERE subject_id=$1 AND kind='phone' AND request_id=$2 AND status='checking'", [ctx.subjectId, row.request_id]); throw error }
      }
      if (!capabilities.proof) fail('proof-provider-not-configured', 503, 'Document and facial verification is not connected yet.')
      if (action === 'proof-start') {
        if (body.consent !== true || body.consentVersion !== CONSENT_VERSION) fail('consent-required')
        const phone = evidence(await read(ctx, 'phone'), 'phone', ctx.now, ctx.assuranceGeneration)
        if (phone.status !== 'verified') fail('phone-verification-required', 403, 'Verify your phone before starting document verification.')
        await limited(ctx, 'proof-global', 20, DAY)
        await limited(ctx, 'proof-subject:' + ctx.subjectId, 2, DAY)
        const id = await reserve(ctx, 'proof', '', DAY)
        try {
          const request = JSON.stringify({ verification: { callback: env.IDGATE_IDENTITY_ORIGIN + '/#/identity', vendorData: id, endUserId: ctx.subjectId } })
          const result = await veriff('sessions', request), session = result.verification
          if (!session || !safeUUID(session.id) || typeof session.url !== 'string') fail('provider-invalid-response', 503)
          const url = new URL(session.url)
          if (url.origin !== hostedOrigin || url.username || url.password) fail('provider-invalid-redirect', 503)
          const rows = await ctx.query("UPDATE idgate_identity_evidence SET status='pending',reference=$3,detail=$4 WHERE subject_id=$1 AND kind='proof' AND request_id=$2 AND status='sending' AND " + activeSession(5) + ' RETURNING request_id', [ctx.subjectId, id, session.id, proofMode === 'test' ? 'Provider test mode; not legal identity evidence.' : 'Awaiting document and selfie review.', ...sessionValues(ctx)])
          if (!rows.length) fail('verification-interrupted', 409)
          await ctx.audit('proof.consent.' + CONSENT_VERSION)
          await ctx.audit('proof.started')
          return { url: url.href, provider: 'Veriff', testMode: proofMode === 'test' }
        } catch (error) { await markFailed(ctx, 'proof', id); throw error }
      }
      await limited(ctx, 'proof-refresh:' + ctx.subjectId, 6, 60_000)
      const row = await read(ctx, 'proof')
      if (!row || !safeUUID(row.reference) || Number(row.assurance_generation) !== ctx.assuranceGeneration || !['pending', 'verified', 'review_required'].includes(String(row.status)) || Number(row.expires_at) <= ctx.now) fail('verification-expired')
      if (row.integration_id !== integration || row.workflow !== env.IDGATE_VERIFF_WORKFLOW) fail('provider-integration-changed', 409, 'Start a new verification with the current provider integration.')
      const liveEvidence = row.provider_mode === 'live' && proofMode === 'live'
      const result = await veriff('sessions/' + row.reference + '/decision', undefined, String(row.reference)), decision = result.verification
      if (decision == null) return { ok: true, status: 'pending' }
      if (decision.id !== row.reference || decision.vendorData !== row.request_id || decision.endUserId !== ctx.subjectId) fail('provider-subject-mismatch', 503)
      let state: IdentityEvidence['status'] = 'review_required', detail = 'Provider review required.'
      const decisionTime = Date.parse(decision.decisionTime)
      let expiry = ctx.now + 180 * DAY
      if (decision.status === 'approved' && decision.code === 9001) {
        if (!decision.document?.type || !decision.document?.country || !decision.person || !Number.isFinite(decisionTime) || decisionTime > ctx.now + 300_000 || decisionTime < Number(row.started_at) - 300_000) fail('provider-insufficient-evidence', 503)
        expiry = decisionTime + 180 * DAY
        const documentExpiry = decision.document.validUntil ? Date.parse(decision.document.validUntil) : undefined
        if (documentExpiry != null && (!Number.isFinite(documentExpiry) || documentExpiry <= ctx.now)) { state = 'expired'; detail = 'The identity document is expired.' }
        else {
          if (documentExpiry != null) expiry = Math.min(expiry, documentExpiry)
          state = liveEvidence ? 'verified' : 'review_required'
          detail = liveEvidence ? 'Provider-approved document and selfie workflow. No organization authority granted.' : 'Test verification completed. This is not verified legal identity.'
        }
      } else if (['declined', 'resubmission_requested'].includes(decision.status)) { state = 'failed'; detail = 'The provider requires a new verification attempt.' }
      else if (['expired', 'abandoned'].includes(decision.status)) { state = 'expired'; detail = 'The provider session expired.' }
      const saved = await ctx.query("UPDATE idgate_identity_evidence SET status=$3,detail=$4,verified_at=$5,expires_at=$6 WHERE subject_id=$1 AND kind='proof' AND request_id=$2 AND status IN ('pending','verified','review_required') AND " + activeSession(7) + ' RETURNING request_id', [ctx.subjectId, row.request_id, state, detail, state === 'verified' ? decisionTime : null, expiry, ...sessionValues(ctx)])
      if (!saved.length) fail('verification-interrupted', 409)
      await ctx.audit('proof.' + state)
      return { ok: true, status: state }
    },
  }
}
