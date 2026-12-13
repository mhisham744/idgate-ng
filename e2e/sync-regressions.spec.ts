import { test, expect, type Page } from '@playwright/test'

/** All API traffic stays inside this fixture; these tests never touch shared data. */
async function isolatedWorkspace(page: Page) {
  let available = false
  let world: any = null
  let revision = 1
  let reads = 0
  let heldRead: Promise<void> | undefined, heldWrite: Promise<void> | undefined
  const writes: any[] = []
  await page.context().route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.context().route('**/api/state**', async route => {
    if (!available) return route.fulfill({ status: 404, json: {} })
    if (route.request().method() === 'GET') {
      reads++
      const wait = heldRead; heldRead = undefined
      if (wait) await wait
      return route.fulfill({ json: { rev: revision, data: world } })
    }
    const payload = route.request().postDataJSON()
    writes.push(payload)
    const wait = heldWrite; heldWrite = undefined
    if (wait) await wait
    if (payload.baseRev !== revision) return route.fulfill({ status: 409, json: { error: 'revision-conflict' } })
    world = payload.data
    return route.fulfill({ json: { rev: ++revision } })
  })
  const attach = (target: Page = page) => target.evaluate(async () => {
    // Reuse Vite's loaded module URLs, including HMR timestamps, to keep one store.
    const resource = (path: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(path)).at(-1) ?? path
    const sync = await import(resource('/src/lib/sync.ts'))
    const cache = await import(resource('/src/lib/syncCache.ts'))
    const { useStore } = await import(resource('/src/store/index.ts'))
    ;(window as any).syncRegression = { sync, cache, store: useStore }
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attach()
  world = await page.evaluate(() => {
    const { store, sync } = (window as any).syncRegression
    store.getState().signIn('n_hossam')
    return sync.sharedSnapshot()
  })
  const phase = () => page.evaluate(() => (window as any).syncRegression.sync.useSyncStatus.getState().phase)
  const city = (value: string) => page.evaluate(value => {
    const store = (window as any).syncRegression.store
    store.setState({ normals: store.getState().normals.map((person: any, index: number) => index === 0 ? { ...person, city: value } : person) })
  }, value)
  return {
    writes, phase, city, attachPage: attach,
    get reads() { return reads },
    get world() { return world }, set world(value) { world = value },
    get revision() { return revision }, set revision(value) { revision = value },
    holdNextRead: (wait: Promise<void>) => { heldRead = wait },
    holdNextWrite: (wait: Promise<void>) => { heldWrite = wait },
    start: async () => { available = true; await page.evaluate(() => (window as any).syncRegression.sync.startSync()) },
    retry: () => page.evaluate(() => (window as any).syncRegression.sync.retrySync()),
    reload: async () => { available = true; await page.reload({ waitUntil: 'domcontentloaded' }); await attach() },
  }
}

test('a pre-upgrade local workspace requires review before an older shared copy can replace it', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  await api.city('Latest offline local city')
  // Existing v1.6 browsers have app data but no synchronization baseline.
  expect(await page.evaluate(() => localStorage.getItem('idgate.sync.v2'))).toBeNull()
  await api.reload()
  await expect.poll(api.phase).toBe('review-local')
  expect(await page.evaluate(() => (window as any).syncRegression.store.getState().normals[0].city)).toBe('Latest offline local city')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')!).state.normals[0].city)).toBe('Latest offline local city')
  expect(api.writes).toHaveLength(0)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download local copy & load shared', exact: true }).click()
  expect((await download).suggestedFilename()).toMatch(/^idgate-backup-/)
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(() => (window as any).syncRegression.store.getState().normals[0].city)).toBe(api.world.normals[0].city)
})

test('the first shared response preserves edits typed while it was loading', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  api.world = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 1 ? { ...person, city: 'Changed on another device' } : person) }
  let release!: () => void
  api.holdNextRead(new Promise(resolve => { release = resolve }))
  await api.start()
  await expect.poll(() => api.reads).toBe(1)
  await api.city('Typed while initial response was loading')
  release()
  await expect.poll(api.phase).toBe('synced')
  expect(api.world.normals[0].city).toBe('Typed while initial response was loading')
  expect(api.world.normals[1].city).toBe('Changed on another device')
  expect(await page.evaluate(() => (window as any).syncRegression.store.getState().normals[0].city)).toBe('Typed while initial response was loading')
})

test('reviewed restoration preserves edits made while its write is in flight', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  const imported = { ...api.world, normals: api.world.normals.map((person: any, index: number) => index === 1 ? { ...person, city: 'Restored from backup' } : person) }
  api.world = null; api.revision = 0
  await api.start()
  await expect.poll(api.phase).toBe('needs-recovery')
  let release!: () => void
  api.holdNextWrite(new Promise(resolve => { release = resolve }))
  await page.evaluate(data => {
    const qa = (window as any).syncRegression
    qa.restoration = qa.sync.restoreSharedData(data)
  }, imported)
  await expect.poll(() => api.writes.length).toBe(1)
  await api.city('Edited during the restore')
  release()
  expect(await page.evaluate(() => (window as any).syncRegression.restoration)).toBe(true)
  await expect.poll(() => api.world.normals[0].city).toBe('Edited during the restore')
  await expect.poll(api.phase).toBe('synced')
  expect(api.world.normals[1].city).toBe('Restored from backup')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')!).state.normals[0].city)).toBe('Edited during the restore')
})

