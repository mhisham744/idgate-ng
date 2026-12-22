import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { applyAccountExpiry } from '../src/lib/accountExpiry'

const clientTime = Date.parse('2030-01-01T00:00:00Z')
const deadline = clientTime + 60 * 60 * 1000

/** Local HTTP provides real bodyless 304 responses, including Safari/WebKit. */
async function fixture(page: Page) {
  let available = false, world: any = null, rev = 1, serverTime = clientTime
  let heldWrite: Promise<void> | undefined
  const writes: any[] = [], reads: { since: string | null; status: number }[] = [], acknowledgments: any[] = []
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'content-type,accept')
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    res.setHeader('Cache-Control', 'no-store')
    const reply = (status: number, body?: unknown) => { res.statusCode = status; if (body !== undefined) res.setHeader('Content-Type', 'application/json'); res.end(body === undefined ? undefined : JSON.stringify(body)) }
    if (req.method === 'OPTIONS') return reply(204)
    if (!available) return reply(404, {})
    if (req.method === 'GET') {
      const since = new URL(req.url!, 'http://localhost').searchParams.get('since')
      reads.push({ since, status: since === String(rev) ? 304 : 200 })
      return since === String(rev) ? reply(304) : reply(200, { rev, data: world })
    }
    const parts: Buffer[] = []; for await (const chunk of req) parts.push(Buffer.from(chunk))
    const payload = JSON.parse(Buffer.concat(parts).toString())
    writes.push(payload)
    const wait = heldWrite; heldWrite = undefined
    if (wait) await wait
    if (payload.baseRev !== rev) return reply(409, { error: 'revision-conflict' })
    const committed = applyAccountExpiry(payload.data, serverTime)
    world = committed.world
    const result = { rev: ++rev, ...(committed.changed ? { data: world } : {}) }
    acknowledgments.push(result)
    return reply(200, result)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  page.on('close', () => { server.closeAllConnections(); server.close() })
  await page.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/presence' ? { now: Date.now(), people: {} } : { items: [] } }))
  await page.route('**/api/state**', route => route.continue({ url: 'http://127.0.0.1:' + (server.address() as AddressInfo).port + new URL(route.request().url()).pathname + new URL(route.request().url()).search }))
  const attach = () => page.evaluate(async () => {
    const resource = (path: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(path)).at(-1) ?? path
    const sync = await import(resource('/src/lib/sync.ts'))
    const cache = await import(resource('/src/lib/syncCache.ts'))
    const { useStore } = await import(resource('/src/store/index.ts'))
    ;(window as any).committed17 = { store: useStore, sync, cache }
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attach()
  await page.evaluate(end => {
    const { store } = (window as any).committed17
    store.getState().signIn('n_hossam')
    const state = store.getState(), template = state.virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
    const validity = { open: false, to: new Date(end).toISOString() }
    const role = { ...template, id: 'sync-expiring-role', entityClass: 'com-admin', profileIds: ['sync-expiry-profile'], duration: { open: true }, linkedNormalId: 'n_hossam', status: 'active',
      links: [{ normalId: 'n_hossam', status: 'active', connectedAt: '2029-01-01T00:00:00Z', validity, delegations: [{ delegationId: 'sync-expiring-grant', subject: 'Sync authority', validity }] }] }
    store.setState({ virtuals: [role], messages: [], notifications: [], linkRequests: [], delegationShares: [], active: { kind: 'virtual', virtualId: role.id },
      profiles: [{ id: 'sync-expiry-profile', entityId: role.entityId, name: 'Sync expiry profile', permissions: { 'tool.announcement': { create: true, change: true, display: true, delete: true } } }] })
  }, deadline)
  await expect(page.getByRole('navigation', { name: 'Main navigation', exact: true })).toBeVisible()
  // Date is intentionally one hour behind the authority deadline on the server;
  // local sweep timers cannot manufacture the transition being tested.
  await page.clock.setFixedTime(new Date(clientTime))
  world = await page.evaluate(() => (window as any).committed17.sync.sharedSnapshot())
  const phase = () => page.evaluate(() => (window as any).committed17.sync.useSyncStatus.getState().phase)
  const city = (value: string, index = 0) => page.evaluate(({ value, index }) => {
    const { store } = (window as any).committed17
    store.setState({ normals: store.getState().normals.map((person: any, i: number) => i === index ? { ...person, city: value } : person) })
  }, { value, index })
  return { writes, reads, acknowledgments, phase, city,
    get world() { return world }, set world(value: any) { world = value }, get rev() { return rev }, set rev(value: number) { rev = value },
    expireAtServer: () => { serverTime = deadline + 1 }, hold: (wait: Promise<void>) => { heldWrite = wait },
    start: async () => { available = true; await page.evaluate(() => { (window as any).committed17.sync.startSync() }) },
    retry: () => page.evaluate(() => (window as any).committed17.sync.retrySync()),
    reload: async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await attach() },
  }
}

