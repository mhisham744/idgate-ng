// Isolated PostgreSQL and injected API adapters; never reads live credentials.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
const cache = resolve('node_modules/.cache')
await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/idgate-note-files-tests-')
await build({ entryPoints: { api: 'api/note-files.ts', files: 'server/note-files.ts', media: 'server/media.ts' }, outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createNoteFileHandler, canAccessNoteFiles } = await import(pathToFileURL(output + '/api.mjs').href)
const { createNeonNoteFileStore, inspectNoteFile, NOTE_FILE_LIMIT, safeNoteFileName } = await import(pathToFileURL(output + '/files.mjs').href)
const { createNeonMediaStore, MEDIA_POOL_BYTES } = await import(pathToFileURL(output + '/media.mjs').href)
after(() => rm(output, { recursive: true, force: true }))
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvX0AAAAASUVORK5CYII=', 'base64')
const id = 'a'.repeat(48), requestId = '12345678-1234-4321-8234-123456789012'
const owner = { normalId: 'person', accountKey: 'n:person' }
const headers = { 'x-idgate-person': 'person', 'x-idgate-account-kind': 'normal', 'x-idgate-account-id': 'person' }
const world = () => ({ normals: [{ id: 'person' }, { id: 'second' }], virtuals: [{ id: 'role', entityId: 'org', status: 'active', links: [{ normalId: 'person', status: 'active' }, { normalId: 'second', status: 'active' }] }], entities: [{ id: 'org', status: 'active' }] })
const body = () => ({ requestId, name: 'sample.png', type: 'image/png', content: png.toString('base64') })
const snapshot = data => () => ({ snapshot: async () => ({ data }) })
async function request(handler, method = 'GET', body, identity = headers, query = { id }) {
  const res = { code: 200, headers: {}, body: undefined, setHeader(key, value) { this.headers[key] = value; return this }, status(code) { this.code = code; return this }, json(value) { this.body = value; return this }, send(value) { this.body = value; return this }, end() { return this } }
  await handler({ method, body, headers: identity, query }, res); return res
}

test('image/document signatures, size limits and safe filenames', () => {
  for (const [bytes, type] of [[png, 'image/png'], [Buffer.from('%PDF-1.7\n'), 'application/pdf'], [Buffer.from('Name,Number\nAlice,123'), 'text/csv'], [Buffer.from('Résumé 42'), 'text/plain'], [Buffer.from('d0cf11e0a1b11ae100', 'hex'), 'application/msword'], [Buffer.concat([Buffer.from('504b0506', 'hex'), Buffer.alloc(18)]), 'application/zip']]) assert.equal(inspectNoteFile(bytes, type), true)
  for (const [bytes, type] of [[Buffer.alloc(0), 'text/plain'], [Buffer.alloc(NOTE_FILE_LIMIT + 1), 'image/png'], [png, 'image/jpeg'], [Buffer.from('<script>'), 'text/html'], [Buffer.from('%NOT-PDF'), 'application/pdf'], [Buffer.from([255]), 'text/plain'], [Buffer.from('nul\0byte'), 'text/plain'], [Buffer.from('random'), 'application/zip']]) assert.equal(inspectNoteFile(bytes, type), false)
  assert.equal(safeNoteFileName('../path\u0000/name\r\n.txt'), 'name.txt')
  assert.equal(safeNoteFileName('x'.repeat(300)).length, 200)
})

test('personal identity and active held role required; inactive, blocked and expired access denied', () => {
  assert.equal(canAccessNoteFiles(world(), owner), true)
  const role = { normalId: 'person', accountKey: 'v:role' }
  assert.equal(canAccessNoteFiles(world(), role), true)
  for (const alter of [w => { w.virtuals[0].links[0].status = 'blocked' }, w => { w.virtuals[0].status = 'blocked' }, w => { w.entities[0].status = 'inactive' }, w => { w.virtuals[0].links[0].validity = { open: false, to: '2000-01-01' } }, w => { w.virtuals[0].duration = { open: false, to: '2000-01-01' } }, w => { w.normals = [] }]) { const w = world(); alter(w); assert.equal(canAccessNoteFiles(w, role), false) }
  assert.equal(canAccessNoteFiles(world(), { normalId: 'second', accountKey: 'n:person' }), false)
  assert.equal(canAccessNoteFiles(null, owner), false)
})

test('separate owner-scoped files, exact retries, HEAD without payload and shared campaign storage budget', async () => {
  const db = new PGlite(), calls = []
  const query = async (sql, values = []) => { calls.push(sql); return (await db.query(sql, values)).rows }
  const files = createNeonNoteFileStore(query), media = createNeonMediaStore(query)
  try {
    const upload = { ...owner, requestId, name: 'sample.png', type: 'image/png', bytes: png }
    const [first, retry] = await Promise.all([files.create(upload), files.create(upload)])
    assert.equal(first.id, retry.id); assert.match(first.id, /^[a-f0-9]{48}$/)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), png.length)
    assert.deepEqual((await files.read(first.id, owner)).bytes, png)
    assert.equal(await files.read(first.id, { normalId: 'second', accountKey: owner.accountKey }), null)
    assert.equal(await files.read(first.id, { normalId: owner.normalId, accountKey: 'v:role' }), null)
    const head = await files.read(first.id, owner, true); assert.equal(head.bytes, undefined); assert.ok(!calls.at(-1).includes('payload'))
    for (const patch of [{ name: 'different.png' }, { bytes: Buffer.concat([png, png]) }, { type: 'image/jpeg' }]) await assert.rejects(files.create({ ...upload, ...patch }), /note-file-retry-conflict/)
    const campaign = await media.create({ issuerId: 'role', requestId: 'campaign', name: 'public.png', type: 'image/png', bytes: png })
    assert.equal(await media.read(first.id), null); assert.equal(await files.read(campaign.id, owner), null)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), png.length * 2)
    await db.query('UPDATE idgate_campaign_media_budget SET used_bytes = $1', [MEDIA_POOL_BYTES - png.length])
    const limits = await Promise.all([files.create({ ...upload, requestId: 'next-note' }), media.create({ issuerId: 'role', requestId: 'next-campaign', name: 'public.png', type: 'image/png', bytes: png })])
    assert.equal(limits.filter(Boolean).length, 1)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), MEDIA_POOL_BYTES)
    assert.equal((await files.create(upload)).id, first.id)
    await db.query('UPDATE idgate_campaign_media_budget SET used_bytes = $1', [MEDIA_POOL_BYTES - png.length])
    const boundary = await Promise.all([files.create({ ...upload, requestId: 'same-at-boundary' }), files.create({ ...upload, requestId: 'same-at-boundary' })])
    assert.ok(boundary[0]); assert.equal(boundary[0].id, boundary[1]?.id)
    assert.equal(Number((await db.query('SELECT used_bytes FROM idgate_campaign_media_budget')).rows[0].used_bytes), MEDIA_POOL_BYTES)
  } finally { await db.close() }
})

