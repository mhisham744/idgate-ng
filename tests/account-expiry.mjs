// Pure local fixtures only. Never reads credentials or contacts deployed services.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const cache = resolve('node_modules/.cache')
await mkdir(cache, { recursive: true })
const output = await mkdtemp(cache + '/account-expiry-tests-')
await build({ entryPoints: ['src/lib/accountExpiry.ts'], outdir: output, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' })
const { validityExpiresAt, nextAccountExpiryAt, applyAccountExpiry } = await import(pathToFileURL(output + '/accountExpiry.mjs').href)
after(() => rm(output, { recursive: true, force: true }))

const at = Date.parse('2026-12-15T10:00:00Z')
const expired = { open: false, from: '2026-01-01', to: new Date(at).toISOString() }
const future = { open: false, to: '2099-12-31' }
const grant = (id, validity = expired) => ({ delegationId: id, subject: 'Authority ' + id, limitAmount: 200, authorizationsRequired: 2, validity })
const role = patch => ({ id: 'role', entityId: 'org', positionName: 'Manager', duration: { open: true },
  delegationSubjects: ['Legacy authority'], delegationLimits: ['100'], linkedNormalId: 'a', status: 'active',
  links: [{ normalId: 'a', status: 'active', connectedAt: '2026-01-01T00:00:00Z' }], ...patch })
const world = roles => ({ virtuals: roles, messages: [], linkRequests: [], untouched: { marker: true } })

test('date-only validity includes the whole final Egypt day and is independent of device timezone', () => {
  assert.equal(validityExpiresAt({ open: false, to: '2026-12-14' }), Date.parse('2026-12-14T22:00:00Z'))
  const summer = validityExpiresAt({ open: false, to: '2026-07-14' })
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', dateStyle: 'short' })
  assert.notEqual(day.format(summer - 1), day.format(summer))
  // On Egypt's DST transition there may be no midnight at all. The first
  // instant of the next local date must still be the expiry boundary.
  const dst = validityExpiresAt({ open: false, to: '2026-04-23' })
  assert.notEqual(day.format(dst - 1), day.format(dst))
  const original = process.env.TZ
  try {
    for (const zone of ['America/Toronto', 'Asia/Tokyo', 'Pacific/Honolulu']) {
      process.env.TZ = zone
      assert.equal(validityExpiresAt({ open: false, to: '2026-12-14' }), Date.parse('2026-12-14T22:00:00Z'))
    }
  } finally { if (original == null) delete process.env.TZ; else process.env.TZ = original }
})

test('open, missing and invalid dates do not expire; absolute timestamps retain their timezone', () => {
  for (const validity of [undefined, { open: true, to: '2000-01-01' }, { open: false }, { open: false, to: 'garbage' },
    { open: false, to: '2026-02-30' }, { open: false, to: '2026-01-01T10:00' }]) assert.equal(validityExpiresAt(validity), null)
  assert.equal(validityExpiresAt({ open: false, to: '2026-12-15T12:00:00+02:00' }), at)
})

test('expires only one host, preserves the next active host and notifies personal account exactly once', () => {
  const input = world([role({ links: [
    { normalId: 'a', status: 'active', connectedAt: '2026-01-01T00:00:00Z', validity: expired, delegations: [grant('kept', future)] },
    { normalId: 'b', status: 'active', connectedAt: '2026-02-01T00:00:00Z', validity: future },
  ] })])
  input.linkRequests = [{ id: 'pending-a', virtualId: 'role', targetNormalId: 'a', status: 'pending' },
    { id: 'pending-b', virtualId: 'role', targetNormalId: 'b', status: 'pending' }]
  const original = structuredClone(input)
  assert.equal(applyAccountExpiry(input, at - 1).world, input)
  const result = applyAccountExpiry(input, at)
  assert.equal(result.changed, true)
  assert.deepEqual(input, original)
  assert.equal(result.world.untouched, input.untouched)
  const updated = result.world.virtuals[0]
  assert.equal(updated.links[0].status, 'unlinked')
  assert.equal(updated.links[0].disconnectedAt, new Date(at).toISOString())
  assert.equal(updated.links[0].delegations[0].delegationId, 'kept')
  assert.equal(updated.links[1], input.virtuals[0].links[1])
  assert.equal(updated.linkedNormalId, 'b')
  assert.equal(updated.connectedAt, '2026-02-01T00:00:00Z')
  assert.equal(updated.status, 'active')
  assert.deepEqual(result.world.linkRequests.map(request => request.status), ['rejected', 'pending'])
  assert.deepEqual(result.world.messages[0].to, [{ kind: 'normal', normalId: 'a' }])
  assert.equal(result.world.messages[0].system, true)
  assert.equal(applyAccountExpiry(result.world, at + 1000).world, result.world)
  assert.equal(result.nextExpiryAt, validityExpiresAt(future))
})

test('expired per-host grants are removed without restoring legacy grants or affecting another person', () => {
  const input = world([role({ links: [
    { normalId: 'a', status: 'active', delegations: [grant('expired'), grant('kept', future)] },
    { normalId: 'b', status: 'active', delegations: [grant('expired', future)] },
  ] })])
  const result = applyAccountExpiry(input, at)
  assert.deepEqual(result.world.virtuals[0].links[0].delegations.map(item => item.delegationId), ['kept'])
  assert.equal(result.world.virtuals[0].links[1], input.virtuals[0].links[1])
  assert.deepEqual(result.world.virtuals[0].delegationSubjects, ['Legacy authority'])
  assert.equal(result.world.virtuals[0].status, 'active')
  assert.deepEqual(result.world.messages[0].to, [{ kind: 'virtual', virtualId: 'role', hostNormalId: 'a' }])
  assert.deepEqual(result.world.messages[0].from, { kind: 'normal', normalId: 'a' })
  assert.deepEqual(result.world.virtuals[0].links[0].expiredDelegations, [{ grant: grant('expired'), expiredAt: new Date(at).toISOString() }])
  const legacy = world([role({ links: [{ normalId: 'a', status: 'active', delegation: grant('legacy-single') }] })])
  const converted = applyAccountExpiry(legacy, at).world.virtuals[0].links[0]
  assert.deepEqual(converted.delegations, [])
  assert.equal(converted.delegation, undefined)
  assert.deepEqual(legacy.virtuals[0].links[0].delegation, grant('legacy-single'))
})

test('legacy role duration unlinks the host; entity blocking and disconnected history remain intact', () => {
  const input = world([role({ links: undefined, duration: expired }), role({ id: 'blocked', status: 'blocked', duration: expired,
    links: [{ normalId: 'a', status: 'blocked' }, { normalId: 'old', status: 'unlinked', disconnectedAt: '2001-01-01', delegation: grant('historical') }] })])
  const result = applyAccountExpiry(input, at)
  assert.equal(result.world.virtuals[0].status, 'unlinked')
  assert.equal(result.world.virtuals[0].linkedNormalId, null)
  assert.equal(result.world.virtuals[0].links[0].status, 'unlinked')
  assert.equal(result.world.virtuals[1].status, 'blocked')
  assert.equal(result.world.virtuals[1].linkedNormalId, null)
  assert.equal(result.world.virtuals[1].links[1], input.virtuals[1].links[1])
  assert.equal(result.world.messages.length, 2)
  assert.equal(result.nextExpiryAt, null)
})

test('concurrent devices create identical transitions and existing deterministic notices are not duplicated', () => {
  const input = world([role({ links: [{ normalId: 'a', status: 'active', validity: expired, delegations: [grant('expired')] }] })])
  const first = applyAccountExpiry(input, at).world
  const later = applyAccountExpiry(structuredClone(input), at + 100_000).world
  assert.deepEqual(first, later)
  assert.equal(new Set(first.messages.map(message => message.id)).size, 2)
  const merged = { ...input, messages: first.messages }
  assert.deepEqual(applyAccountExpiry(merged, at + 200_000).world.messages, first.messages)
  assert.equal(nextAccountExpiryAt(first), null)
})

test('existing authority-share recipients receive one deterministic notice and preserve original history', () => {
  const input = world([role({ links: [{ normalId: 'a', status: 'active', delegations: [grant('expired'), grant('kept', future)] }] })])
  const share = { id: 'share', sourceVirtualId: 'role', sourceNormalId: 'a', sourceKey: 'link:expired', sourceDelegationId: 'expired', sourceSubject: 'Authority expired',
    from: { kind: 'virtual', virtualId: 'role', hostNormalId: 'a' }, to: { kind: 'normal', normalId: 'recipient' }, status: 'active', sourceFingerprint: 'old',
    history: [{ at: '2026-01-01', reason: 'Original' }], snapshot: { subject: 'Authority expired', organization: 'Org', accountAddress: 'a@org' } }
  input.delegationShares = [share, { ...share, id: 'duplicate-share' }, { ...share, id: 'unaffected', sourceKey: 'link:kept', sourceDelegationId: 'kept' }]
  const result = applyAccountExpiry(input, at)
  assert.equal(result.world.delegationShares[0].status, 'unavailable')
  assert.equal(result.world.delegationShares[0].sourceFingerprint, 'null')
  assert.equal(result.world.delegationShares[0].history.length, 2)
  assert.equal(result.world.delegationShares[0].history[0], share.history[0])
  assert.equal(result.world.delegationShares[2], input.delegationShares[2])
  assert.equal(result.world.messages.filter(message => message.to[0].normalId === 'recipient').length, 1)
  assert.equal(applyAccountExpiry(result.world, at + 100).changed, false)
})

test('requirement 19 removes generated Arabic translations and rollback retains bilingual formatting without rewriting history', () => {
  const input = world([role({ links: [{ normalId: 'a', status: 'active', validity: expired, delegations: [grant('expired')] }] })])
  input.messages = [{ id: 'history', subject: 'Old notice / سابق', body: 'Untouched / محفوظ' }]
  const enabled = applyAccountExpiry(input, at).world
  const disabled = applyAccountExpiry(input, at, { englishOnly: false }).world
  assert.equal(enabled.messages[0], input.messages[0])
  assert.deepEqual(enabled.virtuals, disabled.virtuals)
  assert.deepEqual(enabled.messages.map(message => message.id), disabled.messages.map(message => message.id))
  for (const message of enabled.messages.slice(1)) assert.doesNotMatch(message.subject + message.body, /[\u0600-\u06ff]/)
  for (const message of disabled.messages.slice(1)) assert.match(message.subject + message.body, /[\u0600-\u06ff]/)
})
