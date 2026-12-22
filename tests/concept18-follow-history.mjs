// Isolated interval fixtures: no browser, network, or shared workspace writes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const compiled = await build({ entryPoints: ['src/lib/followHistory.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { followsPost, closeFollowWindows } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))
const iso = second => new Date(Date.UTC(2026, 11, 14, 12, 0, second)).toISOString()
const relation = (id = 'follow-1', followerNormalId = 'reader', followeeNormalId = 'author', start = 10) => ({ id, followerNormalId, followeeNormalId, createdAt: iso(start) })
const post = (at, normalId = 'author') => ({ author: { kind: 'normal', normalId }, createdAt: typeof at === 'number' ? iso(at) : at })
const keys = new Set(['n:reader'])

test('follow is prospective, inclusive at the start, without historical backfill', () => {
  const active = [relation()]
  assert.equal(followsPost(post(9), keys, active), false)
  assert.equal(followsPost(post(10), keys, active), true)
  assert.equal(followsPost(post(11), keys, active), true)
  assert.equal(followsPost(post(11, 'another-author'), keys, active), false)
  assert.equal(followsPost(post(11), new Set(['n:other-reader']), active), false)
  assert.equal(followsPost({ ...post(11), author: { kind: 'virtual', virtualId: 'author' } }, keys, active), false)
})

test('unfollow retains posts from completed periods and excludes its exact end', () => {
  const closed = closeFollowWindows([relation()], undefined, 'reader', 'author', Date.parse(iso(20)))
  assert.equal(closed.follows.length, 0)
  assert.deepEqual(closed.followHistory, [{ ...relation(), endedAt: iso(20) }])
  assert.equal(followsPost(post(9), keys, closed.follows, closed.followHistory), false)
  assert.equal(followsPost(post(10), keys, closed.follows, closed.followHistory), true)
  assert.equal(followsPost(post(19), keys, closed.follows, closed.followHistory), true)
  assert.equal(followsPost(post(20), keys, closed.follows, closed.followHistory), false)
  assert.equal(followsPost(post(21), keys, closed.follows, closed.followHistory), false)
})

test('refollow preserves earlier delivery without backfilling an unfollowed gap', () => {
  const first = closeFollowWindows([relation()], undefined, 'reader', 'author', Date.parse(iso(20)))
  const active = [relation('follow-2', 'reader', 'author', 30)]
  for (const second of [0, 9, 20, 21, 29]) assert.equal(followsPost(post(second), keys, active, first.followHistory), false)
  for (const second of [10, 19, 30, 31]) assert.equal(followsPost(post(second), keys, active, first.followHistory), true)
  const second = closeFollowWindows(active, first.followHistory, 'reader', 'author', Date.parse(iso(40)))
  assert.equal(second.followHistory.length, 2)
  for (const timestamp of [10, 19, 30, 39]) assert.equal(followsPost(post(timestamp), keys, [], second.followHistory), true)
  for (const timestamp of [20, 29, 40, 45]) assert.equal(followsPost(post(timestamp), keys, [], second.followHistory), false)
})

test('closure is isolated, stable by relation ID, idempotent and does not mutate source data', () => {
  const relations = Object.freeze([Object.freeze(relation()), Object.freeze(relation('other', 'someone-else')), Object.freeze(relation('other-author', 'reader', 'other-author'))])
  const history = Object.freeze([Object.freeze({ ...relation('earlier', 'reader', 'author', 0), endedAt: iso(5) })])
  const before = JSON.stringify({ relations, history })
  const closed = closeFollowWindows(relations, history, 'reader', 'author', Date.parse(iso(20)))
  assert.deepEqual(closed.follows.map(item => item.id), ['other', 'other-author'])
  assert.deepEqual(closed.followHistory.map(item => item.id), ['earlier', 'follow-1'])
  assert.equal(JSON.stringify({ relations, history }), before)
  assert.equal(closeFollowWindows(closed.follows, closed.followHistory, 'reader', 'author'), null)
  assert.equal(closeFollowWindows([], undefined, 'reader', 'author'), null)
  const repeated = closeFollowWindows(relations, closed.followHistory, 'reader', 'author', Date.parse(iso(25)))
  assert.deepEqual(repeated.followHistory, closed.followHistory)
})

test('invalid timestamps never grant feed access or fabricate periods', () => {
  const badStart = { ...relation(), createdAt: 'invalid' }
  const badEnd = { ...relation(), endedAt: 'invalid' }
  assert.equal(followsPost(post('invalid'), keys, [relation()]), false)
  assert.equal(followsPost(post(11), keys, [badStart]), false)
  assert.equal(followsPost(post(11), keys, [], [badEnd]), false)
  assert.equal(followsPost(post(11), keys, [], [{ ...relation(), endedAt: iso(5) }]), false)
  assert.equal(closeFollowWindows([relation()], undefined, 'reader', 'author', NaN), null)
  const reverseClock = closeFollowWindows([relation()], undefined, 'reader', 'author', Date.parse(iso(5)))
  assert.equal(reverseClock.followHistory[0].endedAt, iso(10))
  assert.equal(followsPost(post(10), keys, [], reverseClock.followHistory), false)
})

test('older data without follow history still works and never fabricates unknown unfollows', () => {
  assert.equal(followsPost(post(12), keys, [relation()], undefined), true)
  assert.equal(followsPost(post(12), keys, [], undefined), false)
  assert.equal(closeFollowWindows([], undefined, 'reader', 'author'), null)
  const restored = JSON.parse(JSON.stringify(closeFollowWindows([relation()], undefined, 'reader', 'author', Date.parse(iso(20)))))
  assert.equal(followsPost(post(12), keys, restored.follows, restored.followHistory), true)
})
