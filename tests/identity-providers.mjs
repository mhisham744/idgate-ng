// Isolated provider boundary tests. No real SMS, documents, faces or production data.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
await mkdir('node_modules/.cache', { recursive: true })
const output = await mkdtemp(resolve('node_modules/.cache/identity-providers-'))
await build({ entryPoints: ['server/identity-providers.ts'], outfile: output + '/providers.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createIdentityProviders } = await import(pathToFileURL(output + '/providers.mjs').href)
after(() => rm(output, { recursive: true, force: true }))
const NOW = Date.parse('2026-12-14T12:00:00Z')
const SUBJECT = '10000000-0000-4000-8000-000000000001'
const SESSION = '20000000-0000-4000-8000-000000000001'
const env = {
  IDGATE_TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32), IDGATE_TWILIO_AUTH_TOKEN: 'test-only-token', IDGATE_TWILIO_VERIFY_SID: 'VA' + 'b'.repeat(32),
  IDGATE_IDENTITY_PROVIDER_PEPPER: 'isolated-test-pepper-with-at-least-32-chars', IDGATE_SMS_ALLOWED_PREFIXES: '+20',
  IDGATE_VERIFF_API_ORIGIN: 'https://api.veriff.example', IDGATE_VERIFF_HOSTED_ORIGIN: 'https://hosted.veriff.example',
  IDGATE_VERIFF_INTEGRATION_ID: '30000000-0000-4000-8000-000000000001', IDGATE_VERIFF_API_KEY: 'test-only-api-key', IDGATE_VERIFF_SHARED_SECRET: 'test-only-signature-secret',
  IDGATE_VERIFF_MODE: 'test', IDGATE_VERIFF_WORKFLOW: 'document-selfie-liveness-reviewed', IDGATE_IDENTITY_ORIGIN: 'https://identity.example',
}
const sid = 'VE' + 'c'.repeat(32)
const consent = { consent: true, consentVersion: 'identity-pilot-v1' }
const phoneStart = { action: 'phone-start', phone: '+201001234567', ...consent }
function signed(body, settings = env, signature = true) {
  const text = JSON.stringify(body)
  return new Response(text, { headers: { 'vrf-auth-client': settings.IDGATE_VERIFF_API_KEY, 'vrf-integration-id': settings.IDGATE_VERIFF_INTEGRATION_ID,
    'vrf-hmac-signature': signature ? createHmac('sha256', settings.IDGATE_VERIFF_SHARED_SECRET).update(text).digest('hex') : '0'.repeat(64) } })
}
async function setup(settings = env) {
  const db = new PGlite(), calls = [], events = [], counters = new Map()
  await db.exec('CREATE TABLE idgate_identity_subjects(id text PRIMARY KEY,recovery_generation bigint); CREATE TABLE idgate_identity_sessions(hash text PRIMARY KEY,subject_id text,mode text,expires_at bigint,recovery_generation bigint)')
  await db.query('INSERT INTO idgate_identity_subjects VALUES($1,0)', [SUBJECT])
  await db.query("INSERT INTO idgate_identity_sessions VALUES('session',$1,'full',$2,0)", [SUBJECT, NOW + 365 * 86_400_000])
  const ctx = { subjectId: SUBJECT, sessionHash: 'session', query: async (sql, values = []) => (await db.query(sql, values)).rows, now: NOW, recentAuth: true, assuranceGeneration: 0,
    audit: async event => { events.push(event) }, limit: async (key, max) => { const count = (counters.get(key) || 0) + 1; counters.set(key, count); return count <= max } }
  let modify = x => x, badSignature = false, approved = false, mismatch = false
  const fetcher = async (url, init) => {
    calls.push({ url, init })
    if (url.includes('twilio')) {
      const code = new URLSearchParams(init.body).get('Code')
      return new Response(JSON.stringify({ sid: mismatch ? 'VE' + 'd'.repeat(32) : sid, service_sid: settings.IDGATE_TWILIO_VERIFY_SID, to: phoneStart.phone, status: url.endsWith('/Verifications') ? 'pending' : code === '123456' ? 'approved' : 'pending' }))
    }
    if (url.endsWith('/sessions')) {
      const sent = JSON.parse(init.body)
      assert.equal(init.headers['X-HMAC-SIGNATURE'], createHmac('sha256', settings.IDGATE_VERIFF_SHARED_SECRET).update(init.body).digest('hex'))
      fetcher.vendorData = sent.verification.vendorData
      return signed(modify({ status: 'success', verification: { id: SESSION, url: settings.IDGATE_VERIFF_HOSTED_ORIGIN + '/flow/test' } }), settings, !badSignature)
    }
    assert.equal(init.headers['X-HMAC-SIGNATURE'], createHmac('sha256', settings.IDGATE_VERIFF_SHARED_SECRET).update(SESSION).digest('hex'))
    return signed(modify({ status: 'success', verification: approved ? { id: SESSION, vendorData: fetcher.vendorData, endUserId: ctx.subjectId, code: 9001, status: 'approved', decisionTime: new Date(NOW).toISOString(), person: { firstName: 'Provider subject' }, document: { type: 'ID_CARD', country: 'EG', validUntil: '2030-01-01' } } : null }), settings, !badSignature)
  }
  const provider = createIdentityProviders({ env: settings, fetch: fetcher })
  const api = { db, ctx, provider, fetcher, calls, events, counters, set modify(fn) { modify = fn }, set badSignature(value) { badSignature = value }, set approved(value) { approved = value }, set mismatch(value) { mismatch = value } }
  return api
}
async function verifiedPhone(f) { await f.provider.action(f.ctx, phoneStart); await f.provider.action(f.ctx, { action: 'phone-check', code: '123456' }) }

test('missing credentials and unreviewed workflow fail closed without fetch', async () => {
  let calls = 0
  const p = createIdentityProviders({ env: {}, fetch: async () => { calls++; throw Error() } })
  assert.deepEqual(p.capabilities, { phone: false, proof: false })
  assert.equal(createIdentityProviders({ env: { ...env, IDGATE_VERIFF_WORKFLOW: 'document-only' } }).capabilities.proof, false)
  assert.equal(createIdentityProviders({ env: { ...env, IDGATE_VERIFF_MODE: 'live' } }).capabilities.proof, false)
  const f = await setup({}); try { await assert.rejects(f.provider.action(f.ctx, phoneStart), { code: 'phone-provider-not-configured' }); assert.equal(calls, 0) } finally { await f.db.close() }
})

test('SMS requires consent, recent passkey and supported E.164; no phone plaintext retained', async () => {
  const f = await setup(); try {
    for (const body of [{ ...phoneStart, consent: false }, { ...phoneStart, consentVersion: 'other' }]) await assert.rejects(f.provider.action(f.ctx, body), { code: 'consent-required' })
    await assert.rejects(f.provider.action(f.ctx, { ...phoneStart, phone: '+15555555555' }), { code: 'invalid-phone' })
    await assert.rejects(f.provider.action({ ...f.ctx, recentAuth: false }, phoneStart), { code: 'stepup-required' })
    assert.equal(f.calls.length, 0)
    await verifiedPhone(f)
    assert.equal((await f.provider.status(f.ctx)).phone.status, 'verified')
    const rows = (await f.db.query('SELECT * FROM idgate_identity_evidence')).rows
    assert.ok(!JSON.stringify(rows).includes(phoneStart.phone)); assert.ok(!JSON.stringify(rows).includes('123456'))
    assert.ok(f.events.includes('phone.consent.identity-pilot-v1'))
    assert.equal((await f.provider.status({ ...f.ctx, subjectId: 'different' })).phone.status, 'not_started')
  } finally { await f.db.close() }
})

test('concurrent send and consumed SMS cannot be replayed', async () => {
  const f = await setup(); try {
    const results = await Promise.allSettled([f.provider.action(f.ctx, phoneStart), f.provider.action(f.ctx, phoneStart)])
    assert.equal(results.filter(x => x.status === 'fulfilled').length, 1); assert.equal(f.calls.length, 1)
    await f.provider.action(f.ctx, { action: 'phone-check', code: '123456', status: 'verified' })
    await assert.rejects(f.provider.action(f.ctx, { action: 'phone-check', code: '123456' }), { code: 'verification-expired' })
  } finally { await f.db.close() }
})

test('five wrong SMS attempts, expiration and provider reference mismatch never verify', async () => {
  const f = await setup(); try {
    await f.provider.action(f.ctx, phoneStart)
    for (let i = 0; i < 5; i++) await assert.rejects(f.provider.action(f.ctx, { action: 'phone-check', code: '000000' }), { code: 'incorrect-code' })
    await assert.rejects(f.provider.action(f.ctx, { action: 'phone-check', code: '123456' }), { code: 'verification-expired' })
    assert.equal((await f.provider.status(f.ctx)).phone.status, 'failed')
  } finally { await f.db.close() }
  const second = await setup(); try {
    await second.provider.action(second.ctx, phoneStart)
    second.mismatch = true
    await assert.rejects(second.provider.action(second.ctx, { action: 'phone-check', code: '123456' }), { code: 'provider-invalid-response' })
    second.ctx.now += 300_001
    await assert.rejects(second.provider.action(second.ctx, { action: 'phone-check', code: '123456' }), { code: 'verification-expired' })
    assert.equal((await second.provider.status(second.ctx)).phone.status, 'expired')
  } finally { await second.db.close() }
})

test('SMS quotas stop provider requests before spend', async () => {
  const f = await setup(); try {
    f.counters.set('provider:sms-global', 50)
    await assert.rejects(f.provider.action(f.ctx, phoneStart), { code: 'verification-rate-limit' })
    assert.equal(f.calls.length, 0)
  } finally { await f.db.close() }
})

test('proofing needs verified phone and explicit consent; browser cannot submit an approval', async () => {
  const f = await setup(); try {
    await assert.rejects(f.provider.action(f.ctx, { action: 'proof-start', ...consent }), { code: 'phone-verification-required' })
    await verifiedPhone(f)
    await assert.rejects(f.provider.action(f.ctx, { action: 'proof-start', consent: false }), { code: 'consent-required' })
    const start = await f.provider.action(f.ctx, { action: 'proof-start', ...consent })
    assert.equal(start.testMode, true); assert.ok(start.url.startsWith(env.IDGATE_VERIFF_HOSTED_ORIGIN))
    assert.equal((await f.provider.action(f.ctx, { action: 'proof-refresh', status: 'verified', reference: 'fake' })).status, 'pending')
    f.approved = true
    assert.equal((await f.provider.action(f.ctx, { action: 'proof-refresh' })).status, 'review_required')
    assert.equal((await f.provider.status(f.ctx)).proof.status, 'review_required')
  } finally { await f.db.close() }
})

test('unsigned or tampered proof responses and unexpected redirect hosts are rejected', async () => {
  for (const variant of ['signature', 'redirect', 'binding']) {
    const f = await setup(); try {
      await verifiedPhone(f)
      if (variant === 'signature') f.badSignature = true
      if (variant === 'redirect') f.modify = body => ({ ...body, verification: { ...body.verification, url: 'https://attacker.example/' } })
      if (variant !== 'binding') await assert.rejects(f.provider.action(f.ctx, { action: 'proof-start', ...consent }), { code: variant === 'signature' ? 'provider-invalid-signature' : 'provider-invalid-redirect' })
      else {
        await f.provider.action(f.ctx, { action: 'proof-start', ...consent }); f.approved = true
        f.modify = body => ({ ...body, verification: { ...body.verification, endUserId: 'another-person' } })
        await assert.rejects(f.provider.action(f.ctx, { action: 'proof-refresh' }), { code: 'provider-subject-mismatch' })
      }
      assert.notEqual((await f.provider.status(f.ctx)).proof.status, 'verified')
    } finally { await f.db.close() }
  }
})

test('only signed live configured proof can verify, expires, and recovery invalidates it', async () => {
  const f = await setup({ ...env, IDGATE_VERIFF_MODE: 'live', IDGATE_IDENTITY_LIVE_PROOFING_APPROVED: 'true' }); try {
    await verifiedPhone(f); await f.provider.action(f.ctx, { action: 'proof-start', ...consent }); f.approved = true
    assert.equal((await f.provider.action(f.ctx, { action: 'proof-refresh' })).status, 'verified')
    assert.equal((await f.provider.status(f.ctx)).proof.status, 'verified')
    assert.equal((await f.provider.status({ ...f.ctx, now: NOW + 181 * 86_400_000 })).proof.status, 'expired')
    const rows = (await f.db.query('SELECT * FROM idgate_identity_evidence')).rows
    assert.ok(!JSON.stringify(rows).includes('Provider subject'))
    await f.provider.onRecovery(f.ctx)
    assert.equal((await f.provider.status(f.ctx)).proof.status, 'review_required')
    await assert.rejects(f.provider.action(f.ctx, { action: 'proof-refresh' }), { code: 'verification-expired' })
  } finally { await f.db.close() }
})

test('forget removes only own IDGate references and does not promise provider erasure', async () => {
  const f = await setup(); try {
    await verifiedPhone(f)
    await assert.rejects(f.provider.action(f.ctx, { action: 'evidence-forget' }), { code: 'confirmation-required' })
    await assert.rejects(f.provider.action({ ...f.ctx, subjectId: 'different' }, { action: 'evidence-forget', confirm: true }), { code: 'session-required' })
    assert.equal((await f.provider.status(f.ctx)).phone.status, 'verified')
    const result = await f.provider.action(f.ctx, { action: 'evidence-forget', confirm: true })
    assert.match(result.message, /separate retention policy/)
    assert.equal((await f.provider.status(f.ctx)).phone.status, 'not_started')
  } finally { await f.db.close() }
})

test('refreshing a decision never extends its review deadline', async () => {
  const settings = { ...env, IDGATE_VERIFF_MODE: 'live', IDGATE_IDENTITY_LIVE_PROOFING_APPROVED: 'true' }
  const f = await setup(settings); try {
    await verifiedPhone(f); await f.provider.action(f.ctx, { action: 'proof-start', ...consent }); f.approved = true
    await f.provider.action(f.ctx, { action: 'proof-refresh' })
    const first = (await f.provider.status(f.ctx)).proof
    f.ctx.now += 179 * 86_400_000
    await f.provider.action(f.ctx, { action: 'proof-refresh' })
    const second = (await f.provider.status(f.ctx)).proof
    assert.equal(first.verifiedAt, second.verifiedAt); assert.equal(first.expiresAt, second.expiresAt)
    f.ctx.now += 2 * 86_400_000
    await assert.rejects(f.provider.action(f.ctx, { action: 'proof-refresh' }), { code: 'verification-expired' })
  } finally { await f.db.close() }
})

test('test-origin sessions never upgrade when deployment changes to live', async () => {
  const f = await setup(); try {
    await verifiedPhone(f); await f.provider.action(f.ctx, { action: 'proof-start', ...consent }); f.approved = true
    const live = createIdentityProviders({ env: { ...env, IDGATE_VERIFF_MODE: 'live', IDGATE_IDENTITY_LIVE_PROOFING_APPROVED: 'true' }, fetch: f.fetcher })
    assert.equal((await live.action(f.ctx, { action: 'proof-refresh' })).status, 'review_required')
    assert.equal((await live.status(f.ctx)).proof.status, 'review_required')
  } finally { await f.db.close() }
})

test('revoked sessions cannot erase evidence; generation changes hide stale proof', async () => {
  const f = await setup(); try {
    await verifiedPhone(f)
    await f.db.query('DELETE FROM idgate_identity_sessions')
    await assert.rejects(f.provider.action(f.ctx, { action: 'evidence-forget', confirm: true }), { code: 'session-required' })
    assert.equal((await f.provider.status(f.ctx)).phone.status, 'verified')
    assert.equal((await f.provider.status({ ...f.ctx, assuranceGeneration: 1 })).phone.status, 'review_required')
    // A delayed cleanup from an older recovery cannot invalidate later-generation evidence.
    await f.db.query('UPDATE idgate_identity_evidence SET assurance_generation=1')
    await f.provider.onRecovery(f.ctx)
    assert.equal((await f.provider.status({ ...f.ctx, assuranceGeneration: 1 })).phone.status, 'verified')
    await f.db.query('UPDATE idgate_identity_evidence SET assurance_generation=0')
    await f.db.query('UPDATE idgate_identity_subjects SET recovery_generation=1')
    await f.db.query("INSERT INTO idgate_identity_sessions VALUES('new-session',$1,'full',$2,1)", [SUBJECT, NOW + 365 * 86_400_000])
    await f.provider.action({ ...f.ctx, sessionHash: 'new-session', assuranceGeneration: 1 }, { action: 'evidence-forget', confirm: true })
    assert.equal((await f.provider.status({ ...f.ctx, assuranceGeneration: 1 })).phone.status, 'not_started')
  } finally { await f.db.close() }
})

test('revocation during an approved provider response cannot commit verified evidence', async () => {
  const f = await setup(); try {
    await f.provider.action(f.ctx, phoneStart)
    const raced = createIdentityProviders({ env, fetch: async (url, init) => {
      const response = await f.fetcher(url, init)
      await f.db.query('DELETE FROM idgate_identity_sessions')
      return response
    } })
    await assert.rejects(raced.action(f.ctx, { action: 'phone-check', code: '123456' }), { code: 'verification-interrupted' })
    assert.notEqual((await f.provider.status(f.ctx)).phone.status, 'verified')
  } finally { await f.db.close() }
})
