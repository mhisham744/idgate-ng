import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
import { chromium } from '@playwright/test'
const cache = resolve('node_modules/.cache'); await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/identity-security-')
await build({ entryPoints: { api: 'api/identity.ts', store: 'server/identity-store.ts' }, outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createIdentityHandler } = await import(pathToFileURL(output + '/api.mjs').href)
const { createIdentityStore, digest, CEREMONY_MS, RECENT_MS, IDLE_MS, SESSION_MS, RECOVERY_MS } = await import(pathToFileURL(output + '/store.mjs').href)
after(() => rm(output, { recursive: true, force: true }))
const BASE = Date.UTC(2026, 11, 14, 12)
const env = { IDGATE_IDENTITY_ENABLED: 'true', IDGATE_IDENTITY_ORIGIN: 'https://identity.example' }
async function memory() { const db = new PGlite(); const query = async (sql, args = []) => (await db.query(sql, args)).rows; const store = createIdentityStore(query); await store.ready(); return { db, query, store } }
const credential = id => ({ id, publicKey: 'public-key', counter: 0, transports: ['internal'], label: 'My passkey', createdAt: BASE, backedUp: false })
async function owner(store, id = 'alice') { await store.newIdentity(id, id, credential(id + '-key')); const issued = await store.createSession(id, BASE, 'full', id + '-key'); return { issued, session: await store.session(issued.secret, BASE) } }
async function call(handler, { method = 'GET', body, headers = {} } = {}) {
  const res = { code: 200, headers: {}, body: undefined, setHeader(key, value) { this.headers[key] = value; return this }, status(code) { this.code = code; return this }, json(value) { this.body = value; return this } }
  await handler({ method, body, headers, socket: { remoteAddress: '127.0.0.1' } }, res); return res
}
const auth = (issued, session) => ({ origin: env.IDGATE_IDENTITY_ORIGIN, cookie: '__Host-idgate-identity=' + issued.secret, 'x-idgate-csrf': session.csrfToken })

test('feature rollback, origin configuration, method and exact-origin checks fail closed before database', async () => {
  let touched = 0
  const database = () => { touched++; throw new Error('must not call') }
  assert.equal((await call(createIdentityHandler({ env: {}, getQuery: database }))).code, 404)
  assert.equal((await call(createIdentityHandler({ env: { IDGATE_IDENTITY_ENABLED: 'true' }, getQuery: database }))).code, 503)
  const handler = createIdentityHandler({ env, getQuery: database })
  assert.equal((await call(handler, { method: 'DELETE' })).code, 405)
  for (const origin of [undefined, 'https://evil.example', env.IDGATE_IDENTITY_ORIGIN + '/']) assert.equal((await call(handler, { method: 'POST', headers: { origin }, body: { action: 'register-options' } })).code, 403)
  assert.equal((await call(handler, { headers: { 'sec-fetch-site': 'cross-site' } })).code, 403)
  assert.equal(touched, 0)
})

test('demo headers and client flags cannot establish a session or evidence', async () => {
  const m = await memory(); try {
    const handler = createIdentityHandler({ env, getQuery: () => m.query, now: () => BASE })
    const result = await call(handler, { headers: { 'x-idgate-person': 'admin', 'x-idgate-verified': 'true' } })
    assert.equal(result.code, 200); assert.equal(result.body.session, null); assert.equal(result.body.evidence.proof.status, 'not_connected')
    assert.match(result.headers['Cache-Control'], /no-store/)
    assert.equal((await call(handler, { method: 'POST', headers: { origin: env.IDGATE_IDENTITY_ORIGIN }, body: { action: 'credential-delete', credentialId: 'admin' } })).code, 401)
  } finally { await m.db.close() }
})

test('authenticated mutations require CSRF and recent passkey verification; session tokens stay hashed', async () => {
  const m = await memory(); try {
    const { issued, session } = await owner(m.store)
    let now = BASE
    const handler = createIdentityHandler({ env, getQuery: () => m.query, now: () => now })
    assert.equal((await call(handler, { method: 'POST', body: { action: 'recovery-create' }, headers: { origin: env.IDGATE_IDENTITY_ORIGIN, cookie: '__Host-idgate-identity=' + issued.secret } })).code, 403)
    const status = await call(handler, { headers: { cookie: '__Host-idgate-identity=' + issued.secret } })
    assert.equal(status.body.session.subjectId, 'alice'); assert.equal(status.body.credentials.length, 1)
    const rows = await m.query('SELECT hash FROM idgate_identity_sessions'); assert.equal(rows[0].hash, digest(issued.secret)); assert.notEqual(rows[0].hash, issued.secret)
    now += RECENT_MS
    const response = await call(handler, { method: 'POST', body: { action: 'recovery-create' }, headers: auth(issued, session) })
    assert.equal(response.code, 403); assert.equal(response.body.error, 'stepup-required')
  } finally { await m.db.close() }
})

test('server ceremonies are cookie-bound, expire, and consume once under concurrency', async () => {
  const m = await memory(); try {
    const secret = await m.store.ceremony({ purpose: 'credential', challenge: 'real-challenge', subjectId: 'alice', sessionHash: 'session-A', expiresAt: BASE + CEREMONY_MS })
    assert.equal(await m.store.consumeCeremony(secret, 'credential', BASE, 'session-B'), null)
    assert.equal(await m.store.consumeCeremony(secret, 'login', BASE, 'session-A'), null)
    const results = await Promise.all([m.store.consumeCeremony(secret, 'credential', BASE, 'session-A'), m.store.consumeCeremony(secret, 'credential', BASE, 'session-A')])
    assert.equal(results.filter(Boolean).length, 1)
    const expired = await m.store.ceremony({ purpose: 'login', challenge: 'expired', expiresAt: BASE + CEREMONY_MS })
    assert.equal(await m.store.consumeCeremony(expired, 'login', BASE + CEREMONY_MS), null)
  } finally { await m.db.close() }
})

test('idle/absolute expiration and authenticator removal invalidate sessions', async () => {
  const m = await memory(); try {
    const { issued } = await owner(m.store)
    assert.equal(await m.store.session(issued.secret, BASE + IDLE_MS), null)
    const second = await m.store.createSession('alice', BASE, 'full', 'alice-key')
    await m.query('UPDATE idgate_identity_sessions SET last_seen_at=$1', [BASE + SESSION_MS - 1])
    assert.equal(await m.store.session(second.secret, BASE + SESSION_MS), null)
    const third = await m.store.createSession('alice', BASE, 'full', 'alice-key')
    await m.query('DELETE FROM idgate_identity_credentials WHERE id=$1', ['alice-key'])
    assert.equal(await m.store.session(third.secret, BASE + 1), null)
    await assert.rejects(m.store.createSession('alice', BASE, 'full', 'alice-key'))
  } finally { await m.db.close() }
})

test('passkey ownership, last-key protection and concurrent deletion preserve one credential', async () => {
  const m = await memory(); try {
    const { session } = await owner(m.store)
    await owner(m.store, 'bob')
    assert.equal(await m.store.deleteCredential('alice', 'alice-key', 0, session.hash, BASE), false)
    assert.equal(await m.store.deleteCredential('alice', 'bob-key', 0, session.hash, BASE), false)
    assert.equal(await m.store.addCredential('alice', credential('extra-key'), 0, session.hash, BASE), true)
    const results = await Promise.all([m.store.deleteCredential('alice', 'alice-key', 0, session.hash, BASE), m.store.deleteCredential('alice', 'extra-key', 0, session.hash, BASE)])
    assert.equal(results.filter(Boolean).length, 1)
    assert.equal((await m.store.credentials('alice')).length, 1)
    assert.equal(Number((await m.store.subject('alice')).credential_count), 1)
  } finally { await m.db.close() }
})

test('revoked or old-generation sessions cannot mint recovery codes or mutate credentials', async () => {
  const m = await memory(); try {
    const { session } = await owner(m.store)
    await m.store.logout(session.hash)
    assert.equal(await m.store.recoveryCodes('alice', BASE, 0, session.hash), null)
    assert.equal(await m.store.addCredential('alice', credential('stolen-extra'), 0, session.hash, BASE), false)
    assert.equal(await m.store.cancelRecovery('alice', 0, session.hash, BASE), false)
    const fresh = await m.store.createSession('alice', BASE, 'full', 'alice-key')
    const current = await m.store.session(fresh.secret, BASE)
    await m.query('UPDATE idgate_identity_subjects SET recovery_generation=1 WHERE id=$1', ['alice'])
    assert.equal(await m.store.recoveryCodes('alice', BASE, 0, current.hash), null)
    assert.equal(await m.store.addCredential('alice', credential('stale-key'), 0, current.hash, BASE), false)
    assert.equal(await m.store.session(fresh.secret, BASE), null)
  } finally { await m.db.close() }
})

test('recovery codes are hashed, single-use, replaceable, and bound to a cancellable generation', async () => {
  const m = await memory(); try {
    const { session } = await owner(m.store)
    const codes = await m.store.recoveryCodes('alice', BASE, 0, session.hash)
    assert.equal(codes.length, 8); assert.equal(await m.store.recoveryRemaining('alice'), 8)
    const stored = await m.query('SELECT hash FROM idgate_identity_recovery')
    assert.ok(stored.every(row => !codes.includes(row.hash)))
    const results = await Promise.all([m.store.consumeRecovery(codes[0], BASE), m.store.consumeRecovery(codes[0], BASE)])
    assert.equal(results.filter(Boolean).length, 1)
    const recovery = results.find(Boolean)
    const issued = await m.store.createSession('alice', BASE, 'recovery', undefined, recovery.generation)
    const recoverySession = await m.store.session(issued.secret, BASE)
    assert.equal(recoverySession.recoveryAvailableAt, BASE + RECOVERY_MS)
    await m.store.cancelRecovery('alice', 0, session.hash, BASE)
    assert.equal(await m.store.session(issued.secret, BASE), null)
    assert.equal(await m.store.consumeRecovery(codes[1], BASE), null)
    await assert.rejects(m.store.createSession('alice', BASE, 'recovery', undefined, recovery.generation))
    const newer = await m.store.recoveryCodes('alice', BASE, 0, session.hash)
    assert.equal(newer.length, 8); assert.ok(await m.store.consumeRecovery(newer[0], BASE))
  } finally { await m.db.close() }
})

test('completed recovery waits 24h then atomically revokes old keys, sessions, codes and assurance', async () => {
  const m = await memory(); try {
    const { session, issued: oldSession } = await owner(m.store)
    const codes = await m.store.recoveryCodes('alice', BASE, 0, session.hash)
    const used = await m.store.consumeRecovery(codes[0], BASE)
    const issued = await m.store.createSession('alice', BASE, 'recovery', undefined, used.generation)
    const recovering = await m.store.session(issued.secret, BASE)
    assert.equal(await m.store.completeRecovery(recovering, credential('replacement'), BASE), false)
    assert.equal(await m.store.completeRecovery(recovering, credential('replacement'), BASE + RECOVERY_MS), true)
    assert.equal(Number((await m.store.subject('alice')).recovery_generation), 1)
    assert.deepEqual((await m.store.credentials('alice')).map(c => c.id), ['replacement'])
    assert.equal(await m.store.session(oldSession.secret, BASE + RECOVERY_MS), null)
    assert.equal(await m.store.session(issued.secret, BASE + RECOVERY_MS), null)
    assert.equal(await m.store.recoveryRemaining('alice'), 0)
    assert.equal(await m.store.completeRecovery(recovering, credential('second-replacement'), BASE + RECOVERY_MS), false)
  } finally { await m.db.close() }
})

test('recovery API cannot access proof, audits or recovery tokens before waiting period', async () => {
  const m = await memory(); try {
    const { session } = await owner(m.store)
    const codes = await m.store.recoveryCodes('alice', BASE, 0, session.hash)
    const recovered = await m.store.consumeRecovery(codes[0], BASE)
    const issued = await m.store.createSession('alice', BASE, 'recovery', undefined, recovered.generation)
    const restricted = await m.store.session(issued.secret, BASE)
    const handler = createIdentityHandler({ env, getQuery: () => m.query, now: () => BASE })
    const result = await call(handler, { headers: auth(issued, restricted) })
    assert.equal(result.body.session.mode, 'recovery'); assert.deepEqual(result.body.audit, []); assert.deepEqual(result.body.credentials, [])
    for (const action of ['proof-start', 'recovery-create', 'logout-all']) assert.equal((await call(handler, { method: 'POST', headers: auth(issued, restricted), body: { action } })).body.error, 'recovery-restricted')
    assert.equal((await call(handler, { method: 'POST', headers: auth(issued, restricted), body: { action: 'credential-options' } })).body.error, 'recovery-wait')
  } finally { await m.db.close() }
})

test('durable limits cap concurrent abuse and malformed proof never creates an identity', async () => {
  const m = await memory(); try {
    const decisions = await Promise.all(Array.from({ length: 10 }, () => m.store.limit('attempt', 3, 10000, BASE)))
    assert.equal(decisions.filter(Boolean).length, 3)
    const handler = createIdentityHandler({ env, getQuery: () => m.query, now: () => BASE })
    const options = await call(handler, { method: 'POST', headers: { origin: env.IDGATE_IDENTITY_ORIGIN }, body: { action: 'register-options', displayName: 'Test' } })
    assert.equal(options.code, 200); assert.equal(options.body.options.authenticatorSelection.userVerification, 'required')
    const ceremonyCookie = options.headers['Set-Cookie'][0].split(';')[0]
    const failed = await call(handler, { method: 'POST', headers: { origin: env.IDGATE_IDENTITY_ORIGIN, cookie: ceremonyCookie }, body: { action: 'register-finish', response: { id: 'forged' } } })
    assert.equal(failed.code, 400)
    assert.equal((await m.query('SELECT count(*) AS count FROM idgate_identity_subjects'))[0].count, 0)
    assert.ok(options.headers['Set-Cookie'][0].includes('HttpOnly; SameSite=Strict')); assert.ok(options.headers['Set-Cookie'][0].includes('Secure'))
  } finally { await m.db.close() }
})

test('real WebAuthn enrollment, discoverable login, step-up and replay defense against virtual authenticators', async () => {
  const m = await memory()
  let now = BASE, handler, browser
  const server = createServer(async (req, res) => {
    if (req.url !== '/api/identity') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><html><title>Isolated passkey test</title><body>Identity verification fixture</body></html>'); return }
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    req.body = Buffer.concat(chunks).toString() || undefined
    res.status = code => { res.statusCode = code; return res }; res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); return res }
    await handler(req, res)
  })
  server.listen(0, 'localhost'); await once(server, 'listening')
  const origin = 'http://localhost:' + server.address().port
  handler = createIdentityHandler({ env: { ...env, IDGATE_IDENTITY_ORIGIN: origin }, getQuery: () => m.query, now: () => now })
  try {
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage(); await page.goto(origin)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('WebAuthn.enable')
    let device = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
    const getStatus = () => page.evaluate(async () => (await fetch('/api/identity')).json())
    const post = async (body, csrf = true) => page.evaluate(async ({ body, csrf }) => {
      const status = await (await fetch('/api/identity')).json()
      const response = await fetch('/api/identity', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(csrf && status.session ? { 'x-idgate-csrf': status.session.csrfToken } : {}) }, body: JSON.stringify(body) })
      return { status: response.status, body: await response.json() }
    }, { body, csrf })
    const register = async (action = 'register-options') => {
      const options = await post({ action, displayName: 'Research tester' }); assert.equal(options.status, 200)
      const response = await page.evaluate(async options => (await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })).toJSON(), options.body.options)
      return response
    }
    const login = async (action = 'login-options') => {
      const options = await post({ action }); assert.equal(options.status, 200)
      const response = await page.evaluate(async options => (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })).toJSON(), options.body.options)
      return response
    }
    let response = await register()
    assert.equal((await post({ action: 'register-finish', response, label: 'Laptop' })).status, 200)
    let status = await getStatus()
    assert.equal(status.session.displayName, 'Research tester'); assert.equal(status.credentials.length, 1); assert.equal(status.evidence.proof.status, 'not_connected')
    assert.equal(status.session.recentAuth, true)
    assert.equal((await post({ action: 'register-finish', response })).status, 400)
    assert.equal((await post({ action: 'credential-delete', credentialId: status.credentials[0].id })).status, 409)
    const codes = (await post({ action: 'recovery-create' })).body.codes; assert.equal(codes.length, 8)
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.authenticatorId })
    device = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
    const secondKey = await register('credential-options')
    assert.equal((await post({ action: 'credential-finish', response: secondKey, label: 'Backup' })).status, 200)
    status = await getStatus(); assert.equal(status.credentials.length, 2)
    assert.equal((await post({ action: 'credential-delete', credentialId: response.id })).status, 200)
    assert.equal((await getStatus()).credentials.length, 1)
    now += RECENT_MS
    assert.equal((await post({ action: 'recovery-create' })).body.error, 'stepup-required')
    response = await login('stepup-options')
    assert.equal((await post({ action: 'stepup-finish', response })).status, 200)
    assert.equal((await getStatus()).session.recentAuth, true)
    assert.equal((await post({ action: 'logout' })).status, 200)
    assert.equal((await getStatus()).session, null)
    response = await login()
    assert.equal((await post({ action: 'login-finish', response })).status, 200)
    assert.equal((await post({ action: 'login-finish', response })).status, 400)
    // The real authenticator response is not sufficient if its origin has been tampered with.
    await post({ action: 'logout' })
    response = await login()
    const clientData = JSON.parse(Buffer.from(response.response.clientDataJSON, 'base64url').toString())
    clientData.origin = 'https://attacker.example'
    response.response.clientDataJSON = Buffer.from(JSON.stringify(clientData)).toString('base64url')
    assert.equal((await post({ action: 'login-finish', response })).status, 400)
    assert.equal((await getStatus()).session, null)
    response = await login()
    now += CEREMONY_MS
    assert.equal((await post({ action: 'login-finish', response })).body.error, 'ceremony-expired')
    const authenticators = await cdp.send('WebAuthn.getCredentials', { authenticatorId: device.authenticatorId })
    assert.ok(authenticators.credentials.length >= 1)
    assert.equal((await m.query('SELECT count(*) AS count FROM idgate_identity_subjects'))[0].count, 1)
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.authenticatorId })
  } finally {
    if (browser) await browser.close()
    server.close(); await once(server, 'close'); await m.db.close()
  }
})

