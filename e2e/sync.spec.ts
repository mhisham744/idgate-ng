import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

async function setup(page: Page) {
  let available = false, failed = false, world: any = null, rev = 1, attempts = 0
  const reads: string[] = [], writes: any[] = []
  let holdWrite: Promise<void> | null = null
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  // A real local HTTP response is needed: Playwright's WebKit route.fulfill rejects 304.
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'content-type,accept')
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    res.setHeader('Cache-Control', 'no-store')
    const reply = (status: number, body?: unknown) => { res.statusCode = status; if (body !== undefined) res.setHeader('Content-Type', 'application/json'); res.end(body === undefined ? undefined : JSON.stringify(body)) }
    if (req.method === 'OPTIONS') return reply(204)
    if (!available) return reply(404, {})
    attempts++
    if (failed) return reply(503, { error: 'sync-unavailable' })
    if (req.method === 'GET') {
      const since = new URL(req.url!, 'http://localhost').searchParams.get('since')
      reads.push(since ?? 'full')
      if (since === String(rev)) return reply(304)
      return reply(200, { rev, data: world })
    }
    const parts: Buffer[] = []; for await (const chunk of req) parts.push(Buffer.from(chunk))
    const payload = JSON.parse(Buffer.concat(parts).toString()); writes.push(payload)
    if (holdWrite) { const wait = holdWrite; holdWrite = null; await wait }
    if (payload.baseRev !== rev) return reply(409, { error: 'revision-conflict' })
    world = payload.data; rev++
    return reply(200, { rev })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  page.on('close', () => { server.closeAllConnections(); server.close() })
  await page.route('**/api/state**', route => route.continue({ url: 'http://127.0.0.1:' + (server.address() as AddressInfo).port + new URL(route.request().url()).pathname + new URL(route.request().url()).search }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  world = await page.evaluate(async () => {
    const resource = (path: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(path)).at(-1) ?? path
    const sync = await import(resource('/src/lib/sync.ts'))
    const { useStore } = await import(resource('/src/store/index.ts'))
    ;(window as any).syncQA = { sync, store: useStore }
    useStore.getState().signIn('n_hossam')
    return sync.sharedSnapshot()
  })
  const start = async () => { available = true; await page.evaluate(() => (window as any).syncQA.sync.startSync()) }
  const phase = () => page.evaluate(() => (window as any).syncQA.sync.useSyncStatus.getState().phase)
  const retry = () => page.evaluate(() => (window as any).syncQA.sync.retrySync())
  const city = async (value: string, index = 0) => page.evaluate(({ value, index }) => {
    const store = (window as any).syncQA.store
    store.setState({ normals: store.getState().normals.map((person: any, i: number) => i === index ? { ...person, city: value } : person) })
  }, { value, index })
  return { reads, writes, phase, start, retry, city, get attempts() { return attempts }, get world() { return world }, set world(value) { world = value }, get rev() { return rev }, set rev(value) { rev = value }, fail: (value: boolean) => { failed = value }, hold: (value: Promise<void>) => { holdWrite = value } }
}

test('an unsupported client protocol pauses synchronization until refresh', async ({ page }) => {
  const api = await setup(page)
  let requests = 0
  await page.route('**/api/state**', route => { requests++; return route.fulfill({ status: 428, json: { error: 'client-update-required' } }) })
  await page.clock.install()
  await api.start()
  await expect.poll(api.phase).toBe('update-required')
  expect(requests).toBe(1)
  await expect(page.getByRole('status', { name: 'Shared workspace status' }).getByRole('button', { name: 'Refresh', exact: true })).toBeVisible()
  await page.clock.runFor(300_000)
  expect(requests).toBe(1)
  expect(api.writes).toHaveLength(0)
})

test('sync polls revisions only, pauses hidden and idle tabs, and resumes on interaction', async ({ page }) => {
  const api = await setup(page)
  await page.clock.install()
  await api.start(); await expect.poll(api.phase).toBe('synced')
  api.reads.length = 0; api.writes.length = 0
  for (let count = 1; count <= 3; count++) {
    await page.clock.runFor(31_000)
    await expect.poll(() => api.reads.length).toBe(count)
  }
  expect(api.reads).toHaveLength(3); expect(api.reads.every(value => value !== 'full')).toBe(true)
  expect(api.writes).toHaveLength(0)
  await page.clock.runFor(300_000)
  expect(api.reads).toHaveLength(3)
  await page.evaluate(() => window.dispatchEvent(new Event('pointerdown')))
  await expect.poll(() => api.reads.length).toBeGreaterThanOrEqual(4)
  expect(api.reads.length).toBeLessThanOrEqual(5)
  const resumedReads = api.reads.length
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')) })
  await page.clock.runFor(300_000)
  expect(api.reads).toHaveLength(resumedReads)
  api.world = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 0 ? { ...person, city: 'Remote city' } : person) }; api.rev++
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect.poll(() => page.evaluate(() => (window as any).syncQA.store.getState().normals[0].city)).toBe('Remote city')
})

