import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const built = await build({ entryPoints: ['src/lib/syncMerge.ts'], bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' })
const { mergeWorld, parseBackup } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))
const note = id => ({ id, ownerNormalId: 'person', owner: { kind: 'normal', normalId: 'person' }, subject: id, note: '00123', attachments: [{ id: 'file', url: '/api/note-files?id=file', name: 'note.txt' }] })
const base = { normals: [], virtuals: [], entities: [] }
test('older snapshots cannot erase saved notes; first independent notes merge', () => {
  const first = mergeWorld(base, { ...base, storedNotes: [note('a')] }, { ...base, storedNotes: [note('b')] })
  assert.deepEqual(first.conflicts, [])
  assert.deepEqual(new Set(first.data.storedNotes.map(n => n.id)), new Set(['a', 'b']))
  const known = { ...base, storedNotes: [note('a')] }
  const old = mergeWorld(known, known, { ...base, posts: [{ id: 'unrelated' }] })
  assert.deepEqual(old.conflicts, [])
  assert.deepEqual(old.data.storedNotes, known.storedNotes)
})
test('intentional deletion remains a deletion while concurrent notes and host data survive', () => {
  const known = { ...base, storedNotes: [note('a')] }
  const result = mergeWorld(known, { ...known, storedNotes: [] }, { ...known, storedNotes: [...known.storedNotes, note('b')] })
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.data.storedNotes, [note('b')])
  const virtuals = [{ id: 'v', structure: { corporate: 'legacy' }, links: [{ normalId: 'person', status: 'active', structure: { corporate: 'linked' }, vCodes: [{ slot: 1, title: 'Supplier number', value: '00123' }] }] }]
  assert.deepEqual(parseBackup({ data: { ...known, virtuals } }), { ...known, virtuals })
})
test('concurrent conflicting note edits require review instead of discarding either silently', () => {
  const known = { ...base, storedNotes: [note('a')] }
  const result = mergeWorld(known, { ...known, storedNotes: [{ ...note('a'), note: 'local edit' }] }, { ...known, storedNotes: [{ ...note('a'), note: 'remote edit' }] })
  assert.deepEqual(result.conflicts, ['storedNotes.a.note'])
})