test('bounded expiry cleanup preserves active security records and the audit trail', async () => {
  const m = await memory(); try {
    const { issued } = await owner(m.store)
    await m.store.audit('alice', 'account-enrolled', BASE)
    await m.query("INSERT INTO idgate_identity_ceremonies(hash,purpose,challenge,expires_at) SELECT 'expired-'||n,'login','unused',$1 FROM generate_series(1,120) n", [BASE - 1])
    await m.query("INSERT INTO idgate_identity_limits(key,count,expires_at) SELECT 'expired-'||n,1,$1 FROM generate_series(1,120) n", [BASE - 1])
    await m.query("INSERT INTO idgate_identity_sessions(hash,subject_id,csrf_token,mode,created_at,expires_at,last_seen_at,authenticated_at,credential_id) SELECT 'expired-'||n,'alice','unused','full',$1,$1,$1,$1,'alice-key' FROM generate_series(1,120) n", [BASE - 1])
    const active = await m.store.ceremony({ purpose: 'login', challenge: 'active', expiresAt: BASE + CEREMONY_MS })
    await m.store.cleanup(BASE)
    for (const table of ['ceremonies', 'limits', 'sessions']) {
      const rows = await m.query('SELECT count(*) AS count FROM idgate_identity_' + table + ' WHERE expires_at<$1', [BASE])
      assert.equal(Number(rows[0].count), 20)
    }
    assert.ok(await m.store.session(issued.secret, BASE))
    assert.ok(await m.store.consumeCeremony(active, 'login', BASE))
    assert.equal((await m.store.auditLog('alice')).length, 1)
  } finally { await m.db.close() }
})