test('a large remote update survives reload without a duplicate localStorage snapshot or remote deletion', async ({ page, browserName }) => {
  const api = await isolatedWorkspace(page)
  await api.start()
  await expect.poll(api.phase).toBe('synced')
  const messageId = 'qa-large-new-message'
  // WebKit accounts for UTF-16 storage; each size fits once but not as two snapshots.
  const bodyLength = browserName === 'webkit' ? 2_000_000 : 3_000_000
  api.world = { ...api.world, messages: [...api.world.messages, {
    ...api.world.messages[0], id: messageId, subject: 'Large synchronized message', body: 'x'.repeat(bodyLength),
  }] }
  api.revision++
  await api.retry()
  await expect.poll(api.phase).toBe('synced')
  const persisted = await page.evaluate(async id => {
    const baseline = await (window as any).syncRegression.cache.loadSyncBaseline()
    return {
      appHasMessage: JSON.parse(localStorage.getItem('idgate.app')!).state.messages.some((message: any) => message.id === id),
      baselineHasMessage: baseline?.data.messages.some((message: any) => message.id === id),
      baselineRev: baseline?.rev,
      legacyCache: localStorage.getItem('idgate.sync.v2'),
    }
  }, messageId)
  expect(persisted).toEqual({ appHasMessage: true, baselineHasMessage: true, baselineRev: api.revision, legacyCache: null })
  await api.reload()
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(id => (window as any).syncRegression.store.getState().messages.some((message: any) => message.id === id), messageId)).toBe(true)
  expect(api.world.messages.some((message: any) => message.id === messageId)).toBe(true)
  expect(api.writes.every(write => write.data.messages.some((message: any) => message.id === messageId))).toBe(true)
})

test('an older open client preserves unfamiliar data collections when writing its own edits', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  const futureCollection = [{ id: 'future-delegation', recipientId: 'another-device', details: { subject: 'Preserve this record' } }]
  api.world = { ...api.world, futureCollection }
  await api.start()
  await expect.poll(api.phase).toBe('synced')
  await api.city('My new city')
  await api.retry()
  await expect.poll(() => api.world.normals[0].city).toBe('My new city')
  await expect.poll(api.phase).toBe('synced')
  expect(api.writes.length).toBeGreaterThan(0)
  expect(api.writes.every(write => JSON.stringify(write.data.futureCollection) === JSON.stringify(futureCollection))).toBe(true)
  expect(api.world.futureCollection).toEqual(futureCollection)
  await api.reload()
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(() => (window as any).syncRegression.sync.sharedSnapshot().futureCollection)).toEqual(futureCollection)
})

test('failed app persistence cannot advance the baseline or delete the remote update after reload', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  await api.start()
  await expect.poll(api.phase).toBe('synced')
  const oldRevision = api.revision
  const messageId = 'qa-storage-failure-message'
  api.world = { ...api.world, messages: [...api.world.messages, {
    ...api.world.messages[0], id: messageId, subject: 'Preserve despite device storage failure', body: 'New remote data',
  }] }
  api.revision++
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem
    ;(window as any).syncRegression.restoreStorage = () => { Storage.prototype.setItem = setItem }
    Storage.prototype.setItem = function (key, value) {
      if (key === 'idgate.app') throw new DOMException('Simulated full browser storage', 'QuotaExceededError')
      return setItem.call(this, key, value)
    }
  })
  await api.retry()
  await expect.poll(api.phase).toBe('storage-error')
  const persisted = await page.evaluate(async id => ({
    revision: (await (window as any).syncRegression.cache.loadSyncBaseline())?.rev,
    appHasMessage: JSON.parse(localStorage.getItem('idgate.app')!).state.messages.some((message: any) => message.id === id),
  }), messageId)
  expect(persisted).toEqual({ revision: oldRevision, appHasMessage: false })
  expect(api.writes).toHaveLength(0)
  await page.evaluate(() => (window as any).syncRegression.restoreStorage())
  await api.reload()
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(id => (window as any).syncRegression.store.getState().messages.some((message: any) => message.id === id), messageId)).toBe(true)
  expect(api.world.messages.some((message: any) => message.id === messageId)).toBe(true)
  expect(api.writes.every(write => write.data.messages.some((message: any) => message.id === messageId))).toBe(true)
})

