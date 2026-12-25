import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const bundle = await build({ entryPoints: ['src/lib/organizationAreas.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { canUseOrganizationArea: canUse } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const area = (id, owner = 'me') => ({ id, name: id, createdByNormalId: owner })
const org = (id, communicationAreaId, adminNormalId, status = 'active') => ({ id, communicationAreaId, adminNormalId, status })
const context = { normalId: 'me', active: { kind: 'normal', normalId: 'me' }, communicationAreas: [area('owned'), area('foreign'), area('fresh'), area('others-fresh', 'other'), area('draft-area')],
  entities: [org('own-org', 'owned', 'me'), org('other-org', 'foreign', 'other'), org('my-draft', 'draft-area', 'me', 'draft')] }

test('personal organization administrators may reuse only their own active organization areas', () => {
  assert.equal(canUse(context, 'owned'), true)
  assert.equal(canUse(context, 'foreign'), false, 'creating the area no longer grants reuse after handover')
  assert.equal(canUse({ ...context, entities: [org('unrelated', 'foreign', 'other'), org('my-org', 'owned', 'me')] }, 'foreign'), false)
  assert.equal(canUse({ ...context, entities: [{ ...org('director', 'foreign', 'other'), managingDirectorNormalId: 'me' }] }, 'foreign'), true)
  assert.equal(canUse({ ...context, entities: [org('blocked', 'owned', 'me', 'blocked')] }, 'owned'), false)
})

test('an unused area permits its creator to bootstrap the first organization only', () => {
  assert.equal(canUse(context, 'fresh'), true)
  assert.equal(canUse(context, 'others-fresh'), false)
  assert.equal(canUse({ ...context, entities: [...context.entities, org('new-draft', 'fresh', 'me', 'draft')] }, 'fresh'), false)
})

test('existing authorized drafts retain their selected area without authorizing a new organization', () => {
  assert.equal(canUse(context, 'draft-area'), false)
  assert.equal(canUse(context, 'draft-area', 'my-draft'), true)
  const legacy = { ...context, entities: [...context.entities, org('legacy', 'foreign', 'me', 'draft')] }
  assert.equal(canUse(legacy, 'foreign', 'legacy'), true)
  assert.equal(canUse(legacy, 'foreign'), false)
  assert.equal(canUse(legacy, 'foreign', 'my-draft'), false)
})

test('signed-out, virtual, mismatched-person and missing-area requests fail without mutation', () => {
  const before = JSON.stringify(context)
  for (const patch of [{ normalId: null }, { active: null }, { active: { kind: 'normal', normalId: 'other' } }, { active: { kind: 'virtual', virtualId: 'admin' } }]) assert.equal(canUse({ ...context, ...patch }, 'owned'), false)
  for (const id of [undefined, '', 'missing']) assert.equal(canUse(context, id), false)
  assert.equal(JSON.stringify(context), before)
})
