// Pure fixture checks. No network, browser storage or shared-workspace writes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

async function helpers(enabled = true) {
  const compiled = await build({ entryPoints: ['src/lib/linkAccountData.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', define: { 'import.meta.env.VITE_CONCEPT_19_ENABLED': JSON.stringify(enabled ? 'true' : 'false') } })
  return import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
}
const enabled = await helpers(), off = await helpers(false)
const nodes = ['corporate', 'relation', 'organization', 'geographical'].map(kind => ({ id: kind + '-one', entityId: 'org', kind, level: 1 }))
const role = { id: 'role', entityId: 'org', status: 'active', linkedNormalId: 'one', structure: { corporate: 'legacy-corporate', relation: 'legacy-relation' }, links: [
  { normalId: 'one', status: 'active', structure: { corporate: 'one-corporate' }, vCodes: [{ slot: 1, title: 'Customer ID', value: '000123' }] },
  { normalId: 'two', status: 'active', structure: {} },
  { normalId: 'three', status: 'active' },
  { normalId: 'former', status: 'unlinked', structure: { corporate: 'former-corporate' } },
] }

test('each host reads their own assignment; explicit empty overrides legacy and omitted data falls back', () => {
  assert.deepEqual(enabled.effectiveLinkStructure(role, 'one'), { corporate: 'one-corporate' })
  assert.deepEqual(enabled.effectiveLinkStructure(role, 'two'), {})
  assert.deepEqual(enabled.effectiveLinkStructure(role, 'three'), role.structure)
  assert.deepEqual(enabled.effectiveLinkStructure(role, 'former'), { corporate: 'former-corporate' })
  assert.deepEqual(enabled.effectiveLinkStructure(role, 'unrelated'), {})
  assert.deepEqual(enabled.effectiveLinkStructure(role), { corporate: 'one-corporate' })
})

test('routing enumerates only active hosts and handles legacy roles without migration', () => {
  const before = JSON.stringify(role)
  assert.deepEqual(enabled.activeLinkStructures(role).map(item => item.normalId), ['one', 'two', 'three'])
  assert.deepEqual(enabled.activeLinkStructures({ ...role, status: 'blocked' }), [])
  assert.deepEqual(enabled.activeLinkStructures({ ...role, links: undefined }), [{ normalId: 'one', structure: role.structure }])
  assert.deepEqual(enabled.activeLinkStructures({ ...role, links: [] }), [])
  assert.equal(JSON.stringify(role), before)
})

test('all four node assignments and ten optional text/numeric codes round-trip without numeric coercion', () => {
  const structure = Object.fromEntries(nodes.map(node => [node.kind, node.id]))
  const vCodes = enabled.emptyVirtualCodes().map(code => ({ ...code, title: 'Custom title ' + code.slot, value: code.slot === 1 ? ' 000123 ' : 'Text ' + code.slot }))
  const before = JSON.stringify({ structure, vCodes })
  const clean = enabled.normalizeLinkAccountData('org', nodes, { structure, vCodes })
  assert.deepEqual(clean.structure, structure)
  assert.equal(clean.vCodes.length, 10)
  assert.equal(clean.vCodes[0].value, '000123')
  assert.equal(JSON.stringify({ structure, vCodes }), before)
})

test('unused fields stay optional while custom titles with an empty value remain saved', () => {
  assert.deepEqual(enabled.normalizeLinkAccountData('org', nodes), { structure: {}, vCodes: [] })
  assert.deepEqual(enabled.normalizeLinkAccountData('org', nodes, { vCodes: enabled.emptyVirtualCodes() }), { structure: {}, vCodes: [] })
  assert.deepEqual(enabled.normalizeLinkAccountData('org', nodes, { vCodes: [{ slot: 3, title: 'Reference', value: '' }] }), { structure: {}, vCodes: [{ slot: 3, title: 'Reference', value: '' }] })
})

test('store boundary rejects missing, foreign, wrong-kind/root nodes and malformed code slots', () => {
  for (const structure of [null, { corporate: 'missing' }, { corporate: 'relation-one' }, { unknown: 'corporate-one' }, [], { corporate: false }]) assert.equal(enabled.normalizeLinkAccountData('org', nodes, { structure }), null)
  assert.equal(enabled.normalizeLinkAccountData('other', nodes, { structure: { corporate: 'corporate-one' } }), null)
  assert.equal(enabled.normalizeLinkAccountData('org', [{ ...nodes[0], level: 0 }], { structure: { corporate: 'corporate-one' } }), null)
  for (const vCodes of [null, [{ slot: 0, title: 'x', value: 'x' }], [{ slot: 11, title: 'x', value: 'x' }], [{ slot: 1.5, title: 'x', value: 'x' }], [{ slot: 1, title: 'x', value: 12 }], [{ slot: 1, title: 'x'.repeat(81), value: '' }], [{ slot: 1, title: 'x', value: 'v'.repeat(501) }], [{ slot: 1, title: 'x', value: 'x' }, { slot: 1, title: 'y', value: 'y' }]]) assert.equal(enabled.normalizeLinkAccountData('org', nodes, { vCodes }), null)
})

test('feature-off restores entity assignment and leaves each stored link/code unchanged', () => {
  const before = JSON.stringify(role)
  for (const host of ['one', 'two', 'three', 'former']) assert.deepEqual(off.effectiveLinkStructure(role, host), role.structure)
  assert.deepEqual(off.activeLinkStructures(role).map(item => item.structure), [role.structure, role.structure, role.structure])
  assert.equal(JSON.stringify(role), before)
})