async function assertRevoked(page: Page, api: Awaited<ReturnType<typeof fixture>>) {
  const state = await page.evaluate(async () => {
    const { store, cache } = (window as any).committed17
    const role = store.getState().virtual('sync-expiring-role')
    const baseline = await cache.loadSyncBaseline()
    return { role, messages: store.getState().messages, active: store.getState().active, baseline }
  })
  expect(state.role.status).toBe('unlinked')
  expect(state.role.linkedNormalId).toBeNull()
  expect(state.role.links[0].status).toBe('unlinked')
  expect(state.role.links[0].delegations).toEqual([])
  expect(state.role.links[0].expiredDelegations).toHaveLength(1)
  expect(state.messages).toHaveLength(2)
  expect(state.active).toEqual({ kind: 'normal', normalId: 'n_hossam' })
  expect(state.baseline?.rev).toBe(api.rev)
  expect(state.baseline?.data).toEqual(JSON.parse(JSON.stringify(api.world)))
  expect(new Set(state.messages.map((message: any) => message.id)).size).toBe(2)
}

test('transformed PUT applies revoked authority and exact baseline while retaining newer in-flight edits', async ({ page }) => {
  const api = await fixture(page)
  await api.start(); await expect.poll(api.phase).toBe('synced')
  let release!: () => void
  api.hold(new Promise<void>(resolve => { release = resolve }))
  await api.city('Saved in outgoing request')
  await api.retry()
  await expect.poll(() => api.writes.length).toBe(1)
  await api.city('Newer independent edit during save')
  api.expireAtServer()
  release()
  await expect.poll(() => api.world.normals[0].city).toBe('Newer independent edit during save')
  await expect.poll(api.phase).toBe('synced')
  expect(api.acknowledgments[0].data.virtuals[0].status).toBe('unlinked')
  expect(api.acknowledgments[0].data.normals[0].city).toBe('Saved in outgoing request')
  expect(api.acknowledgments.at(-1)).toEqual({ rev: api.rev })
  expect(api.writes.slice(1).every(write => write.data.virtuals[0].status === 'unlinked' && write.data.messages.length === 2)).toBe(true)
  await assertRevoked(page, api)
  const priorWrites = api.writes.length, priorReads = api.reads.length
  await api.retry()
  await expect.poll(() => api.reads.length).toBeGreaterThan(priorReads)
  expect(api.reads.at(-1)).toEqual({ since: String(api.rev), status: 304 })
  await expect.poll(api.phase).toBe('synced')
  expect(api.writes).toHaveLength(priorWrites)
  await assertRevoked(page, api)
  const readsBeforeReload = api.reads.length
  await api.reload()
  await expect.poll(() => api.reads.length).toBeGreaterThan(readsBeforeReload)
  await assertRevoked(page, api)
})

test('restoration applies the transformed committed backup and retains edits made during restoration', async ({ page }) => {
  const api = await fixture(page)
  const backup = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 1 ? { ...person, city: 'Imported backup city' } : person) }
  api.world = null; api.rev = 0
  await api.start(); await expect.poll(api.phase).toBe('needs-recovery')
  let release!: () => void
  api.hold(new Promise<void>(resolve => { release = resolve }))
  await page.evaluate(data => { (window as any).committed17.restoration = (window as any).committed17.sync.restoreSharedData(data) }, backup)
  await expect.poll(() => api.writes.length).toBe(1)
  await api.city('Edited while restoration was running')
  api.expireAtServer()
  release()
  expect(await page.evaluate(() => (window as any).committed17.restoration)).toBe(true)
  await expect.poll(() => api.world.normals[0].city).toBe('Edited while restoration was running')
  await expect.poll(api.phase).toBe('synced')
  expect(api.world.normals[1].city).toBe('Imported backup city')
  expect(api.acknowledgments[0].data.virtuals[0].status).toBe('unlinked')
  expect(api.writes.slice(1).every(write => write.data.virtuals[0].status === 'unlinked')).toBe(true)
  await assertRevoked(page, api)
  const priorWrites = api.writes.length, priorReads = api.reads.length
  await api.retry(); await expect.poll(() => api.reads.length).toBeGreaterThan(priorReads)
  expect(api.reads.at(-1)).toEqual({ since: String(api.rev), status: 304 })
  await expect.poll(api.phase).toBe('synced')
  expect(api.writes).toHaveLength(priorWrites)
  await assertRevoked(page, api)
})
