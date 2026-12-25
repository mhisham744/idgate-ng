// Pure fixtures: no browser, network or live workspace.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const compiled = await build({ entryPoints: ['src/store/storedNotes.ts'], bundle: true, write: false, format: 'esm', platform: 'node', tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}' }, logLevel: 'silent' })
const { createStoredNoteActions } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const disabled = await build({ entryPoints: ['src/store/storedNotes.ts'], bundle: true, write: false, format: 'esm', platform: 'node', tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{"VITE_CONCEPT_19_ENABLED":"false"}' }, logLevel: 'silent' })
const disabledActions = (await import('data:text/javascript;base64,' + Buffer.from(disabled.outputFiles[0].text).toString('base64'))).createStoredNoteActions
const ref = normalId => ({ kind: 'normal', normalId })
const file = { id: 'a'.repeat(48), url: '/api/note-files?id=' + 'a'.repeat(48), name: 'details.txt', type: 'text/plain', size: 12, kind: 'file' }
const world = () => ({ normalId: 'owner', active: ref('owner'), normals: [{ id: 'owner', fullName: 'Owner' }, { id: 'contact', fullName: 'Contact Name', firstName: 'Contact', surname: 'Name', internalCode: 'CONTACT001' }, { id: 'outside', fullName: 'Outside' }], entities: [{ id: 'org', status: 'active' }], virtuals: [{ id: 'role', entityId: 'org', status: 'active', linkedNormalId: 'owner', duration: { open: true }, links: [{ normalId: 'owner', status: 'active' }, { normalId: 'outside', status: 'active' }] }], contactRequests: [{ id: 'contact', status: 'accepted', from: ref('owner'), to: ref('contact') }] })
const setup = () => { let state = world(), fail = false; const actions = createStoredNoteActions(patch => { state = { ...state, ...patch }; if (fail) throw Error('storage-full') }, () => state); return { actions, get: () => state, patch: patch => { state = { ...state, ...patch } }, fail: value => { fail = value } } }
const input = () => ({ account: ref('contact'), subject: '  Meeting notes  ', note: 'Invoice 12345\nBudget 42.50', attachments: [file] })

test('new note stores durable metadata, owner snapshot and text/numbers; editing keeps identity', () => {
  const s = setup(), id = s.actions.saveStoredNote(input()), first = s.get().storedNotes[0]
  assert.equal(first.subject, 'Meeting notes'); assert.equal(first.note, input().note)
  assert.equal(first.ownerNormalId, 'owner'); assert.deepEqual(first.owner, ref('owner'))
  assert.equal(first.accountName, 'Contact Name'); assert.equal(first.accountAddress, 'CONTACT001')
  assert.deepEqual(first.attachments, [file]); assert.equal(first.id, id)
  s.actions.saveStoredNote({ ...input(), id, subject: 'Updated', attachments: [{ ...file, injectedBlob: 'not copied' }] })
  assert.equal(s.get().storedNotes.length, 1); assert.equal(s.get().storedNotes[0].createdAt, first.createdAt)
  assert.equal(s.get().storedNotes[0].subject, 'Updated'); assert.deepEqual(s.get().storedNotes[0].attachments, [file])
})

test('new/changed selections revalidate Directory but old notes remain editable after contact removal', () => {
  const s = setup(); assert.throws(() => s.actions.saveStoredNote({ ...input(), account: ref('outside') }), /note-account-unavailable/)
  const id = s.actions.saveStoredNote(input()); s.patch({ contactRequests: [] })
  assert.throws(() => s.actions.saveStoredNote(input()), /note-account-unavailable/)
  s.actions.saveStoredNote({ ...input(), id, note: 'History retained' })
  assert.equal(s.get().storedNotes[0].note, 'History retained')
  assert.throws(() => s.actions.saveStoredNote({ ...input(), id, account: ref('outside') }), /note-account-unavailable/)
})

test('wrong signed-in person, identity, shared-role host and inactive link cannot change another notebook', () => {
  const s = setup(), id = s.actions.saveStoredNote(input())
  for (const patch of [{ normalId: 'outside', active: ref('outside') }, { normalId: 'owner', active: ref('outside') }, { normalId: 'owner', active: { kind: 'virtual', virtualId: 'role' } }]) {
    s.patch(patch); assert.throws(() => s.actions.saveStoredNote({ ...input(), id }), /not-authorized/); assert.throws(() => s.actions.deleteStoredNote(id), /not-authorized/)
  }
  s.patch({ normalId: 'owner', active: { kind: 'virtual', virtualId: 'role' }, contactRequests: [{ id: 'role-contact', status: 'accepted', from: { kind: 'virtual', virtualId: 'role' }, to: ref('contact') }] })
  const roleId = s.actions.saveStoredNote(input())
  s.patch({ normalId: 'outside' }); assert.throws(() => s.actions.deleteStoredNote(roleId), /not-authorized/)
  s.patch({ normalId: 'owner', virtuals: s.get().virtuals.map(v => ({ ...v, links: v.links.map(link => ({ ...link, status: 'blocked' })) })) })
  assert.throws(() => s.actions.saveStoredNote(input()), /not-authorized/)
})

test('invalid text/file metadata is rejected and an attachment-only note is valid', () => {
  const s = setup()
  for (const patch of [{ subject: '' }, { subject: 'x'.repeat(241) }, { note: '', attachments: [] }, { note: 'x'.repeat(20001) }, { attachments: [file, file] }, { attachments: [{ ...file, url: 'javascript:alert(1)' }] }, { attachments: [{ ...file, type: 'text/html' }] }, { attachments: [{ ...file, size: 3145729 }] }, { attachments: [{ ...file, name: '../escape.txt' }] }]) assert.throws(() => s.actions.saveStoredNote({ ...input(), ...patch }), /invalid-stored-note/)
  s.actions.saveStoredNote({ ...input(), note: '' }); assert.equal(s.get().storedNotes.length, 1)
})

test('failed create/edit/delete restore prior memory and allow one retry', () => {
  const s = setup(); s.fail(true)
  assert.throws(() => s.actions.saveStoredNote(input()), /storage-full/); assert.equal(s.get().storedNotes, undefined)
  s.fail(false); const id = s.actions.saveStoredNote(input()), before = structuredClone(s.get().storedNotes)
  s.fail(true)
  assert.throws(() => s.actions.saveStoredNote({ ...input(), id, note: 'Should not persist' }), /storage-full/); assert.deepEqual(s.get().storedNotes, before)
  assert.throws(() => s.actions.deleteStoredNote(id), /storage-full/); assert.deepEqual(s.get().storedNotes, before)
  s.fail(false); s.actions.deleteStoredNote(id); assert.deepEqual(s.get().storedNotes, [])
})

test('feature-off denies writes while preserving existing records and attachment metadata', () => {
  const s = setup(), id = s.actions.saveStoredNote(input()), before = structuredClone(s.get())
  const actions = disabledActions(() => { throw new Error('must not mutate') }, () => s.get())
  assert.throws(() => actions.saveStoredNote(input()), /note-store-not-authorized/)
  assert.throws(() => actions.saveStoredNote({ ...input(), id }), /note-store-not-authorized/)
  assert.throws(() => actions.deleteStoredNote(id), /note-store-not-authorized/)
  assert.deepEqual(s.get(), before)
})
