// Isolated in-memory PostgreSQL and injected Redis adapters. Never reads live environment credentials.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'

const cache = resolve('node_modules/.cache')
await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/idgate-server-tests-')
await build({ entryPoints: { api: 'api/state.ts', state: 'server/shared-state.ts', whatsapp: 'server/whatsapp-store.ts' },
  outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createStateHandler } = await import(pathToFileURL(output + '/api.mjs').href)
const { createNeonStateStore, createRedisStateStore, encodeWorld, decodeWorld, sanitizeWorld, MAX_STATE_BYTES, REDIS_DATA_KEY, REDIS_REV_KEY, REDIS_EXPIRY_KEY, stateStoreFromEnv } = await import(pathToFileURL(output + '/state.mjs').href)
const { createNeonWhatsAppStore, createRedisWhatsAppStore, whatsAppStoreFromEnv } = await import(pathToFileURL(output + '/whatsapp.mjs').href)
after(() => rm(output, { recursive: true, force: true }))

const world = (label = 'A') => ({ normals: [{ id: 'person', label }], virtuals: [], entities: [], messages: [] })
function response() {
  return { code: 200, headers: {}, body: undefined, ended: false,
    setHeader(key, value) { this.headers[key] = value; return this },
    status(code) { this.code = code; return this },
    json(body) { this.body = body; this.ended = true; return this },
    end() { this.ended = true; return this },
  }
}
async function request(handler, method = 'GET', body, query = {}) {
  const res = response()
  await handler({ method, body, query: { protocol: '2', ...query } }, res)
  return res
}

test('compressed snapshots round-trip; session/binary stripping preserves nested account references', () => {
  const input = { ...world(), active: { kind: 'normal', normalId: 'session' }, normalId: 'session', _localSyncBaseRev: 8,
    normals: [{ id: 'person', photo: 'binary-photo', career: { cv: { name: 'CV.pdf', dataUrl: 'binary-file' } } }],
    messages: [{ from: { kind: 'normal', normalId: 'person' }, body: 'English العربية '.repeat(1500), image: 'binary-image' }],
  }
  const sanitized = sanitizeWorld(input)
  assert.equal(sanitized.active, undefined)
  assert.equal(sanitized.normalId, undefined)
  assert.equal(sanitized._localSyncBaseRev, undefined)
  assert.equal(sanitized.normals[0].photo, undefined)
  assert.deepEqual(sanitized.normals[0].career.cv, { name: 'CV.pdf' })
  assert.equal(sanitized.messages[0].from.normalId, 'person')
  const packed = encodeWorld(sanitized)
  assert.ok(Buffer.byteLength(packed) < Buffer.byteLength(JSON.stringify(sanitized)) / 10)
  assert.deepEqual(decodeWorld(packed), sanitized)
  assert.deepEqual(decodeWorld(JSON.stringify(input)), sanitized)
  assert.equal(decodeWorld(encodeWorld(null)), null)
  assert.throws(() => decodeWorld('gzip:not-valid'))
  assert.throws(() => decodeWorld(encodeWorld({ data: 'x'.repeat(MAX_STATE_BYTES + 1) })))
})

test('unchanged polling reads the revision only and returns a bodyless 304', async () => {
  let reads = 0
  const handler = createStateHandler(() => ({ revision: async () => 8, snapshot: async () => { reads++; throw new Error('must not read data') } }))
  const res = await request(handler, 'GET', undefined, { since: '8' })
  assert.equal(res.code, 304)
  assert.equal(res.body, undefined)
  assert.equal(res.headers.ETag, '"8"')
  assert.equal(res.headers['Cache-Control'], 'no-store')
  assert.equal(reads, 0)
})

test('changed and initial GET use the snapshot revision if a write occurs between metadata and data reads', async () => {
  const handler = createStateHandler(() => ({ revision: async () => 8, snapshot: async () => ({ rev: 9, data: world() }) }))
  for (const query of [{ since: '7' }, {}]) {
    const res = await request(handler, 'GET', undefined, query)
    assert.equal(res.code, 200)
    assert.equal(res.headers.ETag, '"9"')
    assert.deepEqual(res.body, { rev: 9, data: world() })
  }
})

test('revision, payload, method and legacy-writer validation occurs before any backend access', async () => {
  let accessed = 0
  const handler = createStateHandler(() => { accessed++; throw new Error('should not be called') })
  for (const protocol of [undefined, '1', ['2']]) assert.equal((await request(handler, 'GET', undefined, { protocol })).code, 428)
  for (const since of ['-1', '1.2', '01', 'NaN', '9007199254740992', ['1', '2']]) assert.equal((await request(handler, 'GET', undefined, { since })).code, 400)
  for (const method of ['PUT', 'POST', 'DELETE']) assert.equal((await request(handler, method, { data: world() })).code, 428)
  assert.equal((await request(handler, 'DELETE')).code, 428)
  for (const baseRev of ['1', -1, 0.5, null, Infinity]) assert.equal((await request(handler, 'PUT', { baseRev, data: world() })).code, 400)
  for (const data of [null, [], {}, { normals: [], virtuals: [] }, { normals: {}, virtuals: [], entities: [] }]) assert.equal((await request(handler, 'PUT', { baseRev: 0, data })).code, 400)
  assert.equal((await request(handler, 'PUT', '{broken')).code, 400)
  assert.equal((await request(handler, 'PUT', { baseRev: 0, data: { ...world(), large: 'ع'.repeat(MAX_STATE_BYTES / 2) } })).code, 413)
  const wrongMethod = await request(handler, 'PATCH')
  assert.equal(wrongMethod.code, 405)
  assert.equal(wrongMethod.headers.Allow, 'GET, PUT, POST, DELETE')
  assert.equal(accessed, 0)
})

test('missing or failing storage returns safe 503, never a false empty-success snapshot', async () => {
  assert.equal(stateStoreFromEnv({}), null)
  assert.equal(whatsAppStoreFromEnv({}), null)
  const missing = await request(createStateHandler(() => null))
  assert.equal(missing.code, 503)
  assert.deepEqual(missing.body, { error: 'sync-unavailable' })
  const failure = new Error('quota reached; postgres://secret:password@example.test/db')
  const handler = createStateHandler(() => ({ revision: async () => { throw failure }, compareAndSwap: async () => { throw failure } }))
  for (const method of ['GET', 'PUT']) {
    const res = await request(handler, method, { baseRev: 0, data: world() })
    assert.equal(res.code, 503)
    assert.deepEqual(res.body, { error: 'sync-unavailable' })
    assert.equal(res.headers['Retry-After'], '30')
    assert.ok(!JSON.stringify(res).includes('password'))
  }
})

test('real PostgreSQL CAS permits one concurrent writer, preserves revisions through reset, and rejects stale resurrection', async () => {
  const db = new PGlite()
  const calls = []
  const store = createNeonStateStore(async (sql, values = []) => { calls.push(sql); return (await db.query(sql, values)).rows })
  const handler = createStateHandler(() => store)
  try {
    assert.deepEqual((await request(handler)).body, { rev: 0, data: null })
    const writes = await Promise.all([request(handler, 'PUT', { baseRev: 0, data: world('A') }), request(handler, 'PUT', { baseRev: 0, data: world('B') })])
    assert.deepEqual(writes.map(res => res.code).sort(), [200, 409])
    assert.equal((await request(handler)).body.rev, 1)
    const countBefore = calls.length
    assert.equal((await request(handler, 'GET', undefined, { since: '1' })).code, 304)
    assert.deepEqual(calls.slice(countBefore), ['SELECT rev, next_expiry_at, expiry_revision FROM idgate_shared_state WHERE id = $1'])
    assert.equal(calls.filter(sql => sql.startsWith('CREATE TABLE')).length, 1)
    const firstData = (await request(handler)).body.data
    assert.equal(firstData.normals[0].label, writes[0].code === 200 ? 'A' : 'B')
    const updates = await Promise.all([request(handler, 'PUT', { baseRev: 1, data: world('C') }), request(handler, 'PUT', { baseRev: 1, data: world('D') })])
    assert.deepEqual(updates.map(res => res.code).sort(), [200, 409])
    const stored = await db.query('SELECT payload, rev FROM idgate_shared_state')
    assert.equal(Number(stored.rows[0].rev), 2)
    assert.ok(stored.rows[0].payload.startsWith('gzip:'))
    assert.equal((await request(handler, 'DELETE', { baseRev: 1 })).code, 409)
    assert.deepEqual((await request(handler, 'DELETE', { baseRev: 2 })).body, { rev: 3 })
    assert.deepEqual((await request(handler, 'GET', undefined, { since: '2' })).body, { rev: 3, data: null })
    assert.equal((await request(handler, 'GET', undefined, { since: '3' })).code, 304)
    assert.equal((await request(handler, 'PUT', { baseRev: 0, data: firstData })).code, 409)
    assert.equal((await request(handler, 'PUT', { data: firstData })).code, 428)
    assert.deepEqual((await request(handler, 'POST', { baseRev: 3, data: world('Recovered') })).body, { rev: 4 })
  } finally { await db.close() }
})

test('positive revision cannot create a missing row; transient schema failure can recover', async () => {
  const db = new PGlite()
  let failed = false
  const store = createNeonStateStore(async (sql, values = []) => {
    if (!failed) { failed = true; throw new Error('transient startup error') }
    return (await db.query(sql, values)).rows
  })
  try {
    await assert.rejects(() => store.revision())
    assert.equal(await store.revision(), 0)
    assert.equal(await store.compareAndSwap(17, world()), null)
    assert.equal(await store.revision(), 0)
    assert.equal(await store.compareAndSwap(0, world()), 1)
  } finally { await db.close() }
})

test('Redis fallback reads old snapshots, compressed records and tombstones while polling only the counter', async () => {
  let record = { rev: 7, data: { ...world(), normalId: 'device-session' } }
  let counter = 7
  const reads = []
  const evals = []
  const redis = {
    get: async key => { reads.push(key); return key === REDIS_REV_KEY ? counter : record },
    mget: async (...keys) => { reads.push(keys); return [record, counter] },
    eval: async (script, keys, args) => { evals.push({ script, keys, args }); return args[0] === counter ? counter + 1 : -1 },
  }
  const store = createRedisStateStore(redis, { expiryEnabled: false })
  const handler = createStateHandler(() => store)
  assert.equal((await request(handler, 'GET', undefined, { since: '7' })).code, 304)
  assert.deepEqual(reads, [REDIS_REV_KEY])
  assert.deepEqual(await store.snapshot(), { rev: 7, data: world() })
  assert.deepEqual(reads.at(-1), [REDIS_DATA_KEY, REDIS_REV_KEY])
  record = { rev: 8, payload: encodeWorld(world('compressed')) }; counter = 8
  assert.deepEqual(await store.snapshot(), { rev: 8, data: world('compressed') })
  record = { rev: 9, payload: null }; counter = 9
  assert.deepEqual(await store.snapshot(), { rev: 9, data: null })
  assert.equal(await store.compareAndSwap(8, world()), null)
  assert.equal(await store.compareAndSwap(9, world()), 10)
  assert.deepEqual(evals[1].keys, [REDIS_DATA_KEY, REDIS_REV_KEY, REDIS_EXPIRY_KEY])
  assert.deepEqual(decodeWorld(JSON.parse(evals[1].args[1]).payload), world())
  counter = null; record = { rev: 4, data: world('legacy-import') }
  assert.equal(await store.revision(), 4)
})

const expiryWorld = (end) => ({ ...world(), virtuals: [{ id: 'role', entityId: 'org', positionName: 'Manager', status: 'active',
  linkedNormalId: 'person', delegationSubjects: [], delegationLimits: [], duration: { open: true },
  links: [{ normalId: 'person', status: 'active', validity: { open: false, to: new Date(end).toISOString() },
    delegations: [{ delegationId: 'authority', subject: 'Approve', validity: { open: false, to: new Date(end).toISOString() } }] }] }] })

test('server expiry advances on another device poll, preserves one-query 304 polling, and cannot duplicate notices', async () => {
  const db = new PGlite()
  const queries = []
  let now = Date.parse('2026-12-15T00:00:00Z')
  const deadline = now + 1000
  const store = createNeonStateStore(async (sql, values = []) => { queries.push(sql); return (await db.query(sql, values)).rows }, { now: () => now, expiryEnabled: true })
  const handler = createStateHandler(() => store)
  try {
    assert.equal((await request(handler, 'PUT', { baseRev: 0, data: expiryWorld(deadline) })).code, 200)
    const meta = (await db.query('SELECT next_expiry_at, expiry_revision FROM idgate_shared_state')).rows[0]
    assert.equal(Number(meta.next_expiry_at), deadline)
    assert.equal(Number(meta.expiry_revision), 1)
    let start = queries.length
    assert.equal((await request(handler, 'GET', undefined, { since: '1' })).code, 304)
    assert.deepEqual(queries.slice(start), ['SELECT rev, next_expiry_at, expiry_revision FROM idgate_shared_state WHERE id = $1'])
    now = deadline
    const polls = await Promise.all([request(handler, 'GET', undefined, { since: '1' }), request(handler, 'GET', undefined, { since: '1' })])
    for (const res of polls) {
      assert.equal(res.code, 200)
      assert.equal(res.body.rev, 2)
      assert.equal(res.body.data.virtuals[0].links[0].status, 'unlinked')
      assert.deepEqual(res.body.data.virtuals[0].links[0].delegations, [])
      assert.equal(res.body.data.messages.length, 2)
      assert.ok(res.body.data.messages.every(message => message.system))
    }
    start = queries.length
    assert.equal((await request(handler, 'GET', undefined, { since: '2' })).code, 304)
    assert.deepEqual(queries.slice(start), ['SELECT rev, next_expiry_at, expiry_revision FROM idgate_shared_state WHERE id = $1'])
    // A pre-feature browser submitting expired links gets normalized in the same CAS.
    assert.equal((await request(handler, 'PUT', { baseRev: 2, data: { ...expiryWorld(deadline), messages: polls[0].body.data.messages } })).code, 200)
    const updated = await store.snapshot()
    assert.equal(updated.data.virtuals[0].links[0].status, 'unlinked')
    assert.equal(updated.data.messages.length, 2)
  } finally { await db.close() }
})

test('existing pre-feature rows initialize metadata lazily without replacing payloads or bumping unchanged revisions', async () => {
  const db = new PGlite()
  const now = Date.parse('2026-12-15T00:00:00Z')
  try {
    await db.exec('CREATE TABLE idgate_shared_state (id text PRIMARY KEY, rev bigint NOT NULL, payload text, updated_at timestamptz DEFAULT now())')
    const original = encodeWorld(expiryWorld(now + 1000))
    await db.query('INSERT INTO idgate_shared_state (id, rev, payload) VALUES ($1, $2, $3)', ['classic-v7', 12, original])
    const store = createNeonStateStore(async (sql, values = []) => (await db.query(sql, values)).rows, { now: () => now, expiryEnabled: true })
    assert.equal(await store.revision(), 12)
    const row = (await db.query('SELECT rev, payload, next_expiry_at, expiry_revision FROM idgate_shared_state')).rows[0]
    assert.equal(Number(row.rev), 12)
    assert.equal(row.payload, original)
    assert.equal(Number(row.expiry_revision), 12)
    assert.equal(Number(row.next_expiry_at), now + 1000)
  } finally { await db.close() }
})

test('disabled expiry preserves old behavior and can be re-enabled without losing pending expiration', async () => {
  const db = new PGlite()
  const now = Date.parse('2026-12-15T00:00:00Z')
  let enabled = false
  const store = createNeonStateStore(async (sql, values = []) => (await db.query(sql, values)).rows, { now: () => now, expiryEnabled: () => enabled })
  try {
    assert.equal(await store.compareAndSwap(0, expiryWorld(now - 1000)), 1)
    assert.equal(await store.revision(), 1)
    assert.equal((await store.snapshot()).data.virtuals[0].status, 'active')
    enabled = true
    assert.equal(await store.revision(), 2)
    assert.equal((await store.snapshot()).data.virtuals[0].status, 'unlinked')
    enabled = false
    assert.equal(await store.revision(), 2)
    assert.equal((await store.snapshot()).data.messages.length, 2)
  } finally { await db.close() }
})

test('writes from a rolled-back deployment invalidate old expiry metadata by revision', async () => {
  const db = new PGlite()
  const now = Date.parse('2026-12-15T00:00:00Z')
  const store = createNeonStateStore(async (sql, values = []) => (await db.query(sql, values)).rows, { now: () => now, expiryEnabled: true })
  try {
    assert.equal(await store.compareAndSwap(0, world()), 1)
    // Simulate the immutable pre-feature deployment: it updates rev and payload only.
    await db.query('UPDATE idgate_shared_state SET rev = rev + 1, payload = $1', [encodeWorld(expiryWorld(now - 1000))])
    assert.equal(await store.revision(), 3)
    const snapshot = await store.snapshot()
    assert.equal(snapshot.data.virtuals[0].status, 'unlinked')
    assert.equal(snapshot.data.messages.length, 2)
    assert.equal(await store.revision(), 3)
  } finally { await db.close() }
})

test('Redis expiry metadata stays small and legacy records are initialized with guarded writes', async () => {
  let now = Date.parse('2026-12-15T00:00:00Z')
  const deadline = now + 1000
  const values = new Map([[REDIS_DATA_KEY, { rev: 7, data: expiryWorld(deadline) }], [REDIS_REV_KEY, 7]])
  const reads = []
  const redis = {
    get: async key => { reads.push([key]); return values.get(key) ?? null },
    mget: async (...keys) => { reads.push(keys); return keys.map(key => values.get(key) ?? null) },
    eval: async (_script, _keys, args) => {
      const current = Math.max(values.get(REDIS_REV_KEY) ?? 0, values.get(REDIS_DATA_KEY)?.rev ?? 0)
      if (args.length === 2) {
        if (args[0] !== current) return 0
        values.set(REDIS_EXPIRY_KEY, JSON.parse(args[1])); values.set(REDIS_REV_KEY, current)
        return 1
      }
      if (args[0] !== current) return -1
      values.set(REDIS_DATA_KEY, { ...JSON.parse(args[1]), rev: current + 1 })
      values.set(REDIS_REV_KEY, current + 1)
      values.set(REDIS_EXPIRY_KEY, { ...JSON.parse(args[3]), rev: current + 1 })
      return current + 1
    },
  }
  const store = createRedisStateStore(redis, { now: () => now, expiryEnabled: true })
  assert.equal(await store.revision(), 7)
  assert.equal(values.get(REDIS_EXPIRY_KEY).nextExpiryAt, deadline)
  const count = reads.length
  assert.equal(await store.revision(), 7)
  assert.deepEqual(reads.slice(count), [[REDIS_REV_KEY, REDIS_EXPIRY_KEY]])
  now = deadline
  assert.equal(await store.revision(), 8)
  const snapshot = await store.snapshot()
  assert.equal(snapshot.data.virtuals[0].status, 'unlinked')
  assert.equal(snapshot.data.messages.length, 2)
  assert.equal(await store.revision(), 8)
  // A reset tombstone is checked, never resurrected by expiry initialization.
  assert.equal(await store.compareAndSwap(8, null), 9)
  assert.equal(await store.revision(), 9)
  assert.deepEqual(await store.snapshot(), { rev: 9, data: null })
})

test('WhatsApp PostgreSQL storage isolates peers, deduplicates webhook delivery and keeps the latest 200 in chronological order', async () => {
  const db = new PGlite()
  const store = createNeonWhatsAppStore(async (sql, values = []) => (await db.query(sql, values)).rows)
  const message = { id: 'wa-0', dir: 'in', peer: '201001001000', text: 'Hello', at: '2026-12-12T12:00:00.000Z' }
  try {
    await Promise.all([store.append(message), store.append(message)])
    assert.deepEqual(await store.list(message.peer), [message])
    assert.deepEqual(await store.list('other-peer'), [])
    for (let index = 1; index <= 205; index++) await store.append({ ...message, id: 'wa-' + index, text: index === 205 ? "'); DROP TABLE idgate_whatsapp_messages; --" : String(index), at: new Date(Date.parse(message.at) + index * 1000).toISOString() })
    const rows = await store.list(message.peer)
    assert.equal(rows.length, 200)
    assert.equal(rows[0].id, 'wa-6')
    assert.equal(rows.at(-1).id, 'wa-205')
    assert.equal(rows.at(-1).text, "'); DROP TABLE idgate_whatsapp_messages; --")
  } finally { await db.close() }
})

test('WhatsApp Redis fallback preserves legacy chronological reads without sending messages', async () => {
  const old = { id: 'old', dir: 'in', peer: '123', text: 'Older', at: '2026-12-12T12:00:00Z' }
  const latest = { ...old, id: 'new', text: 'Newer' }
  const calls = []
  const store = createRedisWhatsAppStore({ lrange: async () => [latest, 'broken-json', JSON.stringify(old)], lpush: async (...args) => calls.push(['push', ...args]), ltrim: async (...args) => calls.push(['trim', ...args]) })
  assert.deepEqual(await store.list('123'), [old, latest])
  await store.append(latest)
  assert.deepEqual(calls, [['push', 'wa:thread:123', latest], ['trim', 'wa:thread:123', 0, 199]])
})

test('expiry growth at the snapshot size limit rejects atomically and leaves the original world readable', async () => {
  const db = new PGlite()
  let now = Date.parse('2030-01-01T00:00:00Z')
  const deadline = now + 1000
  const store = createNeonStateStore(async (sql, values = []) => (await db.query(sql, values)).rows, { now: () => now, expiryEnabled: true })
  const large = { ...expiryWorld(deadline), padding: '' }
  large.padding = 'x'.repeat(MAX_STATE_BYTES - Buffer.byteLength(JSON.stringify(large)) - 128)
  try {
    assert.ok(Buffer.byteLength(JSON.stringify(large)) < MAX_STATE_BYTES)
    assert.equal(await store.compareAndSwap(0, large), 1)
    assert.deepEqual((await store.snapshot()).data, large)
    const before = (await db.query('SELECT rev, payload, next_expiry_at, expiry_revision FROM idgate_shared_state')).rows[0]
    now = deadline
    // A due poll and a direct update both add notices/audit. Neither may commit
    // a world that decodeWorld would be unable to read after compression.
    await assert.rejects(() => store.revision(), /Stored snapshot exceeds limit/)
    await assert.rejects(() => store.compareAndSwap(1, large), /Stored snapshot exceeds limit/)
    const afterFailure = (await db.query('SELECT rev, payload, next_expiry_at, expiry_revision FROM idgate_shared_state')).rows[0]
    assert.deepEqual(afterFailure, before)
    assert.deepEqual(await store.snapshot(), { rev: 1, data: large })
    // Freeing capacity allows the same transition, with no silent trimming of
    // existing records and no duplicate notices after a subsequent poll.
    assert.equal(await store.compareAndSwap(1, { ...large, padding: '' }), 2)
    const recovered = await store.snapshot()
    assert.equal(recovered.rev, 2)
    assert.equal(recovered.data.virtuals[0].status, 'unlinked')
    assert.equal(recovered.data.messages.length, 2)
    assert.equal(recovered.data.virtuals[0].links[0].expiredDelegations.length, 1)
    assert.equal(await store.revision(), 2)
    assert.deepEqual(await store.snapshot(), recovered)
  } finally { await db.close() }
})

test('transformed PUT acknowledges the exact committed world while ordinary saves and 304 reads stay small', async () => {
  const db = new PGlite()
  let now = Date.parse('2030-01-01T00:00:00Z')
  const deadline = now + 1000
  const store = createNeonStateStore(async (sql, values = []) => (await db.query(sql, values)).rows, { now: () => now, expiryEnabled: true })
  const handler = createStateHandler(() => store)
  try {
    const backup = expiryWorld(deadline)
    const initial = await request(handler, 'PUT', { baseRev: 0, data: backup })
    assert.equal(initial.code, 200)
    assert.deepEqual(initial.body, { rev: 1 })
    now = deadline
    const result = await request(handler, 'PUT', { baseRev: 1, data: backup })
    assert.equal(result.code, 200)
    assert.equal(result.body.rev, 2)
    // JSON-round-trip mirrors the real response and persisted representation,
    // both of which omit undefined legacy fields removed by expiry.
    assert.deepEqual(JSON.parse(JSON.stringify(result.body)), await store.snapshot())
    assert.equal(result.body.data.virtuals[0].status, 'unlinked')
    assert.equal(result.body.data.messages.length, 2)
    assert.equal(result.body.data.virtuals[0].links[0].expiredDelegations.length, 1)
    const unchanged = await request(handler, 'GET', undefined, { since: '2' })
    assert.equal(unchanged.code, 304)
    assert.equal(unchanged.body, undefined)
    const ordinary = await request(handler, 'PUT', { baseRev: 2, data: result.body.data })
    assert.deepEqual(ordinary.body, { rev: 3 })
    let callbackRan = false
    assert.equal(await store.compareAndSwap(0, backup, () => { callbackRan = true }), null)
    assert.equal(callbackRan, false)
    assert.deepEqual((await store.snapshot()).data.messages, JSON.parse(JSON.stringify(result.body.data.messages)))
    // Restoring into a reset workspace has the same authoritative response.
    assert.deepEqual((await request(handler, 'DELETE', { baseRev: 3 })).body, { rev: 4 })
    const restored = await request(handler, 'PUT', { baseRev: 4, data: backup })
    assert.equal(restored.code, 200)
    assert.equal(restored.body.rev, 5)
    assert.deepEqual(JSON.parse(JSON.stringify(restored.body)), await store.snapshot())
    assert.equal(restored.body.data.virtuals[0].status, 'unlinked')
    assert.equal(restored.body.data.messages.length, 2)
  } finally { await db.close() }
})