test('sync keeps offline changes across reload and merges independent remote edits', async ({ page }) => {
  const api = await setup(page); await api.start(); await expect.poll(api.phase).toBe('synced')
  api.fail(true); await api.city('Offline city'); await api.retry(); await expect.poll(api.phase).toBe('offline')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('status', { name: 'Shared workspace status' })).toContainText('saved on this device')
  api.world = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 1 ? { ...person, city: 'Other device city' } : person) }; api.rev++
  api.fail(false)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect.poll(() => api.world.normals[0].city).toBe('Offline city')
  expect(api.world.normals[1].city).toBe('Other device city')
  await expect(page.getByRole('status', { name: 'Shared workspace status' })).toHaveCount(0)
})

test('outage backoff survives ordinary typing and clicks without retry storms', async ({ page }) => {
  const api = await setup(page); await page.clock.install(); await api.start(); await expect.poll(api.phase).toBe('synced')
  api.fail(true); await api.retry(); await expect.poll(api.phase).toBe('offline')
  const attempts = api.attempts
  await page.evaluate(() => { for (let i = 0; i < 20; i++) { window.dispatchEvent(new Event('pointerdown')); window.dispatchEvent(new Event('keydown')) } })
  expect(api.attempts).toBe(attempts)
  await page.clock.runFor(16_000); await expect.poll(() => api.attempts).toBe(attempts + 1)
  await page.clock.runFor(20_000); expect(api.attempts).toBe(attempts + 1)
  api.fail(false); await page.clock.runFor(11_000); await expect.poll(api.phase).toBe('synced')
})

test('a completed in-flight write never drops a newer local edit', async ({ page }) => {
  const api = await setup(page); await api.start(); await expect.poll(api.phase).toBe('synced')
  let release!: () => void
  api.hold(new Promise(resolve => { release = resolve }))
  const originalWrites = api.writes.length
  await api.city('First edit'); await api.retry()
  await expect.poll(() => api.writes.length).toBe(originalWrites + 1)
  await api.city('Newest edit'); release()
  await expect.poll(() => api.world.normals[0].city).toBe('Newest edit')
  await expect.poll(api.phase).toBe('synced')
  expect(api.writes.at(-1).baseRev).toBe(api.rev - 1)
})

test('conflicting edits preserve the local copy until explicit backup and shared reload', async ({ page }) => {
  const api = await setup(page); await api.start(); await expect.poll(api.phase).toBe('synced')
  await api.city('My edit')
  api.world = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 0 ? { ...person, city: 'Their edit' } : person) }; api.rev++
  await api.retry(); await expect.poll(api.phase).toBe('conflict')
  expect(await page.evaluate(() => (window as any).syncQA.store.getState().normals[0].city)).toBe('My edit')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download local copy & load shared', exact: true }).click()
  expect((await downloading).suggestedFilename()).toMatch(/^idgate-backup-/)
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(() => (window as any).syncQA.store.getState().normals[0].city)).toBe('Their edit')
})

test('an empty replacement database is never seeded automatically; import requires reviewed restoration', async ({ page }) => {
  const api = await setup(page); const backup = api.world; api.world = null; api.rev = 0
  await api.start(); await expect.poll(api.phase).toBe('needs-recovery')
  expect(api.writes).toHaveLength(0)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.getByLabel('Select workspace backup').setInputFiles({ name: 'saved-idgate.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ data: backup })) })
  await expect(page.getByRole('dialog', { name: 'Review workspace recovery' })).toBeVisible()
  expect(api.writes).toHaveLength(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Restore this copy for everyone', exact: true }).click()
  await expect.poll(api.phase).toBe('synced')
  expect(api.writes).toHaveLength(1); expect(api.writes[0].baseRev).toBe(0)
  expect(api.world.messages.length).toBe(backup.messages.length)
  expect(api.world).not.toHaveProperty('active'); expect(api.world).not.toHaveProperty('normalId')
})
