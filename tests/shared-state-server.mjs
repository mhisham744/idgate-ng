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
const { createNeonStateStore, createRedisStateStore, encodeWorld, decodeWorld, sanitizeWorld, MAX_STATE_BYTES, REDIS_DATA_KEY, REDIS_REV_KEY, stateStoreFromEnv } = await import(pathToFileURL(output + '/state.mjs').href)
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
    assert.deepEqual(calls.slice(countBefore), ['SELECT rev FROM idgate_shared_state WHERE id = $1'])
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
  const store = createRedisStateStore(redis)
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
  assert.deepEqual(evals[1].keys, [REDIS_DATA_KEY, REDIS_REV_KEY])
  assert.deepEqual(decodeWorld(JSON.parse(evals[1].args[1]).payload), world())
  counter = null; record = { rev: 4, data: world('legacy-import') }
  assert.equal(await store.revision(), 4)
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