test('API durable metadata, canonical base64, size/type limits, safe download headers and metadata HEAD', async () => {
  let creates = 0
  const files = { create: async upload => { creates++; assert.deepEqual(upload.bytes, png); assert.deepEqual({ normalId: upload.normalId, accountKey: upload.accountKey }, owner); return { id, type: upload.type, name: upload.name, size: upload.bytes.length, kind: 'image' } }, read: async (_, identity, head) => { assert.deepEqual(identity, owner); return { id, name: 'report.csv', type: 'text/csv', size: 5, kind: 'file', ...(head ? {} : { bytes: Buffer.from('1,2,3') }) } } }
  const handler = createNoteFileHandler(() => files, snapshot(world()))
  const uploaded = await request(handler, 'POST', body())
  assert.equal(uploaded.code, 201); assert.deepEqual(uploaded.body, { id, name: 'sample.png', type: 'image/png', size: png.length, kind: 'image', url: '/api/note-files?id=' + id })
  for (const patch of [{ content: png.toString('base64') + '!' }, { requestId: '../bad' }, { name: '' }]) assert.equal((await request(handler, 'POST', { ...body(), ...patch })).code, 400)
  assert.equal((await request(handler, 'POST', { ...body(), content: Buffer.from('<script>').toString('base64'), type: 'text/html' })).code, 422)
  assert.equal((await request(handler, 'POST', 'x'.repeat(NOTE_FILE_LIMIT * 4 / 3 + 4097))).code, 413)
  assert.equal((await request(handler, 'POST', 'broken-json')).code, 400); assert.equal(creates, 1)
  const downloaded = await request(handler)
  assert.deepEqual(downloaded.body, Buffer.from('1,2,3')); assert.equal(downloaded.headers['Content-Type'], 'application/octet-stream')
  assert.match(downloaded.headers['Cache-Control'], /private, no-store/); assert.equal(downloaded.headers['X-Content-Type-Options'], 'nosniff'); assert.match(downloaded.headers['Content-Disposition'], /^attachment/); assert.match(downloaded.headers['Content-Security-Policy'], /sandbox/)
  const head = await request(handler, 'HEAD'); assert.equal(head.code, 200); assert.equal(head.body, undefined); assert.equal(head.headers['Content-Length'], '5')
  assert.equal((await request(handler, 'GET', undefined, headers, { id: 'invalid' })).code, 400)
})

test('API cannot read another owner, impersonate mismatched actor, or falsely succeed on denied/full/unavailable storage', async () => {
  const db = new PGlite(), files = createNeonNoteFileStore(async (sql, values = []) => (await db.query(sql, values)).rows)
  try {
    const handler = createNoteFileHandler(() => files, snapshot(world()))
    const created = await request(handler, 'POST', body()), query = { id: created.body.id }
    assert.equal((await request(handler, 'GET', undefined, headers, query)).code, 200)
    assert.equal((await request(handler, 'GET', undefined, { ...headers, 'x-idgate-person': 'second', 'x-idgate-account-id': 'second' }, query)).code, 404)
    assert.equal((await request(handler, 'GET', undefined, { ...headers, 'x-idgate-person': 'second' }, query)).code, 403)
    assert.equal((await request(handler, 'GET', undefined, { ...headers, 'x-idgate-account-kind': 'virtual', 'x-idgate-account-id': 'role' }, query)).code, 404)
    assert.equal((await request(handler, 'GET', undefined, {}, query)).code, 403)
    assert.equal((await request(handler, 'POST', { ...body(), name: 'conflict.png' })).code, 409)
    assert.equal((await request(createNoteFileHandler(() => null, snapshot(world())), 'POST', body())).code, 503)
    assert.equal((await request(createNoteFileHandler(() => files, snapshot(null)), 'POST', body())).code, 403)
    assert.equal((await request(createNoteFileHandler(() => ({ create: async () => null }), snapshot(world())), 'POST', body())).code, 507)
    assert.equal((await request(handler, 'DELETE')).code, 405)
    const previous = process.env.IDGATE_CONCEPT_19_ENABLED
    try { process.env.IDGATE_CONCEPT_19_ENABLED = 'false'; assert.equal((await request(handler, 'POST', body())).code, 404); assert.equal((await request(handler, 'GET', undefined, headers, query)).code, 200) } finally { if (previous === undefined) delete process.env.IDGATE_CONCEPT_19_ENABLED; else process.env.IDGATE_CONCEPT_19_ENABLED = previous }
  } finally { await db.close() }
})
