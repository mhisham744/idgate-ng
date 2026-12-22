// In-memory mixed-version snapshots; no network or database writes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const compiled = await build({ entryPoints: ['src/lib/syncMerge.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { mergeWorld, parseBackup } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const window = id => ({ id, followerNormalId: 'follower', followeeNormalId: id, createdAt: '2026-01-01T00:00:00Z', endedAt: '2026-01-02T00:00:00Z' })
const base = { normals: [{ id: 'follower', city: 'Cairo' }], virtuals: [], entities: [], follows: [] }

test('first independent unfollows merge their history against an older snapshot', () => {
  const merged = mergeWorld(base, { ...base, followHistory: [window('a')] }, { ...base, followHistory: [window('b')] })
  assert.deepEqual(merged.conflicts, [])
  assert.deepEqual(merged.data.followHistory.map(x => x.id).sort(), ['a', 'b'])
  assert.equal(Object.hasOwn(base, 'followHistory'), false)
})

test('omission by an older device cannot erase completed follow windows', () => {
  const before = { ...base, followHistory: [window('a')] }
  for (const [local, remote] of [[before, base], [base, before], [base, base]]) {
    const merged = mergeWorld(before, local, remote)
    assert.deepEqual(merged.conflicts, [])
    assert.deepEqual(merged.data.followHistory, before.followHistory)
  }
  const merged = mergeWorld(before, { ...base, normals: [{ id: 'follower', city: 'Alexandria' }] }, { ...before, followHistory: [...before.followHistory, window('b')] })
  assert.deepEqual(merged.conflicts, [])
  assert.equal(merged.data.normals[0].city, 'Alexandria')
  assert.equal(merged.data.followHistory.length, 2)
})

test('rollback snapshots and backups retain shared BCC messages and follow history', () => {
  const data = { ...base, followHistory: [window('a')], messages: [{ id: 'm', to: [], bcc: [{ kind: 'normal', normalId: 'one' }, { kind: 'normal', normalId: 'two' }] }] }
  for (const envelope of [data, { state: data }, { data }]) assert.deepEqual(parseBackup(envelope), data)
  assert.equal(Object.hasOwn(parseBackup(base), 'followHistory'), false)
})

test('explicit reset removes known history but retains concurrent new windows', () => {
  const before = { ...base, followHistory: [window('a')] }
  const merged = mergeWorld(before, { ...before, followHistory: [] }, { ...before, followHistory: [window('a'), window('b')] })
  assert.deepEqual(merged.conflicts, [])
  assert.deepEqual(merged.data.followHistory, [window('b')])
})
