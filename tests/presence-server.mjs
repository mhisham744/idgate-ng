// Every SQL statement runs in private in-memory PostgreSQL. Never reads live credentials.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
const cache = resolve('node_modules/.cache')
await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/idgate-presence-tests-')
await build({ entryPoints: { api: 'api/presence.ts', presence: 'server/presence.ts', model: 'src/lib/presence.ts' }, outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createPresenceHandler } = await import(pathToFileURL(output + '/api.mjs').href)
const { createNeonPresenceStore, presenceStoreFromEnv, MAX_PRESENCE_SESSIONS, MAX_PRESENCE_ROWS } = await import(pathToFileURL(output + '/presence.mjs').href)
const { presenceAt, sessionWindow, mergePresence, actorPresencePerson, PRESENCE_BUSY_MS: BUSY, PRESENCE_AWAY_MS: AWAY, PRESENCE_LEASE_MS: LEASE } = await import(pathToFileURL(output + '/model.mjs').href)
after(() => rm(output, { recursive: true, force: true }))
const heartbeat = (overrides = {}) => ({ normalId: 'person', sessionId: randomUUID(), sequence: 1, open: true, idleMs: 0, ids: ['person', 'viewer'], ...overrides })
async function request(handler, body = heartbeat(), method = 'POST') {
  const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v }, status(code) { this.code = code; return this }, json(body) { this.body = body; return this } }
  await handler({ method, body }, res); return res
}
test('exact five/ten-minute thresholds and cached multi-session expiry precedence', () => {
  const window = sessionWindow(1000, 1000 + 20 * 60_000)
  assert.equal(presenceAt(window, 1000 + BUSY - 1), 'active')
  assert.equal(presenceAt(window, 1000 + BUSY), 'busy')
  assert.equal(presenceAt(window, 1000 + AWAY - 1), 'busy')
  assert.equal(presenceAt(window, 1000 + AWAY), 'away')
  assert.equal(presenceAt(window, window.awayUntil), 'closed')
  assert.equal(presenceAt(undefined), 'closed')
  const now = 1_000_000
  const merged = mergePresence(sessionWindow(now, now + 10_000), sessionWindow(now - AWAY, now + LEASE))
  assert.equal(presenceAt(merged, now), 'active')
  assert.equal(presenceAt(merged, now + 10_000), 'away')
  assert.equal(presenceAt(merged, now + LEASE), 'closed')
})
test('virtual presence follows only an active host, including a secondary host and historical refs', () => {
  const role = { status: 'active', linkedNormalId: 'primary', links: [{ normalId: 'primary', status: 'active' }, { normalId: 'secondary', status: 'active' }, { normalId: 'former', status: 'unlinked' }] }
  const context = { normalId: 'secondary', virtual: () => role }
  const ref = { kind: 'virtual', virtualId: 'role' }
  assert.equal(actorPresencePerson(ref, context), 'secondary')
  assert.equal(actorPresencePerson({ ...ref, hostNormalId: 'primary' }, context), 'primary')
  assert.equal(actorPresencePerson({ ...ref, hostNormalId: 'former' }, context), null)
  role.links[0].status = 'blocked'
  assert.equal(actorPresencePerson({ ...ref, hostNormalId: 'primary' }, context), null)
  role.status = 'blocked'
  assert.equal(actorPresencePerson(ref, context), null)
})
test('PostgreSQL open/close, multiple devices, stale sequence and crash leases', async () => {
  const db = new PGlite(), queries = []
  let now = 1_800_000_000_000
  const store = createNeonPresenceStore(async (sql, values = []) => { queries.push(sql); return (await db.query(sql, values)).rows }, () => now)
  const first = heartbeat(), second = heartbeat(), viewer = heartbeat({ normalId: 'viewer' })
  const read = async () => { viewer.sequence++; return (await store.exchange(viewer)).people.person }
  try {
    // Caller session is excluded so hiding it cannot be masked by its own cached lease.
    assert.equal((await store.exchange(first)).people.person, undefined)
    assert.equal(presenceAt(await read(), now), 'active')
    await store.exchange(second)
    await store.exchange({ ...first, sequence: 2, open: false })
    assert.equal(presenceAt(await read(), now), 'active')
    await store.exchange({ ...second, sequence: 2, idleMs: BUSY })
    assert.equal(presenceAt(await read(), now), 'busy')
    await store.exchange({ ...second, sequence: 3, idleMs: AWAY })
    assert.equal(presenceAt(await read(), now), 'away')
    await store.exchange({ ...second, sequence: 4, open: false })
    assert.equal(presenceAt(await read(), now), 'closed')
    await store.exchange({ ...second, sequence: 5 })
    await store.exchange({ ...second, sequence: 4, open: false })
    assert.equal(presenceAt(await read(), now), 'active', 'late close cannot undo resume')
    await store.exchange({ ...second, sequence: 6, open: false })
    await store.exchange({ ...second, sequence: 5 })
    assert.equal(presenceAt(await read(), now), 'closed', 'late heartbeat cannot undo close')
    await store.exchange({ ...second, sequence: 7 })
    now += LEASE
    assert.equal(presenceAt(await read(), now), 'closed', 'crash expires without a browser close event')
    now += 25 * 60 * 60_000
    await read()
    assert.equal(Number((await db.query('SELECT COUNT(*) FROM idgate_presence_sessions')).rows[0].count), 1)
    assert.ok(queries.every(sql => !sql.includes('idgate_shared_state')))
    assert.ok(JSON.stringify(await store.exchange({ ...viewer, sequence: ++viewer.sequence })).length < 150)
  } finally { await db.close() }
})
test('session and global caps stay bounded with concurrent requests and release after expiry', async () => {
  const db = new PGlite()
  let now = 1_800_000_000_000
  const store = createNeonPresenceStore(async (sql, values = []) => (await db.query(sql, values)).rows, () => now)
  try {
    const results = await Promise.allSettled(Array.from({ length: MAX_PRESENCE_SESSIONS + 5 }, () => store.exchange(heartbeat())))
    assert.equal(results.filter(r => r.status === 'fulfilled').length, MAX_PRESENCE_SESSIONS)
    assert.equal(Number((await db.query('SELECT COUNT(*) FROM idgate_presence_sessions')).rows[0].count), MAX_PRESENCE_SESSIONS)
    now += LEASE
    await store.exchange(heartbeat())
    const count = Number((await db.query('SELECT COUNT(*) FROM idgate_presence_sessions')).rows[0].count)
    await db.query(`INSERT INTO idgate_presence_sessions SELECT 'filler-' || n, ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 1, $1::bigint, $1::bigint, $1::bigint + 1000000 FROM generate_series(1, $2::int) n`, [now, MAX_PRESENCE_ROWS - count])
    await assert.rejects(store.exchange(heartbeat({ normalId: 'new-person' })), /capacity/)
    assert.equal(Number((await db.query('SELECT COUNT(*) FROM idgate_presence_sessions')).rows[0].count), MAX_PRESENCE_ROWS)
  } finally { await db.close() }
})
test('API validates before storage; bounded query, feature rollback and safe unavailable response', async () => {
  let calls = 0
  const good = heartbeat()
  const handler = createPresenceHandler(() => ({ exchange: async body => { calls++; assert.ok(body.ids.length <= 256); assert.equal(body.ids[0], good.normalId); return { now: 1, people: {} } } }))
  for (const body of ['{broken', null, [], { ...good, normalId: '../x' }, { ...good, sessionId: 'invalid' }, { ...good, sequence: 0 }, { ...good, sequence: 1.5 }, { ...good, idleMs: -1 }, { ...good, idleMs: 0.5 }, { ...good, idleMs: AWAY + 1 }, { ...good, ids: Array(257).fill('person') }, { ...good, open: 'yes' }]) assert.equal((await request(handler, body)).code, 400)
  assert.equal((await request(handler, 'x'.repeat(32769))).code, 413)
  assert.equal((await request(handler, good, 'GET')).code, 405)
  assert.equal(calls, 0)
  assert.equal((await request(handler, good)).code, 200)
  assert.equal((await request(createPresenceHandler(() => null), good)).code, 503)
  const disabled = await request(createPresenceHandler(() => { throw Error('must not access') }, () => false), good)
  assert.equal(disabled.code, 404)
  const unavailable = await request(createPresenceHandler(() => ({ exchange: async () => { throw Error('postgres://secret@example.test') } })), good)
  assert.equal(unavailable.code, 503); assert.equal(unavailable.headers['Retry-After'], '30')
  assert.equal(JSON.stringify(unavailable).includes('secret'), false)
  assert.equal(presenceStoreFromEnv({}), null)
})
