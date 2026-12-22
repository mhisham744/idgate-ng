// Isolated identity fixtures: no network, persistence, or shared workspace data.
import test from 'node:test'
import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import { build } from 'esbuild'

const compiled = await build({ entryPoints: ['src/lib/internalCodes.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { isCommunicationAreaCode, communicationAreaCode, communicationAreaCodes, createCommunicationAreaCode } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const area = (id, internalCode) => ({ id, name: 'Area ' + id, ...(internalCode ? { internalCode } : {}) })
const entropy = () => webcrypto.getRandomValues(new Uint8Array(12))
const bytes = value => () => new Uint8Array(12).fill(value)
const sorted = map => [...map].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)

test('new area codes are exactly 12 mixed uppercase letters and digits, unique among persisted and legacy areas', () => {
  const areas = Array.from({ length: 700 }, (_, i) => area('legacy-' + i))
  const seen = new Set(communicationAreaCodes(areas).values())
  assert.equal(seen.size, areas.length)
  for (let i = 0; i < 512; i++) {
    const code = createCommunicationAreaCode(areas, entropy)
    assert.match(code, /^[A-Z0-9]{12}$/)
    assert.match(code, /[A-Z]/)
    assert.match(code, /[0-9]/)
    assert.equal(seen.has(code), false)
    seen.add(code)
    areas.push(area('created-' + i, code))
  }
})

test('legacy fallbacks are stable across reload, input order, Unicode IDs and changes to descriptions', () => {
  const legacy = ['id-z', 'id-A', 'id-a', 'é', 'منطقة', 'area:1', 'area:10'].map(id => area(id))
  const initial = communicationAreaCodes(legacy)
  for (const code of initial.values()) assert.equal(isCommunicationAreaCode(code), true)
  assert.deepEqual(sorted(communicationAreaCodes(JSON.parse(JSON.stringify(legacy)))), sorted(initial))
  assert.deepEqual(sorted(communicationAreaCodes([...legacy].reverse().map(item => ({ ...item, name: 'Updated description' })))), sorted(initial))
  for (const item of legacy) assert.equal(communicationAreaCode(item, legacy), initial.get(item.id))
})

test('stored valid codes survive reload and take priority over a colliding legacy fallback', () => {
  const legacy = area('legacy-area')
  const original = communicationAreaCode(legacy)
  const saved = area('saved-area', original)
  const resolved = communicationAreaCodes([legacy, saved])
  assert.equal(resolved.get(saved.id), original)
  assert.notEqual(resolved.get(legacy.id), original)
  assert.equal(isCommunicationAreaCode(resolved.get(legacy.id)), true)
  assert.deepEqual(sorted(resolved), sorted(communicationAreaCodes([saved, legacy])))
  assert.equal(communicationAreaCode(saved, [legacy, saved]), original)
})

test('new area generation retries saved-code collisions and never quietly reuses a code', () => {
  const existing = area('saved', 'AAAAAAAAAAA0')
  let calls = 0
  const next = createCommunicationAreaCode([existing], () => new Uint8Array(12).fill(calls++ === 0 ? 0 : 1))
  assert.equal(calls, 2)
  assert.equal(next, 'BBBBBBBBBBB1')
  assert.throws(() => createCommunicationAreaCode([existing], bytes(0)), /communication-area-code-exhausted/)
  assert.throws(() => createCommunicationAreaCode([], () => new Uint8Array(11)), /communication-area-code-entropy/)
})

test('codes reject malformed or single-alphabet values and replace invalid legacy fields only in the read result', () => {
  for (const value of [null, undefined, 123456789012, '', 'ABCDEFGHIJKL', '012345678901', 'abcdef123456', 'ABCDEF12345', 'ABCDE-123456']) assert.equal(isCommunicationAreaCode(value), false)
  assert.equal(isCommunicationAreaCode('ABCDEF123456'), true)
  const invalid = Object.freeze(area('legacy-invalid', 'old-code'))
  assert.equal(isCommunicationAreaCode(communicationAreaCode(invalid)), true)
  assert.equal(invalid.internalCode, 'old-code')
})

test('code resolution and creation do not mutate records, ordering or historical address metadata', () => {
  const records = Object.freeze([
    Object.freeze({ ...area('z-last'), communicationCode: 'HISTORICAL123', entityCode: 'OLDORG12345' }),
    Object.freeze(area('a-first', 'ABCDEF123456')),
  ])
  const original = JSON.stringify(records)
  communicationAreaCodes(records)
  communicationAreaCode(records[0], records)
  createCommunicationAreaCode(records, entropy)
  assert.equal(JSON.stringify(records), original)
})
