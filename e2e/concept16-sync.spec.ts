import { test, expect } from '@playwright/test'

test('an older remote snapshot preserves known passes when the local workspace has no pending edits', async ({ page }) => {
  // The entire shared workspace is mocked. No fixture is written to the live API.
  let available = false, world: any = null, revision = 1
  const writes: any[] = []
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/state**', route => {
    if (!available) return route.fulfill({ status: 404, json: {} })
    if (route.request().method() === 'GET') return route.fulfill({ json: { rev: revision, data: world } })
    const payload = route.request().postDataJSON()
    writes.push(payload)
    if (payload.baseRev !== revision) return route.fulfill({ status: 409, json: { error: 'revision-conflict' } })
    world = payload.data
    return route.fulfill({ json: { rev: ++revision } })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  world = await page.evaluate(async () => {
    const resource = (path: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(path)).at(-1) ?? path
    const { useStore } = await import(resource('/src/store/index.ts'))
    const sync = await import(resource('/src/lib/sync.ts'))
    ;(window as any).passSync16 = { store: useStore, sync }
    useStore.getState().signIn('n_hossam')
    const pass = { id: 'qa-preserved-pass', entryType: 'one-entry', dateFrom: '2027-01-01', dateTo: '2027-01-02', timeZone: 'Africa/Cairo',
      from: { kind: 'virtual', virtualId: 'qa-issuer' }, to: { kind: 'normal', normalId: 'n_hossam' }, issuedByNormalId: 'n_mohamed',
      createdAt: new Date().toISOString(), messageId: 'qa-preserved-pass-message', qrPayload: '{"id":"qa-preserved-pass"}',
      issuerName: 'QA issuer', issuerAddress: 'qa.issuer', organizationName: 'QA organization', recipientName: 'Hossam', recipientAddress: 'qa.recipient',
    }
    useStore.setState({ idgatePasses: [pass], messages: [{ ...useStore.getState().messages[0], id: pass.messageId, idgatePassId: pass.id, from: pass.from, to: [pass.to], system: true, subject: 'Preserve QR entry pass' }] })
    return sync.sharedSnapshot()
  })
  available = true
  await page.evaluate(() => (window as any).passSync16.sync.startSync())
  const phase = () => page.evaluate(() => (window as any).passSync16.sync.useSyncStatus.getState().phase)
  await expect.poll(phase).toBe('synced')
  // An older writer omits an unfamiliar collection while updating a known field.
  const { idgatePasses: _omitted, ...olderSnapshot } = world
  world = { ...olderSnapshot, normals: olderSnapshot.normals.map((person: any, index: number) => index === 0 ? { ...person, city: 'Updated by older device' } : person) }
  revision++
  await page.evaluate(() => (window as any).passSync16.sync.retrySync())
  await expect.poll(() => page.evaluate(() => (window as any).passSync16.store.getState().normals[0].city)).toBe('Updated by older device')
  await expect.poll(phase).toBe('synced')
  expect(await page.evaluate(() => (window as any).passSync16.store.getState().idgatePasses.map((pass: any) => pass.id))).toEqual(['qa-preserved-pass'])
  expect(world.idgatePasses.map((pass: any) => pass.id)).toEqual(['qa-preserved-pass'])
  expect(writes.every(write => write.data.idgatePasses.some((pass: any) => pass.id === 'qa-preserved-pass'))).toBe(true)
  expect(world.messages[0].idgatePassId).toBe('qa-preserved-pass')
  expect(world.messages[0].system).toBe(true)
})

test('an older workspace with no passes stays clean and retains legacy informational notes', async ({ page }) => {
  let world: any = null, available = false
  const writes: any[] = []
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/state**', route => {
    if (!available) return route.fulfill({ status: 404, json: {} })
    if (route.request().method() === 'GET') return route.fulfill({ json: { rev: 1, data: world } })
    writes.push(route.request().postDataJSON())
    return route.fulfill({ json: { rev: 2 } })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  world = await page.evaluate(async () => {
    const resource = (path: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(path)).at(-1) ?? path
    const { useStore } = await import(resource('/src/store/index.ts'))
    const sync = await import(resource('/src/lib/sync.ts'))
    ;(window as any).emptyPassSync16 = { store: useStore, sync }
    useStore.getState().signIn('n_hossam')
    const { idgatePasses: _empty, ...legacy } = sync.sharedSnapshot()
    return legacy
  })
  expect(world.notifications.find((note: any) => note.kind === 'idgate').needsResponse).toBe(false)
  available = true
  await page.evaluate(() => (window as any).emptyPassSync16.sync.startSync())
  const phase = () => page.evaluate(() => (window as any).emptyPassSync16.sync.useSyncStatus.getState().phase)
  await expect.poll(phase).toBe('synced')
  await page.evaluate(() => (window as any).emptyPassSync16.sync.retrySync())
  await expect.poll(phase).toBe('synced')
  expect(writes).toEqual([])
  expect(await page.evaluate(() => (window as any).emptyPassSync16.store.getState().notifications.find((note: any) => note.kind === 'idgate').needsResponse)).toBe(false)
  expect(await page.evaluate(() => (window as any).emptyPassSync16.store.getState().idgatePasses)).toEqual([])
})
