// Isolated PostgreSQL and injected adapters. Never reads live credentials.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
const cache = resolve('node_modules/.cache')
await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/idgate-media-tests-')
await build({ entryPoints: { api: 'api/media.ts', media: 'server/media.ts' }, outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createMediaHandler, canUploadCampaignMedia } = await import(pathToFileURL(output + '/api.mjs').href)
const { createNeonMediaStore, inspectMedia, MAX_MEDIA_BYTES, MEDIA_POOL_BYTES } = await import(pathToFileURL(output + '/media.mjs').href)
after(() => rm(output, { recursive: true, force: true }))
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvX0AAAAASUVORK5CYII=', 'base64')
const id = 'a'.repeat(48), requestId = '12345678-1234-4321-8234-123456789012'
const world = () => ({ normals: [{ id: 'person' }], virtuals: [{ id: 'role', entityId: 'org', status: 'active', links: [{ normalId: 'person', status: 'active' }], profileIds: ['profile'] }], entities: [{ id: 'org', status: 'active', marketingServices: true }], profiles: [{ id: 'profile', entityId: 'org', permissions: { 'tool.advertising': { create: true } } }] })
const body = () => ({ normalId: 'person', virtualId: 'role', requestId, name: 'sample.png', type: 'image/png', content: png.toString('base64') })
async function request(handler, method = 'GET', body, headers = {}, query = { id }) {
  const res = { code: 200, headers: {}, body: undefined, setHeader(key, value) { this.headers[key] = value; return this }, status(code) { this.code = code; return this }, json(value) { this.body = value; return this }, send(value) { this.body = value; return this }, end() { return this } }
  await handler({ method, body, headers, query }, res); return res
}
function atom(name, bytes) { const head = Buffer.alloc(8); head.writeUInt32BE(bytes.length + 8); head.write(name, 4, 4, 'ascii'); return Buffer.concat([head, bytes]) }
function mp4(seconds, trackSeconds = seconds) {
  const duration = seconds => { const bytes = Buffer.alloc(20); bytes.writeUInt32BE(1000, 12); bytes.writeUInt32BE(seconds * 1000, 16); return bytes }
  return Buffer.concat([atom('ftyp', Buffer.from('isom0000')), atom('moov', Buffer.concat([atom('mvhd', duration(seconds)), atom('trak', atom('mdia', atom('mdhd', duration(trackSeconds))))]))])
}
function webm(seconds) {
  const duration = Buffer.alloc(8); duration.writeDoubleBE(seconds * 1000)
  const info = Buffer.concat([Buffer.from([0x44, 0x89, 0x88]), duration])
  const segment = Buffer.concat([Buffer.from([0x15, 0x49, 0xa9, 0x66, 0x80 + info.length]), info])
  return Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0x80 + segment.length]), segment])
}
test('actual video durations, malformed files and limits', () => {
  assert.deepEqual(inspectMedia(png, 'image/png'), { kind: 'image' })
  assert.deepEqual(inspectMedia(mp4(10), 'video/mp4'), { kind: 'video', duration: 10 })
  assert.deepEqual(inspectMedia(mp4(5), 'video/quicktime'), { kind: 'video', duration: 5 })
  assert.deepEqual(inspectMedia(webm(9.5), 'video/webm'), { kind: 'video', duration: 9.5 })
  for (const [bytes, type] of [[mp4(10.001), 'video/mp4'], [mp4(5, 12), 'video/mp4'], [webm(11), 'video/webm'], [mp4(0), 'video/mp4'], [mp4(4).subarray(0, 30), 'video/mp4'], [png, 'image/jpeg'], [Buffer.from('<svg/>'), 'image/svg+xml'], [Buffer.alloc(MAX_MEDIA_BYTES + 1), 'image/png']]) assert.equal(inspectMedia(bytes, type), null)
})
test('active host, role, organization and scoped profile required', () => {
  assert.equal(canUploadCampaignMedia(world(), 'person', 'role'), true)
  for (const alter of [w => { w.virtuals[0].links[0].status = 'blocked' }, w => { w.virtuals[0].status = 'blocked' }, w => { w.entities[0].status = 'inactive' }, w => { delete w.entities[0].marketingServices }, w => { w.profiles[0].entityId = 'other' }, w => { w.profiles[0].permissions['tool.advertising'].create = false }, w => { w.normals = [] }]) { const w = world(); alter(w); assert.equal(canUploadCampaignMedia(w, 'person', 'role'), false) }
  assert.equal(canUploadCampaignMedia(null, 'person', 'role'), false)
  assert.equal(canUploadCampaignMedia(world(), 'other-person', 'role'), false)
})
test('atomic PostgreSQL quota, idempotent retries and metadata-only HEAD', async () => {
  const db = new PGlite(), calls = []
  const store = createNeonMediaStore(async (sql, values = []) => { calls.push(sql); return (await db.query(sql, values)).rows })
  try {
    const upload = { issuerId: 'role', requestId, name: 'sample.png', type: 'image/png', bytes: png }
    const [first, retry] = await Promise.all([store.create(upload), store.create(upload)])
    assert.equal(first.id, retry.id); assert.match(first.id, /^[a-f0-9]{48}$/)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), png.length)
    assert.deepEqual((await store.read(first.id)).bytes, png)
    const head = await store.read(first.id, true); assert.equal(head.bytes, undefined); assert.ok(!calls.at(-1).includes('payload'))
    await db.query('UPDATE idgate_campaign_media_budget SET used_bytes = $1', [MEDIA_POOL_BYTES - png.length])
    const limits = await Promise.all([store.create({ ...upload, requestId: 'second' }), store.create({ ...upload, requestId: 'third' })])
    assert.equal(limits.filter(Boolean).length, 1)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), MEDIA_POOL_BYTES)
    assert.equal((await store.create(upload)).id, first.id)
    assert.equal(await store.read('missing'), null)
  } finally { await db.close() }
})
test('durable upload metadata; denial, failures and quota do not falsely succeed', async () => {
  let creates = 0
  const media = { create: async upload => { creates++; assert.deepEqual(upload.bytes, png); return { id, type: upload.type, name: upload.name, size: upload.bytes.length } } }
  const handler = createMediaHandler(() => media, () => ({ snapshot: async () => ({ data: world() }) }))
  const result = await request(handler, 'POST', body())
  assert.equal(result.code, 201); assert.deepEqual(result.body, { id, type: 'image/png', name: 'sample.png', size: png.length, url: '/api/media?id=' + id, kind: 'image' })
  assert.equal(result.headers['Cache-Control'], 'no-store')
  assert.equal((await request(handler, 'POST', { ...body(), content: png.toString('base64') + '!' })).code, 400)
  assert.equal((await request(handler, 'POST', { ...body(), content: mp4(15).toString('base64'), type: 'video/mp4' })).code, 422)
  const denied = createMediaHandler(() => media, () => ({ snapshot: async () => ({ data: null }) }))
  assert.equal((await request(denied, 'POST', body())).code, 403); assert.equal(creates, 1)
  assert.equal((await request(createMediaHandler(() => null, () => null), 'POST', body())).code, 503)
  assert.equal((await request(createMediaHandler(() => ({ create: async () => null }), () => ({ snapshot: async () => ({ data: world() }) })), 'POST', body())).code, 507)
  assert.equal((await request(handler, 'DELETE')).code, 405)
})
test('immutable cache and Safari video byte ranges', async () => {
  let reads = 0
  const handler = createMediaHandler(() => ({ read: async (_, head) => { reads++; return { type: 'image/png', size: png.length, ...(head ? {} : { bytes: png }) } } }))
  const cached = await request(handler, 'GET', undefined, { 'if-none-match': '"' + id + '"' })
  assert.equal(cached.code, 304); assert.equal(reads, 0)
  const full = await request(handler); assert.equal(full.code, 200); assert.deepEqual(full.body, png)
  assert.match(full.headers['Cache-Control'], /immutable/); assert.equal(full.headers['X-Content-Type-Options'], 'nosniff')
  const head = await request(handler, 'HEAD'); assert.equal(head.code, 200); assert.equal(head.body, undefined); assert.equal(head.headers['Content-Length'], String(png.length))
  const range = await request(handler, 'GET', undefined, { range: 'bytes=0-1' }); assert.equal(range.code, 206); assert.deepEqual(range.body, png.subarray(0, 2)); assert.equal(range.headers['Content-Range'], 'bytes 0-1/' + png.length)
  const suffix = await request(handler, 'GET', undefined, { range: 'bytes=-2' }); assert.deepEqual(suffix.body, png.subarray(-2))
  for (const range of ['bytes=1000-', 'bytes=2-1', 'bytes=-', 'bytes=0-1,3-4', 'bytes=-0']) assert.equal((await request(handler, 'GET', undefined, { range })).code, 416)
  assert.equal((await request(handler, 'GET', undefined, {}, { id: 'invalid' })).code, 400)
})