test('an older tab cannot turn a stale device copy into deletion of newer shared data', async ({ page, context }) => {
  const api = await isolatedWorkspace(page)
  await api.start()
  await expect.poll(api.phase).toBe('synced')
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const messageId = 'qa-newer-tab-message'
  api.world = { ...api.world, messages: [...api.world.messages, {
    ...api.world.messages[0], id: messageId, subject: 'Added on another device', body: 'Preserve me across tabs',
  }] }
  api.revision++
  const newerTab = await context.newPage()
  await newerTab.goto('/', { waitUntil: 'domcontentloaded' })
  await api.attachPage(newerTab)
  await expect.poll(() => newerTab.evaluate(() => (window as any).syncRegression.sync.useSyncStatus.getState().phase)).toBe('synced')
  expect(await newerTab.evaluate(id => JSON.parse(localStorage.getItem('idgate.app')!).state.messages.some((message: any) => message.id === id), messageId)).toBe(true)
  // A session-only action persists the old tab's whole store without a shared edit.
  await page.evaluate(() => (window as any).syncRegression.store.getState().signIn('n_hossam'))
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem('idgate.app')!).state.messages.some((message: any) => message.id === id), messageId)).toBe(false)
  await api.reload()
  await expect.poll(api.phase).toBe('review-local')
  expect(api.writes).toHaveLength(0)
  expect(api.world.messages.some((message: any) => message.id === messageId)).toBe(true)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download local copy & load shared', exact: true }).click()
  expect((await download).suggestedFilename()).toMatch(/^idgate-backup-/)
  await expect.poll(api.phase).toBe('synced')
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem('idgate.app')!).state.messages.some((message: any) => message.id === id), messageId)).toBe(true)
  await newerTab.close()
})

test('legacy cache migration keeps app data and removes only the successfully committed old baseline', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  const result = await page.evaluate(async data => {
    const { cache } = (window as any).syncRegression
    const appBefore = localStorage.getItem('idgate.app')
    localStorage.setItem('idgate.sync.v2', JSON.stringify({ rev: 7, data }))
    localStorage.setItem('qa-unrelated-preference', 'keep-me')
    const migrated = await cache.loadSyncBaseline()
    const committed = await cache.loadSyncBaseline()
    return {
      migratedRev: migrated?.rev, committedRev: committed?.rev,
      legacy: localStorage.getItem('idgate.sync.v2'),
      sameApp: localStorage.getItem('idgate.app') === appBefore,
      preference: localStorage.getItem('qa-unrelated-preference'),
    }
  }, api.world)
  expect(result).toEqual({ migratedRev: 7, committedRev: 7, legacy: null, sameApp: true, preference: 'keep-me' })
})

test('an aborted IndexedDB migration retains the legacy baseline for recovery', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  const result = await page.evaluate(async data => {
    const { cache } = (window as any).syncRegression
    const original = JSON.stringify({ rev: 9, data })
    localStorage.setItem('idgate.sync.v2', original)
    const appBefore = localStorage.getItem('idgate.app')
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args as any)
      this.transaction.abort()
      return request
    }
    let errorName = ''
    try { await cache.loadSyncBaseline() } catch (error: any) { errorName = error.name }
    finally { IDBObjectStore.prototype.put = put }
    const legacyRetained = localStorage.getItem('idgate.sync.v2') === original
    const sameApp = localStorage.getItem('idgate.app') === appBefore
    const recovered = await cache.loadSyncBaseline()
    return { errorName, legacyRetained, sameApp, recoveredRev: recovered?.rev, legacyAfterRecovery: localStorage.getItem('idgate.sync.v2') }
  }, api.world)
  expect(result).toEqual({ errorName: 'StoragePersistenceError', legacyRetained: true, sameApp: true, recoveredRev: 9, legacyAfterRecovery: null })
})

test('migration cleanup recovers after interruption without replacing a newer committed baseline', async ({ page }) => {
  const api = await isolatedWorkspace(page)
  const result = await page.evaluate(async data => {
    const { cache } = (window as any).syncRegression
    const original = JSON.stringify({ rev: 4, data })
    const appBefore = localStorage.getItem('idgate.app')
    localStorage.setItem('idgate.sync.v2', original)
    const removeItem = Storage.prototype.removeItem
    Storage.prototype.removeItem = function (key) {
      if (key === 'idgate.sync.v2') throw new DOMException('Interrupted cleanup', 'SecurityError')
      return removeItem.call(this, key)
    }
    let errorName = ''
    try { await cache.loadSyncBaseline() } catch (error: any) { errorName = error.name }
    finally { Storage.prototype.removeItem = removeItem }
    const legacyRetained = localStorage.getItem('idgate.sync.v2') === original
    await cache.saveSyncBaseline({ rev: 5, data: { ...data, newerRecords: [{ id: 'newer-data' }] } })
    const recovered = await cache.loadSyncBaseline()
    return {
      errorName, legacyRetained, revision: recovered?.rev, newerRecords: recovered?.data.newerRecords,
      sameApp: localStorage.getItem('idgate.app') === appBefore, legacyAfterRecovery: localStorage.getItem('idgate.sync.v2'),
    }
  }, api.world)
  expect(result).toEqual({
    errorName: 'StoragePersistenceError', legacyRetained: true, revision: 5, newerRecords: [{ id: 'newer-data' }],
    sameApp: true, legacyAfterRecovery: null,
  })
})
