// Pure in-memory merge/backup fixtures. No network, shared database, or user data.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const compiled = await build({ entryPoints: ['src/lib/syncMerge.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { mergeWorld, parseBackup } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))

const world = () => ({ normals: [{ id: 'person', city: 'Cairo' }], virtuals: [], entities: [], messages: [] })
const pass = id => ({ id, from: { kind: 'virtual', virtualId: 'issuer' }, to: { kind: 'normal', normalId: 'person' }, entryType: 'one-entry', dateFrom: '2027-01-01', dateTo: '2027-01-02', qrPayload: 'idgate:pass:' + id })
const message = item => ({ id: 'message-' + item.id, idgatePassId: item.id, system: true, subject: 'IDGate Pass', from: item.from, to: [item.to] })
const withPasses = (base, ...items) => ({ ...base, idgatePasses: items, messages: items.map(message) })
const ids = items => items.map(item => item.id).sort()

test('concurrent first-issued passes and their no-reply messages merge against an older baseline', () => {
  const base = world(), local = withPasses(base, pass('local')), remote = withPasses(base, pass('remote'))
  const before = JSON.stringify({ base, local, remote })
  const result = mergeWorld(base, local, remote)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(ids(result.data.idgatePasses), ['local', 'remote'])
  assert.deepEqual(ids(result.data.messages), ['message-local', 'message-remote'])
  for (const item of result.data.idgatePasses) {
    assert.equal(result.data.messages.filter(note => note.idgatePassId === item.id).length, 1)
    assert.equal(result.data.messages.find(note => note.idgatePassId === item.id).system, true)
  }
  assert.equal(JSON.stringify({ base, local, remote }), before, 'merge must not rewrite caller snapshots')
  const replay = mergeWorld(base, result.data, remote)
  assert.deepEqual(replay.conflicts, [])
  assert.deepEqual(replay.data, result.data, 'retrying the same merge must not duplicate pass/message pairs')
})

test('new client default [] is an empty baseline, not a conflict with the first remote pass', () => {
  const base = world(), local = { ...base, idgatePasses: [] }, remote = withPasses(base, pass('remote'))
  const result = mergeWorld(base, local, remote)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.data, remote)
})

test('older-client omission preserves known passes even when whole-world equality would select the older snapshot', () => {
  const base = withPasses(world(), pass('known'))
  const { idgatePasses: _omitted, ...older } = base
  for (const [local, remote] of [[older, base], [base, older], [older, older]]) {
    const result = mergeWorld(base, local, remote)
    assert.deepEqual(result.conflicts, [])
    assert.deepEqual(result.data.idgatePasses, base.idgatePasses)
    assert.deepEqual(result.data.messages, base.messages)
  }
})

test('an older client can edit a person while another client adds passes without deleting either pass', () => {
  const base = withPasses(world(), pass('known'))
  const { idgatePasses: _omitted, ...older } = base
  older.normals = [{ ...older.normals[0], city: 'Alexandria' }]
  const newer = withPasses(base, ...base.idgatePasses, pass('new'))
  for (const [local, remote] of [[older, newer], [newer, older]]) {
    const result = mergeWorld(base, local, remote)
    assert.deepEqual(result.conflicts, [])
    assert.deepEqual(ids(result.data.idgatePasses), ['known', 'new'])
    assert.deepEqual(ids(result.data.messages), ['message-known', 'message-new'])
    assert.equal(result.data.normals[0].city, 'Alexandria')
  }
})

test('backups preserve pass records, QR payloads, message references and new organization fields', () => {
  const data = { ...withPasses(world(), pass('saved')),
    entities: [{ id: 'organization', marketingServices: true }],
    virtuals: [{ id: 'role', entityClass: 'com-admin' }],
    futureCollection: [{ id: 'future', value: 'Keep unknown fields' }],
    active: { kind: 'normal', normalId: 'person' }, normalId: 'person', _localSyncBaseRev: 9, issueIdGatePass: 'never import actions',
  }
  for (const input of [data, { data }, { state: data }]) {
    const parsed = parseBackup(JSON.parse(JSON.stringify(input)), ['issueIdGatePass'])
    assert.deepEqual(parsed.idgatePasses, data.idgatePasses)
    assert.deepEqual(parsed.messages, data.messages)
    assert.deepEqual(parsed.entities, data.entities)
    assert.deepEqual(parsed.virtuals, data.virtuals)
    assert.deepEqual(parsed.futureCollection, data.futureCollection)
    for (const key of ['active', 'normalId', '_localSyncBaseRev', 'issueIdGatePass']) assert.equal(Object.hasOwn(parsed, key), false)
  }
})

test('a parsed legacy snapshot has no pass opinion and does not clear newly issued remote passes', () => {
  const base = world(), legacy = parseBackup({ state: base }), remote = withPasses(base, pass('remote'))
  assert.equal(Object.hasOwn(legacy, 'idgatePasses'), false)
  const result = mergeWorld(base, legacy, remote)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.data, remote)
})

test('actual conflicting pass edits remain conflicts while independent passes and messages survive', () => {
  const base = withPasses(world(), pass('known'))
  const local = withPasses(base, { ...pass('known'), dateTo: '2027-01-03' }, pass('local'))
  const remote = withPasses(base, { ...pass('known'), dateTo: '2027-01-04' }, pass('remote'))
  const result = mergeWorld(base, local, remote)
  assert.deepEqual(result.conflicts, ['idgatePasses.known.dateTo'])
  assert.deepEqual(ids(result.data.idgatePasses), ['known', 'local', 'remote'])
  assert.deepEqual(ids(result.data.messages), ['message-known', 'message-local', 'message-remote'])
})

test('explicit empty collections retain deletion semantics without removing concurrent new records', () => {
  const base = withPasses(world(), pass('known'))
  const local = withPasses(base)
  const remote = withPasses(base, pass('known'), pass('new'))
  const result = mergeWorld(base, local, remote)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(ids(result.data.idgatePasses), ['new'])
  assert.deepEqual(ids(result.data.messages), ['message-new'])
})
